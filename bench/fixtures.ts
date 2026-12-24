import type { StandardSchemaV1 } from '@standard-schema/spec';

/** Lightweight Standard Schema v1 wrapper so benchmarks measure Oxform rather than a schema library. */
export const makeSchema = <Values>(
  validate: (value: Values) => StandardSchemaV1.Issue[] | Promise<StandardSchemaV1.Issue[]>,
): StandardSchemaV1<Values, Values> => ({
  '~standard': {
    version: 1,
    vendor: 'oxform-bench',
    validate(raw) {
      const result = validate(raw as Values);
      if (result instanceof Promise) {
        return result.then(issues => (issues.length > 0 ? { issues } : { value: raw as Values }));
      }
      return result.length > 0 ? { issues: result } : { value: raw as Values };
    },
  },
});

export interface SignInValues {
  email: string;
  password: string;
  remember: boolean;
  tenant: string;
  otp: string;
}

export const defaultSignIn = (): SignInValues => ({
  email: '',
  password: '',
  remember: false,
  tenant: 'default',
  otp: '',
});

export const signInSchema = makeSchema<SignInValues>(values => {
  const issues: StandardSchemaV1.Issue[] = [];
  if (!values.email.includes('@')) issues.push({ path: ['email'], message: 'Enter a valid email' });
  if (values.password.length < 8) issues.push({ path: ['password'], message: 'Use at least 8 characters' });
  return issues;
});

export interface SectionFields {
  f0: string;
  f1: string;
  f2: string;
  f3: string;
  f4: string;
  f5: string;
  f6: string;
  f7: string;
  f8: string;
  f9: string;
}

export interface Nested50Values {
  s0: SectionFields;
  s1: SectionFields;
  s2: SectionFields;
  s3: SectionFields;
  s4: SectionFields;
}

const makeSection = (prefix: string): SectionFields => ({
  f0: `${prefix}-0`,
  f1: `${prefix}-1`,
  f2: `${prefix}-2`,
  f3: `${prefix}-3`,
  f4: `${prefix}-4`,
  f5: `${prefix}-5`,
  f6: `${prefix}-6`,
  f7: `${prefix}-7`,
  f8: `${prefix}-8`,
  f9: `${prefix}-9`,
});

export const defaultNested50 = (): Nested50Values => ({
  s0: makeSection('s0'),
  s1: makeSection('s1'),
  s2: makeSection('s2'),
  s3: makeSection('s3'),
  s4: makeSection('s4'),
});

export const nested50Schema = makeSchema<Nested50Values>(values => {
  const issues: StandardSchemaV1.Issue[] = [];
  for (const section of ['s0', 's1', 's2', 's3', 's4'] as const) {
    const group = values[section];
    for (const field of ['f0', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9'] as const) {
      if (group[field].length === 0) issues.push({ path: [section, field], message: 'Required' });
    }
  }
  return issues;
});

export const nested50AsyncSchema = makeSchema<Nested50Values>(async values => {
  await Promise.resolve();
  const issues: StandardSchemaV1.Issue[] = [];
  if (values.s0.f0.length === 0) issues.push({ path: ['s0', 'f0'], message: 'Required' });
  return issues;
});

export interface LiabilityRow {
  lender: string;
  balance: number;
  monthly: number;
  active: boolean;
}

export interface ListValues {
  title: string;
  items: LiabilityRow[];
}

export const defaultList = (count: number): ListValues => ({
  title: 'Liabilities',
  items: Array.from({ length: count }, (_, index) => ({
    lender: `Bank ${index}`,
    balance: 1000 + index * 10,
    monthly: 50 + (index % 20),
    active: index % 2 === 0,
  })),
});

export const listSchema = makeSchema<ListValues>(values => {
  const issues: StandardSchemaV1.Issue[] = [];
  if (values.title.length === 0) issues.push({ path: ['title'], message: 'Required' });
  for (let index = 0; index < values.items.length; index += 1) {
    const row = values.items[index];
    if (row.lender.length === 0) issues.push({ path: ['items', index, 'lender'], message: 'Required' });
    if (row.balance < 0) issues.push({ path: ['items', index, 'balance'], message: 'Must be positive' });
  }
  return issues;
});

export type Employment =
  | { type: 'employed'; employer: string; salary: number }
  | { type: 'self'; business: string; netProfit: number; years: number };

export interface UnionValues {
  name: string;
  employment: Employment;
}

export const defaultUnion = (): UnionValues => ({
  name: 'Alex',
  employment: { type: 'employed', employer: 'Acme', salary: 65000 },
});

export const unionSchema = makeSchema<UnionValues>(values => {
  const issues: StandardSchemaV1.Issue[] = [];
  if (values.name.length === 0) issues.push({ path: ['name'], message: 'Required' });
  return issues;
});
