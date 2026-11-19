import type { Path } from '@oxform/core';
import { steps, type Application, type Step } from './values';

/** The steps that show: the deposit step only for a purchase (L7). */
export const visibleSteps = (purpose: Application['loan']['purpose']): Step[] =>
  steps.filter(step => step !== 'deposit' || purpose === 'purchase');

/** S1: the paths that "Next" validates on each step. */
export const pathsOf = (step: Step, values: Application): Path<Application>[] => {
  const each = <const Key extends keyof Application['applicants'][number]>(keys: Key[]) =>
    values.applicants.flatMap((_, index) => keys.map(key => `applicants.${index}.${key}` as const));
  switch (step) {
    case 'loan':
      return ['loan', 'property'];
    case 'applicants':
      return each(['name', 'dateOfBirth', 'email', 'nationalInsurance', 'addresses']);
    case 'employment':
      return each(['employment']);
    case 'commitments':
      return [...each(['outgoings']), 'liabilities'];
    case 'deposit':
      return ['deposit'];
    case 'review':
      return ['declarations'];
  }
};

/** The step that shows the field at `path`. */
export const stepOf = (path: string): Step => {
  const [head, , key] = path.split('.');
  if (head === 'loan' || head === 'property') return 'loan';
  if (head === 'liabilities') return 'commitments';
  if (head === 'deposit') return 'deposit';
  if (head === 'declarations') return 'review';
  if (key === 'employment') return 'employment';
  if (key === 'outgoings') return 'commitments';
  return 'applicants';
};

/** The first step, in step order, that holds one of `paths`. */
export const firstStepOf = (paths: string[]): Step | undefined => {
  const holding = new Set(paths.map(stepOf));
  return steps.find(step => holding.has(step));
};
