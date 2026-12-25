# PROJECT DECISIONS — REZO MARKET

Last reviewed: 2026-12-26  
This file records decisions already supported by repository documentation or explicitly adopted for the consolidation work. Proposed decisions are labelled **Proposed** until accepted.

## D-001 — canonical branch
- **Decision:** `main` is the canonical source of truth.
- **Evidence:** `README.md`, `docs/branching-and-release.md`.
- **Rule:** create feature branches from current main; integrate through review; do not use branch recency as proof of product completeness.

## D-002 — preserve a dated backup before consolidation
- **Decision:** keep `backup/rezo-market-main-2026-12-26` as the safety snapshot for this consolidation cycle.
- **Evidence:** branch created from main head `fd9b3033808739f47089c73362e757d298858717`; comparison shows backup is 5 commits ahead, 0 behind, with only the five project documentation files added.
- **Rule:** do not rewrite or delete this backup during routine work. It is a rollback reference, not a certified runnable release.

## D-003 — commerce data ownership
- **Decision:** Vendure owns commerce-core entities and authoritative checkout state; PostgreSQL is its persistent database.
- **Evidence:** README and current architecture intent.
- **Rule:** storefront must not calculate authoritative final prices or directly write commerce records. Backend obtains quote/order state through Vendure APIs and synchronizes through signed webhooks.

## D-004 — backend «Свет» is the integration/API facade
- **Decision:** Express backend under `BOT TG/backend/` exposes the storefront API and coordinates Telegram, analytics, search, sync and other integrations.
- **Rule:** keep external integration concerns out of the storefront and do not create competing API ownership without an ADR.

## D-005 — search is a projection, not the commerce source of truth
- **Decision:** OpenSearch is the search/catalog projection; it must be rebuildable from authoritative catalog data.
- **Rule:** checkout price, currency, stock and order state must be validated against Vendure, not trusted from a browser or stale search index.

## D-006 — RAG is a separate knowledge service
- **Decision:** Python service in `rag/` owns document ingestion, embeddings and retrieval; ChromaDB is its vector store.
- **Rule:** API health must distinguish service availability from index/collection readiness.

## D-007 — SQL migrations are the schema-change mechanism for the shop backend
- **Decision:** numbered SQL files in `database/migrations/` are the tracked schema history for the persistent shop backend.
- **Rule:** preserve applied migration files; add forward migrations for changes. Do not assume that a migration is applied because it is committed.
- **Open implementation question:** the canonical migration runner/startup path must be established on main before adding further schema changes.

## D-008 — database access in the Node backend
- **Decision:** current shop data access in `BOT TG/backend/src/shop/db.js` uses `pg` Pool and parameterized SQL.
- **Rule:** Prisma schema/CLI presence is not evidence that runtime uses Prisma Client. Do not introduce a second ORM path without an explicit architecture decision.

## D-009 — Kaspi import must be preview-first and auditable
- **Decision:** normalize and validate source rows, show row-level errors and duplicate candidates, then require explicit approval before publishing consequential changes.
- **Rule:** stable source identity beats title matching; prices/stock are time-stamped observations; absence from one import run must not trigger deletion.
- **Open:** decide and document the canonical supported input formats (CSV, JSON, XML, product-page enrichment) after comparing branch implementations.

## D-010 — static preview is not production
- **Decision:** GitHub Pages preview is a static demonstration and does not connect backend, DB, authentication, orders, Telegram delivery or payments.
- **Rule:** never report Pages success as full-stack or production readiness.

## D-011 — no destructive local recovery by default
- **Decision:** normal launcher operations must preserve Docker volumes and local changes.
- **Evidence:** `tools/windows-launcher/README.md`.
- **Rule:** no `docker compose down -v`, volume deletion, automatic pruning, or forced Git reset as a routine action.

## D-012 — test claims require evidence
- **Decision:** distinguish static source review, syntax checks, unit tests, integration tests, browser E2E and production verification.
- **Rule:** report exact commands/results and never mark a skipped/unrun test as passed.

## Proposed decisions — require confirmation through implementation/ADR

1. **Proposed:** keep one canonical shop migration runner in main, with checksums, advisory lock, transactional per-file application and post-migration schema assertions. Review the implementation from `fix/catalog-db-migrations-and-vendure-sync` before adopting it.
2. **Proposed:** maintain separate DBs/schemas and explicit credentials for Vendure and Svet/shop backend; migrations must assert the expected database identity before writing.
3. **Proposed:** integrate branch features selectively through a dedicated integration branch and PR, not by merging all feature branches wholesale.
4. **Proposed:** add disposable PostgreSQL bootstrap and upgrade tests to required CI checks.

## Decision record template

- **ID / date:**
- **Decision:**
- **Status:** Accepted / Proposed / Superseded
- **Context and problem:**
- **Alternatives considered:**
- **Consequences:**
- **Affected components / migrations:**
- **Verification:**
