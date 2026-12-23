# PostgreSQL databases and migrations

## Database ownership

The local Docker stack uses one PostgreSQL 16/pgvector server with separate databases:

| Database | Owner | Purpose |
|---|---|---|
| svet_ai_db | svet | REZO MARKET application data: catalog, Kaspi import batches, CMS, orders, CRM, analytics and settings |
| vendure_db | vendure | Vendure commerce data: products, variants, collections, customers, orders and assets |
| postgres | postgres | PostgreSQL bootstrap/maintenance database; it is not the REZO catalog database |

Do not query shop_products in postgres or vendure_db. The REZO application catalog table belongs to svet_ai_db.

## Automatic migration flow

The backend-svet service starts with:

    node src/migrate.js && node src/index.js

The SQL source files are mounted read-only from database/migrations into /app/migrations. The migration runner:

1. connects using DATABASE_URL;
2. serializes migration execution with a PostgreSQL advisory lock;
3. applies numbered SQL migrations in filename order, each in a transaction;
4. stores filenames and SHA-256 checksums in public.app_schema_migrations;
5. rejects edits to a migration that has already been applied;
6. verifies that the catalog/import tables exist before the backend starts.

The Compose URL is built from SVET_DB_USER, SVET_DB_PASSWORD and SVET_DB_NAME. Defaults are svet, svet and svet_ai_db. The Vendure service independently connects to vendure_db.

The backend /health/deep response includes database readiness, missing tables/columns, vector-extension status and applied migration count. Bootstrap fails when deep health is not successful.

## Safe local update

From the repository root in PowerShell:

    git switch fix/catalog-db-migrations-and-vendure-sync
    git pull --ff-only origin fix/catalog-db-migrations-and-vendure-sync
    docker compose -f infra/docker-compose.yml --env-file infra/.env up -d --build backend-svet
    docker compose -f infra/docker-compose.yml --env-file infra/.env logs --tail=120 backend-svet

The migration process is automatic on backend startup. It does not delete the PostgreSQL volume and does not drop existing tables. Do not use docker compose down -v as part of a normal update.

## Read-only verification

Run:

    powershell -ExecutionPolicy Bypass -File infra/verify-database.ps1

Or query the application catalog directly:

    docker exec rezomarket-postgres psql -X -U svet -d svet_ai_db -P pager=off -c "SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE is_active) AS active, COUNT(*) FILTER (WHERE is_demo = false AND is_active AND publication_status = 'published') AS published_real FROM public.shop_products;"

## Credentials

Local credentials belong in the ignored infra/.env file. Never commit infra/.env, production credentials, or database URLs containing passwords. Keep URL-embedded passwords URL-safe or URL-encode reserved characters.
