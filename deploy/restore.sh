#!/bin/bash
# Restore a Screen Clash backup made by deploy/backup.sh.
#
#   ./restore.sh /mnt/user/backups/screen-clash/screen-clash-20270101-043000.dump
#
# REPLACES everything in the database with the backup's contents. Stops the app while
# restoring and starts it again afterwards. Asks before doing anything.
set -euo pipefail

dump="${1:-}"
PROJECT="${COMPOSE_PROJECT:-screen-clash}"
# Installed from the Unraid templates instead of Compose: the containers' names.
DB_CONTAINER="${DB_CONTAINER:-screen-clash-db}"
APP_CONTAINER="${APP_CONTAINER:-screen-clash}"

if [ -z "$dump" ] || [ ! -f "$dump" ]; then
  echo "usage: $0 <backup.dump>" >&2
  exit 1
fi

# By Compose labels first, then by container name (the Unraid templates).
find_container() {
  local id
  id=$(docker ps -aq \
    --filter "label=com.docker.compose.project=${PROJECT}" \
    --filter "label=com.docker.compose.service=$1")
  [ -n "$id" ] || id=$(docker ps -aq --filter "name=^/$2\$")
  echo "$id"
}
db=$(find_container db "$DB_CONTAINER")
app=$(find_container app "$APP_CONTAINER")
if [ -z "$db" ]; then
  echo "error: no db container (compose project '${PROJECT}' or container '${DB_CONTAINER}')" >&2
  exit 1
fi

echo "This replaces ALL Screen Clash data with: $dump"
read -r -p "Type RESTORE to continue: " answer
[ "$answer" = "RESTORE" ] || { echo "Cancelled."; exit 1; }

if [ -n "$app" ]; then
  echo "Stopping app…"
  docker stop "$app" >/dev/null
fi
restart_app() {
  if [ -n "$app" ]; then
    docker start "$app" >/dev/null && echo "App started."
  fi
}
trap restart_app EXIT

docker start "$db" >/dev/null
echo "Restoring…"
docker exec -i "$db" pg_restore -U movienight -d movienight \
  --clean --if-exists --no-owner --single-transaction <"$dump"
echo "Restore complete."
