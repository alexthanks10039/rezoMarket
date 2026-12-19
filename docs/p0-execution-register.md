# REZO MARKET — P0 execution register

Updated: 2026-12-19. This register is a recovery baseline, not a claim that the listed features have passed acceptance.

## P0 — foundation and operational integrity

| ID | Task | Expected result | Current evidence | Status | Next action |
|---|---|---|---|---|---|
| P0.1 | Git/release operating model | One canonical main, controlled branches, traceable PRs and deployments | `main` is default; 19 branches observed; governance policy added in this branch | In progress | Review and merge governance PR after CI/docs review |
| P0.2 | Admin persistence | Orders, order items, selection requests, status changes and analytics persist in PostgreSQL | PR #16 SQL checks and syntax/unit/Compose passed; E2E exposed missing Vendure currency metadata in mapped order response; fix committed to PR #16 head, CI pending | In progress | Verify currency metadata on initial response and idempotent retry; rerun isolated commerce E2E |
| P0.3 | Kaspi XML import safety | Dry-run, explicit confirmation, merchant-scoped SKU upsert, preserve curated data, deactivate missing SKUs only after complete feed | PR #14 implements parser and owner UI; Preview deployment exists but is behind branch head | Implemented, unverified | Deploy current head to Preview; test full 1,322 valid offers on isolated DB |
| P0.4 | CMS version persistence | Immutable page snapshots, optimistic concurrency, role-checked restore and audit | PR #15 code and migration exist; migration applied to isolated Neon Preview branch | Implemented, unverified | Run Owner/Manager/Editor API + UI E2E; verify conflict and restore |
| P0.5 | Environment and auth isolation | Dev Mode only in isolated development/test/preview; no production bypass | PR #12 and #16 include safeguards; static checks exist | Implemented, unverified | Test positive and negative auth cases against isolated environment |
| P0.6 | Architecture and API source-of-truth review | Document actual ownership of catalog, price, stock, orders, CMS and external integrations | README and legacy architecture docs contain mixed/dated descriptions | In progress | Reconcile docs with current Neon-first routes and Vendure usage; do not change runtime until mapped |

### P0 acceptance gate

P0 is not accepted until all applicable items pass:

- Syntax and backend unit tests.
- Isolated PostgreSQL migration and persistence tests.
- API contract checks and negative authorization tests.
- Admin UI checks for each relevant role.
- User-facing critical path smoke tests.
- Full isolated commerce E2E, with root cause fixed rather than masking downstream assertions.
- No unintended writes to Production or production DB.
- Exact tested commit SHA and isolated DB branch recorded.

## Git inventory at recovery

### Canonical and retained branches

| Branch | Classification | Action |
|---|---|---|
| `main` | Canonical | Keep unchanged as integration base |
| `archive/pre-main-reset-2026-12-19` | Immutable rollback | Retain |
| `archive/mir-salnikov` | Product archive | Retain |
| `qa/p2-p3-virtual-journey` | QA snapshot | Retain read-only |
| `rezo-market` | Legacy development line | Retain read-only |
| `vercel-migration` | Historical migration | Retain read-only |

### PR-backed branches

| PR | Head branch | Base | Scope | Disposition |
|---|---|---|---|---|
| #9 | `fix/admin-auth-login-devmode-fullscreen` | Verify live PR base | Admin auth/Dev Mode | Compare against #12; avoid duplicate merge |
| #10 | `feature/demo-catalog-products-land` | Verify live PR base | Demo catalog | Optional demo content; not a P0 blocker |
| #11 | `fix/ui-responsive-product-cards` | Verify live PR base | Responsive product cards | Accept only after browser/viewport check |
| #12 | `fix/full-ui-ux-audit` | `main` | UI/UX, auth safety, includes #9–#11 changes by PR description | Candidate consolidated PR; inspect diff and checks before merge |
| #13 | `feature/import-kaspi-catalog-dec19` | #12 branch | Kaspi feed data additions | Keep as data patch; verify data source and no fabricated fields |
| #14 | `feature/kaspi-xml-import-p0` | #13 branch | Kaspi XML importer | Validate independently on isolated DB |
| #15 | `feature/admin-cms-p0-adapted` | #14 branch | CMS versioning | Validate independently; migration only on isolated DB |
| #16 | `feature/admin-p0-1-persistence` | #15 branch | Admin persistence | Fix E2E; then flatten stack into reviewable PRs |

### Other observed branches

| Branch | Classification | Action |
|---|---|---|
| `feature/admin-dev-mode-safe` | Supporting/possibly superseded | Compare before reuse |
| `feature/admin-mobile-workspace` | Supporting feature | Hold outside P0 until mapped |
| `feature/android-offline-apk` | Separate future deliverable | Freeze |
| `feature/form-validation-city-autocomplete` | Storefront enhancement | P1 backlog |
| `feature/mobile-preview-banner-p5-qa` | QA/UI | Freeze |
| `feature/responsive-storefront-polish` | UI enhancement | P1 backlog |
| `feature/selection-form-conversion` | Conversion feature | P1/P2 after scope review |
| `feature/static-sitemap-page` | SEO/static page | P1 backlog |
| `fix/admin-auth-login-devmode-fullscreen` | PR #9 | See PR table |
| `fix/full-ui-ux-audit` | PR #12 | See PR table |
| `fix/ui-responsive-product-cards` | PR #11 | See PR table |

## Immediate execution order

1. Keep `main` and Production unchanged.
2. Resolve PR #16's first failing E2E assertion (order creation currency mismatch); inspect the returned order shape and test fixture before changing downstream tests.
3. Rerun isolated E2E and confirm whether later undefined-value assertions were cascading.
4. Rebuild a current Preview for PR #14 head and validate the complete Kaspi import on isolated Neon Preview DB.
5. Validate PR #15 CMS version/restore and role matrix.
6. Consolidate the stacked PR chain into small PRs against `main`; preserve commit/branch traceability.
7. Only then move to P1 storefront work. P3/P4+ remain frozen.

## Explicitly out of scope

- No merge to `main` in this recovery step.
- No Production deployment.
- No production DB migration or import.
- No branch deletion or force-push.
- No new P3 feature development.
