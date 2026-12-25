# @oxform/solid

The Solid 2 adapter of [Oxform](https://source.tanstack.com/@frantss/oxform), a framework-agnostic form library. It
turns the slots of a form into Solid components and hooks.

## Install

```bash
npm install @oxform/core @oxform/solid solid-js@2 @solidjs/web@2
```

Import `createParts`, `usePart` and the part types from `@oxform/solid`. Set `jsxImportSource` to `@solidjs/web`.

## Example

`createParts` gives one component per slot of the form, and the hooks of the form. The state of a slot is
a function in Solid.

```tsx
import { createParts } from '@oxform/solid';
import { signInPage } from './sign-in-page';

const { Root, Field, FieldError, Submit } = createParts(signInPage, { fieldError: 'span' });

export const SignIn = () => (
  <Root aria-label='Sign in' novalidate>
    <label>
      Email
      <Field name='email' type='email' autocomplete='email' />
    </label>
    <FieldError name='email' />
    <Submit>{state => (state().submitting ? 'Signing in…' : 'Sign in')}</Submit>
  </Root>
);
```

The form `signInPage` is a chain of `@oxform/core` extensions. See `examples/kit/src/sign-in.ts`.

## Documentation

- [Documentation site](https://oxform.frantss.uy)
- [llms.txt](https://oxform.frantss.uy/llms.txt), the index of every page for agents
