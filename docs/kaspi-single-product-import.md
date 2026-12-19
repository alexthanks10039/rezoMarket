# Kaspi: end-to-end import of one product

This is the first complete product-card pipeline. It uses the selected seller offer from ACTIVE.xml for SKU, title, brand, price and stock. The Kaspi product URL is supplied alongside that offer, then the page parser enriches it with content and images.

## What the endpoint does

1. Parses the selected `<offer>` row from ACTIVE.xml and validates its seller SKU, title, brand, Almaty price and stock together with the Kaspi product URL.
2. Fetches the public Kaspi product page without browser automation, CAPTCHA workarounds or redirect tricks.
3. Extracts the title, brand, description, product characteristics and all discovered gallery image URLs.
4. Downloads every discovered original Kaspi gallery image (maximum 5 MB each; only Kaspi image hosts and image MIME types).
5. Writes image bytes into `shop_product_media` in Neon, not as hotlinks. Product cards receive stable same-site URLs at `/api/shop/media/:id`.
6. Saves/updates the product and Kaspi channel listing in one database transaction.

The importer stops rather than silently creating an incomplete card if description, characteristics or images were not extracted. It does not publish data received from the browser as product details: those fields are fetched server-side from Kaspi. The XML row is parsed server-side; SKU, title, brand, price and stock are not manually re-entered.

## Apply migration

Apply `database/migrations/014_kaspi_product_media.sql` to the target Neon database before calling the endpoint. No database migration or product import is run automatically by this code change.

## Endpoint

`POST /api/admin/shop/imports/kaspi/single-product`

Authentication: existing admin-key middleware.

Example payload for the Tesori row present in the 2026-12-19 ACTIVE.xml snapshot. Category is taken from Kaspi breadcrumbs; if Kaspi does not expose one, the importer creates an `Импорт Kaspi` fallback category. An existing REZO category slug can optionally be passed as `categorySlug`.

```json
{
  "confirm": true,
  "sourceUrl": "https://kaspi.kz/shop/p/konditsioner-dlja-bel-ja-tesori-d-oriente-talasso-terapija-760-ml-120475999/",
  "xmlOffer": "<offer sku=\"120475999_939488747\"><model>Tesori d’Oriente кондиционер Талассотерапия 760 мл</model><brand>tesori-1</brand><availabilities><availability available=\"yes\" storeId=\"398005_PP1\" preOrder=\"0\" stockCount=\"2.0\"/></availabilities><cityprices><cityprice cityId=\"750000000\">3100</cityprice></cityprices></offer>"
}
```

The admin key must be supplied through the same header already used by the shop admin API; do not put it in source code or commit it.

A successful response returns the product id, extracted description/specifications, number of locally copied images, same-site image URLs and the saved price/stock. HTTP 429 is surfaced to the caller; the operator must respect Kaspi's Retry-After and retry later.

## Important boundary

This first slice proves one full card. The media table in PostgreSQL is intentionally a simple first implementation for one/few products. Before importing thousands of cards, move binary files to object storage and keep the same `/api/shop/media/:id` URL contract. The XML-driven resumable queue, checkpoints and bulk admin progress are a separate scaling step; they are not claimed as implemented here.
