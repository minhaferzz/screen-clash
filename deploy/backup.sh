#!/bin/bash
# Nightly Postgres backup for Screen Clash.
#
# Unraid: Settings → User Scripts → Add New Script → paste this file → schedule "Daily"
# (or a custom cron like "30 4 * * *"). Anywhere else: run it from cron.
#
# Writes compressed custom-format dumps (restore with deploy/restore.sh) and
# deletes ones older than KEEP_DAYS. Exits non-zero on any failure, so User Scripts
# and cron show it as failed.
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/mnt/user/backups/screen-clash}"
KEEP_DAYS="${KEEP_DAYS:-30}"
PROJECT="${COMPOSE_PROJECT:-screen-clash}"
# Installed from the Unraid templates instead of Compose: the database container's name.
DB_CONTAINER="${DB_CONTAINER:-screen-clash-db}"

db=$(docker ps -q \
  --filter "label=com.docker.compose.project=${PROJECT}" \
  --filter "label=com.docker.compose.service=db")
[ -n "$db" ] || db=$(docker ps -q --filter "name=^/${DB_CONTAINER}\$")
if [ -z "$db" ]; then
  echo "error: no running db container (compose project '${PROJECT}' or container '${DB_CONTAINER}')" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
stamp=$(date +%Y%m%d-%H%M%S)
out="${BACKUP_DIR}/screen-clash-${stamp}.dump"
tmp="${out}.partial"
trap 'rm -f "$tmp"' EXIT

echo "Backing up to ${out}"
docker exec "$db" pg_dump -U movienight -d movienight --format=custom --compress=9 >"$tmp"

# Make sure the dump is readable before trusting it.
if ! docker exec -i "$db" pg_restore --list >/dev/null <"$tmp"; then
  echo "error: backup file failed verification" >&2
  exit 1
fi

mv "$tmp" "$out"
trap - EXIT
echo "Done: $(du -h "$out" | cut -f1)"

# Prune old backups (only files this script made).
find "$BACKUP_DIR" -maxdepth 1 -name 'screen-clash-*.dump' -type f -mtime "+${KEEP_DAYS}" -print -delete
