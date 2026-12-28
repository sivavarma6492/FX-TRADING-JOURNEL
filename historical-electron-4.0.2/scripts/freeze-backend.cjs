// Packs the Python backend into ONE folder with its own Python (no Python needed on the target PC).
// Output: backend-dist/fxjournal-backend/  (used by the installer). Run on Windows to get a Windows backend.
const { spawnSync } = require("child_process");
const path = require("path");
const fs = require("fs");
const { backendDir, venvPython, hasVenv } = require("./backend-python.cjs");

if (!hasVenv()) { console.error("Run  npm run backend:setup  first."); process.exit(1); }
const run = (args, opts = {}) => {
  const r = spawnSync(venvPython, args, { cwd: backendDir, stdio: "inherit", ...opts });
  if (r.status !== 0) { console.error("\nFailed: python " + args.join(" ")); process.exit(r.status || 1); }
};
run(["-m", "pip", "install", "--quiet", "pyinstaller>=6.6,<7"]);

const root = path.join(__dirname, "..");
const out = path.join(root, "backend-dist");
fs.rmSync(out, { recursive: true, force: true });
const sep = process.platform === "win32" ? ";" : ":";
const hasMt5 = spawnSync(venvPython, ["-c", "import MetaTrader5"], { stdio: "ignore" }).status === 0;
if (process.platform === "win32" && !hasMt5) { console.error("Windows installer build requires MetaTrader5; run npm run backend:setup and use a supported 64-bit Python."); process.exit(1); }
console.log(hasMt5 ? "MetaTrader5 package found: it will be included." : "MetaTrader5 package not installed: the installed app will use journal-only mode (run  pip install -r backend/requirements-mt5.txt  in backend/.venv first to include MT5).");

const args = [
  "-m", "PyInstaller", "run_server.py", "--noconfirm", "--clean", "--onedir", "--name", "fxjournal-backend",
  "--distpath", out, "--workpath", path.join(root, "build", "pyi-work"), "--specpath", path.join(root, "build"),
  "--add-data", `${path.join(backendDir, "alembic.ini")}${sep}.`,
  "--add-data", `${path.join(backendDir, "migrations")}${sep}migrations`,
  "--paths", backendDir,
  "--collect-all", "alembic", "--collect-submodules", "uvicorn", "--collect-submodules", "keyring",
  "--collect-submodules", "app", "--hidden-import", "sqlalchemy.dialects.sqlite",
  "--exclude-module", "pytest",
];
if (hasMt5) args.push("--collect-all", "MetaTrader5");
run(args);
console.log("\nBackend packed in: " + path.join(out, "fxjournal-backend"));
