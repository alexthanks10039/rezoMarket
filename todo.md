# TODO — REZO MARKET

Last reviewed: 2026-12-26  
Execution order: complete P0 baseline before broad feature consolidation. Do not mark an item done without a commit or test evidence.

## P0 — establish a reliable, reproducible baseline

- [ ] Record exact main head SHA and confirm backup branch remains available.
- [x] Create dated backup branch from main: `backup/rezo-market-main-2026-12-26`.
- [x] Add initial project working documents on backup branch.
- [ ] Reconcile `PROJECT_ANALYSIS.md`, `docs/architecture-current.md`, README and source so there is one accurate current architecture description.
- [ ] Trace backend startup and determine exactly how migrations 001–013 are applied on main.
- [ ] Compare main with `fix/catalog-db-migrations-and-vendure-sync`; review migration runner, health checks, pool settings, sync and tests file by file.
- [ ] Verify actual PostgreSQL targets: Vendure DB vs Svet/shop DB; document database names, owners and migration directories.
- [ ] Run clean bootstrap against a disposable empty PostgreSQL volume/database.
- [ ] Run upgrade path against a disposable database containing the previous migration state.
- [ ] Assert all required tables, columns, PK/FK/UNIQUE/CHECK constraints, indexes, extensions and migration checksums.
- [ ] Fix catalog provider mismatch (documented expected `opensearch`, actual `neon`) and rerun complete isolated commerce E2E.
- [ ] Run Compose config validation and clean stack startup; capture container health and logs.
- [ ] Run backend unit and integration tests; make critical DB tests fail rather than silently skip when configuration is missing.
- [ ] Confirm storefront, backend, Vendure, OpenSearch, Redis and RAG health separately.
- [ ] Confirm RAG collection exists, embedding dimension matches model, and retrieval returns grounded results.
- [ ] Verify currency/minor-unit conversion end-to-end using known KZT values.
- [ ] Import a small permitted Kaspi fixture in preview mode; test duplicate, invalid row, unmapped category, price/stock and repeat import.
- [ ] Test Windows launcher actions on Windows: install/clone, env template creation, update with clean tree, update blocked with dirty tree, start, restart, stop and status. Verify volumes remain intact.

## P1 — select and consolidate feature branches

- [ ] Build a branch-to-feature matrix with branch SHA, ahead/behind counts, changed files, tests and dependencies.
- [ ] Review `feat/p0-database-integrity-100` (diverged; 118 ahead / 41 behind at review) for useful DB checks and workflow changes; do not merge wholesale.
- [ ] Review `feature/admin-p0-1-persistence` (diverged; 68 ahead / 41 behind) for persistence and admin work.
- [ ] Review `feature/import-kaspi-catalog-dec19` (diverged; 20 ahead / 41 behind).
- [ ] Compare `feature/kaspi-xml-import-p0` (diverged; 42 ahead / 41 behind) with main's CSV/JSON batch importer.
- [ ] Compare `feature/kaspi-single-product-pipeline` and `feature/rezo-kaspi-connector-p0` (both diverged; 128/130 ahead and 12 behind) and identify overlapping parser/probe implementations.
- [ ] Review `feature/launcher-hard-reset-kaspi-updater` (11 ahead / 0 behind; five files) and merge only after Windows tests.
- [ ] Review `feature/windows-launcher` (diverged; 11 ahead / 1 behind) against the launcher currently in main.
- [ ] Review `fix/catalog-search-provider-routing` (diverged; 3 ahead / 12 behind) for the provider mismatch fix.
- [ ] Create a dedicated integration branch from current main; cherry-pick or manually port only approved changes.
- [ ] Open PR into main with conflict review, test matrix, migration notes and rollback procedure.

## P2 — reliability and product completeness

- [ ] Expand test coverage for all backend routes and shop services.
- [ ] Add API contract tests for storefront ↔ backend ↔ Vendure.
- [ ] Add import fixtures and parser tests for every officially supported format.
- [ ] Add browser E2E for browse, search, cart, checkout, selection request, customer account, admin/CMS and Telegram outbox.
- [ ] Add CI migration bootstrap/upgrade checks and schema drift detection.
- [ ] Add observability for DB pool errors, migration status, OpenSearch indexing, webhook delivery and outbox retries.
- [ ] Make health endpoints distinguish liveness, readiness and dependency/index readiness.
- [ ] Document local setup for Windows PowerShell/Docker Desktop and Bash/WSL separately.
- [ ] Ensure production configuration rejects development defaults and disabled/unsafe authentication modes.

## P3 — cleanup after stable baseline

- [ ] Archive obsolete branches only after a written decision; preserve history and recovery references.
- [ ] Remove stale documentation only after replacement docs are reviewed.
- [ ] Consolidate duplicated scripts and importers after behavior is covered by tests.
- [ ] Review dependency versions, lockfiles and security advisories.
