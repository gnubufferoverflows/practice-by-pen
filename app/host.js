// Where the page finds the exams, keeps the work, and asks an AI. The rest of the page does not know which of these ways is used:
//   exams   in the page itself (pen.py build), from the local server (pen.py serve), or opened by the student
//   work    the storage of a Claude artifact, the local server, or this browser
//   AI      a Claude artifact, the local server (any model, see docs/connect-an-ai.md), or a service whose key the student has entered here
const Host = (() => {
  "use strict";
  const pause = ms => new Promise(r => setTimeout(r, ms)), fail = (code, message = "") => ({ code, message });
  const claude = window.claude && window.claude.use ? window.claude : null, local = !!document.querySelector('meta[name="pen-host"][content="server"]');
  const slug = s => String(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  const safe = s => /^[a-z0-9.-]+$/.test(s) && s ? s : "x" + [...s].reduce((a, c) => (Math.imul(a, 33) ^ c.codePointAt(0)) >>> 0, 5381).toString(36);      // names of documents have only these signs
  const base64 = async blob => { const a = new Uint8Array(await blob.arrayBuffer()); let s = ""; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); };
  const fromData = url => { const m = /^data:([^;,]*)(;base64)?,([^]*)$/.exec(url), s = m[2] ? atob(m[3]) : decodeURIComponent(m[3]); return new Blob([m[2] ? Uint8Array.from(s, c => c.charCodeAt(0)) : s], { type: m[1] }); };

  // ---------------------------------------------------------------- this browser's own storage
  let opened = null;
  const base = () => opened = opened || new Promise((ok, no) => {
    const r = indexedDB.open("practice-by-pen", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("files"); r.result.createObjectStore("work"); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  async function table(name, mode, f) {
    const d = await base();
    return new Promise((ok, no) => { const t = d.transaction(name, mode), q = f(t.objectStore(name)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); });
  }

  // ---------------------------------------------------------------- the exams
  // S: course { meta, notes }, exams [{ id, title, group, version }], text(id), file(name of a figure, id)
  const S = { kind: "", course: { meta: {}, notes: "" }, exams: [], ai: null, text: null, file: null };
  async function start() {
    const inside = document.getElementById("course");
    if (inside) {
      const x = JSON.parse(inside.textContent);
      Object.assign(S, { kind: "page", course: x.course, exams: x.exams, text: async id => x.exams.find(e => e.id === id).text, file: async name => x.files[name] ? fromData(x.files[name]) : null });
    } else if (local) {
      const x = await (await call("api/course")).json();
      Object.assign(S, { kind: "server", course: x.course, exams: x.exams, ai: x.ai, text: async id => (await call("api/exam/" + id)).text(), file: async name => (await call("files/" + name.replace(/^(\.{0,2}\/)+/, "").split("/").map(encodeURIComponent).join("/"))).blob() });
    } else await shelf();
    return S;
  }
  async function call(url, how) {                       // the local server
    let r;
    try { r = await fetch(url, how); } catch (x) { throw x && x.name === "AbortError" ? fail("cancelled") : fail("unavailable", "The local server does not answer."); }
    if (!r.ok) throw fail(r.status === 401 ? "wrong_link" : r.status === 413 ? "too_large" : "http_" + r.status, await r.text().catch(() => ""));
    return r;
  }

  // ---------- exams that the student has opened here ----------
  async function shelf() {
    const files = new Map();
    try { await table("files", "readonly", s => { s.openCursor().onsuccess = e => { const c = e.target.result; if (c) { files.set(c.key, c.value); c.continue(); } }; }); } catch { /* no storage here: the exams stay until the page is closed */ }
    for (const [k, v] of S.files || []) if (!files.has(k)) files.set(k, v);
    const exams = [...files].filter(([k]) => k.startsWith("exam:")).map(([k, v]) => ({ id: k.slice(5), title: v.title, group: v.course, version: v.version || "", text: v.text, t: v.t })).sort((a, b) => a.group.localeCompare(b.group) || a.t - b.t);
    const about = [...files].filter(([k]) => k.startsWith("course:")).map(x => x[1]);
    Object.assign(S, { kind: "browser", files, exams, text: async id => exams.find(e => e.id === id).text, file: async name => files.get("figure:" + name.split("/").pop()) || null, about: name => about.find(a => a.name === name) || (about.length === 1 ? about[0] : null) });
    return S;
  }
  async function add(list) {                            // [{ name, text }] and pictures [{ name, blob }]; gives back the ids of the new exams
    const put = [], ids = [];
    for (const f of list) {
      if (f.blob) { put.push(["figure:" + f.name.split("/").pop(), f.blob]); continue; }
      for (const text of Exam.split(f.text)) {
        const x = Exam.parse(text), course = x.meta.course || "";
        if (!x.questions.length) { if (course) put.push(["course:" + slug(course), { name: course, meta: x.meta, notes: x.intro }]); continue; }
        const id = safe(slug([course, x.title, x.version === "A" ? "" : x.version].filter(Boolean).join(" ")) || "exam");      // every version is a file of its own
        ids.push(id);
        put.push(["exam:" + id, { title: x.title, course: x.meta.group || course, version: x.version, text, t: Date.now() + ids.length }]);
      }
    }
    S.files = S.files || new Map();
    for (const [k, v] of put) { S.files.set(k, v); try { await table("files", "readwrite", s => s.put(v, k)); } catch { /* only for this visit */ } }
    await shelf();
    return ids;
  }
  async function remove(id) { S.files.delete("exam:" + id); try { await table("files", "readwrite", s => s.delete("exam:" + id)); } catch { /* it was only here for this visit */ } await shelf(); }
  const courseOf = meta => { const a = S.about && S.about(meta.course), c = a ? { meta: a.meta, notes: a.notes } : S.course; return { ...c.meta, ...meta, notes: c.notes }; };      // what holds for an exam: the course, and what its own file says

  // ---------------------------------------------------------------- the storage: doc(path) with get, set and onSnapshot, as a Claude artifact has it
  const snap = (data, own) => ({ exists: !!data, data: () => data || undefined, metadata: { fromCache: false, hasPendingWrites: !!own } });
  function database({ read, write, live }) {            // live(tell, again): calls tell(path, data) for news, and again() if news can be missing
    const subs = new Map(), times = new Map();
    let on = false;
    const tell = (p, data, own) => { times.set(p, (times.get(p) || 0) + 1); for (const f of subs.get(p) || []) f(snap(data, own)); };
    const fresh = async p => { let n, d; do { n = times.get(p); d = await read(p); } while (times.get(p) !== n); return d; };      // a read that something newer has overtaken is done again
    const again = () => { for (const p of subs.keys()) if (subs.get(p).size) fresh(p).then(d => tell(p, d)).catch(() => {}); };
    return { doc: p => ({
      get: async () => snap(await fresh(p)),
      set: async data => { const body = JSON.parse(JSON.stringify(data)); await write(p, body); tell(p, body); },
      onSnapshot(next, lost) {
        if (!on) { on = true; live(tell, again); }
        if (!subs.has(p)) subs.set(p, new Set());
        subs.get(p).add(next);
        fresh(p).then(d => { if (subs.get(p).has(next)) next(snap(d)); }).catch(x => { if (subs.get(p).delete(next)) lost(x); });
        return () => subs.get(p).delete(next);
      }
    }) };
  }
  const ME = Math.random().toString(36).slice(2);       // this page; the server does not send its own news back to it
  const onServer = () => { const url = p => "api/doc/" + p.split("/").map(encodeURIComponent).join("/"); return database({
    read: async p => (await (await call(url(p))).json()).data,
    write: async (p, data) => { await call(url(p), { method: "PUT", headers: { "Content-Type": "application/json", "X-Pen": ME }, body: JSON.stringify(data) }); },
    live(tell, again) {
      let s, lost = false;
      const connect = () => { s = new EventSource("api/live?me=" + ME); s.onmessage = e => { const x = JSON.parse(e.data); tell(x.p, x.data); }; s.onerror = () => { lost = true; }; s.onopen = () => { if (lost) { lost = false; again(); } }; };
      const back = () => { if (!document.hidden) { s.close(); connect(); again(); } };     // a device that has slept does not always notice that its connection is gone
      connect();
      document.addEventListener("visibilitychange", back);
      addEventListener("online", back);
    }
  }); };
  const inBrowser = () => { const other = "BroadcastChannel" in window ? new BroadcastChannel("practice-by-pen") : null; return database({
    read: async p => (await table("work", "readonly", s => s.get(p))) || null,
    write: async (p, data) => { await table("work", "readwrite", s => s.put(data, p)); if (other) other.postMessage({ p, data }); },
    live(tell) { if (other) other.onmessage = e => tell(e.data.p, e.data.data); }
  }); };
  async function store() {                              // { db, path, where }, or null if there is no storage except the small memory of the browser
    if (claude) try { const [db, user] = await Promise.all([claude.use("db"), claude.use("user")]), id = db && user && await user.id(); if (id) return { db, path: `data/users/${id}/`, where: "online" }; } catch { /* below */ }
    if (S.kind === "server") return { db: onServer(), path: "", where: "server" };
    if (claude) return null;
    try { await base(); return { db: inBrowser(), path: S.kind === "page" ? safe(slug(S.course.meta.course || document.title)) + ":" : "", where: "browser" }; } catch { return null; }
  }

  // ---------------------------------------------------------------- the AI: ask(prompt, { images, signal, onText, tier, fresh }) gives back the text
  const KEY = "practice-by-pen:ai", SERVICES = [
    { id: "openai", name: "OpenAI", kind: "openai", url: "https://api.openai.com/v1", model: "gpt-6.3-astra" },
    { id: "anthropic", name: "Anthropic", kind: "anthropic", url: "https://api.anthropic.com/v1", model: "claude-opus-5-6" },
    { id: "openrouter", name: "OpenRouter (many models)", kind: "openai", url: "https://openrouter.ai/api/v1", model: "" },
    { id: "mistral", name: "Mistral", kind: "openai", url: "https://api.mistral.ai/v1", model: "" },
    { id: "xai", name: "xAI", kind: "openai", url: "https://api.x.ai/v1", model: "" },
    { id: "other", name: "Another address (OpenAI-compatible)", kind: "openai", url: "http://localhost:11434/v1", model: "" }
  ];
  const chosen = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  function choose(x) { try { if (x) localStorage.setItem(KEY, JSON.stringify(x)); else localStorage.removeItem(KEY); } catch { /* it stays for this visit */ } S.direct = x; }
  async function ai() {                                 // { ask, name, where, max, auto }, or null
    if (claude) {
      const f = await claude.use("sample"), l = f && await f.limits().catch(() => null);
      if (!l || !l.images) return null;
      return { max: l.images.maxCount, name: "Claude", where: "claude", auto: true, ask: async (prompt, o) => (await f(prompt, { images: o.images || [], modelTier: o.tier || "default", signal: o.signal, cache: !o.fresh, onText: o.onText && (x => o.onText(x.text)) })).text };
    }
    if (S.kind === "server") return S.ai && S.ai.on ? { ...S.ai, ask: throughServer } : null;
    const x = S.direct || chosen();
    return x && x.url && x.model ? direct(x) : null;
  }
  async function* rows(r) {                             // the lines of an answer that arrives piece by piece
    const reader = r.body.getReader(), decoder = new TextDecoder();
    let rest = "";
    for (;;) {
      const { done, value } = await reader.read();
      rest += decoder.decode(value, { stream: !done });
      const list = rest.split(/\r?\n/);
      rest = done ? "" : list.pop();
      yield* list;
      if (done) return;
    }
  }
  async function throughServer(prompt, o) {
    const r = await call("api/ask", { method: "POST", signal: o.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt, tier: o.tier || "default", images: await Promise.all((o.images || []).map(base64)) }) });
    let text = "", end = false;
    try {
      for await (const row of rows(r)) if (row.trim()) {
        const x = JSON.parse(row);
        if (x.error) throw fail(x.error.code, x.error.message);
        if (x.add) { text += x.add; if (o.onText) o.onText(text); }
        if (x.end) end = true;
      }
    } catch (x) { throw x && x.name === "AbortError" ? fail("cancelled") : x && x.code ? x : fail("unavailable", String(x)); }
    if (!end) throw fail("unavailable", "The answer broke off.");
    return text;
  }

  // ---------- a service that is asked straight from this page ----------
  function problem(status, body) {                      // the many ways to say no, in the few words that this page knows
    const s = String(body).slice(0, 2000);
    if (status === 401 || status === 403) return fail("wrong_key", s);
    if (status === 402 || /insufficient_quota|credit balance|billing|usage limit/i.test(s)) return fail("usage_limit", s);
    if (status === 404 || /model.{0,40}(not (found|exist)|does not exist)/i.test(s)) return fail("no_model", s);
    if (status === 429 || status === 529) return fail("rate_limited", s);
    if (status === 413) return fail("too_large", s);
    if (status === 400 && /image|vision|multimodal/i.test(s)) return fail("no_images", s);
    return fail("service", `${status} ${s}`);
  }
  function direct({ kind, url, model, key }) {
    const root = url.replace(/\/+$/, ""), where = new URL(root).host;
    async function ask(prompt, o = {}) {
      const images = await Promise.all((o.images || []).map(base64)), sse = [];
      let to, head, body;
      if (kind === "anthropic") {
        to = root + "/messages";
        head = { "x-api-key": key, "anthropic-version": "2026-10-21", "anthropic-dangerous-direct-browser-access": "true" };
        body = { model, max_tokens: 32000, stream: true, messages: [{ role: "user", content: [...images.map(data => ({ type: "image", source: { type: "base64", media_type: "image/png", data } })), { type: "text", text: prompt }] }] };
        if (/^claude-(fable|mythos|opus|sonnet|haiku)-5/.test(model)) body.output_config = { effort: "medium" };
        if (/^claude-(fable-5|opus-5|sonnet-5-[56])/.test(model)) { body.fallbacks = "default"; head["anthropic-beta"] = "server-side-fallback-2026-07-01"; }      // if this model declines, another one answers
      } else {
        to = root + "/chat/completions";
        head = key ? { Authorization: "Bearer " + key } : {};
        body = { model, stream: true, messages: [{ role: "user", content: [...images.map(data => ({ type: "image_url", image_url: { url: "data:image/png;base64," + data, ...(where === "api.openai.com" ? { detail: "high" } : {}) } })), { type: "text", text: prompt }] }] };
      }
      let r;
      try { r = await fetch(to, { method: "POST", signal: o.signal, headers: { "Content-Type": "application/json", ...head }, body: JSON.stringify(body) }); }
      catch (x) { throw x && x.name === "AbortError" ? fail("cancelled") : fail("offline", String(x)); }
      if (!r.ok) throw problem(r.status, await r.text().catch(() => ""));
      let text = "", stop = "";
      const clean = s => s.replace(/^\s*<think>[^]*?(?:<\/think>\s*|$)/, "");      // some models write down their thoughts first
      const more = s => { if (!s) return; text += s; if (o.onText) o.onText(clean(text)); };
      const piece = c => typeof c === "string" ? c : Array.isArray(c) ? c.map(x => x.text || "").join("") : "";
      try {
        if (/json/.test(r.headers.get("content-type") || "")) { const x = await r.json(); more(kind === "anthropic" ? piece(x.content) : piece(x.choices[0].message.content)); stop = x.stop_reason || (x.choices && x.choices[0].finish_reason) || "stop"; }
        else for await (const row of rows(r)) {
          if (!row.startsWith("data:")) continue;
          if (row.slice(5).trim() === "[DONE]") { stop = stop || "stop"; continue; }
          const x = JSON.parse(row.slice(5));
          if (x.error) throw problem(x.error.type === "overloaded_error" ? 529 : x.error.type === "rate_limit_error" ? 429 : 0, JSON.stringify(x.error));
          if (kind === "anthropic") { if (x.type === "content_block_delta" && x.delta.type === "text_delta") more(x.delta.text); else if (x.type === "message_delta") stop = x.delta.stop_reason || stop; }
          else { const c = x.choices && x.choices[0]; if (c) { more(piece(c.delta && c.delta.content)); stop = c.finish_reason || stop; } }
        }
      } catch (x) { throw x && x.name === "AbortError" ? fail("cancelled") : x && x.code ? x : fail("offline", String(x)); }
      if (stop === "refusal" || stop === "content_filter") throw fail("refused");
      if (!stop) throw fail("offline", "The answer broke off.");
      if (!clean(text).trim()) throw fail("empty");
      return clean(text);
    }
    return { ask, name: model, where, max: 5, auto: true };
  }
  async function test(x) {                              // does this AI read handwriting in a picture? Gives back null, or what is wrong
    const word = ["river 47", "garden 63", "window 85", "copper 29"][Math.floor(Math.random() * 4)], c = document.createElement("canvas"), p = c.getContext("2d");
    c.width = 560; c.height = 180;
    p.fillStyle = "#fff"; p.fillRect(0, 0, 560, 180); p.fillStyle = "#1d3fae"; p.rotate(-0.03);
    p.font = '80px "Segoe Print","Bradley Hand","Comic Sans MS","Marker Felt",cursive';
    p.fillText(word, 40, 125);
    const blob = await new Promise(r => c.toBlob(r, "image/png")), text = await x.ask("What is written in the picture? Reply only with the words.", { images: [blob], fresh: true });
    return text.toLowerCase().replace(/\s+/g, " ").includes(word) ? null : fail("no_images", `It should read "${word}" and has read "${text.trim().slice(0, 80)}".`);
  }

  // ---------------------------------------------------------------- a file for the student, and pictures of the work for the local server
  async function give(name, blob) {
    if (claude) { const d = await claude.use("downloads"); if (!d) throw fail("not_here"); await d.save({ filename: name, data: blob }); return; }
    const a = document.createElement("a"), url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  const post = (path, blob) => call("api/picture/" + path, { method: "PUT", body: blob || "" });

  return { give, post, start, add, remove, courseOf, store, ai, direct, test, choose, chosen, SERVICES, S, claude, slug, pause, talk: async () => claude ? claude.use("comments") : null, hot: claude && claude.hot };
})();
