#!/usr/bin/env bash
# AITrend — one-shot VM bootstrap for Ubuntu 24.04 / Debian 12 on Google Cloud
# Compute Engine. Idempotent: safe to re-run after pulling new code.
#
# Usage (on the VM, as root or via sudo):
#   curl -fsSL https://raw.githubusercontent.com/<user>/<repo>/main/deploy/setup.sh | sudo bash
#   # or
#   sudo bash deploy/setup.sh
#
# Required env (provide before running, see deploy/.env.production.example):
#   AITREND_REPO     : git URL  (e.g. https://github.com/uvgotmail/aitrend.git)
#   AITREND_DOMAIN   : domain pointed at this VM's external IP (for HTTPS)
#   AITREND_USER     : system user that owns the app  [default: aitrend]

set -euo pipefail

REPO="${AITREND_REPO:-}"
DOMAIN="${AITREND_DOMAIN:-}"
APP_USER="${AITREND_USER:-aitrend}"
APP_DIR="/opt/aitrend"
ENV_FILE="/etc/aitrend.env"

# Persist AITREND_DOMAIN (and REPO) across re-runs. Auto-deploy fires setup.sh
# on every push without re-passing env vars — without this file the Caddyfile
# would silently fall back to :80 on each redeploy and HTTPS would die.
if [[ -f "$ENV_FILE" ]]; then
  # shellcheck disable=SC1090
  set -a; source "$ENV_FILE"; set +a
  REPO="${REPO:-${AITREND_REPO:-}}"
  DOMAIN="${DOMAIN:-${AITREND_DOMAIN:-}}"
fi

# REPO is only needed for the *first* clone. Re-runs (including the auto-deploy
# timer) operate on the existing checkout and use whatever origin URL is already
# configured — so AITREND_REPO becomes optional once /opt/aitrend exists.
if [[ -z "$REPO" && ! -d "$APP_DIR/.git" ]]; then
  echo "ERROR: AITREND_REPO is required (git URL) for the first install"
  exit 1
fi

# Save what we know to the env file so the next re-run picks it up automatically.
{
  [[ -n "$REPO" ]]   && echo "AITREND_REPO=$REPO"
  [[ -n "$DOMAIN" ]] && echo "AITREND_DOMAIN=$DOMAIN"
  echo "AITREND_USER=$APP_USER"
} > "$ENV_FILE"
chmod 0644 "$ENV_FILE"

echo "==> Updating system"
DEBIAN_FRONTEND=noninteractive apt-get update -y
DEBIAN_FRONTEND=noninteractive apt-get upgrade -y

echo "==> Installing base packages"
DEBIAN_FRONTEND=noninteractive apt-get install -y \
  curl ca-certificates gnupg git build-essential \
  python3 python3-pip pipx \
  fonts-noto-cjk fonts-noto-color-emoji \
  chromium-browser || \
  DEBIAN_FRONTEND=noninteractive apt-get install -y chromium

