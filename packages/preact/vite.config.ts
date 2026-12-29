import { defineConfig } from 'vite-plus';
import { base } from '../../vite.config';

export default defineConfig({
  ...base,
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  // The server tests run in Node through `vite.ssr.config.ts`.
  test: { ...base.test, exclude: ['tests/server/**', '**/node_modules/**'] },
  optimizeDeps: {
    include: [
      'preact',
      'preact/hooks',
      'preact/test-utils',
      'preact/jsx-runtime',
      'preact/jsx-dev-runtime',
      'preact-render-to-string',
    ],
  },
  pack: {
    entry: {
      index: 'export/index.ts',
    },
    format: ['esm'],
    platform: 'browser',
    dts: true,
    sourcemap: true,
    minify: false,
    clean: true,
    deps: {
      alwaysBundle: [/#.*/],
      neverBundle: ['@oxform/core', /^@oxform\/core\//],
    },
  },
});
