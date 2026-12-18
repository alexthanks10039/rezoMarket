# Branching and release policy

Last updated: 2026-12-19

## Canonical branch

`main` is the single source of truth for REZO MARKET.

- The GitHub repository default branch is `main`.
- The current baseline was promoted from `qa/p2-p3-virtual-journey` at commit `fc7cacb6412d006d57e58e577feb5e099de202d8`.
- New implementation work, documentation, release fixes and deployment workflow changes must land in `main`.
- Do not treat another branch as the current product version merely because it has a newer timestamp or a successful isolated check.
- Avoid force-pushing `main`. A force update was used once for this promotion and is not the normal release procedure.

## Secondary branches

All branches other than `main` are secondary and must be classified before use:

| Branch | Purpose | Policy |
|---|---|---|
| `qa/p2-p3-virtual-journey` | Snapshot of the P2–P3 security and commerce QA work promoted to main | Keep as a historical QA reference; do not use as the development default |
| `rezo-market` | Previous active development line | Legacy baseline; do not continue parallel feature work |
| `vercel-migration` | Earlier deployment/migration work | Historical; use only to recover specific changes |
| `archive/mir-salnikov` | Previous “Мир Сальников” product identity | Immutable archive |
| `archive/pre-main-reset-2026-12-19` | Exact backup of the former main head before promotion | Immutable rollback point |

Do not delete secondary branches as part of routine cleanup. They are retained for traceability and recovery.

## Required workflow

1. Start new work from the latest `main`.
2. For substantial or risky work, use a short-lived feature branch created from `main`.
3. Run syntax checks, unit tests, Compose validation and relevant isolated integration/E2E tests.
4. Open a pull request into `main`; review the diff and test results.
5. Merge only after required checks pass or an explicit risk decision is documented.
6. Deploy from `main` only. Preview/static demo and Production are separate deployment targets and must never be conflated.
7. After deployment, verify the deployment URL, health checks and critical user journeys. Record the deployed commit SHA.

## Deployment boundaries

### GitHub Pages

The workflow `.github/workflows/rezo-market-preview.yml` publishes a static frontend demonstration from `main`.

- It is not a full-stack deployment.
- Backend API, PostgreSQL, Vendure, OpenSearch, Redis, OTP, checkout writes, Telegram delivery and payments are not connected in this static artifact.
- The visible preview banner must remain until a real backend is connected.
- Do not call this artifact Production or claim end-to-end commerce readiness.

### Production

Production deploys, environment variables, secrets, external services and production databases require a separate explicit release decision. Updating `main` alone does not authorize database migrations or real payment activation.

## Promotion record — 2026-12-19

- Previous `main` head: `278a8487982c4866f68a22e97a254d992496a1f2`.
- Preserved before promotion as `archive/pre-main-reset-2026-12-19`.
- Promoted baseline: `fc7cacb6412d006d57e58e577feb5e099de202d8` from `qa/p2-p3-virtual-journey`.
- The repository default branch was already `main` when this promotion was performed.
- The Pages workflow was changed to deploy on pushes to `main`.

## Verification status at promotion

Latest isolated CI for the promoted baseline:

- `syntax-and-compose`: PASS.
- `isolated-commerce-e2e`: FAIL.
- The first observed failure is catalog source mismatch: the test expected `opensearch`, but the API returned `neon`. Search then returned no selected product, causing downstream checkout/account assertions to fail. Treat the later assertions as a cascade until the catalog provider mismatch is fixed.
- Therefore P2–P3 runtime acceptance is NOT PASSED. The baseline is promoted as the canonical development state, not certified as Production-ready.

The latest CI run at promotion: [REZO MARKET isolated QA](https://github.com/alexthanks10039/rezoMarket/actions/runs/50394255234).

## Recovery

If the promotion itself must be rolled back, use the immutable branch `archive/pre-main-reset-2026-12-19` as the recovery reference. Do not reset `main` without first checking the current head SHA and preserving the current state.
