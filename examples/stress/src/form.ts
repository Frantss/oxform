import {
  defineExtension,
  defineForm,
  defineSlots,
  idPart,
  optionTypes,
  slots,
  type Extendable,
  type Needs,
  type SlotFactory,
} from '@oxform/core';
import {
  arrays,
  check,
  events,
  fieldErrorSlots,
  handles,
  reset,
  rootSlots,
  status,
  submit,
  submitSlots,
  validation,
  values,
  type CheckApi,
  type CheckState,
  type ValidationApi,
} from '@oxform/core/behaviors';
import { peekPostcode } from './postcodes';
import { errorSchema, warningSchema } from './rules';
import { emptyApplication, type Application } from './values';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** A3 and A5: trims and lowercases every email, and strips the spaces of every National Insurance number, at any depth. */
const clean = (value: unknown, key: string): unknown => {
  if (typeof value === 'string')
    return key === 'email'
      ? value.trim().toLowerCase()
      : key === 'nationalInsurance'
        ? value.replace(/\s/gu, '').toUpperCase()
        : value;
  if (Array.isArray(value)) return value.map(item => clean(item, ''));
  if (isRecord(value))
    return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, clean(item, name)]));
  return value;
};

/** Cleans each write, also a write of a parent path such as `applicants` or `applicants.1`. */
const normalize = <Values>(form: Extendable<Values, Needs<Values, 'values'>>) =>
  defineExtension(form, {
    name: 'normalize',
    needs: { api: ['values'] },
    api: (_context, { values }) => {
      values.intercept(change => {
        const cleaned = clean(change.value, String(change.path).split('.').at(-1) ?? '');
        return JSON.stringify(cleaned) === JSON.stringify(change.value)
          ? undefined
          : { ...change, value: cleaned as never };
      });
      return {};
    },
  });

type Checks = { readonly error: CheckApi<Application, 'error'>; readonly warning: CheckApi<Application, 'warning'> };

/**
 * P1: after a run, a known postcode fills the address once, so the user can edit it after. The write discards the
 * runs that are pending on `property`, so a caller that reads `valid` runs again when the values changed.
 */
const postcodeAddress = (form: Extendable<Application, Needs<Application, 'values' | 'validation'>>) =>
  defineExtension(form, {
    name: 'postcodeAddress',
    needs: { api: ['values', 'validation'] },
    api: (_context, { values, validation }) => {
      let filledFor = values.get('property.postcode');
      validation.onRun(() => {
        const postcode = values.get('property.postcode');
        const lookup = peekPostcode(postcode);
        if (postcode === filledFor || lookup?.status !== 'known') return;
        filledFor = postcode;
        if (values.get('property.address') !== lookup.address) values.set('property.address', lookup.address);
      });
      return {};
    },
  });

/** The paths whose rules read other paths: a change elsewhere runs them again once the user has seen them. */
const crossPaths = (values: Application) => [
  'loan.amount',
  'loan.termYears',
  'loan.purpose',
  'deposit.sources',
  'applicants.1.email',
  ...values.liabilities.map((_, index) => `liabilities.${index}.owner`),
];

/** L3, L4, A4, C2, D1 and F: an event validates only its own path, so this runs the dependent paths on each change. */
const dependents = (form: Extendable<Application, Needs<Application, 'values' | 'validation' | 'status'> & Checks>) =>
  defineExtension(form, {
    name: 'dependents',
    needs: { api: ['values', 'validation', 'status', 'error', 'warning'] },
    api: (_context, { values, validation, status, error, warning }) => {
      values.onChange((change, { reason }) => {
        if (reason !== 'input' && reason !== 'array' && reason !== 'reset') return;
        const seen = crossPaths(values.get()).filter(
          path =>
            path !== change.path &&
            (status.at(path as never).blurred ||
              error.at(path as never).length > 0 ||
              warning.at(path as never).length > 0),
        );
        if (seen.length > 0) void validation.run(seen as never, { type: 'blur' });
      });
      return {};
    },
  });

