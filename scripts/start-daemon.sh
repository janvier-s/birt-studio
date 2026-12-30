#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIRT_ENGINE="${BIRT_ENGINE:-/Users/Janvier/Work/50-59-tools/54-eclipse/.tools/birt-runtime-4.26.0/ReportEngine}"
ECLIPSE_PLUGINS="/Applications/Eclipse Java.app/Contents/Eclipse/plugins"
ECLIPSE_JAVA=$(find "$ECLIPSE_PLUGINS" -maxdepth 4 -path "*justj*/jre/bin/java" -type f 2>/dev/null | head -n 1 || true)
PORT="${BIRT_DAEMON_PORT:-4170}"
export BIRT_WORKSPACE_DIR="${BIRT_WORKSPACE_DIR:-/Users/Janvier/Work/50-59-tools/54-eclipse}"

BUILD_DIR="${BIRT_DAEMON_BUILD:-$ROOT/daemon/build}"
if [[ ! -d "$BUILD_DIR/birtstudio" ]]; then
  "$ROOT/scripts/build-daemon.sh"
fi

# Of the user only: anyone on this computer can plant files in a folder of /tmp, or read what BIRT writes there
TMPDIR_BIRT="${BIRT_TMPDIR:-${BIRT_STUDIO_HOME:-$HOME/.birt-studio}/tmp}"
if [[ -z "${BIRT_TMPDIR:-}" && -L "$TMPDIR_BIRT" ]]; then
  echo "The temporary folder is a link: $TMPDIR_BIRT" >&2
  exit 1
fi
(umask 077 && mkdir -p "$TMPDIR_BIRT/workspace_dtp")
# A folder that the user names keeps the rights it has: it may be shared on purpose
[[ -n "${BIRT_TMPDIR:-}" ]] || chmod 700 "$TMPDIR_BIRT"

BIRT_HOME_ARG=()
if [[ -d "$BIRT_ENGINE/platform" ]]; then
  BIRT_HOME_ARG=(-DBIRT_HOME="$BIRT_ENGINE/platform")
fi

DRIVERS="${BIRT_DRIVERS:-$ROOT/drivers}"

exec "${BIRT_JAVA:-$ECLIPSE_JAVA}" \
  -Djava.awt.headless=true \
  -Djava.io.tmpdir="$TMPDIR_BIRT" \
  -Dorg.eclipse.datatools_workspacepath="$TMPDIR_BIRT/workspace_dtp" \
  -Dbirt.daemon.port="$PORT" \
  -Dbirt.drivers.dir="$DRIVERS" \
  ${BIRT_HOME_ARG[@]+"${BIRT_HOME_ARG[@]}"} \
  -cp "$BUILD_DIR:$DRIVERS/*:$BIRT_ENGINE/lib/*" \
  birtstudio.BirtDaemon
