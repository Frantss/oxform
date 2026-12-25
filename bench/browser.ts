import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright';
import { build, type PluginOption } from 'vite';
import { formatMs, formatRatio, loadBaselineJson, summarize, type SampleSummary } from './stats.ts';

export interface RenderCountInvariant {
  readonly framework: string;
  readonly editedField: string;
  readonly editedFieldRenders: number;
  readonly siblingFieldsChecked: number;
  readonly siblingFieldsRendered: number;
  readonly passed: boolean;
}

export interface BrowserBenchReport {
  readonly browserVersion: string;
  readonly benchmarks: SampleSummary[];
  readonly renderCountInvariant: RenderCountInvariant;
}

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const workDir = resolve(here, 'dist', 'browser-apps');

const reactEntrySource = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { defineForm } from '@oxform/core';
import { standard } from '@oxform/core/presets';
import { createParts } from '@oxform/react';
import { defaultList, defaultNested50, listSchema, nested50Schema } from '${resolve(here, 'fixtures.ts').replaceAll('\\', '/')}';

const nestedForm = defineForm({ schema: nested50Schema, defaultValues: defaultNested50() })
  .extend(standard)
  .configure({ error: { blur: nested50Schema, submit: nested50Schema } });
const NestedParts = createParts(nestedForm, { fieldError: 'span' });

const listForm = defineForm({ schema: listSchema, defaultValues: defaultList(500) })
  .extend(standard)
  .configure({ error: { submit: listSchema } });
const ListParts = createParts(listForm, { fieldError: 'span' });

const sections = ['s0', 's1', 's2', 's3', 's4'];
const fields = ['f0', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9'];
const allPaths = sections.flatMap(s => fields.map(f => s + '.' + f));

const renderCounts = Object.create(null);

const TrackedField = React.memo(function TrackedField({ name }) {
  return React.createElement(NestedParts.Field, {
    name,
    render: (props, state) => {
      renderCounts[name] = (renderCounts[name] || 0) + 1;
      return React.createElement('input', {
        ...props,
        'data-path': name,
        'data-dirty': String(state.dirty),
      });
    },
  });
});

let onMounted = null;

function Nested50App() {
  React.useLayoutEffect(() => {
    onMounted?.();
    onMounted = null;
  }, []);
  return React.createElement(
    NestedParts.Root,
    { noValidate: true },
    allPaths.map(path => React.createElement(TrackedField, { key: path, name: path })),
  );
}

function ListRows() {
  const form = ListParts.useForm();
  const ids = ListParts.useSelector(state => state.values.items.map((_, index) => index));
  return React.createElement(
    'div',
    null,
    React.createElement(
      'button',
      {
        type: 'button',
        id: 'remove-first',
        onClick: () => form.arrays.remove('items', 0),
      },
      'Remove 0',
    ),
    ids.map(index =>
      React.createElement(
        'div',
        { key: index },
        React.createElement(ListParts.Field, {
          name: 'items.' + index + '.lender',
          'data-row': index,
        }),
      ),
    ),
  );
}

function List500App() {
  React.useLayoutEffect(() => {
    onMounted?.();
    onMounted = null;
  }, []);
  return React.createElement(ListParts.Root, { noValidate: true }, React.createElement(ListRows));
}

let activeRoot = null;
const afterPaintTask = () =>
  new Promise(resolve => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => resolve();
    channel.port2.postMessage(null);
  });

window.__bench = {
  async mount(mode) {
    const container = document.getElementById('app');
    if (activeRoot) {
      activeRoot.unmount();
      activeRoot = null;
      await afterPaintTask();
    }
    for (const key of Object.keys(renderCounts)) delete renderCounts[key];
    return new Promise(resolve => {
      const start = performance.now();
      onMounted = () => resolve(performance.now() - start);
      activeRoot = createRoot(container);
      activeRoot.render(React.createElement(mode === 'nested50' ? Nested50App : List500App));
    });
  },
  resetRenderCounts() {
    for (const key of Object.keys(renderCounts)) renderCounts[key] = 0;
  },
  getRenderCounts() {
    return { ...renderCounts };
  },
  afterCommit: afterPaintTask,
};
`;

const solidEntrySource = `
import { For } from 'solid-js';
import { render } from '@solidjs/web';
import { defineForm } from '@oxform/core';
import { standard } from '@oxform/core/presets';
import { createParts } from '@oxform/solid';
import { defaultList, defaultNested50, listSchema, nested50Schema } from '${resolve(here, 'fixtures.ts').replaceAll('\\', '/')}';

