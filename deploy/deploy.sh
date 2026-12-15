#!/usr/bin/env bash
# Publish (or update) the website from a zip file.
# Usage (on the server):
#   sudo bash deploy.sh saiboutique-site.zip
set -euo pipefail

ZIP="${1:-saiboutique-site.zip}"
SITE_DIR=/var/www/saiboutique
NEW="$SITE_DIR.new"
OLD="$SITE_DIR.previous"

if [ "$(id -u)" -ne 0 ]; then
  echo "Please run with sudo:  sudo bash deploy.sh $ZIP" >&2; exit 1
fi
if [ ! -f "$ZIP" ]; then
  echo "Zip file not found: $ZIP" >&2; exit 1
fi

echo "==> Unpacking $ZIP"
rm -rf "$NEW"
mkdir -p "$NEW"
unzip -q "$ZIP" -d "$NEW"

# Allow zips made from the folder itself (with everything inside one top folder)
if [ ! -f "$NEW/index.html" ]; then
  INNER="$(find "$NEW" -mindepth 2 -maxdepth 2 -name index.html -printf '%h\n' | head -1)"
  if [ -n "$INNER" ]; then
    mv "$INNER" "$NEW.tmp" && rm -rf "$NEW" && mv "$NEW.tmp" "$NEW"
  else
    rm -rf "$NEW"
    echo "No index.html found in $ZIP. Is this the right zip?" >&2; exit 1
  fi
fi

# Never publish scripts, notes or hidden files
rm -rf "$NEW/deploy" "$NEW/README.md" "$NEW"/.[!.]* 2>/dev/null || true

chown -R www-data:www-data "$NEW"
find "$NEW" -type d -exec chmod 755 {} +
find "$NEW" -type f -exec chmod 644 {} +

echo "==> Switching to the new version"
rm -rf "$OLD"
[ -d "$SITE_DIR" ] && mv "$SITE_DIR" "$OLD"
mv "$NEW" "$SITE_DIR"

echo "Website updated. The previous version is kept in $OLD"
echo "To undo:  sudo rm -rf $SITE_DIR && sudo mv $OLD $SITE_DIR"
