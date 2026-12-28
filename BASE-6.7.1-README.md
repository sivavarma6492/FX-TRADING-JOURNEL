# SAAHO / FX Trading Journal — Hybrid 6.7.1
## Source recovery and rebuilding

This is a code archive, not the Windows installer or an Android APK. Open this folder in VS Code.
The last retained editable workspace was Hybrid 6.6.0. The actual 6.7.1 installer and APK were recovered and used to reconstruct the latest chart UI and native changes. The desktop build's JavaScript and CSS are byte-for-byte identical to the installed 6.7.1 bundles. The exact release assets and backend are preserved independently from the reconstructed editable sources. The paired Android embedded JavaScript and CSS also reproduce byte-for-byte. Original comments/formatting and the exact 6.7.1 native Java project were not recoverable.

## Directory map
| Directory | Contents / provenance |
|---|---|
| desktop/frontend | Editable React/TypeScript, Tailwind, Vite source from 6.6.0 with recovered 6.7.1 chart terminal and version/CSP changes. Includes dashboard, journal, appearance, analytics, MT5, TradeLocker, Match-Trader, risk, funded accounts, AI analyst and reports. |
| windows/app/backend | Exact 6.7.1 Python/FastAPI source from the Windows installer, including migrations, SQLite, providers, broker integrations, backups, pairing and isolated TradingView chart HTML/JS. |
| windows/app/dist | Exact installed 6.7.1 UI; this directory is paired with the backend's release integrity checks. |
| windows/requirements-release.txt | Python packages observed in the release (Windows x64, Python 3.12). |
| android/paired-frontend | Editable source for paired/standalone web screens; reconstructed from retained source and release. |
| android/assets | Exact 6.7.1 APK HTML, CSS, JavaScript, images and WASM. Embedded journal bundle is in desktop/index.html. |
| android/native-release | Original 6.7.1 classes.dex, lossless instruction disassembly and extracted manifest. |
| android/native-source-reconstructed | Editable Java reference from retained 5.8 native code plus recovered chart activity and bridge. Not byte-for-byte original source or certified equivalent. |
| android/native-source-reference-5.8 | Retained earlier original Java files for comparison. |
| android/legacy-offline-source-reference | Historical editable standalone offline journal code (not the exact current bundle source). |
| installer | NSIS script reconstructions from the previous upgrade scripts. |
| historical-electron-4.0.2 | Earlier Electron and helper build scripts for reference only. The current Windows Hybrid release uses a browser app window and bundled Python, not this Electron launcher. |
| tools | Rebuild staging helpers. |

## Build the desktop frontend
Install Node.js and npm. Navigate to desktop/frontend and run:
```sh
npm ci
npm run typecheck
npm run build
```
Change themes in src/store and src/components; change terminal integration in src/features/terminal/TradingTerminal.tsx and live-chart.css.
For the full integrated app, use the Windows packaging instructions below. Vite dev alone cannot serve the isolated chart endpoint or journal APIs.

## Windows packaging
1. Keep a backup of your existing journal. Never copy your real data or credentials into this project.
2. Install Python 3.12 x64, 7-Zip and NSIS. Download the original **FX-Journal-Hybrid-Windows-6.7.1-TradingView-Charts.zip** from your Library. Extract the setup EXE with 7-Zip into a temporary folder, not your installed journal directory.
3. Run from this project root:
   ```sh
   python tools/prepare_windows.py "/path/to/extracted/versions/6.7.1"
   ```
   Add `--editable` to stage the newly built desktop/frontend/dist instead of the shipped bundle. The helper verifies every file of the original release and refreshes the integrity manifest for the staged payload.
4. In the installer directory, run `makensis installer.nsi`. The output EXE appears in stage. The staged launcher EXEs and Python runtime are retained from the original release. If editing NSIS launcher code, compile launch.nsi, root.nsi and forward.nsi before regenerating the manifest (the stage helper overwrites the stage).
5. Before running a custom installer on your primary journal, test on a separate Windows user or test PC. The original installer preserves data under %APPDATA%/FX-TRADING JOURNAL/data. Do not uninstall just to update.

## Android packaging
The exact 6.7.1 DEX is the default for safe asset-only rebuilds. Install JDK and Android SDK platform 35 / build-tools 35.0.0.
```sh
python tools/build_android.py "/path/to/Android/Sdk"
```
Optional editable web UI rebuild: inside android/paired-frontend run npm ci and npm run build, then from root run:
```sh
python tools/prepare_android_assets.py
python tools/build_android.py "/path/to/Android/Sdk" --editable
```
The Android build output is unsigned. Sign it yourself with your retained original signing keystore. A newly generated signing key cannot upgrade the existing installed app; uninstalling can erase the app's private data. No private signing key/password is included. The reconstructed Java code is provided to support future native development, but the build intentionally uses the exact recovered DEX until an instrumented Android test establishes native equivalence.

## Chart behavior
Trading Terminal shows the official TradingView widget, uses OANDA:XAUUSD by default and has no broker login, simulated price fallback or order execution. Internet is necessary; some symbols may be delayed. The exact desktop launcher serves the two public chart files on a separate localhost origin and keeps the private journal origin and session isolated. Android opens a separate WebView with no journal bridge. Do not weaken these boundaries for easier development.

## Excluded
Private databases, journals, logs, API tokens, passwords, signing keys, node_modules, bundled Python runtime, installers and generated dependency directories. Existing trading data remains on the user's devices. The previous practice engine files are retained as source history only; the current terminal does not run them.
