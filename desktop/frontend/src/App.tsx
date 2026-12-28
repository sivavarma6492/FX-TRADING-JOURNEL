import {categoryFor} from "./store/clayPalette";
import {MusicStrip} from "./components/WelcomeCard";
import { useEffect, useState, type ReactNode } from "react";
import { HashRouter, Route, Routes, useLocation, Navigate } from "react-router-dom";
import Sidebar from "./components/Sidebar";
import { NAV_ITEMS } from "./lib/nav";
import TradingTerminal from "./features/terminal/TradingTerminal";
import CommandCenter from "./features/command/CommandCenter";
import { WalletPage, TradingAccountsPage, ProfilesPage, ReviewPage, CalendarPage, BackupPage } from "./pages/Professional";
import Dashboard from "./pages/Dashboard";
import AppearancePanel from "./components/AppearancePanel";
import Settings from "./pages/Settings";
import PhasePage from "./pages/PhasePage";
import AddTrade from "./pages/AddTrade";
import TradeJournal from "./pages/TradeJournal";
import TradeDetail from "./pages/TradeDetail";
import EditTrade from "./pages/EditTrade";
import Mt5Page from "./features/mt5/Mt5Page";
import RiskPage from "./features/risk/RiskPage";
import PsychologyPage from "./features/psychology/PsychologyPage";
import AiAnalystPage from "./features/ai/AiAnalystPage";
import ReportsPage from "./features/reports/ReportsPage";
import AnalyticsPage from "./features/analytics/AnalyticsPage";
import MatchTraderPage from "./features/matchtrader/MatchTraderPage";
import TradeLockerPage from "./features/tradelocker/TradeLockerPage";
import FundedWorkspace from "./features/funded/FundedWorkspace";
import NewsPage from "./features/news/NewsPage";
import AchievementsPage from "./features/achievements/AchievementsPage";
import TopBar from "./components/TopBar";
import StatusBar from "./components/StatusBar";
import { accountService } from "./services/accountService";
import MobileNav from "./components/MobileNav";
import PinGate from "./components/PinGate";
import LoginPage from "./components/LoginPage";
import { AuthContext, RemoteContext, type AuthInfo } from "./lib/remote";
import { brandStore } from "./store/brandStore";
import { scopeStore } from "./store/scopeStore";
import { api, type AuthState, type PhoneSession } from "./lib/api";

export default function App() {
  // On the computer the session is "local". The app may also need a sign-in (login) or, on a phone, the PIN.
  const [phone, setPhone] = useState<PhoneSession | null | "offline">(null);
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [startupError, setStartupError] = useState<string | null>(null);
  const load = () => {
    setStartupError(null);
    setPhone(null);
    setAuth(null);
    Promise.all([api.phoneSession(), api.authState()]).then(([p, a]) => {
      setPhone(p);
      setAuth(a);
    }).catch((error: unknown) => {
      // Never assume login is disabled merely because a request failed.
      setStartupError(error instanceof Error ? error.message : "Could not connect to your journal.");
    });
  };
  useEffect(() => {
    scopeStore.bindRemote((v) => api.putScopePref(v));
    load();
    const expired = () => setAuth((a) => (a ? { ...a, authenticated: false } : a)); // session ended while using the app
    window.addEventListener("sivaaho:login-required", expired);
    return () => window.removeEventListener("sivaaho:login-required", expired);
  }, []);

  const signedIn = auth !== null && (!auth.enabled || auth.authenticated) && phone !== null && (phone === "offline" || phone.local || phone.authenticated || auth.enabled);
  useEffect(() => {
    if (signedIn) api.getBrand().then((b) => brandStore.hydrate(b)).catch(() => undefined);
    if (signedIn) api.getScopePref().then((r) => scopeStore.hydrate(r.scope)).catch(() => undefined); // the server's remembered account wins
  }, [signedIn]);

  if (startupError) return <div className="flex min-h-full items-center justify-center p-8"><div className="glass-panel max-w-lg rounded-2xl p-8"><h1 className="text-xl font-bold text-title">Journal could not connect</h1><p role="alert" className="mt-3 text-sm text-zinc-400">{startupError}</p><button onClick={load} className="mt-6 rounded-xl bg-accent px-5 py-3 text-sm font-bold text-white">Try again</button></div></div>;
  if (phone === null || auth === null) return <div className="p-8 text-sm font-semibold text-zinc-400">Loading…</div>;
  const remote = phone !== "offline" && !phone.local;
  if (auth.enabled && !auth.authenticated) return <LoginPage remote={remote} onDone={load} />;
  if (!auth.enabled && phone !== "offline" && !phone.authenticated) return <PinGate onDone={load} />;
  const info: AuthInfo = { enabled: auth.enabled, username: auth.username, refresh: load, signOut: () => { void api.authLogout().then(load); } };
  return <AuthContext.Provider value={info}><Shell remote={remote} /></AuthContext.Provider>;
}

