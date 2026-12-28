import type { ActiveAccount, AppNotification, LiveSnapshot } from "../types/live";

// Small typed client for the local FastAPI backend (127.0.0.1 only).
// When the backend itself serves the app (phone mode, port 8000) use the same address; otherwise the local backend.
export const API_BASE = typeof location !== "undefined" && location.protocol.startsWith("http") && location.port !== "5173" ? "" : "http://127.0.0.1:8000";

export class ApiError extends Error {}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: "include", // the login cookie (needed when the app and API run on different ports)
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ApiError("Journal unavailable. Reopen the Windows app and retry.");
  }
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (res.status === 401 && body?.detail?.code === "login_required") window.dispatchEvent(new Event("sivaaho:login-required"));
      if (typeof body.detail === "string") detail = body.detail;
      else if (body.detail && typeof body.detail.message === "string")
        detail = body.detail.hint ? `${body.detail.message} ${body.detail.hint}` : body.detail.message;
      else if (Array.isArray(body.detail)) {
        detail = body.detail
          .map((d: { msg: string; loc?: (string | number)[] }) => {
            const msg = d.msg.replace(/^Value error, /, "");
            const field = d.loc && d.loc.length > 1 ? String(d.loc[d.loc.length - 1]) : "";
            return field ? `${field.replace(/_/g, " ")}: ${msg}` : msg;
          })
          .join("; ");
      }
    } catch {
      /* keep default message */
    }
    throw new ApiError(detail);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export interface Health {
  status: string;
  version: string;
  database: {
    path: string;
    backup_folder: string;
    schema_revision: string | null;
    accounts: number;
    trades: number;
  };
}

export interface Account {
  id: number;
  name: string;
  broker: string;
  account_type: string;
  platform: string;
  currency: string;
  starting_balance: number;
  is_active: boolean;
  created_at: string;
  server: string;
  mt5_login: number | null;
  leverage: number | null;
  firm: string | null;
  auto_created: boolean;
  provider?: string;
}

export interface AccountSummary extends Account {
  login: number | null;
  firm_label: string | null;
  is_active: boolean;
  balance: number;
  total_pl: number;
  closed_trades: number;
  open_trades: number;
  win_rate: number | null;
  profit_factor: number | null;
  last_trade_at: string | null;
}

export interface AccountInput {
  name: string;
  broker: string;
  account_type: string;
  starting_balance: number;
}

export interface BackupInfo {
  name: string;
  kind: "auto" | "manual" | "pre-restore";
  size_bytes: number;
  created_at: string;
}

export interface Screenshot {
  id: number;
  filename: string;
  created_at: string;
  screenshot_type?: string;
  title?: string | null;
  description?: string | null;
}

export interface Trade {
  id: number;
  account_id: number;
  account_name: string;
  source: string;
  symbol: string;
  direction: "BUY" | "SELL";
  entry_price: number;
  exit_price: number | null;
  stop_loss: number | null;
  take_profit: number | null;
  lot_size: number;
  entry_time: string;
  exit_time: string | null;
  gross_pl: number | null;
  commission: number;
  swap: number;
  net_pl: number | null;
  risk_pct: number | null;
  rr_ratio: number | null;
  session: string | null;
  strategy: string | null;
  setup_quality: number | null;
  emotion_before: string | null;
  emotion_during: string | null;
  emotion_after: string | null;
  notes: string | null;
  status: "open" | "closed";
  screenshots: Screenshot[];
}

/** Fields the user can set. Calculated fields (net P/L, R:R) are computed by the backend. */
export type TradeInput = Omit<
  Trade,
  "id" | "account_name" | "source" | "net_pl" | "status" | "screenshots" | "rr_ratio"
>;

export interface TradeFilters {
  q?: string;
  account_id?: string;
  symbol?: string;
  direction?: string;
  status?: string;
  strategy?: string;
  date_from?: string;
  date_to?: string;
}

export interface TradeQuery extends TradeFilters {
  sort?: string;
  order?: "asc" | "desc";
  limit?: number;
  offset?: number;
}

export interface Facets {
  symbols: string[];
  strategies: string[];
  emotions: string[];
  sessions: string[];
}

function qs(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") sp.set(k, String(v));
  });
  const text = sp.toString();
  return text ? `?${text}` : "";
}

export interface Kpis {
  balance: number | null;
  total_pl: number;
  total_trades: number;
  open_trades: number;
  winning_trades: number;
  losing_trades: number;
  breakeven_trades: number;
  win_rate: number | null;
  profit_factor: number | null;
  gross_profit: number;
  gross_loss: number;
  avg_rr: number | null;
  rr_trades: number;
  max_drawdown: number;
  max_drawdown_pct: number | null;
  avg_win: number | null;
  avg_loss: number | null;
  best_trade: number | null;
  worst_trade: number | null;
}

