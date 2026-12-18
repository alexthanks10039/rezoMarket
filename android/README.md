# Rezo Market Offline Android

Android preview build: the web frontend is served by an embedded NanoHTTPD instance on `127.0.0.1:8765`. All `/api/*` calls are handled locally by `LocalApi` and persisted in an Android SQLite database. No external API server or cloud database is required for the local preview.

## Build

From the repository root:

```bash
cd android
gradle assembleDebug
```

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

GitHub Actions builds the same APK on pushes to `feature/android-offline-apk` and stores it as `rezo-market-offline-debug-apk`.

## Local preview features

- Catalog: categories, product list, search, category filters and product details.
- SQLite catalog persistence and local product/category CRUD.
- Cart sessions, quantity updates and delete operations.
- Checkout quote and order creation, with order persistence.
- Customer records generated from orders; OTP preview login uses code `123456`.
- Account profile, orders, addresses and favorites in local storage.
- Selection requests and analytics events.
- Admin: product/category CRUD, orders and status updates, customer details/manager/notes, store settings, content pages, sales channels, selection requests, analytics, automation task status, change history, media uploads and import preview/approval.
- Demo catalog is seeded on first launch.

## Open the admin panel

Open the admin section from the shop UI. You can enable **Dev Mode** for a quick local preview or sign in with the local preview account:

- Login: `admin`
- Password: `rezo-local-2026`

The local account is for this offline preview only and is not a production authentication system.

## Offline-only limitations

This APK is a local preview environment. Telegram messages and external marketplace synchronization cannot be delivered without connectivity and credentials; order/selection notifications are stored in the local outbox. The AI assistant returns an offline guidance message rather than calling a hosted model. Kaspi import approval stores the parsed rows locally; it does not fetch live Kaspi catalog data. These external integrations need to be connected when the project has a real backend or an online sync layer.

## Data

The app stores its preview data in a private SQLite database on the device. Uninstalling the app removes this local database. The app uses a separate versioned DB filename for the offline build.
