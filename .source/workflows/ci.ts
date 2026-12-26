// @ts-expect-error Source provides this module when it plans the workflow.
import { defineWorkflow, pullRequest, push, setup } from '@tanstack-source/ci';

export default defineWorkflow('ci', {
  on: [pullRequest({ branches: ['main'] }), push()],
}).job('verify', {
  runsOn: 'ravion',
  image: 'mcr.microsoft.com/playwright:v1.64.1-noble',
  size: 'small',
  egress: ['registry.npmjs.org', 'github.com', 'release-assets.githubusercontent.com'],
  steps: [
    setup.node(),
    setup.pnpm(),
    { name: 'Audit dependencies', run: 'pnpm audit && pnpm audit signatures' },
    { name: 'Install', run: 'pnpm install --frozen-lockfile' },
    {
      name: 'Verify packages, examples and docs',
      run: 'pnpm run verify',
      cache: {
        package: 'apps/docs',
        inputs: [
          '.changeset/**',
          '.claude/launch.json',
          '.github/**',
          '.gitignore',
          '.node-version',
          'AGENTS.md',
          'bench/**',
          'docs/**',
          'examples/playground-runtime.ts',
          'examples/playground.css',
          'examples/stress/*.*',
          'examples/stress/server/**',
          'examples/stress/src/**',
          'examples/stress/tests/**',
          'lefthook.yml',
          'license.md',
          'readme.md',
          'reports/**',
          'scripts/**',
          'tsconfig.json',
          'vite.config.ts',
        ],
      },
    },
  ],
});
