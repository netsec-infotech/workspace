#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
DB_NAME="${DB_NAME:-netsec_db}"
DB_USER="${DB_USER:-postgres}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/${DB_NAME}_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"
pg_dump -U "${DB_USER}" -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" "${DB_NAME}" | gzip > "${OUT_FILE}"
echo "Backup created: ${OUT_FILE}"
