# Hybrid 7.0.8 — Mobile Fit
This update preserves all previous journal pages, desktop layout choices, themes, animations, account data, and existing integrations. It focuses on the mobile UI.
## Visual changes
- Measured bottom navigation height leaves the workspace unobscured.
- Phone search and notifications fit the viewport. Accessible search keyboard shortcut remains.
- Dashboard and Trading Calendar show single-line compact P/L and a trade count; tap a day for exact signed currency and count. No changed financial calculations.
- Mobile grids use flexible tracks; large font sizes stack metric cards and keep controls within the viewport.
- Ledger tables retain deliberate horizontal scrolling inside their cards; chart hosts fit the available width.
- The previous native offline interface gains narrow-phone sizing safeguards.
## Upgrade
Back up the journal. Windows: extract the supplied ZIP and use the same-user installer. Android: install the new signed APK over the previous compatible release, do not uninstall. Upgrade both sides if the phone is paired to a desktop. No schema changes.
## Verification
See TEST-REPORT.md for executed checks and remaining hardware tests. Browser viewport tests use isolated fixtures, never real user trades. The Windows installer is unsigned; the APK uses the previous release signing certificate.
