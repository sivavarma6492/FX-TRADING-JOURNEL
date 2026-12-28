# Hybrid 7.0.6 validation
Actual results (isolated environment; no access to the user's real accounts or database).

| Check | Result |
|---|---|
| Desktop React TypeScript/Vite build | PASS |
| Android paired React TypeScript/Vite build | PASS |
| Professional backend regression suite | PASS, 3 tests |
| Market analysis backend suite | PASS, 5 tests |
| Directional statistics unit checks | PASS: counts, shares, realized P/L, win rates, ties, single side, empty and unavailable data |
| Real Chromium (desktop layout) | PASS: actual empty-history page, inline bull/bear images, rotating dial transform changes over time, motion style and reduced-motion CSS |
| Chromium mobile viewport (390px) | PASS: directional panel width fits, no uncaught JS page errors; screenshot inspected |
| Windows installer build and extracted payload | PASS: 3,160 manifest-verified files, test database/settings preserved, backup and old launcher redirect |
| Local socket regression | PASS: authenticated journal API, isolated chart origin, official TradingView widget URL, phone gateway and graceful shutdown |
| Android APK assembly and signature | PASS: signing certificate matches 7.0.5 |

Not tested on real Windows/Android hardware; real MT5/broker login, real-time third-party chart feed and Spotify playback require the user's environment. The journal's existing backend and schema have not been changed except version/upgrade validation. No live data fabricated. Build emits an existing large-bundle warning.