export interface DashboardData {
  mode: "equity" | "cumulative";
  start_equity: number;
  starting_balance: number;
  kpis: Kpis;
  equity: { t: string; equity: number; pl: number; symbol: string; trade_id: number }[];
  daily: { date: string; pl: number; trades: number; wins: number }[];
  monthly: { month: string; pl: number; trades: number; wins: number }[];
  distribution: { wins: number; losses: number; breakeven: number };
}

export interface DashboardQuery {
  account_id?: string;
  symbol?: string;
  date_from?: string;
  date_to?: string;
}

export interface Mt5Account {
  login: number;
  server: string;
  name: string;
  company: string;
  currency: string;
  leverage: number;
  mode: string;
  balance: number;
  equity: number;
  margin: number;
  margin_free: number;
  margin_level: number;
  profit: number;
}

export interface Mt5DiscoveredAccount {
  login: number; name: string; broker: string; server: string; currency: string;
  balance: number; equity: number; leverage: number | null; firm_name: string;
  terminal_name: string; simulated: boolean;
}
export interface FundedBrokerAccount {
  id:number; name:string; broker:string; server:string; login:number|string|null; currency:string; account_type:string;
  provider:string; firm_name:string; profile_id:number|null; balance:number; equity:number|null;
  reading_status:string; last_reading:string|null; last_trade_sync:string|null; connection_status:string;
}
export interface Mt5Discovery { connected: boolean; items: Mt5DiscoveredAccount[]; message: string; }
export interface Mt5FundedImportResult {
  created: boolean; account: { id: number; name: string; broker: string; server: string; login: number | null; currency: string; firm: string | null; account_type: string; starting_balance: number; auto_created: boolean }; profile: FundedProfile; message: string;
}

export interface Mt5Settings {
  terminal_path: string | null;
  server_utc_offset_hours: number;
  auto_sync: boolean;
  auto_sync_minutes: number;
}

export type Mt5State =
  | "package_missing" | "unsupported_platform" | "no_terminal" | "disconnected" | "connected" | "connected_no_account";

export interface Mt5Status {
  simulated: boolean;
  state: Mt5State;
  hint: string;
  error: string | null;
  connected: boolean;
  terminals_found: string[];
  terminal: { name: string; company: string; build: number; path: string; connected_to_broker: boolean } | null;
  account: Mt5Account | null;
  linked_account: { id: number; name: string } | null;
  last_sync: Record<string, string>;
  settings: Mt5Settings;
  read_only: boolean;
}

export interface SyncResult {
  imported: number;
  duplicates_skipped: number;
  still_open: number;
  skipped: { position_id: number; symbol: string; reason: string }[];
  imported_trades: { position_id: number; symbol: string; net_pl: number | null }[];
  account: { id: number; name: string };
  finished_at: string;
}


export interface FundedRules {
  daily_loss_limit_amount: number | null;
  daily_loss_limit_pct: number | null;
  max_loss_amount: number | null;
  max_loss_pct: number | null;
  drawdown_type: "static" | "trailing";
  drawdown_basis: "balance" | "equity";
  consistency_enabled: boolean;
  consistency_method: "best_day_pct" | "min_days";
  consistency_max_pct: number | null;
  consistency_min_days: number | null;
  profit_target_amount: number | null;
  minimum_trading_days: number | null;
  profit_split_pct: number | null;
  daily_reset_time: string;
  utc_offset_minutes: number;
}

export interface FundedProfile {
  profile_id: number; account_id: number; account_name: string; firm_name: string; profile_name: string;
  account_type: string; status: string; currency: string; initial_balance: number; initial_balance_estimated?:boolean; current_balance: number;
  journal_balance: number; current_equity: number | null; equity_available: boolean; balance_source: string; balance_status?: string; last_reading?:string|null;
  total_profit: number; daily_profit: number; daily_loss_limit: number | null; daily_loss_used: number;
  daily_drawdown_remaining: number | null; daily_breached: boolean; max_loss_limit: number | null;
  max_loss_used: number | null; max_drawdown_remaining: number | null; max_breached: boolean;
  drawdown_type: string; drawdown_basis: string; trading_days: number; best_day_profit: number;
  best_day_pct: number | null; consistency_remaining: number | null; consistency_ok: boolean | null;
  consistency_enabled: boolean; profit_target: number | null; payout_progress_pct: number | null;
  minimum_trading_days: number | null; minimum_days_met: boolean; payout_eligible_estimate: boolean;
  profit_split_pct: number | null; estimated_payout: number | null; rules: FundedRules; updated_at: string;
}

