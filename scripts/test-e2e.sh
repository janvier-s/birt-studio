#!/usr/bin/env bash
# The browser tests: flows of the interface in a real Chromium, on a private copy of the app.
#   ./scripts/test-e2e.sh                         every flow
#   ./scripts/test-e2e.sh --test-name-pattern=PDF one of them
# BIRT_DAEMON_BUILD and BIRT_WEB_DIST: folders already built. Without them, both are built in scripts/tests-e2e/.cache,
# and only when their source has changed. The builds of the running app are never touched.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
E2E="$ROOT/scripts/tests-e2e"
CACHE="$E2E/.cache"
mkdir -p "$CACHE"

if [[ ! -d "$E2E/node_modules/playwright-core" || ! -d "$E2E/node_modules/axe-core" ]]; then
  (cd "$E2E" && npm ci --ignore-scripts --no-audit --no-fund) || echo "[e2e] Playwright could not be installed." >&2
fi

hash_of() { find "$@" -type f ! -name .DS_Store | LC_ALL=C sort | tr '\n' '\0' | xargs -0 shasum | shasum | cut -c1-16; }

build_daemon() {
  local out="$CACHE/daemon-$1"
  [[ -f "$out/.done" ]] && return
  rm -rf "$CACHE"/daemon-*
  BIRT_DAEMON_BUILD="$out" "$ROOT/scripts/build-daemon.sh"
  touch "$out/.done"
}

build_web() {
  local out="$CACHE/web-$1"
  [[ -f "$out/.done" ]] && return
  rm -rf "$CACHE"/web-*
  cd "$ROOT/web"
  [[ -x node_modules/.bin/vite ]] || pnpm install --frozen-lockfile --prefer-offline
  node_modules/.bin/vite build --outDir "$out" --emptyOutDir --logLevel warn
  touch "$out/.done"
}

# Both at once: the page is the slow one
DAEMON_JOB="" WEB_JOB=""
if [[ -z "${BIRT_DAEMON_BUILD:-}" ]]; then
  KEY="$(hash_of daemon/src daemon/resources scripts/build-daemon.sh)"
  export BIRT_DAEMON_BUILD="$CACHE/daemon-$KEY"
  build_daemon "$KEY" & DAEMON_JOB=$!
fi
if [[ -z "${BIRT_WEB_DIST:-}" ]]; then
  KEY="$(hash_of web/src web/public web/index.html web/package.json web/pnpm-lock.yaml web/vite.config.ts web/tsconfig.json)"
  export BIRT_WEB_DIST="$CACHE/web-$KEY"
  build_web "$KEY" & WEB_JOB=$!
fi
if [[ -n "$DAEMON_JOB" ]]; then wait "$DAEMON_JOB"; fi
if [[ -n "$WEB_JOB" ]]; then wait "$WEB_JOB"; fi

exec node --test "$@" "$E2E/smoke.test.mjs"
