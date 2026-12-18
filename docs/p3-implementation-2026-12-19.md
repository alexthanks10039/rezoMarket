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
- Added a customer account access token (random bearer token; only SHA-256 hash is stored in PostgreSQL) with 180-day expiry.
- Customer account endpoint returns order history; storefront has a basic `/account` page and repeat-order action.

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
Creates `shop_customers`, `shop_customer_notes`, `shop_customer_access_tokens`, `shop_notification_outbox`, adds CRM/idempotency/tracking fields to `shop_orders`, indexes and audit triggers. It is committed only; it has not been run on Neon while Preview is frozen.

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
