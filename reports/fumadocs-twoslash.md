# Fumadocs Twoslash

## 2026-11-18

- `fumadocs-twoslash@4.0.4` checks a block included with `<include meta="twoslash">file.ts</include>`: a
  type error in the included file fails `pnpm run docs:build` (`04-documentation.md#8`). A kit file with a
  relative import fails with error 2307, for example `examples/kit/src/sign-in.ts` (`./schemas/sign-in`),
  because the Twoslash file has no neighbours. Such a block takes `no-check="checked in the example kit"`,
  or includes a region that imports only `@oxform/*`.
- The processed Markdown (`includeProcessedMarkdown`, `remark-llms`) keeps the authored Twoslash notations:
  `// ^?` and `// @errors: 2769` stay in `/docs/<slug>.md`, and the fence keeps its `twoslash` meta
  (`04-documentation.md#7.2`, item 2).
