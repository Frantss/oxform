# Stress mortgage form

Findings from `examples/stress`, a joint mortgage application built with the public entry points of
`@oxform/core` and `@oxform/react`. Each item is a workaround, a cast or a limit that the form needed.

## A field cannot point to the messages of a second check

- **Where**: `examples/stress/src/controls.tsx:50`, `examples/stress/src/form.ts:165`.
- **What**: the app rebuilds the internal ids of `slots.ts` (`messageId`, `fieldId`) to point to the warning.
  `fieldErrorSlots` sets `aria-describedby` to the error message only. A slot attr overrides the author's
  props, so a field cannot also point to its warning by a prop. The `Control` part uses a `render` function that
  adds the warning id.
- **Why it matters**: every form with a second check (warning, hint) needs the same `render` code on each field.
- **In `limits.mdx`**: no. `#field-slot-groups` covers two groups with one key, not a second check.
- **Fixed**: `5d8d265`. The `field` slot joins the ids of an `aria-describedby` prop with the error id. The stress `Control` passes the warning id as a prop and has no `render` function for an input.

## No API replaces a sub-tree as a user change

- **Where**: `examples/stress/src/controls.tsx:117`.
- **What**: a type select (tenure, employment, deposit source) must write a new block, drop the entries and the
  status of the old block, and count as a change. `values.set` keeps the entries of the old paths.
  `reset.at(path, { value })` does what the form needs, with a cast (`as never`) because the block type differs
  from the path type.
- **Why it matters**: discriminated unions are common. The intent ("replace") is hidden in a reset call.
- **In `limits.mdx`**: no.
- **Fixed**: `6808f19`. `events.replace(path, value)` writes with the reason `input`, drops the entries and the field state below the path, and marks the path dirty and touched. `TypeSelect` uses it with no cast.

## An event validates its own path only

- **Where**: `examples/stress/src/form.ts:93`.
- **What**: cross-field rules (the two emails differ, the deposit adds up, the income multiple) need a revalidation
  of other paths when one path changes. The custom `dependents` extension runs a blur validation of the paths that
  were blurred or show a message, with three `as never` casts on paths built from strings.
- **Why it matters**: each form with cross-field rules writes this extension again.
- **In `limits.mdx`**: no.
- **Fixed**: `741c02b`. The `events` option `revalidate: 'seen'` adds to an event run the paths that the user left or that have an entry. The stress `dependents` extension is gone.

## `reset.all({ values })` keeps the first default values

- **Where**: `examples/stress/src/form.ts:116`, `examples/stress/src/form.ts:151`.
- **What**: "Discard changes" must restore the last saved draft. The `drafts` extension keeps the saved values in
  its own state and calls `reset.all({ values: saved })`.
- **In `limits.mdx`**: yes, `#reset-baseline`.
- **Open**: a baseline that changes only at a reset does not help a draft form. A save must move the baseline with
  no reset, so that "Unsaved changes" compares with the saved values.

## No deep equality helper in the public API

- **Where**: `examples/stress/src/app.tsx:42`, `examples/stress/src/form.ts:57`.
- **What**: "Unsaved changes" and the `normalize` interceptor compare values with `JSON.stringify`. Core has
  `isDeepEqual`, but only in `#internal/paths`.
- **Why it matters**: small, but every app that compares values writes its own helper.
- **In `limits.mdx`**: no.
- **Fixed**: `cd3fec3`. `@oxform/core` exports `isDeepEqual`.

## Paths built at runtime need casts

- **Where**: `examples/stress/src/app.tsx:64`, `examples/stress/src/app.tsx:130`.
- **What**: the paths of a step and the paths of server issues are strings. `validation.run` and `error.set` take
  typed paths, so both calls use `as never`.
- **Why it matters**: server issues and step lists are always runtime strings. A checked `isPath` guard or a
  string overload would remove the casts.
- **In `limits.mdx`**: no.
- **Fixed**: `5ffa8ca`. `@oxform/core` exports `isPath(values, path)`. The step paths are typed `Path<Application>[]`, and the server issues go through `isPath`.

## Two `register` shapes

- **Where**: `examples/stress/src/applicants-step.tsx:22`.
- **What**: the field handle's `register(element)` takes an element. `events.register(path)` returns a callback.
  Passing `field.register` as a `ref` also triggers the `unbound-method` lint rule, so the form wraps it in an
  arrow function.
- **In `limits.mdx`**: no.
- **Fixed**: `d856504`, in part. `register` is a function property, so `unbound-method` no longer fires. In React, `ref={field.register}` now gets the `react(refs)` lint warning, because the linter then reads `field` as a ref. The stress form keeps the arrow function.

## A discarded run reads as valid

- **Where**: `examples/stress/src/app.tsx:64`, `examples/stress/src/form.ts:67`, `packages/core/src/behaviors/validation.ts:85`.
- **What**: a write during a run makes the run stale, and a stale run resolves `[true, {}]`. The P1 address fill is
  such a write, so "Next" opened the next step although the loan step had errors. `isDiscarded` exists, but it is
  internal. The app runs again when the values changed during the run. A submit that the fill discards does nothing.
- **Why it matters**: any `onRun` or async write can make a caller of `validation.run` act on a false "valid".
- **In `limits.mdx`**: no. `validation.mdx` documents the discard, not that the result reads as valid.
- **Fixed**: `a71a0c6`. `validation.run` runs a stale run again on the current values, up to 3 times, or resolves the result of the newer run of the same targets and events. A run that a reset ends, or that runs 3 times, resolves not valid. `events` and `submit` keep the single run. The retry loop in `next()` is gone.

## The status cost on 500 rows

- **Where**: `packages/core/src/behaviors/status.ts:154`.
- **What**: `compute` derives a `FieldStatus` for each node of the values on each change, with `isDeepEqual` and
  `getAt` per node. With 500 liabilities in dev mode, a key press in one row took about 39 ms and removing row 1
  about 61 ms. A CPU profile put `compute` first in self time, then `segments` in `paths.ts`.
- **Why it matters**: large forms (lists of hundreds of rows) feel slow. An incremental status (derive only the
  changed paths and their ancestors) or a lazy status (derive a path when a reader asks) would make the cost
  follow the change, not the form size. This is a cross-cutting change to core and needs its own proposal.
- **In `limits.mdx`**: yes, `#status-cost`, as an accepted cost. The e2e suite does not test timings.

## Open items in the example

Found by the reviews and not fixed, because the rules do not need them:

- Hand-written inputs (`examples/stress/src/applicants-step.tsx:12`) copy what `Field` does, and the National
  Insurance input does not point to its warning.
- About ten `as never` casts would go with `Path<Application>[]` types on `crossPaths` and `pathsOf`, and a typed
  `replace` in `TypeSelect`. `error.set` of several server issues on one path keeps the last only; use
  `{ mode: 'append' }`.
- Duplicated helpers (`pounds`, the default income, the `Draft` type, the "has entries" test) and exports used only
  in `rules.ts`. Booleans have no `is`/`has` prefix.
- `outgoings` is in the values and in F1, but no field lets the user enter it.
- The workspace is not in `pnpm run test`, not in CI and not in `docs/structure.md`. `pnpm dev` alone has no
  postcode or submit endpoint, so the app works only with the test doubles of the specs.
- Accessibility: after "Next" the focus stays on the button; "Checking…" is not a live region.
- Uncovered cases: no warning before blur (S8), focus after "Remove" (X2), "Submit" enabled again after the answer
  (S5), a new address with an empty "To" counts as current (A6).
