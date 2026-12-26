# Oxform

Define a form once in TypeScript and use it in React 19 or Solid 2. Oxform infers field types from your [Standard Schema](https://standardschema.dev/) validator.

```sh
npm install @oxform/core zod
```

Use the `standard` preset to create and submit a form with a single email field:

```ts
import { defineForm } from '@oxform/core';
import { standard } from '@oxform/core/presets';
import { z } from 'zod';

const signIn = defineForm({
  schema: z.object({ email: z.email() }),
  defaultValues: { email: '' },
})
  .extend(standard)
  .configure({ onSubmit: async values => console.log(values.email) });

const form = signIn.create();
form.values.set('email', 'ada@example.com');
await form.submit.run();
```

To choose individual behaviors, see the [sign-in example](examples/kit/src/sign-in.ts).

## Packages

| Package                                   | Purpose                              |
| ----------------------------------------- | ------------------------------------ |
| [@oxform/core](packages/core/readme.md)   | Define forms, presets and behaviors. |
| [@oxform/react](packages/react/readme.md) | Render form fields in React 19.      |
| [@oxform/solid](packages/solid/readme.md) | Render form fields in Solid 2.       |

Install the adapter alongside `@oxform/core`. All packages use ES modules. The scoped packages replace the deprecated `oxform-core` and `oxform-react`.

## Documentation

[Documentation](https://oxform.frantss.uy) · [Examples](examples) · [Contributing](docs/commands.md) · [MIT license](license.md)
