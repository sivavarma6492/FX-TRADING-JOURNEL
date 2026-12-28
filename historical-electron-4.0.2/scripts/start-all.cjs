// One command: starts the backend and the app, waits until both are ready, then opens your browser.
const { spawn } = require("child_process");
const http = require("http");
const path = require("path");
const root = path.join(__dirname, "..");
const kids = [];

function start(name, args) {
  const c = spawn(process.execPath, args, { cwd: root, stdio: "inherit" });
  c.on("exit", (code) => { if (code) console.error(`[${name}] stopped (code ${code}).`); });
  kids.push(c);
}
function up(url) {
  return new Promise((res) => http.get(url, (r) => { r.resume(); res(r.statusCode < 500); }).on("error", () => res(false)));
}
async function waitFor(url, label) {
  for (let i = 0; i < 90; i++) { if (await up(url)) return true; await new Promise((r) => setTimeout(r, 1000)); }
  console.error(`${label} did not start within 90 seconds. Check the messages above.`);
  return false;
}
function stop() { kids.forEach((k) => k.kill()); process.exit(0); }
process.on("SIGINT", stop); process.on("SIGTERM", stop);

start("backend", [path.join("scripts", "run-backend.cjs")]);
start("app", [path.join("node_modules", "vite", "bin", "vite.js"), "--host", "127.0.0.1", "--port", "5173", "--strictPort"]);
(async () => {
  const a = await waitFor("http://127.0.0.1:8000/ready", "Backend");
  const b = await waitFor("http://127.0.0.1:5173/", "App");
  if (a && b) {
    console.log("\nFX-TRADING JOURNAL is ready: http://127.0.0.1:5173   (press Ctrl+C here to stop everything)");
    const url = "http://127.0.0.1:5173";
    if (process.platform === "win32") spawn("cmd", ["/c", "start", "", url], { stdio: "ignore" });
    else if (process.platform === "darwin") spawn("open", [url], { stdio: "ignore" });
  }
})();
