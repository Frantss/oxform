import { useSyncExternalStore } from 'react';
import { Control, TypeSelect } from './controls';
import { useSelector } from './parts';
import { peekPostcode, subscribePostcodes } from './postcodes';
import { emptyTenure, type Tenure } from './values';

/** P1: "Checking…" while the lookup of the postcode in the field runs. */
const Checking = () => {
  const postcode = useSelector(state => state.values.property.postcode);
  const pending = useSyncExternalStore(
    subscribePostcodes,
    () => peekPostcode(postcode)?.status === 'pending',
    () => false,
  );
  return pending ? <p>Checking…</p> : null;
};

export const LoanStep = () => {
  const purpose = useSelector(state => state.values.loan.purpose);
  const tenure = useSelector(state => state.values.property.tenure.type);
  return (
    <>
      <Control
        label='Purpose'
        path='loan.purpose'
        options={[
          ['purchase', 'Purchase'],
          ['remortgage', 'Remortgage'],
          ['equity-release', 'Equity release'],
        ]}
      />
      <Control label='Loan amount' path='loan.amount' type='number' />
      <Control label='Term (years)' path='loan.termYears' type='number' />
      {purpose === 'remortgage' && <Control label='Current lender' path='loan.existingLender' />}
      <Control label='Postcode' path='property.postcode' />
      <Checking />
      <Control label='Address' path='property.address' />
      <Control label='Property value' path='property.value' type='number' />
      <TypeSelect<Tenure['type']>
        label='Tenure'
        path='property.tenure'
        value={tenure}
        options={[
          ['freehold', 'Freehold'],
          ['leasehold', 'Leasehold'],
        ]}
        replace={emptyTenure}
      />
      {tenure === 'leasehold' && (
        <>
          <Control label='Lease years left' path='property.tenure.leaseYears' type='number' />
          <Control label='Ground rent' path='property.tenure.groundRent' type='number' />
        </>
      )}
    </>
  );
};
