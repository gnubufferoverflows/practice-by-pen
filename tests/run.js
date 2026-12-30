// Runs all tests, several at the same time:  node tests/run.js [part of a name] [--jobs 6]
"use strict";
const { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), python = require("./lib/python.js")();
const args = process.argv.slice(2), j = args.indexOf("--jobs"), jobs = j < 0 ? Math.max(2, Math.min(6, Math.floor(os.cpus().length / 2))) : +args.splice(j, 2)[1], want = args[0] || "";
const files = ["page", ""].flatMap(d => fs.readdirSync(path.join(__dirname, d)).filter(f => /\.test\.js$|^test_.*\.py$/.test(f)).map(f => path.join(d, f))).filter(f => f.includes(want));
let bad = 0, at = 0;
const next = () => {
  const f = files[at++];
  if (!f) return null;
  const t = Date.now(), [program, ...first] = f.endsWith(".py") ? python : [process.execPath], p = spawn(program, [...first, path.join(__dirname, f)], { env: { ...process.env, PYTHONUTF8: "1", PYTHON: python[0] } });
  let out = "";
  for (const s of [p.stdout, p.stderr]) s.on("data", d => { out += d; });
  return new Promise(ok => p.on("close", code => { if (code) bad++; console.log(`${code ? "FAIL" : "ok  "} ${f} (${Math.round((Date.now() - t) / 1000)} s)${code || process.env.VERBOSE ? "\n" + out.trimEnd().replace(/^/gm, "     ") : ""}`); ok(); }));
};
const lane = async () => { for (let p; (p = next());) await p; };
Promise.all(Array.from({ length: jobs }, lane)).then(() => { console.log(bad ? `${bad} of ${files.length} files with problems` : `all ${files.length} files are good`); process.exit(bad ? 1 : 0); });
