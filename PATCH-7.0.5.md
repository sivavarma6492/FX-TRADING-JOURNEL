# SAAHO Hybrid 7.0.5 — Focus & Market Research update

Built on the existing 7.0.4 application. Existing pages, accounts, history, connection forms, local audio, user appearance and backup architecture are retained. No additional database migration.

## Spotify
1. Open your journal and select the green headphones icon in the top bar.
2. In Spotify, use Share > Copy link for a playlist, track, album, artist, show or episode.
3. Paste the link and choose Load player on Windows. Use the official Spotify player or Open Spotify; the latter is a fallback if embedding is unavailable.
4. Hide the panel to keep the iframe mounted as you change journal pages; close it to unload playback. Full playback and sign-in behavior depends on Spotify and the browser. A saved link remains available after restart without automatically loading the player.
5. On paired Android, save/copy the Spotify link and open it in Spotify or a browser. In-app player embedding is not provided in the native WebView.

The journal stores only the canonical content link locally, not Spotify account credentials. The panel does not download audio, enumerate a personal library or pretend to provide Spotify Premium. No tracks are included.

## Market Setup Engine
1. Start and connect MT5 through the existing journal connection, and select its actual journal account. Demo or live broker accounts are supported if the gateway returns genuine broker prices; the app's simulator is rejected.
2. Open AI Trading Assistant. Choose the chart timeframe M5/M15/H1/H4/D1, enter the exact symbol from the broker's MT5 Market Watch (including suffix if applicable), and press Scan. Optionally enable 30-second scan refresh while the page and document are visible. The scan is read-only.
3. Inspect bid/ask timestamp, supported timeframe, higher timeframe, evidence and either WAIT or a conditional LONG/SHORT scenario. A candidate requires EMA20/50 trend agreement, simple 14-period RSI range, acceptable spread relative to 14-period average true range, proximity to a 20-bar breakout trigger and fresh quote/history. It uses hypothetical 1.5 ATR invalidation and 2R objective from the broker's tick precision. A newly closed confirming candle and re-scan are required before treating a candidate as relevant. Stale quotes suppress the scenario. No automatic order tool exists and no success rates are claimed.
4. Select Ollama, Claude or OpenAI in Chat with SAAHO and configure your model as before. Request Explain with the selected provider after scanning. External AI requires fresh consent and a valid stored key/model. The backend independently refreshes market data, omits journal identity/notes/balance and sends the indicator snapshot. Commentary is unverified, not the source of the scenario's numeric levels. No automatic model calls or billing.

The research feed is the connected MT5 broker, not the embedded TradingView chart. It may be delayed or unavailable. Check economic news and your funded rules separately. No new provider subscription or hosting is bundled. The strategy is not backtested and cannot be relied on as a proven trade signal.

## Premium motion
Appearance > Premium graph & icon motion: enables/disables the new graph entrance/line animation, metric hover lift, progress transitions and fresh broker-reading indicators. Enabled by default in this release; the existing Interface animation preference remains independent. OS reduced motion takes priority. The new preference persists and survives changing themes. The graphs continue to visualize actual data only.

## Integration sources
- Spotify official Embeds: https://developer.spotify.com/personal/documentation/embeds
- MT5 closed-candle retrieval: https://www.mql5.com/en/docs/python_metatrader5/mt5copyratesfrompos_py
- MT5 quote/timestamp retrieval: https://www.mql5.com/en/docs/python_metatrader5/mt5symbolinfotick_py

## Upgrade
Make a backup, close the journal, run the provided Windows installer without uninstalling 7.0.4. Check the 7.0.5 label and compare accounts/trades. The Android APK is signed with the existing release certificate; install over the prior compatible release. Updated React screens are paired-mode only.
