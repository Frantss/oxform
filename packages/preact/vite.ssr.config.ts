import { defineConfig } from 'vite-plus';

/** The server tests: Preact renders to a string in Node, with no browser. */
export default defineConfig({
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  test: { environment: 'node', include: ['tests/server/**/*.spec.tsx'], globals: false },
});
