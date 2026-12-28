# Hybrid 7.0.8 mobile-fit validation
Only isolated test profiles and explicitly synthetic test trades were used. No real user records were accessed or modified.

| Executed check | Result |
|---|---|
| Desktop TypeScript and Vite production build | PASS |
| Paired Android TypeScript and Vite production build | PASS |
| Desktop/PWA phone viewport layout | PASS — all 24 routes at 360px/100% Lavender and 320px/140% Lime Sculpted 3D; 5 representative routes at 390px Clean Glass and 430px Classic dark |
| Paired Android React frontend in regular Chromium (native bridge not present) | PASS — same 58 page/viewport checks |
| Dashboard and dedicated calendar cells, including +30.51, negative and large P/L figures | PASS — no clipped readings in tested layout, exact signed day P/L on tap |
| Mobile search and notification viewport | PASS |
| Bottom navigation clearance and workspace overflow assertions | PASS |
| Visual inspection of paired calendar and AI phone screenshots | PASS |
| Windows installer build, extraction and installer manifest verification | PASS — 3,160 files |
| Upgrade from 7.0.7 | PASS — fixture DB byte-identical, settings unchanged, verified SQLite backup, legacy launcher redirect |
| Local server and chart socket, official widget URL, CSP, unauthenticated request denial | PASS |
| Authenticated phone gateway and graceful shutdown | PASS |
| Android asset compilation, APK build and signing certificate compared with 7.0.7 | PASS |

There were 63 passing assertions/logged groups per React browser run, including 58 page/viewport checks. The first test exposed 320px large-font wrapping problems, which were corrected and retested. Installer checking exposed a missing 7.0.7 legacy launcher entry, corrected and retested. Original theme options and layouts remain; four representative themes were covered in the new browser tests, not all fourteen. Existing test results from 7.0.7 are in BASE-7.0.7-TEST-REPORT.md.

## Not verified in this environment
A real Windows install, Android WebView/native bridge and OEM keyboard, direct/offline native UI, real broker/MT5 connection, TradingView network prices and real sync/data. The existing direct/offline native app receives additional CSS sizing safeguards only. No new database migrations. Existing signed APK update requires compatible package and signing identity.
