#!/bin/bash
# Restore one of Screen Clash's own backups (it makes one a day in data/backups).
#
#   ./restore.sh /mnt/user/appdata/screen-clash/data/backups/screen-clash-2027-01-01.db
#
# REPLACES the current database with the backup. The current one is kept next to it as
# screen-clash.db.before-restore-<time>. Stops the app while restoring and starts it again
# afterwards. Asks before doing anything.
set -euo pipefail

backup="${1:-}"
PROJECT="${COMPOSE_PROJECT:-screen-clash}"
# Installed from the Unraid template instead of Compose: the container's name.
APP_CONTAINER="${APP_CONTAINER:-}"

if [ -z "$backup" ] || [ ! -f "$backup" ]; then
  echo "usage: $0 <backup.db>" >&2
  exit 1
fi

# By Compose label first, then by container name (the Unraid template).
app=$(docker ps -aq \
  --filter "label=com.docker.compose.project=${PROJECT}" \
  --filter "label=com.docker.compose.service=app")
if [ -z "$app" ]; then
  if [ -n "$APP_CONTAINER" ]; then
    app=$(docker ps -aq --filter "name=^/${APP_CONTAINER}\$")
  else
    app=$(docker ps -aq --filter "name=^/ScreenClash\$")
    [ -n "$app" ] || app=$(docker ps -aq --filter "name=^/screen-clash\$")
  fi
fi
if [ -z "$app" ]; then
  echo "error: no app container (compose project '${PROJECT}' or container '${APP_CONTAINER:-ScreenClash/screen-clash}')" >&2
  exit 1
fi

# The data folder is whatever the container has mapped to /data.
data=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Source}}{{end}}{{end}}' "$app")
if [ -z "$data" ]; then
  echo "error: the app container has no /data folder mapped" >&2
  exit 1
fi
db="${data}/screen-clash.db"

echo "This replaces ALL Screen Clash data in ${db} with: ${backup}"
read -r -p "Type RESTORE to continue: " answer
[ "$answer" = "RESTORE" ] || { echo "Cancelled."; exit 1; }

echo "Stopping app…"
docker stop "$app" >/dev/null
trap 'docker start "$app" >/dev/null && echo "App started."' EXIT

if [ -f "$db" ]; then
  kept="${db}.before-restore-$(date +%Y%m%d-%H%M%S)"
  owner=$(stat -c '%u:%g' "$db")
  mv "$db" "$kept"
  echo "Current database kept as ${kept}"
fi
# Leftovers from the old database's write-ahead log must not be applied to the backup.
rm -f "${db}-wal" "${db}-shm"
cp "$backup" "$db"
[ -n "${owner:-}" ] && chown "$owner" "$db"
echo "Restore complete."
