import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, platform, release } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { printCoreReport, runCoreBenchmarks, type CoreBenchReport } from './benchmark.ts';
import { printBrowserReport, runBrowserBenchmarks, type BrowserBenchReport } from './browser.ts';
import { printBundleReport, runBundleBenchmarks, type BundleResult } from './bundle.ts';
import {
  BASELINE_PATH,
  formatBytes,
  formatDeltaPct,
  formatMs,
  formatRatio,
  formatUs,
  loadBaselineJson,
} from './stats.ts';
import { printTypeReport, runTypeBenchmarks, type TypeBenchResult } from './types.ts';

export interface FullBenchReport {
  readonly meta: {
    readonly timestamp: string;
    readonly commit: string;
    readonly branch: string;
    readonly dirty: boolean;
    readonly node: string;
    readonly os: string;
    readonly cpu: string;
    readonly browser: string;
  };
  readonly bundle: BundleResult[];
  readonly core: CoreBenchReport;
  readonly browser: BrowserBenchReport;
  readonly types: TypeBenchResult[];
}

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

const git = (args: string[]): string => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

const mdTable = (headers: string[], rows: string[][]): string => {
  const sep = headers.map(() => '---');
  return [`| ${headers.join(' | ')} |`, `| ${sep.join(' | ')} |`, ...rows.map(row => `| ${row.join(' | ')} |`)].join(
    '\n',
  );
};

export const formatMarkdownReport = (report: FullBenchReport, baseline?: FullBenchReport): string => {
  const { meta, bundle, core, browser, types } = report;
  const baseBundle = new Map(baseline?.bundle.map(item => [item.name, item]) ?? []);
  const baseCore = new Map(baseline?.core.benchmarks.map(item => [item.name, item]) ?? []);
  const baseBrowser = new Map(baseline?.browser.benchmarks.map(item => [item.name, item]) ?? []);
  const baseTypes = new Map(baseline?.types.map(item => [item.name, item]) ?? []);

  const lines: string[] = [
    '# Oxform Benchmarks',
    '',
    'Measurements of built `dist/` packages produced by `pnpm run bench:all`.',
    '',
    '## Environment',
    '',
    `- **Commit**: \`${meta.commit}\` on \`${meta.branch}\`${meta.dirty ? ' (working tree has uncommitted changes)' : ''}`,
    `- **Date**: ${meta.timestamp}`,
    `- **Runtime**: Node ${meta.node}, Chromium ${meta.browser}`,
    `- **Hardware**: ${meta.cpu} (${meta.os})`,
    ...(baseline ? [`- **Compared against baseline**: \`${baseline.meta.commit}\` (${baseline.meta.timestamp})`] : []),
    '',
    '## 1. Bundle Size (tree-shaking)',
    '',
    'Framework peer dependencies (`react`, `react-dom`, `solid-js`, `@solidjs/web`) are externalized. `With @tanstack` bundles `@tanstack/store` / `@tanstack/react-store`; `Oxform only` externalizes them.',
    '',
    mdTable(
      [
        'Profile',
        'With @tanstack (min)',
        'With @tanstack (gzip)',
        'With @tanstack (br)',
        'Oxform only (gzip)',
        'Oxform only (br)',
        ...(baseline ? ['vs Baseline (gzip)'] : []),
      ],
      bundle.map(item => {
        const row = [
          item.name,
          formatBytes(item.withDeps.raw),
          formatBytes(item.withDeps.gzip),
          formatBytes(item.withDeps.brotli),
          formatBytes(item.oxformOnly.gzip),
          formatBytes(item.oxformOnly.brotli),
        ];
        if (baseline) row.push(formatDeltaPct(item.oxformOnly.gzip, baseBundle.get(item.name)?.oxformOnly.gzip));
        return row;
      }),
    ),
    '',
    '## 2. Core Runtime (Node, `packages/core/dist`)',
    '',
    'Auto-calibrated timed loop with `assert` verification on each case. Subscribed cases attach a live `store.subscribe()` listener so derived slices (such as `status`) recompute on every write, matching UI adapter behavior.',
    '',
    mdTable(
      ['Benchmark', 'Avg', 'Throughput', 'Iterations', ...(baseline ? ['vs Baseline'] : [])],
      core.benchmarks.map(item => {
        const row = [
          `\`${item.name}\``,
          formatUs(item.avgUs),
          `${Math.round(item.opsPerSec).toLocaleString('en-US')}/s`,
          item.iterations.toLocaleString('en-US'),
        ];
        if (baseline) row.push(formatRatio(item.opsPerSec, baseCore.get(item.name)?.opsPerSec));
        return row;
      }),
    ),
    '',
  ];

  if (core.memory) {
    const basePerInstance = baseline?.core.memory?.bytesPerLiveInstance;
    lines.push(
      '### Memory (`nested-50`, `standard` preset)',
      '',
      `- **Instances created**: ${core.memory.instanceCount}`,
      `- **Heap per live instance**: ${formatBytes(core.memory.bytesPerLiveInstance)}${baseline ? ` (${formatDeltaPct(core.memory.bytesPerLiveInstance, basePerInstance)} vs baseline)` : ''}`,
      `- **Heap delta after \`destroy()\` + GC**: ${formatBytes(core.memory.retainedBytesAfterDestroy)}`,
      '',
    );
  }

  const inv = browser.renderCountInvariant;
  lines.push(
    '## 3. Browser Adapter Rendering (Production Build, Headless Chromium)',
    '',
    'Timings measure interaction start to DOM commit (`MessageChannel` tick) on production Vite builds.',
    '',
    mdTable(
      ['Benchmark', 'Median', 'p95', 'IQR', 'RSD', ...(baseline ? ['vs Baseline'] : [])],
      browser.benchmarks.map(item => {
        const row = [
          `\`${item.name}\``,
          formatMs(item.medianMs),
          formatMs(item.p95Ms),
          formatMs(item.iqrMs),
          `${item.rsdPct.toFixed(1)}%`,
        ];
        if (baseline) row.push(formatRatio(item.opsPerSec, baseBrowser.get(item.name)?.opsPerSec));
        return row;
      }),
    ),
    '',
    '### Render-Count Invariant (React 19, `nested-50`)',
    '',
    `- **Edited field (\`${inv.editedField}\`) renders**: ${inv.editedFieldRenders} (expected 1)`,
    `- **Sibling fields rendered**: ${inv.siblingFieldsRendered} / ${inv.siblingFieldsChecked} (expected 0)`,
    `- **Result**: ${inv.passed ? 'PASS' : 'FAIL'}`,
    '',
    '## 4. TypeScript Type-Check Cost (`tsc --noEmit --extendedDiagnostics`)',
    '',
    mdTable(
      [
        'Fixture',
        'Median Check',
        'Median Total',
        'Instantiations',
        'Types',
        'Memory',
        ...(baseline ? ['vs Baseline (instantiations)'] : []),
      ],
      types.map(item => {
        const row = [
          item.name,
          formatMs(item.medianCheckMs),
          formatMs(item.medianTotalMs),
          item.instantiations.toLocaleString('en-US'),
          item.types.toLocaleString('en-US'),
          `${(item.memoryKb / 1024).toFixed(1)} MB`,
        ];
        if (baseline) row.push(formatDeltaPct(item.instantiations, baseTypes.get(item.name)?.instantiations));
        return row;
      }),
    ),
    '',
  );

  return lines.join('\n');
};

