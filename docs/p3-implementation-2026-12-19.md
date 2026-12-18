# REZO MARKET — P3 implementation checkpoint

Дата: 2026-12-19  
Branch: `rezo-market`  
Deployment: intentionally not started  
Database migration: `008_p3_crm_checkout_outbox.sql` — committed, not applied

## User constraints
- Do not create or update a Vercel Preview deployment until the free deployment cooldown has elapsed.
- Do not modify Production, Production environment variables, or Production database.
- Until the cooldown expires, work is limited to source code and migration files in the `rezo-market` Git branch. The Neon Preview database is not modified in this stage.

## Implemented in source

### P3.1 — Checkout and order lifecycle foundation
- Added a dedicated P3 route module, mounted before the legacy shop routes so the new checkout handler takes precedence.
- Checkout validates customer name, phone and cart items; prices/availability are re-quoted server-side. When Vendure is configured, its quote is preferred; Neon catalog quote is used when Vendure is unavailable.
- Order and line items are committed in one PostgreSQL transaction. A failed write leaves the cart intact.
- Added idempotency locking and a unique idempotency key to protect against duplicate submissions and concurrent retries.
- Customer email, city, address, contact method and delivery method are captured.
- Vendure Draft Order creation is attempted after the durable local transaction; integration failure does not delete or lose the local order.
- The storefront checkout now collects email and delivery address.

### P3.2 — CRM and customer cabinet
- Added persistent customer profiles keyed by normalized phone.
- CRM captures lifetime order count/value, last order, email, city, preferred contact, manager assignment and internal notes.
- Admin API supports customer search, customer detail, manager assignment and notes.
- Added a CRM workspace to the existing role-aware admin panel.
- Added a per-order customer access token (random bearer token; only SHA-256 hash is stored in PostgreSQL) with 180-day expiry. It is not a verified customer identity.
- Customer account endpoint returns only the order bound to that token; storefront has a basic `/account` page and repeat-order action. Multi-order history is deferred until OTP verification.

### P3.3 — Telegram notification reliability
- Added a durable notification outbox with pending/processing/sent/failed states, attempt count, retry time and last error.
- New orders and selection requests are stored first and then sent to the manager Telegram chat.
- Failed Telegram sends remain queued; an admin retry endpoint processes due notifications.
- Order status changes create separate outbox events and trigger a manager Telegram notification.
- Stale processing jobs can be reclaimed after ten minutes.

## New API
- `POST /api/shop/orders` — idempotent checkout and order creation.
- `POST /api/shop/selection-request` — durable selection request and Telegram outbox event.
- `GET /api/shop/account/orders` — customer order history (Bearer token).
- `GET /api/shop/orders/:id/track?token=...` — token-protected order tracking.
- `GET /api/admin/shop/customers` — CRM search.
- `GET /api/admin/shop/customers/:id` — customer profile, orders and notes.
- `PATCH /api/admin/shop/customers/:id/manager` — assign manager.
- `POST /api/admin/shop/customers/:id/notes` — add manager note.
- `POST /api/admin/shop/notifications/retry` — retry due Telegram messages.

## Migration 008
Migration 008 creates `shop_customers`, `shop_customer_notes`, `shop_customer_access_tokens`, `shop_notification_outbox`, adds CRM/idempotency/tracking fields to `shop_orders`, indexes and audit triggers. Migration 009 adds the order binding for customer access tokens. Both are committed only; neither has been run on Neon while Preview is frozen.

## Validation performed
- JavaScript parser checks passed for P3 routes, admin P2 routes, backend entrypoint, Vendure order service, storefront app, admin UI and API module.
- No deployment was attempted.
- No Neon migration was applied.
- No real checkout, Telegram delivery, Vendure order or browser acceptance test has been run yet.

## Remaining P3 work
1. After the deployment cooldown: apply migration 008 to Neon Preview, deploy Preview and run browser/API acceptance.
2. Verify actual Vendure quote and Draft Order behavior against the Preview catalog and check currency/minor-unit consistency.
3. Add client-facing status notifications only after a reliable verified channel/consent mechanism is selected; current Telegram notifications are manager-facing.
4. Add saved addresses/contact preferences and stronger account recovery (current bearer token is device/browser-bound).
5. Add abandoned-cart and repeat-sales automation with consent and a scheduled worker.
6. Verify CRM, order status and notification retry flows in the live Preview UI.

