# In-package documentation

## 2026-11-19: stage B is a follow-up for a release after 0.7.0

- What: 0.7.0 ships stage A only (D40). Each package readme links the site and its `llms.txt`
  (`packages/core/readme.md:45`, `packages/react/readme.md:46`, `readme.md:66`). Stage B is not built. It adds a
  generated `docs/` folder to each published package:
  - `docs/llms.txt` with relative links, and the processed Markdown (the `/docs/<slug>.md` output of
    `apps/docs`) of the pages whose `entry` frontmatter names that package. `@oxform/core` gets `core/`,
    `behaviors/`, `presets/`, `concepts/`, `compose/`, `extend/` and `limits`. Each adapter gets its adapter
    page, the recipes and the quick start. The readme points to the folder.
  - A new `docs:package` script (root, and `package` in `@oxform/docs`) copies that Markdown from the docs
    build into `packages/<name>/docs/`. No such script exists today (`package.json`, `apps/docs/package.json`).
  - `prepublish` (`package.json:31`, now `build`, `check:all`, `docs:check:agents`) runs `docs:package` last. The
    copy is a release step, not part of `build`, because it needs the packages, then the docs build.
  - `"docs"` joins `files` beside `"dist"` (`packages/core/package.json:7`, `packages/react/package.json:7`,
    `packages/solid/package.json:7`).
  - `packages/*/docs/` joins the root `.gitignore`, so the generated copy is never committed.
- Verification: a check that `pnpm pack` of each package holds `docs/llms.txt`, that each of its links resolves
  inside the tarball, and that each file equals the site's Markdown output. The check reports the added install
  size.
- Why it matters: the site describes the latest release, not the installed one, and an agent with no network
  gets nothing from a link. Stage B gives an agent the documentation of the installed version.
- Risks: the build order (packages, docs, copy, publish), and a larger install (Markdown only). Rejected: a
  hand-written `AGENTS.md` per package (a second source of each fact) and, until stage B exists, a skill.
