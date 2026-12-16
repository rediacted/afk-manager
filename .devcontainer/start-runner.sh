#!/usr/bin/env bash
# Starts the AFK Manager runner in a GitHub Codespace (or any dev container).
# Safe to run more than once: it exits early when the runner is already healthy.
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$(pwd)"

export NODE_ENV="${NODE_ENV:-production}"
export AFK_ALLOW_LOCAL_AUTH="${AFK_ALLOW_LOCAL_AUTH:-1}"
export DATA_DIR="${DATA_DIR:-$ROOT/data}"
export HOST="${HOST:-0.0.0.0}"
export PORT="${PORT:-3000}"

# In a Codespace, allow only the forwarded dashboard origin for the WebSocket.
if [ -z "${ALLOWED_ORIGINS:-}" ] && [ -n "${CODESPACE_NAME:-}" ]; then
  export ALLOWED_ORIGINS="https://${CODESPACE_NAME}-${PORT}.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
fi

HEALTH_URL="http://127.0.0.1:${PORT}/api/health"
LOG_FILE="/tmp/afk-runner.log"
PID_FILE="/tmp/afk-runner.pid"

is_healthy() {
  curl -fsS -m 2 "$HEALTH_URL" 2>/dev/null | grep -q '"service":"afk-manager-runner"'
}

if is_healthy; then
  exit 0
fi

mkdir -p "$DATA_DIR"
if [ ! -d node_modules/express ] || [ ! -d node_modules/ws ]; then
  echo "Installing dependencies..."
  if ! npm ci --no-audit --no-fund >/tmp/afk-npm-ci.log 2>&1; then
    echo "Dependency install failed. See /tmp/afk-npm-ci.log." >&2
    tail -n 20 /tmp/afk-npm-ci.log >&2 || true
    exit 1
  fi
fi

nohup node server/index.js >"$LOG_FILE" 2>&1 &
echo $! >"$PID_FILE"

for _ in $(seq 1 40); do
  if is_healthy; then
    echo "AFK Manager runner is ready on port ${PORT}."
    exit 0
  fi
  if ! kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then
    break
  fi
  sleep 1
done

echo "AFK Manager runner did not start. See ${LOG_FILE}." >&2
tail -n 20 "$LOG_FILE" >&2 || true
exit 1
