import type { Driver, Mounted, ViewName, ViewProps } from '@oxform/adapter-parity/driver';
import { fixtures } from '@oxform/adapter-parity/fixtures';
import { hydrate, render as renderTree, type ComponentType } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { act } from 'preact/test-utils';
import { createParts } from '../export/index';
import { views } from './views';

/** What the views of one mount report: the instance they expose and the renders they count. */
const session = () => {
  const counts = new Map<string, number>();
  const state = {
    instance: undefined as unknown,
    counts,
    base: {
      expose: (instance: unknown) => void (state.instance = instance),
      count: (probe: string) => void counts.set(probe, (counts.get(probe) ?? 0) + 1),
    } satisfies ViewProps,
  };
  return state;
};

const treeOf = (view: ViewName, props: object, base: ViewProps) => {
  const View = views[view] as ComponentType<object> | undefined;
  if (!View) throw new Error(`The Preact parity driver has no "${view}" view.`);
  return <View {...base} {...props} />;
};

/** Runs a render and flushes its updates and effects. */
const committed = async (render: () => void) => {
  await act(render);
};

const mountedOf = (container: HTMLElement, state: ReturnType<typeof session>, view: ViewName) => {
  let unmounted = false;
  const unmount = async () => {
    if (unmounted) return;
    unmounted = true;
    await committed(() => renderTree(null, container));
    container.remove();
  };
  return {
    container,
    get instance() {
      return state.instance;
    },
    rerender: (props: object) => committed(() => renderTree(treeOf(view, props, state.base), container)),
    renders: (probe: string) => state.counts.get(probe) ?? 0,
    unmount,
    [Symbol.asyncDispose]: unmount,
  } as Mounted<any>;
};

/** The Preact driver of the parity scenarios. */
export const driver: Driver = {
  parts: fixture => Object.keys(createParts(fixtures[fixture])),
  mount: async (view, props = {} as never, options = {}) => {
    const state = session();
    const container = document.body.appendChild(document.createElement('div'));
    const mount = () => committed(() => renderTree(treeOf(view, props, state.base), container));
    await mount();
    // Preact has no strict mode, so mount, unmount and mount.
    if (options.strict) {
      await committed(() => renderTree(null, container));
      await mount();
    }
    return mountedOf(container, state, view);
  },
  renderToString: async (view, props = {} as never) => {
    const state = session();
    const html = renderToString(treeOf(view, props, state.base));
    return { html, instance: state.instance as never };
  },
  hydrate: async (container, view, props = {} as never) => {
    const state = session();
    await committed(() => hydrate(treeOf(view, props, state.base), container));
    return mountedOf(container, state, view);
  },
};
