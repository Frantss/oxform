import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

for (const [specifier, budgets] of Object.entries({
  '@oxform/core': { '*': 4836, defineForm: 3564 },
  '@oxform/core/behaviors': { '*': 7544, status: 1994 },
  '@oxform/core/presets': { '*': 7562 },
  '@oxform/core/adapter': { '*': 914, joinPath: 442 },
  '@oxform/preact': { '*': 2955, createParts: 2905 },
  '@oxform/react': { '*': 3785, createParts: 3734 },
  '@oxform/solid': { '*': 2739, createParts: 2692 },
})) {
  for (const [name, budget] of Object.entries({ unused: 0, ...budgets })) {
    const contents =
      name === 'unused' ? `import '${specifier}'` : `export ${name === '*' ? '*' : `{ ${name} }`} from '${specifier}'`;
    const { outputFiles } = await build({
      stdin: { contents, resolveDir: process.cwd() },
      bundle: true,
      minify: true,
      write: false,
      format: 'esm',
      target: 'es2022',
      external: ['preact', 'react', 'react-dom', 'solid-js', '@solidjs/web'],
      legalComments: 'none',
      logLevel: 'silent',
    });
    const output = outputFiles[0].contents;
    if (name === 'unused') {
      assert.equal(output.length, 0, `Unused ${specifier} retained code`);
      continue;
    }
    assert.ok(output.length, `Missing ${specifier} ${name}`);
    const size = gzipSync(output, { level: 9 }).length;
    assert.ok(size <= budget, `${specifier} ${name}: ${size} gzip bytes exceeds ${budget}`);
  }
}
