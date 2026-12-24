#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $0 <backup-file.sql.gz>"
  exit 1
fi

BACKUP_FILE="$1"
DB_NAME="${DB_NAME:-netsec_db}"
DB_USER="${DB_USER:-postgres}"

gunzip -c "${BACKUP_FILE}" | psql -U "${DB_USER}" -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" "${DB_NAME}"
echo "Restore completed from ${BACKUP_FILE}"
