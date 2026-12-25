#!/usr/bin/env bash
# Runs locally every gate of the one manifest (scripts/gates.mjs: the list CI runs, plus the
# commit range, the Flowbite scanner and majordomus doctor), in order, and stops at the first
# failure; then the browser audit. The audit builds the site into a temporary directory, serves
# it on a free port (never one another session uses), launches the browser once and always stops
# its server (trap), also when the audit fails or is interrupted; then scripts/audit-refusals.mjs
# serves that build with defects put in and requires the audit to refuse each. Last, new code is
# tested (rule project.new-code-tested): every node process here writes V8's coverage
# (NODE_V8_COVERAGE), the audit records the browser's, and scripts/coverage.mjs refuses any line the
# change adds or modifies that neither ran. COVERAGE_DIR, when set, is where the readings go (CI's validate job
# runs the gates and the audit in separate steps, then the judgement); else a temporary directory.
#
# usage: npm run verify                          every gate, then the browser audit
#        npm run verify -- --fast                every gate except the browser audit; the coverage
#                                                judgement leaves static/js to the full run
#        npm run verify -- --fast --ci           the same with only the gates CI runs: nothing that
#                                                reads the owner's machine (the pre-push hook, for
#                                                a branch)
#        npm run verify -- --from <id> | --only <id,...> | --skip <id,...>
#                                                passed to node scripts/gates.mjs run (ids:
#                                                node scripts/gates.mjs list); no browser audit and
#                                                no coverage judgement (the reading is partial)
#        npm run verify -- --audit-only [args]   only the browser audit (args go to audit-ui.mjs,
#                                                e.g. --shots <dir>; CI runs it this way, with
#                                                COVERAGE_DIR set, and judges in its next step)
#        npm run verify -- --help                this text; any other flag exits 2
set -euo pipefail
cd "$(dirname "$0")/.."

fast=0
audit_only=0
ci_list=()
gate_args=()
while [ $# -gt 0 ]; do
  case "$1" in
    --help|-h) sed -n '2,/^set -euo/p' "$0" | sed -e '$d' -e 's/^# \{0,1\}//'; exit 0 ;;
    --fast) fast=1; shift ;;
    --ci) ci_list=(--ci); shift ;;
    --audit-only) audit_only=1; shift; break ;;
    --from|--only|--skip)
      [ $# -ge 2 ] || { echo "verify-all.sh: $1 needs a gate id; run with --help" >&2; exit 2; }
      gate_args+=("$1" "$2"); shift 2 ;;
    *) echo "verify-all.sh: unknown flag $1; run with --help" >&2; exit 2 ;;
  esac
done

root=""
server=""
cov_own=0
if [ -z "${COVERAGE_DIR:-}" ]; then
  COVERAGE_DIR=$(mktemp -d "${TMPDIR:-/tmp}/korczis-hub-coverage.XXXXXX")
  cov_own=1
fi
cleanup() {
  if [ -n "$server" ]; then kill "$server" 2>/dev/null || true; fi
  if [ -n "$root" ]; then rm -rf "$root"; fi
  if [ "$cov_own" = 1 ]; then rm -rf "$COVERAGE_DIR"; fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM
export COVERAGE_DIR NODE_V8_COVERAGE="$COVERAGE_DIR/node"

if [ "$audit_only" = 0 ]; then
  node scripts/gates.mjs run ${ci_list[@]+"${ci_list[@]}"} ${gate_args[@]+"${gate_args[@]}"}
  if [ ${#gate_args[@]} -gt 0 ]; then
    printf '\nverify: the gates passed; no browser audit and no coverage judgement (a gate selection)\n'
    exit 0
  fi
  if [ "$fast" = 1 ]; then
    printf '\n== %s\n' "New code is tested (Node; static/js is judged by the full run)"
    node scripts/coverage.mjs --no-browser
    printf '\nverify: the gates passed; no browser audit (--fast)\n'
    exit 0
  fi
else
  node scripts/gates.mjs run --only deps
fi

printf '\n== %s\n' "Accessibility, layout, visuals and links (axe-core WCAG 2.2 AA, CLS, overflow)"
port=$(node scripts/serve.mjs --free-port)
root=$(mktemp -d "${TMPDIR:-/tmp}/korczis-hub-verify.XXXXXX")
npm run --silent assets
zola build --base-url "http://127.0.0.1:$port" --output-dir "$root/site" >/dev/null
node scripts/build-twins.mjs --site "$root/site" >/dev/null
target/release/page-depth "$root/site" --own "$root/site/depth.json" --report-only >/dev/null
# The NDA gate also reads the build the audit serves. Its verdict is held until the audit has run,
# so a missing denylist (CI without the secret) does not hide the audit's verdicts.
nda=0
node scripts/check-nda.mjs --site "$root/site" || nda=$?
node scripts/serve.mjs --dir "$root/site" --port "$port" >/dev/null 2>&1 &
server=$!
for _ in $(seq 1 50); do curl -fs -o /dev/null "http://127.0.0.1:$port/" && break; sleep 0.2; done
# The browser's coverage is recorded when it will be judged: here after a full run, or by the caller
# that set COVERAGE_DIR (CI); an --audit-only run of its own has no Node reading to judge with.
cov_args=()
if [ "$audit_only" = 0 ] || [ "$cov_own" = 0 ]; then cov_args=(--coverage "$COVERAGE_DIR/browser.json"); fi
BASE_URL="http://127.0.0.1:$port/" SITE_DIR="$root/site" node scripts/audit-ui.mjs ${cov_args[@]+"${cov_args[@]}"} "$@"
# The audit is proven against the build it must refuse: the same build, served with defects put in
# at the address it was built for (the port this server lets go).
printf '\n== %s\n' "The audit refuses a broken build (defects put into the served pages)"
kill "$server" 2>/dev/null || true
wait "$server" 2>/dev/null || true
server=""
BASE_URL="http://127.0.0.1:$port/" SITE_DIR="$root/site" node scripts/audit-refusals.mjs
if [ "$audit_only" = 0 ]; then
  printf '\n== %s\n' "New code is tested: every changed line ran under the gates or the audit"
  node scripts/coverage.mjs
fi
if [ "$nda" -ne 0 ]; then printf '\nverify: the audit passed, the NDA gate on the build failed\n' >&2; exit "$nda"; fi

printf '\nverify: every gate passed\n'
