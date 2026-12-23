# Repository audit and safe cleanup plan

Audit date: 2026-12-23  
Audited ref: `feature/rezo-kaspi-connector-p0` at `9db4973e6d940d0aca352d8ae8b615f5273c513d`  
Working branch: `chore/repo-cleanup`  
Safety snapshot: `backup-before-cleanup` (same commit as the audited ref)

## Scope and limitations

This is a read-only audit of the GitHub repository tree and remote branch history, followed by a narrowly scoped `.gitignore` improvement and this report. The local working tree, uncommitted files, local-only branches, local `.env` files, Docker volumes, and databases are not visible through the GitHub repository API and have not been inspected or changed.

No source directories, application files, SQL migrations, data files, secrets, or branches have been deleted. No database migration has been applied. No production deployment has been run.

## Current repository layout

- Storefront and admin UI: root `index.html`, `styles.css`, `script.js`, and `src/`.
- Express API, Telegram bot routes/services, shop domain, and Kaspi integration: `BOT TG/backend/`.
- PostgreSQL SQL migrations: `database/migrations/` (14 numbered SQL files, from `001` through `014`).
- Docker Compose, PostgreSQL init scripts, environment templates, and operational scripts: `infra/`.
- Vendure commerce service: `vendure-svet/`.
- RAG API and ingestion/query code: `rag/`.
- Documentation and architecture records: `docs/`.

The existing project is already a single Git repository with multiple cooperating services. A physical move into `apps/*` or `db/*` is not a safe first cleanup: Compose build contexts, Dockerfiles, shell scripts, GitHub Actions, import paths, and README instructions refer to the current paths. Preserve these paths until a separately tested migration is ready.

## Database and runtime findings

1. The current tree contains 14 SQL migration files, including:
   - `001_initial_commerce.sql`
   - `004_kaspi_catalog_import.sql`
   - `014_kaspi_resumable_import_jobs.sql`
2. The base migration defines `shop_categories`, `shop_products`, `sales_channels`, `product_channel_listings`, orders, selection requests, and analytics.
3. The Kaspi migrations define catalog import batches/rows, category mappings, source observations, and resumable import jobs.
4. `infra/docker-compose.yml` mounts `infra/postgres/initdb` into PostgreSQL's init directory, but does not mount `database/migrations` at the `/migrations` path expected by `02-apply-shop-migrations.sh`.
5. `02-apply-shop-migrations.sh` explicitly skips migrations unless `APPLY_SHOP_MIGRATIONS=true`; it also requires numbered files under `/migrations`. The current Compose file does not set that opt-in or provide the expected mount.
6. PostgreSQL init scripts run only when the data directory is first initialized. They are not a safe upgrade mechanism for an already-created volume.
7. The backend uses direct `pg` access for shop/catalog code. Prisma schema contains a separate subset of models; do not assume `prisma db push` creates the shop/Kaspi schema.

**Recommended follow-up:** add a versioned migration runner with a migration ledger, explicit DB target, advisory lock, checksum tracking, and a documented opt-in command. It must support both fresh and existing local databases. Test all 14 migrations against a disposable empty PostgreSQL database before enabling it in the normal development workflow. Do not automatically apply migrations to existing volumes or production.

## Environment and secrets

- Environment templates exist at `infra/.env.example`, `infra/.env.integration.example`, `infra/.env.production.example`, `BOT TG/backend/.env.example`, and `vendure-svet/.env.example`.
- Real environment files are ignored in several project locations.
- Keep all real local `.env` files untouched and untracked.
- Before any further config cleanup, reconcile variable names across Compose, backend, Vendure, RAG, and scripts. Do not copy real values into templates.
- Kaspi merchant/city defaults and ownership guards require a separate code audit; do not remove strict merchant ownership checks.

## Remote branch inventory compared with `main`

Counts below are GitHub compare results for each remote branch against `main` at audit time. “Ahead” means commits unique to that branch; “behind” means commits on `main` not present on that branch.

