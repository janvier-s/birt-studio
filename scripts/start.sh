#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [[ ! -d "$ROOT/daemon/build/birtstudio" ]]; then
  "$ROOT/scripts/build-daemon.sh"
fi

if [[ ! -d "$ROOT/web/dist" ]]; then
  (cd "$ROOT/web" && pnpm install && pnpm build)
fi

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
echo "  BIRT Studio ready -> http://127.0.0.1:4171"
echo "  Java BIRT daemon  -> http://127.0.0.1:4170"
echo ""

node "$ROOT/server/index.mjs" &
BRIDGE_PID=$!
wait
