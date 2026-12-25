# GOTCHAS — REZO MARKET

Last reviewed: 2026-12-26  
Review target: `main` snapshot copied to `backup/rezo-market-main-2026-12-26`.  
Rule: source-code observations are not runtime proof. Keep **verified in source**, **reported by CI**, and **runtime-tested** separate.

## 1. Repository identity and sources of truth

- Canonical product branch is `main` (see `README.md` and `docs/branching-and-release.md`).
- The dated backup branch was created from the current `main` head. The five documentation files are the only changes currently ahead of `main` on this backup branch.
- Do not treat the newest-looking branch as the newest product baseline. Compare it with `main` first.
- `PROJECT_ANALYSIS.md` and `docs/architecture-current.md` contain older descriptions that conflict with the newer README and source. In particular, they describe in-memory catalog/orders and claim Prisma/Vendure are not connected. Re-check those statements before relying on them.
- Current architecture must be derived from the code in the target commit, not from stale documents or a branch name.

## 2. Database architecture

- The stack uses PostgreSQL (image `pgvector/pgvector:pg16`). Compose config creates a shared PostgreSQL service and passes separate database names/credentials for Vendure and the Svet backend.
- The backend runtime uses the `pg` package and a `Pool` in `BOT TG/backend/src/shop/db.js`. The presence of a Prisma schema and Prisma CLI scripts does **not** prove runtime code uses Prisma Client.
- SQL migrations are in `database/migrations/`. On `main`, the visible numbered set is `001` through `013`.
- On the reviewed `main` snapshot, `BOT TG/backend/src/migrate.js` was not found, although a migration runner exists on `fix/catalog-db-migrations-and-vendure-sync`. Do not assume the `main` migrations are automatically applied until the actual startup/entrypoint path is traced.
- A migration file existing in Git is not evidence that it ran against a database. Check the migration ledger and actual schema.
- Do not apply the shop migrations to the Vendure database by mistake. Confirm the effective `DATABASE_URL`, database name, schema, and container environment.
- Do not delete Docker volumes or run destructive reset commands to “fix” schema issues. Back up data first and use a disposable test database for bootstrap/upgrade tests.
- The migration files include demo/seed content in the early schema history. Keep demo records distinguishable from real catalog data.

## 3. Docker and configuration

- Compose file: `infra/docker-compose.yml`; env template: `infra/.env.example`.
- Host ports in the reviewed Compose file include PostgreSQL 5433, Redis 6380, OpenSearch 9201/9601, Vendure 3002, backend 3000, RAG 8010, and frontend 4173. Container-to-container connections use service names and container ports, not host-mapped ports.
- Compose health checks and `depends_on: condition: service_healthy` are part of startup behavior. A running container is not necessarily a healthy application.
- The example environment contains development defaults and placeholder credentials. Never reuse them in production.
- Check environment variables from inside the running container; a host `.env` file does not prove that a service received the intended values.
- Do not commit real `.env` files, API keys, Telegram tokens, database passwords, admin keys, or production credentials.

## 4. Catalog and Kaspi import

- The current `main` catalog import service is `BOT TG/backend/src/shop/catalog-import.service.js`. It normalizes rows, validates Kaspi URLs, title, category, price/currency, images, attributes and stock, and uses persistent import-batch tables.
- Import behavior is not interchangeable across branches. `feature/kaspi-single-product-pipeline` and `feature/rezo-kaspi-connector-p0` contain additional parser/probe/dry-run work; these branches are not automatically part of `main`.
- `feature/kaspi-xml-import-p0` contains a separate XML importer/test direction. Review its contract before merging it with the CSV/JSON batch importer.
- Do not identify products by title alone. Prefer a stable Kaspi external ID; retain canonical source URL and seller identity where available.
- Prices and availability are observations with timestamps, not timeless facts. Do not infer stock when the source does not provide it.
- Do not auto-delete products missing from one import run. Use a review state.
- Keep preview and validation separate from approval/persistence. Repeated imports must be idempotent.
- Do not bypass Kaspi login, anti-bot controls, CAPTCHA, or access restrictions. Use permitted exports or authorized source access.

## 5. Vendure, search and RAG

- Vendure is the commerce core and PostgreSQL is its persistent store. OpenSearch is a rebuildable search projection, not the source of truth for checkout price/order state.
- The Svet backend is the storefront API/integration facade. Storefront code must not connect directly to PostgreSQL, Redis, OpenSearch, or RAG.
- RAG uses the Python service under `rag/` and ChromaDB. A healthy HTTP endpoint does not prove that the knowledge collection exists or contains current data.
- The architecture notes record a historical embedding-dimension mismatch (Prisma vector(1536) versus a MiniLM model producing 384 dimensions). Re-check current model/config before changing vector schema.
- Currency/minor-unit handling has a documented historical discrepancy: an amount of 350 KZT was displayed as 3.50 in Vendure Admin UI. Verify the current conversion path before changing price calculations.

## 6. Launcher

- Windows launcher source is under `tools/windows-launcher/REZOMarketLauncher/`.
- Launcher README says updates use `git fetch` + `git pull --ff-only` and block updates when local modifications/untracked files exist.
- Launcher stop/restart must not delete volumes. Never add `docker compose down -v`, database reset, or automatic pruning to normal launcher actions.
- The separate `feature/launcher-hard-reset-kaspi-updater` branch is 11 commits ahead of `main` and changes five launcher/workflow files. It has not been merged into this backup snapshot.

## 7. Testing and acceptance

- On the documented promotion baseline, `syntax-and-compose` passed but `isolated-commerce-e2e` failed at catalog-provider selection (`neon` returned where `opensearch` was expected). Later checkout/account failures may be cascading.
- The current main backend test inventory visible in the repository is small: unit tests for admin auth and an integration commerce-flow suite. This is not comprehensive feature coverage.
- A green syntax check, a healthy container, or static GitHub Pages preview is not proof that the complete shop works end-to-end.
- GitHub Pages preview is static. Backend API, database writes, auth, Telegram delivery, checkout and payments are not connected there.

## 8. Safe change protocol

1. Record branch and commit SHA.
2. Read the current implementation and the relevant tests.
3. Check migrations and data ownership before editing persistence.
4. Make one cohesive change in a feature branch.
5. Run the narrow test, then the relevant integration/E2E checks.
6. Review the diff and update `bugs.md`, `todo.md`, and this file.
7. Merge only through review into `main`; never claim unrun checks passed.
