import { idPart, type Path, type PathValue } from '@oxform/core';
import { createElement, type ReactNode } from 'react';
import { messageId } from './form';
import { Field, FieldError, FieldWarning, useForm, useSelector } from './parts';
import type { Application } from './values';

type Key = Path<Application>;

const join = (...ids: (string | false | undefined)[]) => ids.filter(Boolean).join(' ') || undefined;

type Check = 'error' | 'warning';

/** The ids of the messages of `path` that show, for `aria-describedby`. */
const useDescribedBy = (path: string, checks: readonly Check[] = ['error', 'warning']) => {
  const form = useForm();
  return useSelector(state =>
    join(...checks.map(check => (state[check][path] ?? []).length > 0 && messageId(form.id, path, check))),
  );
};

export const fieldId = (formId: string, path: string) => `${formId}-${idPart(path)}`;

export const Messages = ({ path }: { readonly path: Key }) => (
  <>
    <FieldError name={path} />
    <FieldWarning name={path} />
  </>
);

type ControlProps = {
  readonly label: string;
  readonly path: Key;
  readonly type?: string;
  readonly options?: readonly (readonly [value: string, label: string])[];
};

/** One field with its label, its error and its warning. The `field` part adds the error id to the warning id. */
export const Control = ({ label, path, type, options }: ControlProps) => {
  const form = useForm();
  const warningId = useDescribedBy(path, ['warning']);
  return (
    <div className='control'>
      <label htmlFor={fieldId(form.id, path)}>{label}</label>
      <Field
        name={path}
        type={type}
        aria-describedby={warningId}
        render={
          options &&
          (props =>
            createElement(
              'select',
              props,
              options.map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              )),
            ))
        }
      />
      <Messages path={path} />
    </div>
  );
};

/** A list or a block whose own path has messages, such as the address history. */
export const Group = ({
  legend,
  path,
  children,
}: {
  readonly legend: string;
  readonly path?: Key;
  readonly children: ReactNode;
}) => {
  const describedBy = useDescribedBy(path ?? '');
  const invalid = useSelector(state => (path ? (state.error[path] ?? []).length > 0 : false));
  return (
    <fieldset
      aria-describedby={path && describedBy}
      aria-invalid={invalid || undefined}
      tabIndex={invalid ? -1 : undefined}
    >
      <legend>{legend}</legend>
      {children}
      {path && <Messages path={path} />}
    </fieldset>
  );
};

/**
 * A select that picks the type of a block and replaces the block (P5, E2, D2). `events.replace` writes the new block
 * as a change and clears the status and the entries of the old one.
 */
export const TypeSelect = <Type extends string>({
  label,
  path,
  value,
  options,
  replace,
}: {
  readonly label: string;
  readonly path: Key;
  readonly value: Type;
  readonly options: readonly (readonly [Type, string])[];
  readonly replace: (type: Type) => PathValue<Application, Key>;
}) => {
  const form = useForm();
  const id = fieldId(form.id, `${path}.type`);
  return (
    <div className='control'>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={event => form.events.replace(path, replace(event.target.value as Type))}>
        {options.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
};
