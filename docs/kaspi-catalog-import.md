# Kaspi catalog import — REZO MARKET

Status: implementation specification / pre-import audit. No Kaspi product data has been imported yet.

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
- Existing catalog persistence/search has a DB layer and OpenSearch integration, while Vendure is present as a separate commerce core. Current documentation says the storefront has not yet been switched fully to Vendure Store API.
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

## Required admin screens (P0)

- Import source: URL / uploaded CSV or JSON.
- Dry-run preview with counts and row-level errors.
- Category mapping.
- Duplicate review.
- Product preview/edit.
- Explicit approve-and-publish action.
- Import history with timestamp, source, operator and counts.

## Acceptance criteria

- A repeated import updates the same product rather than duplicating it.
- Every published imported product has a title, category, source URL and at least one valid image or an approved no-image state.
- Every displayed price has an observation timestamp and currency.
- Every product purchase button opens its own source product URL.
- Import is isolated from Production until preview validation and approval.
- Legacy demo products remain hidden and are not accidentally re-published.

## Blockers before the first real import

1. The source catalog must be accessible in a connected browser session or supplied as an authorized export.
2. The actual catalog must be inventoried: category count, product count, pagination and card fields.
3. Confirm whether Kaspi product images/descriptions may be reused on the REZO MARKET website under the applicable terms and seller permissions.
