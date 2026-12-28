// Runs against an isolated TEMP database, never against the user's journal.
// Run after npm run build and npm run backend:freeze. Use --source for Python source.
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const crypto = require("node:crypto");
const readline = require("node:readline");
const root = path.resolve(__dirname, "..");
const useSource = process.argv.includes("--source");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "fx-journal-smoke-"));
const delay = ms => new Promise(r => setTimeout(r, ms));
let child;
let output = "";
let blocker;
let currentToken;

async function request(origin, route, options = {}) {
  return fetch(origin + route, { ...options, headers: { "x-journal-session": currentToken, ...(options.headers || {}) }, signal: AbortSignal.timeout(2000) });
}
async function stop() {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const c = child;
  await new Promise(resolve => {
    const timer = setTimeout(() => { c.kill(); }, 5000);
    c.once("exit", () => { clearTimeout(timer); resolve(); });
    c.stdin.end();
  });
  child = null;
}
async function launch(preferred) {
  const token = crypto.randomBytes(32).toString("hex");
  currentToken = token;
  const exe = path.join(root, "backend-dist", "fxjournal-backend", process.platform === "win32" ? "fxjournal-backend.exe" : "fxjournal-backend");
  const command = useSource ? (process.env.FXJOURNAL_TEST_PYTHON || "python") : exe;
  let port;
  output = "";
  child = spawn(command, useSource ? ["run_server.py"] : [], {
    cwd: useSource ? path.join(root, "backend") : path.dirname(exe),
    stdio: ["pipe","pipe","pipe"], windowsHide: true,
    env: { ...process.env, SIVAAHO_DESKTOP: "1", SIVAAHO_DATA_DIR: temp,
      SIVAAHO_DESKTOP_TOKEN: token, SIVAAHO_PREFERRED_PORT: String(preferred),
      SIVAAHO_UI_DIR: path.join(root, "dist"), SIVAAHO_LAN: "0", SIVAAHO_SERVE_UI: "1",
      PYTHONUNBUFFERED: "1" },
  });
  let failed;
  child.on("error", e => { failed = e; });
  child.stdin.on("error", () => {});
  readline.createInterface({ input: child.stdout }).on("line", line => {
    const m = /^FXJOURNAL_PORT=(\d+)$/.exec(line);
    if (m) port = Number(m[1]); else output += line + "\n";
  });
  child.stderr.on("data", chunk => { output += chunk.toString(); });
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (failed) throw failed;
    if (child.exitCode !== null) throw new Error("Backend exited " + child.exitCode);
    if (port) {
      const origin = "http://127.0.0.1:" + port;
      let r;
      try { r = await request(origin, "/desktop-ready", { headers: { "x-startup-token": token } }); } catch {}
      if (r?.ok) {
        assert.deepEqual(await r.json(), { service: "fx-trading-journal", status: "ok" });
        assert.equal((await request(origin, "/desktop-ready")).status, 404);
        assert.equal((await fetch(origin + "/api/auth/state", {signal: AbortSignal.timeout(2000)})).status, 403);
        const html = await (await request(origin, "/")).text();
        assert.match(html, /FX-TRADING JOURNAL/);
        const asset = html.match(/src="([^"]+\.js)"/)?.[1];
        assert.ok(asset, "Built UI has a JavaScript bundle");
        assert.equal((await request(origin, "/" + asset.replace(/^\.\//,""))).status, 200);
        return { origin, port };
      }
    }
    await delay(250);
  }
  throw new Error("Desktop readiness timed out");
}

(async () => {
  blocker = net.createServer();
  await new Promise((resolve, reject) => { blocker.once("error", reject); blocker.listen(0, "127.0.0.1", resolve); });
  const occupied = blocker.address().port;
  const { origin, port } = await launch(occupied);
  assert.notEqual(port, occupied);
  assert.equal((await request(origin, "/api/auth/state")).status, 200);
  assert.equal((await request(origin, "/api/health")).status, 200);
  const setup = await request(origin, "/api/auth/setup", { method: "POST", headers: {"Content-Type":"application/json"},
    body: JSON.stringify({ username:"desktop_test",password:"Local-Smoke-Test-123" }) });
  assert.equal(setup.status, 200);
  await stop();
  const second = await launch(port);
  let state = await (await request(second.origin, "/api/auth/state")).json();
  assert.equal(state.enabled, true);
  assert.equal(state.authenticated, false);
  assert.equal((await request(second.origin, "/api/trades")).status, 401);
  assert.equal((await request(second.origin, "/api/health")).status, 401);
  assert.equal((await request(second.origin, "/ready")).status, 200);
  const login = await request(second.origin, "/api/auth/login", { method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({username:"desktop_test", password:"Local-Smoke-Test-123"}) });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  assert.equal((await request(second.origin, "/api/trades", {headers:{cookie}})).status, 200);
  assert.ok(fs.statSync(path.join(temp, "sivaaho.db")).size > 0);
  console.log("PASS: bundled UI and files, readiness token, occupied-port fallback, persistent login, protected journal, graceful restarts.");
})().catch(error => { console.error(error, "\nBackend output:\n" + output); process.exitCode = 1; }).finally(async () => {
  await stop();
  if (blocker) blocker.close();
  fs.rmSync(temp, {recursive:true,force:true});
});
