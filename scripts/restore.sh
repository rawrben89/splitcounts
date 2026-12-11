#!/bin/sh
# Restore SplitCount from a nightly backup.
#   scripts/restore.sh                 list available backups
#   scripts/restore.sh <backup-file>   restore that backup (the current database is kept as splitcount.db.before-restore)
set -eu
cd "$(dirname "$0")/.."
DIR="${BACKUP_PATH:-./backups}"
if [ $# -eq 0 ]; then
  echo "Available backups (newest first):"; ls -1t "$DIR"/splitcount-*.db 2>/dev/null | xargs -n1 basename || echo "  none yet"
  echo; echo "Usage: $0 <backup-file>"; exit 0
fi
FILE="$(basename "$1")"
[ -f "$DIR/$FILE" ] || { echo "Not found: $DIR/$FILE" >&2; exit 1; }
COMPOSE="docker compose -f docker-compose.yml"
[ -f docker-compose.tunnel.yml ] && COMPOSE="$COMPOSE -f docker-compose.tunnel.yml"
printf 'Restore %s? The app is stopped briefly and the current data is kept as splitcount.db.before-restore. [y/N] ' "$FILE"
read -r ok; [ "$ok" = y ] || [ "$ok" = Y ] || { echo "Cancelled."; exit 1; }
$COMPOSE stop app
docker run --rm -v splitcount_data:/data -v "$(cd "$DIR" && pwd)":/backups:ro alpine sh -c "
  set -e
  [ -f /data/splitcount.db ] && cp /data/splitcount.db /data/splitcount.db.before-restore
  cp /backups/$FILE /data/splitcount.db
  rm -f /data/splitcount.db-wal /data/splitcount.db-shm
  if [ -d /backups/receipts ]; then mkdir -p /data/receipts; cp -Rn /backups/receipts/. /data/receipts/; fi
  chown -R 1000:1000 /data"
$COMPOSE up -d
echo "Restored $FILE."