Production remains unchanged.

## Telegram module audit (2026-12-19)
- The adjacent repository `alexthanks10039/Telegram-bot-svet-` is not a ready-to-reuse order bot backend. Its README describes a Flutter/Dart Telegram Mini App prototype for field staff; its tree contains only README, a static `preview/` and a RAG project-context file. The preview uses mock objects and explicitly defers backend API and Telegram WebApp initData integration.
- REZO MARKET already contains the reusable Telegram Bot API transport and webhook bot: `src/telegram.service.js`, `src/bot.routes.js`, `src/bot-ui.service.js`, `src/owner-access.js`. It already supports `TG_KEY`, `OWNER_ID`, sendMessage/editMessage, getMe/webhook info, owner checks, inline keyboards and owner lead notifications.
- The previous P3 implementation had duplicated a small part of the Telegram notification path by reading `OWNER_ID` and calling `sendMessage` directly. This has now been refactored: P3 outbox delivery calls `sendOwnerShopNotification()` in the existing `telegram.service.js`, which reuses the shared Telegram transport and configuration.
- Removed the remaining visible legacy `Мир Сальников` labels from the active bot menu, default lead service and backend package/README descriptions.
- Syntax checks passed for `telegram.service.js`, `p3.routes.js`, `bot-ui.service.js` and `leads.routes.js`.
- No Telegram token was read, no real Telegram API message was sent, and no webhook/deployment settings were changed.


## P3.3 follow-up audit and fixes (2026-12-19)

A focused source audit found and fixed several gaps in the initial Telegram implementation:

- The P2 admin order-status route called `notifyOrderStatusChange()` without importing it. Status updates could be persisted but then return an error instead of reliably enqueueing the notification. The route now imports the P3 notifier.
- Repeatedly setting an order to its current status no longer creates another notification. The API returns `unchanged: true`.
- Status notification event IDs now derive from the persisted order status + `updated_at`, rather than a fresh `Date.now()` on each invocation. This makes enqueueing idempotent for the same status revision.
- Fixed escaped newline separators in selection-request and order-status Telegram messages; they now render as actual multi-line messages.
- Added `GET /api/admin/shop/notifications` to inspect queue counts and the latest 50 deliveries, including attempts, next retry time and last error.
- Kept `POST /api/admin/shop/notifications/retry` as the authenticated retry operation.

### Current P3.3 boundaries

- All P3 notifications reuse the existing REZO Telegram transport in `src/telegram.service.js`; no second Telegram client or separate bot was introduced.
- Current recipient is the configured owner chat (`OWNER_ID`). Manager routing and customer Telegram notifications are not implemented; customer messaging requires an explicit Telegram identity/consent flow.
- Retry is durable and manually triggerable through the authenticated admin endpoint. There is no always-on worker/cron configured yet. This is intentional until the deployment/runtime target and its scheduling limits are confirmed; Vercel serverless instances cannot be treated as persistent background workers.
- No Telegram token was read, no real message was sent, no webhook was changed, and no Preview/Production deployment or database migration was performed.
- Browser/API delivery verification remains pending Preview availability.

- New-order Telegram messages now include inline manager actions: open order, confirm, move to processing, mark shipped, or cancel.
- The owner-only webhook handles these actions against PostgreSQL, displays current order details, and applies an explicit allowed status-transition map with optimistic status checking. It does not trust callback data as authorization; the existing owner Telegram identity check remains mandatory.
- Added status-change deduplication and queue visibility endpoints; these were syntax-checked together with the bot handlers.


## P3 full source pass — additional fixes

- Migration 008 now explicitly adds `shop_customers.manager_id`. The CRM manager-assignment endpoint and customer list/detail queries depend on this column; without it the CRM assignment operation would fail after migration.
- Telegram owner-bot status changes now call the same `notifyOrderStatusChange()` outbox path used by the admin panel, so changing status from an inline button also produces a durable notification.
- Fixed the Telegram order-detail message separator so each field is displayed on its own line.
- Confirmed the webhook checks the Telegram sender with `isOwnerTelegramUser()` before dispatching any callback. Callback data alone cannot authorize an order update.
- Re-ran parser checks on the changed P3, admin, Telegram, Vendure and storefront JavaScript modules. All passed; the backend entrypoint also passed after stripping ESM import/export syntax for parser-only validation.
- GitHub Actions has no push workflow run associated with the current branch HEAD. No CI/integration result is available.

