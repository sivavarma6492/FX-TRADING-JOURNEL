// FX Trading Journal: one local server per desktop launch, with bounded startup.
const { app, BrowserWindow, ipcMain, shell, dialog } = require("electron");
const path = require("path");
const os = require("os");
const http = require("http");
const { spawn } = require("child_process");
const fs = require("fs");
const crypto = require("crypto");
const readline = require("readline");

const isDev = process.env.SIVAAHO_DEV === "1";
const DEV_URL = "http://127.0.0.1:5173";
const START_TIMEOUT_MS = 75_000;
let mainWindow = null;
let backend = null;
let appOrigin = null;
let quitting = false;
let starting = false;
let launcherLog;
let dataDir;
let serverFailed = false;
let sessionToken = null;
app.setAppUserModelId("FXTrading.Journal.Desktop");

// Keep the original Windows profile directory (database, login, backups, screenshots).
if (app.isPackaged) {
  const profilePath = path.join(app.getPath("appData"), "FX-TRADING JOURNAL");
  fs.mkdirSync(profilePath, { recursive: true });
  app.setPath("userData", profilePath);
}
const hasLock = app.requestSingleInstanceLock();
if (!hasLock) app.quit();

function log(message) {
  if (!launcherLog) return;
  try { fs.appendFileSync(launcherLog, `${new Date().toISOString()} ${message}\n`, "utf8"); } catch { /* preserve startup error */ }
}
function initializeLogs() {
  dataDir = app.isPackaged ? path.join(app.getPath("userData"), "data") : path.join(__dirname, "..", "data");
  const logDir = path.join(dataDir, "logs");
  fs.mkdirSync(logDir, { recursive: true });
  launcherLog = path.join(logDir, "desktop-startup.log");
  if (fs.existsSync(launcherLog) && fs.statSync(launcherLog).size > 2_000_000) {
    fs.rmSync(launcherLog + ".previous", { force: true });
    fs.renameSync(launcherLog, launcherLog + ".previous");
  }
  log(`Starting desktop version ${app.getVersion()}, platform ${process.platform}`);
}

function probe(port, token) {
  return new Promise((resolve) => {
    const req = http.get({
      hostname: "127.0.0.1", port, path: "/desktop-ready",
      headers: { "x-startup-token": token, "x-journal-session": token }, timeout: 1000,
    }, (res) => {
      if (res.statusCode !== 200) { res.resume(); resolve(false); return; }
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { body += chunk; if (body.length > 4096) req.destroy(); });
      res.on("end", () => {
        try { const data = JSON.parse(body); resolve(data.service === "fx-trading-journal" && data.status === "ok"); }
        catch { resolve(false); }
      });
      res.on("error", () => resolve(false));
      res.on("aborted", () => resolve(false));
    });
    req.on("error", () => resolve(false));
    req.on("timeout", () => { req.destroy(); resolve(false); });
  });
}

async function stopBackend() {
  const child = backend;
  if (!child) return;
  backend = null;
  await new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve();
    const timer = setTimeout(() => { try { child.kill(); } catch {} resolve(); }, 4000);
    child.once("exit", () => { clearTimeout(timer); resolve(); });
    // EOF tells the packaged process to shut down gracefully.
    try { child.stdin.end(); } catch { try { child.kill(); } catch {} }
  });
}

