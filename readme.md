# Oxform

Define a form in TypeScript and render it in Preact 11, React 19 or Solid 2.

Oxform infers field types from a [Standard Schema](https://standardschema.dev/) validator. Start with the `standard` preset or compose just the behaviors your form needs.

```sh
npm install @oxform/core zod
```

Save this as `sign-in.ts`. The first submission fails validation. The second corrects the email address and submits the same form.

```ts
import { defineForm } from '@oxform/core';
import { standard } from '@oxform/core/presets';
import { z } from 'zod';

const schema = z.object({
  email: z.email('Enter an email address.'),
  password: z.string().min(8),
});

const signIn = defineForm({
  schema,
  defaultValues: { email: '', password: '' },
})
  .extend(standard)
  .configure({
    error: { blur: schema, submit: schema },
    onInvalid: () => console.log('Check the form'),
    onSubmit: async values => console.log('Signing in as', values.email),
  });

const form = signIn.create();
form.values.set('password', 'example-password');
form.values.set('email', 'ada');
await form.submit.run();

form.values.set('email', 'ada@example.com');
await form.submit.run();
```

Run `bun sign-in.ts`. You should see `Check the form` followed by `Signing in as ada@example.com`. Change the password to fewer than eight characters and both submissions will fail.

## Packages

| Package                                         | Entry points                              | Purpose                                |
| ----------------------------------------------- | ----------------------------------------- | -------------------------------------- |
| [`@oxform/core`](./packages/core/readme.md)     | `.`, `/behaviors`, `/presets`, `/adapter` | The main APIs, the built-in extensions |
| [`@oxform/preact`](./packages/preact/readme.md) | `.`                                       | The Preact adapter. Peer: Preact 11    |
| [`@oxform/react`](./packages/react/readme.md)   | `.`                                       | The React adapter. Peer: React 19      |
| [`@oxform/solid`](./packages/solid/readme.md)   | `.` (Solid 2)                             | The Solid adapter                      |

Install the adapter alongside `@oxform/core`. All packages use ES modules. The scoped packages replace the deprecated `oxform-core` and `oxform-react`.

## Documentation and playground

To render the same form, pass `signIn` to `createParts` from your adapter. Use `Root` for the form, `Field` for each input, `FieldError` for its message and `Submit` for the button. The [Preact](packages/preact/readme.md), [React](packages/react/readme.md) and [Solid](packages/solid/readme.md) guides show the markup.

The [sign-in example](examples/kit/src/sign-in.ts) builds the chain one behavior at a time. It leaves out arrays and reset because the page needs neither. Try the [framework examples](examples) in the [documentation playground](https://oxform.frantss.uy/playground).

[Documentation index for agents](https://oxform.frantss.uy/llms.txt) · [Contributor guide](docs/commands.md) · [MIT license](license.md)
