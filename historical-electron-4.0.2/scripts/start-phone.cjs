// Phone mode: builds the app, starts ONE server on your home network (PIN + read-only for phones) and shows the address and PIN.
const { spawn, spawnSync } = require("child_process");
const http = require("http");
const path = require("path");
const { backendDir, venvPython, hasVenv } = require("./backend-python.cjs");
const root = path.join(__dirname, "..");

if (!hasVenv()) { console.error("Backend is not set up yet. Run:  npm run backend:setup"); process.exit(1); }
console.log("Building the app for your phone (about a minute the first time)...");
const b = spawnSync(process.execPath, [path.join("node_modules", "vite", "bin", "vite.js"), "build"], { cwd: root, stdio: "inherit" });
if (b.status !== 0) { console.error("Build failed. Send me the error above."); process.exit(1); }

const server = spawn(venvPython, ["-m", "app.main"], { cwd: backendDir, stdio: "inherit", env: { ...process.env, SIVAAHO_LAN: "1" } });
server.on("exit", (c) => process.exit(c ?? 0));
const stop = () => { server.kill(); process.exit(0); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);

function getJson(url) {
  return new Promise((res) => http.get(url, (r) => { let d = ""; r.on("data", (x) => (d += x)); r.on("end", () => { try { res(JSON.parse(d)); } catch { res(null); } }); }).on("error", () => res(null)));
}
(async () => {
  for (let i = 0; i < 90; i++) {
    const info = await getJson("http://127.0.0.1:8000/api/phone/info");
    if (info && info.pin) {
      console.log("\n================ PHONE MODE IS ON ================");
      console.log("1. Put your phone on the SAME Wi-Fi as this computer.");
      console.log("2. Open this address in your phone's browser:");
      (info.urls.length ? info.urls : ["(not found: run ipconfig and use your IPv4 address with :8000)"]).forEach((u) => console.log("      " + u));
      console.log("3. PIN:  " + info.pin);
      console.log("Phones can only READ your journal. Press Ctrl+C here to turn phone mode off.");
      console.log("If Windows asks about the firewall, allow PRIVATE networks only.");
      console.log("===================================================\n");
      if (process.platform === "win32") spawn("cmd", ["/c", "start", "", "http://127.0.0.1:8000"], { stdio: "ignore" });
      return;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.error("The server did not start. Check the messages above.");
})();