const nestedForm = defineForm({ schema: nested50Schema, defaultValues: defaultNested50() })
  .extend(standard)
  .configure({ error: { blur: nested50Schema, submit: nested50Schema } });
const NestedParts = createParts(nestedForm, { fieldError: 'span' });

const listForm = defineForm({ schema: listSchema, defaultValues: defaultList(500) })
  .extend(standard)
  .configure({ error: { submit: listSchema } });
const ListParts = createParts(listForm, { fieldError: 'span' });

const sections = ['s0', 's1', 's2', 's3', 's4'];
const fields = ['f0', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9'];
const allPaths = sections.flatMap(s => fields.map(f => s + '.' + f));

function Nested50App() {
  return (
    <NestedParts.Root novalidate>
      <For each={allPaths}>{path => <NestedParts.Field name={path} data-path={path} />}</For>
    </NestedParts.Root>
  );
}

function ListRows() {
  const form = ListParts.useForm();
  const count = ListParts.useSelector(state => state.values.items.length);
  const indices = () => Array.from({ length: count() }, (_, index) => index);
  return (
    <div>
      <button type='button' id='remove-first' onClick={() => form.arrays.remove('items', 0)}>
        Remove 0
      </button>
      <For each={indices()}>
        {index => (
          <div>
            <ListParts.Field name={\`items.\${index}.lender\`} data-row={index} />
          </div>
        )}
      </For>
    </div>
  );
}

function List500App() {
  return (
    <ListParts.Root novalidate>
      <ListRows />
    </ListParts.Root>
  );
}

let dispose = null;
const afterPaintTask = () =>
  new Promise(resolve => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => resolve();
    channel.port2.postMessage(null);
  });

window.__bench = {
  async mount(mode) {
    const container = document.getElementById('app');
    if (dispose) {
      dispose();
      dispose = null;
    }
    container.innerHTML = '';
    const start = performance.now();
    dispose = render(() => (mode === 'nested50' ? <Nested50App /> : <List500App />), container);
    const elapsed = performance.now() - start;
    await afterPaintTask();
    return elapsed;
  },
  afterCommit: afterPaintTask,
};
`;

const htmlTemplate = (scriptName: string) =>
  `<!doctype html><html><body><div id="app"></div><script type="module" src="./${scriptName}"></script></body></html>`;

const buildApp = async (framework: 'react' | 'solid') => {
  const srcDir = resolve(workDir, `${framework}-src`);
  const outDir = resolve(workDir, framework);
  mkdirSync(srcDir, { recursive: true });
  mkdirSync(outDir, { recursive: true });

  const entryFile = framework === 'react' ? 'main.js' : 'main.tsx';
  writeFileSync(resolve(srcDir, entryFile), framework === 'react' ? reactEntrySource : solidEntrySource, 'utf8');
  writeFileSync(resolve(srcDir, 'index.html'), htmlTemplate(entryFile), 'utf8');

  const plugins: PluginOption[] = [];
  if (framework === 'solid') {
    const solidPluginPath = resolve(root, 'examples/solid/node_modules/@solidjs/vite-plugin/dist/esm/index.mjs');
    const solidPluginModule = (await import(pathToFileURL(solidPluginPath).href)) as { default: () => PluginOption };
    plugins.push(solidPluginModule.default());
  }

  const reactNm = resolve(root, 'examples/react/node_modules');
  const solidNm = resolve(root, 'examples/solid/node_modules');

  await build({
    configFile: false,
    logLevel: 'silent',
    root: srcDir,
    base: './',
    plugins,
    resolve: {
      alias: [
        { find: /^@oxform\/core$/u, replacement: resolve(root, 'packages/core/dist/index.js') },
        {
          find: /^@oxform\/core\/(adapter|behaviors|presets)$/u,
          replacement: resolve(root, 'packages/core/dist/$1.js'),
        },
        { find: /^@oxform\/react$/u, replacement: resolve(root, 'packages/react/dist/index.js') },
        { find: /^@oxform\/solid$/u, replacement: resolve(root, 'packages/solid/dist/index.js') },
        ...(framework === 'react'
          ? [
              { find: /^react$/u, replacement: resolve(reactNm, 'react/index.js') },
              { find: /^react-dom\/client$/u, replacement: resolve(reactNm, 'react-dom/client.js') },
              { find: /^react-dom$/u, replacement: resolve(reactNm, 'react-dom/index.js') },
              { find: /^react\/jsx-runtime$/u, replacement: resolve(reactNm, 'react/jsx-runtime.js') },
            ]
          : [
              { find: /^solid-js$/u, replacement: resolve(solidNm, 'solid-js/dist/solid.js') },
              { find: /^@solidjs\/web$/u, replacement: resolve(solidNm, '@solidjs/web/dist/web.js') },
            ]),
      ],
    },
    build: {
      outDir,
      emptyOutDir: true,
      minify: 'oxc',
      sourcemap: false,
    },
  });
};

const mimeTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

const startServer = (baseDir: string) =>
  new Promise<{ url: string; close: () => Promise<void> }>((resolvePromise, reject) => {
    const server = createServer((req, res) => {
      const reqPath = (req.url ?? '/').split('?')[0];
      const filePath = resolve(baseDir, `.${reqPath}`);
      try {
        const content = readFileSync(filePath);
        res.writeHead(200, { 'content-type': mimeTypes[extname(filePath)] ?? 'application/octet-stream' });
        res.end(content);
      } catch {
        res.writeHead(404);
        res.end('Not found');
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolvePromise({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise(done => server.close(() => done())),
      });
    });
  });

const launchBrowser = async (): Promise<Browser> => {
  try {
    return await chromium.launch({ headless: true });
  } catch {
    return await chromium.launch({ headless: true, channel: 'chrome' });
  }
};

const measureKeystrokes = async (page: Page, selector: string, warmup: number, samples: number): Promise<number[]> => {
  const input = page.locator(selector);
  await input.focus();

  for (let i = 0; i < warmup; i += 1) {
    await input.fill(`warmup-${i}`);
  }

  const timings: number[] = [];
  for (let i = 0; i < samples; i += 1) {
    const ms = await page.evaluate(
      async ({ sel, val }) => {
        const el = document.querySelector<HTMLInputElement>(sel);
        if (!el) throw new Error(`Missing element ${sel}`);
        const start = performance.now();
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, val);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        await (window as unknown as { __bench: { afterCommit: () => Promise<void> } }).__bench.afterCommit();
        return performance.now() - start;
      },
      { sel: selector, val: `sample-${i}` },
    );
    timings.push(ms);
  }

  return timings;
};

const measureRemoveFirstRow = async (page: Page, samples: number): Promise<number[]> => {
  const timings: number[] = [];
  for (let i = 0; i < samples; i += 1) {
    const ms = await page.evaluate(async () => {
      const btn = document.getElementById('remove-first');
      if (!btn) throw new Error('Missing #remove-first');
      const start = performance.now();
      btn.click();
      await (window as unknown as { __bench: { afterCommit: () => Promise<void> } }).__bench.afterCommit();
      return performance.now() - start;
    });
    timings.push(ms);
  }
  return timings;
};

export const runBrowserBenchmarks = async (): Promise<BrowserBenchReport> => {
  mkdirSync(workDir, { recursive: true });
  await buildApp('react');
  await buildApp('solid');

  const server = await startServer(workDir);
  const browser = await launchBrowser();
  const browserVersion = browser.version();
  const benchmarks: SampleSummary[] = [];
  let renderCountInvariant: RenderCountInvariant = {
    framework: 'react',
    editedField: 's2.f5',
    editedFieldRenders: 0,
    siblingFieldsChecked: 0,
    siblingFieldsRendered: 0,
    passed: false,
  };

  try {
    for (const framework of ['react', 'solid'] as const) {
      const suite = framework === 'react' ? 'Browser — React 19' : 'Browser — Solid 2';
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const errors: string[] = [];
      page.on('pageerror', err => errors.push(err.message));

      await page.goto(`${server.url}/${framework}/index.html`, { waitUntil: 'load' });

      const mount50: number[] = [];
      for (let i = 0; i < 12; i += 1) {
        const ms = await page.evaluate(() =>
          (window as unknown as { __bench: { mount: (m: string) => Promise<number> } }).__bench.mount('nested50'),
        );
        if (i >= 2) mount50.push(ms);
      }
      benchmarks.push(summarize(suite, `browser(${framework}): mount nested-50`, mount50));

      if (framework === 'react') {
        const target = page.locator('input[data-path="s2.f5"]');
        await target.focus();
        await page.evaluate(() =>
          (window as unknown as { __bench: { afterCommit: () => Promise<void> } }).__bench.afterCommit(),
        );
        await page.evaluate(() =>
          (window as unknown as { __bench: { resetRenderCounts: () => void } }).__bench.resetRenderCounts(),
        );
        await page.evaluate(async () => {
          const el = document.querySelector<HTMLInputElement>('input[data-path="s2.f5"]');
          if (!el) throw new Error('Missing s2.f5');
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, 'edited-once');
          el.dispatchEvent(new Event('input', { bubbles: true }));
          await (window as unknown as { __bench: { afterCommit: () => Promise<void> } }).__bench.afterCommit();
        });
        const counts = await page.evaluate(() =>
          (
            window as unknown as { __bench: { getRenderCounts: () => Record<string, number> } }
          ).__bench.getRenderCounts(),
        );
        const siblingEntries = Object.entries(counts).filter(([key]) => key !== 's2.f5');
        const siblingRendered = siblingEntries.filter(([, count]) => count > 0).length;
        const editedRenders = counts['s2.f5'] ?? 0;
        renderCountInvariant = {
          framework: 'react',
          editedField: 's2.f5',
          editedFieldRenders: editedRenders,
          siblingFieldsChecked: siblingEntries.length,
          siblingFieldsRendered: siblingRendered,
          passed: editedRenders === 1 && siblingRendered === 0 && siblingEntries.length === 49,
        };
      }

      const keystroke50 = await measureKeystrokes(page, 'input[data-path="s2.f5"]', 5, 25);
      benchmarks.push(summarize(suite, `browser(${framework}): keystroke nested-50`, keystroke50));

      const mount500: number[] = [];
      for (let i = 0; i < 7; i += 1) {
        const ms = await page.evaluate(() =>
          (window as unknown as { __bench: { mount: (m: string) => Promise<number> } }).__bench.mount('list500'),
        );
        if (i >= 2) mount500.push(ms);
      }
      benchmarks.push(summarize(suite, `browser(${framework}): mount list-500`, mount500));

      const keystroke500 = await measureKeystrokes(page, 'input[data-row="250"]', 3, 15);
      benchmarks.push(summarize(suite, `browser(${framework}): keystroke list-500`, keystroke500));

      const remove500 = await measureRemoveFirstRow(page, 10);
      benchmarks.push(summarize(suite, `browser(${framework}): remove row 0 (list-500)`, remove500));

      if (errors.length > 0) {
        throw new Error(`Browser page errors in ${framework}: ${errors.join('; ')}`);
      }
      await page.close();
    }
  } finally {
    await browser.close();
    await server.close();
    rmSync(workDir, { recursive: true, force: true });
  }

  return { browserVersion, benchmarks, renderCountInvariant };
};

export const printBrowserReport = (report: BrowserBenchReport, baselineRows?: readonly SampleSummary[]): void => {
  const baseByName = new Map(baselineRows?.map(row => [row.name, row.opsPerSec]) ?? []);
  console.log(`\nBrowser Rendering (Chromium ${report.browserVersion}, production Vite build)\n`);
  console.log(
    'Benchmark'.padEnd(44),
    'median'.padStart(10),
    'p95'.padStart(10),
    'RSD'.padStart(8),
    ...(baselineRows ? ['vs baseline'.padStart(14)] : []),
  );
  console.log('-'.repeat(baselineRows ? 92 : 76));
  for (const row of report.benchmarks) {
    console.log(
      row.name.padEnd(44),
      formatMs(row.medianMs).padStart(10),
      formatMs(row.p95Ms).padStart(10),
      `${row.rsdPct.toFixed(1)}%`.padStart(8),
      ...(baselineRows ? [formatRatio(row.opsPerSec, baseByName.get(row.name)).padStart(14)] : []),
    );
  }
  const inv = report.renderCountInvariant;
  console.log(
    `\nRender-count invariant (React 19): ${inv.editedField} rendered ${inv.editedFieldRenders}x, siblings ${inv.siblingFieldsRendered}/${inv.siblingFieldsChecked} -> ${inv.passed ? 'PASS' : 'FAIL'}`,
  );
};

if (import.meta.main) {
  const report = await runBrowserBenchmarks();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    const baseline = loadBaselineJson<{ browser?: { benchmarks?: SampleSummary[] } }>();
    printBrowserReport(report, baseline?.browser?.benchmarks);
  }
}
