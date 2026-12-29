import { defineForm } from '@oxform/core';
import { standard } from '@oxform/core/presets';
import { createParts } from '@oxform/preact';
import { renderToString } from 'preact-render-to-string';

const form = defineForm({
  schema: {
    '~standard': { version: 1, vendor: 'consumer', validate: value => ({ value: value as { name: string } }) },
  },
  defaultValues: { name: 'Ada' },
}).extend(standard);
const { Root, Field } = createParts(form);

const html = renderToString(
  <Root>
    <Field name='name' />
  </Root>,
);
if (!/^<form><input [^>]*value="Ada"/.test(html)) throw new Error(`Unexpected server HTML: ${html}`);

export const rejected = () => (
  // @ts-expect-error `nope` is not a path of the form.
  <Field name='nope' />
);
