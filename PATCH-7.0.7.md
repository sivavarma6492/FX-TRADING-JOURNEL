# Hybrid 7.0.7 — Sculpted 3D & Adaptive Cinematic Dashboard
This is an in-place upgrade of Hybrid 7.0.6. No schema migration, broker change, trade execution, or new market feed.

## Two new optional 3D themes
Open Appearance Studio and select **Sculpted 3D · Lime** for the reference-inspired white/grey clay surfaces and lime controls, or **Sculpted 3D · Lavender** for pastel violet and porcelain. Both apply across journal panels, account cards, navigation, buttons, charts, forms, modals and the outer Live Charts frame. The shared surfaces have directional highlights, rounded bevels, contact shadows, raised icons and inset wells; real chart series retain their data and semantic colours. The 12 existing themes are retained, and the new themes do not become the default. Existing custom colour, wallpaper, font, spacing, sidebar and motion preferences remain configurable. Preferences are stored locally per app/profile.

## Dashboard
The Dashboard now puts eight account metrics first, in the same central instrument format as the Command Center. Existing account selector, account list, date and symbol filters, movable cards, P/L and equity charts, distribution, calendar, recent trades, and quick links are retained. Data sources, monetary currency guards, and journal/broker availability remain unchanged.

## Motion in every theme
The common HUD stage is used by Dashboard, Command Center, RefMetric workspaces, StatCard and KpiCard. It includes rotating geometric outlines, particle streams, dial sweep and oval orbit patterns. The visual well uses a theme-matched contrast surface and computed stroke colours derived from the selected metric palette/skin. The card's actual colour choices remain intact. Other shared panels use stronger animated edge tracers, title instruments, chart scanning highlights, donut rings and surface/icon accents. Charts never invent candles or change actual data solely to animate.

Choose **Appearance Studio → Premium graph & icon motion → Cinematic HUD** for continuous motion. Choose **Subtle transitions** or disable the toggle to return to compact non-cinematic readings. The live preview follows your theme. Reduced-motion preferences override continuous motion. HUD and chart visibility observers pause offscreen motion; effects pause when the document is hidden. External TradingView widgets still render their own chart data.

## Windows and paired Android
Back up and close the prior version before running the Windows installer. Install the signed APK over the previous APK, without uninstalling or clearing app data. The paired React interface receives the full dashboard/animation upgrade. Native standalone/offline screens receive the new raised material theme, but retain their previous layout, features and native chart limitations. The full shared HUD instruments are a paired React feature.

For the earlier Directional Bias and Spotify / AI scanner updates, see PATCH-7.0.6.md and PATCH-7.0.5.md respectively.
