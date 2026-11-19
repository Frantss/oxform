// The rules of `spec.md` as two lists of issues: errors (blocking) and warnings. Each issue names the rule id.
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { lookupPostcode } from './postcodes';
import type { Applicant, Application, Employment, Frequency } from './values';

export type Issue = { readonly path: readonly (string | number)[]; readonly message: string };

const pounds = (amount: number) => `£${amount.toLocaleString('en-GB')}`;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** The age on `date` of a person born on `birth` (YYYY-MM-DD), or `undefined` for an incomplete date. */
export const ageOn = (birth: string, date: Date) => {
  const [year, month, day] = birth.split('-').map(Number);
  if (!year || !month || !day) return undefined;
  const before = date.getUTCMonth() + 1 < month || (date.getUTCMonth() + 1 === month && date.getUTCDate() < day);
  return date.getUTCFullYear() - year - (before ? 1 : 0);
};

const addYears = (date: Date, years: number) =>
  new Date(Date.UTC(date.getUTCFullYear() + years, date.getUTCMonth(), date.getUTCDate()));

const perYear: Record<Frequency, number> = { weekly: 52, monthly: 12, annual: 1 };

/** E5: the annual income of one employment. Bonus and overtime count at 50%. */
const annualOf = (employment: Employment) => {
  if (employment.type === 'self-employed') return ((employment.netProfit[0] ?? 0) + (employment.netProfit[1] ?? 0)) / 2;
  if (employment.type === 'retired') return (employment.pension || 0) * perYear[employment.frequency];
  return employment.income.reduce(
    (sum, income) => sum + (income.amount || 0) * perYear[income.frequency] * (income.source === 'salary' ? 1 : 0.5),
    0,
  );
};

export const annualIncome = (applicant: Applicant) =>
  applicant.employment.reduce((sum, item) => sum + annualOf(item), 0);

/** F1: the amount over the income left after the counted commitments, to one decimal. */
export const incomeMultiple = (values: Application) => {
  const income = values.applicants.reduce((sum, applicant) => sum + annualIncome(applicant), 0);
  const outgoings = values.applicants
    .flatMap(applicant => applicant.outgoings)
    .reduce((sum, item) => sum + (item.monthly || 0), 0);
  const payments = values.liabilities
    .filter(item => !item.repaidBeforeCompletion)
    .reduce((sum, item) => sum + (item.monthly || 0), 0);
  const left = income - 12 * (outgoings + payments);
  return left > 0 ? values.loan.amount / left : Infinity;
};

