// Turns the app login off (forgot password). Your journal data is not touched.
const { spawnSync } = require("child_process");
const { backendDir, venvPython, hasVenv } = require("./backend-python.cjs");
if (!hasVenv()) { console.error("Backend is not set up. Run: npm run backend:setup"); process.exit(1); }
process.exit(spawnSync(venvPython, ["-m", "app.reset_login"], { cwd: backendDir, stdio: "inherit" }).status ?? 1);
