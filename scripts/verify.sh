set -eu

case ${1:-all} in
  all) pnpm run build ;;
  checks|tests) ;;
  *) exit 2 ;;
esac

failed=''
if [ "${1:-all}" != tests ]; then
  node scripts/check-jsr.mjs || failed="$failed check:jsr"
  for check in check check:terms check:package check:parity docs:check:agents test:packed; do
    pnpm run "$check" || failed="$failed $check"
  done
fi

if [ "${1:-all}" != checks ] || [ -n "$failed" ]; then
  for check in test:coverage test:integration test:adapters test:examples test:e2e; do
    pnpm run "$check" || failed="$failed $check"
  done
fi

if [ -n "$failed" ]; then
  echo "Failed checks:$failed" >&2
  exit 1
fi
