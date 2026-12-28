# Hybrid 7.0.1 — Categories and broker-linked funded accounts

An in-place upgrade of Hybrid 7.0.0. All twelve appearance themes now use the shared five navigation sections (Overview, Trading, Analytics, Account management, System). These remain collapsible and use the existing theme colours, sidebar rail and font controls. The mobile paired More sheet groups its remaining visible routes. Each new 7.0 page now has its own category palette entry; sidebar icon colours work across themes. The native standalone Android workflow remains the previous design.

## Connect a real prop firm trading account
1. In Windows, go to Account management → Prop Firms or Funded Account.
2. Choose Connect broker / prop firm account. Pick MT5 desktop (local terminal), MT5 cloud / MetaApi (your own account, may cost money), TradeLocker, or Match-Trader. This opens that existing read-only provider's real connection form.
3. Supply appropriate provider-supported credentials in that form only. Match-Trader needs a supported Trader API token with read-only permission; MetaApi needs its token and an investor password, and has external service costs. TradeLocker uses the supported login/server. Local MT5 uses the current desktop terminal.
4. Select the correct trading account and sync its actual history. Return to the funded tracker with the Return to funded tracker button.
5. Refresh accounts and choose the broker-created account. Confirm the prop firm name, profile and stage. Click Link funded account. An already-linked account opens its existing profile without duplicating records or changing rules.
6. Set the actual prop firm's rules in that account's tracker. Refresh tracker after sync. Balance/equity readings have provider/source and time labels. Saved equity is not used as current equity for risk. Starting balance for imported accounts is inferred from imported history, not automatically an official initial allocation. Verify that figure and rule inputs. Closed P/L and limit calculations remain estimates: incomplete history, cash flows, commissions, swaps, balances and firm rules can change official results.

There is no universal prop-firm-dashboard API. Linking actual platform trading accounts does **not** automatically import the firm's contractual rules, challenge progress, payout decisions, or portal data. A separate provider-specific official API integration needs the firm's documentation and authorized access. Do not give the journal your MQL5 community key or generic credentials for unknown websites. No new service has been purchased; no order execution or automatic risk enforcement was added.

All integrations remain read-only. Existing cloud/background limitations apply: local MT5 requires Windows and an open MT5 terminal; paid cloud APIs or continuous authorized hosting may be required for syncing without the laptop. The Android paired interface can read linked funded profiles and recent/saved broker results; credential entry and linking are desktop operations. Standalone Android does not acquire new broker API connectivity in this patch.

## Upgrade
Back up your journal first, close it and run Stop Journal if needed. Extract and run the 7.0.1 Windows installer using the same Windows user. Do not uninstall 7.0.0 or its data. The new installer verifies the staged payload, backs up SQLite and updates previous launchers; revision 0010 stays unchanged, so no new schema migration is needed. Install the signed Android APK over the existing matching-signature package, not after uninstalling. No production account data or credentials are embedded in these files.

## Tests
- Desktop and Android paired React/TypeScript production builds: passed. Existing large bundle size warning remains.
- Navigation group test: 24 routes in 5 categories, each exactly once.
- Isolated backend test suite: 3 methods passed, including existing 0009→0010 upgrade, financial calculation and AI protocol regression tests, new broker list/link, duplicate preservation, archived and manual account rejection, Match-Trader/TradeLocker/cloud reading paths, stale equity and exact MT5 server/login validation.
- These are synthetic test fixtures; no real broker API account was used; no fake data is shipped.
- Physical Windows and Android installation, real broker sign-in/history sync, visual testing of each theme, and provider availability remain to be verified by the user.
