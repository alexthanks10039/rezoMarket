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
- The official Kaspi Partner Guide says the Shop API is used to add products and process/read orders; it does not document a general endpoint to enumerate a seller's entire active catalog. Sources: [API overview](https://guide.kaspi.kz/partner/ru/shop/api/general/q3193), [product import schema](https://guide.kaspi.kz/partner/ru/shop/api/goods/q3223), [product creation](https://guide.kaspi.kz/partner/ru/shop/api/goods/q3219).
- The documented `GET /shop/api/v2/masterproducts/{id}/merchantProduct` resolves a seller product from a known order/master-product context; it is not a catalog discovery endpoint. Source: [merchant product from order](https://guide.kaspi.kz/partner/ru/shop/api/orders/q3208).
- Therefore the official API documentation currently does not establish a supported full-catalog read path. Seller-cabinet XLSX/XML export remains the official documented way to download own catalog/price-list data: [Kaspi price-list download](https://guide.kaspi.kz/partner/ru/shop/goods/price_list/q4025).

- Public partner documentation describes API capabilities for adding products and processing/reading order data, but does not document a general endpoint to enumerate the seller's complete active catalog.
- The documented `GET /shop/api/v2/masterproducts/{id}/merchantProduct` resolves a seller product from a known order/master-product context; it is not a catalog discovery endpoint.
- Therefore the official API documentation currently does not establish a supported full-catalog read path.

### Public storefront/search discovery lead
- Third-party Kaspi scraper documentation exposes a `merchantId` filter mapped to Kaspi's `:allMerchants:<id>` search facet. This is evidence that public product-search results can be filtered by seller ID; it is **not** proof that every product in a seller's storefront can be enumerated.
- Another public scraper documents seller-profile URLs and search/category pagination constraints, but does not establish support for the `/shop/m/{id}/products` route as a complete, unbounded catalog feed.
- Search-based discovery may omit products outside the traversed categories/search result pages. It cannot pass the completeness gate until a full inventory count and pagination behavior are independently verified.


### Strongest public-source candidate: Crawloop actor
- The public `crawloop/kaspi-scraper` description says it accepts `merchantIds` and merchant URLs, reads public Kaspi catalog JSON endpoints, supports product details/specifications/gallery and seller offers, and paginates listings at 12 products per page with a configurable page cap.
- Its current Actor page explicitly lists “Merchant catalog — All public listings for a Kaspi shop ID” and accepts `merchantIds`, `startUrls`, `productIds`, `scrapeProductDetails`, `scrapeOffers`, `maxOffersPerProduct` (up to 500), and `maxPagesPerQuery` (`0` means until empty). This makes it the first candidate for the full-storefront experiment, ahead of category-only search.
- The separate Input schema confirms `merchantIds` is specifically described as scraping that seller's public catalog; `startUrls` supports merchant profile URLs under `/shop/info/merchant/{id}/`. `maxItems` can be set up to 100,000; `maxPagesPerQuery` supports 0–200, where 0 means paginate until empty or the max-items cap.
- The published output schema exposes product `id`, `configSku`, `url`, `title`, `brand`, `images`, `description`, `specifications`, `offers`, and `offersCount`. It does not document a seller-specific `merchantSku` field. `configSku` is a Kaspi configuration/variant identifier and must not be mistaken for REZO's seller SKU.
- The actor page is explicit that it is unofficial, reads publicly accessible pages, and provides no warranty. Its visible community metrics are still very small (zero rating/reviews and two monthly active users at the time checked); this is an unverified dependency, not a production-grade SLA.
- Candidate smoke input for REZO's storefront (one run, bounded output, details and offers enabled):
\`\`\`json
{
  "merchantIds": ["398005"],
  "city": "750000000",
  "maxItems": 20,
  "maxPagesPerQuery": 2,
  "scrapeProductDetails": true,
  "scrapeOffers": true,
  "maxOffersPerProduct": 500
}
\`\`\`
- This input is an experiment template taken from the documented fields, not a completed run. If the Actor ignores `merchantIds` unless a merchant URL is also supplied, the documented merchant-profile URL shape is `https://kaspi.kz/shop/info/merchant/398005/address-tab/?merchantId=398005` (not the `/shop/m/{id}/products` storefront route) and can be passed in `startUrls` with the same low caps. Confirm the run's SUMMARY/log and every returned product/offer before trusting the filter.
- This is a useful implementation reference and a candidate for a controlled coverage experiment, not a production dependency or a verified completeness guarantee. Its page describes a public-data scraper, not a Kaspi-supported seller-catalog API.
- Acceptance experiment for merchant `398005`: run the merchant-specific input and compare the returned distinct product IDs + merchant SKUs against an authoritative REZO seller-cabinet export/count; sample-check product details and images; confirm every offer has `merchantId=398005`; repeat the scan to test stable pagination and disappearance handling. A capped/failed scan must never mark unseen products as removed.
- Prefer implementing our own adapter/transport after observing and validating the public response contract. Do not copy third-party source code or depend on undocumented behavior without a separate license and operational review.

### Second candidate: Yadroo Kaspi Product Search Scraper
- The public `yadroo/kaspi-kz-products` Actor documents a server-side `merchantId` filter mapped to Kaspi's `:allMerchants:` facet, plus `myMerchantId` fields for seller price/rank. This is a closer match to REZO ownership filtering than a generic keyword scraper.
- It documents 12 products per Kaspi request, `maxItems` up to 1,000 per search, and `maxPages` up to 200. The Actor can emit a `SUMMARY` with stop reasons, failed searches, filter counts, and request failures. Those limits mean a large catalog may require multiple category/search partitions and explicit reconciliation.
- The input contract requires at least one search query or category; `merchantId` is a filter, not a standalone merchant-catalog enumeration command. Therefore a full REZO inventory would require a complete category/search partition strategy (and proof that every category is covered), not just one request with `merchantId=398005`.
- Its `trackChanges` option emits `removed` only when every search was read to the end, nothing failed, and the run was not cut short by spending limit, timeout, or `maxTotalItems`. This is a useful safety design to reproduce in our own importer, not a substitute for our own completeness checks.
- The page also documents bounded change history (90 days / 20,000 entries per monitor key at default memory), so its built-in change tracker must not become REZO's source of truth.
- Public Actor page currently shows community-maintained status, zero rating/reviews, and very low usage. Treat the implementation as unverified until a controlled run passes our coverage test.
- Reference: `https://apify.com/yadroo/kaspi-kz-products`.

### Yadroo OpenAPI contract review (2026-12-19)
- The OpenAPI input schema confirms that `mode=search` requires a query or category; `merchantId` is a Kaspi search facet (`:allMerchants:<id>`), not an independent catalog-enumeration operation.
- A separate `myMerchantId` input requests seller-specific metrics (`myPrice`, `myRank`, `myDeliveryDays`, `sellersCount`) and is documented to fetch all sellers per product. It can help verify whether REZO sells a known product in Almaty, but the output schema does not document a seller SKU field.
- `includeOffers=true` returns the cheapest offers up to `offersLimit` (maximum 50), not a guaranteed complete seller list. It is therefore unsafe to require REZO's offer to appear in that array as the sole ownership check.
- The documented output includes product `id`, `title`, `brand`, `url`, `image` / `images`, `categoryPath`, `bestMerchantId`, `myMerchantId`, `myPrice`, `description`, `specifications`, and `offers` with merchant IDs/names/prices. The output schema does not list `merchantSku` or a per-seller offer SKU.
- Consequently, this Actor can be a discovery/enrichment source and a seller-presence check, but cannot currently satisfy REZO's preferred identity `(merchantId, merchantSku)` by itself. A stable mapping from Kaspi product ID to REZO merchant SKU must come from a separately verified source before production import.
- Controlled smoke-test input for the already-known product `120476063` (one product, Almaty only; no change tracking; no publication):
```json
{
  "mode": "products",
  "productUrls": ["120476063"],
  "cityId": "750000000",
  "myMerchantId": "398005",
  "includeOffers": true,
  "offersLimit": 50,
  "detail": true,
  "maxTotalItems": 1
}
```
- Expected interpretation: `myPrice != null` is evidence that the Actor sees a REZO offer for this product in Almaty; `myPrice == null` is inconclusive until the Actor's behavior and product/city matching are checked. Neither result establishes the REZO merchant SKU. Save the raw result and inspect whether the actual `merchantId=398005` offer is represented.
- This one-product test is a schema/ownership smoke test only. It does not test catalog discovery or completeness.

### Third-party SKU enrichment candidate: API Maxxing Product Details Actor
- The Actor exposes a dedicated `productOffers` operation and its legal/data notes explicitly list `merchantSku` among fields that can occur in public Kaspi seller-offer data. This is the first published schema found in this research that explicitly names `merchantSku`.
- Its `merchantIds` input is documented for the `productAvailability` stock-check operation, not as a filter for `productOffers`. For the offer test, retrieve the product's seller offers and filter the returned rows by exact `merchantId=398005` locally.
- Controlled test for the known product: `operation=productOffers`, `productCode=120476063`, `cityId=750000000`, `maxItems=120`, then inspect whether the offer with `merchantId=398005` contains `merchantSku=120476063_201890721`. This tests a known mapping only; it is not a catalog discovery source.
- The Actor is community-maintained and currently shows zero users/ratings on its public page. Treat it as an experimental field-validation source, not a trusted production dependency. It is also a separate paid Actor from Crawloop.
- Reference: `https://apify.com/apimaxxing/kaspi-kz-product-details-scraper`.

### Candidate comparison and experiment order
1. Test Crawloop first with `merchantIds=["398005"]`, Almaty, `maxItems=20`, `maxPagesPerQuery=2`, details and offers enabled. Inspect run logs/SUMMARY, product rows, seller offers, and whether the exact storefront URL is needed.
2. Test API Maxxing `productOffers` for the known `productCode=120476063`; filter the result by exact `merchantId=398005` and verify whether `merchantSku=120476063_201890721` is actually returned.
3. Test Yadroo on the same known product with `myMerchantId=398005` as an independent seller-presence and price check.
4. Compare distinct product IDs and verified seller SKUs against an authoritative count/list from the REZO seller cabinet. Repeat the Crawloop full scan and inspect stable pagination.
5. If the actors expose only Kaspi product IDs/config SKUs and no merchant SKU, do not silently use those as a seller SKU. Keep identity provisional and block production publication until a safe reconciliation source is found.
6. A successful sample run proves connectivity and field shape only. It does not prove complete catalog coverage.

### Current decision
`398005` is now the configured merchant identity candidate. No live transport is accepted yet. The next experiment must test public storefront discovery against several known REZO listings and compare coverage with the seller cabinet's authoritative product count. Never infer absence/removal from a partial search result.

Never commit Kaspi API tokens, Apify tokens, cookies, session IDs, or other secrets. The public storefront merchant ID `398005` is not an authentication secret.

## Existing REZO importer integration blocker
The current `BOT TG/backend/src/shop/catalog-import.service.js` is not yet safe to receive raw Kaspi Actor rows:
- Preview identity currently matches by Kaspi external product ID or normalized product URL; it does not include `merchantId` or seller SKU in the lookup key.
- The preview records a missing `sku` as a warning, not a blocking error.
- The approval path writes the product and channel listing as `published`; it does not independently verify that the raw offer belongs to merchant `398005`.
- Therefore a raw product row from Crawloop/Yadroo must not be passed directly to the existing preview/approval pipeline. A shared Kaspi product card can otherwise be mistaken for a REZO offer.
- Before integration, add a Kaspi-specific ownership envelope and validation gate: require exact `merchantId=398005`; require a verified seller offer; retain `kaspiProductId`, `configSku`, and `merchantSku` as distinct fields; reject unresolved ownership/SKU records from publication. The generic importer may continue to handle other supported sources independently.
- Initial snapshot should enter preview only. Approval must remain an explicit operator action; the connector itself must never call approval or publish automatically.

## DTO identity
Preferred offer identity:
`(source='kaspi', merchantId, merchantSku)`.

Fallback:
`(source='kaspi', merchantId, kaspiProductId)` only when the seller SKU is genuinely absent. Such records must be marked as requiring identity reconciliation before publication.



### P0 safety hardening (2026-12-19)
- The adapter now accepts seller SKU only from explicit `merchantSku` / `merchant_sku` fields. Generic `sku` and `code` are deliberately not treated as merchant SKU because their semantics are not established by the candidate Actor output contract.
- Each normalized offer carries `ownershipVerified=true` only after its own offer row explicitly contains the configured merchant ID and passes exact-match filtering.
- `assertCompleteMerchantSnapshot` remains a pagination/snapshot integrity check. It does not by itself authorize import.
- New `assertImportableMerchantSnapshot` is the stricter import gate: exact merchant ownership plus non-empty explicit seller `merchantSku` are mandatory. A row with only Kaspi product ID, config SKU, generic SKU, or code is blocked from import.
- Unit tests were added for missing seller SKU and ambiguous generic `sku` / `code` fields. They have not yet been executed in this environment; do not mark the gate as test-passed until CI or a local Node test run confirms it.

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


## Free-only constraint (user decision, 2026-12-19)

This integration must use **zero-cost components and execution paths only**. Do not start paid Apify Actors, paid scraping APIs, paid SaaS trials, or metered services. Do not incur even a small one-off charge without a separate explicit change to this constraint.

### Candidate decision under the free-only constraint
- Reject Crawloop, Yadroo, and API Maxxing Apify Actors for implementation: they are external hosted Actors with usage-based / paid execution paths. Their public schemas remain useful as research references only; they are not approved runtime dependencies.
- Prefer a self-hosted adapter in the existing REZO backend using Node.js built-ins / already-installed dependencies, subject to legal and technical review of public Kaspi pages and endpoints. No new paid infrastructure.
- Public open-source Kaspi parsers may be inspected and selectively adapted, but must be audited for maintenance, license, dependencies, endpoint behavior, merchant ownership fields, and rate-limit handling before any code is copied or used.
- Candidate research repositories: `mkhamzanov/kaspi-parsing-examples` (category-tree parsing example) and `sup1p/kaspi-parse-product` (product/offer parsing service). Neither is approved as-is: the first is a narrow category example; the second is a separate Python/PostgreSQL service and its merchant-offer coverage and license need verification. Reuse concepts only after review; do not add a second stack unnecessarily.

### Official API boundary
- Kaspi's published seller API guide says the seller token is generated in the seller cabinet and describes API actions for adding products and processing / retrieving orders. It documents a seller-product lookup from a known order's master product ID, returning seller code, name and brand; it does not document a general endpoint for enumerating the seller's entire catalog.
- Therefore, the official API remains the preferred authenticated integration where supported, but it is not currently a confirmed solution for the initial full-catalog read. Do not invent undocumented endpoints or treat product-import schema endpoints as catalog-read endpoints.
- Public page parsing is a fallback research path, not yet approved for production. It must respect access controls, terms, robots/rate limits where applicable, and must stop rather than bypass authentication, CAPTCHA, or anti-bot protections.

### Free implementation plan
1. Inspect the existing REZO backend dependencies and runtime; avoid adding paid or unnecessary infrastructure.
2. Build a local fixture-based parser test harness from public page structures and known REZO product URLs. No paid service calls.
3. Investigate whether the public merchant storefront exposes a complete paginated listing for merchant ID `398005`; verify pages, counts, and seller-specific SKU fields. If it does not, record the blocker rather than infer a complete catalog.
4. Keep the strict import gate: exact merchant ID and explicit seller `merchantSku` are mandatory for automatic import. Product ID/config SKU alone are insufficient.
5. Only after the free discovery path proves completeness and identity, connect it to preview-only import. Synchronization is a later stage and must not infer deletions from partial scans.

No free public source has yet been proven to provide a complete REZO merchant catalog plus seller SKU. This remains the primary P0.1 research blocker.

### Free open-source implementation audit (2026-12-19)

The free-only requirement was applied to candidate code as well as hosted services. No external parser has been copied into REZO.

| Repository | What the public code documents | Reuse decision |
|---|---|---|
| mkhamzanov/kaspi-parsing-examples | Python example for category-tree discovery through public /yml/main-navigation/.../desktop-menu and /yml/product-view/pl/filters. Root README declares MIT. Helper code sets verify=False and disables SSL warnings. It is a category parser, not a merchant inventory or seller-SKU importer. | Research reference only. Do not copy the insecure TLS setting. Category discovery alone cannot enumerate REZO offers. |
| sup1p/kaspi-parse-product | Separate Python 3.13+/FastAPI/Playwright/PostgreSQL service. README claims product details and seller offers, but the repository root listing reviewed here does not expose a LICENSE file. | Do not copy or add as a second service. License is unverified; architecture duplicates existing Node/PostgreSQL backend. Its README does not establish full merchant-catalog discovery or seller SKU completeness. |
| alrvmi/kaspi-parser | Small Go service retrieves seller offers for a known product/article ID and can paginate offers. README response example documents merchant name and price. Root listing reviewed here does not expose a LICENSE file. | Not a full catalog solution; merchant ID and merchant SKU are not documented in its output contract. Do not copy without license verification. |
| abdymazhit/kaspi-analyser | Go-based Kaspi parser with more repository activity than the tiny examples; public root listing reviewed here does not expose a LICENSE file. | Candidate for further source review only. No evidence yet that it enumerates one merchant's full catalog or returns seller SKU. |

### REZO runtime fit

- Existing backend package declares Node.js 22 and already uses native platform APIs plus Express/PostgreSQL. Node 22 provides built-in fetch; the Kaspi connector should not add Python, Go, Playwright, Docker services, or paid infrastructure unless a proven technical need appears.
- The existing backend dependency manifest does not list a dedicated scraping client. The preferred first experiment is a small isolated Node transport using built-in fetch, bounded timeouts, low concurrency, explicit response validation, and fixture-based tests. It must be enabled only for public, accessible endpoints whose terms and behavior have been reviewed.
- The category-tree example suggests public catalog navigation data exists, but category discovery is not the same as merchant-filtered product discovery. The :allMerchants:398005 facet appears in third-party scraper documentation; it still needs direct, free verification against Kaspi's public response and cannot be treated as a complete inventory feed.
- A public offers endpoint for a known product may reveal merchant IDs, names, and prices, but unless it returns a seller-scoped SKU, it cannot satisfy the strict REZO identity gate. The known 120476063 / 120476063_201890721 pair remains the control sample.

### Updated free-only decision

1. Do not use any hosted scraping Actor or metered third-party API.
2. Do not import third-party code without a verified permissive license and a code/security review.
3. Continue with the existing Node 22 backend and zero new runtime dependencies.
4. First validate public category/search discovery and seller-offer response shapes using a small read-only experiment. No CAPTCHA bypass, private endpoints, cookies, or access-control circumvention.
5. Until the response contains an exact seller identity and seller SKU, keep the connector in research/fixture mode. Do not claim full catalog coverage or enable publication.
### Additional free technical lead: public offers request contract

Source reviewed: alrvmi/kaspi-parser, files internal/kaspi/client.go and models.go (source review only; repository root listing has no LICENSE file, so no code reuse).

- The repository calls `POST https://kaspi.kz/yml/offer-view/offers/{productId}` with a JSON body containing `cityId`, `id`, `limit`, `page`, `sortOption`, and `merchantUID` (array).
- Its response model includes `offersCount` and offer fields `merchantId`, `merchantName`, `merchantRating`, `merchantReviewsQty`, `price`, and delivery fields.
- This is materially useful: the request contract includes a seller-filter parameter named `merchantUID`, and the response includes seller `merchantId`. It suggests a free, direct, read-only validation route for the already-known product `120476063` with the REZO merchant filter, if Kaspi currently accepts the documented-by-code request shape.
- It does not expose `merchantSku` in the inspected response model and requires a known product ID. It therefore cannot discover the full REZO catalog or prove seller SKU mapping by itself.
- The third-party implementation has reliability defects for production use: it hard-caps pages at 100, uses only 5 offers per page, continues after page failures (which can silently produce incomplete data), and its public output strips merchantId even though the internal response model has it. These behaviors must not be copied.
- The source also sends a storefront city cookie and browser-like headers. Do not copy cookies or emulate browser identity automatically; first validate the current public contract and Kaspi access rules. No authentication or anti-bot bypass is permitted.

### Next zero-cost validation sequence

1. Use the known product `120476063` and city `750000000` to inspect whether the public offers request accepts `merchantUID=["398005"]` and returns an offer whose response `merchantId` is exactly `398005`.
2. Compare that response against the known storefront pair and check whether any seller SKU is actually present in the raw offer JSON. Do not infer `merchantSku` from the product ID.
3. If this succeeds, implement only a narrow Node 22 read-only offer lookup with strict timeout, response schema validation, and no retries that amplify load. Add fixtures from the observed response before enabling it.
4. Separately investigate product discovery through Kaspi's public search/category results with the `:allMerchants:398005` facet. The offer endpoint alone is not a catalog enumerator.
5. If either endpoint requires login, CAPTCHA, private credentials, or bypassing a block, stop and mark the route unsupported.

### P0.2 — import-boundary hardening (2026-12-19)
- The catalog import normalizer now rejects Kaspi rows unless merchant ID is exactly the REZO merchant `398005`, `ownershipVerified=true`, a seller `merchantSku` exists, and a raw seller-offer object independently carries the same merchant ID and SKU.
- Generic `sku` / `code` fields remain insufficient. The Kaspi seller SKU is mapped to the internal product SKU and channel `external_sku`; the Kaspi product ID remains a separate external product identifier.
- Approval repeats the ownership/SKU checks immediately before database writes. A malformed or edited preview row is skipped rather than published.
- Existing-product matching is now seller-scoped: it requires `last_source_snapshot.merchantId=398005` and matches by product ID, URL, or seller SKU. Shared Kaspi product IDs can no longer cause a cross-seller update.
- Added unit tests for exact merchant match, foreign seller, missing ownership proof, generic SKU ambiguity, missing product ID, raw-offer mismatch, and missing raw-offer evidence.
- These checks harden the import boundary; they do not create a live Kaspi transport or prove that Kaspi returns the raw seller SKU. Live import remains blocked until a real public response is independently validated.
## Resumable owner workflow (2026-12-20)

The owner-only admin panel exposes the resumable discovery workflow under **Импорт Kaspi · REZO MARKET**.

1. Create a job with a bounded batch size (5 or 10). Details enrichment is optional; when enabled, the job is capped at 10 offers per run.
2. Run one stage at a time. A successful stage creates a preview batch and persists the next page/product offset. The job does not publish or approve products.
3. Inspect the preview batch, including invalid rows, warnings, ownership fields, category mapping and image coverage.
4. Approve an individual preview batch only after explicit operator confirmation. Approval is a separate write operation.
5. If Kaspi responds with HTTP 429, the job stores the server-provided retry time (or a conservative fallback) and the resume cursor. Do not manually retry before the cooldown expires. The importer does not rotate identities, proxies or credentials to evade throttling.

### Crash/retry safety

- Each job stage derives a stable preview-batch ID from the job ID, page and product offset.
- The preview insert uses `ON CONFLICT(id) DO NOTHING`; if a committed batch already exists for that stage, it is loaded instead of inserting a second copy of its rows.
- This protects the preview database from duplicate batches if the process stops after the preview transaction commits but before the job checkpoint is updated. A retry may still need to re-read Kaspi before it can reattach the existing batch; it must respect any 429 cooldown.
- The job lease is 15 minutes. An expired running lease can be claimed again; an active lease cannot be run concurrently.

### Database and environment gates

- Migration `014_kaspi_resumable_import_jobs.sql` must be applied to the intended **preview** database before using job endpoints. It has not been applied by this code change.
- All job endpoints and batch approval are owner-only. Manager/editor access is denied server-side, not merely hidden in the UI.
- The workflow is a bounded discovery/preview process. A page sample or reported public search total is not proof of complete seller inventory.
- Production DB writes, catalog imports, production deployments and migration execution remain separate operator-approved actions.
