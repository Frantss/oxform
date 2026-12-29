# oxform

Read [the Home Repo instructions](../AGENTS.md) first. For a standalone checkout, use [frantss/oss](https://source.tanstack.com/@frantss/oss/blob/main/AGENTS.md).

## Oxform-specific guidance

Oxform is a TypeScript monorepo for a framework-agnostic form library with Preact, React
and Solid bindings, using pnpm workspaces. Use pnpm for development.

Read `readme.md`, then the relevant package readme and code. This file defines how
to work; the guides below document the project.

### Project context

- Anything checkable, including an API, version, configuration, or why a line
  exists, gets checked at the source: `package.json`, `pnpm-lock.yaml`, configuration
  files, source files, git history, and documentation matching the dependency
  version. Consult TypeScript, React, TanStack Store, Standard Schema, Vite+,
  Vitest, and Playwright documentation as relevant; for the docs app, also
  TanStack Start/Router, Fumadocs, and Tailwind CSS. Verify prerelease behavior
  against the installed version rather than assuming stable-release behavior.
- Read the relevant guides before changing their area:
  - [Structure](./docs/structure.md): workspace layout, entry points, and package relationships.
  - [Architecture](./docs/architecture.md): how the core builds, runs, and validates a form.
  - [Adapter authors](./docs/adapter-authors.md): the `@oxform/core/adapter` contract.
  - [Commands](./docs/commands.md): development, validation, and release commands.
    Confirm commands against the current package scripts and CLI help.
  - [Testing](./docs/testing.md): Vitest and Playwright testing patterns, and type tests.
  - [TypeScript](./docs/typescript.md): inference rules and API design.
  - [Code style](./docs/code-style.md): formatting, naming, and the [glossary](./docs/code-style.md#glossary).
- Use the glossary words in code, tests, and documents. `pnpm run check:terms` enforces them.
- Entry-point rule: public code and documentation import from `@oxform/core`, `@oxform/core/behaviors`,
  `@oxform/core/presets`, `@oxform/preact`, `@oxform/react`, or `@oxform/solid`. Only an adapter imports
  `@oxform/core/adapter`.
- Example rule: each public example is one row of the example catalogue, with an `E` id. It lives in
  `examples/kit/src` (framework-neutral) or in an example app, and its specs run in that workspace. A
  documentation page includes the example file and does not copy it. Docs authoring rules are in the
  [docs app readme](./apps/docs/README.md).

### Findings

Findings go in `reports/<topic>.md`, one file per topic. Append to existing
reports. State what the finding is, where it is (`path:line`), and why it matters.

### Commands

Run from the repo root unless a package directory is specified. Root scripts use
Vite+ (`vp`); lint and formatting use Oxlint and Oxfmt, not ESLint or Prettier.

```bash
pnpm run build           # build all workspaces
pnpm run build:dev       # watch mode
pnpm run check:types     # type-check all workspaces
pnpm run verify          # build, check, test and validate packages and docs
pnpm run test            # run core, React, Solid, and all example tests once
pnpm run fix:all         # auto-fix lint and format
pnpm run fix:format AGENTS.md  # format a specific file

# Run a single test through the package's Vite+ script
pnpm --dir packages/core run test run src/behaviors/check.spec.ts

# Run browser-facing workspaces
pnpm run docs:dev
pnpm run docs:check:agents   # after pnpm run docs:build
pnpm --dir examples/react run dev
```

### Validation

- For code or configuration changes, run `pnpm run verify`, unless a command is irrelevant or blocked. Build before
  package validation so it can inspect the generated exports.
- For a change to documentation content, also run `pnpm run docs:build` and
  `pnpm run docs:check:agents`. Run `pnpm run check:terms` for any document or code.
- Run formatting before finishing. Limit formatting to files changed for the
  task; inspect the diff and preserve unrelated edits.
- For browser-facing changes, run the affected docs or example application and
  verify the affected flow at relevant desktop and mobile sizes. Check the
  browser console for runtime failures and, for the docs app, SSR and hydration
  failures.
- Report faithfully. Failures include their output; skipped steps are named.
  Unverified work is never called done. Documentation-only work needs formatting
  and link checks; builds, type checks, tests, and browser verification are
  unnecessary unless the documentation change affects them.

### Git conventions

- Use lowercase commit subjects.
- Use descriptive, hyphenated branch names with the `codex/` prefix.
