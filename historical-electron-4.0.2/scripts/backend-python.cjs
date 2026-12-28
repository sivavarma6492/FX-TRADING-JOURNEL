// Shared helper: find the Python that lives in backend/.venv (Windows or Mac/Linux).
const path = require("path");
const fs = require("fs");

const backendDir = path.join(__dirname, "..", "backend");
const venvPython =
  process.platform === "win32"
    ? path.join(backendDir, ".venv", "Scripts", "python.exe")
    : path.join(backendDir, ".venv", "bin", "python");

module.exports = { backendDir, venvPython, hasVenv: () => fs.existsSync(venvPython) };
