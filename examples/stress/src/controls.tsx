import { idPart, type Path } from '@oxform/core';
import { createElement, type ReactNode } from 'react';
import { messageId } from './form';
import { Field, FieldError, FieldWarning, useForm, useSelector } from './parts';
import type { Application } from './values';

type Key = Path<Application>;

const join = (...ids: (string | false | undefined)[]) => ids.filter(Boolean).join(' ') || undefined;

/** The ids of the messages of `path` that show, for `aria-describedby`. */
const useDescribedBy = (path: string) => {
  const form = useForm();
  const [error, warning] = useSelector(
    state => [(state.error[path] ?? []).length > 0, (state.warning[path] ?? []).length > 0] as const,
    { compare: (left, right) => left[0] === right[0] && left[1] === right[1] },
  );
  return join(error && messageId(form.id, path, 'error'), warning && messageId(form.id, path, 'warning'));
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

/**
 * One field with its label, its error and its warning. The `field` part describes the field by its error only, so
 * the render function adds the warning to `aria-describedby`.
 */
export const Control = ({ label, path, type, options }: ControlProps) => {
  const form = useForm();
  const describedBy = useDescribedBy(path);
  return (
    <div className='control'>
      <label htmlFor={fieldId(form.id, path)}>{label}</label>
      <Field
        name={path}
        type={type}
        render={props =>
          createElement(
            options ? 'select' : 'input',
            { ...props, 'aria-describedby': describedBy },
            options?.map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            )),
          )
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
 * A select that picks the type of a block and replaces the block (P5, E2, D2). `reset.at` writes the new block and
 * clears the status and the entries of the old one.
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
  readonly replace: (type: Type) => unknown;
}) => {
  const form = useForm();
  const id = fieldId(form.id, `${path}.type`);
  return (
    <div className='control'>
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        onChange={event => form.reset.at(path, { value: replace(event.target.value as Type) as never })}
      >
        {options.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
};
