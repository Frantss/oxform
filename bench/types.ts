import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatDeltaPct, formatMs, loadBaselineJson } from './stats.ts';

export interface TypeBenchResult {
  readonly name: string;
  readonly runs: number;
  readonly medianCheckMs: number;
  readonly medianTotalMs: number;
  readonly instantiations: number;
  readonly types: number;
  readonly memoryKb: number;
}

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const workDir = resolve(here, 'dist', 'type-configs');
const tscBin = resolve(root, 'node_modules', '.bin', 'tsc');

const fixtures = [
  { name: 'small (5-field sign-in + react)', file: 'small.ts' },
  { name: 'nested-50 (50-field standard + react)', file: 'nested-50.ts' },
  { name: 'complex (arrays + scopes + union + warning + react)', file: 'complex.ts' },
];

const parseMetric = (output: string, label: string): number => {
  const match = new RegExp(`${label}:\\s*([\\d.]+)(s|K)?`, 'i').exec(output);
  if (!match) return 0;
  const value = Number.parseFloat(match[1]);
  return match[2] === 's' ? value * 1000 : value;
};

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

export const runTypeBenchmarks = (runs = 3): TypeBenchResult[] => {
  mkdirSync(workDir, { recursive: true });
  const results: TypeBenchResult[] = [];

  try {
    for (const fixture of fixtures) {
      const configPath = resolve(workDir, `${fixture.file}.tsconfig.json`);
      const fixturePath = resolve(here, 'type-fixtures', fixture.file);
      const tsconfig = {
        extends: resolve(root, 'tsconfig.json'),
        compilerOptions: {
          noEmit: true,
          emitDeclarationOnly: false,
          declaration: false,
          jsx: 'react-jsx',
          paths: {
            '@oxform/core': ['../../../packages/core/dist/index.d.ts'],
            '@oxform/core/behaviors': ['../../../packages/core/dist/behaviors.d.ts'],
            '@oxform/core/presets': ['../../../packages/core/dist/presets.d.ts'],
            '@oxform/core/adapter': ['../../../packages/core/dist/adapter.d.ts'],
            '@oxform/react': ['../../../packages/react/dist/index.d.ts'],
            '@standard-schema/spec': ['../../../packages/core/node_modules/@standard-schema/spec/dist/index.d.ts'],
            react: ['../../../packages/react/node_modules/@types/react/index.d.ts'],
            'react/jsx-runtime': ['../../../packages/react/node_modules/@types/react/jsx-runtime.d.ts'],
          },
        },
        files: [fixturePath],
      };

      writeFileSync(configPath, JSON.stringify(tsconfig, null, 2), 'utf8');

      const checkTimes: number[] = [];
      const totalTimes: number[] = [];
      let instantiations = 0;
      let types = 0;
      let memoryKb = 0;

      for (let i = 0; i < runs; i += 1) {
        const stdout = execFileSync(tscBin, ['--noEmit', '--extendedDiagnostics', '-p', configPath], {
          cwd: root,
          encoding: 'utf8',
        });
        checkTimes.push(parseMetric(stdout, 'Check time'));
        totalTimes.push(parseMetric(stdout, 'Total time'));
        instantiations = parseMetric(stdout, 'Instantiations');
        types = parseMetric(stdout, 'Types');
        memoryKb = parseMetric(stdout, 'Memory used');
      }

      results.push({
        name: fixture.name,
        runs,
        medianCheckMs: median(checkTimes),
        medianTotalMs: median(totalTimes),
        instantiations,
        types,
        memoryKb,
      });
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }

  return results;
};

export const printTypeReport = (results: readonly TypeBenchResult[], baseline?: readonly TypeBenchResult[]): void => {
  const baseByName = new Map(baseline?.map(item => [item.name, item.instantiations]) ?? []);
  console.log('\nTypeScript Type-Check Cost (tsc --noEmit --extendedDiagnostics)\n');
  console.log(
    'Fixture'.padEnd(52),
    'check'.padStart(10),
    'instantiations'.padStart(16),
    'memory'.padStart(10),
    ...(baseline ? ['vs base'.padStart(10)] : []),
  );
  console.log('-'.repeat(baseline ? 104 : 92));
  for (const r of results) {
    console.log(
      r.name.padEnd(52),
      formatMs(r.medianCheckMs).padStart(10),
      r.instantiations.toLocaleString('en-US').padStart(16),
      `${(r.memoryKb / 1024).toFixed(1)} MB`.padStart(10),
      ...(baseline ? [formatDeltaPct(r.instantiations, baseByName.get(r.name)).padStart(10)] : []),
    );
  }
};

if (import.meta.main) {
  const results = runTypeBenchmarks();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(results, null, 2));
  } else {
    const baseline = loadBaselineJson<{ types?: TypeBenchResult[] }>();
    printTypeReport(results, baseline?.types);
  }
}
