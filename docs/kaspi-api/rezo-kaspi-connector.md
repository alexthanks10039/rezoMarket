# REZO Kaspi Connector — P0 foundation

## Purpose
Build a REZO-owned connector that discovers public product data and seller offers, then passes only REZO's own offers into the existing catalog import pipeline.

## Important source boundary
This first implementation is transport-agnostic. It does **not** guess Kaspi's private endpoints, bypass authentication, or assume that Crawloop's undocumented internals are reusable. The network transport must be attached only after its endpoint, pagination, terms, and response contract have been verified against an approved source.

## Current implementation
- `merchant-catalog.js` normalizes product + offer payloads.
- Exact merchant ID filtering happens before an offer is emitted.
- Identity prefers the seller's merchant SKU; product ID is only a fallback and is not conflated with seller SKU.
- Pagination is guarded: repeated/missing cursors and max-page exhaustion fail the run instead of reporting an incomplete snapshot as complete.
- Raw product and offer payloads are retained for later audit.
- Unit tests cover merchant isolation and incomplete pagination.

## Verified REZO merchant reference
- Merchant storefront URL supplied by the owner: `https://kaspi.kz/shop/m/398005/products`.
- `KASPI_MERCHANT_ID=398005` is the merchant identifier embedded in that storefront route.
- A product offer URL supplied from the same storefront contains `productCode=120476063`, `masterSku=120476063`, and `merchantSku=120476063_201890721`. These are separate identifiers and must not be collapsed into one field.
- The `sessionId` query parameter is session/tracking context, not part of the merchant identity; do not persist it.

## Research findings (2026-12-19)
### Official Kaspi Shop API
- Public partner documentation describes API capabilities for adding products and processing/reading order data, but does not document a general endpoint to enumerate the seller's complete active catalog.
- The documented `GET /shop/api/v2/masterproducts/{id}/merchantProduct` resolves a seller product from a known order/master-product context; it is not a catalog discovery endpoint.
- Therefore the official API documentation currently does not establish a supported full-catalog read path.

### Public storefront/search discovery lead
- Third-party Kaspi scraper documentation exposes a `merchantId` filter mapped to Kaspi's `:allMerchants:<id>` search facet. This is evidence that public product-search results can be filtered by seller ID; it is **not** proof that every product in a seller's storefront can be enumerated.
- Another public scraper documents seller-profile URLs and search/category pagination constraints, but does not establish support for the `/shop/m/{id}/products` route as a complete, unbounded catalog feed.
- Search-based discovery may omit products outside the traversed categories/search result pages. It cannot pass the completeness gate until a full inventory count and pagination behavior are independently verified.


### Strongest public-source candidate: Crawloop actor
- The public `crawloop/kaspi-scraper` description says it accepts `merchantIds` and merchant URLs, reads public Kaspi catalog JSON endpoints, supports product details/specifications/gallery and seller offers, and paginates listings at 12 products per page with a configurable page cap.
- This is a useful implementation reference and a candidate for a controlled coverage experiment, not a production dependency or a verified completeness guarantee. Its page describes a public-data scraper, not a Kaspi-supported seller-catalog API.
- Acceptance experiment for merchant `398005`: run the merchant-specific input and compare the returned distinct product IDs + merchant SKUs against an authoritative REZO seller-cabinet export/count; sample-check product details and images; confirm every offer has `merchantId=398005`; repeat the scan to test stable pagination and disappearance handling. A capped/failed scan must never mark unseen products as removed.
- Prefer implementing our own adapter/transport after observing and validating the public response contract. Do not copy third-party source code or depend on undocumented behavior without a separate license and operational review.

### Current decision
`398005` is now the configured merchant identity candidate. No live transport is accepted yet. The next experiment must test public storefront discovery against several known REZO listings and compare coverage with the seller cabinet's authoritative product count. Never infer absence/removal from a partial search result.

No credentials or merchant IDs should be committed to Git.

## DTO identity
Preferred offer identity:
`(source='kaspi', merchantId, merchantSku)`.

Fallback:
`(source='kaspi', merchantId, kaspiProductId)` only when the seller SKU is genuinely absent. Such records must be marked as requiring identity reconciliation before publication.

## Not yet implemented / not claimed
- No live Kaspi endpoint is wired.
- No full-catalog completeness is proven.
- No product image download/storage is wired.
- No database writes or automatic publication are performed.
- No real-time event feed is claimed.
- No production scheduler is enabled.

## Next acceptance gate (P0.1)
1. Verify an approved catalog discovery source and its pagination contract.
2. Run against REZO's actual merchant ID.
3. Compare discovered offer count against the seller's known catalog count.
4. Verify that every returned offer belongs to REZO.
5. Determine whether seller SKU is exposed. If not, design a safe SKU reconciliation path.
6. Only then wire the adapter into import preview; never auto-publish the initial snapshot.
