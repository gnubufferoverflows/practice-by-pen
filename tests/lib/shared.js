// One browser for all tests. Every test gets a context of its own in it: a separate, empty space, like a private window.
//
// Do not start a browser with a new profile for each test. On Windows, Edge tries an empty Windows password in every new profile, and Windows
// counts it as a wrong one. After a few tests, the person at the computer cannot sign in any more for some minutes.
//
// The first test starts a keeper: this file as a process of its own. It starts the browser with one lasting profile, tells every test where the
// browser is, and closes it when no test has used it for a while. The keeper has a door (a named pipe) that only one process can open, so
// tests that start at the same moment still get the same browser. A test holds its connection to the door as long as it runs.
"use strict";
const { spawn, execFileSync } = require("child_process"), fs = require("fs"), net = require("net"), os = require("os"), path = require("path");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const REST = +process.env.PEN_TEST_REST || 120000;      // so many milliseconds the browser waits for the next test before it closes

function find() {
  if (process.env.BROWSER_EXE) return process.env.BROWSER_EXE;
  const win = ["PROGRAMFILES(X86)", "PROGRAMFILES", "LOCALAPPDATA"].map(k => process.env[k]).filter(Boolean).flatMap(p => [path.join(p, "Microsoft/Edge/Application/msedge.exe"), path.join(p, "Google/Chrome/Application/chrome.exe")]);
  const mac = ["Google Chrome", "Microsoft Edge", "Chromium"].map(n => `/Applications/${n}.app/Contents/MacOS/${n}`);
  for (const f of process.platform === "win32" ? win : mac) if (fs.existsSync(f)) return f;
  for (const n of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge"]) try { return execFileSync("which", [n], { stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { /* the next one */ }
  throw new Error("No Edge, Chrome or Chromium found. Give its path in BROWSER_EXE.");
}
const place = () => {
  const name = "practice-by-pen-tests-" + path.basename(find()).replace(/\.exe$/i, "").replace(/\W+/g, "-"), home = path.join(os.tmpdir(), name);
  return { home, profile: path.join(home, "profile"), door: process.platform === "win32" ? "\\\\.\\pipe\\" + name + "-" + os.userInfo().username : path.join(home, "door") };
};

// ---------- the keeper ----------
async function keep() {
  const { home, profile, door } = place(), file = path.join(profile, "DevToolsActivePort"), users = new Set();
  let proc = null, timer = 0, over = false, ready;
  const where = async () => {                           // the address of a browser that answers with this profile
    try { const [port, way] = fs.readFileSync(file, "utf8").trim().split("\n"); if ((await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(2000) })).ok) return `ws://127.0.0.1:${port}${way}`; } catch { /* there is none */ }
    return null;
  };
  const end = async () => {
    if (over) return;
    over = true;
    gate.close();
    for (const s of users) s.destroy();
    const url = await where();
    if (url) await new Promise(ok => { const ws = new WebSocket(url); ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: "Browser.close" })); ws.onclose = ws.onerror = ok; setTimeout(ok, 5000); });      // it saves its profile
    for (let i = 0; i < 50 && proc && proc.exitCode === null; i++) await sleep(100);
    if (proc && proc.exitCode === null) proc.kill();
    process.exit(0);
  };
  const rest = () => { clearTimeout(timer); if (!users.size) timer = setTimeout(end, REST); };
  const start = async () => {
    const old = await where();                          // a keeper was stopped by force, and its browser is still there
    if (old) return old;
    for (let go = 0; go < 3; go++) {                    // on a busy computer the browser sometimes does not start: then once more, with the same profile
      fs.rmSync(file, { force: true });
      const p = proc = spawn(find(), ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + profile, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-sync", "--disable-component-update", "--disable-background-networking",
        "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", ...(process.platform === "linux" ? ["--no-sandbox"] : []), "about:blank"], { stdio: "ignore" });
      let gone = false;
      p.on("error", () => { gone = true; });
      p.on("exit", () => { gone = true; });
      for (let i = 0; i < 200 && !gone; i++) { await sleep(100); const url = await where(); if (url) { p.on("exit", end); return url; } }
      if (!gone) p.kill();
      await sleep(500);
    }
    throw new Error("The test browser does not start: " + find());
  };
  const gate = net.createServer(s => {
    users.add(s);
    clearTimeout(timer);
    s.on("error", () => { /* the test has ended */ });
    s.on("close", () => { users.delete(s); rest(); });
    ready.then(url => s.write(JSON.stringify({ url }) + "\n"), e => s.end(JSON.stringify({ error: e.message }) + "\n"));
  });
  fs.mkdirSync(home, { recursive: true });
  if (process.platform !== "win32") await new Promise(ok => { const s = net.connect(door, () => process.exit(0)); s.on("error", e => { if (e.code === "ECONNREFUSED") fs.rmSync(door, { force: true }); ok(); }); });      // a door that a stopped keeper has left behind
  gate.on("error", () => process.exit(0));              // another keeper was faster
  gate.listen(door, () => { ready = start(); ready.catch(() => setTimeout(end, 1000)); rest(); });
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, end);
}

// ---------- a test ----------
let joined = null;
async function join() {
  const { door } = place();
  for (let t = Date.now(), last = 0; Date.now() - t < 70000;) {
    const got = await new Promise(ok => {
      const s = net.connect(door);
      let b = "";
      s.on("data", d => { b += d; if (b.includes("\n")) ok({ s, ...JSON.parse(b) }); });
      s.on("error", () => ok(null));
      s.on("close", () => { ok(null); joined = null; });
    });
    if (got && got.error) throw new Error(got.error);
    if (got) { got.s.unref(); return got.url; }
    if (Date.now() - last > 5000) { last = Date.now(); spawn(process.execPath, [__filename, "keep"], { detached: true, stdio: "ignore", windowsHide: true }).unref(); }
    await sleep(100);
  }
  throw new Error("The test browser does not start.");
}

// A new page in a context of its own: { send, hear, close }. The context goes when it is closed, or when the test ends in any way.
async function tab({ w = 1280, h = 860, bars = false } = {}) {
  const ws = new WebSocket(await (joined ||= join())), wait = new Map(), hear = [];
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error("The test browser does not answer.")); });
  let n = 0, session;
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) { const [ok, no] = wait.get(m.id); wait.delete(m.id); return m.error ? no(new Error(m.error.message)) : ok(m.result); }
    if (m.sessionId === session) for (const f of hear) f(m);
  };
  ws.onclose = () => { for (const [, no] of wait.values()) no(new Error("The test browser is gone.")); wait.clear(); };
  const say = (method, params = {}, sessionId) => new Promise((ok, no) => { if (ws.readyState !== 1) return no(new Error("The test browser is gone.")); wait.set(++n, [ok, no]); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });
  const { browserContextId } = await say("Target.createBrowserContext", { disposeOnDetach: true });
  const { targetId } = await say("Target.createTarget", { url: "about:blank", browserContextId, width: w, height: h });
  session = (await say("Target.attachToTarget", { targetId, flatten: true })).sessionId;
  const send = (method, params) => say(method, params, session);
  await send("Emulation.setScrollbarsHidden", { hidden: !bars });
  const close = async () => { await Promise.race([say("Target.disposeBrowserContext", { browserContextId }).catch(() => {}), sleep(3000)]); ws.close(); };      // only this context: other tests use the same browser
  return { send, hear, close };
}

module.exports = { tab, find, sleep, place };
if (require.main === module && process.argv[2] === "keep") keep();
