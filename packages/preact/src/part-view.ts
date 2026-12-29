import { isDeepEqual, joinPath, prefixOf } from '@oxform/core/adapter';
import { shallow, useSelector, type ReadonlyStore } from '@tanstack/preact-store';
import { cloneElement, createElement, isValidElement, type ComponentChildren, type Ref, type VNode } from 'preact';
import { useCallback, useLayoutEffect, useMemo, useRef } from 'preact/hooks';

export type Instance = { readonly id: string; readonly store: ReadonlyStore<any> } & Record<string, any>;

type Part = {
  readonly id: string;
  readonly key: string;
  readonly props: Record<string, unknown>;
  readonly api: Instance;
};

/** A slot as the adapter reads it at runtime. */
export type SlotDefinition = {
  readonly element?: string;
  readonly props?: Readonly<Record<string, string>>;
  readonly text?: (state: unknown) => string | undefined;
  readonly present?: (state: unknown, part: Part) => boolean;
  readonly state?: (state: unknown, part: Part) => unknown;
  readonly attrs?: (state: unknown, part: Part) => Readonly<Record<string, unknown>>;
  readonly on?: Readonly<Record<string, (event: Event, context: Part & { readonly element: HTMLElement }) => void>>;
  readonly bind?: (element: HTMLElement, part: Part) => void | (() => void);
};

export type PartViewProps = Record<string, unknown> & {
  readonly children?: ComponentChildren | ((state: unknown) => ComponentChildren);
  readonly render?: unknown;
  readonly ref?: Ref<HTMLElement>;
  /** A scope, from `useScope` or `form.scope`: the `'key'` props are then paths of the scope. */
  readonly scope?: object;
};

const setRef = (ref: Ref<HTMLElement> | undefined, element: HTMLElement | null) => {
  if (typeof ref === 'function') return ref(element);
  if (ref) ref.current = element;
};

/** All refs get the element, and all are let go together. */
const mergeRefs =
  (...refs: (Ref<HTMLElement> | undefined)[]) =>
  (element: HTMLElement | null) => {
    const cleanups = refs.map(ref => setRef(ref, element));
    return () =>
      refs.forEach((ref, index) => {
        const cleanup = cleanups[index];
        if (typeof cleanup === 'function') cleanup();
        else setRef(ref, null);
      });
  };

/**
 * Preact writes `value` when it differs from the string of the element. A number input can hold another spelling of
 * the same number, such as `1.0` while the user types, so keep that spelling.
 */
const keepSpelling = (ref: { readonly current: HTMLElement | null }, value: unknown) => {
  const input = ref.current as HTMLInputElement | null;
  const numeric = input?.type === 'number' || input?.type === 'range';
  return numeric && input.valueAsNumber === value ? input.value : value;
};

/** Shows `value` in a `<select>`. Preact cannot write the array of a `<select multiple>` to `value`. */
const selectOptions = (element: HTMLSelectElement, value: unknown) => {
  if (Array.isArray(value)) for (const option of element.options) option.selected = value.includes(option.value);
  else if (value !== undefined) element.value = String(value);
};

/** A component inside a `<select>` can add options with its own render, which does not render the part. */
const followOptions = (element: HTMLElement, value: () => unknown) => {
  if (!(element instanceof HTMLSelectElement)) return;
  const observer = new MutationObserver(() => selectOptions(element, value()));
  observer.observe(element, { subtree: true, childList: true, characterData: true, attributeFilter: ['value'] });
  return () => observer.disconnect();
};

type View = { readonly state: unknown; readonly attrs: Readonly<Record<string, unknown>> } | null;

/** A part renders again only when its attributes change, or its state changes by value. */
const sameView = (previous: View, next: View) =>
  previous === next ||
  (!!previous && !!next && shallow(previous.attrs, next.attrs) && isDeepEqual(previous.state, next.state));

/**
 * One part: the slot's functions become the element's props, its `on` handlers become native listeners, and `bind`
 * runs on the element. It knows no behavior.
 */
export const PartView = ({
  instance,
  slot,
  tag,
  props,
}: {
  readonly instance: Instance;
  readonly slot: SlotDefinition;
  readonly tag: string;
  readonly props: PartViewProps;
}) => {
  const { children, render, ref: authorRef, scope, ...rest } = props;
  const declared = slot.props ?? {};
  const keyProp = Object.keys(declared).find(name => declared[name] === 'key');
  const key = keyProp === undefined ? '' : joinPath(prefixOf(scope), String(rest[keyProp]));
  // The declared props go to the slot only. The slot also reads the DOM props, as `type` and `value`.
  const domProps = Object.fromEntries(Object.entries(rest).filter(([name]) => !(name in declared)));

  const view = useSelector(
    instance.store,
    state => {
      const part = { id: instance.id, key, props: rest, api: instance };
      if (slot.present && !slot.present(state, part)) return null;
      return { state: slot.state?.(state, part) ?? {}, attrs: slot.attrs?.(state, part) ?? {} };
    },
    { compare: sameView },
  );

  // The listeners attach once per element. They read the props of the last commit.
  const latestPropsRef = useRef(rest);
  const latestValueRef = useRef(view?.attrs.value);
  const elementRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    latestPropsRef.current = rest;
    const value = view?.attrs.value;
    latestValueRef.current = value;
    // Preact writes the value of a single select itself.
    const element = elementRef.current;
    if (Array.isArray(value) && element instanceof HTMLSelectElement) selectOptions(element, value);
  });

  const attach = useCallback(
    (element: HTMLElement | null) => {
      elementRef.current = element;
      if (!element) return;
      const part = () => ({ id: instance.id, key, props: latestPropsRef.current, api: instance });
      const removers = Object.entries(slot.on ?? {}).map(([event, handler]) => {
        const listener = (domEvent: Event) => handler(domEvent, { ...part(), element });
        element.addEventListener(event, listener);
        return () => element.removeEventListener(event, listener);
      });
      const unfollow = followOptions(element, () => latestValueRef.current);
      const unbind = slot.bind?.(element, part());
      return () => {
        unfollow?.();
        unbind?.();
        removers.forEach(remove => remove());
        elementRef.current = null;
      };
    },
    [slot, instance, key],
  );

  // An element keeps its ref on the vnode, and a component gets it as a prop.
  const renderRef = isValidElement(render)
    ? ((render.ref ?? (render.props as { ref?: Ref<HTMLElement> }).ref) as Ref<HTMLElement> | undefined)
    : undefined;
  // oxlint-disable-next-line react/refs -- this builds a ref callback from ref callbacks, and reads no `current`.
  const ref = useMemo(() => mergeRefs(attach, authorRef, renderRef), [attach, authorRef, renderRef]);

  if (!view) return null;

  const content = typeof children === 'function' ? children(view.state) : (children ?? slot.text?.(view.state));
  // The spelling to keep is on the element, not in the state.
  /* oxlint-disable react/refs */
  const attrs =
    'value' in view.attrs ? { ...view.attrs, value: keepSpelling(elementRef, view.attrs.value) } : view.attrs;
  /* oxlint-enable react/refs */
  const elementProps = { ...domProps, ...attrs, ref };

  if (typeof render === 'function') return render({ ...elementProps, children: content }, view.state) as VNode;
  // A `children` prop, even `undefined`, replaces the `value` of a `<textarea>` in server HTML.
  const withContent = content === undefined ? elementProps : { ...elementProps, children: content };
  if (isValidElement(render)) return cloneElement(render, withContent);
  return createElement(tag, withContent);
};
