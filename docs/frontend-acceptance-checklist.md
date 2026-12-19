# REZO MARKET — Frontend acceptance checklist

This checklist is the acceptance contract for storefront frontend completion. A green syntax/unit-test job is not a substitute for browser acceptance.

## Automated CI
- [x] JavaScript syntax check for `script.js` and all top-level `src/*.js`.
- [x] HTTP client unit tests: headers, JSON success, HTTP errors, 204, malformed payload, network failure.
- [ ] Playwright browser smoke: homepage → product, catalog → category, product → cart.
- [ ] Checkout request and idempotency behaviour under mocked success, validation failure, 5xx and network loss.
- [ ] Cart session persistence across reload and browser context.
- [ ] XSS payload rendering checks for category/product/cart/admin values.

## Manual browser acceptance (required before 100/100)
- [ ] Desktop: 1440, 1280, 1024 px.
- [ ] Tablet: 768 px.
- [ ] Mobile: 390, 360, 320 px; no horizontal overflow or clipped controls.
- [ ] Keyboard-only navigation, visible focus, skip link, dialog focus/escape behaviour.
- [ ] Screen reader landmarks, labels, status announcements and form errors.
- [ ] `prefers-reduced-motion` respected; no essential information conveyed only by animation.
- [ ] Header/footer/mobile navigation, direct URL open, back/forward, reload on nested routes.
- [ ] Catalog search, filters, sorting, pagination, empty and error states.
- [ ] Product detail, missing image, unavailable price/stock, external marketplace links.
- [ ] Cart add/update/remove, refresh persistence, API outage and retry.
- [ ] Checkout required fields, phone validation, repeated click, retry after timeout, confirmed order result.
- [ ] Account OTP, order history, favorites, address CRUD, expired token and logout.
- [ ] Selection form success, validation, double-submit prevention and server failure.
- [ ] Admin login/session expiry, permissions, import preview/confirm, CMS editing and API errors.
- [ ] Browser console: no uncaught exceptions, failed module loads or unexpected 4xx/5xx.
- [ ] Verify preview uses intended API base and never writes test data into Production.

## Supported browser matrix to verify
- [ ] Chromium desktop (current stable).
- [ ] Firefox desktop (current stable).
- [ ] Safari macOS / iOS Safari (current supported versions).
- [ ] Android Chrome (current supported version).

## Release gate
Frontend can be scored 100/100 only after all required automated checks pass and the manual browser acceptance items are evidenced on an isolated Preview environment. Until then, report a provisional score and list remaining checks explicitly.