export type DraftStatus = 'idle' | 'saving' | 'saved' | 'failed';

/** R1 to R4: saves the values 2 seconds after the last change, and keeps the last saved values as the baseline. */
const drafts = (form: Extendable<Application, Needs<Application, 'values' | 'reset'>>) =>
  defineExtension(form, {
    name: 'drafts',
    needs: { api: ['values', 'reset'] },
    options: optionTypes<{ saveDraft: (values: Application) => Promise<void> }>(),
    state: (): { draft: { status: DraftStatus; saved: Application } } => ({
      draft: { status: 'idle', saved: emptyApplication() },
    }),
    api: (context, { values, reset }) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      // Each save, discard and destroy starts a new generation. Only the newest save writes its result.
      let generation = 0;
      let discarding = false;
      context.onDestroy(() => {
        clearTimeout(timer);
        generation += 1;
      });
      context.state.draft.set(current => ({ ...current, saved: values.get() }));

      const save = async () => {
        const own = (generation += 1);
        const snapshot = values.get();
        context.state.draft.set(current => ({ ...current, status: 'saving' }));
        try {
          await context.options().saveDraft?.(snapshot);
          if (own === generation) context.state.draft.set({ status: 'saved', saved: snapshot });
        } catch {
          if (own === generation) context.state.draft.set(current => ({ ...current, status: 'failed' }));
        }
      };

      values.onChange(() => {
        if (discarding) return;
        clearTimeout(timer);
        timer = setTimeout(() => void save(), 2000);
      });

      return {
        draft: {
          /** R4: back to the last saved values, with no entry. */
          discard: () => {
            clearTimeout(timer);
            generation += 1;
            discarding = true;
            try {
              reset.all({ values: context.state.draft.get().saved });
            } finally {
              discarding = false;
            }
            context.state.draft.set(current => ({
              ...current,
              status: current.status === 'saving' ? 'idle' : current.status,
            }));
          },
        },
      };
    },
  });

const hasWarnings = (state: { readonly warning: CheckState }, key: string) => (state.warning[key] ?? []).length > 0;

/** The id of the message element of `key`, as the `fieldError` part of `fieldErrorSlots` builds it. */
export const messageId = (formId: string, key: string, check: 'error' | 'warning') =>
  `${formId}-${idPart(key)}-${check}`;

/** `fieldWarning` -> `<p role="status">`: the first warning of one path, with an id that a control can point to. */
const warningSlots = defineSlots(
  { name: 'warningSlots', needs: { state: ['warning'] } },
  (slot: SlotFactory<{}, { readonly warning: CheckState }>) => ({
    fieldWarning: slot({
      element: 'p',
      props: { name: 'key' },
      present: (state, part) => hasWarnings(state, part.key),
      state: (state, part) => ({ messages: (state.warning[part.key] ?? []).map(entry => entry.message) }),
      text: ({ messages }) => messages[0],
      attrs: (_state, part) => ({ id: messageId(part.id, part.key, 'warning'), role: 'status' }),
    }),
  }),
);

export const mortgage = defineForm({ schema: errorSchema, defaultValues: emptyApplication() })
  .extend(values)
  .extend(normalize)
  .extend(validation)
  .extend(check('error', { blocking: true, exclusive: true }))
  .extend(check('warning', { exclusive: true }))
  .extend(status)
  .extend(events)
  .extend(arrays)
  .extend(reset)
  .extend(submit)
  .extend(postcodeAddress)
  .extend(dependents)
  .extend(drafts)
  .extend(handles)
  .extend(
    slots(slot => ({ ...rootSlots(slot), ...fieldErrorSlots(slot), ...submitSlots(slot), ...warningSlots(slot) })),
  )
  .configure({
    error: { blur: errorSchema, submit: errorSchema },
    warning: { blur: warningSchema, submit: warningSchema },
  });

export type MortgageValidation = ValidationApi<Application>;
