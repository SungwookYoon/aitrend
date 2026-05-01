#!/usr/bin/env bash
# Polled by systemd timer (aitrend-autodeploy.timer) every few minutes.
# If origin/main has new commits beyond the local HEAD, run setup.sh which
# pulls + builds + restarts. Otherwise no-op.
#
# Runs as root so it can call systemctl restart inside setup.sh, but the
# git fetch is delegated to the aitrend user — that user owns the deploy
# SSH key (when the repo is private), and its known_hosts entry for
# github.com.

set -euo pipefail

APP_DIR="${AITREND_DIR:-/opt/aitrend}"
APP_USER="${AITREND_USER:-aitrend}"
LOCK_FILE="/var/run/aitrend-autodeploy.lock"

# Bail if a previous deploy is still running. flock would be cleaner but
# adds a dependency we don't need.
if [[ -f "$LOCK_FILE" ]]; then
  pid="$(cat "$LOCK_FILE" 2>/dev/null || true)"
  if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
    echo "[auto-deploy] previous run pid=$pid still active, skipping"
    exit 0
  fi
fi
echo $$ > "$LOCK_FILE"
trap 'rm -f "$LOCK_FILE"' EXIT

cd "$APP_DIR"

# Refresh origin/main into the local refs without modifying the working tree.
sudo -u "$APP_USER" -H git -C "$APP_DIR" fetch --quiet origin main

LOCAL="$(sudo -u "$APP_USER" -H git -C "$APP_DIR" rev-parse HEAD)"
REMOTE="$(sudo -u "$APP_USER" -H git -C "$APP_DIR" rev-parse origin/main)"

if [[ "$LOCAL" == "$REMOTE" ]]; then
  # Nothing to do — quiet exit so journal isn't spammed.
  exit 0
fi

echo "[auto-deploy] new commit detected"
echo "[auto-deploy]   local : $LOCAL"
echo "[auto-deploy]   remote: $REMOTE"
sudo -u "$APP_USER" -H git -C "$APP_DIR" log --oneline "$LOCAL..$REMOTE" | head -10

# setup.sh handles git reset + npm install + build + systemctl restart.
# It's idempotent and safe to re-run.
bash "$APP_DIR/deploy/setup.sh"

echo "[auto-deploy] done — now at $(sudo -u "$APP_USER" -H git -C "$APP_DIR" rev-parse HEAD)"