### Full-run blockers / not claimed complete

- Migration 008 remains unapplied because Preview is frozen by the user instruction.
- No live PostgreSQL, Vendure or Telegram API tests were run. In particular, Vendure price minor-unit handling and live stock/variant mapping still require confirmation against the configured channel and catalog.
- No always-on notification worker/cron has been provisioned. The authenticated retry endpoint remains the manual recovery mechanism; scheduling requires a supported runtime and configured secret.
- Manager Telegram routing is not provisioned; current delivery target is the owner chat. Customer Telegram notifications are intentionally absent until Telegram identity linking and consent are implemented.
- P3.5 abandoned-cart/repeat-sales automation remains unimplemented.


## P3.5 continuation — scheduled outbox recovery

- Added an authenticated internal route `GET /api/internal/cron/shop-notifications`.
- It checks `Authorization: Bearer <CRON_SECRET>` using a constant-time comparison and refuses to run when the secret is missing.
- The route reclaims stale processing records and retries up to 25 due Telegram outbox entries per run, reporting sent/failed counts without exposing message payloads.
- Added a Vercel Cron entry at `0 9 * * *` (daily, Hobby-compatible cadence). New order notifications are still attempted immediately during checkout; the scheduled task is recovery for failed/pending delivery, not the primary notification path.
- Before deployment, configure a strong `CRON_SECRET` in the Preview environment. Vercel Cron sends it as a Bearer token when configured. Do not reuse Telegram/admin secrets.
- Abandoned-cart marketing and repeat-purchase campaigns are not enabled. The current cart schema has no verified customer contact/marketing-consent record, so sending reminders from anonymous session IDs would be unsafe and ineffective. Next implementation step is an explicit checkout opt-in + recovery-contact record, then a consent-aware campaign scheduler.
- No deployment or environment variable change was made in this pass.


## P3 continuation — QA safety and legacy cleanup (2026-12-19)

- The existing commerce integration test performs side effects: it creates a real local/Vendure order, triggers an owner Telegram notification through checkout, and runs a Vendure-to-OpenSearch product sync. It is not a dry-run test.
- Added a fail-closed guard to `test/integration/commerce-flow.test.js`. Before any HTTP request, the suite now requires all of:
  - `INTEGRATION_ENVIRONMENT=isolated`
  - `INTEGRATION_DATABASE_ISOLATED=true`
  - `INTEGRATION_ALLOW_SIDE_EFFECTS=true`
  - an explicit `INTEGRATION_ADMIN_KEY` or `ADMIN_KEY`
- Removed the implicit `change_me_admin_key` fallback from the integration test. This prevents an accidental request from silently using a known placeholder credential.
- Replaced the generated synthetic Vendure customer email domain `@mir-salnikov.local` with `@rezo-market.local`. No customer email is sent to this reserved local domain.
- These are source-only changes on `qa/p2-p3-virtual-journey`. The test suite itself was not run against any backend; no order, Telegram message, catalog sync, migration, or deployment was performed.
- The Cron entry exists in `vercel.json`; the earlier statement that no Cron was provisioned is superseded. Runtime scheduling and the configured Preview `CRON_SECRET` still require deployment verification.


## P3 continuation — Vendure checkout validation hardening

- Stock validation now fails closed: a variant is available only when Vendure does not report `OUT_OF_STOCK` and `stockOnHand >= requested quantity`. The previous condition could accept a zero-stock variant when its aggregate stock level was not `OUT_OF_STOCK`.
- Checkout quote now rejects mixed-currency carts rather than summing unlike currency values into a total labeled with the first line's currency.
- Checkout quote now rejects non-finite or negative unit prices.
- Changes are source-only on `qa/p2-p3-virtual-journey`. They have not been validated against a live Vendure channel/catalog; inventory tracking configuration and currency precision still require isolated integration tests.


## Security hardening — customer cabinet token scope (2026-12-19)

A source review identified an account-takeover/privacy risk: checkout grouped CRM profiles by normalized phone and issued a bearer token for the whole customer profile, although public checkout does not verify phone ownership. A person who knows another customer's phone number could otherwise obtain access to that customer's previous order history.

