#!/usr/bin/env bash
set -euo pipefail

# Apply application SQL migrations only when an explicitly disposable stack opts in.
# The normal development compose leaves APPLY_SHOP_MIGRATIONS unset and is unchanged.
if [[ "${APPLY_SHOP_MIGRATIONS:-false}" != "true" ]]; then
  echo "Skipping REZO MARKET application migrations (APPLY_SHOP_MIGRATIONS is not true)."
  exit 0
fi

: "${POSTGRES_USER:=postgres}"
: "${SVET_DB_NAME:=svet_ai_db}"
: "${SVET_DB_USER:=svet}"

if [[ ! -d /migrations ]]; then
  echo "Migration directory /migrations is not mounted." >&2
  exit 1
fi

shopt -s nullglob
migration_files=(/migrations/[0-9][0-9][0-9]_*.sql)
if [[ ${#migration_files[@]} -eq 0 ]]; then
  echo "No numbered SQL migrations found in /migrations." >&2
  exit 1
fi

for migration in "${migration_files[@]}"; do
  echo "Applying isolated migration: $(basename "$migration")"
  psql --username "$SVET_DB_USER" --dbname "$SVET_DB_NAME" -v ON_ERROR_STOP=1 --file "$migration"
done
