---
'@oxform/core': minor
'@oxform/react': minor
'@oxform/solid': minor
---

Breaking change for applications upgrading from the published 0.x packages: upgrade the core and adapter together. Install `@oxform/core` directly alongside your adapter. The packages now ship ES modules only.

Replace CommonJS imports such as `const { formOptions } = require('@oxform/core')` with `import { defineForm } from '@oxform/core'` in an ES module. Replace `formOptions(options)` with `defineForm({ schema, defaultValues })`, add the `standard` preset from `@oxform/core/presets` with `.extend(standard)`, and pass the form definition to your adapter’s `createParts`. Individual behaviors are available from `@oxform/core/behaviors`.