export interface FundedSnapshot {
  id: number; balance: number | null; equity: number | null; daily_profit: number;
  total_profit: number; status: string; captured_at: string;
}

export interface PayoutRecord {
  id: number; amount: number; currency: string; status: string; requested_at: string;
  paid_at: string | null; reference: string | null; notes: string | null;
}


export interface PortfolioCertificate {
  id: number; profile_id: number | null; broker_name: string; title: string; category: string;
  achievement_date: string | null; original_filename: string; content_type: string;
  description: string | null; created_at: string;
}
export interface PortfolioAchievement {
  id: number; profile_id: number | null; broker_name: string; title: string; category: string;
  achieved_at: string; notes: string | null; certificate_id: number | null;
}
export interface PortfolioPayout {
  id: number; profile_id: number; broker_name: string; account_name: string; amount: number;
  currency: string; status: string; requested_at: string; paid_at: string | null;
  reference: string | null; notes: string | null;
}
export interface PortfolioOverview {
  payouts: PortfolioPayout[]; total_payout_records: number; total_certificates: number;
  total_achievements: number; challenges_passed: number; funded_accounts_count: number; active_brokers: number;
  received_by_currency: Record<string, number>; pending_by_currency: Record<string, number>;
  monthly: { month: string; totals: Record<string, number> }[];
  yearly: { year: string; totals: Record<string, number> }[];
  brokers: { broker_name: string; paid: Record<string, number>; pending: Record<string, number>; count: number }[];
  certificates: PortfolioCertificate[]; achievements: PortfolioAchievement[];
}

export interface RiskLimits {
  max_risk_per_trade_pct: number | null;
  daily_loss_limit_pct: number | null;
  max_drawdown_pct: number | null;
  max_open_risk_pct: number | null;
  max_open_positions: number | null;
  max_consecutive_losses: number | null;
  max_daily_closed_trades?: number | null;
  max_lot_size?: number | null;
}

export interface ManualSpec {
  trade_tick_size: number;
  trade_tick_value: number;
  volume_min: number;
  volume_max: number;
  volume_step: number;
}

export interface CalcInput {
  account_id?: number | null;
  symbol: string;
  direction?: "BUY" | "SELL" | null;
  entry: number;
  stop_loss: number;
  take_profit?: number | null;
  risk_mode: "percent" | "amount";
  risk_value: number;
  balance?: number | null;
  spec?: ManualSpec | null;
}

export interface CalcResult {
  symbol: string;
  can_trade: boolean;
  lots: number;
  unrounded_lots: number;
  risk_per_lot: number;
  stop_distance: number;
  requested_risk_amount: number;
  actual_risk_amount: number;
  actual_risk_pct: number;
  min_lot_risk_amount: number;
  reward_amount: number | null;
  reward_risk: number | null;
  balance: number;
  balance_source: "mt5" | "journal" | "typed";
  spec: ManualSpec & Record<string, unknown>;
  spec_source: "mt5" | "manual";
  per_trade_limit_pct: number | null;
  within_limit: boolean;
  notes: string[];
  direction: "BUY" | "SELL";
  digits: number | null;
  point: number | null;
  contract_size: number | null;
  stop_points: number | null;
  ticks_to_stop: number;
  notional_value: number | null;
  ladder: { r: number; price: number; reward_amount: number }[];
  presets: { pct: number; risk_amount: number; lots: number; actual_risk_amount: number; can_trade: boolean }[];
}

export interface SymbolData {
  symbol: string;
  spec: ManualSpec & { digits?: number; point?: number; trade_contract_size?: number; currency_profit?: string; currency_base?: string };
  tick: { bid: number; ask: number; time: number } | null;
}

export const screenshotUrl = (id: number) => `${API_BASE}/api/screenshots/${id}/file`;

async function upload(path: string, file: File, fields: Record<string, string> = {}): Promise<any> {
  const body = new FormData();
  body.append("file", file);
  Object.entries(fields).forEach(([key, value]) => body.append(key, value));
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { method: "POST", body });
  } catch {
    throw new ApiError("Journal unavailable. Reopen the Windows app and retry.");
  }
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    throw new ApiError(typeof j.detail === "string" ? j.detail : `Upload failed (${res.status})`);
  }
  return res.json();
}


