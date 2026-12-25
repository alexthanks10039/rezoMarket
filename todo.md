# TODO — REZO MARKET

## P0 — establish a trustworthy baseline
- [ ] Confirm backup branch exists and record its head commit SHA.
- [ ] Compare `main` with the dated backup; verify whether they are identical.
- [ ] Inventory branches and group features by domain (database, Kaspi import, launcher, admin, storefront, integrations).
- [ ] Produce a branch-to-feature matrix with changed files and commit ranges.
- [ ] Identify duplicate/conflicting implementations before cherry-picking or merging.
- [ ] Run clean Docker Compose startup with a fresh PostgreSQL volume.
- [ ] Run migration bootstrap and upgrade-path checks; inspect the actual migration ledger.
- [ ] Run backend tests, lint/type checks, frontend build, and smoke tests; capture results.
- [ ] Verify Kaspi import preview and approval pipeline with a representative XML fixture.

## P1 — consolidate functionality safely
- [ ] Integrate selected, reviewed feature changes into a dedicated integration branch.
- [ ] Resolve schema/API contracts before integrating dependent UI and importer changes.
- [ ] Add/repair database integration tests that cannot pass by being skipped.
- [ ] Test launcher action wiring on Windows and document prerequisites.
- [ ] Create a pull request into `main` with test evidence and rollback notes.

## P2 — quality and maintainability
- [ ] Document local setup, environment variables (names only), services, ports, and troubleshooting.
- [ ] Add CI checks for migration consistency and clean database bootstrap.
- [ ] Add operational logs and clear actionable errors for import/launcher flows.
- [ ] Keep this TODO, BUGS, GOTCHAS, decisions, and style guide current.
