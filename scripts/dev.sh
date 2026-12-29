#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [[ ! -d "$ROOT/server/node_modules/transcribe-cpp" ]]; then
  npm ci --prefix "$ROOT/server" --ignore-scripts --no-audit --no-fund
fi

cleanup() {
  echo ""
  echo "[birt-studio] Shutting down..."
  kill ${DAEMON_PID:-} ${BRIDGE_PID:-} ${WEB_PID:-} 2>/dev/null || true
}
trap cleanup EXIT INT TERM

"$ROOT/scripts/start-daemon.sh" &
DAEMON_PID=$!

for i in $(seq 1 40); do
  if curl -sf http://127.0.0.1:4170/api/health >/dev/null 2>&1; then break; fi
  sleep 0.25
done

node "$ROOT/server/index.mjs" &
BRIDGE_PID=$!

cd "$ROOT/web"
pnpm dev &
WEB_PID=$!

echo ""
echo "  BIRT Studio ready -> http://localhost:4172"
echo "  Java BIRT daemon  -> http://127.0.0.1:4170"
echo "  Bridge + MCP      -> http://127.0.0.1:4171"
echo ""

# The page only answers a browser that came through this link
for i in $(seq 1 40); do
  if curl -sf http://127.0.0.1:4171/api/health >/dev/null 2>&1 && curl -sf http://localhost:4172 >/dev/null 2>&1; then
    node "$ROOT/server/open-link.mjs" 4171 http://localhost:4172
    break
  fi
  sleep 0.25
done

wait
