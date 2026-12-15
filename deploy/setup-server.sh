#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu/Debian VPS to serve the Sujatha Collections website.
# Usage (on the server, in the folder you uploaded the files to):
#   sudo bash setup-server.sh
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
SITE_DIR=/var/www/sujatha
CONF_SRC="$HERE/nginx-sujatha.conf"

if [ "$(id -u)" -ne 0 ]; then
  echo "Please run with sudo:  sudo bash setup-server.sh" >&2; exit 1
fi
if ! command -v apt-get >/dev/null 2>&1; then
  echo "This script supports Ubuntu or Debian only (apt-get not found)." >&2; exit 1
fi
if [ ! -f "$CONF_SRC" ]; then
  echo "nginx-sujatha.conf not found next to this script. Upload it to the same folder." >&2; exit 1
fi

echo "==> Installing Nginx and unzip"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q nginx unzip

echo "==> Creating $SITE_DIR"
mkdir -p "$SITE_DIR"
if [ ! -f "$SITE_DIR/index.html" ]; then
  echo '<!DOCTYPE html><title>Sujatha Collections</title><p style="font-family:sans-serif;text-align:center;margin-top:20vh">Sujatha Collections: website coming soon.</p>' > "$SITE_DIR/index.html"
fi
chown -R www-data:www-data "$SITE_DIR"

echo "==> Installing the Nginx site config"
cp "$CONF_SRC" /etc/nginx/sites-available/sujatha
if [ ! -f /proc/net/if_inet6 ]; then
  # Server has no IPv6: drop the IPv6 listen line, or Nginx won't start
  sed -i '/listen \[::\]:80/d' /etc/nginx/sites-available/sujatha
fi
ln -sf /etc/nginx/sites-available/sujatha /etc/nginx/sites-enabled/sujatha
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
echo "Done. Nginx is serving $SITE_DIR"
echo "Next: upload sujatha-site.zip and run:  sudo bash deploy.sh sujatha-site.zip"
echo "Then open:  http://$IP/"
