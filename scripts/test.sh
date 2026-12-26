#!/usr/bin/env bash
# Each test file can launch its own JVM and server.
set -euo pipefail
cd "$(dirname "$0")/.."
if (( $# == 0 )); then set -- scripts/tests/*.test.mjs; fi
exec node --test --test-concurrency="${BIRT_TEST_CONCURRENCY:-2}" "$@"
