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

## Required environment
- `KASPI_MERCHANT_ID`: exact REZO seller ID, verified by the shop owner.
- A transport implementing `fetchPage({ cursor, page, pageSize, merchantId, signal })` and returning `{ items, nextCursor, hasMore }`.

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
