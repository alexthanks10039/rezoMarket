# REZO MARKET — P2 continuation

Дата: 2026-12-18  
Git branch: `rezo-market`  
Database project: `rezo-market`  
Database migration: `006_p2_content_orders_settings.sql`

## What was added

### Persistent admin operations
- Admin order list now reads from `shop_orders` and `shop_order_items` in Neon, not the process-local in-memory store.
- Order status changes are persisted in Neon and written to the admin change log.
- Added a searchable admin audit-history endpoint and UI with entity filter, before/after JSON snapshots, actor and timestamp.
- Supported order statuses: `new`, `confirmed`, `processing`, `shipped`, `completed`, `cancelled`, `refunded`.
- Selection requests can be listed and their workflow status updated.
- Analytics summary reads real event rows from Neon for the last 30 days.

### Store settings
- Admin can read and update the store's company name, phone, WhatsApp, Telegram, email, address, working hours, manager and demo-mode flag.
- Public API exposes only contact/store fields; it does not expose the internal demo-mode flag.

### Content CMS
- Added `shop_content_pages` for slug-addressable pages with draft/published/archived status and SEO metadata.
- Admin can create, edit and archive pages.
- Public endpoint returns only active, published pages.
- Storefront renders published pages at `/page/:slug`; page content is escaped and rendered as plain text with line breaks, not arbitrary HTML.

### Channel administration
- Admin can rename and activate/deactivate configured sales channels.
- Existing channel settings are preserved when editing the title or active state.

### Catalog CRUD refinements
- Product editor now includes dimensions, unit, tags, analogs and JSON specifications.
- Demo state is preserved when editing a product.
- Demo and real products can both be archived; archival is soft, not physical deletion.
- Product image validation now validates the actual HTTPS URL string.

## Database migration

Migration 006 is additive and was applied to the isolated Neon Preview branch `rezo-market-p0-preview` (`br-quiet-hall-bh0wetue`) only. It adds the content pages table, supporting indexes and audit triggers for orders, store settings, sales channels, selection requests and content pages. Neon Object Storage is enabled on this branch and the `rezo-market-media` public-read bucket is provisioned.

Production Neon branch `main` was not modified.

## API surface added

- `GET /api/admin/shop/orders`
- `PATCH /api/admin/shop/orders/:id/status`
- `GET /api/admin/shop/settings`
- `PUT /api/admin/shop/settings`
- `GET /api/admin/shop/pages`
- `POST /api/admin/shop/pages`
- `PATCH /api/admin/shop/pages/:id`
- `DELETE /api/admin/shop/pages/:id` (soft archive)
- `PUT /api/admin/shop/channels/:code`
- `GET /api/admin/shop/selection-requests`
- `PATCH /api/admin/shop/selection-requests/:id`
- `GET /api/admin/shop/history` (audit log, optional `entity_type` filter)
- `GET /api/admin/shop/analytics`
- `GET /api/shop/pages/:slug` (published only)
- `GET /api/shop/settings` (public contact fields only)

Admin routes continue to require the configured `ADMIN_KEY` in the `x-admin-key` header. The key is kept in browser session storage. This is a shared-secret admin gate, not yet multi-user role-based authentication; Neon `shop_admin_users` is not wired into login.

## Remaining P2 acceptance work

1. Deploy a Preview build and verify the authenticated CRUD flow in a real browser.
2. Verify the Preview deployment's `DATABASE_URL` targets the Preview Neon branch.
3. Test create/edit/archive/publish for products, categories and content pages.
4. Test persisted order status updates and audit history.
5. Test settings and channel updates, then reload the admin panel to confirm persistence.
6. Connect public store settings to the contact/footer components.
7. Add media upload storage; current product images still use HTTPS URLs.
8. Connect external CRM and Telegram workflows to the same durable order/selection records.

Production deployment and Production database remain unchanged.
