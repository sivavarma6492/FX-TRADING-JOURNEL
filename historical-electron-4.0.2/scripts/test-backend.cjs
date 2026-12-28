const { spawnSync } = require("child_process");
const { backendDir, venvPython, hasVenv } = require("./backend-python.cjs");
if (!hasVenv()) { console.error("Run: npm run backend:setup"); process.exit(1); }
process.exit(spawnSync(venvPython, ["-m", "pytest", "-q"], { cwd: backendDir, stdio: "inherit" }).status ?? 1);