export interface TlAccount { id: number; acc_num: number | null; name: string | null; currency: string | null; balance: number | null }
export interface TlStatus {
  keyring_available: boolean; connected: boolean; signed_in: boolean;
  profile: { email: string; server: string; environment: string; remember: boolean } | null;
  accounts: TlAccount[]; selected: { id: number; acc_num: number | null; currency: string | null } | null;
  journal_account_id: number | null; error: string | null;
}
export interface TlPosition { id: number; symbol: string; side: string; qty: number; avg_price: number; unrealized_pl: number | null; opened_at: string | null }
export interface TlLive {
  connected: boolean; error: string | null; currency?: string; balance?: number | null; equity?: number | null; available_funds?: number | null;
  today_gross?: number | null; today_net?: number | null; today_fees?: number | null; today_trades?: number | null; floating_pl?: number; positions?: TlPosition[];
}
export interface TlSyncResult {
  imported: number; duplicates_skipped: number; still_open: number; skipped: { reason: string; symbol?: string; position_id?: number }[];
  needs_contract_size: string[]; recalculated: number; warnings: string[]; range_from: string; journal_account_id: number;
}
export interface TlSymbol { symbol: string; trades: number; missing_profit: number; contract_value: number | null }
export interface TlConnectInput { email: string; password: string; server: string; environment: "live" | "demo"; remember: boolean; base_url?: string }


export interface PsyReview { id: number; trade_id: number; followed_plan: boolean | null; discipline: number | null; mistakes: string[]; lesson: string | null; thought: string | null; reframe: string | null; biases: string[] }
export interface PsyCheckin { id: number; day: string; mood: number | null; focus: number | null; stress: number | null; sleep_hours: number | null; plan: string | null; reflection: string | null; ready_checks: string[] }
export interface PsyBucket { trades: number; net: number; avg: number | null; win_rate: number | null; small_sample: boolean }
export interface PsyInsights {
  trades_considered: number; trades_reviewed: number;
  emotions_before: (PsyBucket & { emotion: string })[]; mistakes: (PsyBucket & { mistake: string })[]; biases: (PsyBucket & { bias: string; meaning: string })[];
  plan: { followed: PsyBucket; broke: PsyBucket }; discipline: (PsyBucket & { score: number })[];
  revenge_window_minutes: number; after_loss: { within_window: PsyBucket; other: PsyBucket };
  trade_volume_days: { busy_days: PsyBucket; other_days: PsyBucket };
  mood_days: { low_mood: PsyBucket; high_mood: PsyBucket; days_with_both: number };
  min_sample: number; note: string;
}
export interface PsyTilt { level: "calm" | "watch" | "tilt"; reasons: string[]; suggestion: string; trades_today: number; net_today: number; losing_streak: number; quick_reentries: number; rule: string }
export interface PsyReadiness { status: "unknown" | "ready" | "caution" | "stop"; flags: string[]; ticked: number; total: number; missing?: string[]; message: string; note?: string }
export interface PsyWeekly { summary: string[]; checkins_this_week: number; checkin_streak_days: number; plan_followed_pct: number | null }
export interface PsyToReview { id: number; symbol: string; direction: string; net_pl: number | null; exit_time: string; emotion_before: string | null }


export interface AiStatus { running: boolean; models: string[]; model: string; host: string; message: string }
export interface AiAnswer { answer: string; model: string; based_on_trades: number; disclaimer: string }
export interface ReportItem { id: number; title: string; period: string; has_ai: boolean; created_at: string }
export interface ReportBody { id?: number; title: string; markdown: string; has_ai: boolean }


export interface DeepBucket { label: string; trades: number; net: number; avg: number | null; win_rate: number | null; profit_factor: number | null; small_sample: boolean }
export interface DeepAnalytics {
  trades: number; min_sample: number; notes: string[];
  summary: { net: number; win_rate: number | null; expectancy: number | null; avg_win: number | null; avg_loss: number | null; payoff_ratio: number | null; profit_factor: number | null;
    max_drawdown: number; recovery_factor: number | null; best_win_streak: number; worst_loss_streak: number; avg_rr_planned: number | null; trades_with_rr: number;
    avg_hold_win_min: number | null; avg_hold_loss_min: number | null };
  direction: DeepBucket[]; session: DeepBucket[]; weekday: DeepBucket[]; hour: DeepBucket[]; symbol: DeepBucket[]; holding: DeepBucket[];
}

export interface AuthState { enabled: boolean; authenticated: boolean; username: string | null; local: boolean }

export interface PhoneSession { local: boolean; lan_mode: boolean; authenticated: boolean }
export interface PhoneInfo { lan_mode: boolean; pin: string; urls: string[] }

