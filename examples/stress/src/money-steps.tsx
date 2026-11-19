// The employment, commitments, deposit and review steps.
import { memo, useCallback } from 'react';
import { Control, Group, TypeSelect } from './controls';
import { Submit, useArray, useForm, useSelector } from './parts';
import { annualIncome } from './rules';
import { emptyEmployment, emptyLiability, emptySource, type DepositSource, type Employment } from './values';

const frequencies = [
  ['weekly', 'Weekly'],
  ['monthly', 'Monthly'],
  ['annual', 'Annual'],
] as const;

const Incomes = ({ path }: { readonly path: `applicants.${number}.employment.${number}` }) => {
  const incomes = useArray(`${path}.income`);
  return (
    <Group legend='Incomes' path={`${path}.income`}>
      {incomes.ids.map((id, row) => (
        <fieldset key={id}>
          <legend>Income {row + 1}</legend>
          <Control
            label='Source'
            path={`${path}.income.${row}.source`}
            options={[
              ['salary', 'Salary'],
              ['bonus', 'Bonus'],
              ['overtime', 'Overtime'],
            ]}
          />
          <Control label='Amount' path={`${path}.income.${row}.amount`} type='number' />
          <Control label='Frequency' path={`${path}.income.${row}.frequency`} options={frequencies} />
          {row > 0 && (
            <button type='button' onClick={() => incomes.move(row, row - 1)}>
              Move up
            </button>
          )}
          <button type='button' onClick={() => incomes.remove(row)}>
            Remove
          </button>
        </fieldset>
      ))}
      <button type='button' onClick={() => incomes.append({ source: 'salary', amount: 0, frequency: 'annual' })}>
        Add income
      </button>
    </Group>
  );
};

const EmploymentBlock = ({
  path,
  row,
}: {
  readonly path: `applicants.${number}.employment.${number}`;
  readonly row: number;
}) => {
  const type = useSelector(state => {
    const [, applicant, , item] = path.split('.');
    return state.values.applicants[Number(applicant)]?.employment[Number(item)]?.type ?? 'employed';
  });
  return (
    <fieldset>
      <legend>Employment {row + 1}</legend>
      <TypeSelect<Employment['type']>
        label='Employment type'
        path={path}
        value={type}
        options={[
          ['employed', 'Employed'],
          ['self-employed', 'Self-employed'],
          ['retired', 'Retired'],
        ]}
        replace={emptyEmployment}
      />
      {type === 'employed' && (
        <>
          <Control label='Employer' path={`${path}.employer`} />
          <Control label='Start date' path={`${path}.startDate`} type='date' />
          <Incomes path={path} />
        </>
      )}
      {type === 'self-employed' && (
        <>
          <Control label='Business name' path={`${path}.business`} />
          <Control label='Years trading' path={`${path}.yearsTrading`} type='number' />
          <Control label='Net profit year 1' path={`${path}.netProfit.0`} type='number' />
          <Control label='Net profit year 2' path={`${path}.netProfit.1`} type='number' />
        </>
      )}
      {type === 'retired' && (
        <>
          <Control label='Pension' path={`${path}.pension`} type='number' />
          <Control label='Frequency' path={`${path}.frequency`} options={frequencies} />
        </>
      )}
    </fieldset>
  );
};

export const EmploymentStep = () => {
  const applicants = useArray('applicants');
  return applicants.ids.map((id, index) => <ApplicantEmployment key={id} index={index} />);
};

const ApplicantEmployment = ({ index }: { readonly index: number }) => {
  const employment = useArray(`applicants.${index}.employment`);
  return (
    <fieldset>
      <legend>Applicant {index + 1}</legend>
      <Group legend='Employments' path={`applicants.${index}.employment`}>
        {employment.ids.map((id, row) => (
          <EmploymentBlock key={id} path={`applicants.${index}.employment.${row}`} row={row} />
        ))}
        <button type='button' onClick={() => employment.append(emptyEmployment('employed'))}>
          Add employment
        </button>
      </Group>
    </fieldset>
  );
};

