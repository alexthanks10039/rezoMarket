#!/usr/bin/env bash
set -euo pipefail

# Apply numbered application migrations only when an explicitly disposable stack opts in.
# Each migration and its checksum ledger entry commit atomically. A session advisory lock
# prevents two application instances from racing the same migration set.
if [[ "${APPLY_SHOP_MIGRATIONS:-false}" != "true" ]]; then
  echo "Skipping REZO MARKET application migrations (APPLY_SHOP_MIGRATIONS is not true)."
  exit 0
fi

: "${POSTGRES_USER:=postgres}"
: "${SVET_DB_NAME:=svet_ai_db}"
: "${SVET_DB_USER:=svet}"
: "${SHOP_MIGRATIONS_DIR:=/migrations}"

if [[ ! -d "$SHOP_MIGRATIONS_DIR" ]]; then
  echo "Migration directory $SHOP_MIGRATIONS_DIR does not exist." >&2
  exit 1
fi

psql --username "$SVET_DB_USER" --dbname "$SVET_DB_NAME" -v ON_ERROR_STOP=1 <<'SQL'
CREATE TABLE IF NOT EXISTS public.shop_schema_migrations (
  name text PRIMARY KEY,
  checksum text NOT NULL CHECK (length(checksum) = 64 AND checksum !~ '[^a-f0-9]'),
  applied_at timestamptz NOT NULL DEFAULT now()
);
SQL

shopt -s nullglob
migration_files=("$SHOP_MIGRATIONS_DIR"/[0-9][0-9][0-9]_*.sql)
if [[ ${#migration_files[@]} -eq 0 ]]; then
  echo "No numbered SQL migrations found in $SHOP_MIGRATIONS_DIR." >&2
  exit 1
fi

runner_file="$(mktemp)"
trap 'rm -f "$runner_file"' EXIT

for migration in "${migration_files[@]}"; do
  name="$(basename "$migration")"
  checksum="$(sha256sum "$migration" | awk '{print $1}')"

  cat > "$runner_file" <<SQL
\\set ON_ERROR_STOP on
SELECT pg_advisory_lock(hashtext('rezo_market_shop_schema_migrations'));
SELECT EXISTS (
  SELECT 1 FROM public.shop_schema_migrations WHERE name = :'migration_name'
) AS migration_exists \\gset
\\if :migration_exists
  SELECT rtrim(checksum) AS existing_checksum
  FROM public.shop_schema_migrations
  WHERE name = :'migration_name' \\gset
  SELECT (:'existing_checksum' = :'migration_checksum') AS checksum_matches \\gset
  \\if :checksum_matches
    \\echo "Skipping already applied migration: $name"
  \\else
    \\echo "Checksum mismatch for applied migration: $name"
    \\quit 1
  \\endif
\\else
  BEGIN;
  \\i '$migration'
  INSERT INTO public.shop_schema_migrations(name, checksum)
  VALUES (:'migration_name', :'migration_checksum');
  COMMIT;
  \\echo "Applied migration: $name"
\\endif
SELECT pg_advisory_unlock(hashtext('rezo_market_shop_schema_migrations'));
SQL

  psql --username "$SVET_DB_USER" --dbname "$SVET_DB_NAME" \
    -v ON_ERROR_STOP=1 \
    -v migration_name="$name" \
    -v migration_checksum="$checksum" \
    --file "$runner_file"
done

echo "REZO MARKET schema is up to date (${#migration_files[@]} numbered migrations checked)."
),
  applied_at timestamptz NOT NULL DEFAULT now()
);
SQL

shopt -s nullglob
migration_files=("$SHOP_MIGRATIONS_DIR"/[0-9][0-9][0-9]_*.sql)
if [[ ${#migration_files[@]} -eq 0 ]]; then
  echo "No numbered SQL migrations found in $SHOP_MIGRATIONS_DIR." >&2
  exit 1
fi

runner_file="$(mktemp)"
trap 'rm -f "$runner_file"' EXIT

for migration in "${migration_files[@]}"; do
  name="$(basename "$migration")"
  checksum="$(sha256sum "$migration" | awk '{print $1}')"

  cat > "$runner_file" <<SQL
\\set ON_ERROR_STOP on
SELECT pg_advisory_lock(hashtext('rezo_market_shop_schema_migrations'));
SELECT checksum AS existing_checksum
FROM public.shop_schema_migrations
WHERE name = :'migration_name' \\gset
\\if :{?existing_checksum}
  SELECT (:'existing_checksum' = :'migration_checksum') AS checksum_matches \\gset
  \\if :checksum_matches
    \\echo "Skipping already applied migration: $name"
  \\else
    \\echo "Checksum mismatch for applied migration: $name"
    \\quit 1
  \\endif
\\else
  BEGIN;
  \\i '$migration'
  INSERT INTO public.shop_schema_migrations(name, checksum)
  VALUES (:'migration_name', :'migration_checksum');
  COMMIT;
  \\echo "Applied migration: $name"
\\endif
SELECT pg_advisory_unlock(hashtext('rezo_market_shop_schema_migrations'));
SQL

  psql --username "$SVET_DB_USER" --dbname "$SVET_DB_NAME" \
    -v ON_ERROR_STOP=1 \
    -v migration_name="$name" \
    -v migration_checksum="$checksum" \
    --file "$runner_file"
done

echo "REZO MARKET schema is up to date (${#migration_files[@]} numbered migrations checked)."
