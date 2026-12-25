# STYLE GUIDE — REZO MARKET

Last reviewed: 2026-12-26  
This repository contains multiple runtimes. Follow the local package configuration first; this guide defines cross-project defaults.

## 1. General engineering rules

- Make small, cohesive, reviewable changes. Avoid broad refactors while fixing a specific defect.
- Inspect the current file, its callers, tests and API/data contracts before editing.
- Preserve existing public API behavior unless a versioned/explicit contract change is intended.
- Separate input parsing, normalization, validation, business rules, persistence and external I/O.
- Use stable identifiers. Do not use display names/titles as primary identity.
- Handle errors with context and actionable messages; do not swallow exceptions silently.
- Do not add duplicate services/routes for behavior that already has an owner.
- Do not claim code is tested, deployed or working unless the relevant check actually ran.

## 2. JavaScript / Node.js backend

- Backend package: `BOT TG/backend/`; ES modules are enabled with `"type": "module"`.
- Runtime target is Node.js 22.x at repository root.
- Use `import` / `export`; follow existing file naming and route/service separation.
- Prefer async/await and explicit error handling.
- Validate external inputs at the boundary: HTTP bodies, query params, webhook payloads, XML/CSV/JSON imports and environment variables.
- Keep route handlers thin; place domain logic in service modules.
- Use structured, consistent log prefixes for database, migrations, import and integrations.
- Avoid process-global mutable in-memory stores for data that must survive restarts.

## 3. PostgreSQL and SQL

- Shop SQL migration files live in `database/migrations/` and use ordered names such as `001_initial_commerce.sql`.
- Use PostgreSQL-compatible SQL and explicit types/defaults/nullability.
- Use parameterized queries through `pg`; never concatenate user-provided values into SQL.
- Wrap multi-step writes that must succeed or fail together in transactions.
- Use foreign keys, unique constraints and check constraints for invariants that must be enforced under concurrency.
- Add indexes for foreign-key joins and common filters/orderings; verify query plans for high-volume paths.
- Name tables/columns consistently with the existing snake_case schema.
- Treat migration files as append-only after shared application. Add a forward migration rather than editing an applied migration.
- Make migration execution serialized and auditable; record filename/checksum and fail if an applied migration's checksum changes.
- Test both empty-database bootstrap and upgrade from the previous schema.
- Never run destructive migrations against a production database during exploratory work.

## 4. Data ownership and integrations

- Vendure owns authoritative commerce entities and checkout/order state.
- PostgreSQL persists authoritative data; OpenSearch is a rebuildable search projection.
- Backend «Свет» owns the storefront API facade and integrations.
- RAG service owns document ingestion and retrieval.
- Storefront must not connect directly to DB/cache/search/RAG infrastructure.
- Validate price, stock, currency and order state with the authoritative service before checkout.
- Use signed webhook verification, idempotency keys and retry-safe outbox patterns for external events.

## 5. Catalog and Kaspi import

- Keep source identity and source observation metadata separate from the source-neutral product model.
- Pipeline stages should remain explicit: acquire → parse → normalize → validate → preview → approve → persist/sync.
- Preserve raw input or a reproducible fixture for debugging, subject to source terms and privacy requirements.
- Produce row-level errors/warnings with stable error codes.
- Do not publish invalid or unmapped rows silently.
- Do not create duplicates on repeated imports; do not delete products because one scan failed to find them.
- Keep source price/availability timestamps and never fabricate stock values.
- Normalize currency carefully; test locale formats such as spaces, commas and decimal separators.

## 6. Frontend

- The storefront uses a vanilla JavaScript SPA in root files and `src/`; preserve its existing module conventions.
- Keep API access in the API client layer; UI components should not embed persistence credentials or direct DB calls.
- Provide loading, empty, error and success states for asynchronous operations.
- Escape untrusted text before inserting it into HTML; avoid unsafe `innerHTML` with external data.
- Maintain responsive behavior, keyboard access, visible focus, semantic controls and reduced-motion support.
- Keep the static GitHub Pages preview clearly labelled as a demo without live backend features.

## 7. Vendure and Python RAG

- Vendure implementation lives in `vendure-svet/`; follow its TypeScript configuration and established Vendure patterns.
- Python RAG code lives in `rag/`; follow the package's pinned dependencies, formatting and typing conventions.
- Keep embedding model dimension, database vector dimension and index configuration in sync.
- Distinguish RAG API liveness from successful collection/index readiness.

## 8. Windows launcher and infrastructure

- Launcher source lives in `tools/windows-launcher/`; follow the existing .NET project target and C# conventions.
- Launcher actions must report errors and must not destroy volumes or overwrite existing secrets.
- Compose definitions and env templates live under `infra/`.
- Keep secrets in local env/secret stores, not tracked files.
- Use health checks for readiness and service DNS names for container-to-container calls.
- Do not make production behavior depend on development defaults.

## 9. Tests and CI

- Add a regression test for every fixed bug.
- Test normal, boundary, invalid, duplicate, retry and concurrent cases where relevant.
- Database tests must use disposable isolated databases/volumes and deterministic fixtures.
- A skipped test must be reported as skipped, not passed.
- Report exact commands, environment, commit SHA and results.
- Separate syntax/lint, unit, contract, integration, browser E2E and production smoke tests.

## 10. Git and documentation

- Branch from current `main`; use focused feature branches and pull requests.
- Use imperative, scoped commit messages (for example: `fix: make Kaspi import idempotent`).
- Review the full diff before committing. Do not include secrets, local env files, generated artifacts or unrelated formatting.
- Update relevant docs and TODO/BUGS when behavior, architecture or known risks change.
- Preserve dated backup and archive branches unless there is an explicit cleanup decision.