async function startBackend() {
  await stopBackend();
  const packaged = app.isPackaged;
  const portableRuntime = packaged && fs.existsSync(path.join(process.resourcesPath, "python", "python.exe"));
  const uiDir = packaged && !portableRuntime ? path.join(process.resourcesPath, "ui") : path.join(__dirname, "..", "dist");
  if (!fs.existsSync(path.join(uiDir, "index.html"))) throw new Error("Journal interface files are missing. Rebuild or reinstall the application.");
  let command, args, cwd;
  if (portableRuntime) {
    cwd = path.join(app.getAppPath(), "backend");
    command = path.join(process.resourcesPath, "python", "python.exe");
    args = ["-B", "-u", "-X", "utf8", path.join(cwd, "run_server.py")];
  } else if (packaged) {
    cwd = path.join(process.resourcesPath, "backend");
    command = path.join(cwd, process.platform === "win32" ? "fxjournal-backend.exe" : "fxjournal-backend");
    args = [];
    if (!fs.existsSync(command)) throw new Error("The bundled backend is missing. Reinstall the application.");
  } else {
    const { backendDir, venvPython, hasVenv } = require("../scripts/backend-python.cjs");
    if (!hasVenv()) throw new Error("The source project's Python environment is missing. Run the Windows builder or npm run backend:setup.");
    command = venvPython;
    cwd = backendDir;
    args = ["run_server.py"];
  }
  const token = crypto.randomBytes(32).toString("hex");
  sessionToken = token;
  let preferredPort = 38457;
  const portFile = path.join(dataDir, "desktop-port.txt");
  try {
    const saved = Number(fs.readFileSync(portFile, "utf8"));
    if (Number.isInteger(saved) && saved >= 1024 && saved <= 65535 && saved !== 5173) preferredPort = saved;
  } catch {}
  const child = spawn(command, args, {
    cwd, stdio: ["pipe", "pipe", "pipe"], windowsHide: true,
    env: { ...process.env, SIVAAHO_DATA_DIR: dataDir, SIVAAHO_DESKTOP: "1",
      SIVAAHO_DESKTOP_TOKEN: token, SIVAAHO_PREFERRED_PORT: String(preferredPort),
      SIVAAHO_LAN: "0", SIVAAHO_SERVE_UI: "1", SIVAAHO_UI_DIR: uiDir,
      PYTHONUNBUFFERED: "1", PYTHONIOENCODING: "utf-8" },
  });
  backend = child;
  let port = null;
  let failure = null;
  let ready = false;
  child.stdin.on("error", () => {});
  child.on("error", (e) => { failure = e.message; log(`Backend process error: ${e.message}`); });
  readline.createInterface({ input: child.stdout }).on("line", (line) => {
    const match = /^FXJOURNAL_PORT=(\d+)$/.exec(line);
    if (match) {
      const value = Number(match[1]);
      if (value >= 1024 && value <= 65535) { port = value; log(`Backend selected loopback port ${port}`); }
    } else log("[backend] " + line);
  });
  readline.createInterface({ input: child.stderr }).on("line", (line) => log("[backend] " + line));
  child.once("exit", (code, signal) => {
    failure = `Backend stopped (exit ${code ?? signal ?? "unknown"}).`;
    log(failure);
    if (backend === child) {
      backend = null;
      if (ready && !quitting && !starting) {
        serverFailed = true;
        void showFailure(failure);
      }
    }
  });
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (!quitting && Date.now() < deadline) {
    if (failure) throw new Error(failure);
    if (port && await probe(port, token)) {
      if (failure || backend !== child) throw new Error(failure || "Backend stopped before opening.");
      ready = true;
      try { fs.writeFileSync(portFile, String(port), "utf8"); } catch {}
      log("Verified authenticated desktop readiness endpoint.");
      return `http://127.0.0.1:${port}`;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Backend did not become ready within 75 seconds. Check the startup log for the exact error.");
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1000, minHeight: 650,
    backgroundColor: "#08090b", title: "FX-TRADING JOURNAL", show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"), contextIsolation: true,
      nodeIntegration: false, sandbox: true, webSecurity: true,
      allowRunningInsecureContent: false, devTools: isDev,
    },
  });
  mainWindow.webContents.session.webRequest.onBeforeSendHeaders((details, callback) => {
    if (!isDev && sessionToken && appOrigin && new URL(details.url).origin === appOrigin) {
      details.requestHeaders["X-Journal-Session"] = sessionToken;
    }
    callback({ requestHeaders: details.requestHeaders });
  });
  mainWindow.once("ready-to-show", () => mainWindow?.show());
  mainWindow.on("closed", () => { mainWindow = null; });
  const sameOrigin = (url) => {
    try { return !!appOrigin && new URL(url).origin === appOrigin; } catch { return false; }
  };
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!sameOrigin(url)) event.preventDefault();
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (sameOrigin(url)) return { action: "allow", overrideBrowserWindowOptions: {
      webPreferences: { sandbox: true, nodeIntegration: false, contextIsolation: true, webSecurity: true },
    }};
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });
}

async function showFailure(reason) {
  log(`Startup error: ${reason}`);
  appOrigin = null;
  sessionToken = null;
  await stopBackend();
  if (quitting || !mainWindow || mainWindow.isDestroyed()) return;
  // Show a static failure page instead of leaving the spinner running.
  await mainWindow.loadFile(path.join(__dirname, "startup-error.html")).catch(() => {});
  mainWindow.show();
  const result = await dialog.showMessageBox(mainWindow, {
    type: "error", title: "FX Trading Journal startup", message: "The local journal could not open.",
    detail: `${reason}\n\nYour journal data has not been deleted.\n\nLog: ${launcherLog || "data/logs/desktop-startup.log"}`,
    buttons: ["Retry", "Open logs folder", "Close"], defaultId: 0, cancelId: 2, noLink: true,
  });
  if (result.response === 0 && !quitting) void openJournal();
  else if (result.response === 1 && launcherLog) {
    await shell.openPath(path.dirname(launcherLog));
    app.quit();
  } else app.quit();
}

