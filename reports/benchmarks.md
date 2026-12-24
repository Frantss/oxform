# Oxform Benchmarks

Measurements of built `dist/` packages produced by `pnpm run bench:all`.

## Environment

- **Commit**: `0bd907a` on `codex/close-stress-gaps` (working tree has uncommitted changes)
- **Date**: 2026-12-23T21:11:58.318Z
- **Runtime**: Node v26.13.1, Chromium 156.0.8078.4
- **Hardware**: Apple M2 Pro (darwin 25.6.0)

## 1. Bundle Size (tree-shaking)

Framework peer dependencies (`react`, `react-dom`, `solid-js`, `@solidjs/web`) are externalized. `With @tanstack` bundles `@tanstack/store` / `@tanstack/react-store`; `Oxform only` externalizes them.

| Profile                              | With @tanstack (min) | With @tanstack (gzip) | With @tanstack (br) | Oxform only (gzip) | Oxform only (br) |
| ------------------------------------ | -------------------- | --------------------- | ------------------- | ------------------ | ---------------- |
| @oxform/core (minimal: values)       | 12.66 kB             | 4.27 kB               | 3.87 kB             | 2.47 kB            | 2.23 kB          |
| @oxform/core (sign-in chain)         | 29.85 kB             | 9.32 kB               | 8.43 kB             | 7.57 kB            | 6.83 kB          |
| @oxform/core (standard preset)       | 36.13 kB             | 10.98 kB              | 9.89 kB             | 9.26 kB            | 8.32 kB          |
| @oxform/react + sign-in chain        | 42.25 kB             | 12.89 kB              | 11.47 kB            | 9.27 kB            | 8.33 kB          |
| @oxform/react + standard preset      | 48.44 kB             | 14.54 kB              | 12.90 kB            | 10.88 kB           | 9.76 kB          |
| @oxform/solid (v1) + standard preset | 41.38 kB             | 12.71 kB              | 11.42 kB            | 10.92 kB           | 9.80 kB          |
| @oxform/solid/v2 + standard preset   | 41.84 kB             | 12.83 kB              | 11.53 kB            | 11.05 kB           | 9.93 kB          |

## 2. Core Runtime (Node, `packages/core/dist`)

Auto-calibrated timed loop with `assert` verification on each case. Subscribed cases attach a live `store.subscribe()` listener so derived slices (such as `status`) recompute on every write, matching UI adapter behavior.

| Benchmark                                         | Avg       | Throughput  | Iterations |
| ------------------------------------------------- | --------- | ----------- | ---------- |
| `create: sign-in (5 fields, lean)`                | 43.13 µs  | 23,188/s    | 6,976      |
| `create: sign-in (5 fields, standard)`            | 75.13 µs  | 13,310/s    | 4,032      |
| `create: nested-50 (standard)`                    | 323.64 µs | 3,090/s     | 936        |
| `create: list-500 (standard)`                     | 19.77 ms  | 51/s        | 16         |
| `values.set: nested-50 (values only)`             | 0.46 µs   | 2,176,610/s | 655,360    |
| `values.set: nested-50 (standard, subscribed)`    | 41.38 µs  | 24,168/s    | 7,296      |
| `values.set: list-500 (values only, subscribed)`  | 0.84 µs   | 1,197,259/s | 360,448    |
| `values.set: list-500 (standard, subscribed)`     | 2.76 ms   | 362/s       | 110        |
| `events.change: sign-in (5 fields, subscribed)`   | 7.31 µs   | 136,834/s   | 41,472     |
| `events.change: nested-50 (standard, subscribed)` | 84.02 µs  | 11,903/s    | 3,584      |
| `events.change: list-500 (standard, subscribed)`  | 5.94 ms   | 168/s       | 51         |
| `events.replace: union block (subscribed)`        | 17.02 µs  | 58,770/s    | 17,664     |
| `arrays.append+remove: list-50 (subscribed)`      | 1.39 ms   | 718/s       | 216        |
| `arrays.move: list-50 (0 -> last, subscribed)`    | 918.29 µs | 1,089/s     | 328        |
| `arrays.append+remove: list-500 (subscribed)`     | 17.91 ms  | 56/s        | 17         |
| `arrays.move: list-500 (0 -> last, subscribed)`   | 12.33 ms  | 81/s        | 25         |
| `validation.run: sign-in (5 fields, sync)`        | 2.00 µs   | 501,171/s   | 151,552    |
| `validation.run: nested-50 (sync)`                | 2.08 µs   | 480,468/s   | 144,384    |
| `validation.run: nested-50 (async)`               | 1.40 µs   | 714,647/s   | 215,040    |
| `events.change + revalidate:seen (nested-50)`     | 4.90 µs   | 203,906/s   | 61,440     |
| `validation.run: list-500 (sync)`                 | 2.12 µs   | 470,879/s   | 141,312    |

### Memory (`nested-50`, `standard` preset)

- **Instances created**: 500
- **Heap per live instance**: 26.48 kB
- **Heap delta after `destroy()` + GC**: -240.44 kB

## 3. Browser Adapter Rendering (Production Build, Headless Chromium)

Timings measure interaction start to DOM commit (`MessageChannel` tick) on production Vite builds.

| Benchmark                                 | Median   | p95      | IQR      | RSD   |
| ----------------------------------------- | -------- | -------- | -------- | ----- |
| `browser(react): mount nested-50`         | 1.600 ms | 3.300 ms | 600.0 µs | 35.4% |
| `browser(react): keystroke nested-50`     | 300.0 µs | 500.0 µs | 200.0 µs | 45.2% |
| `browser(react): mount list-500`          | 23.00 ms | 23.90 ms | 600.0 µs | 1.9%  |
| `browser(react): keystroke list-500`      | 11.00 ms | 16.60 ms | 1.500 ms | 14.1% |
| `browser(react): remove row 0 (list-500)` | 18.25 ms | 22.10 ms | 800.0 µs | 7.5%  |
| `browser(solid): mount nested-50`         | 1.750 ms | 2.200 ms | 400.0 µs | 12.8% |
| `browser(solid): keystroke nested-50`     | 300.0 µs | 500.0 µs | 0.0 µs   | 28.0% |
| `browser(solid): mount list-500`          | 27.90 ms | 41.20 ms | 1.500 ms | 17.6% |
| `browser(solid): keystroke list-500`      | 6.700 ms | 8.400 ms | 1.300 ms | 10.5% |
| `browser(solid): remove row 0 (list-500)` | 25.05 ms | 26.30 ms | 2.000 ms | 5.1%  |

### Render-Count Invariant (React 19, `nested-50`)

- **Edited field (`s2.f5`) renders**: 1 (expected 1)
- **Sibling fields rendered**: 0 / 49 (expected 0)
- **Result**: PASS

## 4. TypeScript Type-Check Cost (`tsc --noEmit --extendedDiagnostics`)

| Fixture                                             | Median Check | Median Total | Instantiations | Types | Memory  |
| --------------------------------------------------- | ------------ | ------------ | -------------- | ----- | ------- |
| small (5-field sign-in + react)                     | 11.00 ms     | 39.00 ms     | 17,989         | 5,662 | 38.2 MB |
| nested-50 (50-field standard + react)               | 27.00 ms     | 58.00 ms     | 50,543         | 6,288 | 38.5 MB |
| complex (arrays + scopes + union + warning + react) | 21.00 ms     | 53.00 ms     | 30,359         | 6,897 | 38.7 MB |
