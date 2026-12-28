# Hybrid 7.0.2 — Windows live chart connection fix

## Cause and fix
The Hybrid 7.0.1 launcher listens on 127.0.1.1 and serves its private journal there. Its chart iframe requested localhost on the journal port. On standard Windows configurations, localhost resolves to 127.0.0.1 and/or ::1 — addresses on which that listener was not bound. This is a concrete local address mismatch consistent with the reported refusal.

Hybrid 7.0.2 preserves the journal origin, browser profile and data folder, and binds a separate chart-only IPv4 loopback socket on 127.0.0.1. The authenticated journal obtains its actual port at runtime. Both socket address and HTTP Host are checked. The chart listener can serve only its public HTML and JavaScript, not journal APIs or credentials. The page confirms the local chart shell with a source-validated message, displays meaningful errors with retry, and retains the official TradingView widget. A local-shell confirmation is NOT confirmation of market data availability.

The phone gateway now connects to the actual journal listener instead of a hardcoded, mismatched loopback address. The Android 7.0.1 app remains compatible and is unchanged; its native chart uses a separate integration.

## Upgrade
1. Close the previous journal, save your work, and preferably make a backup.
2. Extract the Windows release ZIP. Run the 7.0.2 setup without uninstalling the previous version.
3. If setup detects the previous running service, follow its prompt. Setup stops the journal, not MetaTrader, and verifies installed files before redirecting old shortcuts.
4. Open the desktop shortcut. Check that it shows Hybrid 7.0.2. Go to Trading > Live Charts. Use Reload if required.
5. If the local chart shell opens but the provider cannot connect, check internet access to TradingView. The widget depends on its provider and may display delayed prices. Never substitute simulated prices.

No new schema migration, trading execution, theme redesign, or broker/account change is included. Windows and live provider rendering remain to be tested on the actual machine. See TEST-REPORT.md.
