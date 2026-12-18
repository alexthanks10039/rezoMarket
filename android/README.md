# REZO MARKET Android offline shell

This Android target packages the current storefront source into a WebView and starts a loopback HTTP service on 127.0.0.1:8765. No remote web host is needed to open the storefront.

## Build
GitHub Actions workflow: **Build offline Android APK**. Run it manually from branch `feature/android-offline-apk`; the APK is uploaded as `rezo-market-offline-debug-apk`.

## Current implementation boundary
The embedded HTTP service currently supplies a small demonstration catalog and a few read-only endpoints. It is an integration scaffold, not yet a port of the complete Express backend. Cart persistence, order creation, full admin CRUD, file uploads, account flows, and the existing admin P2/P3 endpoints still need to be ported to an Android-local SQLite-backed API before this APK can be described as a complete offline full-stack build.

The existing Express backend depends on Node.js, PostgreSQL/Prisma, and optional external services. Those processes cannot be assumed to run inside Android merely by copying their source into an APK. This native Android service is the planned replacement for the offline-preview profile.
