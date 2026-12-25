# Extension API rebuild

The resolved findings of the rebuild are in the git history of this file (before the 0.x cleanup). This file
holds what is still open or still constrains the code.

## The extension overload of `Form.extend` stays second

- What: with the preset overload first, a rejected extension reports the extension overload's error, which reads
  better, but an inline extension then fails with TS2769, because TypeScript types its parameter from the first
  overload (`packages/core/src/main/types.ts`, `Form.extend`).
- Why it matters: a change of the overload order breaks every inline extension.

## A duplicate option name is a type error only

- What: options are a type only (`optionTypes`, `packages/core/src/main/form.ts`), and a duplicate option name is
  a type error of `extend` (`packages/core/src/main/types.ts`). The owner accepted this on 2026-11-16.
- Why it matters: JavaScript callers get no runtime error for a duplicate option name. A duplicate check name
  still throws at create, through its state key.
- Limit: `standard` runs its chain on a form typed with no options, because a generic `Options` leaves the check
  undecided, and casts the result (`packages/core/src/presets/standard.ts`).

## In the workspace, `@oxform/solid` types resolve the Solid 2 of its dev dependencies

- What: `packages/solid/package.json` has `solid-js` 2.0.0-rc.19 as a dev dependency. Its built declarations
  import `solid-js`, which the workspace link resolves from `packages/solid/node_modules`. A Solid 1 app of the
  workspace (`examples/solid`) then typed the element of every part as `never`.
- Why it matters: a consumer has one `solid-js` and is not affected, but each Solid 1 workspace that type-checks
  against the built package is. `examples/solid/tsconfig.json` maps `solid-js` to its own copy with `paths`. The
  Solid 1 type tests of `packages/solid-v1` do not catch it.

## Comparison cells that rest on a judgement

- Where: the records of rows 9, 10, 12, 13 and 15 in `apps/docs/data/comparison-features.json`. Corrections come
  through `.github/ISSUE_TEMPLATE/comparison-correction.yml`.
- Finding: these cells come from what the documentation leaves out, not from a direct statement:
  - Row 15, Formisch: "Not available". The docs do not mention devtools. The `@formisch` npm organisation
    publishes no devtools package, so "Built-in" and "Add-on" are both excluded.
  - Row 10: "Not available" for the other three libraries. Their models have one set of issues that makes a
    field invalid. None of them says that warnings are absent.
  - Rows 9, 12 and 13: "User code" where a library documents no option or API, and the docs show the parts that
    the application uses.
- Why it matters: a maintainer of another library can contest these cells. Removing row 15 would also remove a
  row where two other libraries are ahead of Oxform.

## Api types of `@oxform/core/behaviors` with no page

- What: 26 type exports of `packages/core/export/behaviors.ts` are named on no docs page, for example
  `ValuesApi`, `SubmitResult`, `ChangeInterceptor` and `ValidationRunOptions`. The inventory check
  (`apps/docs/scripts/check-agents.ts`) covers runtime exports only.
- Why it matters: a reader who sees the type in an editor finds no page for it. Either name each type on its
  behavior page or state that only runtime exports get a reference page.

## A stale dependency cache fails the React server-render spec once

- What: after `pnpm install` on a checkout whose `examples/react/node_modules/.vite` predates
  `examples/react/tests/sign-in-server.spec.tsx`, Vite finds `react-dom/server` during the run, reloads, and the
  two cases of that spec fail with `Cannot read properties of null (reading 'useId')` (a second React). The next
  run passes. A cold cache passes on the first run, so CI is not affected.
- Why it matters: a contributor who pulls the branch can see two false failures once. If it recurs, add
  `optimizeDeps: { include: ['react-dom/server'] }` to `examples/react/vite.config.ts`.

## 2026-11-19: open follow-ups at the close of the plan

Release steps are in `reports/release-0.7.0.md`, and stage B of the in-package docs is in
`reports/in-package-docs.md`.

- `normalizeEmail` (E08) does not clean a write of a parent path. `examples/kit/src/normalize-email.ts:3` matches
  only a path that is `email` or ends in `.email`, so `values.set('members', [...])` keeps the raw emails. The
  page `apps/docs/content/docs/extend/intercept-a-change.mdx` does not state it. Why it matters: a reader who
  copies the extension expects every email to be clean. State the limit on the page, or walk the written value.
- The `compose/*` and `extend/*` pages link no `core/*` reference page. Their "Related" lists were written
  before the `core/*` pages existed, for example `apps/docs/content/docs/compose/lean-form.mdx:249`.
  Why it matters: a reader of a guide cannot reach the reference of `defineForm`, `extend` or
  `defineExtension` from it.
- The introduction has no example. `apps/docs/content/docs/index.mdx:7` has `examples: []`. Why it matters: the
  first page shows no code of the extension model. Add a block from `examples/kit/src/autosave.ts`, or accept
  prose and tables only.
- `check:terms` does not read the root or package readmes. `scripts/check-terms.ts:107-113` scans source,
  tests, example Markdown and `docs/*.md`. A one-off scan of the readmes found no forbidden term. Why it
  matters: the readmes are the npm page of each package, and a forbidden term there is not caught.
- The Solid peer range pins a release candidate: `packages/solid/package.json:49` has
  `"solid-js": "^1.9.0 || 2.0.0-rc.19"` and `:48` has `"@solidjs/web": "2.0.0-rc.19"`. Why it matters: an
  app on a later Solid 2 release candidate or on Solid 2.0.0 gets a peer warning, though the adapter may work.
  Widen the range in a patch release after a run of the Solid 2 tests on the new version. Resolved on
  2026-12-25: the suites pass on 2.0.6, and the peer ranges accept `^2.0.0`.
