// Two devices where one has not heard what the other wrote (a tablet that was asleep): nothing may get lost, and what was erased stays erased.
"use strict";
const { server, page, is, end, sleep } = require("../lib/bench.js"), { repo } = require("../lib/repo.js"), mixed = require("../lib/mixed.js");
const free = () => new Promise(ok => { const s = require("net").createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });
(async () => {
  // ---------- the local server: the second device gets no news at all ----------
  const course = mixed.course(), R = repo("science", { ...course, meta: { course: "Science", language: "English" }, exams: [{ ...course.exams[0], id: "mixed" }] });
  const port = await free(), s = R.start("serve", "--port", String(port)), link = await s.until(/On this computer: +(\S+)/);
  const srv = { url: link[1] }, o = { host: false, sheets: 5, fast: 4 };
  const strokes = () => ((R.json("mixed", "ink", "1.2-1.json") || { s: [] }).s).map(x => x.split("|")[0]), doc = () => R.json("mixed.json") || { extra: {} };
  const a = await page(srv, "devices-a", o);
  await a.look("s-1.2-1", 40);
  await a.write("s-1.2-1", w => w.text("first", 100, 16, 14));
  await a.saved();
  const first = strokes();
  const b = await page(srv, "devices-b", { ...o, blocked: ["*api/live*"] });
  await b.look("s-1.2-1", 40);
  await sleep(300);
  await a.write("s-1.2-1", w => w.text("second", 100, 50, 14), { seed: 2 });
  await a.clickOn(`[aria-label="More space for part 1.3"]`);
  await a.saved();
  const second = strokes().filter(x => !first.includes(x)), room = doc().extra;
  is("the first device has written, and opened space", [first.length > 4, second.length > 4, Object.keys(room).length], [true, true, 1]);
  await b.write("s-1.2-1", w => w.text("third", 100, 84, 14), { seed: 3 });
  await b.saved();
  await sleep(600);
  const all = strokes(), third = all.filter(x => !first.includes(x) && !second.includes(x));
  is("the late device keeps what it has not heard of", [second.filter(x => !all.includes(x)).length, third.length > 4], [0, true]);
  is("and what is in the exam itself", Object.keys(doc().extra), Object.keys(room));
  is("it shows it now", await b.ev(`document.querySelectorAll('[id^="s-1.3-"]').length`), await a.ev(`document.querySelectorAll('[id^="s-1.3-"]').length`));
  await a.saved();
  is("the first device still has it", [strokes().length, strokes().filter(x => second.includes(x)).length], [all.length, second.length]);

  // erased on one device, then written on the late one: the erased strokes do not come back
  await a.clear("question 1");
  await a.saved();
  is("cleared", strokes().length, 0);
  await b.write("s-1.2-1", w => w.text("new", 100, 118, 14), { seed: 4 });
  await b.saved();
  await sleep(600);
  is("only what was written after it", [strokes().length > 2, strokes().filter(x => all.includes(x)).length], [true, 0]);

  // a device that comes back looks again by itself
  await a.look("s-1.2-1", 100);                           // "Clear" has scrolled the page
  await a.write("s-1.2-1", w => w.text("while away", 100, 150, 14), { seed: 5 });
  await a.saved();
  const here = strokes().length;
  await b.look("s-1.2-1", 100);
  await sleep(300);
  await b.ev(`document.dispatchEvent(new Event("visibilitychange"))`);
  const shown = () => b.ev(`[...document.querySelectorAll('[id^="s-1.2-"] canvas')].reduce((n,c)=>{if(!c.width)return n;const x=c.getContext("2d").getImageData(0,0,c.width,c.height).data;for(let i=0;i<x.length;i+=4)if(x[i+2]>x[i]+60&&x[i+3]>100)n++;return n},0)`);
  const blue = await a.ev(`[...document.querySelectorAll('[id^="s-1.2-"] canvas')].reduce((n,c)=>{if(!c.width)return n;const x=c.getContext("2d").getImageData(0,0,c.width,c.height).data;for(let i=0;i<x.length;i+=4)if(x[i+2]>x[i]+60&&x[i+3]>100)n++;return n},0)`);
  let got = 0;
  for (let i = 0; i < 40 && Math.abs((got = await shown()) - blue) > blue * 0.05; i++) await sleep(150);
  is("the other device's writing appears", [here > 4, blue > 100, Math.abs(got - blue) <= blue * 0.05], [true, true, true]);
  await a.close();
  await b.close();
  await s.stop();
  R.close();

  // ---------- the storage of a hosted page: something is stored that this page has not been told of ----------
  const art = await server(mixed.course()), p = await page(art, "devices-hosted", { sheets: 5, fast: 4, settings: { allowed: "claude:Claude", auto: false } });
  const key = "data/users/u_1/mixed/ink/1.2-1", stored = () => (art.docs.get(key) || { s: [] }).s.map(x => x.split("|")[0]);
  await p.look("s-1.2-1", 40);
  await p.write("s-1.2-1", w => w.text("first", 100, 16, 14));
  await p.saved();
  const mine = stored(), elsewhere = "zz9" + art.docs.get(key).s[0].slice(art.docs.get(key).s[0].indexOf("|"));
  art.docs.set(key, { ...art.docs.get(key), s: art.docs.get(key).s.concat(elsewhere) });      // not with put(): nobody is told
  art.docs.set("data/users/u_1/mixed", { ...art.docs.get("data/users/u_1/mixed"), extra: { "1.3": { h: 420, t: Date.now() } } });
  await p.write("s-1.2-1", w => w.text("second", 100, 50, 14), { seed: 2 });
  await p.saved();
  is("the hosted page keeps it, too", [stored().includes("zz9"), mine.every(x => stored().includes(x)), stored().length > mine.length + 5], [true, true, true]);
  is("and shows it from now on", await p.until(`document.querySelectorAll('[id^="s-1.3-"]').length>1`, 5000), true);
  is("the space that was opened elsewhere stays", (art.docs.get("data/users/u_1/mixed").extra["1.3"] || {}).h, 420);

  // the storage cannot be reached: a copy from before is not good enough to write over
  await p.ev(`H.cached = true`);
  const before = stored().join();
  await p.write("s-1.2-1", w => w.text("third", 100, 84, 14), { seed: 3 });
  await sleep(1500);
  is("nothing is written from an old copy", [stored().join() === before, await p.ev(`document.getElementById("saved").textContent`)], [true, "Not saved online yet"]);
  await p.ev(`H.cached = false`);
  is("and it is saved when the storage is there again", [await p.until(`document.getElementById("saved").textContent==="Saved"`, 9000), stored().length > before.split(",").length + 2, stored().includes("zz9")], [true, true, true]);
  is("no writing over an own save", art.stats.over, 0);

  // closing right after writing: there is no time to read first, but the page has just read, so it is saved at once
  const q = await page(art, "devices-closing", { sheets: 5, fast: 4, settings: { allowed: "claude:Claude", auto: false } });
  await q.look("s-1.2-1", 40);
  await q.write("s-1.2-1", w => w.text("more", 100, 118, 14), { seed: 4 });
  await q.saved();
  const had = stored().length;
  await q.write("s-1.2-1", w => w.text("last", 100, 150, 14), { seed: 5 });
  await q.close();
  for (let i = 0; i < 40 && stored().length <= had; i++) await sleep(100);
  is("what was written just before closing is saved", stored().length > had + 2, true);

  // a very full exam: the oldest question goes, and reading the storage before saving does not bring it back
  const full = await server(mixed.course()), T = Date.now() - 1e8, exam = "data/users/u_1/mixed", now = () => full.docs.get(exam);
  full.docs.set(exam, { v: 1, exam: 1, first: 1, last: 2, at: 1, u: {}, gone: {}, over: {}, hints: {}, shown: {}, extra: {}, secs: {}, input: {},
    asks: { 2: Array.from({ length: 20 }, (_, i) => ({ t: T + i * 1e5, u: "2", from: T + i * 1e5, to: T + i * 1e5, q: "why " + i, a: "x".repeat(9850), at: {} })) } });
  const r = await page(full, "devices-full", { sheets: 5, fast: 4, settings: { allowed: "claude:Claude" } });
  await r.ev(`H.reply = "ASKED why?\\nANSWER " + "y".repeat(3000)`);
  await r.look("s-1.2-1", 40);
  await r.clickOn("#ask");
  await r.write("s-1.2-1", w => w.text("why", 100, 60, 14));
  for (let i = 0; i < 80 && !(now().asks["1"] || []).length; i++) await sleep(100);
  await r.saved();
  is("the oldest question has made room", [now().asks["2"].length, now().asks["2"][0].q, (now().asks["1"] || []).length, JSON.stringify(now()).length < 200100], [19, "why 1", 1, true]);
  await end("devices", p, r, art, full);
})();
