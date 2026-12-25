import type { StandardSchemaV1 } from '@standard-schema/spec';
import { defineForm, type Form } from '@oxform/core';
import { standard } from '@oxform/core/presets';

type Login = { email: string };
const defaults = { email: 'hello@example.com' };
const schema: StandardSchemaV1<Login> = {
  '~standard': { version: 1, vendor: 'oxform-test', validate: () => ({ value: defaults }) },
};
const preset = <V, Api extends {}, Options, State extends {}, Slots, Fields>(
  input: Form<V, Api, Options, State, Slots, Fields>,
) => input.extend(standard);
export const login = defineForm({ schema, defaultValues: defaults }).extend(preset);
const instance = login.create();
const values = instance.values.get();
type Exact<T> = 0 extends 1 & T ? never : [T, Login] extends [Login, T] ? T : never;
const inferred: Exact<typeof values> = values;
if (inferred.email !== defaults.email) throw new Error('Unexpected default value');
