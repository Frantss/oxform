import type { StandardSchemaV1 } from '@standard-schema/spec';
import { defineExtension, defineForm, type Extendable } from '@oxform/core';
import { standard } from '@oxform/core/presets';
import { hydrate, render, type ComponentChildren } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { useLayoutEffect, useState } from 'preact/hooks';
import { act } from 'preact/test-utils';
import { describe, expect, it, vi } from 'vite-plus/test';
import { userEvent } from 'vite-plus/test/browser';
import { createParts } from './create-parts';

type Values = { name: string; age: number | undefined; tags: string[]; bio: string };

/** Counts the unmounts of an instance. */
const probe = <V,>(form: Extendable<V>) =>
  defineExtension(form, {
    name: 'probe',
    api: context => {
      const cleanup = vi.fn();
      context.onDestroy(cleanup);
      return { probe: { cleanup } };
    },
  });

const form = defineForm({
  schema: {} as StandardSchemaV1<Values>,
  defaultValues: { name: '', age: undefined, tags: ['b'], bio: 'Hello' } as Values,
})
  .extend(standard)
  .extend(probe);

const { Root, Field } = createParts(form);

const Tags = () => (
  <Field name='tags' aria-label='Tags' render={<select multiple />}>
    <option value='a'>a</option>
    <option value='b'>b</option>
    <option value='c'>c</option>
  </Field>
);

const setup = () => {
  const instance = form.create();
  const container = document.body.appendChild(document.createElement('div'));
  const mount = (view: ComponentChildren) => void act(() => render(<Root form={instance}>{view}</Root>, container));

  return {
    instance,
    container,
    mount,
    control: <Element extends HTMLElement = HTMLInputElement>(label: string) => container.querySelector(`[aria-label="${label}"]`) as Element,
    [Symbol.dispose]: () => {
      void act(() => render(null, container));
      container.remove();
    },
  };
};

const selected = (select: HTMLSelectElement) => Array.from(select.selectedOptions, option => option.value);

