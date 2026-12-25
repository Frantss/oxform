import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

const members = ['core', 'react', 'solid'];
const manifest = folder => JSON.parse(readFileSync(`packages/${folder}/package.json`, 'utf8'));
const core = manifest('core');
const solid = manifest('solid').peerDependencies;
const [v1, v2] = solid['solid-js'].split(' || ');
const root = mkdtempSync(join(tmpdir(), 'oxform-jsr-'));
const imports = { '@standard-schema/spec': `npm:@standard-schema/spec@${core.dependencies['@standard-schema/spec']}` };

function config(folder, data) {
  writeFileSync(join(root, folder, 'deno.json'), JSON.stringify(data, null, 2));
}

function stage(folder) {
  const pkg = manifest(folder);
  const { name, version, license } = pkg;
  assert.equal(license, 'MIT');
  assert.equal(version, core.version, `${name} must match the fixed Oxform release group`);
  const deps = {};
  for (const [dep, range] of Object.entries(pkg.dependencies ?? {})) deps[dep] = `npm:${dep}@${range}`;
  if (folder !== 'core') {
    assert.equal(pkg.peerDependencies[core.name], 'workspace:^');
    for (const suffix of ['', '/adapter', '/behaviors'])
      deps[core.name + suffix] = `jsr:${core.name}@^${version}${suffix}`;
  }
  if (folder === 'react') deps.react = `npm:react@${pkg.peerDependencies.react}`;
  if (folder === 'solid') {
    deps['solid-js'] = `npm:solid-js@${v1}`;
    deps['solid-js/web'] = `${deps['solid-js']}/web`;
  }
  const exports = {};
  for (const [key, target] of Object.entries(pkg.exports)) {
    if (key === './package.json') continue;
    assert.equal(target.types, target.default.replace(/\.js$/, '.d.ts'));
    exports[key] = target.default;
  }
  const dist = `./${folder}/dist`;
  for (const file of readdirSync(`packages/${folder}/dist`, { recursive: true })) {
    if (!file.endsWith('.js') && !file.endsWith('.d.ts')) continue;
    const path = `${dist}/${file}`;
    const source = `packages/${folder}/dist/${file}`;
    const dest = join(root, path);
    mkdirSync(dirname(dest), { recursive: true });
    if (file.endsWith('.d.ts')) {
      copyFileSync(source, dest);
      if (!Object.values(pkg.exports).some(entry => entry.types === `./dist/${file}`))
        imports[path.replace(/\.d\.ts$/, '.js')] = path;
    } else {
      const entry = Object.values(exports).includes(`./dist/${file}`);
      const types = entry ? `// @ts-self-types="./${basename(file, '.js')}.d.ts"\n` : '';
      writeFileSync(dest, types + readFileSync(source, 'utf8').replace(/\/\/# sourceMappingURL=.*\s*$/, ''));
    }
  }
  copyFileSync('license.md', join(root, folder, 'license.md'));
  copyFileSync(`packages/${folder}/readme.md`, join(root, folder, 'readme.md'));
  config(folder, { name, version, license, exports, imports: deps });
}

function deno(...args) {
  execFileSync('deno', args, { cwd: root, stdio: 'inherit' });
}

try {
  for (const member of members) stage(member);
  config('.', {
    workspace: members.map(folder => `./${folder}`),
    imports,
    compilerOptions: { lib: ['deno.window', 'dom', 'dom.iterable'] },
    scopes: {
      './solid/dist/v2/': {
        'solid-js': `npm:solid-js@${v2}`,
        '@solidjs/web': `npm:@solidjs/web@${solid['@solidjs/web']}`,
      },
    },
  });
  deno('publish', '--dry-run', '--no-lock');
  copyFileSync('scripts/jsr/login.ts', join(root, 'login.ts'));
  for (const file of ['main.ts', 'solid-v2.ts']) {
    copyFileSync(`scripts/jsr/${file}`, join(root, file));
    deno('run', '--check', '--no-lock', '--allow-env=NODE_ENV', file);
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
