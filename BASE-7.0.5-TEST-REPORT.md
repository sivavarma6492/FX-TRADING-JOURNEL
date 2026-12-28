# Hybrid 7.0.5 verification report

## Executed and passed
- Desktop and paired Android React: TypeScript checks and production Vite builds both passed.
- Existing professional integration test suite: three backend tests passed with isolated temporary data.
- Market research test suite: five tests passed, using synthetic test fixtures only. Tested LONG/SHORT conditional calculations, higher-timeframe agreement, stale ticks and candles, excessive spread, insufficient/duplicate/forming bars, simulator rejection, MT5 login/server mismatch, account changes during collection, read-only closed-bar calls, external explanation consent, snapshot-only context, stale-feed refusal and nonlocal rejection. Mocked AI calls only.
- Spotify link parser tests: canonical official link and URI, tracking removal, invalid type/ID, credential and hostile origin rejection.
- Windows installer built and extracted; all 3,160 manifest files verified. Temporary 7.0.4 database and preferences preserved, snapshot backup created, old launcher redirect verified.
- Real local socket startup: authenticated new scan route registered (nonexistent account refused), anonymous access denied, separate TradingView origin retained, narrow Spotify iframe origin present in app CSP, chart isolation passed, paired gateway API routing passed and paid/provider explanation route denied from paired devices. Graceful shutdown passed.
- Android APK built, signature verified and certificate digest matches previous 7.0.4 release.

## Not exercised
No live MT5 broker, market session, Spotify account, playback, Spotify login, paid AI model call, real user account, Windows installer execution on physical Windows or Android device installation was available in this build environment. The browser executable is unavailable, so visual playback and animation rendering have not been physically inspected. All test prices are isolated fixture data; production scanner refuses simulator and missing/stale broker readings. Strategy is not backtested or validated for profitable trading. External model commentary is not a quantitative signal or guarantee. Native Android offline/direct screens and bytecode are unchanged. Android paired UI uses external Spotify links rather than an in-WebView Spotify player. Vite emits a large-bundle advisory; no performance benchmark was run. Windows installer unsigned. No database schema migration introduced.

Android ZIP CRC checks, embedded workspace labels, unchanged native classes.dex and CSP inline script integrity also passed.
