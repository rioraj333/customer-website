#!/usr/bin/env bash
# Put the bakery website online, or update it. Run on the server, from the downloaded code:
#   sudo bash deploy/publish.sh bakery.15-206-201-64.sslip.io
# It uses its own folder and its own Nginx file, so the other shops on the server are not changed.
set -euo pipefail

DOMAIN="${1:-}"
SITE_DIR=/var/www/bakery
CONF=/etc/nginx/sites-available/bakery
LINK=/etc/nginx/sites-enabled/bakery
SRC="$(cd "$(dirname "$0")/.." && pwd)"

if [ "$(id -u)" -ne 0 ]; then echo "Please run it with sudo." >&2; exit 1; fi
if ! [[ "$DOMAIN" =~ ^[a-z0-9.-]+\.[a-z0-9-]+$ ]]; then
  echo "Give the web address, for example: sudo bash deploy/publish.sh bakery.15-206-201-64.sslip.io" >&2; exit 1
fi
if ! command -v nginx >/dev/null; then echo "Nginx is not installed on this server." >&2; exit 1; fi

echo "==> Copying the website"
rm -rf "$SITE_DIR.new"; mkdir -p "$SITE_DIR.new"
cp -r "$SRC/index.html" "$SRC/css" "$SRC/js" "$SRC/img" "$SITE_DIR.new/"
chown -R root:root "$SITE_DIR.new"
chmod -R u=rwX,go=rX "$SITE_DIR.new"
rm -rf "$SITE_DIR.previous"
if [ -d "$SITE_DIR" ]; then mv "$SITE_DIR" "$SITE_DIR.previous"; fi
mv "$SITE_DIR.new" "$SITE_DIR"

if [ -f "$CONF" ] && grep -qF "server_name $DOMAIN;" "$CONF"; then
  echo "==> Nginx is already set up for $DOMAIN"   # keeps the HTTPS lines that certbot added
else
  echo "==> Setting up Nginx for $DOMAIN"
  if [ -f "$CONF" ]; then cp "$CONF" "$CONF.old"; fi
  cat > "$CONF" <<NGINX
server {
    listen 80;
    server_name $DOMAIN;
    root $SITE_DIR;
    index index.html;
    charset utf-8;
    gzip on;
    gzip_types text/css application/javascript text/javascript image/svg+xml;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Cache-Control "no-cache" always;
    # Demo: keep it out of Google. Remove this line for a real bakery.
    add_header X-Robots-Tag "noindex" always;
    location / { try_files \$uri \$uri/ =404; }
}
NGINX
  ln -sf "$CONF" "$LINK"
  if ! nginx -t; then
    rm -f "$LINK"
    if [ -f "$CONF.old" ]; then mv "$CONF.old" "$CONF"; ln -sf "$CONF" "$LINK"; else rm -f "$CONF"; fi
    echo "Nginx did not accept the setup, so it was undone. Your other shops keep running." >&2; exit 1
  fi
  rm -f "$CONF.old"
  systemctl reload nginx
fi

echo
echo "Done: http://$DOMAIN/"
echo "For https, run once: sudo certbot --nginx -d $DOMAIN"
