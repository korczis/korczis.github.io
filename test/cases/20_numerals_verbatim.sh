#!/usr/bin/env bash
# The numerals gate judges the site's own words and leaves quoted ones alone: a commit subject
# marked data-verbatim may say "2 kliků" (a fix that names the wrong form), the site's prose may not.
set -euo pipefail
cd "$(dirname "$0")/../.."
site="$(mktemp -d)"
trap 'rm -rf "$site"' EXIT
mkdir -p "$site/cs"
printf '<html lang="cs"><p data-verbatim>docs: count 3 repozitářů</p><p>Zní „<span data-verbatim>3 repozitářů</span>“.</p>' > "$site/cs/index.html"
SITE_DIR="$site" node scripts/check-numerals.mjs
printf '<html lang="cs"><p>Máš 3 repozitářů.</p>' > "$site/cs/index.html"
if SITE_DIR="$site" node scripts/check-numerals.mjs >/dev/null 2>&1; then
  echo "numerals: a wrong plural in the site's own prose passed" >&2
  exit 1
fi
echo "numerals: quoted text skipped, own prose still judged"