/** One row per liability. `memo` keeps a row from rendering when another row changes. */
const LiabilityRow = memo(
  ({
    row,
    remove,
    moveUp,
  }: {
    readonly row: number;
    readonly remove: (row: number) => void;
    readonly moveUp: (row: number) => void;
  }) => {
    const applicants = useSelector(state => state.values.applicants.length);
    const owner = useSelector(state => state.values.liabilities[row]?.owner);
    const path = `liabilities.${row}` as const;
    return (
      <fieldset>
        <legend>Liability {row + 1}</legend>
        <Control
          label='Type'
          path={`${path}.type`}
          options={[
            ['card', 'Card'],
            ['loan', 'Loan'],
            ['other', 'Other'],
          ]}
        />
        <Control
          label='Owner'
          path={`${path}.owner`}
          options={[
            ['applicant-1', 'Applicant 1'],
            ...(applicants > 1 ? ([['applicant-2', 'Applicant 2']] as const) : []),
            ...(applicants === 1 && owner === 'applicant-2'
              ? ([['applicant-2', 'Applicant 2 (removed)']] as const)
              : []),
            ['joint', 'Joint'],
          ]}
        />
        <Control label='Balance' path={`${path}.balance`} type='number' />
        <Control label='Monthly payment' path={`${path}.monthly`} type='number' />
        <Control label='Repaid before completion' path={`${path}.repaidBeforeCompletion`} type='checkbox' />
        {row > 0 && (
          <button type='button' onClick={() => moveUp(row)}>
            Move up
          </button>
        )}
        <button type='button' onClick={() => remove(row)}>
          Remove
        </button>
      </fieldset>
    );
  },
);

export const CommitmentsStep = () => {
  const form = useForm();
  const liabilities = useArray('liabilities');
  const remove = useCallback((row: number) => form.array('liabilities').remove(row), [form]);
  const moveUp = useCallback((row: number) => form.array('liabilities').move(row, row - 1), [form]);
  return (
    <Group legend='Liabilities' path='liabilities'>
      {liabilities.ids.map((id, row) => (
        <LiabilityRow key={id} row={row} remove={remove} moveUp={moveUp} />
      ))}
      <button type='button' onClick={() => liabilities.append(emptyLiability())}>
        Add liability
      </button>
    </Group>
  );
};

const SourceBlock = ({ row }: { readonly row: number }) => {
  const source = useSelector(state => state.values.deposit.sources[row]);
  const path = `deposit.sources.${row}` as const;
  if (!source) return null;
  return (
    <fieldset>
      <legend>Source {row + 1}</legend>
      <TypeSelect<DepositSource['type']>
        label='Source type'
        path={path}
        value={source.type}
        options={[
          ['savings', 'Savings'],
          ['gift', 'Gift'],
          ['sale', 'Sale of a property'],
        ]}
        replace={type => ({ ...emptySource(type), amount: source.amount })}
      />
      <Control label='Amount' path={`${path}.amount`} type='number' />
      {source.type === 'gift' && (
        <>
          <Control label='Giftor' path={`${path}.giftor`} />
          <Control label='Relationship' path={`${path}.relationship`} />
          <Control label='Gift letter' path={`${path}.giftLetter`} type='checkbox' />
        </>
      )}
    </fieldset>
  );
};

export const DepositStep = () => {
  const sources = useArray('deposit.sources');
  return (
    <Group legend='Deposit sources' path='deposit.sources'>
      {sources.ids.map((id, row) => (
        <SourceBlock key={id} row={row} />
      ))}
      <button type='button' onClick={() => sources.append(emptySource('savings'))}>
        Add source
      </button>
    </Group>
  );
};

const pounds = (amount: number) => `£${amount.toLocaleString('en-GB')}`;

export const ReviewStep = () => {
  const incomes = useSelector(state => state.values.applicants.map(annualIncome), {
    compare: (left, right) => left.length === right.length && left.every((value, index) => value === right[index]),
  });
  return (
    <>
      <table aria-label='Income'>
        <tbody>
          {incomes.map((income, index) => (
            <tr key={index}>
              <th scope='row'>Applicant {index + 1}</th>
              <td>{pounds(income)}</td>
            </tr>
          ))}
          <tr>
            <th scope='row'>Total</th>
            <td>{pounds(incomes.reduce((sum, income) => sum + income, 0))}</td>
          </tr>
        </tbody>
      </table>
      {incomes.map((_, index) => (
        <fieldset key={index}>
          <legend>Declaration of applicant {index + 1}</legend>
          <Control label='I accept the declaration' path={`declarations.${index}.accepted`} type='checkbox' />
        </fieldset>
      ))}
      <Submit>Submit</Submit>
    </>
  );
};
