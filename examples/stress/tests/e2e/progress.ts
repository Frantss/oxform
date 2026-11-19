import { test } from 'playwright/test';

// The rule ids of `spec.md`. H is the test harness that every other rule needs.
export type RuleId =
  | `H${1 | 2}`
  | `L${1 | 2 | 3 | 4 | 5 | 6 | 7}`
  | `P${1 | 2 | 3 | 4 | 5}`
  | `A${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}`
  | `E${1 | 2 | 3 | 4 | 5 | 6}`
  | `C${1 | 2 | 3}`
  | `F${1 | 2}`
  | `D${1 | 2}`
  | `S${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}`
  | `R${1 | 2 | 3 | 4 | 5}`
  | `X${1 | 2}`;

/**
 * The rules that run. Add the id of the rule you start: its cases run and fail until the form follows it. The other
 * rules are skipped. `STRESS_RULES=all` runs every rule, and `STRESS_RULES=L1,L2` runs only those.
 */
export const implemented: readonly RuleId[] = [
  ...(['H1', 'H2'] as const),
  ...(['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'] as const),
  ...(['P1', 'P2', 'P3', 'P4', 'P5'] as const),
  ...(['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8'] as const),
  ...(['E1', 'E2', 'E3', 'E4', 'E5', 'E6'] as const),
  ...(['C1', 'C2', 'C3', 'F1', 'F2', 'D1', 'D2'] as const),
  ...(['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8'] as const),
  ...(['R1', 'R2', 'R3', 'R4', 'R5'] as const),
  ...(['X1', 'X2'] as const),
];

const selected = (): ReadonlySet<string> | 'all' => {
  const value = process.env.STRESS_RULES;
  if (value === 'all') return 'all';
  return new Set(value ? value.split(',').map(id => id.trim()) : implemented);
};

/** Declares the cases of one rule, tagged with its id so `--grep @L1` selects them. */
export const rule = (id: RuleId, title: string, cases: () => void) =>
  test.describe(`${id} ${title}`, { tag: `@${id}` }, () => {
    const ids = selected();
    test.skip(ids !== 'all' && !ids.has(id), `${id} is not in progress.ts`);
    cases();
  });
