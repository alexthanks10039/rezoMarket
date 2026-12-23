# Project governance and Git workflow

Updated: 2026-12-19

## Product scope and priority model

This repository is REZO MARKET. All technical decisions must be evaluated against the shop's catalog, channels, orders, administration, and operational needs. Do not import an architecture or feature from another project without adapting it to REZO MARKET's data model and roles.

| Priority | Scope | Exit condition |
|---|---|---|
| P0 | Foundation and operational integrity: runtime architecture, API contracts, database persistence, migrations, environment isolation, security boundaries, reliability, import safety | Critical data paths persist correctly; migrations and APIs are safe; isolated integration checks pass |
| P1 | Storefront and catalog behavior: product/category pages, search, filters, responsive UI, cart behavior, Kaspi/website channel rules, stock/price fallback and synchronization | Customer catalog and cart journeys work against the intended source of truth |
| P2 | Admin operating system: authentication/RBAC, admin CRUD, CMS, media, versions/restore, orders, selection requests, audit and analytics | Each role can perform only permitted operations and changes persist/reload correctly |
| P3 | Extended commerce and automation: checkout expansion, CRM workflows, Telegram operations, customer cabinet, scheduled automation | Only start after P0-P2 acceptance, unless a P0 security or data-integrity defect requires a narrowly scoped fix |
| P4+ | Future enhancements | Frozen until explicitly reprioritized |

P0/P1/P2 are distinct product priorities, not Git branch names. A single PR may touch more than one priority; the task register must still list each deliverable under its product priority.

## Canonical Git model

- `main` is the only canonical integration branch and the source for new work.
- Production is a separately deployed artifact. A commit on `main` is not proof of Production deployment.
- Every new task starts from current `main` in a short-lived branch named `fix/<area>-<task>`, `feature/<area>-<task>`, or `docs/<area>-<task>`.
- One PR should represent one reviewable outcome. Avoid stacked PRs where possible. If a dependency is unavoidable, state it in the PR title/body and keep the dependency chain short.
- Never force-push, reset, or rewrite `main`.
- Do not delete archive/legacy/QA branches during routine cleanup.
- Do not merge a PR solely because its deployment is READY or its unit tests pass.
- No production deploy, production migration, credential change, or external side effect without an explicit release decision.

## Required PR checklist

1. State the P-priority and task IDs in the PR body.
2. State the exact base branch and dependency PR, if any.
3. Keep schema/migration changes scoped and reversible where possible.
4. Run syntax, unit, and relevant integration tests.
5. Run tests against an isolated Preview database; never use Production for QA.
6. Verify both the user-facing and admin-facing paths where applicable.
7. Verify API response shape, persistence after reload, authorization, and regression.
8. Record exact commit SHA, CI run, Preview URL and DB branch used.
9. Mark a task Accepted only after all applicable checks pass. Code presence alone is not acceptance.

## Branch inventory policy

Branches are classified, not deleted, during recovery:

- Canonical: `main`.
- Active task branches: one per currently worked task, with a linked PR.
- Stacked dependency branches: temporary only; must be flattened or closed after their work is integrated.
- QA snapshots: read-only evidence, never a default development base.
- Legacy/migration branches: read-only recovery sources.
- Archives: immutable recovery points.

The initial branch inventory and PR disposition are tracked in `docs/p0-execution-register.md`. Reconcile it before each merge.

## Task status vocabulary

| Status | Meaning |
|---|---|
| Not started | No implementation |
| In progress | Work actively changing |
| Implemented, unverified | Code exists, acceptance incomplete |
| Verification blocked | Cannot complete due to a named external/technical dependency |
| Failed | A check exposed a defect |
| Accepted | User/admin flows, API, DB, security and regression checks passed as applicable |

Never use Done/Accepted for a static code review, syntax-only run, or successful deployment build.
