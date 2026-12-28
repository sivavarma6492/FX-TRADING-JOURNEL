# 7.0.1 release checks

- Desktop & paired Android typechecking and Vite builds: PASS (large JS chunk warning, unchanged).
- Navigation configuration test: PASS; 24 routes in 5 sections; no missing or duplicated route.
- Backend isolated tests: PASS, 3 test methods. Includes 6.7.1-style migration and existing 7.0 feature regressions; provider-account link and idempotency, manual/archived rejection, actual snapshot selection, stale equity unavailable for current risk, exact MT5 server/login rejection and preservation of prior rules.
- Windows NSIS installer built, extracted and checked: PASS, 3,158 SHA-256 payload manifest entries. 7.0.0 prior launcher redirected, original retained, existing test database/settings preserved, backup validated.
- Packaged private Python launcher startup in Linux: PASS; versioned UI assets, authenticated funded/account endpoints, unauthenticated access blocked.
- Android APK build, archive integrity, embedded script CSP hashes, updated UI markers, native DEX retained, and signature verification: PASS. Signing certificate matches Hybrid 7.0.0.
- No new DB migration; revision 0010 retained.
- No real account credentials, market data or provider access was used. Tests use isolated fixtures only.
- Physical Windows and Android upgrade, visually verifying all themes, real broker API connectivity and actual funded rules/payout status, and live cloud service behavior are unverified. The execution environment lacks a working Chromium browser executable. Do not treat packaging and fixture tests as live account certification.

See PATCH-7.0.1.md for limitations and the exact connection workflow. BASE-7.0.0-TEST-REPORT.md documents the previous release.
