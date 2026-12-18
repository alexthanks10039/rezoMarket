# Kaspi catalog import — REZO MARKET

Status: P0 import pipeline implemented in code and migrated on the isolated Neon preview branch. No real Kaspi product data has been imported yet because the supplied short shop URL is not readable in the connected session; an authorized CSV/JSON export or accessible product list is still required.

## Current repository findings

- Active branch: `rezo-market`.
- Frontend is a vanilla JavaScript SPA: `src/app.js`, `src/api.js`.
- Frontend catalog API currently uses:
  - `GET /api/shop/categories`
  - `GET /api/shop/products`
  - `GET /api/shop/products/:slug`
  - `GET /api/shop/search`
- Backend entry: `BOT TG/backend/src/index.js`; shop routes: `BOT TG/backend/src/shop/routes.js`.
- Existing admin product endpoints in shop routes:
  - `GET /api/admin/shop/products`
  - `POST /api/admin/shop/products`
  - `PATCH /api/admin/shop/products/:id`
  - `DELETE /api/admin/shop/products/:id`
- Existing catalog persistence/search uses Neon PostgreSQL and OpenSearch; Vendure remains a separate commerce core. The storefront catalog reads through the backend API.
- The P0 schema is applied only to Neon branch `rezo-market-p0-preview`; the Vercel Preview environment is configured to use that branch. Production database schema/data remain unchanged.
- P0 import service and admin API are implemented: preview, category mappings, history, row-level validation, duplicate detection and explicit approval.
- Vendure custom product fields are currently specialized for the previous assortment. They must not be treated as the canonical schema for the general REZO MARKET catalog.
- The existing seed file `vendure-svet/src/seed/salniki-products.json` is legacy seed data and is not a source for the new assortment.
- The Kaspi short URL supplied by the user could not be opened by the available web fetch/browser session. The connected Browser extension was unavailable. Therefore catalog size, categories, product list, prices, photos and pagination are **not yet verified**.

## Target import model

Keep a source-neutral catalog in the shop database. Do not make Kaspi-specific fields the only product identity.

Required product fields:
- `id`: internal stable ID
- `slug`: unique storefront slug
- `title`: product title
- `description`: cleaned description, optional
- `brand`: optional brand
- `sku`: seller SKU / vendor code, optional
- `categoryId`: mapped REZO MARKET category
- `price`: integer KZT amount, nullable until verified
- `currency`: KZT
- `images[]`: imported image records or approved image URLs
- `attributes{}`: source-neutral key/value characteristics
- `source.platform`: kaspi
- `source.url`: canonical product URL
- `source.externalId`: stable Kaspi product/seller identifier when available
- `source.lastSeenAt`: last successful source observation
- `source.lastImportedAt`: last successful import
- `status`: draft | published | archived
- `isDemo`: false for imported real products

Never use product title alone as a unique key. Prefer stable source ID + seller identity; otherwise use canonical URL and retain a collision review queue.

## Import workflow

Admin UI: `/admin` on the REZO MARKET Preview deployment. Enter the preview `ADMIN_KEY`, upload the CSV/JSON export or paste its contents, map Kaspi categories to REZO MARKET category slugs, inspect the dry-run report, then explicitly approve publication. The key is scoped to the `rezo-market` Preview branch only.

API contracts:
- `POST /api/admin/shop/imports/preview`
- `GET /api/admin/shop/imports` and `GET /api/admin/shop/imports/:id`
- `GET /api/admin/shop/imports/category-mappings`
- `PUT /api/admin/shop/imports/category-mappings`
- `POST /api/admin/shop/imports/:id/approve` with `confirm: true`


1. Acquire source data through an allowed export or a browser session with access to the Kaspi catalog. Do not bypass login, anti-bot controls, CAPTCHAs or access restrictions.
2. Save a raw, timestamped snapshot separately from normalized records.
3. Parse product cards and pagination; record source URL, page number and extraction timestamp.
4. Normalize titles, whitespace, currency and characteristics without changing product meaning.
5. Download/store images only where permitted; otherwise preserve the source image URL with attribution/usage constraints noted.
6. Map Kaspi categories to REZO MARKET categories; unmapped categories remain pending review.
7. Validate required fields and flag missing price/image/title/link.
8. Deduplicate by source identity; never create a second product on repeat import.
9. Produce a dry-run report: new, updated, unchanged, duplicate candidates, invalid and removed-from-source.
10. Publish only after explicit admin approval. Missing products from one scan must not be auto-deleted; mark as not observed and review first.

## Price and availability rules

- Treat price and stock as observations, not permanent truth.
- Store `priceObservedAt` and `availabilityObservedAt`.
- Do not infer stock from a product card when the source does not show it.
- Do not overwrite a manually curated site price unless the import policy explicitly allows it.
- Keep the Kaspi URL as the purchase destination; checkout on REZO MARKET remains disabled for Kaspi-only products unless separately configured.

## P0 implementation status

- [x] Import CSV/JSON payload from the admin UI.
- [x] Dry-run preview with counts and row-level errors.
- [x] Category mapping with persistent mappings.
- [x] Duplicate detection by Kaspi external ID or canonical product URL.
- [x] Product data preview before publication.
- [x] Explicit approve-and-publish action.
- [x] Import history with timestamp, source, operator and counts.
- [x] Source-channel listing and price/availability observation history.
- [ ] Import the real Kaspi assortment after an accessible export/source is provided.
- [ ] Redeploy Preview after Vercel daily deployment quota resets so the latest admin UI and Preview `ADMIN_KEY` are active.

## Acceptance criteria

- A repeated import updates the same product rather than duplicating it.
- Every published imported product has a title, category, source URL and at least one valid image or an approved no-image state.
- Every displayed price has an observation timestamp and currency.
- Every product purchase button opens its own source product URL.
- Import is isolated from Production until preview validation and approval.
- Legacy demo products remain hidden and are not accidentally re-published.

## Remaining blockers before the first real import

1. The source catalog must be accessible in a connected browser session or supplied as an authorized CSV/JSON export. The provided short URL could not be opened by the available browser/web session.
2. The actual catalog must be inventoried: category count, product count, pagination and card fields. No real assortment size or price is assumed.
3. Confirm whether Kaspi product images/descriptions may be reused on the REZO MARKET website under the applicable terms and seller permissions.
4. Vercel's API deployment quota is exhausted for the current 24-hour window, so the latest frontend admin interface cannot yet be redeployed. The backend preview build is READY, but it predates the newly added admin UI and `ADMIN_KEY` environment variable.
