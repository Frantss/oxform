import { Control, fieldId, Group, Messages } from './controls';
import { messageId } from './form';
import { useArray, useField, useForm, useSelector } from './parts';
import { emptyApplicant } from './values';

/** A5: stored as `AB123456C`, shown as `AB 12 34 56 C`. The `normalize` extension strips the spaces of each write. */
const groupNationalInsurance = (stored: string) =>
  [stored.slice(0, 2), stored.slice(2, 4), stored.slice(4, 6), stored.slice(6, 8), stored.slice(8)]
    .filter(Boolean)
    .join(' ');

const NationalInsurance = ({ index }: { readonly index: number }) => {
  const form = useForm();
  const path = `applicants.${index}.nationalInsurance` as const;
  const field = useField(path);
  const invalid = useSelector(state => (state.error[path] ?? []).length > 0);
  return (
    <div className='control'>
      <label htmlFor={field.state.id}>National Insurance number</label>
      <input
        id={field.state.id}
        ref={element => field.register(element)}
        value={groupNationalInsurance(field.state.value ?? '')}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? messageId(form.id, path, 'error') : undefined}
        onChange={event => field.change(event.target.value)}
        onFocus={() => field.focus()}
        onBlur={() => field.blur()}
      />
      <Messages path={path} />
    </div>
  );
};

/** The end month of an address. An empty month is the current address, stored as `null`. */
const EndMonth = ({ path }: { readonly path: `applicants.${number}.addresses.${number}.to` }) => {
  const form = useForm();
  const field = useField(path);
  const id = fieldId(form.id, path);
  return (
    <div className='control'>
      <label htmlFor={id}>To</label>
      <input
        id={id}
        type='month'
        ref={element => field.register(element)}
        value={field.state.value ?? ''}
        onChange={event => field.change(event.target.value === '' ? null : event.target.value)}
        onFocus={() => field.focus()}
        onBlur={() => field.blur()}
      />
    </div>
  );
};

const Addresses = ({ index }: { readonly index: number }) => {
  const addresses = useArray(`applicants.${index}.addresses`);
  return (
    <Group legend='Addresses' path={`applicants.${index}.addresses`}>
      {addresses.ids.map((id, row) => (
        <fieldset key={id}>
          <legend>Address {row + 1}</legend>
          <Control label='Postcode' path={`applicants.${index}.addresses.${row}.postcode`} />
          <Control label='From' path={`applicants.${index}.addresses.${row}.from`} type='month' />
          <EndMonth path={`applicants.${index}.addresses.${row}.to`} />
          {row > 0 && (
            <button type='button' onClick={() => addresses.move(row, row - 1)}>
              Move up
            </button>
          )}
          <button type='button' onClick={() => addresses.remove(row)}>
            Remove
          </button>
        </fieldset>
      ))}
      <button type='button' onClick={() => addresses.append({ postcode: '', from: '', to: null })}>
        Add address
      </button>
    </Group>
  );
};

export const ApplicantsStep = () => {
  const applicants = useArray('applicants');
  const declarations = useArray('declarations');
  return (
    <>
      {applicants.ids.map((id, index) => (
        <fieldset key={id}>
          <legend>Applicant {index + 1}</legend>
          <Control label='Name' path={`applicants.${index}.name`} />
          <Control label='Date of birth' path={`applicants.${index}.dateOfBirth`} type='date' />
          <Control label='Email' path={`applicants.${index}.email`} />
          <NationalInsurance index={index} />
          <Addresses index={index} />
          {index === 1 && (
            <button
              type='button'
              onClick={() => {
                applicants.remove(1);
                declarations.remove(1);
              }}
            >
              Remove applicant
            </button>
          )}
        </fieldset>
      ))}
      {applicants.ids.length === 1 && (
        <button
          type='button'
          onClick={() => {
            applicants.append(emptyApplicant());
            declarations.append({ accepted: false });
          }}
        >
          Add applicant
        </button>
      )}
    </>
  );
};
