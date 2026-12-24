import assert from 'node:assert/strict';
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
} from '../packages/core/dist/behaviors.js';
import { defineForm, slots } from '../packages/core/dist/index.js';
import { standard } from '../packages/core/dist/presets.js';
import {
  defaultList,
  defaultNested50,
  defaultSignIn,
  defaultUnion,
  listSchema,
  nested50AsyncSchema,
  nested50Schema,
  signInSchema,
  unionSchema,
} from './fixtures.ts';
import {
  bench,
  formatBytes,
  formatRatio,
  formatUs,
  getFilter,
  loadBaselineJson,
  matchesFilter,
  type BenchRow,
} from './stats.ts';

export interface MemoryResult {
  readonly instanceCount: number;
  readonly heapBeforeBytes: number;
  readonly heapLiveBytes: number;
  readonly heapAfterDestroyBytes: number;
  readonly bytesPerLiveInstance: number;
  readonly retainedBytesAfterDestroy: number;
}

export interface CoreBenchReport {
  readonly benchmarks: BenchRow[];
  readonly memory: MemoryResult | null;
}

const makeSignInLean = () =>
  defineForm({ schema: signInSchema, defaultValues: defaultSignIn() })
    .extend(values)
    .extend(validation)
    .extend(check('error', { blocking: true, exclusive: true }))
    .extend(status)
    .extend(events)
    .extend(submit)
    .extend(slots(slot => ({ ...rootSlots(slot), ...fieldErrorSlots(slot), ...submitSlots(slot) })))
    .configure({ error: { blur: signInSchema, submit: signInSchema } });

const makeSignInStandard = () =>
  defineForm({ schema: signInSchema, defaultValues: defaultSignIn() })
    .extend(standard)
    .configure({ error: { blur: signInSchema, submit: signInSchema } });

const makeNested50ValuesOnly = () =>
  defineForm({ schema: nested50Schema, defaultValues: defaultNested50() }).extend(values);

const makeNested50Standard = () =>
  defineForm({ schema: nested50Schema, defaultValues: defaultNested50() })
    .extend(standard)
    .configure({ error: { blur: nested50Schema, submit: nested50Schema } });

const makeNested50RevalidateSeen = () =>
  defineForm({ schema: nested50Schema, defaultValues: defaultNested50() })
    .extend(standard)
    .configure({
      revalidate: 'seen',
      error: { blur: nested50Schema, change: nested50Schema },
    });

const makeNested50Async = () =>
  defineForm({ schema: nested50AsyncSchema, defaultValues: defaultNested50() })
    .extend(standard)
    .configure({ error: { submit: nested50AsyncSchema } });

const makeListValuesOnly = (count: number) =>
  defineForm({ schema: listSchema, defaultValues: defaultList(count) }).extend(values);

const makeListStandard = (count: number) =>
  defineForm({ schema: listSchema, defaultValues: defaultList(count) })
    .extend(standard)
    .configure({ error: { submit: listSchema } });

const makeUnionStandard = () =>
  defineForm({ schema: unionSchema, defaultValues: defaultUnion() })
    .extend(standard)
    .configure({ error: { submit: unionSchema } });

const measureMemory = (): MemoryResult | null => {
  const gc = (globalThis as { gc?: () => void }).gc;
  if (!gc) return null;

  const form = makeNested50Standard();
  const instanceCount = 500;

  gc();
  gc();
  const heapBeforeBytes = process.memoryUsage().heapUsed;

  const instances = Array.from({ length: instanceCount }, () => form.create());
  gc();
  const heapLiveBytes = process.memoryUsage().heapUsed;

  for (const instance of instances) instance.destroy();
  instances.length = 0;

  gc();
  gc();
  const heapAfterDestroyBytes = process.memoryUsage().heapUsed;

  return {
    instanceCount,
    heapBeforeBytes,
    heapLiveBytes,
    heapAfterDestroyBytes,
    bytesPerLiveInstance: Math.round((heapLiveBytes - heapBeforeBytes) / instanceCount),
    retainedBytesAfterDestroy: heapAfterDestroyBytes - heapBeforeBytes,
  };
};