Fix committed on the QA branch:
- Checkout accepts the storefront-generated random per-checkout secret (or generates one server-side if absent) so an idempotent retry can recover access to the same order. The secret is hashed in storage.
- Migration 009 adds `order_id` to `shop_customer_access_tokens`, linked to `shop_orders`.
- A token is stored against the exact order created by that checkout; it cannot be reused for another order because token hashes are unique.
- `GET /api/shop/account/orders` now returns only the order bound to that token, not all orders grouped by phone. Profile fields are read from that order rather than the shared CRM contact, so unverified checkouts cannot expose an existing customer's email/city. This preserves retry recovery while preventing access to other orders grouped by an unverified phone number.
- Legacy tokens with no `order_id` are rejected by the account endpoint. Existing order tracking remains independently protected by the per-order tracking-token hash.
- Full customer-wide order history must remain disabled until a phone/email OTP verification flow is implemented.

Migration 009 is committed only; it has not been applied to any database. No Preview/Production changes or Telegram messages were made.


## P3 test-safety hardening (2026-12-19)

- Storefront checkout secrets and idempotency nonces now use `crypto.getRandomValues` only. The former `Math.random` fallback was removed; checkout fails closed if a secure browser RNG is unavailable.
- Telegram owner order/selection notifications support an explicit `TELEGRAM_DRY_RUN=true` mode, but only when `INTEGRATION_ENVIRONMENT=isolated`. In this mode no Telegram HTTP request is made.
- The integration suite now additionally requires explicit `INTEGRATION_VENDURE_ISOLATED=true`, `INTEGRATION_OPENSEARCH_ISOLATED=true`, and `TELEGRAM_DRY_RUN=true`, alongside the existing disposable-database and side-effect acknowledgements.
- These are fail-closed test prerequisites, not proof that an isolated stack exists. The suite has not been run; no environment variables or running services were changed.


## Disposable integration stack

A dedicated Docker Compose overlay now exists at `infra/docker-compose.integration.yml`. It overrides fixed container names, published ports and persistent volumes from the normal development stack, so integration data is isolated from the normal local stack. It runs only when explicitly requested.

Setup:
1. Copy `infra/.env.integration.example` to `infra/.env.integration`.
2. Replace every `REPLACE_WITH_RANDOM_SECRET` with a unique URL-safe base64url secret (for example, `openssl rand -base64 32 | tr '+/' '-_' | tr -d '='`). This matters because the local backend PostgreSQL URL embeds the password. Do not reuse any development, Preview or Production credentials.
3. Start only the integration dependencies and application services:
   `docker compose -p rezo-market-integration -f infra/docker-compose.yml -f infra/docker-compose.integration.yml --env-file infra/.env.integration up -d postgres redis opensearch backend-svet vendure-server vendure-worker`
4. Inspect health before tests:
   `docker compose -p rezo-market-integration -f infra/docker-compose.yml -f infra/docker-compose.integration.yml --env-file infra/.env.integration ps`
5. Run the suite inside the isolated backend container:
   `docker compose -p rezo-market-integration -f infra/docker-compose.yml -f infra/docker-compose.integration.yml --env-file infra/.env.integration exec backend-svet npm run test:integration`
6. Tear down and delete only disposable integration volumes after reviewing test artifacts:
   `docker compose -p rezo-market-integration -f infra/docker-compose.yml -f infra/docker-compose.integration.yml --env-file infra/.env.integration down -v`

The overlay uses loopback-only host ports (PostgreSQL 127.0.0.1:15433, Redis 127.0.0.1:16380, OpenSearch 127.0.0.1:19201/19601, Vendure 127.0.0.1:13002, backend 127.0.0.1:13000), separate named volumes, no Telegram credentials and Telegram dry-run. Vendure schema synchronization is enabled only against the disposable integration database. The regular compose file and all Preview/Production resources remain unchanged.

Important: this is a reproducible isolation recipe, not a claim that the stack has been started or tested. The overlay still needs a Docker Compose config validation and an actual isolated run on a machine with Docker.


The integration PostgreSQL initialization script applies the numbered application migrations 001–009 only when the isolated overlay sets `APPLY_SHOP_MIGRATIONS=true`. The regular development compose does not set this flag and therefore skips the script. The integration backend image uses a dedicated Dockerfile that includes the test directory; the normal backend image remains unchanged.

