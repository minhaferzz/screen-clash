#!/bin/sh
# Make sure the app can write to its data folder, then run as the unprivileged app user.
# A host folder Docker created (or one from another app) usually belongs to root or to
# Unraid's nobody:users. If anything in it isn't the app user's (the folder, the database,
# its -wal/-shm files, backups/), the whole folder is handed to the app user.
set -e
if [ "$(id -u)" = "0" ]; then
  data_dir="$(dirname "${DATABASE_PATH:-/data/screen-clash.db}")"
  mkdir -p "$data_dir"
  if [ -n "$(find "$data_dir" ! -user app -print 2>/dev/null | head -n 1)" ]; then
    chown -R app:app "$data_dir"
  fi
  if [ -n "$BACKUP_DIR" ] && [ -d "$BACKUP_DIR" ] && [ -n "$(find "$BACKUP_DIR" ! -user app -print 2>/dev/null | head -n 1)" ]; then
    chown -R app:app "$BACKUP_DIR"
  fi
  exec su-exec app "$@"
fi
exec "$@"