echo "==> Installing Node.js 22 (NodeSource)"
if ! command -v node >/dev/null 2>&1 || [[ "$(node -v)" != v22* ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  DEBIAN_FRONTEND=noninteractive apt-get install -y nodejs
fi

echo "==> Installing yt-dlp"
if ! command -v yt-dlp >/dev/null 2>&1; then
  pipx ensurepath || true
  python3 -m pip install --break-system-packages -U yt-dlp || \
    pip3 install -U yt-dlp
  command -v yt-dlp || ln -s "$(python3 -c 'import yt_dlp, os, sys; print(os.path.dirname(sys.executable))')/yt-dlp" /usr/local/bin/yt-dlp || true
fi

echo "==> Installing Caddy (reverse proxy + auto HTTPS)"
if ! command -v caddy >/dev/null 2>&1; then
  apt-get install -y debian-keyring debian-archive-keyring apt-transport-https
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
    | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

echo "==> Creating system user $APP_USER"
if ! id "$APP_USER" >/dev/null 2>&1; then
  useradd --system --create-home --shell /bin/bash "$APP_USER"
fi

echo "==> Cloning / updating repo at $APP_DIR"
if [[ ! -d "$APP_DIR/.git" ]]; then
  rm -rf "$APP_DIR"
  # Pre-create the dir owned by the app user — /opt is root-owned and clone
  # would otherwise fail with "Permission denied".
  install -d -o "$APP_USER" -g "$APP_USER" -m 0755 "$APP_DIR"
  sudo -u "$APP_USER" -H git clone "$REPO" "$APP_DIR"
else
  sudo -u "$APP_USER" -H git -C "$APP_DIR" fetch --all
  sudo -u "$APP_USER" -H git -C "$APP_DIR" reset --hard origin/main || \
  sudo -u "$APP_USER" -H git -C "$APP_DIR" pull
fi
# Defensive ownership fix in case earlier runs left files owned by root
chown -R "$APP_USER:$APP_USER" "$APP_DIR"

echo "==> Installing npm dependencies"
sudo -u "$APP_USER" -H bash -c "cd $APP_DIR && npm install --no-audit --no-fund"

echo "==> Building production assets"
sudo -u "$APP_USER" -H bash -c "cd $APP_DIR && npm run build"

# We use the system Chromium for puppeteer (saves ~150MB and the heavy first-launch download)
PUP_EXEC=$(command -v chromium || command -v chromium-browser || true)
if [[ -n "$PUP_EXEC" ]]; then
  echo "==> Configuring puppeteer to use system Chromium: $PUP_EXEC"
  cat > "$APP_DIR/.puppeteerrc.cjs" <<EOF
module.exports = {
  executablePath: '$PUP_EXEC',
  skipDownload: true,
};
EOF
  chown "$APP_USER:$APP_USER" "$APP_DIR/.puppeteerrc.cjs"
fi

echo "==> Ensuring data dirs"
sudo -u "$APP_USER" -H mkdir -p "$APP_DIR/backend/data/webtoons"

echo "==> Installing systemd service"
install -m 0644 "$APP_DIR/deploy/aitrend.service" /etc/systemd/system/aitrend.service
sed -i "s|__APP_USER__|$APP_USER|g; s|__APP_DIR__|$APP_DIR|g" /etc/systemd/system/aitrend.service

echo "==> Installing auto-deploy timer (polls origin/main every 3 min)"
install -m 0755 "$APP_DIR/deploy/auto-deploy.sh" /usr/local/bin/aitrend-autodeploy
install -m 0644 "$APP_DIR/deploy/aitrend-autodeploy.service" /etc/systemd/system/aitrend-autodeploy.service
install -m 0644 "$APP_DIR/deploy/aitrend-autodeploy.timer"   /etc/systemd/system/aitrend-autodeploy.timer
sed -i "s|__APP_USER__|$APP_USER|g; s|__APP_DIR__|$APP_DIR|g" /etc/systemd/system/aitrend-autodeploy.service

echo "==> Installing Caddyfile (domain: ${DOMAIN:-not-set})"
if [[ -n "$DOMAIN" ]]; then
  CADDY_TARGET="$DOMAIN"
else
  CADDY_TARGET=":80"
fi
sed "s|__DOMAIN__|$CADDY_TARGET|g; s|__BACKEND_PORT__|4100|g; s|__FRONTEND_DIST__|$APP_DIR/frontend/dist|g" \
  "$APP_DIR/deploy/Caddyfile" > /etc/caddy/Caddyfile

systemctl daemon-reload
systemctl enable aitrend.service
systemctl restart aitrend.service
systemctl restart caddy
systemctl enable --now aitrend-autodeploy.timer

echo
echo "==> Deployed. Status:"
systemctl --no-pager --lines=10 status aitrend.service || true
echo
echo "Backend:  http://127.0.0.1:4100/api/health"
if [[ -n "$DOMAIN" ]]; then
  echo "Public:   https://$DOMAIN/"
fi
echo
echo "Logs:"
echo "  journalctl -u aitrend.service -f"
echo "  journalctl -u caddy -f"