async function openJournal() {
  if (starting || quitting || !mainWindow) return;
  starting = true;
  serverFailed = false;
  let problem = null;
  try {
    if (!isDev) {
      await mainWindow.loadFile(path.join(__dirname, "startup.html"));
      appOrigin = await startBackend();
      if (!backend || serverFailed) throw new Error("The backend stopped during startup.");
    } else appOrigin = DEV_URL;
    if (!quitting && mainWindow) {
      await mainWindow.loadURL(appOrigin + "/");
      if (!isDev && !backend) throw new Error("The backend stopped while loading the journal.");
      if (!isDev) launchSavedTerminal();
    }
  } catch (error) { problem = error instanceof Error ? error.message : String(error); }
  finally { starting = false; }
  if (problem && !quitting) await showFailure(problem);
}

// Preserve the optional broker-terminal auto-launch preference from v4.0.1.
function preferenceFile() { return path.join(app.getPath("userData"), "mt5-launch.json"); }
function validTerminal(exe) {
  return typeof exe === "string" && /^[a-z]:\\/i.test(exe) &&
    path.basename(exe).toLowerCase() === "terminal64.exe";
}
function savedTerminal() {
  try { const exe = JSON.parse(fs.readFileSync(preferenceFile(), "utf8")); return validTerminal(exe) ? exe : ""; }
  catch { return ""; }
}
function launchSavedTerminal() {
  if (process.platform !== "win32") return;
  const exe = savedTerminal();
  if (!exe || !fs.existsSync(exe)) return;
  require("child_process").execFile("tasklist.exe", ["/FI","IMAGENAME eq terminal64.exe","/NH"], { windowsHide: true, timeout: 8000 }, (err, out) => {
    if (!quitting && !err && !/terminal64[.]exe/i.test(out)) void shell.openPath(exe).then(result => { if (result) log("MT5 auto-launch could not start: " + result); });
  });
}
ipcMain.handle("mt5:launch", async (event, action) => {
  if (!mainWindow || !appOrigin || event.sender !== mainWindow.webContents || new URL(event.senderFrame.url).origin !== appOrigin) {
    throw new Error("Invalid window");
  }
  if (!["get", "choose", "off"].includes(action)) throw new Error("Invalid MT5 action");
  if (action === "off") fs.rmSync(preferenceFile(), { force: true });
  if (action === "choose") {
    const result = await dialog.showOpenDialog(mainWindow, { title: "Choose your broker's MT5 terminal64.exe",
      defaultPath: process.env.ProgramFiles, properties: ["openFile"], filters: [{ name: "MT5 terminal", extensions: ["exe"] }] });
    if (!result.canceled) {
      const exe = result.filePaths[0];
      if (!validTerminal(exe) || !fs.existsSync(exe)) throw new Error("Select the installed terminal64.exe.");
      fs.writeFileSync(preferenceFile(), JSON.stringify(exe), "utf8");
    }
  }
  return savedTerminal();
});

ipcMain.handle("app:getInfo", () => ({
  name: app.getName(), version: app.getVersion(), electron: process.versions.electron,
  chrome: process.versions.chrome, node: process.versions.node, platform: process.platform,
  arch: process.arch, hostname: os.hostname(), userDataPath: app.getPath("userData"), isDev,
}));
ipcMain.handle("window:control", (_event, action) => {
  if (!["minimize", "maximize", "close"].includes(action)) throw new Error("Invalid window action");
  if (!mainWindow) return;
  if (action === "minimize") mainWindow.minimize();
  if (action === "maximize") mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
  if (action === "close") mainWindow.close();
});

if (hasLock) app.whenReady().then(async () => {
  createWindow();
  try { initializeLogs(); } catch (e) { await showFailure(String(e)); return; }
  await openJournal();
});
app.on("second-instance", () => {
  if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus(); }
});
app.on("window-all-closed", () => app.quit());
app.on("before-quit", (event) => {
  if (backend && !quitting) {
    event.preventDefault();
    quitting = true;
    void stopBackend().finally(() => app.quit());
  } else quitting = true;
});