const month = (text: string) => {
  const [year, number] = text.split('-').map(Number);
  return year && number ? year * 12 + number - 1 : undefined;
};
const monthText = (index: number) => `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;

/** A7: the first month of the last three years that no address covers. */
const firstMissingMonth = (applicant: Applicant, today: Date) => {
  const current = today.getUTCFullYear() * 12 + today.getUTCMonth();
  const ranges = applicant.addresses.map(
    address => [month(address.from), address.to === null ? current : month(address.to)] as const,
  );
  for (let index = current - 36; index <= current; index++)
    if (!ranges.some(([from, to]) => from !== undefined && to !== undefined && from <= index && index <= to))
      return monthText(index);
  return undefined;
};

const applicantErrors = (applicant: Applicant, index: number, values: Application, today: Date): Issue[] => {
  const at = (...path: (string | number)[]) => ['applicants', index, ...path];
  const issues: Issue[] = [];
  const age = ageOn(applicant.dateOfBirth, today);
  if (age !== undefined && age < 18)
    issues.push({ path: at('dateOfBirth'), message: 'Applicants must be 18 or older' });
  if (index === 1 && applicant.email !== '' && applicant.email === values.applicants[0]?.email)
    issues.push({ path: at('email'), message: 'Each applicant needs their own email' });
  if (applicant.nationalInsurance !== '' && !/^[A-Z]{2}\d{6}[A-D]$/u.test(applicant.nationalInsurance))
    issues.push({ path: at('nationalInsurance'), message: 'Enter a National Insurance number like AB 12 34 56 C' });

  const current = applicant.addresses.filter(address => address.to === null).length;
  const missing = firstMissingMonth(applicant, today);
  if (current !== 1) issues.push({ path: at('addresses'), message: 'Mark one address as the current address' });
  else if (missing) issues.push({ path: at('addresses'), message: `Add where you lived in ${missing}` });

  if (applicant.employment.length === 0)
    issues.push({ path: at('employment'), message: 'Add at least one employment' });
  applicant.employment.forEach((employment, item) => {
    if (employment.type === 'self-employed' && !(employment.yearsTrading >= 2))
      issues.push({ path: at('employment', item, 'yearsTrading'), message: 'Lenders need 2 years of trading' });
    if (employment.type === 'employed')
      employment.income.forEach((income, row) => {
        if (!(income.amount > 0))
          issues.push({ path: at('employment', item, 'income', row, 'amount'), message: 'Enter an amount above £0' });
      });
  });
  return issues;
};

/** The errors of every rule, without the postcode lookup. */
export const errorsOf = (values: Application, today = new Date()): Issue[] => {
  const { loan, property } = values;
  const issues: Issue[] = [];

  if (!isNumber(loan.amount) || loan.amount < 25000 || loan.amount > 2_000_000)
    issues.push({ path: ['loan', 'amount'], message: 'Enter an amount from £25,000 to £2,000,000' });
  if (!Number.isInteger(loan.termYears) || loan.termYears < 5 || loan.termYears > 40)
    issues.push({ path: ['loan', 'termYears'], message: 'Enter a term from 5 to 40 years' });
  else {
    const late = values.applicants.findIndex(
      applicant => (ageOn(applicant.dateOfBirth, addYears(today, loan.termYears)) ?? 0) > 75,
    );
    if (late !== -1)
      issues.push({ path: ['loan', 'termYears'], message: `The term ends after applicant ${late + 1} turns 75` });
  }
  if (isNumber(loan.amount) && property.value > 0 && (loan.amount / property.value) * 100 > 95)
    issues.push({ path: ['loan', 'amount'], message: 'Loan to value cannot exceed 95%' });
  if (loan.purpose === 'remortgage' && loan.existingLender.trim() === '')
    issues.push({ path: ['loan', 'existingLender'], message: 'Enter the current lender' });
  if (
    loan.purpose === 'equity-release' &&
    values.applicants.some(applicant => (ageOn(applicant.dateOfBirth, today) ?? 0) < 55)
  )
    issues.push({ path: ['loan', 'purpose'], message: 'Every applicant must be 55 or older for equity release' });
  if (isNumber(loan.amount) && incomeMultiple(values) > 5.5)
    issues.push({ path: ['loan', 'amount'], message: 'We cannot lend more than 5.5× your income' });

  if (
    property.tenure.type === 'leasehold' &&
    !(isNumber(property.tenure.leaseYears) && property.tenure.leaseYears >= 70)
  )
    issues.push({ path: ['property', 'tenure', 'leaseYears'], message: 'The lease must have at least 70 years left' });

  values.applicants.forEach((applicant, index) => issues.push(...applicantErrors(applicant, index, values, today)));

  values.liabilities.forEach((liability, index) => {
    if (!(liability.balance >= 0))
      issues.push({ path: ['liabilities', index, 'balance'], message: 'Enter £0 or more' });
    if (!(liability.monthly >= 0))
      issues.push({ path: ['liabilities', index, 'monthly'], message: 'Enter £0 or more' });
    if (liability.owner === 'applicant-2' && values.applicants.length < 2)
      issues.push({ path: ['liabilities', index, 'owner'], message: 'This applicant is not on the application' });
  });

  if (loan.purpose === 'purchase') {
    const difference =
      values.deposit.sources.reduce((sum, source) => sum + (source.amount || 0), 0) - (property.value - loan.amount);
    if (difference !== 0)
      issues.push({
        path: ['deposit', 'sources'],
        message: `Your deposit is ${pounds(Math.abs(difference))} ${difference < 0 ? 'short' : 'over'}`,
      });
    values.deposit.sources.forEach((source, index) => {
      if (source.type !== 'gift') return;
      for (const key of ['giftor', 'relationship', 'giftLetter'] as const)
        if (!source[key]) issues.push({ path: ['deposit', 'sources', index, key], message: 'Required' });
    });
  }

  values.declarations.forEach((declaration, index) => {
    if (!declaration.accepted) issues.push({ path: ['declarations', index, 'accepted'], message: 'Required' });
  });
  return issues;
};

/** The warnings of every rule, without the postcode lookup. */
export const warningsOf = (values: Application): Issue[] => {
  const { loan, property } = values;
  const issues: Issue[] = [];
  const ltv = property.value > 0 ? (loan.amount / property.value) * 100 : 0;
  if (ltv > 90 && ltv <= 95)
    issues.push({ path: ['loan', 'amount'], message: `High loan to value (${Math.round(ltv)}%)` });
  const multiple = incomeMultiple(values);
  if (multiple > 4.5 && multiple <= 5.5)
    issues.push({ path: ['loan', 'amount'], message: `This is ${multiple.toFixed(1)}× your income` });
  const lease = property.tenure.type === 'leasehold' ? property.tenure.leaseYears : null;
  if (isNumber(lease) && lease >= 70 && lease < 85)
    issues.push({ path: ['property', 'tenure', 'leaseYears'], message: 'Short lease' });
  return issues;
};

const postcodePath = ['property', 'postcode'];

/** A Standard Schema of the issues of `issuesOf`, with the postcode lookup of `lookupIssue` when a postcode is set. */
const schemaOf = (
  issuesOf: (values: Application) => Issue[],
  lookupIssue: (result: Awaited<ReturnType<typeof lookupPostcode>>) => string | undefined,
): StandardSchemaV1<Application> => ({
  '~standard': {
    version: 1,
    vendor: 'oxform-stress',
    validate: value => {
      const values = value as Application;
      const result = (issues: Issue[]) => (issues.length > 0 ? { issues } : { value: values });
      const issues = issuesOf(values);
      if (values.property.postcode.trim() === '') return result(issues);
      return lookupPostcode(values.property.postcode).then(lookup => {
        const message = lookupIssue(lookup);
        return result(message ? [...issues, { path: postcodePath, message }] : issues);
      });
    },
  },
});

export const errorSchema = schemaOf(errorsOf, lookup =>
  lookup.status === 'unknown' ? 'We cannot find this postcode' : undefined,
);
export const warningSchema = schemaOf(warningsOf, lookup =>
  lookup.status === 'failed' ? 'We could not check this postcode' : undefined,
);
