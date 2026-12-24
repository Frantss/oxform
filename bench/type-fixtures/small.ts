import { defineForm, slots } from '@oxform/core';
import {
  check,
  events,
  fieldErrorSlots,
  rootSlots,
  status,
  submit,
  submitSlots,
  validation,
  values,
} from '@oxform/core/behaviors';
import { createParts } from '@oxform/react';
import type { StandardSchemaV1 } from '@standard-schema/spec';

interface SignIn {
  email: string;
  password: string;
  remember: boolean;
  tenant: string;
  otp: string;
}

declare const schema: StandardSchemaV1<SignIn, SignIn>;

export const form = defineForm({
  schema,
  defaultValues: { email: '', password: '', remember: false, tenant: 'default', otp: '' },
})
  .extend(values)
  .extend(validation)
  .extend(check('error', { blocking: true, exclusive: true }))
  .extend(status)
  .extend(events)
  .extend(submit)
  .extend(slots(slot => ({ ...rootSlots(slot), ...fieldErrorSlots(slot), ...submitSlots(slot) })))
  .configure({ error: { blur: schema, submit: schema } });

export const parts = createParts(form, { fieldError: 'span' });
export const instance = form.create();
instance.events.change('email', 'a@b.com');
