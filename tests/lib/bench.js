// The test bench for the page: a web server with the page and an exam, a stand-in for the storage and the AI, and a browser with a pen.
"use strict";
const http = require("http"), fs = require("fs"), path = require("path"), { launch, sleep } = require("./browser.js"), { writer } = require("./hand.js");
const APP = path.join(__dirname, "../../app"), Ink = require(path.join(APP, "ink.js"));
const CSP = "default-src 'none'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; img-src 'self' data: blob:; font-src 'self' data: https://cdnjs.cloudflare.com; connect-src 'self'; base-uri 'none'; form-action 'none'";
const TYPE = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".md": "text/plain; charset=utf-8" };

// The page with the given course inside, as "pen.py build" makes it, and a store with live updates: /db/get, /db/set, /db/live.
// course: { meta, notes, exams: [{ id, title, text }], files: { "figures/a.svg": "<svg…" } }; null: the bare page, on which a student opens files; built: a page that "pen.py build" has made
function server(course, built) {
  const docs = new Map(), live = new Set(), log = [], stats = { set: 0, get: 0, over: 0, busy: new Map(), fail: "", delay: 60, missing: [] };
  const put = (p, data) => { docs.set(p, data); for (const r of live) r.write(`data: ${JSON.stringify({ p, data })}\n\n`); };
  const page = () => {
    if (built) return built;
    const html = fs.readFileSync(path.join(APP, "index.html"), "utf8");
    if (!course) return html;
    const files = {};
    for (const k in course.files || {}) { const d = course.files[k]; files[k] = Buffer.isBuffer(d) ? "data:image/png;base64," + d.toString("base64") : "data:image/svg+xml," + encodeURIComponent(d); }
    const inside = JSON.stringify({ course: { meta: course.meta || {}, notes: course.notes || "" }, exams: course.exams, files }).replace(/</g, "\\u003c");
    return html.replace('<script src="exam.js">', () => `<script type="application/json" id="course">${inside}</script>\n<script src="exam.js">`);
  };
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, "http://x"), json = x => { r.writeHead(200, { "content-type": "application/json" }); r.end(JSON.stringify(x)); };
    if (u.pathname === "/db/live") { r.writeHead(200, { "content-type": "text/event-stream" }); r.write(":ok\n\n"); live.add(r); q.on("close", () => live.delete(r)); return; }
    if (u.pathname === "/db/get") { stats.get++; const p = u.searchParams.get("p"); return setTimeout(() => json({ data: docs.has(p) ? docs.get(p) : null, fail: stats.fail }), stats.delay); }
    if (u.pathname === "/db/set") {
      let b = "";
      q.on("data", c => { b += c; });
      q.on("end", () => {
        const { p, data } = JSON.parse(b), n = (stats.busy.get(p) || 0) + 1;
        if (n > 1) stats.over++;
        stats.busy.set(p, n);
        setTimeout(() => { stats.busy.set(p, stats.busy.get(p) - 1); if (!stats.fail) { stats.set++; log.push([Date.now(), p, b.length]); put(p, data); } json({ fail: stats.fail }); }, stats.delay);
      });
      return;
    }
    const name = decodeURIComponent(u.pathname), f = path.join(APP, name), send = d => { r.writeHead(200, { "content-type": name === "/" ? TYPE[".html"] : TYPE[path.extname(f)] || "application/octet-stream", ...(course ? { "content-security-policy": CSP } : {}), "cache-control": "no-store" }); r.end(d); };
    if (name === "/") return send(page());
    if (name.startsWith("/examples/")) { const at = path.join(APP, "..", name); return fs.readFile(at, (e, d) => { if (e) { stats.missing.push(name); r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": TYPE[path.extname(at)] || "application/octet-stream" }); r.end(d); }); }
    fs.readFile(f, (e, d) => { if (e) { stats.missing.push(name); r.writeHead(404); return r.end(); } send(d); });
  });
  return new Promise(ok => srv.listen(0, "127.0.0.1", () => ok({ url: `http://127.0.0.1:${srv.address().port}/`, docs, log, stats, put, course, close: () => { live.forEach(r => r.end()); srv.closeAllConnections(); srv.close(); } })));
}

// A host as a Claude artifact has it: storage, and an AI that answers in the agreed form. window.H is the control desk:
//   mode    right | wrong | odd | the code of an error        reply    the answer to a question by hand
//   when    "wait": the AI does not want to speak yet          done     the AI calls every part finished
//   cached  true: a read gives a copy that the storage has not confirmed, as when it cannot be reached
//   text    (n, request) => how the AI reads line n
//   asked   all requests so far { text, blobs, tier }
const PACE = k => k ? `{ const k = ${k}, T = window.setTimeout.bind(window), D = Date.now.bind(Date), t0 = D(); window.setTimeout = (f, ms = 0, ...a) => T(f, ms / k, ...a); Date.now = () => Math.round(t0 + (D() - t0) * k); }` : "";      // the clock of the page runs faster, so that a test does not wait for the pauses
const HOST = (o = {}) => `
window.H = { reply: "ASKED what is a stroma?\\nANSWER The fluid **around** the thylakoids. You need it in line 2.", asked: [], opened: [], mode: ${JSON.stringify(o.mode || "right")}, think: ${o.think ?? 300}, max: ${o.max || 5}, open: 0, most: 0, consent: ${o.consent !== false}, subs: 0 };
{ const o = ${JSON.stringify({ none: o.none || [], slow: o.slow || 40, stale: o.stale || null, hang: !!o.hang })}, wait = ms => new Promise(r => setTimeout(r, ms)), freeze = x => { if (x && typeof x === "object") { Object.freeze(x); Object.values(x).forEach(freeze); } return x; };
  const subs = new Map(); let es = null;
  const snap = (id, data, fromCache, hasPendingWrites) => ({ id, exists: !!data, data: () => data ? freeze(JSON.parse(JSON.stringify(data))) : undefined, metadata: { fromCache, hasPendingWrites } });
  const tell = (p, data, cache, own) => { for (const f of subs.get(p) || []) f(snap(p.split("/").pop(), data, cache, own)); };
  const good = p => { const n = p.split("/"); if (n.length % 2 || n.some(x => !/^[\\w.~:@+-]+$/.test(x))) throw new TypeError("bad path " + p); if (!p.startsWith("data/users/u_1/")) throw new TypeError("foreign path " + p); };
  const db = { doc: p => { good(p); return {
    get: async () => { const x = await (await fetch("/db/get?p=" + encodeURIComponent(p))).json(); if (x.fail) throw { code: x.fail, message: "" }; return snap(p.split("/").pop(), x.data, !!H.cached, false); },
    set: async data => { const text = JSON.stringify(data); if (text.length > 256 * 1024) throw { code: "invalid_argument", message: "too big" }; const body = JSON.parse(text); setTimeout(() => tell(p, body, false, true)); const x = await (await fetch("/db/set", { method: "POST", body: JSON.stringify({ p, data: body }) })).json(); if (x.fail) throw { code: x.fail, message: "" }; },
    onSnapshot: (next, err) => { H.subs++; if (!subs.has(p)) subs.set(p, new Set()); subs.get(p).add(next);
      if (!es) { es = new EventSource("/db/live"); es.onmessage = e => { const { p, data } = JSON.parse(e.data); tell(p, data, false, false); }; }
      if (o.stale && o.stale[p]) setTimeout(() => next(snap(p.split("/").pop(), o.stale[p], true, false)), 10);
      if (!o.hang) fetch("/db/get?p=" + encodeURIComponent(p)).then(r => r.json()).then(x => { if (!subs.get(p).has(next)) return; if (x.fail) { subs.get(p).delete(next); err({ code: x.fail, message: "" }); } else next(snap(p.split("/").pop(), x.data, false, false)); });
      return () => { if (subs.get(p).delete(next)) H.subs--; }; } }; } };
  H.answer = text => {                                  // an answer in the agreed form for everything that is new
    const auto = /WHEN TO SPEAK/.test(text), ids = /each of the parts (.+?), these three rows/.exec(text)[1].split(", "), rows = [], at = {};
    for (const m of text.matchAll(/Lines? (\\d+)(?: to (\\d+))? stands? (?:in the space under|on the printed text of) part (\\d+(?:\\.\\d+|[a-z])?)/g)) for (let n = +m[1]; n <= +(m[2] || m[1]); n++) at[n] = m[3];
    for (const m of text.matchAll(/^(?:Part ([\\w.]+): )?[Ll]ines? (\\d+)(?: to (\\d+))?\\. New or changed: ([\\d, ]+|none)\\./gm)) for (const n of m[4] === "none" ? [] : m[4].split(", ")) rows.push("LINE " + n + " | " + (m[1] || H.part || at[n] || ids[0]) + " | " + (H.mode === "wrong" && +n === (H.bad || 2) ? "wrong" : H.q && [].concat(H.q).includes(+n) ? "question" : "right") + " | " + (H.text ? H.text(+n, text) : "text of line " + n));
    const known = H.forget ? rows : rows.concat([...text.matchAll(/^\\d+ (\\| [\\w.]+ \\| [\\w-]+ \\|)/gm)].map(m => m[1]));
    for (const id of ids) { const seen = known.some(r => r.includes("| " + id + " |")), bad = rows.some(r => r.includes("| " + id + " | wrong")), say = !auto || (seen && H.when !== "wait"); rows.push("PART " + id + " | " + (seen ? (bad ? "working | " + (H.few ? 0 : 1) : H.done ? "done | 99" : "working | " + (H.few ? 0.5 : H.points ?? 3)) : "empty | 0") + (auto ? (say ? " | show" : " | wait") : "")); if (say) rows.push("SAY " + (seen ? (bad ? "Line " + (H.bad || 2) + ": this is not right yet." : "The start is right. The second reason is missing.") : "-"), "HINT " + (seen ? "What comes after the first step?" : "Start with the definition.")); }
    return rows.join("\\n"); };
  const sample = async (text, opt = {}) => {
    const call = { text, tier: opt.modelTier, cache: opt.cache, images: (opt.images || []).length, t: Date.now(), blobs: opt.images || [] }; H.asked.push(call); H.open++; H.most = Math.max(H.most, H.open);
    try {
      const gone = new Promise((_, no) => { if (opt.signal) { if (opt.signal.aborted) no({ code: "cancelled", message: "" }); opt.signal.addEventListener("abort", () => no({ code: "cancelled", message: "" })); } });
      await Promise.race([gone, wait(H.think)]);
      if (!H.consent) throw { code: "not_granted", message: "" };
      if (!["right", "wrong", "odd"].includes(H.mode)) throw H.mode === "usage" ? { code: "rate_limited", reason: "usage_limit", message: "" } : { code: H.mode, message: "" };
      const all = H.mode === "odd" ? "Sorry, I cannot read this." : /^Reply with the single/.test(text) ? "ready" : /has written a question to you by hand/.test(text) ? (typeof H.reply === "function" ? H.reply(text) : H.reply) : /asks for a first hint/.test(text) ? "Look at the green parts of the **cell** first." : typeof H.check === "function" ? H.check(text) : H.answer(text);
      if (opt.onText) for (let i = 0, step = Math.ceil(all.length / 4); i < all.length; i += step) { await Promise.race([gone, wait(20)]); opt.onText({ text: all.slice(0, i + step), delta: all.slice(i, i + step) }); }
      return { text: all, truncated: false, modelTierApplied: "default" };
    } finally { H.open--; } };
  sample.limits = async () => ({ maxPromptBytes: 262144, images: { maxCount: H.max, maxInputBytes: 2e7, mediaTypes: ["image/png"] } });
  window.claude = { use: async name => { await wait(o.slow); if (o.none.includes(name)) return null; if (name === "user") return { id: async () => "u_1" }; if (name === "db") return db; if (name === "sample") return sample; if (name === "comments") return { openComposer: async x => { H.opened.push(x.range ? x.range.toString() : x.element.id); return { opened: true }; } }; return null; } };
}`;

// o: host false = no host at all; settings: the saved settings of the page; keep: do not empty the browser's memory; hash, w, h, dark, mobile, scale, calm, bars, fast; sheets: how many papers to wait for
async function page(srv, name, o = {}) {
  const p = await launch(name, { w: o.w, h: o.h, dark: o.dark, mobile: o.mobile, scale: o.scale, bars: o.bars, calm: o.calm !== false, blocked: o.blocked,
    before: PACE(o.fast) + (o.host === false ? "" : HOST(o)) + (o.keep ? "" : "if(!window.name){localStorage.clear();window.name='x'}") + (o.settings ? `if(!localStorage.getItem("practice-by-pen:settings"))localStorage.setItem("practice-by-pen:settings",${JSON.stringify(JSON.stringify(o.settings))});` : "") + (o.before || "") });
  await p.open(srv.url + (o.path || "") + (o.hash || ""));
  if (o.sheets !== 0) await p.until(`document.querySelectorAll(".sheet").length>=${o.sheets || 1}`, 9000);
  p.where = (id, x, y) => p.ev(`(()=>{const e=document.getElementById(${JSON.stringify(id)}),r=e.getBoundingClientRect(),k=r.width/595.276;return[r.left+${x}*k,r.top+${y}*k,k]})()`);      // a place on a paper ("q-1") or a piece of it ("s-1.1", "s-1.1-1"), in points
  p.look = async (id, y = 100) => { await p.ev(`(()=>{const e=document.getElementById(${JSON.stringify(id)}),d=document.getElementById("desk"),r=e.getBoundingClientRect(),b=d.getBoundingClientRect(),k=r.width/595.276;d.scrollTop+=r.top+${y}*k-b.top-b.height*0.4})()`); await sleep(60); };
  p.down = (x, y, o = {}) => p.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: o.button || "left", buttons: o.buttons || 1, clickCount: 1, pointerType: o.type || "pen", force: o.force ?? .5 });
  p.moveTo = (x, y, o = {}) => p.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, button: o.button || (o.up ? "none" : "left"), buttons: o.up ? 0 : o.buttons || 1, pointerType: o.type || "pen", force: o.up ? 0 : o.force ?? .5 });
  p.up = (x, y, o = {}) => p.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: o.button || "left", buttons: 0, clickCount: 1, pointerType: o.type || "pen", force: 0 });
  p.stroke = async (pts, o = {}) => { await p.moveTo(pts[0][0], pts[0][1], { ...o, up: true }); await p.down(pts[0][0], pts[0][1], { ...o, force: pts[0][2] }); await Promise.all(pts.slice(1).map(q => p.moveTo(q[0], q[1], { ...o, force: q[2] }))); const e = pts.at(-1); await p.up(e[0], e[1], o); };
  p.write = async (id, fn, o = {}) => { const w = writer(Ink, { seed: o.seed || 7 }); fn(w); const [l, t, k] = await p.where(id, 0, 0); for (const r of w.raws) await p.stroke(r.filter((_, i) => i % 2 === 0 || i === r.length - 1).map(q => [l + q[0] * k, t + q[1] * k, q[2]]), o); return w; };
  p.text = sel => p.ev(`(e=>e?e.innerText.replace(/\\s+/g," ").trim():null)(document.querySelector(${JSON.stringify(sel)}))`);
  p.cards = () => p.ev(`[...document.querySelectorAll("#parts .part")].map(e=>[e.querySelector("h3").lastChild.textContent.trim(),e.querySelector(".verdict").textContent.trim(),e.querySelector("header .pts").textContent.trim(),(s=>!s||s.hidden?"":s.innerText.replace(/\\s+/g," ").trim())(e.querySelector(".say"))])`);      // the notes: [part, verdict, points, text]
  p.press = (id, name) => p.ev(`(()=>{const c=[...document.querySelectorAll("#parts .part")].find(e=>e.querySelector("h3").lastChild.textContent.trim()===${JSON.stringify(id)}),b=c&&[...c.querySelectorAll(".acts button")].find(b=>b.textContent.trim()===${JSON.stringify(name)});if(!b||b.hidden)return false;b.click();return true})()`);      // a button in the notes of a part
  p.saved = async () => { await p.until(`document.getElementById("saved").textContent!=="Saved"`, 1500); return p.until(`document.getElementById("saved").textContent==="Saved"`, 9000); };
  p.clear = async id => {                                // the Clear button beside a question, and yes in the panel
    const b = `document.querySelector('[aria-label="Clear ${id} and start over"]')`;
    await p.ev(`(r=>{const d=document.getElementById("desk").getBoundingClientRect();if(r.top<d.top+4||r.bottom>d.bottom-4)${b}.scrollIntoView({block:"center"})})(${b}.getBoundingClientRect())`);
    await sleep(150);
    await p.clickOn(`[aria-label="Clear ${id} and start over"]`);
    await sleep(520);
    await p.clickOn("#restart-go");
    await sleep(150);
  };
  // How much of each colour is in a picture for the AI: blue (work), violet (a question), green (the test's cell), gray and black (print)
  p.colors = (i, n) => p.ev(`(async()=>{const b=H.asked.at(${i}).blobs[${n}];if(!b)return null;const m=await createImageBitmap(b),c=new OffscreenCanvas(m.width,m.height),x=c.getContext("2d");x.drawImage(m,0,0);const d=x.getImageData(0,0,m.width,m.height).data,o={w:m.width,h:m.height,blue:0,violet:0,green:0,dark:0,ink:0};for(let i=0;i<d.length;i+=4){const[r,g,b]=[d[i],d[i+1],d[i+2]];if(r+g+b<700)o.ink++;if(b>r+60&&b>g+40)o.blue++;if(r>g+60&&b>g+60)o.violet++;if(g>r+30&&g>b+20)o.green++;if(r<90&&g<90&&b<90)o.dark++}return o})()`);
  p.picture = (i, n, file) => p.ev(`(async()=>{const b=H.asked.at(${i}).blobs[${n}];if(!b)return null;const a=new Uint8Array(await b.arrayBuffer());let s="";for(let i=0;i<a.length;i+=32768)s+=String.fromCharCode(...a.subarray(i,i+32768));return btoa(s)})()`).then(s => { if (s && file) fs.writeFileSync(file, Buffer.from(s, "base64")); return s; });
  return p;
}

let n = 0, bad = 0;
setTimeout(() => { console.log("TIMEOUT", path.basename(process.argv[1] || ""), n, "checks so far,", bad, "bad"); process.exit(1); }, 110000).unref();
const is = (name, got, want) => { n++; const g = JSON.stringify(got), w = want instanceof RegExp ? String(want) : JSON.stringify(want); if (want instanceof RegExp ? !want.test(String(got)) : g !== w) { bad++; console.log("BAD ", name, "| got", g, "| expected", w); } };
const end = async (name, ...open) => { await Promise.all(open.map(x => x.close())); console.log(`${name}: ${n} checks, ${bad} bad`); process.exit(bad ? 1 : 0); };
module.exports = { server, page, is, end, sleep, Ink, writer, APP };
