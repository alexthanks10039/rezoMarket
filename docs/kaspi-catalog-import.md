# Kaspi catalog import — REZO MARKET

Status: P0 Kaspi XML import is implemented on an isolated feature branch with file upload, preview, explicit confirmation, SKU-based upsert, price/stock/availability observations, and safe deactivation of missing SKUs. The source feed does not contain product URLs or images; new products use the explicit `Без категории` bucket and the storefront's no-image fallback. No descriptions or images are fabricated.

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
- The complete `ACTIVE.xml` feed is available in the repository. Its parsed contents are 1,323 offers, 1,323 unique SKUs, one missing model/title, and no product URLs, category tags or image URLs.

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

Admin UI: `/admin` on the REZO MARKET Preview deployment. Admin users can upload `ACTIVE.xml`, inspect the SKU-based dry-run report, then explicitly confirm the import. The existing CSV/JSON workflow remains available separately.

API contracts:
- `POST /api/admin/shop/imports/preview` (JSON/CSV-normalized rows)
- `POST /api/admin/shop/imports/xml-preview` (`Content-Type: application/xml` or `text/xml`, admin key required; accepts up to 5 MB and up to 5,000 offers)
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

Validation is run in CI for the PR head; the isolated Neon Preview DB remains the only permitted import target.

- [x] Import CSV/JSON payload from the admin UI.
- [x] Dry-run preview with counts and row-level errors.
- [x] Persistent Kaspi-to-store category mapping.
- [x] Duplicate detection by Kaspi external ID or canonical product URL.
- [x] Product preview before publication.
- [x] Explicit approve-and-publish action.
- [x] Import history and price/availability observations.
- [x] Public catalog queries exclude demo/legacy records.
- [x] Unknown stock remains distinct from confirmed out-of-stock.
- [x] Import rejects non-KZT prices and non-HTTPS image URLs.
- [x] Parse Kaspi XML offers, merchant ID, SKU, model, brand, city price, availability, stockCount, preOrder and storeId into an import preview.
- [x] Add admin XML file upload, preview and explicit confirmation.
- [x] Import/update by merchant-scoped SKU, preserving curated descriptions and images on existing products.
- [x] Deactivate missing merchant SKUs after a confirmed full feed; never delete them.
- [x] Use `Без категории` and an empty image list/no-image fallback rather than inventing category or image data.
- [ ] Enrich XML rows with canonical Kaspi product URLs, categories and permitted images before publication.
- [ ] Run unit tests and authenticated end-to-end preview/approval against the isolated Neon Preview DB.

## P1 storefront status

- [x] Homepage banner and product showcase.
- [x] Catalog search, brand/stock/price filters, sorting and pagination.
- [x] Category pages with brand/price filters, sorting and pagination.
- [x] Product details with external marketplace purchase links.
- [x] Cart/order request flow for site-channel products.
- [x] About, how-to-order, delivery, payment, returns and exchange pages.
- [x] Dynamic title/description, canonical URL and robots metadata.
- [x] Responsive styles for category filters and buyer information pages.
- [x] Removed the unverified placeholder WhatsApp phone number; contact actions now lead to the request form.
- [ ] Visual QA on desktop and mobile in a real browser.

## Acceptance criteria

- A repeated import updates the same product rather than duplicating it.
- Every published imported product has a title, category, source URL and at least one valid image or an approved no-image state.
- Every displayed price has an observation timestamp and currency.
- Every product purchase button opens its own source product URL.
- Import is isolated from Production until preview validation and approval.
- Legacy demo products remain hidden and are not accidentally re-published.

## Release state — 2026-12-18

- Branch: `rezo-market`.
- Latest Preview code commit: `5ec11d63a38e6323d15bee13b687c36a6b4c56db` (subsequent commits update documentation only).
- Frontend version: `1.6.0`.
- Last READY Preview deployment: `rezo-market-3873ig3iu-alexthanks10039.vercel.app`, commit `5ec11d63a38e6323d15bee13b687c36a6b4c56db`.
- A newer READY Preview deployment now exists on commit `5ec11d63a38e6323d15bee13b687c36a6b4c56db`: `https://rezo-market-3873ig3iu-alexthanks10039.vercel.app`. It includes the latest P0/P1/P2 code changes. Runtime smoke checks confirm public catalog returns HTTP 200 with no demo products and admin import endpoints require authentication.
- An explicit Vercel deployment API request can still be rate-limited (`api-deployments-free-per-day`, HTTP 402), although Git integration has already produced a newer READY Preview. Production was not deployed or modified.
- Preview DB branch `br-quiet-hall-bh0wetue`: 0 real published products, 14 legacy demo products, 0 import batches, 0 source observations. Public catalog API returns an empty product list rather than exposing those demo records.
- Unauthenticated import-history request returns HTTP 403 `Admin key required`.

## Remaining blockers before P0 can be closed

1. The supplied Kaspi short URL is not accessible through the connected browser or web fetch. Provide an authorized CSV/JSON export or an accessible catalog page.
2. Inventory the real assortment and verify its categories, products, prices, photos and source links. No assortment size or price is assumed.
3. Confirm permission to reuse Kaspi product images/descriptions on REZO MARKET.
4. After the Vercel deployment quota resets, deploy latest branch commit `d1c5069`, then run authenticated import preview, approval and post-import storefront checks.
5. Perform visual QA on mobile and desktop; current checks are source syntax and HTTP/API smoke tests, not a full interactive browser test.
