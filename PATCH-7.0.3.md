# Hybrid 7.0.3 — SAAHO workspace and news update

Install over the existing Hybrid 7.0.2 or earlier supported release under the same Windows user. Back up your journal first. Your existing database, preferences, broker mapping, funded rules and history are preserved; this patch does not add a database migration.

## Three redesigned panels

- **Trading Psychology:** metric row, discipline ring, recorded emotional trend, performance comparison, metric bars, common mistakes, recent trades and Ask SAAHO. Existing check-ins, readiness, reviews and detailed reports remain accessible. The psychology score is derived from self-rated discipline; no recorded score means unavailable.
- **AI Trading Assistant:** market overview (on-demand real matched-broker bid/ask), journal-based analysis, real TradingView chart, trading tools, chat with Ollama/Claude/OpenAI, journal insights and tips. The chart is separate from the AI input. A provider must be configured; there is no automatic trade execution or fabricated market setup.
- **Risk Manager:** four key metrics, risk limit overview, compact broker-aware position sizing, live monitoring, risk history, rule status and AI risk review. Full calculator, manual broker specs and all editable account risk limits remain. Unavailable readings aren't treated as zero. Risk protection is monitoring only.

These pages follow your supplied SAAHO layout in light mode and remain compatible with the existing theme system. Your global layout and selected theme stay in place. Actual data and responsive layouts take priority over mockup sample numbers.

## News and funded account

Trading > News opens the official Forex Factory calendar and includes its news link. When provider embedding is unavailable, open Forex Factory separately or import a weekly calendar JSON export. Imported data is labeled as a snapshot, not live. Currency, impact, and IST/UTC/device time filters are included.

The former Prop Firms page is now a Rules & Firms tab under Funded Account. Existing profiles and linked broker accounts are preserved. The old route redirects to the rules tab.

## Device notes

Windows uses the existing packaged private browser app and local backend, not a new Electron architecture. Android is a signed update of the same package with the paired frontend; direct offline native UI is unchanged. Phone linking and true MT5/TradingView/AI connections need testing on your device. No new paid cloud services or broker credentials are supplied.
