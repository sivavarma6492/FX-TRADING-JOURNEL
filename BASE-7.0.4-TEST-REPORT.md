# Hybrid 7.0.4 verification report

## Executed checks
- Desktop production build: TypeScript check and Vite build passed.
- Android paired frontend production build: TypeScript check and Vite build passed.
- Existing backend professional integration suite: all three tests passed against isolated temporary fixtures (data upgrades, account features, funded broker linking and provider protocol).
- New calendar unit test passed: leap year, weekday alignment, month boundary, actual aggregate P/L and win rate, local dates and empty data.
- Windows NSIS installer built and extracted successfully. Verified all 3,158 manifest files, including new workspace assets. In an isolated upgrade test, the 7.0.3 database fixture and settings remained unchanged, a backup was created, and the old launcher redirected to the new version.
- Real local socket startup, journal authentication, existing chart discovery/isolated origin/CSP, official TradingView widget URL and phone gateway routing passed. Graceful shutdown passed.
- Android APK built and signature verified; signing certificate SHA-256 digest matches 7.0.3.

## Not verified
A working local browser executable was not available for visual screenshot inspection. Interactive desktop UI and Android WebView rendering, physical Windows installation, real MT5/TradeLocker/Match-Trader access, live third-party charts/news, native mobile installation/pairing and offline behavior require user-device validation. Layouts were authored to adapt to the existing light and dark theme system, but exact appearance on each device and theme is not claimed. No user account, credentials or trading records were used in the test suite. Builds emit a large bundle-size advisory; no performance benchmark was performed. The Windows installer is unsigned. Native Android DEX remains unchanged; paired mode has the new React UI.

No additional database migration was introduced.

- APK ZIP CRC, seven workspace labels, unchanged native classes.dex and embedded script hashes verified.
