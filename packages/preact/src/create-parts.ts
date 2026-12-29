import type { AnyForm, PartsOf } from '@oxform/core';
import { adapterControlsOf } from '@oxform/core/adapter';
import { createElement, type ComponentChildren } from 'preact';
import { useId, useLayoutEffect, useState } from 'preact/hooks';
import { contextOf, slotsOfForm } from '#context';
import { createHooks } from '#hooks';
import { PartView, type Instance, type PartViewProps } from '#part-view';
import type { FormHooks, PartComponents, PartElements, RootComponent } from '#types';

type FormLike = { create(options?: Record<string, unknown>): Instance };

const capitalize = (name: string) => `${name.charAt(0).toUpperCase()}${name.slice(1)}`;

/**
 * The Preact parts of a form: `Root`, and one component per slot. Everything a part does comes from its slot, so
 * the adapter knows no behavior.
 */
export const createParts = (<F extends AnyForm, const Elements extends PartElements<PartsOf<F>> = {}>(
  form: F,
  elements?: Elements,
) => {
  const slots = slotsOfForm(form);
  const overrides = (elements ?? {}) as Readonly<Record<string, string>>;
  for (const name of Object.keys(overrides))
    if (!(name in slots)) throw new Error(`oxform: the form has no part "${name}".`);
  const tagOf = (name: string) => overrides[name] ?? slots[name]!.element ?? 'div';
  const FormContext = contextOf(form);
  const hooks = createHooks(form);
  const { useForm } = hooks;

  const parts: Record<string, unknown> = {};
  for (const [name, slot] of Object.entries(slots)) {
    if (name === 'root') continue;
    parts[capitalize(name)] = (props: PartViewProps) =>
      createElement(PartView, { instance: useForm(), slot, tag: tagOf(name), props });
  }

  const Root = ({
    form: provided,
    options: given,
    children,
    ...domProps
  }: Record<string, unknown> & {
    form?: Instance;
    options?: Record<string, unknown>;
    children?: ComponentChildren;
  }) => {
    // The id of the framework is hydration-safe. An `id` option of the caller wins.
    const options = { id: useId(), ...given };

    const [instance] = useState(() => provided ?? (form as unknown as FormLike).create(options));
    // An instance that `Root` made follows `options`. A given instance keeps the options of its owner.
    const controls = provided ? undefined : adapterControlsOf(instance);
    useLayoutEffect(() => controls?.setOptions(options));
    // A layout effect: Preact drops a passive effect that is still pending at unmount, and its cleanup with it.
    useLayoutEffect(() => () => controls?.unmount(), [controls]);

    const content = slots.root
      ? createElement(PartView, { instance, slot: slots.root, tag: tagOf('root'), props: { ...domProps, children } })
      : children;
    return createElement(FormContext.Provider, { value: instance }, content);
  };

  return { ...parts, Root, ...hooks };
}) as unknown as <F extends AnyForm, const Elements extends PartElements<PartsOf<F>> = {}>(
  form: F,
  elements?: Elements,
) => PartComponents<F, Elements> & { readonly Root: RootComponent<F, Elements> } & FormHooks<F>;
