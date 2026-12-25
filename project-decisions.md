# Project Decisions — REZO MARKET

## Working baseline and backup
- Keep `main` as the intended stable integration branch.
- Create a dated backup branch before consolidation or cleanup: `backup/rezo-market-main-2026-12-26`.
- Consolidate useful functionality from feature branches selectively; branch names alone do not prove completeness or quality.
- The backup is a safety reference, not a declaration that its code is tested or runnable.

## Database approach
- Database changes are delivered through ordered SQL migrations.
- Preserve migration history; avoid rewriting migrations already applied to shared environments.
- Database correctness is assessed through clean bootstrap, upgrade tests, schema assertions, and application-level integration tests.
- Keep the catalog, channel listings, carts, orders, customer/admin persistence, and import pipeline responsibilities explicit. Confirm exact schema in repository before changing.

## Kaspi import approach
- Use a preview-first import workflow with validation and clear row-level errors.
- Persist source identity and import batch/row information where supported by the current schema.
- Require explicit approval before publishing or applying consequential catalog changes.
- Keep import behavior idempotent and auditable.

## Delivery policy
- Make focused changes in a working branch; do not push unverified changes directly to `main`.
- State what was changed and which checks actually passed. Do not describe an unrun check as passed.
- Treat external integration credentials and production data as sensitive.
