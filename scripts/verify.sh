set -eu

pnpm run build

failed=''
node scripts/check-jsr.mjs || failed="$failed check:jsr"
for check in check check:terms check:package check:parity docs:check:agents test:packed \
  test:coverage test:integration test:adapters test:examples test:e2e; do
  pnpm run "$check" || failed="$failed $check"
done

if [ -n "$failed" ]; then
  echo "Failed checks:$failed" >&2
  exit 1
fi
