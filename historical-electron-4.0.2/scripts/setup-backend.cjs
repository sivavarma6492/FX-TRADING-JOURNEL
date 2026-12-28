// One-time setup: creates backend/.venv and installs Python packages. Repairs a broken .venv automatically.
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { backendDir, venvPython, hasVenv } = require("./backend-python.cjs");

function run(cmd, args, quiet = false) {
  if (!quiet) console.log(`> ${cmd} ${args.join(" ")}`);
  return spawnSync(cmd, args, { cwd: backendDir, stdio: quiet ? "ignore" : "inherit" });
}
const pipWorks = () => run(venvPython, ["-m", "pip", "--version"], true).status === 0;

// 1. A .venv without pip is broken (for example created by a Python without ensurepip). Try to repair, else rebuild.
if (hasVenv() && !pipWorks()) {
  console.log("The existing backend/.venv has no pip. Trying to repair it...");
  run(venvPython, ["-m", "ensurepip", "--upgrade"], true);
  if (!pipWorks()) {
    console.log("Repair failed. Deleting backend/.venv and creating a fresh one...");
    fs.rmSync(path.join(backendDir, ".venv"), { recursive: true, force: true });
  }
}

// 2. Create the environment if needed.
if (!hasVenv()) {
  const candidates = process.platform === "win32" ? ["python", "py -3", "py"] : ["python3", "python"];
  let ok = false;
  for (const c of candidates) {
    const [cmd, ...pre] = c.split(" ");
    const r = run(cmd, [...pre, "-m", "venv", ".venv"]);
    if (r.status === 0 && hasVenv() && pipWorks()) { ok = true; break; }
    fs.rmSync(path.join(backendDir, ".venv"), { recursive: true, force: true });
  }
  if (!ok) {
    console.error("\nCould not create a working Python environment.");
    console.error("Install Python 3.11, 3.12 or 3.13 from python.org (tick 'Add python.exe to PATH'), close and reopen the terminal, then run this again.");
    console.error("Check your Python with:  python --version");
    process.exit(1);
  }
}

// 3. Install the packages.
run(venvPython, ["-m", "pip", "install", "--upgrade", "pip"], true);
const r = run(venvPython, ["-m", "pip", "install", "-r", "requirements.txt"]);
if (r.status !== 0) {
  console.error("\nInstalling the Python packages failed. Check your internet connection and send me the error above.");
  process.exit(r.status ?? 1);
}

// MetaTrader 5 package: Windows only, and installed separately so a problem here never breaks the rest.
if (process.platform === "win32") {
  const m = run(venvPython, ["-m", "pip", "install", "-r", "requirements-mt5.txt"]);
  if (m.status !== 0) {
    console.warn("\nWARNING: the MetaTrader5 package could not be installed (the rest of the app works fine).");
    console.warn("MT5 import will be unavailable until this succeeds. Your Python version may be too new for it;");
    console.warn("check with: backend\\.venv\\Scripts\\python --version   and send me the error above.");
  }
} else {
  console.log("\nSkipping the MetaTrader5 package (it only exists for Windows).");
}
console.log("\nBackend setup complete. Next: npm run backend:dev   (and in a second terminal: npm run dev)");
