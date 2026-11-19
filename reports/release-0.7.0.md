# Release 0.7.0

## 2026-11-19: state of the release and the remaining steps

The plan of the extension API rebuild is removed (TK-074), so this report holds what the release still needs.

### State

- What: the local `codex/extension-api-rebuild` holds the release: the three packages are at 0.7.0
  (`chore: version the packages for 0.7.0`), "(planned)" is gone from the comparison, and `pnpm run prepublish`
  and `pnpm run test` pass on it. It is rebased onto `origin/main` (`55feb9e`), so the five 0.x commits that it
  held as copies are dropped. Nothing is pushed, merged, published or deployed.
- Where: pull request https://github.com/Frantss/oxform/pull/1. The remote branch is still `c8d2149`, the
  pre-rebase history, so GitHub marks the pull request conflicting. The local and remote trees are equal.
- Why it matters: the release needs the steps below, in order, each with the owner's approval (`AGENTS.md`,
  "Autonomy"). A consumer install of the packed tarballs already resolved one `@oxform/core@0.7.0` under both
  adapters, with adapter peer ranges `^0.7.0` and ESM-only manifests.

### Remaining steps

1. Drift from `main`: if `origin/main` has new commits, rebase `codex/extension-api-rebuild` onto it again and
   rerun `pnpm run prepublish`. The owner chose a rebase merge (linear history), so `main` is not merged into
   the branch.
2. Update the remote branch (a force push, because the history changed) and merge pull request #1 by rebase.
   CI runs on the push (`.github/workflows/ci.yml:4`). A GitHub billing lock stopped CI before
   (`reports/github-actions-billing.md`), so read the job status, not only the merge state.
3. On `main`: `pnpm run build`, `pnpm run check:all`, `pnpm run test` and `pnpm run docs:check:agents`, then
   `pnpm run prepublish` and `pnpm run publish` (`changeset publish`, needs npm authentication).
4. Check the registry: `@oxform/core`, `@oxform/react` and `@oxform/solid` at 0.7.0, each `"type": "module"`
   with no `require` export. A consumer install of `@oxform/react` and `@oxform/solid` in an empty project
   resolves one copy of `@oxform/core` (`npm ls @oxform/core --all`).
5. Deploy the site from `main`: `pnpm --dir apps/docs exec cf deploy --dry-run --prebuilt --mode production`,
   then `pnpm run docs:deploy` (`apps/docs/README.md`, "Production"). See the Workers plan risk below.
6. Push the annotated tag `spike/extension-api` (`7f1b012`, the last commit where `explorations/extension-api`
   built). It exists only locally.
7. Check the live site at desktop and mobile sizes, with no runtime, SSR or hydration error in the console:
   `/docs` returns 200 (the health check), `/docs/core` serves the Main APIs page, `/docs/react` and
   `/docs/solid` redirect (307) to `/docs`, and `/llms.txt` and `/docs.md` answer.
8. Confirm the domain `oxform.frantss.uy`. The root and package readmes link it (`readme.md:66`,
   `packages/core/readme.md:45`) and `apps/docs/cloudflare.config.ts:10` declares it, but the owner has not
   confirmed it.
9. Land the plan removal (`codex/P9-05-close-plan`) on `main` after the release.

### The docs Worker needs the Workers Paid plan

- What: the server bundle of the `oxform-docs` Worker is about 4.4 MiB gzip (56.8 MiB raw, 593 files in
  `apps/docs/.cloudflare/output/v0/workers/default/bundle/`, source maps excluded, measured on 2026-11-19 after
  `pnpm run build`). Cloudflare limits a Worker to 3 MB compressed on the Free plan and 10 MB on the Paid plan.
- Where: `pnpm run docs:deploy` (`apps/docs/package.json`), with the Worker of `apps/docs/cloudflare.config.ts`.
- Why it matters: on the Free plan the deploy fails, and the site keeps serving 0.6. Mitigation: enable the
  Paid plan on the account before step 5; the dry run states the size that Cloudflare counts.

### CI does not run on pull requests into `main`

- What: the `pull_request` trigger names only the integration branch (`.github/workflows/ci.yml:5-6`,
  `branches: [codex/extension-api-rebuild]`). The `push` trigger runs on every branch.
- Why it matters: after the merge, a pull request into `main` from a fork gets no CI run. Set the branch to
  `main` (or remove the filter) with the release.
- Fixed: `8960cc3` sets the `pull_request` branch to `main`.