Before running `npm run test:integration`, the isolated Vendure and local REZO catalog must contain at least one matching, published, in-stock test product (same SKU/slug mapping) and Vendure catalog sync must have populated the isolated OpenSearch index. The current test suite intentionally verifies this prerequisite rather than creating arbitrary catalog data. This seed step is still manual; a deterministic Vendure+local catalog seed fixture is a remaining automation task.

The integration test now also repeats checkout with the same idempotency key and per-order access secret, asserting that the same local order and token are returned rather than creating a duplicate.


### Deterministic catalog setup for integration journey

The integration suite now starts by calling the existing authenticated `POST /api/admin/integrations/vendure/import-seed` endpoint. This imports the backend's active seed categories/products into the isolated Vendure instance, creates the KZ zero-tax/pickup/manager-payment test commerce settings when missing, and rebuilds the isolated OpenSearch catalog projection. The suite asserts that categories, products and indexed documents were actually created before it attempts catalog search and checkout.

This reuses the existing idempotent seed importer instead of maintaining a second divergent fixture. It is safe only because the test guard requires an explicitly isolated Vendure/OpenSearch/database environment and the dedicated Compose overlay points all three services at disposable volumes/databases. Do not run this test against Preview or Production.


### Vendure → Neon catalog projection

The Vendure sync now also maintains the relational catalog projection in Neon/PostgreSQL, not just OpenSearch. For each enabled Vendure product with a SKU-bearing variant it upserts a category by slug, a local `shop_products` row with a stable `vendure_<id>` key and source metadata, and the website channel listing with price/stock. This is the local FK mapping required by `shop_order_items.product_id`; Vendure remains the source of truth and OpenSearch remains a rebuildable search projection.

The integration seed acceptance now requires all three outputs: Vendure products imported, OpenSearch documents indexed, and local catalog rows persisted. The initdb migration runner now connects as the isolated backend DB owner so newly created application tables are accessible to the backend role (rather than being owned by the PostgreSQL superuser).


### Currency precision correction

