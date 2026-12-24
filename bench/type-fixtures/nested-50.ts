import { defineForm } from '@oxform/core';
import { standard } from '@oxform/core/presets';
import { createParts } from '@oxform/react';
import type { StandardSchemaV1 } from '@standard-schema/spec';

interface Section {
  f0: string;
  f1: string;
  f2: string;
  f3: string;
  f4: string;
  f5: string;
  f6: string;
  f7: string;
  f8: string;
  f9: string;
}

interface Nested50 {
  s0: Section;
  s1: Section;
  s2: Section;
  s3: Section;
  s4: Section;
}

declare const schema: StandardSchemaV1<Nested50, Nested50>;
declare const defaults: Nested50;

export const form = defineForm({ schema, defaultValues: defaults })
  .extend(standard)
  .configure({ error: { blur: schema, submit: schema } });

export const parts = createParts(form, { fieldError: 'span' });
export const instance = form.create();
instance.events.change('s2.f5', 'updated');
instance.field('s4.f9').change('done');