export const api = {
  authState: () => request<AuthState>("/api/auth/state"),
  authLogin: (username: string, password: string, keep: boolean) =>
    request<{ ok: boolean; username: string }>("/api/auth/login", { method: "POST", body: JSON.stringify({ username, password, keep }) }),
  authLogout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  authSetup: (username: string, password: string) => request<{ ok: boolean }>("/api/auth/setup", { method: "POST", body: JSON.stringify({ username, password }) }),
  authChange: (current: string, next: string) => request<{ ok: boolean }>("/api/auth/change-password", { method: "POST", body: JSON.stringify({ current, new: next }) }),
  authDisable: (password: string) => request<{ ok: boolean }>("/api/auth/disable", { method: "POST", body: JSON.stringify({ password }) }),
  phoneSession: () => request<PhoneSession>("/api/phone/session"),
  phoneLogin: (pin: string) => request<{ ok: boolean }>("/api/phone/login", { method: "POST", body: JSON.stringify({ pin }) }),
  phoneInfo: () => request<PhoneInfo>("/api/phone/info"),
  phoneRotate: () => request<{ pin: string }>("/api/phone/rotate", { method: "POST" }),
  health: () => request<Health>("/api/health"),
  accounts: () => request<Account[]>("/api/accounts"),
  createAccount: (a: AccountInput) =>
    request<Account>("/api/accounts", { method: "POST", body: JSON.stringify(a) }),
  deleteAccount: (a: Account) => request<{ deleted_id: number; removed_trades: number; backup: string }>(`/api/accounts/${a.id}`, { method: "DELETE", body: JSON.stringify({name: a.name, created_at: a.created_at}) }),
  trades: (query: TradeQuery) =>
    request<{ items: Trade[]; total: number; net_pl_total: number }>(`/api/trades${qs({ ...query })}`),
  trade: (id: number) => request<Trade>(`/api/trades/${id}`),
  createTrade: (t: TradeInput) => request<Trade>("/api/trades", { method: "POST", body: JSON.stringify(t) }),
  updateTrade: (id: number, t: TradeInput) =>
    request<Trade>(`/api/trades/${id}`, { method: "PATCH", body: JSON.stringify(t) }),
  deleteTrade: (id: number) => request<void>(`/api/trades/${id}`, { method: "DELETE" }),
  dashboard: (q: DashboardQuery) =>
    request<DashboardData>(`/api/stats/dashboard${qs({ ...q, tz_offset_minutes: new Date().getTimezoneOffset() })}`),
  mt5Status: () => request<Mt5Status>("/api/mt5/status"),
  mt5Connect: (path?: string) => request<Mt5Status>("/api/mt5/connect", { method: "POST", body: JSON.stringify({ path: path || null }) }),
  mt5Disconnect: () => request<Mt5Status>("/api/mt5/disconnect", { method: "POST" }),
  mt5Link: (account_id: number) => request<Mt5Status>("/api/mt5/link", { method: "POST", body: JSON.stringify({ account_id }) }),
  mt5Unlink: (account_id: number) => request<Mt5Status>("/api/mt5/unlink", { method: "POST", body: JSON.stringify({ account_id }) }),
  mt5Sync: (date_from?: string) => request<SyncResult>("/api/mt5/sync", { method: "POST", body: JSON.stringify({ date_from: date_from ?? null }) }),
  mt5SaveSettings: (s: Mt5Settings) => request<Mt5Settings>("/api/mt5/settings", { method: "PUT", body: JSON.stringify(s) }),
  accountsOverview: () => request<AccountSummary[]>("/api/stats/accounts"),
  fundedProfiles: () => request<{ items: FundedProfile[]; defaults: FundedRules }>("/api/funded"),
  discoverFundedMt5Accounts: () => request<Mt5Discovery>("/api/funded/mt5/discover"),
  importFundedMt5Account: (login:number,server:string) => request<Mt5FundedImportResult>("/api/funded/mt5/import", { method: "POST", body: JSON.stringify({ login,server }) }),
  fundedBrokerAccounts: () => request<{items:FundedBrokerAccount[]}>("/api/funded/providers/accounts"),
  linkFundedBroker: (payload:{account_id:number;firm_name:string;profile_name:string;account_type:string}) => request<{created:boolean;profile:FundedProfile;message:string}>("/api/funded/providers/link",{method:"POST",body:JSON.stringify(payload)}),
  createFundedProfile: (p: { account_id: number; firm_name: string; profile_name: string; account_type: string; rules: Partial<FundedRules> }) =>
    request<FundedProfile>("/api/funded", { method: "POST", body: JSON.stringify(p) }),
  updateFundedProfile: (id: number, p: { firm_name?: string; profile_name?: string; account_type?: string; rules?: Partial<FundedRules> }) =>
    request<FundedProfile>(`/api/funded/${id}`, { method: "PUT", body: JSON.stringify(p) }),
  deleteFundedProfile: (id: number) => request<void>(`/api/funded/${id}`, { method: "DELETE" }),
  fundedSnapshots: (id: number) => request<{ items: FundedSnapshot[] }>(`/api/funded/${id}/snapshots`),
  captureFundedSnapshot: (id: number) => request<FundedSnapshot>(`/api/funded/${id}/snapshots`, { method: "POST" }),
  fundedPayouts: (id: number) => request<{ items: PayoutRecord[] }>(`/api/funded/${id}/payouts`),
  createFundedPayout: (id: number, p: { amount: number; currency: string; status: string; reference?: string; notes?: string }) =>
    request<PayoutRecord>(`/api/funded/${id}/payouts`, { method: "POST", body: JSON.stringify(p) }),
  updateFundedPayout: (id: number, payoutId: number, p: { status: string; reference?: string; notes?: string }) =>
    request<PayoutRecord>(`/api/funded/${id}/payouts/${payoutId}`, { method: "PATCH", body: JSON.stringify(p) }),
  riskLimits: (accountId?:number) => request<{ account: { id: number; name: string }; limits: RiskLimits }>(`/api/risk/limits${qs({account_id:accountId})}`),
  saveRiskLimits: (l: RiskLimits, accountId?:number) => request<{ account: { id: number; name: string }; limits: RiskLimits }>("/api/risk/limits", { method: "PUT", body: JSON.stringify({...l,account_id:accountId}) }),
  riskSymbol: (symbol: string,accountId?:number) => request<SymbolData>(`/api/risk/symbol${qs({symbol,account_id:accountId})}`),
  riskCalc: (c: CalcInput) => request<CalcResult>("/api/risk/calc", { method: "POST", body: JSON.stringify(c) }),
  mt5Live: () => request<LiveSnapshot>(`/api/mt5/live${qs({ tz_offset_minutes: new Date().getTimezoneOffset() })}`),
  mt5Timeline: (limit = 30) => request<AppNotification[]>(`/api/mt5/timeline${qs({ limit })}`),
  activeAccount: () => request<{ account: ActiveAccount | null }>("/api/accounts/active"),
  setActiveAccount: (account_id: number) =>
    request<{ account: ActiveAccount }>("/api/accounts/active", { method: "PUT", body: JSON.stringify({ account_id }) }),
  notifications: (limit = 50) => request<{ items: AppNotification[]; unread: number }>(`/api/notifications${qs({ limit })}`),
  markNotificationRead: (id: number) => request<{ unread: number }>(`/api/notifications/${id}/read`, { method: "POST" }),
  markAllNotificationsRead: () => request<{ unread: number }>("/api/notifications/read-all", { method: "POST" }),
  clearNotifications: () => request<void>("/api/notifications", { method: "DELETE" }),
  alertSettings: () => request<{ daily_dd_warn_pct: number | null }>("/api/alerts/settings"),
  saveAlertSettings: (daily_dd_warn_pct: number | null) =>
    request<{ daily_dd_warn_pct: number | null }>("/api/alerts/settings", { method: "PUT", body: JSON.stringify({ daily_dd_warn_pct }) }),
  mt5Diagnostics: () => request<Record<string, unknown>>("/api/mt5/diagnostics"),
  facets: () => request<Facets>("/api/trades/facets"),
  uploadScreenshot: (tradeId: number, file: File, fields: Record<string, string> = {}) => upload(`/api/trades/${tradeId}/screenshots`, file, fields),
  deleteScreenshot: (id: number) => request<void>(`/api/screenshots/${id}`, { method: "DELETE" }),
  csvUrl: (f: TradeFilters) => `${API_BASE}/api/trades/export.csv${qs({ ...f })}`,
  accountSnapshot: (accountId: string) =>
    request<AccountSnapshot>(`/api/accounts/snapshot?tz_offset_minutes=${new Date().getTimezoneOffset()}${accountId ? `&account_id=${accountId}` : ""}`),
  cloudStatus: () => request<CloudStatus>("/api/mt5/cloud/status"),
  cloudSetToken: (token: string) => request<{ token_configured: boolean }>("/api/mt5/cloud/token", { method: "PUT", body: JSON.stringify({ token }) }),
  cloudClearToken: () => request<{ token_configured: boolean }>("/api/mt5/cloud/token", { method: "DELETE" }),
  cloudAddAccount: (b: { display_name: string; login: number; broker: string; server: string; investor_password: string }) =>
    request<CloudAccount>("/api/mt5/cloud/accounts", { method: "POST", body: JSON.stringify(b) }),
  cloudSync: (id: number) => request<{ ok: boolean; status: string; message?: string; imported: number; duplicates_skipped: number }>(`/api/mt5/cloud/accounts/${id}/sync`, { method: "POST" }),
  cloudReconnect: (id: number) => request<CloudAccount>(`/api/mt5/cloud/accounts/${id}/reconnect`, { method: "POST" }),
  cloudState: (id: number) => request<{ ready: boolean; message: string; live?: { balance: number; equity: number; currency: string; open_positions: number } }>(`/api/mt5/cloud/accounts/${id}/state`),
  cloudDisconnect: (id: number, removeCloud = true) => request<{ cloud_account_removed: boolean }>(`/api/mt5/cloud/accounts/${id}?remove_cloud=${removeCloud}`, { method: "DELETE" }),
  cloudLog: (id: number) => request<{ at: string; ok: boolean; imported: number; duplicates: number; code: string | null; message: string | null }[]>(`/api/mt5/cloud/accounts/${id}/log`),
  remoteStatus: () => request<{ configured: boolean; url: string | null; last_pull: string | null }>("/api/sync/remote"),
  remoteSave: (url: string, token: string) => request<{ configured: boolean }>("/api/sync/remote", { method: "PUT", body: JSON.stringify({ url, token }) }),
  remoteClear: () => request<{ configured: boolean }>("/api/sync/remote", { method: "DELETE" }),
  remotePull: () => request<{ new_trades: number; duplicates_skipped: number; accounts: number }>("/api/sync/pull", { method: "POST" }),
  getBrand: () => request<{ name: string; tagline: string }>("/api/preferences/brand"),
  putBrand: (b: { name: string; tagline: string }) => request<{ name: string; tagline: string }>("/api/preferences/brand", { method: "PUT", body: JSON.stringify(b) }),
  getScopePref: () => request<{ scope: string }>("/api/preferences"),
  putScopePref: (scope: string) => request<{ scope: string }>("/api/preferences/scope", { method: "PUT", body: JSON.stringify({ scope }) }),
  portfolioOverview: () => request<PortfolioOverview>("/api/portfolio/overview"),
  createPortfolioPayout: (p: { profile_id: number; amount: number; currency: string; status: string; requested_at?: string; paid_at?: string; reference?: string; notes?: string }) =>
    request<PortfolioPayout>("/api/portfolio/payouts", { method: "POST", body: JSON.stringify(p) }),
  deletePortfolioPayout: (id: number) => request<void>(`/api/portfolio/payouts/${id}`, { method: "DELETE" }),
  uploadCertificate: (file: File, fields: Record<string, string>) => upload("/api/portfolio/certificates", file, fields) as Promise<PortfolioCertificate>,
  deleteCertificate: (id: number) => request<void>(`/api/portfolio/certificates/${id}`, { method: "DELETE" }),
  addAchievement: (p: { profile_id?: number | null; broker_name: string; title: string; category: string; achieved_at?: string; notes?: string; certificate_id?: number | null }) =>
    request<PortfolioAchievement>("/api/portfolio/achievements", { method: "POST", body: JSON.stringify(p) }),
  deleteAchievement: (id: number) => request<void>(`/api/portfolio/achievements/${id}`, { method: "DELETE" }),
  backups: () => request<BackupInfo[]>("/api/backups"),
  createBackup: () => request<BackupInfo>("/api/backups", { method: "POST" }),
  restoreBackup: (name: string) =>
    request<{ restored: string; safety_backup: string }>(`/api/backups/${encodeURIComponent(name)}/restore`, {
      method: "POST",
    }),
  tlStatus: () => request<TlStatus>("/api/tradelocker/status"),
  tlConnect: (b: TlConnectInput) => request<TlStatus>("/api/tradelocker/connect", { method: "POST", body: JSON.stringify(b) }),
  tlSelect: (account_id: number) => request<TlStatus>("/api/tradelocker/select", { method: "POST", body: JSON.stringify({ account_id }) }),
  tlDisconnect: (forget: boolean) => request<TlStatus>("/api/tradelocker/disconnect", { method: "POST", body: JSON.stringify({ forget }) }),
  tlLive: () => request<TlLive>("/api/tradelocker/live"),
  tlSync: (days: number) => request<TlSyncResult>("/api/tradelocker/sync", { method: "POST", body: JSON.stringify({ days }) }),
  tlSetStart: (value: number) => request<{ starting_balance: number }>("/api/tradelocker/starting-balance", { method: "PUT", body: JSON.stringify({ value }) }),
  tlContracts: () => request<{ journal_account_id: number; symbols: TlSymbol[] }>("/api/tradelocker/contracts"),
  tlSaveContracts: (values: Record<string, number | null>) =>
    request<{ symbols: TlSymbol[]; profit_filled_in: number }>("/api/tradelocker/contracts", { method: "PUT", body: JSON.stringify({ values }) }),
  psyOptions: () => request<{ emotions: string[]; mistakes: string[]; biases: Record<string, string>; ready_checks: string[] }>("/api/psychology/options"),
  psyToReview: (accountId: string) => request<{ trades: PsyToReview[] }>(`/api/psychology/to-review${accountId ? `?account_id=${accountId}` : ""}`),
  psyGetReview: (tradeId: number) => request<{ review: PsyReview | null }>(`/api/psychology/trades/${tradeId}/review`),
  psySaveReview: (tradeId: number, b: { followed_plan: boolean | null; discipline: number | null; mistakes: string[]; lesson: string; thought: string; reframe: string; biases: string[] }) =>
    request<{ review: PsyReview }>(`/api/psychology/trades/${tradeId}/review`, { method: "PUT", body: JSON.stringify(b) }),
  psyCheckins: () => request<{ checkins: PsyCheckin[] }>("/api/psychology/checkins?limit=30"),
  psySaveCheckin: (b: Omit<PsyCheckin, "id">) => request<{ checkin: PsyCheckin }>("/api/psychology/checkins", { method: "PUT", body: JSON.stringify(b) }),
  psyTilt: (accountId: string) => request<PsyTilt>(`/api/psychology/tilt?tz_offset_minutes=${-new Date().getTimezoneOffset()}${accountId ? `&account_id=${accountId}` : ""}`),
  psyReadiness: (day: string) => request<PsyReadiness>(`/api/psychology/readiness?day=${day}`),
  psyWeekly: (accountId: string) => request<PsyWeekly>(`/api/psychology/weekly${accountId ? `?account_id=${accountId}` : ""}`),
  psyInsights: (accountId: string) => request<PsyInsights>(`/api/psychology/insights${accountId ? `?account_id=${accountId}` : ""}`),
  aiStatus: () => request<AiStatus>("/api/ai/status"),
  aiSetModel: (model: string) => request<AiStatus>("/api/ai/settings", { method: "PUT", body: JSON.stringify({ model }) }),
  aiAnalyze: (b: { mode: string; question?: string; account_id?: number | null; period: string }) =>
    request<AiAnswer>("/api/ai/analyze", { method: "POST", body: JSON.stringify(b) }),
  reportPreview: (b: { period: string; account_id?: number | null; with_ai: boolean }) =>
    request<ReportBody>("/api/reports/preview", { method: "POST", body: JSON.stringify(b) }),
  reportSave: (b: { period: string; account_id?: number | null; with_ai: boolean }) =>
    request<ReportBody>("/api/reports", { method: "POST", body: JSON.stringify(b) }),
  reportList: () => request<{ reports: ReportItem[] }>("/api/reports"),
  reportGet: (id: number) => request<ReportBody>(`/api/reports/${id}`),
  reportDelete: (id: number) => request<{ ok: boolean }>(`/api/reports/${id}`, { method: "DELETE" }),
  deepAnalytics: (accountId: string, days: number | null) =>
    request<DeepAnalytics>(`/api/analytics/deep?tz_offset_minutes=${new Date().getTimezoneOffset()}${accountId ? `&account_id=${accountId}` : ""}${days ? `&days=${days}` : ""}`),
};

