import {
  Wallet, Users, CalendarDays, CalendarClock, DatabaseBackup, ClipboardCheck, LibraryBig,
  LayoutDashboard,
  Activity,
  ChartCandlestick,
  Palette,
  BookOpen,
  PlusCircle,
  PlugZap,
  Link2,
  BarChart3,
  ShieldAlert,
  Landmark,
  Trophy,
  Brain,
  Sparkles,
  FileText,
  Settings,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  /** Build phase in which this page becomes fully functional. */
  phase: number;
  summary: string;
  upcoming: string[];
}

export const NAV_ITEMS: NavItem[] = [
 {path:"/wallet",label:"Wallet",icon:Wallet,phase:13,summary:"Currency-separated personal financial tracking",upcoming:[]},
 {path:"/accounts",label:"Trading Accounts",icon:Users,phase:13,summary:"Journal accounts, saved balances and archive",upcoming:[]},
 {path:"/review",label:"Trade Review",icon:ClipboardCheck,phase:13,summary:"Review real closed trades",upcoming:[]},
 {path:"/strategies",label:"Strategy Playbook",icon:LibraryBig,phase:13,summary:"Personal setups and performance",upcoming:[]},
 {path:"/calendar",label:"Trading Calendar",icon:CalendarDays,phase:13,summary:"Daily account performance",upcoming:[]},
 {path:"/news",label:"Forex Factory News",icon:CalendarClock,phase:13,summary:"Economic calendar and market news",upcoming:[]},
 {path:"/backup",label:"Backup and Restore",icon:DatabaseBackup,phase:13,summary:"Database protection",upcoming:[]},
  {path:"/appearance",label:"Appearance",icon:Palette,phase:12,summary:"Personalize liquid-glass theme and background image",upcoming:[]},
  {path:"/terminal",label:"Live Charts",icon:ChartCandlestick,phase:11,summary:"Interactive TradingView market charts",upcoming:[]},
  {path:"/command",label:"Command Center",icon:Activity,phase:10,summary:"Journal metrics, session clocks and funded capital",upcoming:[]},
  {
    path: "/",
    label: "Dashboard",
    icon: LayoutDashboard,
    phase: 3,
    summary: "Live performance overview computed from your real trade records.",
    upcoming: ["Balance, P/L, win rate, profit factor, drawdown", "Equity curve, daily P/L, monthly performance", "Filters: date range, account, instrument"],
  },
  {
    path: "/journal",
    label: "Trade Journal",
    icon: BookOpen,
    phase: 4,
    summary: "Search, filter, edit and export every trade you have taken.",
    upcoming: ["Searchable trade table", "Trade detail view with screenshots", "CSV export"],
  },
  {
    path: "/add-trade",
    label: "Add Trade",
    icon: PlusCircle,
    phase: 4,
    summary: "Record a trade manually with all journal fields.",
    upcoming: ["Entry/exit, SL/TP, lot size, costs", "Strategy, session, setup quality", "Emotions and notes"],
  },
  {
    path: "/mt5",
    label: "MT5 Connection",
    icon: PlugZap,
    phase: 5,
    summary: "Read-only MetaTrader 5 connection and trade import. Never places orders.",
    upcoming: ["Detect and connect to MT5 terminal", "Balance, equity, free margin", "Import closed trades without duplicates"],
  },
  {
    path: "/tradelocker",
    label: "TradeLocker",
    icon: Link2,
    phase: 5,
    summary: "Read-only TradeLocker connection and trade import. Never places orders.",
    upcoming: ["Sign in with your TradeLocker login", "Balance, equity and open positions", "Import closed trades"],
  },
  {path: "/matchtrader", label: "Match-Trader", icon: Link2, phase: 5, summary: "Official read-only Trader API connection", upcoming: []},
  {
    path: "/analytics",
    label: "Analytics",
    icon: BarChart3,
    phase: 10,
    summary: "Deep performance statistics broken down by session, symbol and holding time.",
    upcoming: [],
  },
  {
    path: "/risk",
    label: "Risk Manager",
    icon: ShieldAlert,
    phase: 6,
    summary: "Position sizing and live risk tracking.",
    upcoming: ["Lot-size calculator using real contract specs", "Daily loss, drawdown, consecutive losses", "Exposure tracking"],
  },
  {
    path: "/funded",
    label: "Funded Account",
    icon: Landmark,
    phase: 7,
    summary: "Track configured funded-account rules, drawdown, consistency and payout records.",
    upcoming: ["Per-account configurable daily and maximum drawdown", "Consistency and payout estimates from journal data", "Payout history and clear calculation limitations"],
  },
  {
    path: "/achievements",
    label: "Payout & Achievements",
    icon: Trophy,
    phase: 7,
    summary: "Track real received payouts, broker earnings, certificates and milestones.",
    upcoming: ["Broker-wise payout analytics", "Certificate gallery and achievement timeline", "Monthly and yearly earnings history"],
  },
  {
    path: "/psychology",
    label: "Trading Psychology",
    icon: Brain,
    phase: 8,
    summary: "Track emotions and discipline, and spot repeating behaviour.",
    upcoming: ["Post-trade review questions", "Fear, greed, FOMO, revenge trading tracking", "Weekly psychology summary"],
  },
  {
    path: "/ai",
    label: "AI Trading Analyst",
    icon: Sparkles,
    phase: 9,
    summary: "Local Ollama analysis of your actual journal data. Educational only.",
    upcoming: ["Analyze single trades", "Detect repeated mistakes and overtrading", "Configurable local model"],
  },
  {
    path: "/reports",
    label: "Reports",
    icon: FileText,
    phase: 9,
    summary: "Daily, weekly and monthly reports.",
    upcoming: ["AI-written periodic reports", "Saved report history"],
  },
  {
    path: "/settings",
    label: "Settings",
    icon: Settings,
    phase: 1,
    summary: "Application information and preferences.",
    upcoming: ["Preferences", "Ollama model selection (Phase 9)"],
  },
];

// All skins share this information architecture. Keep the actual page styling independent.
export const NAV_GROUPS = [
  { label: "Overview", paths: ["/", "/wallet", "/accounts", "/command"] },
  { label: "Trading", paths: ["/journal", "/add-trade", "/review", "/terminal", "/strategies", "/calendar", "/news"] },
  { label: "Analytics", paths: ["/analytics", "/psychology", "/ai", "/reports"] },
  { label: "Account management", paths: ["/funded", "/risk", "/mt5", "/tradelocker", "/matchtrader", "/achievements"] },
  { label: "System", paths: ["/settings", "/appearance", "/backup"] },
];
export function navigationGroups(items: NavItem[] = NAV_ITEMS) {
  const assigned = new Set(NAV_GROUPS.flatMap(g => g.paths));
  return [...NAV_GROUPS.map(g => ({ label: g.label, items: g.paths.flatMap(path => items.filter(item => item.path === path)) })),
    {label: "More", items: items.filter(item => !assigned.has(item.path))}].filter(g => g.items.length);
}
