#!/usr/bin/env bash
# Sends what the app is made of to the private repository that builds it for Windows. Never the notes: only the list
# below goes, without the history of this repository. It stops when it finds something of this computer in it.
#   scripts/send-to-test-repo.sh <folder of the clone> [--check]      NO_BUILD=1: only the tests changed
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CLONE="$1"
SEND=(LICENSE NOTICE .gitignore .github daemon desktop drivers fonts server web scripts/package-runtime.mjs scripts/check-app.mjs scripts/fake-agent.mjs)
[[ -d "$CLONE/.git" ]] || { echo "$CLONE is not a clone" >&2; exit 1; }
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
(cd "$ROOT" && git ls-files -z -co --exclude-standard -- "${SEND[@]}" ':!web/tsconfig.tsbuildinfo' | COPYFILE_DISABLE=1 tar --null -T - -cf - ) | tar -xf - -C "$STAGE"
# The documentation of Axelor has example addresses
FOUND="$(grep -rnIE "/Users/[A-Za-z]|@gmail|ON_SITE|SP MCP" "$STAGE" | grep -vE "/server/docs/axelor-platform\.md:.*@gmail" | cut -c1-200 || true)"
if [[ -n "$FOUND" ]]; then echo "$FOUND"; echo "Something private: nothing was sent" >&2; exit 1; fi
rsync -a --delete --exclude .git "$STAGE/" "$CLONE/"
git -C "$CLONE" add -A
git -C "$CLONE" status --short | wc -l
[[ "${2:-}" == --check ]] && exit 0
git -C "$CLONE" commit -q -m "BIRT Studio $(date +%F\ %H:%M)${NO_BUILD:+ [skip ci]}" && git -C "$CLONE" push -q origin HEAD:main