/** One account's dashboard numbers. `status`: live (MT5 read in the last 30 s) / saved (last reading kept) / journal (never read live). */
export type SnapshotRow = {
  account: { id: number; name: string; currency: string }; status: "live" | "saved" | "journal"; live: boolean;
  age_seconds: number | null; last_live_at: string | null; last_trade_sync_at: string | null;
  balance: number; balance_source: "live" | "last_synced" | "journal"; equity: number | null; equity_available: boolean;
  floating_profit: number | null; journal_balance: number; open_positions: number; open_positions_source: "broker" | "journal";
  open_risk_pct: number | null; positions_without_sl: number | null;
  today_pl: number; today_trades: number; week_pl: number; month_pl: number; net_pl: number;
  gross_profit: number; gross_loss: number; closed_trades: number; wins: number; losses: number;
  win_rate: number | null; profit_factor: number | null; max_drawdown: number; current_drawdown: number;
  start_of_day_balance: number; daily_dd_amount: number; daily_dd_pct: number;
};
export type AccountSnapshot = { found: boolean; accounts: SnapshotRow[]; totals: (Partial<SnapshotRow> & { accounts?: number; live_accounts?: number; mixed_currencies?: boolean }) | null };

export type CloudAccount = {
  id: number; name: string; broker: string; server: string; login: number | null; currency: string; provider: string;
  connection_status: string; last_sync_at: string | null; sync_checkpoint: string | null; sync_error: string | null; sync_failures: number; region: string | null;
};
export type CloudStatus = { provider: string; token_configured: boolean; token_source: string | null; accounts: CloudAccount[]; background_note: string };