const run = async () => {
  const writeReport = process.argv.includes('--write-report');
  const saveBaseline = process.argv.includes('--save-baseline');
  const baseline = saveBaseline ? undefined : loadBaselineJson<FullBenchReport>();

  const bundle = await runBundleBenchmarks();
  printBundleReport(bundle, baseline?.bundle);

  const core = await runCoreBenchmarks();
  printCoreReport(core, baseline?.core.benchmarks);

  const browser = await runBrowserBenchmarks();
  printBrowserReport(browser, baseline?.browser.benchmarks);

  const types = runTypeBenchmarks();
  printTypeReport(types, baseline?.types);

  const report: FullBenchReport = {
    meta: {
      timestamp: new Date().toISOString(),
      commit: git(['rev-parse', '--short', 'HEAD']),
      branch: git(['rev-parse', '--abbrev-ref', 'HEAD']),
      dirty: git(['status', '--porcelain']).length > 0,
      node: process.version,
      os: `${platform()} ${release()}`,
      cpu: cpus()[0]?.model ?? 'unknown',
      browser: browser.browserVersion,
    },
    bundle,
    core,
    browser,
    types,
  };

  // Deterministic invariants
  const minimal = bundle[0];
  const standard = bundle[2];
  if (minimal.oxformOnly.gzip >= standard.oxformOnly.gzip) {
    throw new Error(
      `Bundle invariant failed: minimal (${minimal.oxformOnly.gzip} B) >= standard (${standard.oxformOnly.gzip} B)`,
    );
  }
  if (!browser.renderCountInvariant.passed) {
    throw new Error(`Render-count invariant failed: ${JSON.stringify(browser.renderCountInvariant)}`);
  }

  const outDir = resolve(here, 'dist');
  mkdirSync(outDir, { recursive: true });
  writeFileSync(resolve(outDir, 'results.json'), JSON.stringify(report, null, 2), 'utf8');

  if (saveBaseline) {
    writeFileSync(BASELINE_PATH, JSON.stringify(report, null, 2) + '\n', 'utf8');
    console.log('\nSaved bench/baseline.json');
  }

  if (writeReport) {
    const markdown = formatMarkdownReport(report, baseline);
    writeFileSync(resolve(root, 'reports', 'benchmarks.md'), markdown, 'utf8');
    console.log('Wrote reports/benchmarks.md');
  }
};

await run();
