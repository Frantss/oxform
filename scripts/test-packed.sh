set -eu

root=$PWD
dir=$(mktemp -d "${TMPDIR:-/tmp}/oxform-packed.XXXXXXXX")
trap 'rm -rf "$dir"' EXIT
for package in core preact react solid; do
  (cd "packages/$package" && pnpm pack --pack-destination "$dir" >/dev/null)
done

peer() {
  node -p 'process.argv[1] + "@" + require(process.argv[2]).version' "$2" "$root/packages/$1/node_modules/$2/package.json"
}

consumer() {
  mkdir "$dir/$1"
  cd "$dir/$1"
  shift
  printf '{"private":true,"type":"module"}\n' > package.json
  npm install --no-audit --no-fund --ignore-scripts --no-package-lock "$@"
}

check() {
  "$root/node_modules/.bin/tsc" --strict --module NodeNext --target ES2022 consumer.mts
  node consumer.mjs
}

consumer main "$dir"/*.tgz "$(peer preact preact)" "$(peer react react)" "$(peer react @types/react)" "$(peer solid solid-js)" "$(peer solid @solidjs/web)"
cp "$root"/scripts/jsr/*.ts .
node main.ts
node "$root/scripts/test-bundles.mjs"
cat > consumer.mts <<'TS'
import { defineForm } from '@oxform/core';
import { arrays } from '@oxform/core/behaviors';
import { standard } from '@oxform/core/presets';
import { createParts as preact } from '@oxform/preact';
import { createParts as react } from '@oxform/react';
import { createParts as solid } from '@oxform/solid';

if (!defineForm || !arrays || !standard || !preact || !react || !solid) throw new Error('Missing Oxform export');
TS
check

# A Preact application installs no React package. Its JSX and types resolve with the Preact import source.
consumer preact "$dir"/oxform-core-*.tgz "$dir"/oxform-preact-*.tgz "$(peer preact preact)" "$(peer preact preact-render-to-string)"
cp "$root/scripts/packed/preact.tsx" consumer.tsx
"$root/node_modules/.bin/tsc" --strict --module NodeNext --target ES2022 --jsx react-jsx --jsxImportSource preact consumer.tsx
node consumer.js
if ls -d node_modules/react node_modules/@types/react 2>/dev/null; then exit 1; fi
cd ../main

node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

for (const name of ['core', 'preact', 'react', 'solid']) {
  const base = `node_modules/@oxform/${name}`;
  const pkg = JSON.parse(readFileSync(`${base}/package.json`, 'utf8'));
  if (name === 'solid') assert.ok(!('./v2' in pkg.exports));
  assert.equal(pkg.type, 'module');
  for (const file of readdirSync(`${base}/dist`, { recursive: true })) {
    assert.doesNotMatch(file, /\.(cjs|cts)(\.map)?$/);
  }
  for (const [key, entry] of Object.entries(pkg.exports)) {
    const specifier = pkg.name + key.slice(1);
    assert.ok(readFileSync(new URL(import.meta.resolve(specifier))).length);
    if (key === './package.json') continue;
    assert.ok(!('require' in entry), specifier);
    assert.ok(readFileSync(`${base}/${entry.types}`).length);
    await import(specifier);
  }
}
JS
