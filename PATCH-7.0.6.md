# Hybrid 7.0.6 — Kinetic Analytics
This is a visual and analytics upgrade to Hybrid 7.0.5. No database schema change, no new provider, no order execution, no replacement of the existing themes or navigation.

## Directional Bias
Trading Performance Analytics now includes a responsive Bull vs Bear comparison, with original rendered animal artwork, animated circular dials, relative share of closed BUY and SELL trades, net realized profit, count and win rate per side. It follows the existing account/date filters. If there are no trades, direction is unavailable (not zero-percent market pressure); amounts are hidden when account currency is uncertain or mixed. The display is historical journal analysis, not a live market signal.

## Motion
Open Appearance Studio > Premium graph & icon motion. Animation style **Cinematic HUD** adds ongoing decorative geometry around Command Center metrics, dials, orbit rings, moving light accents, animated chart highlights, and section/icon motion. **Subtle transitions** keeps chart entry/data transitions, not the continuous HUD visuals. Disable the motion toggle to remove the new effects. The operating system reduced-motion preference is respected. The chart candle values, plots, percentages and stored transactions are not simulated or randomized by animations. Existing external TradingView chart and Spotify player remain unchanged.

## Upgrading
Back up your journal using the existing backup feature first. Close the old journal, run the Windows installer, and start via the existing shortcut. It verifies the new UI and makes a database backup. Android uses the same paired frontend and the existing signing key. Install over the previous APK; do not uninstall or clear app data first. See INSTALLATION.md for prerequisites and limitations.
