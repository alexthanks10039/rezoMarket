# Style Guide — REZO MARKET

> Align with the existing conventions in each package. This guide sets defaults; do not mass-reformat unrelated files.

## General
- Prefer small, focused changes with clear intent.
- Use descriptive names; avoid abbreviations unless established by the codebase.
- Keep functions cohesive and separate parsing, validation, persistence, and transport concerns.
- Handle errors explicitly; do not swallow exceptions without a reason and useful context.
- Avoid duplicate implementations. Reuse the established module/service for a domain.

## JavaScript / TypeScript
- Follow the package's configured formatter, lint rules, module system, and language version.
- Use async/await for asynchronous control flow.
- Validate untrusted input at boundaries (API, XML/CSV import, environment configuration).
- Use parameterized SQL queries; never interpolate user values into SQL strings.
- Keep secrets out of source code and logs.
- Use explicit null/optional handling and stable identifiers.

## SQL / PostgreSQL
- Use migrations with stable, ordered filenames and clear purpose.
- Name constraints and indexes descriptively and consistently with existing schema.
- Define foreign keys and suitable indexes for relationship/query paths.
- Use transactions for multi-step writes that must be atomic.
- Keep migration scripts safe to rerun only when the migration runner expects idempotency; do not assume this.
- Prefer CHECK/UNIQUE/FK constraints for invariants that must hold in the database.

## Tests
- Test behavior and invariants, not only implementation details.
- Include negative cases (invalid input, duplicates, missing references, rollback).
- Database integration tests must clearly report when skipped due to missing configuration.
- Report exact commands and results; distinguish static review from executed tests.

## Git
- Use focused commits with imperative messages (e.g. `fix: make catalog import idempotent`).
- Review diff before commit; do not include generated files or secrets.
- Merge into `main` only after review and required checks.
