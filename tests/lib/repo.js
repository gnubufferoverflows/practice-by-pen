// A copy of the project in a temporary folder, with a course in it, and its real server. The tests never touch the courses, settings and keys of the person who runs them.
"use strict";
const { spawn, spawnSync } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), python = require("./python.js"), ROOT = path.join(__dirname, "../..");
function repo(name, course) {
  const [program, ...first] = python(), dir = fs.mkdtempSync(path.join(os.tmpdir(), "pen-repo-")), at = path.join(dir, "courses", name), open = [];
  for (const f of ["app", "penlib", "examples", "pen.py"]) fs.cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true, filter: s => !/__pycache__|(^|[\\/])work([\\/]|$)/.test(path.relative(ROOT, s)) });      // the project itself may be in a folder called work
  fs.mkdirSync(path.join(at, "exams"), { recursive: true });
  fs.writeFileSync(path.join(at, "course.md"), `---\n${Object.entries(course.meta).map(([k, v]) => `${k}: ${v}`).join("\n")}\n---\n\n${course.notes || ""}\n`);
  for (const x of course.exams) fs.writeFileSync(path.join(at, "exams", x.id + ".md"), x.text);
  for (const k in course.files) { fs.mkdirSync(path.dirname(path.join(at, k)), { recursive: true }); fs.writeFileSync(path.join(at, k), course.files[k]); }
  const env = { ...process.env, HOME: dir, USERPROFILE: dir, PYTHONUTF8: "1", PEN_TEST_KEY: "test-key-1", NO_PROXY: "*" };
  for (const k in env) if (/_API_KEY$/i.test(k)) delete env[k];
  const pen = (...a) => { const r = spawnSync(program, [...first, "pen.py", ...a], { cwd: dir, env, encoding: "utf8" }); return { code: r.status, text: r.stdout + r.stderr }; };
  const start = (...a) => {                             // a command that goes on running: { said(), until(pattern), stop() }
    const p = spawn(program, [...first, "-u", "pen.py", ...a], { cwd: dir, env });
    let out = "", over = null;
    for (const s of [p.stdout, p.stderr]) s.on("data", d => { out += d; });
    p.on("close", code => { over = code; });
    open.push(p);
    return { said: () => out, over: () => over, stop: () => { p.kill(); return new Promise(ok => { if (over !== null) ok(); else p.on("close", ok); }); }, until: async (re, ms = 15000) => { const t = Date.now(); for (;;) { const m = re.exec(out); if (m) return m; if (Date.now() - t > ms || (over !== null && !re.test(out))) return null; await new Promise(r => setTimeout(r, 40)); } } };
  };
  const settings = x => fs.writeFileSync(path.join(dir, "settings.local.json"), JSON.stringify({ ai: x }));
  const close = () => { for (const p of open) try { p.kill(); } catch { /* it has ended */ } for (let i = 0; i < 20; i++) try { fs.rmSync(dir, { recursive: true, force: true }); break; } catch { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100); } };
  return { dir, at, pen, start, settings, close, python: [program, ...first], work: (...p) => path.join(at, "work", ...p), json: (...p) => { try { return JSON.parse(fs.readFileSync(path.join(at, "work", ...p), "utf8")); } catch { return null; } } };
}

// What a good AI would answer to a request: every new line is right
function answer(text) {
  const auto = /WHEN TO SPEAK/.test(text), ids = /each of the parts (.+?), these three rows/.exec(text)[1].split(", "), rows = [], at = {};
  for (const m of text.matchAll(/Lines? (\d+)(?: to (\d+))? stands? (?:in the space under|on the printed text of) part (\d+(?:\.\d+|[a-z])?)/g)) for (let n = +m[1]; n <= +(m[2] || m[1]); n++) at[n] = m[3];
  for (const m of text.matchAll(/^(?:Part ([\w.]+): )?[Ll]ines? (\d+)(?: to (\d+))?\. New or changed: ([\d, ]+|none)\./gm)) for (const n of m[4] === "none" ? [] : m[4].split(", ")) rows.push(`LINE ${n} | ${m[1] || at[n] || ids[0]} | right | text of line ${n}`);
  const known = rows.concat([...text.matchAll(/^\d+ (\| [\w.]+ \| [\w-]+ \|)/gm)].map(m => m[1]));
  for (const id of ids) { const seen = known.some(r => r.includes(`| ${id} |`)); rows.push(`PART ${id} | ${seen ? "working | 3" : "empty | 0"}${auto ? (seen ? " | show" : " | wait") : ""}`); if (!auto || seen) rows.push(seen ? "SAY The start is right." : "SAY -", seen ? "HINT What comes next?" : "HINT -"); }
  return rows.join("\n");
}
module.exports = { repo, answer };
