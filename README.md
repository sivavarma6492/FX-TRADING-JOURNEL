<div align="center">

# FX Trading Journal
### Hybrid 7.0.8 · Professional Trading OS

**Trade smarter. Review better. Build discipline.**

A cross-platform trading management application for journaling, performance analytics, risk monitoring and funded-account tracking — designed for desktop and Android.

[![Release](https://img.shields.io/badge/Release-v7.0.8-7355DB?style=for-the-badge)](https://github.com/sivavarma6492/FX-TRADING-JOURNEL/releases)
![Platform](https://img.shields.io/badge/Platforms-Windows%20%7C%20Android-2087B8?style=for-the-badge)
![Stack](https://img.shields.io/badge/Stack-React%20%2B%20FastAPI-188C77?style=for-the-badge)
![Status](https://img.shields.io/badge/Status-Device%20Testing-F0AE40?style=for-the-badge)

[**Download application**](https://github.com/sivavarma6492/FX-TRADING-JOURNEL/releases) · [Features](#key-features) · [Screenshots](#interface-gallery) · [Run locally](#development-setup) · [Documentation](#documentation)

<img src="docs/screenshots/dashboard-lavender.png" alt="FX Trading Journal desktop dashboard in the Sculpted 3D Lavender theme" width="100%">

<sub>Desktop design preview from Hybrid 7.0.7 using an isolated test profile. Hybrid 7.0.8 retains this design and improves its mobile layout.</sub>

</div>

---

## Overview

FX Trading Journal combines a personal trading journal with account management, market research, risk tracking and analytics. It is intended to help traders review their decisions and understand their recorded performance within one organized workspace.

The application provides a Python API and SQLite-backed journal, a responsive React interface, a packaged Windows desktop experience and an Android companion. The journal can be used locally without connecting a broker; connected live information depends on the selected provider and service availability.

## Key features

| Workspace | Capabilities |
| :--- | :--- |
| **Dashboard & Command Center** | Account performance, balance and equity views, realized P/L, win rate, profit factor, drawdown, animated metrics and directional performance. |
| **Trading Journal & Review** | Manual trade records, notes, screenshots, filtering, CSV export, trade review and strategy classification. |
| **Trading Accounts & Wallet** | Multiple account profiles, financial records, account-specific performance and currency-aware balances. |
| **Live Charts** | Official TradingView interactive widgets; instruments, timeframes, indicators and provider-dependent market data. |
| **AI Trading Assistant** | Journal review, optional Claude/OpenAI/Ollama analysis and read-only market research using available real broker data. |
| **Risk Manager** | Position sizing, risk budgets, loss limits, account-specific settings and monitoring. |
| **Funded Account Tracker** | Configurable prop-firm rules, progress, payouts, fees, achievements and estimated eligibility. |
| **Trading Psychology** | Emotional check-ins, behavioral insights, discipline tracking and personal reflections. |
| **Analytics, Calendar & Reports** | Performance charts, daily realized P/L, account and date filters, and reporting. |
| **Personalization** | 14 preserved theme options, including Sculpted 3D Lime and Lavender, Premium Glass, different font sizes and adaptive chart motion. |
| **Connectivity & Backup** | Read-only MT5, TradeLocker and Match-Trader integrations where supported, phone pairing, saved snapshots and data backup/restore. |
| **Additional tools** | Strategy playbook, economic news calendar and optional Spotify listening panel. |

## What's new in Hybrid 7.0.8

The Mobile Fit update improves the responsive interface without replacing the established desktop layouts.

- Improved sizing and layout across all 24 journal pages.
- Mobile search and notification panels fit narrow screens.
- Bottom navigation reserves space so it does not cover journal content.
- Calendar values remain readable; select a day to see the exact recorded P/L.
- Responsive cards, forms and charts, with wide data tables scrolling within their own panels.
- Improved behavior at larger text settings, including 140% scaling in tested narrow viewports.
- All previous themes, animation controls, existing data and integrations preserved.
- No new database schema migration required by this release.

## Interface gallery

These are real screenshots from the preceding 7.0.7 test build, which established the retained desktop themes and animated visual system. Any displayed financial figures are isolated test data, not live results.

| Sculpted 3D · Lime | Command Center · Lavender |
| :---: | :---: |
| <img src="docs/screenshots/dashboard-lime.png" alt="Lime theme dashboard" width="480"> | <img src="docs/screenshots/command-center.png" alt="Command Center with isolated test data" width="480"> |
| Raised soft-touch cards and metric instruments | Portfolio and directional performance |

<div align="center">
<img src="docs/screenshots/mobile-dashboard.png" alt="Mobile dashboard interface preview" width="270">

**Mobile dashboard preview — 7.0.7**  
<sub>7.0.8 improves the responsive sizing, navigation and calendar experience shown by this prior build.</sub>
</div>

## Downloads

Get the release packages from [GitHub Releases](https://github.com/sivavarma6492/FX-TRADING-JOURNEL/releases).

| Package | Purpose |
| :--- | :--- |
| Windows installer ZIP | Install or upgrade the Windows desktop application. |
| Android APK | Install or update the Android companion. |
| Source code ZIP | Review and develop the React and Python project. |

**Upgrade safely:** Back up the existing journal. Close the running desktop app before installing an update. Install the Android APK over the compatible previous signed version; do not uninstall first. Review [installation instructions](INSTALLATION.md) before proceeding.

## Technology stack

| Layer | Technology |
| :--- | :--- |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Visualizations | Recharts, theme-aware CSS motion |
| Backend | Python 3.12, FastAPI, Uvicorn |
| Database | SQLite, SQLAlchemy, Alembic |
| Windows | Local application launcher, isolated browser UI, NSIS installer |
| Android | Native Android companion and paired responsive React interface |
| Broker data | MetaTrader 5, TradeLocker and Match-Trader integrations |
| Market charts | TradingView widgets |
| Optional AI | Anthropic Claude, OpenAI and local Ollama |

## Architecture

```mermaid
flowchart LR
    W["Windows desktop UI"] --> A["Local FastAPI backend"]
    M["Android companion"] <-->|"Authorized pairing / snapshots"| A
    A --> D[("SQLite journal")]
    A --> B["Read-only broker connectors"]
    A --> I["Optional AI providers"]
    W --> C["TradingView chart widget"]
    D --> R["Backups and restore"]
```

The local journal remains the source of stored trading records. Live broker and chart data require an authorized connection and available service; historical results are not invented when data is missing.

## Repository structure

```text
FX-Journal-Hybrid-7.0.8-Code/
├── desktop/
│   └── frontend/         # Desktop React + TypeScript source
├── android/
│   ├── paired-frontend/  # Responsive paired React app
│   └── assets/           # Existing Android web assets
├── windows/
│   ├── app/
│   │   ├── backend/      # FastAPI, SQLite and migrations
│   │   └── dist/         # Packaged desktop frontend
│   └── requirements-release.txt
├── installer/            # Windows installation scripts
├── tools/                # Build and packaging helpers
├── tests/                # Automated validation
├── docs/screenshots/     # Interface previews
├── INSTALLATION.md
├── CHANGELOG.md
└── TEST-REPORT.md
```

## Development setup

For Windows development in Visual Studio Code, install Node.js/npm, Git and Python 3.12 (64-bit). Clone the repository or extract the source ZIP.

Run from the root project folder in PowerShell.

### 1. Backend — terminal 1

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r .\windows\requirements-release.txt

# Keep all development data separate from the installed journal.
$env:SIVAAHO_DATA_DIR = "$PWD\test-data"
$env:SIVAAHO_LAN = "0"

.\.venv\Scripts\python.exe .\windows\app\backend\run_server.py
```

The local backend uses port 8000 by default. Keep the terminal running.

### 2. Frontend — terminal 2

Open another terminal at the project root.

```powershell
cd desktop\frontend
npm ci
npm run dev
```

Open **http://127.0.0.1:5173** in your browser. Live code changes are reflected in development mode. Some features, including the packaged chart service and native Android integration, require their installed build.

### 3. Build the desktop frontend

```powershell
cd desktop\frontend
npm run typecheck
npm run build
```

See [INSTALLATION.md](INSTALLATION.md) for Windows packaging and Android build requirements. The Android signing key and bundled Windows runtime are not included in the editable source.

## Testing and release status

| Validation | Result |
| :--- | :--- |
| Desktop / paired React TypeScript production builds | Passed |
| 24 pages at 320px and 360px; representative pages at 390px and 430px | Passed in browser tests |
| 140% font scaling and calendar amount readability | Passed in browser tests |
| Installer extraction and integrity checks | Passed |
| Isolated 7.0.7 upgrade and database preservation | Passed |
| Android APK signing certificate comparison | Passed |
| Physical Windows/Android installation and real broker connectivity | Requires device and account testing |

For the complete scope of the checks and limitations, see [TEST-REPORT.md](TEST-REPORT.md) and [KNOWN-LIMITATIONS.md](KNOWN-LIMITATIONS.md). The release was tested using isolated fixtures, not live user trading records.

## Privacy, integrations and limitations

- Broker integration and configuration are read-only for journal use; AI does not automatically place trades.
- TradingView quotes may be real-time or delayed depending on the data provider, instrument and entitlement.
- Continuous sync when a PC is off requires a supported hosted or always-running authorized service.
- AI results are informational, can be wrong and depend on the available data and configured provider. Provider API usage may incur charges.
- Never commit broker credentials, API keys, signing keys, live journal databases, screenshots with account details or local backups.
- Live risk information requires the appropriate connection. A journal alone cannot guarantee enforcement of trades placed elsewhere.

## Documentation

- [Installation and upgrade](INSTALLATION.md)
- [Version 7.0.8 patch notes](PATCH-7.0.8.md)
- [Changelog](CHANGELOG.md)
- [Testing report](TEST-REPORT.md)
- [Known limitations](KNOWN-LIMITATIONS.md)

## Roadmap

Potential next development priorities:

- Physical device verification and improved automated mobile test coverage.
- Further optimization of large trading histories and chart rendering.
- Expanded provider integrations based on authorized APIs.
- More strategy and psychology analytics, with clear data provenance.
- Improved offline synchronization and diagnostics.

## Developer

**Siva Varma** · [GitHub profile](https://github.com/sivavarma6492)

This repository is a personal development project. Review the project's licensing and third-party dependency terms before redistributing the application.

<div align="center">

**FX Trading Journal — Professional Trading OS**

</div>
