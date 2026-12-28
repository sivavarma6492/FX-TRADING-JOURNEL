# Hybrid 7.0.8 — Mobile Fit
- Phone-wide layout update shared by the desktop/PWA and paired Android builds. No replacement of desktop layouts or existing themes.
- Bottom navigation reserves its measured height; content scrolls above it, including safe areas and theme-specific spacing.
- Mobile toolbar uses a search icon with a full-width input and a viewport-constrained notifications panel.
- All journal pages: responsive grids, controls, headings and charts; data tables scroll inside their own containers rather than expanding the screen.
- Dashboard and Trading Calendar: seven equal-width days, legible compact signed amounts and trade counts, exact day totals on tap.
- Large-font mode stacks metric cards on phones and keeps long monetary readings intact.
- Additional sizing safeguards for existing native direct/offline screens. No change to data, account mappings, sync, trading, schema or provider integrations.
- Existing 14 themes and motion settings are retained.

# Hybrid 7.0.5 — Spotify, market research and motion
- Optional top-bar Spotify dock with canonical user-supplied content links, official embedded player and external Spotify link (Windows); native paired Android supports saving/copying links for external playback. Existing local audio remains.
- Read-only market scanner using actual MT5 bid/ask and closed candles for selected exact broker symbol, matching login/server, and two timeframes. Trend, RSI, ATR, range, spread and freshness guards. Conditional breakout scenario with trigger/invalidation/objective or WAIT. No simulation, order placement, background model requests or claimed performance.
- Optional on-demand Ollama, Claude or OpenAI explanation using freshly recomputed market snapshot. External provider requires explicit consent and stored credential; no journal identity, account balances or notes included.
- Premium chart reveal/line animations, hover micro-interactions, progress transitions and factual connection/freshness indicators. New persisted Appearance switch defaults on, respects OS reduced-motion preference, and does not reset other themes.
- No new schema migration. Existing broker, news, chart and journal features retained.

# Hybrid 7.0.4 — Seven professional journal workspaces
- Funded Account: account-specific overview, rule progress, snapshot charts, dedicated rules, history and connection tabs. Firm profiles remain in Rules & Firms.
- Trading Calendar: interactive monthly grid, daily P/L colors, trading-day and win-rate metrics, day details, weekly results and realized P/L history.
- Reports: generator, preview and searchable saved library with save/download/delete.
- Analytics: outcome cards, cumulative realized P/L, win-rate ring, session/weekday/hour/holding-time visualizations and account/date filters.
- Wallet: currency-specific account balance and equity summary, cash flow, expenses, breakdown and transaction ledger.
- Trade Journal: filtered metric cards, searchable, sortable and paged ledger; trade details and CSV export preserved.
- Trade Review: searchable executions, real trade detail, review checklist, notes, rating and lessons.
- Shared light/dark-aware responsive visual components; existing navigation and theme preferences retained.
- Mixed-currency totals separated or withheld, no new database migration, no simulated values.
- Previous 7.0.3 launcher redirect verified.

# Hybrid 7.0.3 — SAAHO professional workspaces
- Redesigned Trading Psychology, AI Trading Assistant and Risk Manager around the supplied SAAHO panel designs: compact lavender cards in light mode, dark-compatible surfaces, metric rows, charts, colored icons and clearly separated controls.
- Actual trading/psychology data only; missing scores, quotes and live risk readings are visibly unavailable. Existing check-ins, reviews, full calculator and limit configuration retained.
- AI coach includes on-demand matching MT5 quotes, isolated official TradingView chart, journal-based insight and Ollama/Claude/OpenAI chat configuration. No automated trade or invented market signal.
- Added News with official Forex Factory calendar and news access, timezone/filterable user-imported weekly JSON, and Android-safe import mode.
- Consolidated Prop Firms into Funded Account as a Rules & Firms tab. Existing profiles, rules and broker connection flows remain intact; old route redirects.
- Account-scoped risk settings, explicit MT5 account mapping and connection failure handling. No new database migration; existing upgrade safety retained.
- Windows installer and Android paired UI version updated to 7.0.3.

# Hybrid 7.0.2 (Windows chart connection fix)

