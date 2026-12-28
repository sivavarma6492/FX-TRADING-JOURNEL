# Hybrid 7.0.2 release checks

Executed on the available Linux build host, using temporary test profiles:

- PASS: React TypeScript typechecking and Vite production build. Existing large JavaScript bundle warning remains.
- PASS: 3 existing backend regression test methods in tests/test_professional.py.
- PASS: Windows NSIS setup compiled and extracted successfully; every one of 3,158 installed manifest files verified.
- PASS: Actual extracted payload upgrade helper retained a test 7.0.1 database byte-for-byte and preserved settings; checked valid SQLite backup, original old launcher preservation, and both old/new launcher redirects.
- PASS: Extracted packaged backend started on Linux using actual IPv4 sockets. Authenticated launcher HTML and compiled assets match 7.0.2; journal account APIs work; unauthenticated access is blocked.
- PASS: Chart origin discovery returns a distinct numeric loopback origin; chart HTML and JavaScript are served successfully with frame-ancestors restricted to journal origin. Verified exact official TradingView advanced-chart script URL and local readiness signal. Chart listener rejects journal requests, even if Host/Cookie are deliberately forged. Journal denies cross-origin requests.
- PASS: Existing phone gateway forwarded an authenticated account API request to the actual journal listener. Full physical-device pairing not verified.
- PASS: Graceful packaged Python service shutdown.
- No new SQLite migration. Revision 0010 retained.
- Android source and APK remain the prior 7.0.1 release; Android build was not rerun.
- NOT TESTED: actual Windows NSIS execution, real Windows browser rendering, live external TradingView widget/data, real MT5/TradeLocker/Match-Trader connectivity, and physical Android pairing. The Linux environment lacks a working Chromium executable. Local HTTP checks do not establish provider data availability.
- No real account information or provider keys were used. No simulated price feed is packaged.
