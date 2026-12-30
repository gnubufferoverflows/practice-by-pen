// Finds Python (3.9 or newer) on this computer: [program, first arguments]
"use strict";
const { spawnSync } = require("child_process");
const tries = [[process.env.PYTHON], ["python3"], ["python"], ["py", "-3"]].filter(t => t[0]);
module.exports = () => { for (const [p, ...a] of tries) { const r = spawnSync(p, [...a, "-c", "import sys; print(sys.version_info >= (3, 9))"], { encoding: "utf8" }); if (!r.error && /True/.test(r.stdout)) return [p, ...a]; } throw new Error("Python 3.9 or newer was not found. Give its path in the environment variable PYTHON."); };