Vendure's default `MoneyStrategy` uses precision 2 and stores prices in minor units. The product importer now multiplies KZT major-unit prices by 100 before writing variants; checkout quotes divide the Vendure value by 100; OpenSearch and the local website-channel projection also expose KZT major units. The integration suite checks that catalog search price equals the checkout quote and that the persisted Vendure draft-order total divided by 100 equals the local order total. Reference: Vendure's [money handling documentation](https://docs.vendure.io/current/framework/core-concepts/money).


The isolated startup command includes both Vendure server and worker. The worker is required for the BullMQ-backed Vendure job queue; starting only the API server would leave queued background jobs unprocessed.


The E2E suite also validates that the order-tracking URL accepts the exact per-order secret and rejects a random secret. The account token and tracking token currently share the same random per-order secret; neither grants access to other orders.


### Phone OTP verification and customer cabinet

Migration `010_p3_phone_otp_verification.sql` adds hashed OTP challenge storage and `phone_verified_at`. Public endpoints:
- `POST /api/shop/account/request-otp` accepts a phone number, applies a maximum of three challenges per 15 minutes, stores only a keyed hash, expires challenges after five minutes, and returns the same response for known/unknown customer numbers.
- `POST /api/shop/account/verify-otp` allows at most five attempts, consumes the challenge once, marks the CRM phone verified, and returns a 30-day customer access token whose DB record has `order_id=NULL`.
- `GET /api/shop/account/orders` now returns up to 100 orders only for that verified customer token. Existing checkout tokens remain restricted to their own order.

SMS delivery uses an explicit generic HTTP adapter configured with `SMS_API_URL` and `SMS_API_TOKEN` (Bearer token, JSON `{to,message}`). No SMS provider is assumed or hardcoded. If it is not configured, the request fails closed with 503. In the disposable integration overlay only, `SMS_DRY_RUN=true` permits a test challenge; the debug code is exposed only when the database isolation flag and isolated environment are both set. Never set these flags outside disposable integration.

The integration env template includes a separate `OTP_SECRET`; use a unique URL-safe random value, never a development/Preview/Production secret. Real SMS provider credentials and a real delivery test are still required before enabling OTP in Preview or Production.


OTP request creation serializes per normalized phone number with a PostgreSQL advisory transaction lock, so concurrent requests cannot bypass the three-per-15-minute limit. Challenge verification locks the selected challenge row; successful codes are consumed exactly once.


### Verified customer token scope hardening

Migration 010 also adds an explicit access-token `scope` (`order` by default, or `customer` only after OTP). Cabinet lookup requires either a non-null order binding or a `customer` scope joined to a CRM profile with `phone_verified_at`. Legacy tokens with a null order binding are therefore not silently upgraded into customer-wide access. Per-order checkout tokens remain limited to one order.


The storefront `/account` page now offers phone-based account recovery: request a code, verify it, save the returned customer-scoped token locally, then load the full verified order history. The existing per-order checkout token still loads only its single order until the customer completes OTP.


### Customer addresses and favorites (P3.4)

Migration `011_p3_customer_addresses_favorites.sql` adds per-customer saved delivery addresses and favorites. The verified-only account API exposes profile data, creates/deletes addresses (including a serialized single-default-address update), and adds/removes active published catalog products from favorites. The storefront account page now displays addresses and favorites, supports adding/removing addresses and removing favorites; product cards expose a favorites action. Order-scoped checkout tokens cannot use these customer-wide APIs until OTP verification.


The integration Compose overlay uses the Compose `!override` tag for every published port list. This replaces, rather than merges with, the development stack's default host ports, ensuring the isolated stack publishes only its dedicated loopback addresses.


OTP delivery failures intentionally return the same generic 202 response as an unknown customer phone after provider configuration is validated. This avoids leaking whether a phone number exists in the CRM through delivery errors. Provider misconfiguration returns a uniform 503 before the customer lookup.


The integration test guard now also requires `SMS_DRY_RUN=true` and a dedicated `OTP_SECRET` of at least 32 characters before it will contact OTP endpoints.


Favorites accept either the local REZO product ID or the external Vendure product ID/slug/SKU and resolve it through the channel listing projection before writing the customer-owned favorite row. This keeps the public search ID space separate from the relational product foreign key.


### P3.5 — consent-aware sales automation

Migration `012_p3_marketing_consent_recovery.sql` adds marketing consent lifecycle fields, cart recovery linkage, and an audited manager task queue. Consent from checkout is stored as pending until phone ownership is verified by OTP; a verified customer can also explicitly opt in when saving a cart for a reminder. Unsubscribe is available in the customer cabinet and suppresses further opt-in activation until the customer explicitly opts in again.

The daily `/api/internal/cron/shop-automation` job:
- Creates an idempotent manager task for an opted-in, verified customer's saved cart after 24 hours of inactivity.
- Creates an idempotent repeat-purchase task 30 days after a completed order when the customer has no newer order.
- Does not send marketing SMS or Telegram messages automatically. The current implementation creates manager follow-up tasks only; direct campaigns require a selected SMS provider, compliance review and delivery/opt-out handling.

Admin API and UI expose customer segments (new, repeat, VIP by lifetime spend, dormant 90+ days), task queues and task status updates. The isolated E2E journey covers explicit consent, OTP verification, cart recovery and task creation. Migration 012 is committed only and has not been applied to Preview or Production.

Cart activity timestamps are refreshed by a database trigger on cart-line insert/update/delete, so the 24-hour inactivity window starts from the latest actual cart change, not from the original session creation. The isolated test stack can set `SHOP_CART_ABANDONED_HOURS=0` to test the scheduler immediately; outside the isolated environment the code always uses 24 hours. The initial VIP segment threshold is 100,000 ₸ lifetime spend and should be tuned against real sales data.


## Branch status correction — 2026-12-19

This document is an implementation checkpoint and retains its original branch/deployment notes as historical context. The canonical project branch is now `main`; the P2–P3 QA snapshot was promoted there at `fc7cacb6412d006d57e58e577feb5e099de202d8`. Any statement above that new changes must remain only on `rezo-market` is superseded.

The promotion does not mean the P3 runtime acceptance is complete. The latest isolated commerce E2E run failed at catalog provider selection (`neon` returned instead of `opensearch`), with dependent checkout/account test failures. Production, live database migrations and real external side effects remain outside this promotion. Current policy: [branching-and-release.md](branching-and-release.md).
