#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu/Debian VPS for the the return gift shop website + shop server.
# Usage (on the server, in the folder you uploaded the files to):
#   sudo bash setup-server.sh
# Safe to run again: it only adds what is missing and never touches orders or photos.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
SITE_DIR=/var/www/returngifts
APP_ROOT=/opt/returngifts            # server code (app/) + Python packages (venv/)
VAR_DIR=/var/lib/returngifts         # database (data/) + product photos (uploads/)
BACKUP_DIR=/var/backups/returngifts
ENV_FILE=/etc/returngifts.env
SVC_USER=returngifts

if [ "$(id -u)" -ne 0 ]; then
  echo "Please run with sudo:  sudo bash setup-server.sh" >&2; exit 1
fi
if ! command -v apt-get >/dev/null 2>&1; then
  echo "This script supports Ubuntu or Debian only (apt-get not found)." >&2; exit 1
fi
for f in nginx-returngifts.conf returngifts.service returngifts-backup returngifts-admin; do
  if [ ! -f "$HERE/$f" ]; then
    echo "$f not found next to this script. Upload the whole hosting kit folder." >&2; exit 1
  fi
done

echo "==> Installing Nginx, Python and tools"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q nginx unzip curl sqlite3 python3 python3-venv

echo "==> Creating the shop user and folders"
if ! id "$SVC_USER" >/dev/null 2>&1; then
  useradd --system --home-dir "$VAR_DIR" --no-create-home --shell /usr/sbin/nologin "$SVC_USER"
fi
mkdir -p "$SITE_DIR" "$APP_ROOT/app" "$VAR_DIR/data" "$VAR_DIR/uploads" "$BACKUP_DIR"
chown "$SVC_USER:$SVC_USER" "$VAR_DIR" "$VAR_DIR/data" "$VAR_DIR/uploads"
chmod 755 "$VAR_DIR" "$VAR_DIR/uploads"     # Nginx serves the photos
chmod 700 "$VAR_DIR/data" "$BACKUP_DIR"     # orders and passwords stay private
if [ ! -f "$SITE_DIR/index.html" ]; then
  echo '<!DOCTYPE html><title>the return gift shop</title><p style="font-family:sans-serif;text-align:center;margin-top:20vh">the return gift shop: website coming soon.</p>' > "$SITE_DIR/index.html"
fi
chown -R www-data:www-data "$SITE_DIR"

echo "==> Python environment"
[ -x "$APP_ROOT/venv/bin/python" ] || python3 -m venv "$APP_ROOT/venv"
"$APP_ROOT/venv/bin/pip" install -q --upgrade pip

if [ ! -f "$ENV_FILE" ]; then
  cat > "$ENV_FILE" <<ENV
# the return gift shop shop server settings
GIFT_DATA_DIR=$VAR_DIR/data
GIFT_UPLOAD_DIR=$VAR_DIR/uploads
# Set to 1 once the site has HTTPS (after certbot), then: sudo systemctl restart returngifts
GIFT_SECURE_COOKIES=0
# Sending bills by email (see DEPLOY.md, "Sending bills by email"). Fill in, remove the #, then restart.
#SMTP_HOST=smtp.gmail.com
#SMTP_PORT=587
#SMTP_USER=yourshop@gmail.com
#SMTP_PASSWORD=
ENV
fi
chmod 600 "$ENV_FILE"   # it can hold the email password: only root reads it

echo "==> Installing the shop service, daily backup and admin command"
install -m 644 "$HERE/returngifts.service" /etc/systemd/system/returngifts.service
install -m 755 "$HERE/returngifts-backup" /usr/local/bin/returngifts-backup
install -m 755 "$HERE/returngifts-admin" /usr/local/bin/returngifts-admin
cat > /etc/cron.d/returngifts-backup <<'CRON'
# Daily backup of the return gift shop orders, products and photos at 02:30
30 2 * * * root /usr/local/bin/returngifts-backup
CRON
chmod 644 /etc/cron.d/returngifts-backup
systemctl daemon-reload
systemctl enable returngifts >/dev/null 2>&1 || true

echo "==> Installing the Nginx site config"
cp "$HERE/nginx-returngifts.conf" /etc/nginx/sites-available/returngifts
if [ ! -f /proc/net/if_inet6 ]; then
  # Server has no IPv6: drop the IPv6 listen line, or Nginx won't start
  sed -i '/listen \[::\]:80/d' /etc/nginx/sites-available/returngifts
fi
ln -sf /etc/nginx/sites-available/returngifts /etc/nginx/sites-enabled/returngifts
rm -f /etc/nginx/sites-enabled/default

if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  echo "==> Opening web ports in the firewall (SSH stays open)"
  ufw allow OpenSSH >/dev/null
  ufw allow 'Nginx Full' >/dev/null
fi

echo "==> Checking and starting Nginx"
nginx -t
systemctl enable nginx >/dev/null 2>&1 || true
if systemctl is-active --quiet nginx; then systemctl reload nginx; else systemctl start nginx; fi

IP="$(curl -s -4 --max-time 5 https://api.ipify.org || true)"
[ -z "$IP" ] && IP="$(hostname -I | awk '{print $1}')"
echo
echo "Done. The server is ready."
echo "Next: upload returngifts-site.zip and run:  sudo bash deploy.sh returngifts-site.zip"
echo "Then open:  http://$IP/   (shop)   and   http://$IP/admin/   (owner's admin)"
