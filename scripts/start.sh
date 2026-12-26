#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [[ ! -d "$ROOT/daemon/build/birtstudio" ]]; then
  "$ROOT/scripts/build-daemon.sh"
fi

if [[ ! -d "$ROOT/web/dist" ]]; then
  (cd "$ROOT/web" && pnpm install && pnpm build)
fi

# Only for the terminal: the app also starts without it
if [[ ! -d "$ROOT/server/node_modules/node-pty" ]]; then
  (cd "$ROOT/server" && npm ci --ignore-scripts --no-audit --no-fund) || echo "[birt-studio] The terminal is not installed. The rest works."
fi

# An older BIRT Studio still running would answer instead of this one, and the old screens would open
for port in 4170 4171; do
  if curl -s -o /dev/null "http://127.0.0.1:$port/"; then
    echo "[birt-studio] BIRT Studio is already running. Stop it first: Ctrl+C in its Terminal window."
    echo "[birt-studio] BIRT Studio tourne déjà. Arrêtez-le d'abord : Ctrl+C dans sa fenêtre Terminal."
    exit 1
  fi
done

cleanup() {
  echo ""
  echo "[birt-studio] Shutting down..."
  kill ${DAEMON_PID:-} ${BRIDGE_PID:-} 2>/dev/null || true
}
trap cleanup EXIT INT TERM

"$ROOT/scripts/start-daemon.sh" &
DAEMON_PID=$!

for i in $(seq 1 40); do
  if curl -sf http://127.0.0.1:4170/api/health >/dev/null 2>&1; then break; fi
  sleep 0.25
done

echo ""
echo "  BIRT Studio opens in your browser. Another browser: node server/open-link.mjs --print"
echo "  Java BIRT daemon  -> http://127.0.0.1:4170"
echo ""

node "$ROOT/server/index.mjs" &
BRIDGE_PID=$!

for i in $(seq 1 40); do
  if curl -sf http://127.0.0.1:4171/api/health >/dev/null 2>&1; then node "$ROOT/server/open-link.mjs"; break; fi
  sleep 0.25
done
wait
