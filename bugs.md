# BUGS AND TECHNICAL RISKS — REZO MARKET

Last reviewed: 2026-12-26  
Target snapshot: `backup/rezo-market-main-2026-12-26`  
Status labels: **Source-confirmed** = visible in tracked code/docs; **CI-reported** = documented result from a workflow; **Needs runtime reproduction** = not currently proven against a live local stack.

## P0 — blocks trustworthy end-to-end acceptance

### BUG-001 — catalog search provider mismatch
- **Status:** CI-reported; needs runtime reproduction after fix.
- **Evidence:** `README.md` and `docs/branching-and-release.md` record an isolated commerce E2E failure: the test expected catalog provider `opensearch`, but the API returned `neon`.
- **Impact:** Search did not select the expected product; downstream checkout/account assertions failed and may be cascading.
- **Acceptance:** provider configuration is deterministic; the test asserts the configured provider; product search returns a known fixture; complete checkout/account E2E passes.
- **Likely related branch:** `fix/catalog-search-provider-routing` (diverged from main: 3 commits ahead, 12 behind at review). Do not merge without rebasing/reviewing.

### BUG-002 — migration execution path on main is unclear
- **Status:** Source-confirmed gap; runtime behavior needs verification.
- **Evidence:** `database/migrations/` contains migrations 001–013, but `BOT TG/backend/src/migrate.js` was not found on the reviewed `main` snapshot. A migration runner is present on `fix/catalog-db-migrations-and-vendure-sync`.
- **Impact:** A clean deployment may not apply the shop schema automatically, or may rely on an undocumented/manual path.
- **Acceptance:** identify one canonical migration command/startup hook; prove clean bootstrap and upgrade from prior schema; verify migration ledger, checksums, tables, columns, constraints and indexes.

### BUG-003 — shop database persistence and Vendure data ownership need a verified boundary
- **Status:** Source-confirmed architectural risk; full data-loss scenario needs runtime reproduction.
- **Evidence:** backend uses `pg` pool and shop SQL tables; Vendure has its own commerce database configuration; architecture docs are older and partially contradictory.
- **Impact:** data can be written to the wrong database, migrations can target the wrong DB, or local shop records can diverge from Vendure orders.
- **Acceptance:** document exact database names/owners; test order creation, webhook sync, retries and restart recovery against isolated databases.

## P1 — significant functionality or data-quality risks

### BUG-004 — documentation conflict about current architecture
- **Status:** Source-confirmed.
- **Evidence:** README describes Vendure + PostgreSQL + OpenSearch + Redis + backend + RAG; `PROJECT_ANALYSIS.md` describes an older in-memory prototype and says Prisma/PostgreSQL/Vendure are not connected; `docs/architecture-current.md` is dated 2026-06-12 and records a historical state.
- **Impact:** AI agents and developers may implement against obsolete architecture and create duplicate storage or APIs.
- **Acceptance:** reconcile architecture docs against the exact current commit and mark historical documents clearly.

### BUG-005 — Kaspi importer variants are spread across branches
- **Status:** Source-confirmed.
- **Evidence:** main has `catalog-import.service.js`; XML, single-product parser/probe and connector work appear in separate branches.
- **Impact:** merging a whole branch can overwrite a newer importer or introduce duplicate routes/contracts.
- **Acceptance:** choose one canonical pipeline and test CSV/JSON/XML or product-page ingestion as explicitly supported formats; idempotency and row-level error tests pass.

### BUG-006 — RAG readiness is not equivalent to RAG index readiness
- **Status:** Historical source documentation; current state needs runtime verification.
- **Evidence:** `docs/architecture-current.md` records API health with `indexReady=false` and missing Chroma collection `mir_salnikov_project_knowledge`.
- **Impact:** endpoint can be healthy while retrieval has no knowledge corpus.
- **Acceptance:** health endpoint reports collection/index readiness; seed/rebuild is repeatable; retrieval test returns grounded documents.

### BUG-007 — currency/minor-unit conversion may be inconsistent
- **Status:** Historical documented risk; current state needs runtime verification.
- **Evidence:** architecture notes record 350 KZT being displayed as 3.50 in Vendure Admin UI.
- **Impact:** incorrect price display or checkout amount.
- **Acceptance:** define one currency unit contract; test 1, 10, 350, 1000, decimal and boundary amounts from import through storefront, API and Vendure Admin.

### BUG-008 — vector dimension configuration may mismatch embedding model
- **Status:** Historical documented risk; current state needs runtime verification.
- **Evidence:** architecture notes record Prisma vector(1536) versus MiniLM output dimension 384.
- **Impact:** embedding writes or retrieval may fail, or use incompatible vectors.
- **Acceptance:** model, embedding dimension, DB column and index configuration agree; migration and retrieval tests pass.

## P2 — quality and operations

- **BUG-009 — test coverage is incomplete.** Visible main backend tests cover admin auth and a commerce-flow integration suite; they do not prove all APIs, import edge cases, launcher actions, RAG or full browser journeys.
- **BUG-010 — GitHub Pages can be mistaken for a working full-stack deployment.** It is a static preview only; keep this boundary explicit in UI/docs.
- **BUG-011 — development defaults in env templates are unsafe for production.** Ensure production startup fails fast when placeholder secrets/default passwords are present.
- **BUG-012 — launcher changes exist outside main.** The hard-reset/updater branch has not been merged; avoid claiming its behavior is in the main launcher until integrated and tested.

## Verification ledger

| Check | Current evidence | Status |
|---|---|---|
| Main migration bootstrap from empty DB | Not executed in this review | Not verified |
| Main migration upgrade path | Not executed in this review | Not verified |
| Schema/FK/index consistency | SQL files reviewed only partially | Not verified |
| Docker Compose clean startup | Historical documentation only | Not verified on this review |
| Full commerce E2E | Documented provider mismatch failure | Failed at documented baseline |
| Kaspi real catalog import | No real import confirmed in docs | Not verified |
| Windows launcher end-to-end | Source/docs reviewed; not run on Windows | Not verified |
| RAG collection and retrieval | Historical missing-collection warning | Not verified |
| Production deployment | No production validation performed | Not verified |

## Bug report template

- **ID / title:**
- **Severity:** P0 / P1 / P2 / P3
- **Branch + commit:**
- **Status:** Open / In progress / Fixed / Verified
- **Evidence:** source path, workflow URL, log, screenshot
- **Steps to reproduce:**
- **Expected / actual:**
- **Root cause:**
- **Fix commit:**
- **Regression test:**
- **Verification environment:**
