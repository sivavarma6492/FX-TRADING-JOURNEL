// Starts the FastAPI backend on 127.0.0.1:8000 using the project's virtual environment.
const { spawn, spawnSync } = require("child_process");
const { backendDir, venvPython, hasVenv } = require("./backend-python.cjs");

if (!hasVenv()) {
  console.error("Backend is not set up yet. Run:  npm run backend:setup");
  process.exit(1);
}
if (spawnSync(venvPython, ["-c", "import fastapi, uvicorn, sqlalchemy, httpx"], { cwd: backendDir, stdio: "ignore" }).status !== 0) {
  console.error("The backend's Python packages are missing or incomplete. Run:  npm run backend:setup");
  process.exit(1);
}
const child = spawn(venvPython, ["-m", "app.main"], { cwd: backendDir, stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 0));
process.on("SIGTERM", () => child.kill());
process.on("SIGINT", () => child.kill());
