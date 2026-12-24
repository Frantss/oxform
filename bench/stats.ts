import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

export interface BenchRow {
  readonly suite: string;
  readonly name: string;
  readonly opsPerSec: number;
  readonly avgUs: number;
  readonly iterations: number;
  readonly note?: string;
}

export interface BenchOptions {
  readonly minMs?: number;
  readonly warmup?: number;
  readonly note?: string;
  readonly beforeEach?: () => void;
  readonly afterEach?: () => void;
}

export const bench = async <Result>(
  suite: string,
  name: string,
  fn: () => Result | Promise<Result>,
  verify: (result: Result) => void,
  options: BenchOptions = {},
): Promise<BenchRow> => {
  const minMs = options.minMs ?? 300;
  const warmup = options.warmup ?? 40;

  options.beforeEach?.();
  const first = fn();
  verify(first instanceof Promise ? await first : first);
  options.afterEach?.();

  for (let i = 0; i < warmup; i += 1) {
    options.beforeEach?.();
    const result = fn();
    if (result instanceof Promise) await result;
    options.afterEach?.();
  }

  let batch = 1;
  if (!options.beforeEach && !options.afterEach) {
    const calStart = performance.now();
    while (performance.now() - calStart < 25) {
      for (let i = 0; i < batch; i += 1) {
        const result = fn();
        if (result instanceof Promise) await result;
      }
      if (performance.now() - calStart < 5) batch *= 2;
    }
  }

  let iterations = 0;
  let elapsed = 0;
  const wallStart = performance.now();

  while (elapsed < minMs && performance.now() - wallStart < minMs * 4) {
    options.beforeEach?.();
    const start = performance.now();
    for (let i = 0; i < batch; i += 1) {
      const result = fn();
      if (result instanceof Promise) await result;
    }
    elapsed += performance.now() - start;
    options.afterEach?.();
    iterations += batch;
  }

  return {
    suite,
    name,
    opsPerSec: (iterations / elapsed) * 1000,
    avgUs: (elapsed * 1000) / iterations,
    iterations,
    note: options.note,
  };
};

export interface SampleSummary {
  readonly suite: string;
  readonly name: string;
  readonly samples: number;
  readonly medianMs: number;
  readonly p95Ms: number;
  readonly iqrMs: number;
  readonly rsdPct: number;
  readonly opsPerSec: number;
}

const percentile = (sorted: readonly number[], p: number): number => {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index];
};

export const summarize = (suite: string, name: string, timingsMs: readonly number[]): SampleSummary => {
  const sorted = [...timingsMs].sort((a, b) => a - b);
  const count = sorted.length;
  const medianMs = count % 2 === 1 ? sorted[(count - 1) / 2] : (sorted[count / 2 - 1] + sorted[count / 2]) / 2;
  const meanMs = sorted.reduce((acc, value) => acc + value, 0) / count;
  const variance = sorted.reduce((acc, value) => acc + (value - meanMs) ** 2, 0) / count;
  const stdDev = Math.sqrt(variance);
  const p25 = percentile(sorted, 25);
  const p75 = percentile(sorted, 75);
  const p95Ms = percentile(sorted, 95);

  return {
    suite,
    name,
    samples: count,
    medianMs,
    p95Ms,
    iqrMs: p75 - p25,
    rsdPct: meanMs > 0 ? (stdDev / meanMs) * 100 : 0,
    opsPerSec: medianMs > 0 ? 1000 / medianMs : 0,
  };
};

export const formatRatio = (currentOps: number, baseOps: number | undefined): string => {
  if (baseOps === undefined || baseOps <= 0 || currentOps <= 0) return '—';
  const ratio = currentOps / baseOps;
  if (Math.abs(ratio - 1) < 0.03) return '1.0x';
  return ratio > 1 ? `${ratio.toFixed(2)}x faster` : `${(1 / ratio).toFixed(2)}x slower`;
};

export const formatDeltaPct = (current: number, base: number | undefined): string => {
  if (base === undefined || base === 0) return '—';
  const pct = ((current - base) / base) * 100;
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
};

export const formatUs = (us: number): string => {
  if (us >= 1000) return `${(us / 1000).toFixed(2)} ms`;
  return `${us.toFixed(2)} µs`;
};

export const formatMs = (ms: number): string => {
  if (ms >= 10) return `${ms.toFixed(2)} ms`;
  if (ms >= 1) return `${ms.toFixed(3)} ms`;
  return `${(ms * 1000).toFixed(1)} µs`;
};

export const formatBytes = (bytes: number): string => `${(bytes / 1024).toFixed(2)} kB`;

const here = dirname(fileURLToPath(import.meta.url));
export const BASELINE_PATH = resolve(here, 'baseline.json');

export const loadBaselineJson = <T>(): T | undefined => {
  if (!existsSync(BASELINE_PATH)) return undefined;
  return JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as T;
};

export const getFilter = (argv: readonly string[]): string | undefined => {
  const envFilter = process.env.BENCH_FILTER?.trim();
  if (envFilter) return envFilter.toLowerCase();
  const positional = argv.slice(2).find(arg => !arg.startsWith('-'));
  return positional?.toLowerCase();
};

export const matchesFilter = (filter: string | undefined, ...haystacks: string[]): boolean => {
  if (!filter) return true;
  return haystacks.some(text => text.toLowerCase().includes(filter));
};
