set -eu

root=$PWD
dir=$(mktemp -d "${TMPDIR:-/tmp}/oxform-packed.XXXXXXXX")
trap 'rm -rf "$dir"' EXIT
for package in core react solid; do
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

consumer main "$dir"/*.tgz "$(peer react react)" "$(peer react @types/react)" "$(peer solid-v1 solid-js)"
cat > consumer.mts <<'TS'
import { defineForm } from '@oxform/core';
import { arrays } from '@oxform/core/behaviors';
import { standard } from '@oxform/core/presets';
import { createParts as react } from '@oxform/react';
import { createParts as solid } from '@oxform/solid';

if (!defineForm || !arrays || !standard || !react || !solid) throw new Error('Missing Oxform export');
TS
check

node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

for (const name of ['core', 'react', 'solid']) {
  const base = `node_modules/@oxform/${name}`;
  const pkg = JSON.parse(readFileSync(`${base}/package.json`, 'utf8'));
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
    if (key !== './v2') await import(specifier);
  }
}
JS

consumer v2 "$dir"/oxform-core-*.tgz "$dir"/oxform-solid-*.tgz \
  "$(peer solid-v2 solid-js)" "$(peer solid-v2 @solidjs/web)"
cat > consumer.mts <<'TS'
import { createParts } from '@oxform/solid/v2';
if (!createParts) throw new Error('Missing Solid 2 export');
TS
check
