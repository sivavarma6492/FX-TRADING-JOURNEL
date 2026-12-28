# Hybrid 7.0.3 test report

## Checks actually executed

| Check | Result |
| --- | --- |
| Desktop React/TypeScript typecheck and Vite production build | Passed |
| Android paired React/TypeScript typecheck and Vite production build | Passed |
| Python professional regression suite, temporary databases | 3 tests passed |
| Existing schema migration, history preservation, wallet/strategy/review behavior, broker/account mappings and mixed-currency fixtures | Passed in regression suite |
| Risk limit isolation between distinct accounts, valid recent-trade query, unknown exposure handling | Passed in regression suite |
| Weekly calendar JSON parser, timezone validation, order, empty figures and currency/impact/upcoming filters | Passed (isolated test fixtures only) |
| Extracted NSIS installer payload and 3,158 manifest hashes; old 7.0.2 launcher backup/forwarding; sample database and preferences preserved | Passed |
| Real local HTTP startup, chart origin, chart content and official widget URL, third-party frame policy, private API isolation, paired HTTP gateway and shutdown | Passed in Linux socket test |
| APK zip integrity, native bytecode identity, updated paired UI markers and script integrity hashes | Passed |
| Android APK signing verification, same SHA-256 signer certificate as 7.0.1 | Passed |

The tests use temporary artificial records only within test fixtures, never a user's live records. No real data, credentials, or artificial prices are distributed with the app. Production frontend builds emit Vite's existing large-bundle warning; this is not a build error.

## Not tested here

- Physical Windows installer execution, actual browser screenshots/visual inspection, DPI and window resizing on a Windows laptop. No usable Chromium binary was installed in the build environment.
- Real MT5, prop-firm, TradeLocker, Match-Trader account connectivity or credentialed AI calls.
- Live TradingView quotes/candles and Forex Factory's remotely hosted embedded calendar; local HTTP tests confirm the chart transport, not third-party data availability.
- Physical Android upgrade, native runtime, pairing, offline mode and phone layout. Native Android DEX is unchanged; redesigned workspaces are in the paired frontend.

Before relying on the update, keep a user backup, install over the previous version, compare saved balances/trades, open the three pages, test the connection relevant to your broker, and verify the displayed data and limits. Real risk intervention is not provided.