| Branch | Ahead | Behind | Decision |
|---|---:|---:|---|
| `main` | 0 | 0 | Preserve |
| `feature/rezo-kaspi-connector-p0` | 159 | 29 | Active baseline; preserve |
| `feature/kaspi-single-product-pipeline` | 128 | 0 | Valuable Kaspi history; compare/cherry-pick selectively |
| `feat/p0-frontend-quality-100` | 191 | 29 | Preserve; review unique frontend/QA work |
| `feat/p0-database-integrity-100` | 118 | 29 | Preserve; review DB integrity work |
| `chore/p0-remove-shadowed-order-routes` | 93 | 29 | Preserve pending route/test review |
| `chore/p0-cors-and-router-hardening` | 70 | 29 | Preserve pending security/test review |
| `feature/admin-p0-1-persistence` | 68 | 29 | Preserve pending feature review |
| `feature/admin-cms-p0-adapted` | 51 | 29 | Preserve pending feature review |
| `feature/android-offline-apk` | 31 | 29 | Preserve pending product decision |
| `feature/import-kaspi-catalog-dec19` | 20 | 29 | Preserve pending Kaspi diff review |
| `fix/full-ui-ux-audit` | 18 | 29 | Preserve pending UI diff review |
| `fix/admin-auth-login-devmode-fullscreen` | 12 | 29 | Preserve pending auth/UI review |
| `feature/admin-dev-mode-safe` | 8 | 30 | Preserve pending auth review |
| `feature/mobile-preview-banner-p5-qa` | 6 | 34 | Preserve pending UI review |
| `feature/form-validation-city-autocomplete` | 5 | 35 | Preserve pending UI review |
| `feature/selection-form-conversion` | 5 | 36 | Preserve pending UI review |
| `fix/ui-responsive-product-cards` | 5 | 29 | Preserve pending UI review |
| `chore/project-structure-p0-roadmap` | 5 | 9 | Preserve; contains project governance docs |
| `feature/admin-mobile-workspace` | 4 | 30 | Preserve pending UI review |
| `rezo-market` | 4 | 206 | Preserve pending review |
| `feature/static-sitemap-page` | 2 | 31 | Preserve pending UI review |
| `archive/mir-salnikov` | 1 | 406 | Protected archive; do not touch |
| `archive/pre-main-reset-2026-12-19` | 1 | 459 | Recovery archive; preserve |
| `feature/demo-catalog-products-land` | 3 | 29 | Preserve pending content review |
| `feature/responsive-storefront-polish` | 1 | 37 | Preserve pending UI review |
| `qa/p2-p3-virtual-journey` | 0 | 45 | Candidate for archival/deletion review only |
| `vercel-migration` | 0 | 406 | Candidate for archival/deletion review only |

Two working branches were created during this audit:
- `backup-before-cleanup` — immutable recovery reference for the audited commit.
- `chore/repo-cleanup` — isolated branch for safe cleanup changes.

**No remote branch is deleted by this audit.** Branches with unique commits must be reviewed or merged/cherry-picked before removal. The two fully-behind branches are candidates only; remote deletion requires explicit approval.

## File cleanup decisions

### Safe housekeeping applied

- Expanded root `.gitignore` for common build outputs, test reports, caches, logs, temporary files, and database dump artifacts.
- Kept SQL migration source files trackable.
- Added exceptions for `.env.example` templates.
- Ignore rules do not remove files already tracked by Git.

### Preserve until proven unused

- `vendure-svet/src/seed/salniki-products.json`: data file associated with the separately protected “Мир Сальников” context; do not delete.
- `BOT TG/backend/src/test-send.js`: sends a real Telegram notification; treat as an operational test utility, not disposable test data.
- Kaspi scripts under `BOT TG/backend/scripts/`: bounded dry-run, parser, product-detail, live-sample, and smoke probes; retain until their CI/workflow references are checked.
- `database/migrations/`: source-of-truth schema history; do not consolidate/delete based only on filename similarity.
- `quick-start.sh`, Compose files, Dockerfiles, and init scripts: referenced by documented run/deploy workflows; preserve while paths are reconciled.
- `docs/`: may contain historical decisions and operating constraints; archive selectively rather than bulk-delete.

## Recommended consolidation sequence

1. Confirm the local Git status and create a local backup ref for uncommitted work (the remote backup branch cannot preserve uncommitted local changes).
2. Keep the current physical layout for the first cleanup pass; add clear ownership docs rather than moving live code.
3. Compare the unique commits in all feature branches and selectively integrate verified changes into a new integration branch.
4. Build a tested migration runner and prove all SQL migrations apply in order to a disposable clean PostgreSQL database.
5. Reconcile Compose environment variables and health checks; test fresh setup without touching existing volumes.
6. Run backend unit tests, integration tests against isolated services, frontend checks, container builds, and a manual storefront/admin/Telegram smoke test with Telegram side effects disabled by default.
7. Only after successful acceptance, propose a pull request into `main`.
8. After merge and a retention period, request approval before deleting any remote branches.

## Validation status

- GitHub tree and remote branch comparisons: completed.
- Remote backup branch: created.
- Isolated cleanup branch: created.
- Safe `.gitignore` update: committed on `chore/repo-cleanup`.
- Source-code moves/deletions: not performed.
- Migration runner / SQL application: not performed.
- Build, unit, integration, browser, Telegram, and Docker runtime checks: not performed in this GitHub-only audit.
- Local working tree and local-only branches: not inspected.
