import { defineExtension, defineForm, defineScope } from '@oxform/core';
import { check } from '@oxform/core/behaviors';
import { standard } from '@oxform/core/presets';
import { createParts } from '@oxform/react';
import type { StandardSchemaV1 } from '@standard-schema/spec';

interface Address {
  line1: string;
  city: string;
  postcode: string;
}

type Employment =
  | { type: 'employed'; employer: string; salary: number }
  | { type: 'self'; business: string; netProfit: number; years: number };

interface Liability {
  lender: string;
  balance: number;
  monthly: number;
  active: boolean;
}

interface Application {
  email: string;
  employment: Employment;
  liabilities: Liability[];
}

declare const addressSchema: StandardSchemaV1<Address, Address>;
declare const appSchema: StandardSchemaV1<Application, Application>;
declare const defaults: Application;

const addressScope = defineScope({
  schema: addressSchema,
  defaultValues: { line1: '', city: '', postcode: '' },
  checks: { error: { blur: addressSchema } },
});

const audit = <Values>(form: import('@oxform/core').Extendable<Values, {}>) =>
  defineExtension(form, {
    name: 'audit',
    api: () => ({ audit: { mark: () => true } }),
  });

export const form = defineForm({
  schema: appSchema,
  defaultValues: defaults,
  scopes: { home: addressScope, work: addressScope },
})
  .extend(standard)
  .extend(check('warning', { blocking: false }))
  .extend(audit)
  .configure({ error: { blur: appSchema, submit: appSchema }, revalidate: 'seen' });

export const parts = createParts(form, { fieldError: 'span' });
export const instance = form.create();
instance.arrays.append('liabilities', { lender: 'Acme', balance: 500, monthly: 25, active: true });
instance.events.replace('employment', { type: 'self', business: 'Lab', netProfit: 90000, years: 3 });
instance.field('home.city').change('Lisbon');
