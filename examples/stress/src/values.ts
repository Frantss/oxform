// The values of the application, as `spec.md` describes them.

export type Frequency = 'weekly' | 'monthly' | 'annual';
export type Income = { source: 'salary' | 'bonus' | 'overtime'; amount: number; frequency: Frequency };
export type Employment =
  | { type: 'employed'; employer: string; startDate: string; income: Income[] }
  | { type: 'self-employed'; business: string; yearsTrading: number; netProfit: [number, number] }
  | { type: 'retired'; pension: number; frequency: Frequency };
export type Address = { postcode: string; from: string; to: string | null };
export type Applicant = {
  name: string;
  dateOfBirth: string;
  email: string;
  nationalInsurance: string;
  addresses: Address[];
  employment: Employment[];
  outgoings: { label: string; monthly: number }[];
};
export type Liability = {
  type: 'card' | 'loan' | 'other';
  owner: 'applicant-1' | 'applicant-2' | 'joint';
  balance: number;
  monthly: number;
  repaidBeforeCompletion: boolean;
};
export type DepositSource =
  | { type: 'savings'; amount: number }
  | { type: 'gift'; amount: number; giftor: string; relationship: string; giftLetter: boolean }
  | { type: 'sale'; amount: number };
export type Tenure = { type: 'freehold' } | { type: 'leasehold'; leaseYears: number | null; groundRent: number | null };
export type Application = {
  loan: {
    purpose: 'purchase' | 'remortgage' | 'equity-release';
    amount: number;
    termYears: number;
    existingLender: string;
  };
  property: { postcode: string; address: string; value: number; tenure: Tenure };
  applicants: Applicant[];
  liabilities: Liability[];
  deposit: { sources: DepositSource[] };
  declarations: { accepted: boolean }[];
};

export type Step = 'loan' | 'applicants' | 'employment' | 'commitments' | 'deposit' | 'review';

export const steps = [
  'loan',
  'applicants',
  'employment',
  'commitments',
  'deposit',
  'review',
] as const satisfies readonly Step[];

export const stepHeadings: Record<Step, string> = {
  loan: 'Loan and property',
  applicants: 'Applicants',
  employment: 'Employment and income',
  commitments: 'Commitments',
  deposit: 'Deposit',
  review: 'Review and declarations',
};

export const emptyApplicant = (): Applicant => ({
  name: '',
  dateOfBirth: '',
  email: '',
  nationalInsurance: '',
  addresses: [{ postcode: '', from: '', to: null }],
  employment: [],
  outgoings: [],
});

export const emptyApplication = (): Application => ({
  loan: { purpose: 'purchase', amount: 0, termYears: 25, existingLender: '' },
  property: { postcode: '', address: '', value: 0, tenure: { type: 'freehold' } },
  applicants: [emptyApplicant()],
  liabilities: [],
  deposit: { sources: [] },
  declarations: [{ accepted: false }],
});

/** The value a block of each type starts with when the user picks the type. */
export const emptyTenure = (type: Tenure['type']): Tenure =>
  type === 'freehold' ? { type } : { type, leaseYears: null, groundRent: null };

export const emptyEmployment = (type: Employment['type']): Employment =>
  type === 'employed'
    ? { type, employer: '', startDate: '', income: [{ source: 'salary', amount: 0, frequency: 'annual' }] }
    : type === 'self-employed'
      ? { type, business: '', yearsTrading: 0, netProfit: [0, 0] }
      : { type, pension: 0, frequency: 'monthly' };

export const emptySource = (type: DepositSource['type']): DepositSource =>
  type === 'gift' ? { type, amount: 0, giftor: '', relationship: '', giftLetter: false } : { type, amount: 0 };

export const emptyLiability = (): Liability => ({
  type: 'card',
  owner: 'applicant-1',
  balance: 0,
  monthly: 0,
  repaidBeforeCompletion: false,
});
