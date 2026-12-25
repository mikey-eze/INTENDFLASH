#!/bin/sh
# Run under the service identity with a private backup destination on encrypted storage.
set -eu
umask 077
cd "$(dirname "$0")/.."
: "${DATA_DIR:=/var/lib/intendflash}"
: "${BACKUP_DIR:=/var/backups/intendflash}"
export DATA_DIR
test -f "$DATA_DIR/campus.sqlite"
test -d "$BACKUP_DIR"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
stage=$(mktemp -d "$BACKUP_DIR/.check.XXXXXXXX")
trap 'rm -f "$stage/campus.sqlite" "$stage/campus.sqlite-shm" "$stage/campus.sqlite-wal"; rmdir "$stage"' EXIT
node manage.js backup "$stage/campus.sqlite"
DATA_DIR="$stage" node manage.js verify
# An exclusive hard link on this volume prevents replacing an existing backup.
ln "$stage/campus.sqlite" "$BACKUP_DIR/$stamp.sqlite"
printf 'Verified snapshot %s.sqlite\n' "$stamp"
