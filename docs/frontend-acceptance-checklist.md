# REZO MARKET — Frontend acceptance checklist

This checklist is the acceptance contract for storefront frontend completion. A green syntax/unit-test job is not a substitute for browser acceptance.

## Automated CI
- [x] JavaScript syntax check for `script.js` and all top-level `src/*.js`.
- [x] HTTP client unit tests: headers, JSON success, HTTP errors, 204, malformed payload, network failure.
- [x] Playwright browser smoke: homepage → product, catalog → category, product → cart, quantity update, item removal, checkout retry after 503, selection request and account OTP.
- [x] Checkout idempotency unit tests: success, network loss/retry with the same key, invalid success payload and changed basket.
- [x] Checkout integration: 503 retry with the same idempotency key.
- [ ] Checkout integration: validation-error rendering and correction flow.
- [x] Cart session storage persistence/migration, first-session concurrency and API response validation (unit tests).
- [x] Cart add/update/remove browser flow.
- [ ] Cart session persistence across a real browser reload and a new browser context.
- [x] CSS URL serialization regression test for CSS delimiter payloads.
- [x] XSS payload rendering in product cards, product detail, cart, category and admin CMS title.

## Manual browser acceptance (required before 100/100)
- [ ] Desktop: 1440, 1280, 1024 px.
- [ ] Tablet: 768 px.
- [x] Automated viewport overflow check on home at 390, 360, 320 px.
- [ ] Manual mobile review: 390, 360, 320 px; no clipped controls on every key page.
- [ ] Keyboard-only navigation, visible focus, skip link, dialog focus/escape behaviour.
- [x] Automated axe-core WCAG 2.1 A/AA scan on home, catalog, category, product, cart, selection, account and admin editor.
- [ ] Manual screen reader review: landmarks, labels, status announcements and form errors.
- [ ] `prefers-reduced-motion` respected; no essential information conveyed only by animation.
- [ ] Header/footer/mobile navigation, direct URL open, back/forward, reload on nested routes.
- [ ] Catalog search, filters, sorting, pagination, empty and error states.
- [ ] Product detail, missing image, unavailable price/stock, external marketplace links.
- [ ] Cart add/update/remove, refresh persistence, API outage and retry.
- [ ] Checkout required fields, phone validation, repeated click, retry after timeout, confirmed order result.
- [x] Account OTP request/verify, order history, address create/delete, favorite removal and logout browser flow.
- [ ] Account expired-token and profile-wide permission edge cases.
- [x] Selection form successful submission browser flow.
- [ ] Selection form invalid-field, double-submit and server-failure flows.
- [ ] Admin login/session expiry, permissions, import preview/confirm, CMS editing and API errors.
- [x] No uncaught page exceptions in automated browser smoke flows.
- [ ] Manual browser console review: no failed module loads or unexpected 4xx/5xx.
- [ ] Verify preview uses intended API base and never writes test data into Production.

## Supported browser matrix to verify
- [ ] Chromium desktop (current stable).
- [ ] Firefox desktop (current stable).
- [ ] Safari macOS / iOS Safari (current supported versions).
- [ ] Android Chrome (current supported version).

## Release gate
Frontend can be scored 100/100 only after all required automated checks pass and the manual browser acceptance items are evidenced on an isolated Preview environment. Until then, report a provisional score and list remaining checks explicitly.
