# FX Trading Journal Hybrid 7.0.8 — Professional Trading OS

Version 7.0.8 improves phone layout across all existing pages, with responsive controls, compact calendar readings and exact tap-to-view P/L, and a scroll region separated from the bottom navigation. Version 7.0.7 introduces the two optional Sculpted 3D themes, the adaptive Command Center-style Dashboard, theme-contrast instruments and shared cinematic motion. Version 7.0.6 introduced directional bias and continuous kinetic analytics. Version 7.0.5 introduced the Spotify listening dock and real-broker market research scanner. Version 7.0.4 redesigns seven journal management workspaces with category-specific SAAHO panels. Version 7.0.3 redesigns the three SAAHO workspaces and adds News and a unified Funded Account page. It builds on the 7.0.2 Windows chart connection patch of 7.0.1, which was an in-place patch of 7.0.0, which was an additive release based on the recovered Hybrid 6.7.1 TradingView Charts source and release payload, not a standalone replacement journal. The original layout remains available. Premium Glass is optional. No real trading data, API keys, or signing keys are included.

## Start here
- **PATCH-7.0.8.md** — phone-wide layout improvements, installation and validation.
- **PATCH-7.0.7.md** — Sculpted 3D themes, adaptive Dashboard, motion styling and upgrade notes.
- **PATCH-7.0.4.md** — seven redesigned professional workspaces.
- **PATCH-7.0.3.md** — reference-matched workspaces, news, and funded-account consolidation.
- **PATCH-7.0.2.md** — local chart socket correction, upgrade and verification.
- **PATCH-7.0.1.md** — new grouped sidebar and funded broker account workflow, upgrade and verification.
- **INSTALLATION.md** — Windows and Android installation, 6.7.1 upgrade, rebuild procedures, API configuration.
- **CHANGELOG.md** — implemented changes and existing modules retained.
- **TEST-REPORT.md** — executed tests and unverified areas.
- **KNOWN-LIMITATIONS.md** — open requirements and boundaries.
- **BASE-6.7.1-README.md**, **BASE-6.7.1-VERIFICATION.md** — provenance of the previous source recovery.

## Directory structure
| Path | Contents |
| --- | --- |
| desktop/frontend | Editable React/TypeScript, Vite, Tailwind, Recharts desktop source |
| windows/app/backend | Python/FastAPI, SQLAlchemy, SQLite, Alembic migrations and broker connectors |
| windows/app/dist | Exact packaged 7.0.8 desktop UI |
| windows/upgrade-manifest.json | Hashes of the full packaged Windows release |
| windows/base-upgrade-manifest.json | Hashes of original 6.7.1 runtime payload |
| android/paired-frontend | Editable React/TypeScript phone-paired frontend source |
| android/assets | Packaged Android web assets, offline UI and chart resources |
| android/native-release | Unmodified 6.7.1 native bytecode and disassembly |
| android/native-source-reconstructed | Recovered native Java reference, not guaranteed equivalent to original |
| android/native-source-reference-5.8, android/legacy-offline-source-reference | Prior native and standalone UI sources, retained for development |
| installer | NSIS launcher and installer source |
| tools | Staging, integrity and Android build helpers |
| tests | Isolated backend upgrade/feature tests |
| historical-electron-4.0.2 | Historical Electron source, not the current Windows launcher |

The actual 6.7.1 packaging uses a dedicated private Chromium-family browser app window and bundled Python, rather than the earlier Electron runtime. This architecture is preserved to avoid breaking journal launch, pairing and data storage.

## Build and test
See INSTALLATION.md. Dependencies are described by npm lockfiles and windows/requirements-release.txt. The Windows runtime and Android signing key are not included in the source archive. The Windows 7.0.8 installer and signed 7.0.8 Android APK are packaged. The Android paired UI is updated; native offline mode receives new material styling and retains its previous layouts and features. The original 6.7.1 release payload is necessary if rebuilding Windows with its exact bundled runtime.

## Data
Existing Windows data remains under %APPDATA%\FX-TRADING JOURNAL\data. The migration to revision 0010 adds tables and columns without rewriting historical trades. The installer and backend create backups before upgrading. The previous browser profile is retained for preferences. The Android application uses its existing package identity and release signing certificate; never uninstall to upgrade without a backup.

All new financial displays read journal records or clearly identified saved account snapshots. No fake trades or market prices are shipped.

See PATCH-7.0.7.md for the adaptive dashboard and animation settings; PATCH-7.0.6.md explains Directional Bias.