export const runCoreBenchmarks = async (filter?: string): Promise<CoreBenchReport> => {
  const benchmarks: BenchRow[] = [];

  const maybe = async <Result>(
    suite: string,
    name: string,
    fn: () => Result | Promise<Result>,
    verify: (result: Result) => void,
    options?: Parameters<typeof bench<Result>>[4],
  ) => {
    if (!matchesFilter(filter, suite, name)) return;
    benchmarks.push(await bench(suite, name, fn, verify, options));
  };

  // 1. Instantiation
  {
    const suite = '1. Instantiation';
    const lean = makeSignInLean();
    await maybe(
      suite,
      'create: sign-in (5 fields, lean)',
      () => {
        const instance = lean.create();
        const email = instance.values.get('email');
        instance.destroy();
        return email;
      },
      res => assert.equal(res, ''),
    );

    const std = makeSignInStandard();
    await maybe(
      suite,
      'create: sign-in (5 fields, standard)',
      () => {
        const instance = std.create();
        const email = instance.values.get('email');
        instance.destroy();
        return email;
      },
      res => assert.equal(res, ''),
    );

    const n50 = makeNested50Standard();
    await maybe(
      suite,
      'create: nested-50 (standard)',
      () => {
        const instance = n50.create();
        const val = instance.values.get('s2.f5');
        instance.destroy();
        return val;
      },
      res => assert.equal(res, 's2-5'),
    );

    const l500 = makeListStandard(500);
    await maybe(
      suite,
      'create: list-500 (standard)',
      () => {
        const instance = l500.create();
        const len = instance.values.get('items').length;
        instance.destroy();
        return len;
      },
      res => assert.equal(res, 500),
      { warmup: 5 },
    );
  }

  // 2. Writes & Status Derivation
  {
    const suite = '2. Writes & Status Derivation';
    {
      const form = makeNested50ValuesOnly();
      const instance = form.create();
      let tick = 0;
      await maybe(
        suite,
        'values.set: nested-50 (values only)',
        () => {
          tick += 1;
          instance.values.set('s2.f5', `v-${tick}`);
          return instance.values.get('s2.f5');
        },
        res => assert.equal(res, 'v-1'),
      );
      instance.destroy();
    }

    {
      const form = makeNested50Standard();
      const instance = form.create();
      const sub = instance.store.subscribe(() => {});
      let tick = 0;
      await maybe(
        suite,
        'values.set: nested-50 (standard, subscribed)',
        () => {
          tick += 1;
          instance.values.set('s2.f5', `v-${tick}`);
          return instance.store.state.status.fields['s2.f5']?.default;
        },
        res => assert.equal(res, false),
      );
      sub.unsubscribe();
      instance.destroy();
    }

    {
      const form = makeListValuesOnly(500);
      const instance = form.create();
      const sub = instance.store.subscribe(() => {});
      let tick = 0;
      await maybe(
        suite,
        'values.set: list-500 (values only, subscribed)',
        () => {
          tick += 1;
          instance.values.set('items.250.lender', `Bank ${tick}`);
          return instance.values.get('items.250.lender');
        },
        res => assert.equal(res, 'Bank 1'),
      );
      sub.unsubscribe();
      instance.destroy();
    }

    {
      const form = makeListStandard(500);
      const instance = form.create();
      const sub = instance.store.subscribe(() => {});
      let tick = 0;
      await maybe(
        suite,
        'values.set: list-500 (standard, subscribed)',
        () => {
          tick += 1;
          instance.values.set('items.250.lender', `Bank ${tick}`);
          return instance.store.state.status.fields['items.250.lender']?.default;
        },
        res => assert.equal(res, false),
        { warmup: 5 },
      );
      sub.unsubscribe();
      instance.destroy();
    }
  }

  // 3. Events & Replace
  {
    const suite = '3. Events & Replace';
    {
      const form = makeSignInStandard();
      const instance = form.create();
      const sub = instance.store.subscribe(() => {});
      let tick = 0;
      await maybe(
        suite,
        'events.change: sign-in (5 fields, subscribed)',
        () => {
          tick += 1;
          instance.events.change('email', `user${tick}@example.com`);
          return instance.store.state.status.fields.email?.dirty;
        },
        res => assert.equal(res, true),
      );
      sub.unsubscribe();
      instance.destroy();
    }

    {
      const form = makeNested50Standard();
      const instance = form.create();
      const sub = instance.store.subscribe(() => {});
      let tick = 0;
      await maybe(
        suite,
        'events.change: nested-50 (standard, subscribed)',
        () => {
          tick += 1;
          instance.events.change('s2.f5', `v-${tick}`);
          return instance.store.state.status.fields['s2.f5']?.dirty;
        },
        res => assert.equal(res, true),
      );
      sub.unsubscribe();
      instance.destroy();
    }

    {
      const form = makeListStandard(500);
      const instance = form.create();
      const sub = instance.store.subscribe(() => {});
      let tick = 0;
      await maybe(
        suite,
        'events.change: list-500 (standard, subscribed)',
        () => {
          tick += 1;
          instance.events.change('items.250.lender', `Bank ${tick}`);
          return instance.store.state.status.fields['items.250.lender']?.dirty;
        },
        res => assert.equal(res, true),
        { warmup: 5 },
      );
      sub.unsubscribe();
      instance.destroy();
    }

    {
      const form = makeUnionStandard();
      const instance = form.create();
      const sub = instance.store.subscribe(() => {});
      let toggle = false;
      await maybe(
        suite,
        'events.replace: union block (subscribed)',
        () => {
          toggle = !toggle;
          instance.events.replace(
            'employment',
            toggle
              ? { type: 'self', business: 'Studio', netProfit: 80000, years: 4 }
              : { type: 'employed', employer: 'Acme', salary: 65000 },
          );
          return instance.values.get('employment').type;
        },
        res => assert.equal(res, 'self'),
      );
      sub.unsubscribe();
      instance.destroy();
    }
  }

  // 4. Arrays
  {
    const suite = '4. Arrays';
    for (const count of [50, 500] as const) {
      const form = makeListStandard(count);
      let instance = form.create();
      let sub = instance.store.subscribe(() => {});

      await maybe(
        suite,
        `arrays.append+remove: list-${count} (subscribed)`,
        () => {
          instance.arrays.append('items', { lender: 'New', balance: 100, monthly: 10, active: true });
          instance.arrays.remove('items', 0);
          return instance.values.get('items').length;
        },
        res => assert.equal(res, count),
        {
          warmup: count === 50 ? 5 : 3,
          beforeEach: () => {
            sub.unsubscribe();
            instance.destroy();
            instance = form.create();
            sub = instance.store.subscribe(() => {});
          },
        },
      );

      await maybe(
        suite,
        `arrays.move: list-${count} (0 -> last, subscribed)`,
        () => {
          instance.arrays.move('items', 0, count - 1);
          return instance.values.get('items').length;
        },
        res => assert.equal(res, count),
        { warmup: count === 50 ? 5 : 3 },
      );

      sub.unsubscribe();
      instance.destroy();
    }
  }

  // 5. Validation
  {
    const suite = '5. Validation';
    {
      const form = makeSignInStandard();
      const instance = form.create();
      await maybe(
        suite,
        'validation.run: sign-in (5 fields, sync)',
        () => instance.validation.run(undefined, { type: 'submit' }),
        ([valid]) => assert.equal(valid, false),
      );
      instance.destroy();
    }

    {
      const form = makeNested50Standard();
      const instance = form.create();
      await maybe(
        suite,
        'validation.run: nested-50 (sync)',
        () => instance.validation.run(undefined, { type: 'submit' }),
        ([valid]) => assert.equal(valid, true),
      );
      instance.destroy();
    }

    {
      const form = makeNested50Async();
      const instance = form.create();
      await maybe(
        suite,
        'validation.run: nested-50 (async)',
        () => instance.validation.run(undefined, { type: 'submit' }),
        ([valid]) => assert.equal(valid, true),
      );
      instance.destroy();
    }

    {
      const form = makeNested50RevalidateSeen();
      const instance = form.create();
      instance.events.blur('s0.f0');
      instance.events.blur('s1.f0');
      instance.events.blur('s2.f0');
      let tick = 0;
      await maybe(
        suite,
        'events.change + revalidate:seen (nested-50)',
        async () => {
          tick += 1;
          instance.events.change('s3.f0', `v-${tick}`);
          await Promise.resolve();
          return instance.values.get('s3.f0');
        },
        res => assert.equal(res, 'v-1'),
      );
      instance.destroy();
    }

    {
      const form = makeListStandard(500);
      const instance = form.create();
      await maybe(
        suite,
        'validation.run: list-500 (sync)',
        () => instance.validation.run(undefined, { type: 'submit' }),
        ([valid]) => assert.equal(valid, true),
        { warmup: 5 },
      );
      instance.destroy();
    }
  }

  const memory = filter ? null : measureMemory();
  return { benchmarks, memory };
};

