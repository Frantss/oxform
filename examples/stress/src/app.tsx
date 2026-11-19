import { isDeepEqual, isPath } from '@oxform/core';
import { useEffect, useRef, useState } from 'react';
import { ApplicantsStep } from './applicants-step';
import { LoanStep } from './loan-step';
import { CommitmentsStep, DepositStep, EmploymentStep, ReviewStep } from './money-steps';
import { firstStepOf, pathsOf, visibleSteps } from './navigation';
import { Root, useForm, useSelector, type MortgageInstance } from './parts';
import { emptyApplication, stepHeadings, type Application, type Step } from './values';

export type Draft = { values: Application; step: Step };

const views: Record<Step, () => React.ReactNode> = {
  loan: LoanStep,
  applicants: ApplicantsStep,
  employment: EmploymentStep,
  commitments: CommitmentsStep,
  deposit: DepositStep,
  review: ReviewStep,
};

const saveDraft = async (values: Application) => {
  const response = await fetch('/api/draft', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(values),
  });
  if (!response.ok) throw new Error(`The draft was not saved (${response.status}).`);
};

/** The paths that hold an error, from the `error` check of the instance. */
const errorPaths = (form: MortgageInstance) =>
  form.error
    .at('', { nested: true })
    .map(entry => (entry.path ?? []).map(key => (typeof key === 'object' ? key.key : key)).join('.'));

/** Focuses the first field or list with an error, after the step renders. */
const focusFirstError = () =>
  requestAnimationFrame(() => document.querySelector<HTMLElement>('main [aria-invalid="true"]')?.focus());

const DraftStatus = () => {
  const form = useForm();
  const status = useSelector(state => state.draft.status);
  const unsaved = useSelector(state => !isDeepEqual(state.values, state.draft.saved));
  const text = { idle: '', saving: 'Saving', saved: 'Saved', failed: 'Not saved' }[status];
  return (
    <aside>
      <p role='status' aria-label='Draft'>
        {text}
      </p>
      {unsaved && <p>Unsaved changes</p>}
      <button type='button' onClick={() => form.draft.discard()}>
        Discard changes
      </button>
    </aside>
  );
};

const Steps = ({ step, open }: { readonly step: Step; readonly open: (step: Step) => void }) => {
  const form = useForm();
  const purpose = useSelector(state => state.values.loan.purpose);
  const steps = visibleSteps(purpose);
  const index = steps.indexOf(step);

  const next = async () => {
    // A write during the run (the address fill of P1) discards it, and a discarded run reads valid: run again.
    let valid = false;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const before = form.values.get();
      [valid] = await form.validation.run(pathsOf(step, before), { type: 'submit' });
      if (form.values.get() === before) break;
    }
    if (!valid) return focusFirstError();
    const following = steps[index + 1];
    if (following) open(following);
  };

  const View = views[step];
  return (
    <>
      <nav aria-label='Steps'>
        <ol>
          {steps.map(item => (
            <li key={item} aria-current={item === step ? 'step' : undefined}>
              {stepHeadings[item]}
            </li>
          ))}
        </ol>
      </nav>
      <h2>{stepHeadings[step]}</h2>
      <View />
      <div className='buttons'>
        {index > 0 && (
          <button type='button' onClick={() => open(steps[index - 1]!)}>
            Back
          </button>
        )}
        {index < steps.length - 1 && (
          <button type='button' onClick={() => void next()}>
            Next
          </button>
        )}
      </div>
      <DraftStatus />
    </>
  );
};

export const App = ({ draft }: { readonly draft: Draft | null }) => {
  const [step, setStep] = useState<Step>(draft?.step ?? 'loan');
  const [sent, setSent] = useState(false);
  const [notSent, setNotSent] = useState(false);
  const focusAfterOpen = useRef(false);

  useEffect(() => {
    if (!focusAfterOpen.current) return;
    focusAfterOpen.current = false;
    focusFirstError();
  }, [step]);

  /** Opens the first step with an error and focuses its first error (S3, S7). */
  const showErrors = (form: MortgageInstance) => {
    const first = firstStepOf(errorPaths(form));
    if (!first) return;
    focusAfterOpen.current = first !== step;
    setStep(first);
    if (first === step) focusFirstError();
  };

  const onSubmit = async (values: Application, form: MortgageInstance) => {
    const response = await fetch('/api/applications', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(values),
    }).catch(() => undefined);
    setNotSent(response === undefined || (!response.ok && response.status !== 422));
    if (response?.ok) return setSent(true);
    if (response?.status !== 422) return;
    const { issues } = (await response.json()) as { issues: { path: string; message: string }[] };
    for (const issue of issues)
      if (isPath(values, issue.path))
        form.error.set(issue.path, [{ message: issue.message, path: issue.path.split('.'), type: 'submit' }]);
    showErrors(form);
  };

  return (
    <main>
      <h1>Mortgage application</h1>
      <Root
        aria-label='Mortgage application'
        noValidate
        options={{
          defaultValues: draft?.values ?? emptyApplication(),
          saveDraft,
          onSubmit: (values, form) => onSubmit(values, form as MortgageInstance),
          onInvalid: (_issues, form) => showErrors(form as MortgageInstance),
        }}
      >
        <Steps step={step} open={setStep} />
      </Root>
      <p role='status'>{sent && 'Application sent'}</p>
      <p role='alert'>{notSent && 'The application was not sent. Try again.'}</p>
    </main>
  );
};
