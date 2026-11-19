// Builders of valid applications for the specs.

export * from '../../src/values';
import type { Applicant, Application, Liability } from '../../src/values';

export const knownPostcode = { postcode: 'SW1A 1AA', address: '10 Example Street, London' };

export const firstApplicant = (): Applicant => ({
  name: 'Ada Lovelace',
  dateOfBirth: '1990-05-01',
  email: 'ada@example.com',
  nationalInsurance: 'AB123456C',
  addresses: [{ postcode: knownPostcode.postcode, from: '2020-01', to: null }],
  employment: [
    {
      type: 'employed',
      employer: 'Acme',
      startDate: '2018-04-01',
      income: [{ source: 'salary', amount: 60000, frequency: 'annual' }],
    },
  ],
  outgoings: [],
});

export const secondApplicant = (): Applicant => ({
  name: 'Grace Hopper',
  dateOfBirth: '1985-12-09',
  email: 'grace@example.com',
  nationalInsurance: 'CD123456D',
  addresses: [{ postcode: knownPostcode.postcode, from: '2019-06', to: null }],
  employment: [
    {
      type: 'employed',
      employer: 'Navy',
      startDate: '2015-01-01',
      income: [{ source: 'salary', amount: 30000, frequency: 'annual' }],
    },
  ],
  outgoings: [],
});

export const liability = (overrides: Partial<Liability> = {}): Liability => ({
  type: 'card',
  owner: 'applicant-1',
  balance: 1000,
  monthly: 0,
  repaidBeforeCompletion: false,
  ...overrides,
});

/**
 * A purchase that follows every rule on 2026-11-19: loan to value 80%, an income multiple of 4, a deposit that adds
 * up. `edit` changes a copy before it is returned.
 */
export const application = (edit: (values: Application) => void = () => {}): Application => {
  const values: Application = {
    loan: { purpose: 'purchase', amount: 240000, termYears: 25, existingLender: '' },
    property: {
      postcode: knownPostcode.postcode,
      address: knownPostcode.address,
      value: 300000,
      tenure: { type: 'freehold' },
    },
    applicants: [firstApplicant()],
    liabilities: [],
    deposit: { sources: [{ type: 'savings', amount: 60000 }] },
    declarations: [{ accepted: true }],
  };
  edit(values);
  return values;
};

/** Adds the second applicant and their declaration. */
export const withSecondApplicant = (values: Application) => {
  values.applicants.push(secondApplicant());
  values.declarations.push({ accepted: true });
};
