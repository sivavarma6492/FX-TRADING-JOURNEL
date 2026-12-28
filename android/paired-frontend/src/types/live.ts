import type { Mt5Account } from "../lib/api";

export interface ActiveAccount {
  id: number;
  name: string;
  broker: string;
  server: string;
  login: number | null;
  platform: string;
  currency: string;
  leverage: number | null;
  firm: string | null;
  firm_label: string | null;
  account_type: string;
  starting_balance: number;
  auto_created: boolean;
}

export interface LivePosition {
  ticket: number;
  symbol: string;
  direction: "BUY" | "SELL";
  volume: number;
  price_open: number;
  price_current: number;
  sl: number | null;
  tp: number | null;
  profit: number;
  swap: number;
  opened_at: string;
  risk_amount: number | null;
  comment: string;
}

export interface LiveMetrics {
  balance: number | null;
  equity: number | null;
  floating_profit: number;
  today_realized: number;
  today_pl: number;
  today_trades: number;
  today_series: number[];
  start_of_day_balance: number | null;
  daily_dd_amount: number;
  daily_dd_pct: number | null;
  daily_dd_warn_pct: number | null;
  open_positions: number;
  open_risk_amount: number;
  open_risk_pct: number | null;
  positions_without_sl: number;
  positions_risk_unknown: number;
}

export type RiskState = "off" | "unknown" | "ok" | "warning" | "breached";

export interface RiskRule {
  key: string;
  label: string;
  unit: string;
  limit: number | null;
  current: number | null;
  state: RiskState;
  detail: string;
}

export interface LiveSnapshot {
  simulated: boolean;
  connected: boolean;
  user_disconnected: boolean;
  error: string | null;
  terminal: { name: string; company: string; build: number; path: string; ping_ms: number | null; connected_to_broker: boolean } | null;
  account: Mt5Account | null;
  active_account: ActiveAccount | null;
  positions: LivePosition[];
  metrics: LiveMetrics;
  risk: RiskRule[];
  auto_sync: boolean;
  synced_now: boolean;
  last_sync_at: string | null;
  unread_notifications: number;
  server_time: string;
}

export type NotificationLevel = "info" | "success" | "warning" | "error";

export interface AppNotification {
  id: number;
  kind: string;
  category: string;
  level: NotificationLevel;
  title: string;
  message: string;
  created_at: string;
  read: boolean;
}