describe('native behavior', () => {
  it('writes on input, keeps the change handler of the author native, and marks the field on blur', async () => {
    using subject = setup();
    const onChange = vi.fn();
    subject.mount(
      <>
        <Field name='name' aria-label='Name' onChange={onChange} />
        <button type='button'>Elsewhere</button>
      </>,
    );
    const input = subject.control('Name');
    await userEvent.type(input, 'Ada');

    expect([subject.instance.values.get('name'), onChange.mock.calls.length]).toEqual(['Ada', 0]);

    await userEvent.click(subject.container.querySelector('button')!);

    expect([onChange.mock.calls.length, subject.instance.field('name').state.status.blurred]).toEqual([1, true]);
  });

  it('does not rewrite the text of an input during an IME composition', async () => {
    using subject = setup();
    subject.mount(<Field name='name' aria-label='Name' />);
    const input = subject.control('Name');
    const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!;
    const writes = vi.fn();
    descriptor.set!.call(input, 'に');
    Object.defineProperty(input, 'value', {
      configurable: true,
      get: () => descriptor.get!.call(input) as string,
      set: value => {
        writes(value);
        descriptor.set!.call(input, value);
      },
    });
    await act(() => {
      input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, data: 'に' }));
    });

    expect([subject.instance.values.get('name'), input.value, writes.mock.calls]).toEqual(['に', 'に', []]);
  });

  it('keeps the spelling of a number while the user types it', async () => {
    using subject = setup();
    subject.mount(<Field name='age' aria-label='Age' type='number' step='any' />);
    const input = subject.control('Age');
    await userEvent.type(input, '1.05');

    expect([input.value, subject.instance.values.get('age')]).toEqual(['1.05', 1.05]);

    await act(() => void subject.instance.values.set('age', 7));

    expect(input.value).toBe('7');
  });

  it('selects the options of a multiple select, and follows the value', async () => {
    using subject = setup();
    subject.mount(<Tags />);
    const select = subject.control<HTMLSelectElement>('Tags');

    expect(selected(select)).toEqual(['b']);

    await act(() => void subject.instance.values.set('tags', ['a', 'c']));

    expect(selected(select)).toEqual(['a', 'c']);

    subject.mount(<Tags />);

    expect(selected(select)).toEqual(['a', 'c']);
  });

  it.each([
    { name: 'multiple', multiple: true },
    { name: 'single', multiple: false },
  ])('selects an option of a $name select that a child adds with its own render', async ({ multiple }) => {
    using subject = setup();
    let add!: () => void;
    /** Only this component renders when the option arrives, not the part around it. */
    const LateOption = () => {
      const [ready, setReady] = useState(false);
      useLayoutEffect(() => void (add = () => setReady(true)), []);
      return (
        <>
          <option value='a'>a</option>
          {ready && <option value='z'>z</option>}
        </>
      );
    };
    const name = multiple ? 'tags' : 'name';
    await act(() => void subject.instance.values.set(name, multiple ? ['a', 'z'] : 'z'));
    subject.mount(
      <Field name={name} aria-label='Late' render={<select multiple={multiple} />}>
        <LateOption />
      </Field>,
    );
    const select = subject.control<HTMLSelectElement>('Late');

    await act(() => add());

    await vi.waitFor(() => expect(selected(select)).toEqual(multiple ? ['a', 'z'] : ['z']));
  });

  it('gives separate roots the same ids, and distinct ids with an id option that hydrates', async () => {
    const containers = [0, 1].map(() => document.body.appendChild(document.createElement('div')));
    const idsOf = () => containers.map(container => container.querySelector('input')!.id);
    const view = (id?: string) => (
      <Root options={id ? { id } : {}}>
        <Field name='name' />
      </Root>
    );
    for (const container of containers) await act(() => render(view(), container));
    const [first, second] = idsOf();

    expect(first).toBe(second);

    for (const container of containers) await act(() => render(null, container));
    const names = ['billing', 'shipping'];
    containers.forEach((container, index) => (container.innerHTML = renderToString(view(names[index]))));
    const served = idsOf();
    for (const [index, container] of containers.entries()) await act(() => hydrate(view(names[index]), container));

    expect([served, idsOf()]).toEqual([
      ['billing-name', 'shipping-name'],
      ['billing-name', 'shipping-name'],
    ]);
    for (const container of containers) {
      await act(() => render(null, container));
      container.remove();
    }
  });

  it.each([
    { name: 'another element', render: <div /> },
    { name: 'no element', render: () => <output>custom</output> },
  ])('accepts an array value on a custom field with $name', async ({ render: custom }) => {
    using subject = setup();
    subject.mount(<Field name='tags' render={custom} />);

    await act(() => void subject.instance.values.set('tags', ['a', 'c']));

    expect(subject.instance.values.get('tags')).toEqual(['a', 'c']);
  });

  it('runs the cleanups of its instance and lets go of the element when Root leaves at once', () => {
    const container = document.body.appendChild(document.createElement('div'));
    let instance!: ReturnType<ReturnType<typeof createParts<typeof form>>['useForm']>;
    const parts = createParts(form);
    const Expose = () => {
      instance = parts.useForm();
      return null;
    };
    // No `act`: the passive effects of this render are still pending at the unmount.
    render(
      <parts.Root>
        <Expose />
        <parts.Field name='name' />
      </parts.Root>,
      container,
    );
    render(null, container);
    container.remove();

    expect([instance.probe.cleanup.mock.calls.length, instance.field('name').state.ref]).toEqual([1, null]);
  });

  it('follows the options of Root, and keeps the instance through a render of its parent', async () => {
    const onSubmit = vi.fn();
    const container = document.body.appendChild(document.createElement('div'));
    const App = () => {
      const [name, setName] = useState('first');
      return (
        <Root options={{ onSubmit: () => onSubmit(name) }}>
          <Field name='name' aria-label='Name' />
          <button type='button' onClick={() => setName('second')}>
            Rename
          </button>
        </Root>
      );
    };
    void act(() => render(<App />, container));
    const input = container.querySelector('input')!;
    await userEvent.type(input, 'Ada');
    await act(() => container.querySelector('button')!.click());
    await act(() => container.querySelector('form')!.requestSubmit());

    await vi.waitFor(() => expect(onSubmit.mock.calls).toEqual([['second']]));
    expect([container.querySelector('input'), input.value]).toEqual([input, 'Ada']);
    void act(() => render(null, container));
    container.remove();
  });

  it('hydrates a textarea and a multiple select from server HTML, then updates them', async () => {
    const instance = form.create({ id: 'hydrated' });
    const view = (
      <Root form={instance}>
        <Field name='bio' aria-label='Bio' render={<textarea />} />
        <Tags />
      </Root>
    );
    const container = document.body.appendChild(document.createElement('div'));
    container.innerHTML = renderToString(view);
    const textarea = container.querySelector('textarea')!;

    expect(textarea.value).toBe('Hello');

    await act(() => hydrate(view, container));
    const select = container.querySelector('select')!;

    expect([container.querySelector('textarea'), textarea.value, selected(select)]).toEqual([textarea, 'Hello', ['b']]);

    await act(() => {
      instance.values.set('bio', 'Bye');
      instance.values.set('tags', ['a']);
    });

    expect([textarea.value, selected(select)]).toEqual(['Bye', ['a']]);
    void act(() => render(null, container));
    container.remove();
  });
});