export const printCoreReport = (report: CoreBenchReport, baselineRows?: readonly BenchRow[]): void => {
  const baseByName = new Map(baselineRows?.map(row => [row.name, row.opsPerSec]) ?? []);
  const suites = [...new Set(report.benchmarks.map(row => row.suite))];

  for (const suite of suites) {
    console.log(`\n### ${suite}`);
    console.log(
      'Benchmark'.padEnd(50),
      'ops/sec'.padStart(12),
      'avg'.padStart(10),
      ...(baselineRows ? ['vs baseline'.padStart(14)] : []),
    );
    console.log('-'.repeat(baselineRows ? 90 : 75));
    for (const row of report.benchmarks.filter(item => item.suite === suite)) {
      console.log(
        row.name.padEnd(50),
        Math.round(row.opsPerSec).toLocaleString().padStart(12),
        formatUs(row.avgUs).padStart(10),
        ...(baselineRows ? [formatRatio(row.opsPerSec, baseByName.get(row.name)).padStart(14)] : []),
      );
    }
  }

  if (report.memory) {
    console.log(
      `\nMemory (nested-50, ${report.memory.instanceCount} instances): ${formatBytes(report.memory.bytesPerLiveInstance)}/instance live, ${formatBytes(report.memory.retainedBytesAfterDestroy)} retained after destroy() + GC`,
    );
  }
};

if (import.meta.main) {
  const filter = getFilter(process.argv);
  const report = await runCoreBenchmarks(filter);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    const baseline = loadBaselineJson<{ core?: { benchmarks?: BenchRow[] } }>();
    printCoreReport(report, baseline?.core?.benchmarks);
  }
}
