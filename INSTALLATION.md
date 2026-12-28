# Installation / rebuild / configuration

## Windows: upgrade from Hybrid 6.7.1 through 7.0.7
1. In the current journal, use Back up now and keep an external copy of important data, attachments, and preferences. Do not uninstall it.
2. Close the journal window. Use Start > Stop Journal if the local service remains running. The 7.0 installer is designed to stop only the known journal service, not MT5.
3. Extract the supplied Windows ZIP, run FX-Journal-Desktop-Setup-7.0.8.exe, and install for the same Windows user.
4. Open the desktop shortcut. If startup fails, check %LOCALAPPDATA%\FXJournalWeb\startup.log and upgrade-7.0.8.log. Do not delete the data directory or old installation.
5. Open Appearance and select Premium Glass. The original theme stays available and the existing selection is retained unless changed.
6. Confirm account list, journal history, settings, and balances against your previous build before relying on reports or risk monitoring.

This installer has not been executed on a real Windows machine in this environment. It is unsigned, so Windows may show a publisher warning; download only from the provided release and verify the checksum. Edge or Chrome is recommended for the dedicated browser app window. A previous Windows executable is retained for diagnosis. Do not launch an older backend against an upgraded database; use a separate test profile or explicitly restore a verified pre-upgrade copy with the old release if rollback is required.

The installer creates a SQLite snapshot in the data/backups directory before switching launchers; the backend also creates a separate migration backup. Account credentials, settings, screenshots and other files remain in the normal existing data/profile locations.

## Android 7.0.8 (responsive paired UI updated)
Back up existing journal data. Install the supplied APK over the previous signed release, not after uninstalling. Its signing certificate matches the 6.7.1 APK used for this upgrade. If Android refuses the update, do not uninstall to bypass the warning; check package/signing compatibility first. Enable install from your selected trusted source only as needed. Verify your previously saved data and pair using the existing desktop link. New professional modules are available in paired mode; native direct/offline mode retains its previous modules with additional narrow-screen layout safeguards. Physical Android installation and upgrade require device testing.

## Live Charts
The Windows chart uses a separate explicit loopback listener. If the local chart service is unavailable, use Reload or restart the journal. If the external chart provider is unavailable, check your Internet connection. Android uses its existing isolated native TradingView chart launcher.
Open Trading Terminal / Live Charts; the official embedded TradingView chart defaults to OANDA:XAUUSD. Use its own built-in symbol, timeframe and indicator controls, where supported. Internet access is necessary. Data may be delayed depending on provider, instrument and entitlement. The chart is isolated from private journal credentials; there is no embedded full trading portal, no broker order interface, no artificial price fallback. A TradingView subscription does not grant general external market data API access.

## News and economic calendar
Open Trading > News. The official Forex Factory embedded calendar requires Internet and provider availability. If it does not load, open the source or select a downloaded weekly JSON export. Android paired mode supports selected local exports, not third-party embedded frames. No fake news or market data are supplied.

## Broker connectivity
MT5, TradeLocker and Match-Trader use the existing read-only connection screens. Verify broker/server/login and the correct journal account before syncing. Reuse your legitimate provider access, not shared passwords. Desktop-local MT5 requires a running supported Windows terminal. When the laptop is off, live synchronization needs a supported hosted connector or continuous authorized service; existing cloud configuration remains available but this release does not supply new hosting or pay for services. Direct mobile access to the MT5 app is not provided.

## AI
The existing Ollama integration is retained for compatible local models. In the desktop AI assistant, select Claude or OpenAI, enter a valid API key and model identifier from your provider, save, then choose an account and explicitly consent before sending a report analysis. Windows Credential Manager/keyring stores the credential, not renderer code. The cloud providers may charge for usage. Only journal summaries, selected request text and applicable psychology summaries are sent; do not put secrets in the prompt. This feature has no execution capability and no separate real-time market feed. Provider responses are unverified informational output. No user keys or live provider calls were used in release tests.

## Source rebuild

Desktop frontend:
    cd desktop/frontend
    npm ci
    npm run typecheck
    npm run build

Windows installer:
1. Install Python 3.12 x64, NSIS and 7-Zip.
2. Obtain the original FX-Journal-Hybrid-Windows-6.7.1-TradingView-Charts.zip from your Library, extract the installer with 7-Zip, then locate its versions/6.7.1 payload.
3. From project root, execute:
    python tools/prepare_windows.py "/path/to/extracted/versions/6.7.1" --editable
   Omit --editable to use the shipped compiled 7.0.8 UI. The helper validates the original runtime against the retained manifest.
4. From installer directory execute:
    makensis launch.nsi
    makensis root.nsi
    makensis forward.nsi
5. From project root execute:
    python tools/refresh_windows_manifest.py
6. From installer directory execute:
    makensis installer.nsi
   The installer is generated in stage. The helper writes no actual installed DB. Build/test in a separate Windows profile before using it with personal data.

Android:
Install JDK and Android SDK platform 35 / build-tools 35.0.0. The native bytecode is exactly the previous 6.7.1 DEX; new behavior is primarily a web asset upgrade.
    cd android/paired-frontend
    npm ci
    npm run build
    cd ../..
    python tools/prepare_android_assets.py
    python tools/build_android.py "/path/to/Android/Sdk" --editable
Omit the asset-preparation step and --editable to use the shipped APK assets. The result is unsigned. Sign with your existing legitimate keystore for in-place updates; a different signing key cannot update the previous app. No private key or password is included.

Backend tests:
Install compatible Python dependencies in an isolated virtual environment using windows/requirements-release.txt as release inventory (Windows-only MT5 package may be unavailable on Linux). Run python tests/test_professional.py. Fixtures use a temporary database only. See TEST-REPORT.md.


## Spotify listening panel and market research
See PATCH-7.0.5.md for how to use the headphones button, paste a share link, configure the existing model, connect an actual MT5 account, choose exact broker symbols and scan. All market analysis is read-only; market snapshots need the connected Windows terminal. AI commentary is explicitly requested on Windows; the scanner can be read from a paired device when its backend supports the new endpoint. No account trading permissions are added. Appearance > Premium graph & icon motion controls the new animation layer; the older interface animation option stays separate.

## Adaptive Dashboard motion
Appearance Studio → Premium graph & icon motion → Cinematic HUD. Theme-specific contrast adaptation is automatic. Subtle transitions and the off setting preserve compact display. See PATCH-7.0.7.md.

### New 3D appearance
Open Appearance Studio → Sculpted 3D · Lime or Sculpted 3D · Lavender. Switch back to any existing theme whenever you want. No database migration is required for this visual upgrade.