- Corrected local chart listener/address mismatch; explicit separate loopback origin and protected discovery route.
- Added local chart readiness checks, useful retry feedback and provider failure distinction.
- Corrected phone gateway destination to the existing journal listener.
- Preserved existing browser origin, themes, data, broker connections and schema. Android remains 7.0.1.

# 7.0.1 patch
- Shared, collapsible sidebar categories across all themes; grouped mobile More sheet.
- Added missing category colour entries for all new 7.0 modules.
- Connect / link existing real MT5 desktop, MT5 cloud, TradeLocker and Match-Trader trading accounts to funded tracking; duplicate-safe and account-specific.
- Display recent versus saved balance/equity, verify exact MT5 login + server, persist cloud account snapshots.
- No new schema, automatic rule scraping or broker execution; see PATCH-7.0.1.md.

# 7.0.0 changelog

## Added
- Optional Premium Glass design based on the reference video's light frosted surfaces and clear typography, with original styling and navigation retained.
- Professional Light and Dark, compact/comfortable density, sidebar rail, collapsible Premium Glass sections, card tint and persisted appearance settings. Existing font size, background, sidebar/card/navigation colour controls retained.
- Dashboard card visibility/order controls, best/worst trading days, streaks and recent trades.
- Trading Accounts page with real saved account cards, account scope, add/edit, archive and confirmed deletion using existing protected routines.
- Wallet with currency-separated account and cash-flow summaries, realized trading P/L, paid payouts and recorded expenses.
- Prop Firms profiles with custom rule text, source and verification date; existing funded tracker handles numerical progress and warnings.
- Strategy Playbook linked to existing trade strategy labels, actual strategy performance by currency.
- Trade Review notes, rating and existing trade detail link; calendar and backup entry points.
- Optional Claude or OpenAI report analysis with local desktop credential storage, user-supplied model, explicit consent for each request; existing local Ollama assistant retained.
- Additive database revision 0010, migration safety backup and integrity verification.
- Risk warnings for closed trade count, open position size and unknown stop exposure; broker symbol calculator rejects the wrong MT5 account identity.
- Updated paired Android frontend with offline snapshot support for selected new routes.
- Versioned Windows launcher and installer with old launcher forwarding, manifest validation and pre-upgrade database snapshot.

## Preserved
Existing journal and screenshots, account identity, trade synchronization and duplicate prevention, dashboard and analytics, psychology, funded tracker, payouts and achievements, risk monitoring, reports, backups, existing themes and preferences, MT5, TradeLocker and Match-Trader connections, desktop/mobile pairing, cloud configuration and the isolated official TradingView chart widget.

## Important boundaries
No simulated market feed or live order execution was added. Automatic intervention is not implemented in this release. Existing read-only broker connections stay read-only. See KNOWN-LIMITATIONS.md for the remaining requested features.

## 7.0.6 — Kinetic Analytics
- Added account/date scoped directional analysis, original bull/bear art, trade direction share and win rates.
- Added continuous cinematic motion and a subtle mode; preserved existing customization.
- Extended animations to journal charts, pie/donut charts, metric cards and section accents.
- Inline artwork works with the paired Android shell; no database change.

## 7.0.7 — Sculpted 3D & Adaptive Cinematic Dashboard
- Added optional Sculpted 3D · Lime and Sculpted 3D · Lavender themes with dimensional bevels, contact shadows, category-colored raised cards, icon tiles, recessed controls, and dimensional chart styling; persisted theme selection. Existing 12 themes retained. Native standalone receives shared material tokens, while the paired workspace receives the full HUD.
- Made Dashboard's main account and historic KPI cards use the same centered animated HUD instrument component as Command Center and the common workspace metrics.
- Replaced washed-out fixed animation colours with contrast-adjusted theme and metric palette tones.
- Improved chart scan accents, rotation rings, section edge trails, indicator icons, and real value progress bars.
- Kept account overview, filters, saved card arrangement, actual values and all existing theme settings; made the Appearance preview show the instrument.
- Shared visibility observer limits offscreen loops. Preserves subtle, disabled and system reduced motion.
