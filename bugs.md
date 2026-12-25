# Bugs and Known Risks — REZO MARKET

> This is a tracking ledger, not a claim that every item is currently reproducible. Mark status only after a test or direct inspection.

## Confirmed from prior project work
- PostgreSQL migration/schema integrity has been an active problem area (migration conflicts and database initialization were reported in project discussions).
- Docker Compose / environment configuration and database health-check behavior required fixes in the working branch `fix/catalog-db-migrations-and-vendure-sync`.
- Kaspi product import and launcher execution have needed investigation; do not assume all import paths are equivalent or production-ready.

## Risks requiring verification on the backup snapshot
- [ ] Migration ledger count matches numbered migration files; confirm each migration applied once and in order.
- [ ] Clean database bootstrap from empty volume succeeds.
- [ ] Existing database upgrade path succeeds without data loss.
- [ ] Foreign keys, indexes, constraints, and triggers match application assumptions.
- [ ] Kaspi XML importer handles real feed sample, duplicates, unmapped categories, invalid prices, and unavailable stock.
- [ ] Preview/approval/import flow is idempotent and transaction-safe.
- [ ] Launcher buttons invoke the expected scripts/services and report errors.
- [ ] Backend, storefront, admin, and Telegram bot routes start and pass smoke tests.
- [ ] CI build/test does not silently skip critical database integration tests.

## Bug report template
- **Title:**
- **Branch / commit:**
- **Environment:**
- **Steps to reproduce:**
- **Expected:**
- **Actual:**
- **Logs / evidence:**
- **Severity:** P0 / P1 / P2 / P3
- **Status:** Open / In progress / Fixed / Verified
