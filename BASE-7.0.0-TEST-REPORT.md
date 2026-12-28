# Hybrid 7.0.0 release validation

## Executed successfully
| Test | Result / scope |
| --- | --- |
| Desktop React/TypeScript and Vite production build | PASS. Existing large-bundle size warning; no build failure. |
| Paired Android React/TypeScript and Vite production build | PASS. Existing large-bundle size warning. |
| Backend test suite | PASS: 2 integration test methods; isolated SQLite fixtures, multiple endpoint assertions. |
| Alembic clean DB and 0009-to-0010 upgrade | PASS. Preserved fixture records/account identities; verified pre-migration backup. |
| Professional API calculations | PASS for fixture wallet currency separation, manual account/archive, strategy statistics and rename, profiles and review, risk limits and missing stops. |
| AI provider HTTP request construction | PASS using mock transports for Claude/OpenAI and consent validation. No real credentials/API calls. |
| Windows NSIS build and extraction | PASS. 3,158 payload SHA-256 entries verified, 3,163 extracted files including package overhead. |
| Installer upgrade helper | PASS against isolated 6.7.1 layout, preserved database and settings byte-for-byte, backup record integrity, forwarded previous launcher, retained original EXE. |
| Packaged launcher HTTP test | PASS on Linux Python: clean migration, versioned UI assets, authenticated account endpoint, unauthenticated access rejected, clean shutdown. |
| Android APK packaging | PASS archive integrity, unchanged native DEX, embedded script CSP hashes, new UI markers, release signing verification. Certificate SHA-256 identical to recovered 6.7.1 APK. |

Test records are deliberately synthetic fixtures in temporary databases, never included as application data. The code does not synthesize market prices.

## Not passed / not verified
- A Chromium rendering test was attempted, but the container's Chromium wrapper had no installed browser executable. No visual, interactive or mobile viewport acceptance was established.
- Windows graphical installer, shortcut and real broker integration (MT5, TradeLocker, Match-Trader) require your Windows computer and authorized test accounts. The NSIS and launcher packaging checks do not substitute for these.
- Physical Android install-over-existing, WebView rendering, persistent pairing, offline recovery, reconnection, direct broker connectors and theme behavior require Android testing.
- Live TradingView data retrieval was not exercised in this restricted environment. Official chart integration and isolation were retained; no price latency claim is made.
- No real Claude/OpenAI credentials, provider responses, live market analysis or hosted sync service tested.
- No penetration test, load benchmark, full UI regression, production account audit, or complete commercial release acceptance.
- No real trade intervention testing: this build remains read-only.

Before using with a funded/live account, back up, validate history, compare figures to the broker and run the full physical-device checklist.
