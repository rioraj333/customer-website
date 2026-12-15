#!/usr/bin/env bash
# Publish (or update) the website, the admin panel and the shop server from one zip.
# Usage (on the server):
#   sudo bash deploy.sh saiboutique-site.zip     publish a new version
#   sudo bash deploy.sh --rollback               go back to the previous version
# Orders, products, stock and photos live in /var/lib/saiboutique and are never replaced.
set -euo pipefail

SITE_DIR=/var/www/saiboutique
APP_DIR=/opt/saiboutique/app
VENV=/opt/saiboutique/venv
ENV_FILE=/etc/saiboutique.env
HEALTH=http://127.0.0.1:8001/api/health

if [ "$(id -u)" -ne 0 ]; then
  echo "Please run with sudo:  sudo bash deploy.sh ${1:-saiboutique-site.zip}" >&2; exit 1
fi
if [ ! -x "$VENV/bin/python" ] || [ ! -f "$ENV_FILE" ]; then
  echo "The server is not set up yet. Run first:  sudo bash setup-server.sh" >&2; exit 1
fi

run_as_shop() {   # run a command as the shop user with the shop settings
  ( set -a; . "$ENV_FILE"; set +a; runuser -u saiboutique -- env SAI_DATA_DIR="$SAI_DATA_DIR" SAI_UPLOAD_DIR="$SAI_UPLOAD_DIR" "$@" )
}

healthy() {
  for _ in $(seq 1 20); do
    if curl -fsS --max-time 3 "$HEALTH" >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  return 1
}

swap_in() {       # $1 = new dir, $2 = live dir: keep the live one as .previous
  rm -rf "$2.previous"
  [ -d "$2" ] && mv "$2" "$2.previous"
  mv "$1" "$2"
}

rollback() {
  if [ ! -f "$APP_DIR.previous/app.py" ]; then
    echo "There is no earlier version to go back to (this is the first install). Nothing was changed." >&2
    return 1
  fi
  local ok=1
  for d in "$SITE_DIR" "$APP_DIR"; do
    if [ -d "$d.previous" ]; then
      rm -rf "$d.failed"; [ -d "$d" ] && mv "$d" "$d.failed"
      mv "$d.previous" "$d"
    else
      ok=0
    fi
  done
  [ "$ok" = 1 ] || echo "Note: no previous version was found for part of the site." >&2
  systemctl restart saiboutique || true
  if healthy; then echo "Rolled back to the previous version."; else echo "Rolled back, but the shop server is still not answering. Check: sudo journalctl -u saiboutique -n 50" >&2; exit 1; fi
}

if [ "${1:-}" = "--rollback" ]; then rollback; exit 0; fi

ZIP="${1:-saiboutique-site.zip}"
if [ ! -f "$ZIP" ]; then
  echo "Zip file not found: $ZIP" >&2; exit 1
fi

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

echo "==> Unpacking $ZIP"
unzip -q "$ZIP" -d "$WORK/x"
SRC="$WORK/x"
# Allow zips made from the folder itself (with everything inside one top folder)
if [ ! -f "$SRC/index.html" ]; then
  SRC="$(find "$WORK/x" -mindepth 2 -maxdepth 2 -name index.html -printf '%h\n' | head -1)"
  if [ -z "$SRC" ]; then echo "No index.html found in $ZIP. Is this the right zip?" >&2; exit 1; fi
fi
if [ ! -f "$SRC/server/app.py" ]; then
  echo "This zip has no server/ folder (shop server). Use the full saiboutique-site.zip." >&2; exit 1
fi

echo "==> Preparing the website"
NEW_SITE="$SITE_DIR.new"
rm -rf "$NEW_SITE"; mkdir -p "$NEW_SITE"
cp -a "$SRC/." "$NEW_SITE/"
# Never publish server code, scripts, notes or hidden files
rm -rf "$NEW_SITE/server" "$NEW_SITE/deploy" "$NEW_SITE/README.md" "$NEW_SITE"/.[!.]* 2>/dev/null || true
chown -R www-data:www-data "$NEW_SITE"
find "$NEW_SITE" -type d -exec chmod 755 {} +
find "$NEW_SITE" -type f -exec chmod 644 {} +

echo "==> Preparing the shop server"
NEW_APP="$APP_DIR.new"
rm -rf "$NEW_APP"; mkdir -p "$NEW_APP"
cp -a "$SRC/server/." "$NEW_APP/"
rm -rf "$NEW_APP/data" "$NEW_APP/tests" "$NEW_APP/.pytest_cache" "$NEW_APP"/.[!.]* 2>/dev/null || true
find "$NEW_APP" -name __pycache__ -type d -prune -exec rm -rf {} +
chown -R root:root "$NEW_APP"
find "$NEW_APP" -type d -exec chmod 755 {} +
find "$NEW_APP" -type f -exec chmod 644 {} +

echo "==> Installing Python packages"
"$VENV/bin/pip" install -q -r "$NEW_APP/requirements.txt"

echo "==> Backing up the shop data before updating"
/usr/local/bin/saiboutique-backup || echo "Warning: backup failed, continuing." >&2

echo "==> Switching to the new version"
swap_in "$NEW_SITE" "$SITE_DIR"
swap_in "$NEW_APP" "$APP_DIR"

echo "==> Updating the database"
if ! run_as_shop "$VENV/bin/python" "$APP_DIR/admin_cli.py" migrate; then
  echo "Database update failed. Going back to the previous version." >&2
  rollback; exit 1
fi

echo "==> Restarting the shop server"
systemctl restart saiboutique
if ! healthy; then
  echo "The new version did not start. Going back to the previous version." >&2
  echo "Details: sudo journalctl -u saiboutique -n 50" >&2
  rollback; exit 1
fi

echo
echo "Website and shop updated. The previous version is kept (undo: sudo bash deploy.sh --rollback)."
if run_as_shop "$VENV/bin/python" "$APP_DIR/admin_cli.py" list-admins 2>/dev/null | grep -qi "no admin"; then
  echo
  echo "No admin login exists yet. Create the owner's login now:"
  echo "   sudo saiboutique-admin create-admin owner"
fi
