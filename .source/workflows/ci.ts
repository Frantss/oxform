// @ts-expect-error Source provides this module when it plans the workflow.
import { defineWorkflow, pullRequest, push, setup } from '@tanstack-source/ci';

const shared = [
  '.source/workflows/**',
  '.node-version',
  '.gitignore',
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'tsconfig.json',
  'vite.config.ts',
  'packages/adapter-parity/*.*',
  'packages/adapter-parity/scripts/**',
  'packages/adapter-parity/src/**',
  'examples/*.*',
  // `apps/docs` does not depend on this adapter, so its `package` inputs leave it out.
  'packages/preact/*.*',
  'packages/preact/export/**',
  'packages/preact/src/**',
  'packages/preact/tests/**',
  'packages/preact/scripts/**',
];

const tests = [
  ...shared,
  'packages/*/*.*',
  'packages/*/export/**',
  'packages/*/src/**',
  'packages/*/tests/**',
  'packages/*/scripts/**',
  'examples/*/*.*',
  'examples/*/src/**',
  'examples/*/tests/**',
  'examples/*/public/**',
  'examples/stress/server/**',
  'scripts/**',
];

export default defineWorkflow('ci', {
  on: [pullRequest({ branches: ['main'] }), push()],
}).job('verify', {
  runsOn: 'ravion',
  image: 'mcr.microsoft.com/playwright:v1.64.1-noble',
  size: 'small',
  egress: ['registry.npmjs.org', 'nodejs.org', 'github.com', 'release-assets.githubusercontent.com'],
  steps: [
    setup.node(),
    setup.pnpm(),
    {
      name: 'Audit dependencies',
      run: `pnpm audit &
        advisories=$!
        result=0
        pnpm audit signatures || result=$?
        wait "$advisories" || result=$?
        exit "$result"`,
    },
    { name: 'Install', run: 'pnpm install --frozen-lockfile' },
    {
      name: 'Build workspace',
      run: 'pnpm run build',
      cache: {
        package: 'apps/docs',
        inputs: shared,
        outputs: [
          'packages/core/dist',
          'packages/preact/dist',
          'packages/react/dist',
          'packages/solid/dist',
          'examples/react/dist',
          'examples/solid/dist',
          'apps/docs/.cloudflare/output/v0/workers/default/assets',
        ],
      },
    },
    {
      name: 'Validate packages and docs',
      run: 'sh scripts/verify.sh checks',
      cache: {
        package: 'apps/docs',
        inputs: [
          ...shared,
          'examples/stress/*.*',
          'examples/stress/src/**',
          'examples/stress/server/**',
          'examples/stress/tests/**',
          '.changeset/**',
          '.claude/launch.json',
          '.github/**',
          'AGENTS.md',
          'bench/**',
          'docs/**',
          'lefthook.yml',
          'oss.json',
          'license.md',
          'readme.md',
          'reports/**',
          'scripts/**',
        ],
      },
    },
    {
      name: 'Run tests',
      run: 'sh scripts/verify.sh tests',
      cache: { inputs: tests },
    },
  ],
});
