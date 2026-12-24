import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib';
import { build } from 'vite';
import { formatBytes, formatDeltaPct, loadBaselineJson } from './stats.ts';

export interface BundleResult {
  readonly name: string;
  readonly category: 'Core' | 'Adapters';
  readonly withDeps: { readonly raw: number; readonly gzip: number; readonly brotli: number };
  readonly oxformOnly: { readonly raw: number; readonly gzip: number; readonly brotli: number };
}

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const workDir = resolve(here, 'dist', 'bundle-entries');

const profiles: readonly { name: string; category: 'Core' | 'Adapters'; code: string }[] = [
  {
    name: '@oxform/core (minimal: values)',
    category: 'Core',
    code: `
      import { defineForm } from '@oxform/core';
      import { values } from '@oxform/core/behaviors';
      export const form = defineForm({ defaultValues: { a: '' } }).extend(values);
    `,
  },
  {
    name: '@oxform/core (sign-in chain)',
    category: 'Core',
    code: `
      import { defineForm, slots } from '@oxform/core';
      import {
        check,
        events,
        fieldErrorSlots,
        rootSlots,
        status,
        submit,
        submitSlots,
        validation,
        values,
      } from '@oxform/core/behaviors';
      export const form = defineForm({ defaultValues: { email: '', password: '' } })
        .extend(values)
        .extend(validation)
        .extend(check('error', { blocking: true, exclusive: true }))
        .extend(status)
        .extend(events)
        .extend(submit)
        .extend(slots(slot => ({ ...rootSlots(slot), ...fieldErrorSlots(slot), ...submitSlots(slot) })));
    `,
  },
  {
    name: '@oxform/core (standard preset)',
    category: 'Core',
    code: `
      import { defineForm } from '@oxform/core';
      import { standard } from '@oxform/core/presets';
      export const form = defineForm({ defaultValues: { email: '', items: [] } }).extend(standard);
    `,
  },
  {
    name: '@oxform/react + sign-in chain',
    category: 'Adapters',
    code: `
      import { defineForm, slots } from '@oxform/core';
      import {
        check,
        events,
        fieldErrorSlots,
        rootSlots,
        status,
        submit,
        submitSlots,
        validation,
        values,
      } from '@oxform/core/behaviors';
      import { createParts } from '@oxform/react';
      const form = defineForm({ defaultValues: { email: '', password: '' } })
        .extend(values)
        .extend(validation)
        .extend(check('error', { blocking: true, exclusive: true }))
        .extend(status)
        .extend(events)
        .extend(submit)
        .extend(slots(slot => ({ ...rootSlots(slot), ...fieldErrorSlots(slot), ...submitSlots(slot) })));
      export const parts = createParts(form);
    `,
  },
  {
    name: '@oxform/react + standard preset',
    category: 'Adapters',
    code: `
      import { defineForm } from '@oxform/core';
      import { standard } from '@oxform/core/presets';
      import { createParts } from '@oxform/react';
      const form = defineForm({ defaultValues: { email: '', items: [] } }).extend(standard);
      export const parts = createParts(form);
    `,
  },
  {
    name: '@oxform/solid (v1) + standard preset',
    category: 'Adapters',
    code: `
      import { defineForm } from '@oxform/core';
      import { standard } from '@oxform/core/presets';
      import { createParts } from '@oxform/solid';
      const form = defineForm({ defaultValues: { email: '', items: [] } }).extend(standard);
      export const parts = createParts(form);
    `,
  },
  {
    name: '@oxform/solid/v2 + standard preset',
    category: 'Adapters',
    code: `
      import { defineForm } from '@oxform/core';
      import { standard } from '@oxform/core/presets';
      import { createParts } from '@oxform/solid/v2';
      const form = defineForm({ defaultValues: { email: '', items: [] } }).extend(standard);
      export const parts = createParts(form);
    `,
  },
];

const measureEntry = async (entryPath: string, external: string[]) => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    resolve: {
      alias: [
        { find: /^@oxform\/core$/u, replacement: resolve(root, 'packages/core/dist/index.js') },
        {
          find: /^@oxform\/core\/(adapter|behaviors|presets)$/u,
          replacement: resolve(root, 'packages/core/dist/$1.js'),
        },
        { find: /^@oxform\/react$/u, replacement: resolve(root, 'packages/react/dist/index.js') },
        { find: /^@oxform\/solid$/u, replacement: resolve(root, 'packages/solid/dist/index.js') },
        { find: /^@oxform\/solid\/v2$/u, replacement: resolve(root, 'packages/solid/dist/v2/index.js') },
      ],
    },
    build: {
      write: false,
      minify: 'oxc',
      sourcemap: false,
      lib: {
        entry: entryPath,
        formats: ['es'],
      },
      rolldownOptions: {
        external,
      },
    },
  });

  const outputs = Array.isArray(output) ? output : [output];
  let total = '';
  for (const item of outputs) {
    if (!('output' in item)) continue;
    for (const chunk of item.output) {
      if (chunk.type === 'chunk') total += chunk.code;
    }
  }

  const buf = Buffer.from(total, 'utf8');
  const gzip = gzipSync(buf, { level: 9 }).length;
  const brotli = brotliCompressSync(buf, {
    params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11 },
  }).length;

  return { raw: buf.length, gzip, brotli };
};

export const runBundleBenchmarks = async (): Promise<BundleResult[]> => {
  mkdirSync(workDir, { recursive: true });
  const results: BundleResult[] = [];
  const frameworkPeers = ['react', 'react-dom', 'react/jsx-runtime', 'solid-js', 'solid-js/web', '@solidjs/web'];
  const allExternal = [...frameworkPeers, '@tanstack/store', '@tanstack/react-store'];

  try {
    for (let index = 0; index < profiles.length; index += 1) {
      const profile = profiles[index];
      const entryPath = resolve(workDir, `entry-${index}.mjs`);
      writeFileSync(entryPath, profile.code, 'utf8');

      const withDeps = await measureEntry(entryPath, frameworkPeers);
      const oxformOnly = await measureEntry(entryPath, allExternal);

      results.push({ name: profile.name, category: profile.category, withDeps, oxformOnly });
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }

  return results;
};

export const printBundleReport = (results: readonly BundleResult[], baseline?: readonly BundleResult[]): void => {
  const baseByName = new Map(baseline?.map(item => [item.name, item.oxformOnly.gzip]) ?? []);
  console.log('\nBundle Size (ESM, minified; framework peers externalized)\n');
  console.log(
    'Profile'.padEnd(40),
    '+deps min'.padStart(10),
    '+deps gz'.padStart(10),
    'oxform gz'.padStart(10),
    'oxform br'.padStart(10),
    ...(baseline ? ['vs base'.padStart(10)] : []),
  );
  console.log('-'.repeat(baseline ? 96 : 84));
  for (const r of results) {
    console.log(
      r.name.padEnd(40),
      formatBytes(r.withDeps.raw).padStart(10),
      formatBytes(r.withDeps.gzip).padStart(10),
      formatBytes(r.oxformOnly.gzip).padStart(10),
      formatBytes(r.oxformOnly.brotli).padStart(10),
      ...(baseline ? [formatDeltaPct(r.oxformOnly.gzip, baseByName.get(r.name)).padStart(10)] : []),
    );
  }
};

if (import.meta.main) {
  const results = await runBundleBenchmarks();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(results, null, 2));
  } else {
    const baseline = loadBaselineJson<{ bundle?: BundleResult[] }>();
    printBundleReport(results, baseline?.bundle);
  }
}
