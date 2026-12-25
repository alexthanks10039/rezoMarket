# Gotchas — REZO MARKET

> Working notes. Distinguish confirmed repository observations from hypotheses; update this file after validation.

## Database and migrations
- PostgreSQL migration history and the actual schema must stay aligned. Do not assume a migration ran because its SQL file exists.
- Before changing migrations, inspect the migration runner, migration ledger table, ordering, and whether migrations are transactional.
- Avoid editing an already-applied migration in place. Prefer a new forward migration; document any exceptional repair.
- Verify constraints, foreign keys, indexes, triggers, and defaults against the live schema—not only SQL source.
- Integration tests that depend on `DATABASE_URL` may be skipped when the variable is absent. A green test command may therefore not prove database integration passed.

## Docker and configuration
- Check the effective environment inside the container; host `.env` values and container environment can differ.
- Confirm Compose service names, health checks, ports, volumes, and dependency readiness before diagnosing application DB connectivity.
- Never commit secrets, production credentials, or populated local `.env` files.

## Kaspi import
- Treat imports as a staged pipeline: parse → normalize → validate → preview → approve → persist/sync.
- Deduplicate using stable source identity; do not rely on title alone.
- Validate prices, currency, stock, category mapping, and product URLs. Keep malformed rows visible with actionable errors.
- Confirm XML assumptions against actual feed samples; parser behavior can vary by feed shape.

## Branch safety
- Preserve a backup branch before consolidation.
- Do not merge branches wholesale without comparing file-level changes and checking conflicts/duplicate implementations.
- Keep `main` protected as the stable integration target; verify CI and runtime before claiming it works.