function Shell({ remote }: { remote: boolean }) {
  // One poller for the whole app: every page reads the active account and live MT5 state from it.
  useEffect(() => {
    accountService.start();
    return () => accountService.stop();
  }, []);

  return (
    // HashRouter works when the app is loaded from file:// in production Electron.
    <RemoteContext.Provider value={remote}>
    <HashRouter>
      <div className="app-shell flex h-full">
        <Sidebar />
        <div className="app-workspace flex min-w-0 flex-1 flex-col">
        <TopBar />
        <MusicStrip/>
        <PageSurface>
          <Routes>
            {NAV_ITEMS.map((item) => {
              let element = <PhasePage item={item} />;
              if (item.path === "/") element = <Dashboard />;
              if(item.path==="/wallet") element=<WalletPage/>;
              if(item.path==="/accounts") element=<TradingAccountsPage/>;
              if(item.path==="/news") element=<NewsPage/>;
              if(item.path==="/strategies") element=<ProfilesPage key="strategy" kind="strategy"/>;
              if(item.path==="/review") element=<ReviewPage/>;
              if(item.path==="/calendar") element=<CalendarPage/>;
              if(item.path==="/backup") element=<BackupPage/>;
              if (item.path === "/command") element = <CommandCenter />;
              if (item.path === "/terminal") element = <TradingTerminal mode={remote ? "device" : "desktop"} />;
              if (item.path === "/settings") element = <Settings />;
              if (item.path === "/appearance") element = <div className="page-enter max-w-5xl"><h1 className="appearance-heading">Appearance</h1><AppearancePanel /></div>;
              if (item.path === "/journal") element = <TradeJournal />;
              if (item.path === "/add-trade") element = <AddTrade />;
              if (item.path === "/mt5") element = <Mt5Page />;
              if (item.path === "/risk") element = <RiskPage />;
              if (item.path === "/tradelocker") element = <TradeLockerPage />;
              if (item.path === "/matchtrader") element = <MatchTraderPage />;
              if (item.path === "/psychology") element = <PsychologyPage />;
              if (item.path === "/analytics") element = <AnalyticsPage />;
              if (item.path === "/ai") element = <AiAnalystPage />;
              if (item.path === "/reports") element = <ReportsPage />;
              if (item.path === "/funded") element = <FundedWorkspace />;
              if (item.path === "/achievements") element = <AchievementsPage />;
              return <Route key={item.path} path={item.path} element={element} />;
            })}
            <Route path="/firms" element={<Navigate to="/funded?tab=rules" replace/>} />
            <Route path="/journal/:id" element={<TradeDetail />} />
            <Route path="/journal/:id/edit" element={<EditTrade />} />
            <Route path="*" element={<Dashboard />} />
          </Routes>
        </PageSurface>
        <div className="app-status"><StatusBar /></div>
        </div>
      </div>
      <MobileNav />
    </HashRouter>
    </RemoteContext.Provider>
  );
}

function PageSurface({children}:{children:ReactNode}){const loc=useLocation();return <main className="app-main flex-1 overflow-y-auto p-8" data-clay-category={categoryFor(loc.pathname)}>{children}</main>}
