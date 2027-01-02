// Practice by pen: the paper, the pen, the feedback, the questions, and saving.
// exam.js reads the exam files, type.js prints them, ink.js is the handwriting, coach.js has the words for the AI, host.js leads to the exams, the storage and the AI.
"use strict";
{
  const $ = id => document.getElementById(id), root = document.documentElement, desk = $("desk"), stack = $("stack"), make = Type.make;
  const W = 595.276, TALL = 336, FOOT = 40;             // points: the width of the paper (as A4), one sheet of a space for writing, the free end of a paper
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const shape = (tag, attrs, text) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; return e; };
  const icon = path => { const s = shape("svg", { class: "i", viewBox: "0 0 24 24", "aria-hidden": "true" }); s.append(shape("path", { d: path })); return s; };
  const copy = x => JSON.parse(JSON.stringify(x));
  const narrow = matchMedia("(max-width:940px)"), slim = matchMedia("(max-width:1180px)");      // slim: the menu of the versions shows the letter only, so that the bar does not need another line

  // ---------- this browser's own small memory: the settings, and writing that is not saved yet ----------
  const HERE = "practice-by-pen:" + location.pathname.replace(/index\.html$/, "") + ":";      // each course has an address of its own
  const shelf = {
    get(k, all) { try { return JSON.parse(localStorage.getItem((all ? "practice-by-pen:" : HERE) + k)); } catch { return null; } },
    set(k, v, all) { try { localStorage.setItem((all ? "practice-by-pen:" : HERE) + k, JSON.stringify(v)); } catch { /* no memory here, or it is full */ } },
    drop(k) { try { localStorage.removeItem(HERE + k); } catch { /* no memory here */ } }
  };
  const P = { zoom: 1, color: "b", width: 2, finger: false, pen: false, auto: null, folded: false, allowed: "", ...shelf.get("settings", true) };      // auto: null means as the connection wants it; allowed: the AI that you have said yes to
  const remember = () => shelf.set("settings", P, true);

  // An exam: id, x (the file, read by exam.js), c (what is known about the course), D (what is saved), units (what is checked in one go: a question, or each part of it),
  // zones (the printed text of a part and the space below it), sheets (where the writing is stored), papers (one for each question), acts (for undo).
  let S = null;                                         // the exams, and where they come from (see host.js)
  const exams = new Map();                              // every exam that was opened in this visit
  let E = null, now = "1", opened = 0;                  // the open exam, and the question that the notes show
  // Exams with the same title and group and other "version:" lines are versions of one exam, see menu().
  let family = new Map();                               // the id of an exam -> all versions of it, the first one first
  const letter = x => x.version || "A", several = id => (family.get(id) || []).length > 1;
  const versionOf = e => e.x.version || (several(e.id) ? "A" : "");      // "": there is only one version, and the file does not name it
  const titleOf = e => e.x.title + (versionOf(e) ? " · " + Type.say("version", versionOf(e)) : "");
  const blank = id => ({ v: 1, exam: id, first: Date.now(), last: 0, at: "1", u: {}, gone: {}, over: {}, hints: {}, shown: {}, extra: {}, asks: {}, secs: {}, input: {}, pics: {} });

  // ---------------------------------------------------------------- the paper
  // Every question has one paper. It is a stack of zones without gaps: the text before the first part, then every part with its printed text and the space below.
  // The writing is stored in sheets, which belong to a zone: "3.1" is the printed text of part 3.1, "3.1-1", "3.1-2" ... is the space below it, "q3" the text before
  // the first part, "top" the head of the exam. A stroke has its place on its sheet, so it stays with its part, whatever opens above it.
  const MORE = 192, NEAR = 44, FREE = 192, LONGEST = 6000;      // points: one click more; if less than NEAR is free below the writing, a space grows until FREE is free
  const paperOf = (e, n) => e.papers.find(A => A.n === n), nameOf = u => u.parts.length === 1 && u.id !== u.q.n ? u.parts[0].name : "question " + u.q.n;
  const startOf = s => s.no ? s.zone.cut + (s.no - 1) * TALL : 0;                       // from the sheet to the zone
  const shift = s => startOf(s) + s.zone.y;                                              // from the sheet to the paper

  function newSheet(e, x) {
    const old = e.spare[x.id];
    if (old) { delete e.spare[x.id]; e.sheets.push(old); return old; }
    const s = { strokes: [], base: new Set(), sent: new Set(), sure: false, dirty: false, t: 0, ...x };
    const kept = shelf.get(shelfName(e, s));            // writing from an earlier visit that did not reach the storage
    if (kept && Array.isArray(kept.s)) { s.strokes = kept.s.map(Ink.decode).filter(Boolean); s.base = new Set(kept.base); s.t = kept.t || Date.now(); s.dirty = true; }
    e.sheets.push(s);
    listen(e, s);
    return s;
  }
  const sheetsOf = (e, z) => e.sheets.filter(s => s.zone === z && s.no).sort((a, b) => a.no - b.no);
  function spaceSheet(e, z, no) {                       // sheet number "no" of a space, with all sheets above it
    for (let i = sheetsOf(e, z).length + 1; i <= no; i++) newSheet(e, { id: `${z.id}-${i}`, no: i, zone: z });
    return sheetsOf(e, z)[no - 1];
  }
  function land(A, k) {                                 // the sheet under a new stroke
    const y = (k.box[1] + k.box[3]) / 2, a = A.last, b = k.box;
    let z = A.zones.find(z => y < z.y + z.cut + z.h) || A.zones.at(-1);
    if (a && a.z !== z && Date.now() - a.t < 1500 && Math.max(b[0] - a.box[2], a.box[0] - b[2]) < 40 && Math.min(a.box[3], b[3]) - Math.max(a.box[1], b[1]) > -4) z = a.z;      // it goes on with a word that has just crossed a border
    A.last = { z, t: Date.now(), box: b };
    const on = y - z.y - z.cut;
    return !z.h || on < 0 ? z.page : spaceSheet(A.e, z, Math.floor(on / TALL) + 1);
  }

  function newPaper(e, q) {
    const A = { e, q, n: q.n, units: e.units.filter(u => u.q === q), zones: e.zones.filter(z => z.q === q), pieces: [], high: 0, sig: null, last: null, ask: { timer: 0, ctl: null, u: null, live: null, later: null, mine: false, wait: false, error: "", since: 0 } };
    A.el = make("section", { className: "sheet " + tool, id: "q-" + q.n, lang: Type.code(e.c.language) });
    A.el.setAttribute("aria-label", `${Type.say("question", q.n)}, ${Type.pts(q.points)}`);
    A.el.paper = A;
    A.el.append(A.marks = shape("svg", { class: "marks", preserveAspectRatio: "none", "aria-hidden": "true" }));
    const knob = (text, path, press, title) => {
      const b = make("button", { className: "room", title, press, onclick: () => { if (Date.now() - touched > 500) press(); } }, icon(path), make("span", { textContent: text }));
      b.setAttribute("aria-label", b.title);
      A.el.append(b);
      return b;
    };
    for (const z of A.zones) {
      z.page = newSheet(e, { id: z.id, no: 0, zone: z });
      A.marks.append(z.marks = shape("g", {}));
      if (z.id === "top") {                             // beside the title of the exam
        const b = e.restart = knob("Reset exam", "M4.2 12a7.8 7.8 0 1 0 2.5-5.7L4 8.8 M4 4v4.8h4.8", () => setTimeout(askClear, 0, e), "Reset this exam and start over");
        b.className = "reset";
        b.hidden = true;
      }
      if (!z.part) continue;
      z.less = knob("Less space", "M5 3.5h14 M5 20.5h14 M12 17V7 M8.5 10.5L12 7l3.5 3.5", () => lessSpace(e, z), "Less space for " + z.name);
      z.less.classList.add("less");
      z.more = knob("More space", "M5 3.5h14 M5 20.5h14 M12 7v10 M8.5 13.5L12 17l3.5-3.5", () => moreSpace(e, z), "More space for " + z.name);
    }
    for (const u of A.units) {
      u.wipe = knob("Clear", "M4.5 6.8h15 M9.3 6.8V5a1.3 1.3 0 0 1 1.3-1.3h2.8A1.3 1.3 0 0 1 14.7 5v1.8 M6.3 6.8l.9 12a1.6 1.6 0 0 0 1.6 1.5h6.4a1.6 1.6 0 0 0 1.6-1.5l.9-12 M10.2 10.8v5.4 M13.8 10.8v5.4", () => setTimeout(askClear, 0, e, u), `Clear ${nameOf(u)} and start over`);
      u.wipe.className = "wipe";
      u.wipe.hidden = true;
    }
    for (const z of A.zones) { const p = newPiece(A, z, 0); A.pieces.push(p); A.el.insertBefore(p.el, A.marks); }      // the print must be there before it can be measured
    return A;
  }
  function newPiece(A, z, no) {                         // no: 0 for the printed text of a zone, 1, 2 ... for a sheet of its space; without a zone: the white end of the paper
    const p = { A, z, no, key: !z ? "end" : no ? `${z.id}-${no}` : z.id, y: 0, h: 0, k: 1, seen: A.pieces.some(o => o.seen) };
    p.el = make("div", { className: "piece", id: "s-" + (z ? p.key : "end-" + A.n) });
    p.el.piece = p;
    if (z && !no) { p.el.append(z.el); prints.observe(z.el); }
    p.el.append(p.canvas = make("canvas"));
    p.ctx = p.canvas.getContext("2d");
    near.observe(p.el);
    return p;
  }
  const near = new IntersectionObserver(list => {       // only the pieces near the screen need memory
    for (const x of list) { const p = x.target.piece; p.seen = x.isIntersecting; if (p.seen) draw(p); else p.canvas.width = p.canvas.height = 0; }
  }, { root: desk, rootMargin: "700px 0px" });
  const prints = new ResizeObserver(() => { if (E) hold(() => spaces(E)); });             // a font has arrived
  function measure(A) {                                 // how high the print is, and where its numbers stand
    let news = false;
    for (const z of A.zones) {
      if (!z.fits) { z.fits = true; shrink(z.el); }
      const h = z.el.offsetHeight;
      if (h && h !== z.cut) { z.cut = h; z.list = null; news = true; }
    }
    if (!news) return false;
    A.sig = null;
    for (const u of A.units) u.lines = null;
    for (const u of A.units) {                          // "Clear" ends just before the number, and it is not higher than the way to the next number
      const z = A.zones.find(z => (u.mark = z.el.querySelector(`[data-head="${CSS.escape(u.id)}"]`))) || A.zones[0], m = u.mark;
      u.head = { z, x: m ? m.offsetLeft : 62, y: m ? m.offsetTop + m.offsetHeight / 2 : 20 };
    }
    let row = 99;
    for (const z of A.zones) if (z.part) {
      const m = z.el.querySelector(":scope>.pts");
      z.low = m ? m.offsetTop + m.offsetHeight : 0;     // the points of a part stand in the margin, and the buttons of this part begin below them
      row = Math.min(row, z.cut + z.min - z.low);
    }
    A.el.style.setProperty("--row", row);               // the smallest distance between two of the buttons "More space": all of them have the same letters
    for (const z of A.zones) if (z.part) for (const b of [z.less, z.more]) b.classList.toggle("low", row < 33);
    return true;
  }

  function shrink(el) {                                 // a table, a formula or a program that is too wide for the paper gets smaller letters
    for (const x of el.querySelectorAll(".table,.d,pre")) { const wide = x.scrollWidth, room = x.clientWidth; if (wide > room + 1) x.style.fontSize = Math.max(0.5, room / wide * 0.98) * parseFloat(getComputedStyle(x).fontSize) + "px"; }
  }

  function paint(A, box) {                              // draws the strokes on the paper again, all of them or only the ones around a box
    for (const p of A.pieces) if (p.seen && (!box || (box[1] - 4 < p.y + p.h && box[3] + 4 > p.y))) draw(p, box);
  }
  function draw(p, box) {
    const A = p.A, c = p.ctx, wide = p.el.clientWidth, w = Math.round(Math.min(wide * (devicePixelRatio || 1), Math.sqrt(9e6 * W / p.h))), h = wide && Math.max(1, Math.round(p.el.clientHeight * w / wide)), k = w / W;
    if (!w || !h) return;
    if (p.canvas.width !== w || p.canvas.height !== h) { p.canvas.width = w; p.canvas.height = h; box = null; }
    p.k = k;
    c.save();
    if (box) { const x = Math.floor((box[0] - 4) * k), y = Math.floor((box[1] - 4 - p.y) * k); c.beginPath(); c.rect(x, y, Math.ceil((box[2] + 4) * k) - x, Math.ceil((box[3] + 4 - p.y) * k) - y); c.clip(); }
    c.clearRect(0, 0, w, h);
    const y0 = Math.max(p.y, box ? box[1] - 4 : p.y) - 4, y1 = Math.min(p.y + p.h, box ? box[3] + 4 : 1e9) + 4;      // a stroke can reach into the next piece, so every piece draws what lies on it
    if (p.no) { const from = (p.no - 1) * TALL, paper = p.z.part.paper; Type.pattern(c, paper, k, 0, from + Math.max(0, y0 - p.y), W, Math.min(from + Math.min(p.h, y1 - p.y), paper === "grid" ? Math.floor(p.z.h / 14) * 14 + 0.7 : 1e9), from); }      // a grid ends with a whole square
    for (const s of A.e.sheets) if (s.zone.q === A.q) {
      const d = shift(s);
      for (const x of s.strokes) if (x.box[3] + d > y0 && x.box[1] + d < y1 && (!box || (x.box[0] < box[2] + 8 && x.box[2] > box[0] - 8))) Ink.draw(c, x, k, 0, p.y - d);
    }
    c.restore();
    if (line && line.A === A && !line.erase && !line.door) for (let n = 1; n <= line.raw.length; n++) ink(line, n, p);
  }

  // ---------- "More space": the paper opens below a part, and everything after it drops down ----------
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), slides = new Set();
  function slide(el, a, b = "none") {                   // from the old place to the new one
    if (calm.matches) return;
    const x = el.animate([{ transform: a }, { transform: b }], { duration: 260, easing: "cubic-bezier(.2,.7,.3,1)" });
    slides.add(x);
    x.onfinish = x.oncancel = () => slides.delete(x);
  }
  const still = () => { for (const x of slides) x.finish(); slides.clear(); };
  const ROUND = CSS.supports("top", "round(1.5px, 1px)"), pos = y => ROUND ? `round(var(--pt) * ${y.toFixed(2)}, 1px)` : `calc(var(--pt) * ${y.toFixed(2)})`;      // whole pixels, so that the ink stays sharp
  function arrange(A, drop) {                           // puts the pieces of a paper in their places, as the heights of the print and of the spaces say
    const sig = A.zones.map(z => z.cut + ":" + z.h).join();
    if (sig === A.sig) return;
    still();
    const old = new Map(A.pieces.map(p => [p.key, p])), high = A.high, list = [], moved = [], px = width / W;
    let y = 0;
    const add = (z, no, h) => {
      const key = !z ? "end" : no ? `${z.id}-${no}` : z.id, p = old.get(key) || newPiece(A, z, no), was = old.has(key) ? p.y : y;
      old.delete(key);
      if (Math.abs(was - y) > 0.01) moved.push([p.el, was - y]);
      Object.assign(p, { y, h });
      y += h;
      p.el.style.top = pos(p.y);
      p.el.style.height = `calc(${pos(y)} - ${pos(p.y)})`;
      list.push(p);
    };
    let run = 0;                                        // it is higher after every open space, see linesOf
    for (const z of A.zones) {
      if (z.run !== run) { z.run = run; if (z.unit) z.unit.lines = null; }
      if (z.h) run++;
      z.was = z.y;
      z.y = y;
      add(z, 0, z.cut);
      for (let no = 1, rest = z.h; rest > 0; no++, rest -= TALL) add(z, no, Math.min(rest, TALL));
    }
    add(null, 0, FOOT);
    for (const p of old.values()) { near.unobserve(p.el); p.canvas.width = p.canvas.height = 0; p.el.remove(); }
    let next = A.marks;
    for (const p of [...list].reverse()) { if (p.el.nextSibling !== next) A.el.insertBefore(p.el, next); next = p.el; }
    Object.assign(A, { pieces: list, high: y, sig });
    A.el.style.height = pos(y);
    A.marks.setAttribute("viewBox", `0 0 ${W} ${y}`);
    let above = 0;
    for (const z of A.zones) {
      z.marks.setAttribute("transform", `translate(0 ${z.y})`);
      if (drop && z.was !== z.y) slide(z.marks, `translate(0px,${z.was}px)`, `translate(0px,${z.y}px)`);
      if (!z.part) continue;
      const seat = z.y + z.cut + z.h;
      z.more.style.top = z.less.style.top = pos(seat);
      z.more.style.setProperty("--gap", (seat - Math.max(above, z.y + z.low)).toFixed(2));      // it is not higher than the way to the button above it
      knobs(A.e, z);
      if (drop && z.seat !== seat) for (const b of [z.more, z.less]) slide(b, `translateY(${(z.seat - seat) * px}px)`);
      z.seat = above = seat;
    }
    const heads = A.units.filter(u => u.head).map(u => u.head.z.y + u.head.y);
    A.units.forEach((u, i) => {
      const { z, x } = u.head, near = heads.filter((_, j) => j !== i).map(y => Math.abs(y - heads[i]));
      u.wipe.style.top = pos(heads[i]);
      u.wipe.style.setProperty("--x", x - 3);
      u.wipe.style.setProperty("--gap", Math.min(99, ...near));
      if (drop && z.was !== z.y) slide(u.wipe, `translateY(${(z.was - z.y) * px}px)`);
    });
    if (A.zones[0].id === "top") {
      const h = A.zones[0].el.querySelector("h1"), b = A.e.restart;
      b.style.top = `max(24px, ${pos(h.offsetTop + Math.min(h.offsetHeight, 24) / 2)})`;      // never above the edge of a very small paper
      b.style.setProperty("--x", h.offsetLeft - 8);
      b.style.setProperty("--gap", 99);
    }
    paint(A);
    if (!drop) return;
    for (const [el, by] of moved) slide(el, `translateY(${by * px}px)`);
    for (const B of A.e.papers.slice(A.e.papers.indexOf(A) + 1)) slide(B.el, `translateY(${(high - y) * px}px)`);
  }
  function lowest(e, z) { let y = 0; for (const s of sheetsOf(e, z)) for (const k of s.strokes) y = Math.max(y, k.box[3] + (s.no - 1) * TALL); return y; }      // the lower end of the writing in the space of a part
  const slack = h => h < 60 ? 4 : NEAR;                 // a very small space is only the distance to the next part
  function needed(e, z) { const y = lowest(e, z); return y && y + slack(z.min) > z.min ? Math.ceil(y + FREE) : z.min; }      // the height of a space that grew by itself
  function knobs(e, z) { if (z.part) z.less.hidden = z.h - needed(e, z) < 90; }         // "Less space" is there if the space is much longer than needed
  function spaces(e, drop) {                            // opens, closes and lengthens the spaces, as the saved heights and the writing need it
    if (line) { e.late = true; return; }                // nothing moves while the pen is down
    const news = e.papers.filter(measure);
    for (const z of e.zones) if (z.part) {
      const x = e.D.extra[z.id] || {}, saved = Math.round(clamp(+x.h || 0, z.min, LONGEST));
      let low = 0;
      for (let n = -1; ;) {
        low = lowest(e, z);
        z.h = Math.max(saved, low && Math.ceil(low + slack(saved)));
        const need = Math.ceil(z.h / TALL);
        if (need === n) break;
        spaceSheet(e, z, n = need);                     // a new sheet can bring writing with it that this browser has kept
      }
      if (Math.ceil(low / TALL) > Math.ceil(saved / TALL)) saveRoom(e, z, z.h, (x.t || 0) + 1);      // there is writing where the saved space ends: it must be found again after a reload. Any height that is chosen later, also on another device, counts more
      for (const s of sheetsOf(e, z).slice(Math.ceil(z.h / TALL))) { e.sheets.splice(e.sheets.indexOf(s), 1); e.spare[s.id] = s; }
    }
    const place = s => e.zones.indexOf(s.zone) * 1e4 + s.no;
    e.sheets.sort((a, b) => place(a) - place(b));
    for (const A of e.papers) arrange(A, drop);
    for (const A of news) for (const u of A.units) marks(e, u);
  }
  function saveRoom(e, z, h, t = Date.now()) { e.D.extra[z.id] = { h, t }; e.dirty = true; saveSoon(e); }
  function setRoom(e, z, h) { h = Math.round(clamp(h, z.min, LONGEST)); const more = h > z.h; saveRoom(e, z, h); spaces(e, more); clearable(); }
  function moreSpace(e, z) {
    const from = z.cut + z.h, A = paperOf(e, z.q.n), k = width / W;
    beat();
    setRoom(e, z, z.h + MORE);
    const on = y => A.el.offsetTop + (y + z.y) * k - desk.scrollTop;      // a place of this zone in the window
    const hidden = on(from) + Math.min((z.cut + z.h - from) * k, desk.clientHeight * 0.45) - desk.clientHeight, free = on(from - 120) - 8, top = desk.scrollTop;
    if (hidden > 0 && free > 0) { desk.scrollTop += Math.min(hidden, free); slide(stack, `translateY(${desk.scrollTop - top}px)`); }      // the new room comes into view, and the end of the part above it stays there
  }
  function lessSpace(e, z) {                            // an empty space gets its first height again, a long one becomes as long as the writing needs it
    const focus = document.activeElement === z.less;
    beat();
    setRoom(e, z, needed(e, z));
    const on = paperOf(e, z.q.n).el.offsetTop + z.seat * width / W - desk.scrollTop;      // the end of this part stays in the window
    if (on < 110) desk.scrollTop += on - 110;
    if (focus) z.more.focus({ preventScroll: true });
  }
  function grow(e, z) { const y = z.part ? lowest(e, z) : 0; if (y && y + slack(z.h) > z.h) setRoom(e, z, y + FREE); }      // a space grows before it is full
  function hold(change) {                               // what you look at stays where it is, although something opens above it
    if (!E || desk.scrollTop < 40) return change();
    const eye = desk.scrollTop + desk.clientHeight * EYE, k = width / W, A = E.papers.find(A => A.el.offsetTop + A.el.offsetHeight > eye), top = A && A.el.offsetTop, p = A && A.pieces.findLast(p => p.y <= Math.max(0, (eye - top) / k)), at = p && p.y;
    change();
    const q = p && A.pieces.find(o => o.key === p.key);
    if (q) desk.scrollTop += Math.round(A.el.offsetTop - top + (q.y - at) * k);
  }

  // ---------- size: 100% fits the width ----------
  const SIZES = [0.6, 0.8, 1, 1.25, 1.5, 2, 2.5], EYE = 0.4;             // EYE: the notes belong to the question at 40% of the height, and this place stays where it is when the size changes
  let width = 0;
  function fit() {
    const w = Math.round(clamp(desk.clientWidth - 32, 260, 900) * P.zoom);
    if (w === width) return;
    const at = desk.scrollTop + desk.clientHeight * EYE, A = E && E.papers.find(A => A.el.offsetTop + A.el.offsetHeight > at), part = A ? (at - A.el.offsetTop) / A.el.offsetHeight : 0;
    width = w;
    root.style.setProperty("--w", w + "px");
    root.style.setProperty("--k", w / W);
    if (A) desk.scrollTo(Math.max(0, (desk.scrollWidth - desk.clientWidth) / 2), A.el.offsetTop + part * A.el.offsetHeight - desk.clientHeight * EYE);
    if (E) E.papers.forEach(A => paint(A));
  }
  function zoom(z) {
    P.zoom = z;
    $("zoom").textContent = Math.round(z * 100) + "%";
    $("less").disabled = z <= SIZES[0];
    $("bigger").disabled = z >= SIZES.at(-1);
    remember();
    fit();
  }
  $("less").onclick = () => zoom(SIZES.filter(z => z < P.zoom - 0.01).at(-1) || SIZES[0]);
  $("bigger").onclick = () => zoom(SIZES.find(z => z > P.zoom + 0.01) || SIZES.at(-1));
  $("zoom").onclick = () => zoom(1);
  const watch = new ResizeObserver(() => { fit(); for (const k in view) if (!view[k].solBox.hidden) tame(view[k].solBox); });

  // ---------------------------------------------------------------- the pen
  let tool = "pen", line = null, penTimer = 0, lastId = 0, tap = null, hinted = false;
  let touched = 0, wrote = [0, 0, 0], pressed = [0, 0, 0];      // when the pen, or the hand beside it, was on the paper the last time; when and where the last stroke ended, and the last click on a button of the paper
  const fingers = new Map(), hands = new Set();         // the fingers on the paper, if fingers can write; the touches of a hand beside the pen
  function pick(t) {
    tool = t;
    for (const x of ["pen", "ask", "eraser"]) $(x).setAttribute("aria-pressed", x === t);
    for (const e of exams.values()) for (const A of e.papers) A.el.className = "sheet " + t;
    asking();
  }
  $("pen").onclick = () => pick("pen");
  $("eraser").onclick = () => pick("eraser");
  $("ask").onclick = () => { pick("ask"); $("notes").scrollTop = 0; if (P.folded && narrow.matches) toast("Write your question on the page. The answer comes when you stop writing."); };

  // While the pen is near the screen, a finger or the hand must not move the page: touch-action is off for that time.
  function penClose() {
    if (!P.pen) { P.pen = true; remember(); }
    root.classList.add("penclose");
    clearTimeout(penTimer);
    penTimer = setTimeout(() => line ? penClose() : root.classList.remove("penclose"), 900);
  }
  for (const t of ["pointerover", "pointermove", "pointerdown", "pointerup"]) addEventListener(t, e => { if (e.pointerType === "pen") penClose(); }, { capture: true, passive: true });
  // Pens that cannot be noticed before they touch the screen: the page must not start to move at the first touch.
  desk.addEventListener("touchstart", e => { if ((line || [...e.changedTouches].some(t => t.touchType === "stylus")) && e.target.closest(".sheet")) e.preventDefault(); }, { passive: false });
  desk.addEventListener("touchmove", e => { if (line) e.preventDefault(); }, { passive: false });
  desk.addEventListener("contextmenu", e => { if (e.target.closest(".sheet") && e.pointerType !== "mouse") e.preventDefault(); });

  const point = (l, e) => [(e.clientX - l.rect.left) / l.rect.width * W, (e.clientY - l.rect.top) / l.rect.width * W, e.pointerType === "pen" ? clamp(e.pressure || 0.5, 0.08, 1) : 0.5];
  desk.addEventListener("pointerdown", e => {
    const el = e.target.closest(".sheet"), b = e.target.closest("button"), kind = e.pointerType;
    if (!el || !E || e.target.closest(".missing button,.missing input")) return;
    if (kind === "touch") {
      if (root.classList.contains("penclose")) { hands.add(e.pointerId); touched = Date.now(); return; }      // the hand beside the pen
      if (!P.finger) { if (!b) tap = [e.pointerId, e.clientX, e.clientY, Date.now()]; return; }
      if (e.isPrimary) fingers.clear();
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (fingers.size > 1) { if (line) giveUp(); return; }                  // two fingers move the page
    } else if (kind === "mouse" && e.button !== 0) return;
    if (line) return;
    e.preventDefault();
    shut();
    still();
    try { el.setPointerCapture(e.pointerId); } catch { /* the pen is already gone */ }
    const just = (a, ms, px) => Date.now() - a[0] < ms && Math.hypot(e.clientX - a[1], e.clientY - a[2]) < px, writing = just(wrote, 800, 90);      // the last sign was here just now, so this one belongs to it
    if (just(pressed, 400, 25)) return;                 // the second half of a double click, but the button has moved away
    lastId = Math.max(lastId + 1, Date.now(), tool === "ask" ? answered(E, el.paper) + 1 : 0);      // the clock of another device can be ahead
    line = { id: e.pointerId, A: el.paper, rect: el.getBoundingClientRect(), raw: [], gone: new Map(), door: writing ? null : b, c: tool === "ask" ? "q" : P.color, erase: tool === "eraser" || (kind === "pen" && (e.button === 5 || e.button === 2 || (e.buttons & 34) > 0)), t: lastId, start: Date.now() };
    beat();
    for (const u of E.units) if (u.timer) { clearTimeout(u.timer); u.timer = 0; u.pending = true; }      // no check while the pen is down
    for (const { ask: a } of E.papers) { clearTimeout(a.timer); a.timer = 0; }
    const a = line.A.ask;
    if (a.ctl && !a.live && !line.door && (line.erase || line.c === "q")) a.ctl.abort();      // the question goes on
    move(e);
  });
  function move(e) {
    const l = line, list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const x of list.length ? list : [e]) {
      const p = point(l, x), before = l.raw.at(-1);
      if (before && Math.hypot(p[0] - before[0], p[1] - before[1]) < 0.25) { if (l.raw.length === 1) before[2] = Math.max(before[2], p[2]); continue; }
      l.raw.push(p);
      if (l.door) {                                     // on a button of the paper: this is a click, but if the pen moves on, it writes there, too
        if (Math.hypot(p[0] - l.raw[0][0], p[1] - l.raw[0][1]) * width / W < 8) continue;
        l.door = null;
        if (!l.erase) for (let n = 1; n < l.raw.length; n++) ink(l, n);
      }
      if (l.erase) rub(l); else ink(l, l.raw.length);
    }
  }
  function ink(l, n, only) {                            // draws the newest piece of the stroke at once
    if (n === 2) return;
    const r = l.raw, dot = n === 1, a = n > 3 ? Ink.mid(r[n - 3], r[n - 2]) : r[0], m = dot ? a : r[n - 2], b = dot ? a : Ink.mid(m, r[n - 1]), t = Ink.thick(P.width, m[2] * 63);
    for (const p of only ? [only] : l.A.pieces) {
      if (!p.seen || Math.max(a[1], m[1], b[1]) + t < p.y || Math.min(a[1], m[1], b[1]) - t > p.y + p.h) continue;
      const c = p.ctx, k = p.k, X = q => q[0] * k, Y = q => (q[1] - p.y) * k;
      c.strokeStyle = c.fillStyle = Ink.COLOR[l.c];
      c.lineCap = "round";
      c.beginPath();
      if (dot) { c.arc(X(a), Y(a), t / 2 * k, 0, 7); c.fill(); continue; }
      c.lineWidth = t * k;
      c.moveTo(X(a), Y(a)); c.quadraticCurveTo(X(m), Y(m), X(b), Y(b)); c.stroke();
    }
  }
  function rub(l) {                                     // takes away every stroke that the eraser touches
    const b = l.raw.at(-1), a = l.raw.at(-2) || b, n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3)), spots = [];
    for (const s of E.sheets) if (s.zone.q === l.A.q) {
      const out = new Set(), d = shift(s);
      for (const k of s.strokes) for (let i = 1; i <= n; i++) if (Ink.touches(k, a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n - d, 4.5)) { out.add(k); spots.push([k.box[0], k.box[1] + d], [k.box[2], k.box[3] + d]); break; }
      if (!out.size) continue;
      l.gone.set(s, [...(l.gone.get(s) || []), ...out]);
      s.strokes = s.strokes.filter(k => !out.has(k));
    }
    if (spots.length) paint(l.A, around(spots));
  }
  const around = list => [Math.min(...list.map(p => p[0])), Math.min(...list.map(p => p[1])), Math.max(...list.map(p => p[0])), Math.max(...list.map(p => p[1]))];
  function giveUp() {                                   // ends a stroke without keeping it
    const l = line;
    line = null;
    if (l.gone.size) return done([...l.gone].map(([s, del]) => ({ s, add: [], del })));
    if (!l.erase) paint(l.A);
    resume();
  }
  function lift(e) {
    fingers.delete(e.pointerId);
    if (hands.delete(e.pointerId)) touched = Date.now();
    if (tap && tap[0] === e.pointerId) {                // a finger tapped on the paper: some pens count as a finger
      if (e.type === "pointerup" && !P.pen && !hinted && Date.now() - tap[3] < 300 && Math.hypot(e.clientX - tap[1], e.clientY - tap[2]) < 8) { hinted = true; toast("A finger moves the page. To write with it, turn on “Write with a finger, too” in the options (the three dots)."); }
      tap = null;
    }
    const l = line;
    if (!l || e.pointerId !== l.id) return;
    touched = Date.now();
    if (l.door) { line = null; resume(); if (e.type === "pointerup") { pressed = [touched, e.clientX, e.clientY]; l.door.press(); } return; }
    const kind = e.pointerType + (l.erase ? "-eraser" : "") + (e.type === "pointerup" ? "" : "-cut");      // counted, so that problems with a pen can be found
    E.D.input[kind] = (E.D.input[kind] || 0) + 1;
    if (l.erase || !l.raw.length || (e.type === "pointercancel" && Date.now() - l.start < 150)) return giveUp();      // a touch that the system took away at once is not a stroke
    line = null;
    wrote = [touched, e.clientX, e.clientY];
    const on = by => Ink.make(l.t.toString(36), l.c, P.width, l.raw.map(p => [p[0], p[1] - by, p[2]]));
    let k = on(0);
    const s = land(l.A, k), by = shift(s);
    if (by) k = on(by);
    s.strokes.push(k);
    paint(l.A, around(l.raw));
    grow(E, s.zone);
    done([{ s, add: [k], del: [] }]);
  }
  desk.addEventListener("pointermove", e => {
    if (line && e.pointerId === line.id) return move(e);
    const f = fingers.get(e.pointerId);
    if (f && fingers.size > 1) { desk.scrollBy((f[0] - e.clientX) / fingers.size, (f[1] - e.clientY) / fingers.size); f[0] = e.clientX; f[1] = e.clientY; }
  });
  for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) desk.addEventListener(t, lift);

  // ---------- after every change of the writing ----------
  const unitOf = s => s.zone.unit;                      // the part or question that a sheet belongs to; none for the head of the exam
  const home = s => unitOf(s) || s.zone.near;
  function done(act, again) {                           // act: for each sheet the new strokes and the strokes that are gone
    const e = E, hit = new Set(), talked = new Set();     // the parts where work has changed, and the ones where a question has changed
    if (!again) { e.acts.push(act); if (e.acts.length > 300) e.acts.shift(); e.undone = []; }
    for (const { s, add, del } of act) {
      s.t = Date.now();
      s.dirty = true;
      for (const k of add.concat(del)) if (k.c === "q") talked.add(home(s)); else { const u = unitOf(s); if (u) hit.add(u); }
    }
    for (const u of hit) { Object.assign(u, { lines: null, error: "", pending: true, mine: true }); paperOf(e, u.q.n).ask.error = ""; e.stale.add(u); u.zones.forEach(z => knobs(e, z)); }
    for (const u of talked) { Object.assign(paperOf(e, u.q.n).ask, { mine: true, wait: false, error: "" }); e.stale.add(u); u.zones.forEach(z => knobs(e, z)); }
    if (hit.size + talked.size) show([...hit, ...talked].at(-1).q.n);
    buttons();
    clearTimeout(e.markTimer);
    e.markTimer = setTimeout(() => { for (const u of e.stale) marks(e, u); e.stale.clear(); }, 350);
    resume(hit);
    keepSoon(e);
    saveSoon(e);
  }
  const inOrder = (a, b) => parseInt(a.id, 36) - parseInt(b.id, 36);
  function step(from, to, back) {                       // undo and redo
    if (!E || line) return;
    const e = E, act = e[from].pop();
    if (!act) return;
    e[to].push(act);
    const turned = act.map(({ s, add, del }) => back ? { s, add: del, del: add } : { s, add, del });
    for (const { s, add, del } of turned) {
      const out = new Set(del.map(k => k.id));
      s.strokes = s.strokes.filter(k => !out.has(k.id)).concat(add).sort(inOrder);
      if (add.length && e.spare[s.id] === s) spaceSheet(e, s.zone, s.no);      // its space was closed in the meantime
    }
    for (const o of act.over || []) { const old = reset(e, o.u, back && o.was); if (!back) o.was = old; }      // Clear, and Reset exam
    spaces(e, true);
    for (const q of new Set(turned.map(x => x.s.zone.q))) paint(paperOf(e, q.n));
    done(turned, true);
    if (act.over) renew(e, act, back);
    beat();
  }
  const undo = () => step("acts", "undone", true), redo = () => step("undone", "acts", false);
  $("undo").onclick = undo;
  $("redo").onclick = redo;
  function buttons() { $("undo").disabled = !E || !E.acts.length; $("redo").disabled = !E || !E.undone.length; }
  addEventListener("keydown", e => {
    if (!E || e.target.closest("input,select,textarea,dialog")) return;
    const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
    if (c && k === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    else if (c && k === "y") { e.preventDefault(); redo(); }
    else if (!c && !e.altKey && k === "p") pick("pen");
    else if (!c && !e.altKey && k === "e") pick("eraser");
    else if (!c && !e.altKey && k === "a" && !$("ask").hidden) pick("ask");
  });

  // ---------- "Clear" beside a number: the question (or the part, if the parts are checked one by one) looks as it did at the start. "Reset exam" beside the title: the whole exam does ----------
  // It takes the writing, the spaces, the feedback, the questions by hand with their answers, and the hints. For other devices and earlier copies this is
  // remembered in D.over[unit] = { t: the last change, at: everything up to this time is cleared, to: questions by hand up to this time are done }. Undo sets "at" back.
  const unitNamed = (e, id) => e.units.find(u => u.id === id || u.parts.some(p => p.id === id));
  const belongs = (s, k) => k.c === "q" ? home(s) : unitOf(s);                           // a name in the head of the exam belongs to no question, so it stays
  const asksIn = (e, u) => asksOf(e, u.q).filter(x => (e.units.find(v => v.id === x.u) || paperOf(e, u.q.n).units[0]) === u);
  const used = (e, u) => u.zones.some(z => z.h > z.min) || !!e.D.u[u.id] || asksIn(e, u).length > 0 || u.parts.some(p => e.D.hints[p.id] || e.D.shown[p.id]) || e.sheets.some(s => s.zone.q === u.q && s.strokes.some(k => belongs(s, k) === u));
  function clearable() {                                // the buttons are there if there is something to clear, and not before all saved writing is here
    let any = E.sheets.some(s => s.strokes.length);
    for (const u of E.units) { const has = used(E, u); u.wipe.hidden = !E.ready || !has; any = any || has; }
    E.restart.hidden = !E.ready || !any;
  }
  function reset(e, u, was) {                           // everything of a part except its writing: as at the start, or, for undo, as it was; gives back how it has been until now
    const D = e.D, A = paperOf(e, u.q.n), a = A.ask, c = u.ctl, o = D.over[u.id], ids = u.parts.map(p => p.id), asks = asksIn(e, u), some = f => Object.fromEntries(ids.filter(id => D[f][id]).map(id => [id, D[f][id]]));
    const old = { rec: D.u[u.id], asks, hints: some("hints"), shown: some("shown"), h: u.zones.map(z => z.h), at: o ? o.at : 0 }, t = Math.max(Date.now(), o ? o.t + 1 : 0);
    clearTimeout(u.timer);
    Object.assign(u, { timer: 0, pending: false, again: false, busy: false, byHand: false, re: 0, live: null, ctl: null, held: "", error: "", focus: "", started: 0, times: 0, lines: null });
    if (c && !e.units.some(v => v.ctl === c)) c.abort();                                  // an answer that is still on its way belongs to writing that is gone
    if (a.ctl && a.u === u) a.ctl.abort();
    if (a.later && a.later.u === u) a.later = null;
    D.over[u.id] = { t, at: was ? was.at : t, to: answered(e, A) };
    delete D.u[u.id];
    if (was) {
      if (was.rec) D.u[u.id] = (D.gone[u.id] || 0) < was.rec.t ? was.rec : { ...was.rec, t };
      D.asks[u.q.n] = asksOf(e, u.q).concat(was.asks.filter(x => !asks.includes(x))).sort((x, y) => x.t - y.t).slice(-KEEP);
      for (const id of ids) { if (was.hints[id]) D.hints[id] = was.hints[id]; if (was.shown[id]) D.shown[id] = { ...D.shown[id], ...was.shown[id] }; }
    } else {
      D.asks[u.q.n] = asksOf(e, u.q).filter(x => !asks.includes(x));
      for (const id of ids) { delete D.hints[id]; delete D.shown[id]; }
    }
    u.zones.forEach((z, i) => { if (z.part) saveRoom(e, z, was ? was.h[i] : z.min); });
    return old;
  }
  let asksClear = 0;                                    // the height of the window when the panel was opened
  function askClear(e, u) {                             // without u: the whole exam
    const door = u ? u.wipe : e.restart;
    if (E !== e || line || door.hidden) return;
    const box = $("restart"), t = Date.now(), what = u ? "Clear " + nameOf(u) : "Reset this exam", parts = (u ? [u] : e.units).flatMap(v => v.parts.map(p => [p.points, (e.D.u[v.id] || { parts: {} }).parts[p.id]]));
    const sum = parts.reduce((n, [, x]) => n + (spoken(x) ? x.p : 0), 0), of = parts.reduce((n, [p]) => n + p, 0);
    shut();
    $("restart-title").textContent = what + " and start over?";
    $("restart-text").textContent = `This removes everything on ${u ? nameOf(u) : e.papers.length > 1 ? `all ${e.papers.length} questions` : "this exam"}: your writing, the extra space, the feedback${sum ? ` (${sum} of ${of} points)` : ""}, and your questions to the AI. ${u || S.exams.length < 2 ? "" : several(e.id) ? "The other versions stay as they are. " : "The other exams stay as they are. "}Undo can bring it back as long as this page stays open.`;
    $("restart-go").textContent = what;
    $("restart-go").onclick = () => { if (Date.now() - t < 400) return; box.hidePopover(); startOver(e, u); };      // not with the second half of a double click
    asksClear = desk.scrollTop;
    box.showPopover();
    const b = door.getBoundingClientRect();             // it lies over the button, so a double click does not close it again
    box.style.left = clamp(b.left, 12, Math.max(12, innerWidth - box.offsetWidth - 12)) + "px";
    box.style.top = clamp(b.top, 8, Math.max(8, innerHeight - box.offsetHeight - 12)) + "px";
  }
  function startOver(e, u) {                            // without u: the whole exam, also a name in its head
    if (E !== e || !e.ready || line) return;
    const asks = u ? asksIn(e, u) : [], goes = (s, k) => !u || belongs(s, k) === u || (k.c === "q" && asks.some(x => when(k) >= x.from && when(k) <= x.to));      // a question by hand can reach into another part
    const act = e.sheets.filter(s => !u || s.zone.q === u.q).map(s => ({ s, add: [], del: s.strokes.filter(k => goes(s, k)) })).filter(x => x.del.length);
    beat();
    for (const { s, del } of act) { const out = new Set(del); s.strokes = s.strokes.filter(k => !out.has(k)); }
    act.over = (u ? [u] : e.units).map(v => ({ u: v, was: reset(e, v) }));
    act.all = !u;
    spaces(e);
    for (const A of u ? [paperOf(e, u.q.n)] : e.papers) paint(A);
    done(act);
    if (tool !== "pen") pick("pen");
    renew(e, act, false);
    toast(`${u ? nameOf(u).replace(/^q/, "Q") + " is cleared" : "The exam is reset"}. Undo brings it back.`);
  }
  function renew(e, act, back) {                        // after Clear or Reset, and after their undo: the marks, the notes, the place in the window, and a line in the record
    for (const { u, was } of act.over) {
      const parts = Object.entries(was.rec ? was.rec.parts : {}).filter(x => spoken(x[1])).map(([id, x]) => [id, { s: x.s, p: x.p, ...(x.won ? { won: x.won } : {}) }]), strokes = act.reduce((n, { s, del }) => n + (act.all ? del.filter(k => belongs(s, k) === u) : del).length, 0);
      marks(e, u);
      if (!act.all || strokes || was.rec || u.zones.some((z, i) => was.h[i] > z.min) || was.asks.length || Object.keys({ ...was.hints, ...was.shown }).length) log(e, u, { t: e.D.over[u.id].t, by: back ? "back" : "clear", ...(act.all ? { all: 1 } : {}), secs: e.D.secs[u.q.n] || 0, strokes, asks: was.asks.length, parts: Object.fromEntries(parts), shown: was.shown });
    }
    const u = act.over[0].u;
    show(u.q.n, true);
    fit();                                              // without an open solution the paper is wider again
    if (act.all) {                                      // the exam begins again with its first question
      for (const b of $("tabs").children) b.classList.remove("news");
      return goTo(e.papers[0].n);
    }
    const A = paperOf(e, u.q.n), k = width / W, page = A.el.offsetTop, first = u.zones.find(z => z.part), part = A.units.length > 1, top = page + (part ? first.y * k : 0), end = part ? page + (first.y + first.cut) * k : page + desk.clientHeight / 2;
    if (top < desk.scrollTop || end > desk.scrollTop + desk.clientHeight) desk.scrollTop = Math.max(0, Math.min(top - (part ? 70 : 12), page + A.el.offsetHeight - desk.clientHeight * EYE - 10));      // the printed text comes into view, and the notes stay at this question
  }
  const shut = (ids = ["menu", "restart"]) => { for (const id of ids) if ($(id).matches(":popover-open")) $(id).hidePopover(); };
  addEventListener("resize", () => shut(["restart"]));

  // ---------------------------------------------------------------- lines of handwriting and their marks
  // Every place is given in the zone of the line (g.z), from the start of its printed text. Zones without an open space between them (they have the same "run")
  // are one piece of paper: there a line can also go from one zone to the next.
  const zoneAt = (u, run, y) => { const near = u.zones.filter(z => z.run === run); return near.find(z => y < z.y + z.cut + z.h) || near.at(-1); };      // y: on the paper
  function linesOf(e, u) {                              // numbered from 1 in every question, or in every part if the parts are checked one by one
    if (u.lines) return u.lines;
    const all = new Map(u.zones.map(z => [z.run, []]));
    for (const s of e.sheets) if (unitOf(s) === u) { const d = shift(s); for (const k of s.strokes) if (k.c !== "q") all.get(s.zone.run).push({ ...k, sheet: s, d, box: [k.box[0], k.box[1] + d, k.box[2], k.box[3] + d] }); }
    const out = [...all].flatMap(([run, list]) => Ink.lines(list).filter(g => g.box[2] - g.box[0] > 3 || g.box[3] - g.box[1] > 3).map(g => { const z = zoneAt(u, run, (g.box[1] + g.box[3]) / 2); return { ...g, z, box: [g.box[0], g.box[1] - z.y, g.box[2], g.box[3] - z.y] }; }));      // a single dot is not a line
    out.forEach((g, i) => { g.n = i + 1; });
    u.sig = out.length ? Ink.key(out.flatMap(g => g.strokes.map(k => k.id))) : "";
    return u.lines = out;
  }
  const printed = g => (g.box[1] + g.box[3]) / 2 < g.z.cut;                              // is this line on the printed text, or in the space below?
  const placeOf = g => { const k = g.strokes[0], by = g.z.y - k.d; return [k.sheet.id, ...[g.box[0], g.box[1] + by, g.box[2], g.box[3] + by].map(Math.round)]; };      // where a line is on its sheet, for the chat
  const sigOf = (e, u) => (linesOf(e, u), u.sig);
  const changed = (e, u) => sigOf(e, u) !== (e.D.u[u.id] ? e.D.u[u.id].sig : "");
  const written = (e, u) => linesOf(e, u).length > 0;
  const tried = u => u.held !== "" && u.held === u.sig;                                  // a check of exactly this writing was stopped or failed: no new one by itself

  function marks(e, u) {                                // ticks and corrections on the paper, for lines that are still as they were checked
    const rec = u.live || e.D.u[u.id], known = new Map((rec ? rec.lines : []).map(l => [l.k, l])), lists = new Map(e.zones.filter(z => (z.unit || z.near) === u).map(z => [z, []]));
    for (const g of linesOf(e, u)) {
      const l = known.get(g.key), many = u.lines.length > 1;
      if (!l || l.h) continue;
      const [x0, y0, x1, y1] = g.box, y = (y0 + y1) / 2, x = Math.min(x1 + 12, W - 16), box = shape("g", {});
      if (x0 > 14 && many) box.append(shape("text", { x: x0 - 6, y: y + 2.5 }, l.n));
      if (l.ok === 1) box.append(shape("path", { class: "t", d: `M${x - 4} ${y} l3 3.6 l6 -8.6` }));
      if (l.ok === 2) box.append(...sign(x + 1, y));
      if (l.ok === -2) box.append(shape("text", { class: "q", x, y: y + 4 }, "?"));
      if (l.ok === 0) {
        const n = Math.max(2, Math.round((x1 - x0) / 5)), w = (x1 - x0) / n;
        let d = `M${x0} ${y1 + 3.4}`;
        for (let i = 0; i < n; i++) d += ` q${w / 2} ${i % 2 ? -2.6 : 2.6} ${w} 0`;
        box.append(shape("path", { class: "x", d }), shape("circle", { class: "n", cx: x + 1, cy: y, r: 6 }), shape("text", { x: x + 1, y: y + 2.7 }, l.n));
      }
      lists.get(g.z).push(box);
    }
    for (const [[z, b]] of violet(e, u).values()) lists.get(z).push(...sign(Math.max(8, b[0] - 11), b[1] + 7));
    for (const [z, list] of lists) z.marks.replaceChildren(...list);
  }
  const sign = (x, y) => [shape("circle", { class: "a", cx: x, cy: y, r: 6 }), shape("text", { x, y: y + 2.7 }, "?")];      // a question
  function showLine(e, u, n, key) {                     // a number in the feedback leads to the line on the paper
    const rec = e.D.u[u.id], l = rec && rec.lines.find(x => x.n === n), g = linesOf(e, u).find(x => x.key === (key || (l && l.k)));
    if (g) flash(e, [[g.z, g.box]]); else toast(`Line ${n} has changed since ${key === undefined ? "the check" : "this answer"}.`);
  }
  function flash(e, spots) {                            // brings the first of these places into view, and lets all of them light up; each one: its zone, and the box in this zone
    const [z, [, y0, , y1]] = spots[0], k = width / W, top = paperOf(e, z.q.n).el.offsetTop + (y0 + z.y) * k;
    if (top < desk.scrollTop + 20 || top + (y1 - y0) * k > desk.scrollTop + desk.clientHeight - 20) desk.scrollTo({ top: top - desk.clientHeight / 3 });
    for (const [z, [x0, y0, x1, y1]] of spots) {
      const f = shape("rect", { class: "flash", x: x0 - 5, y: y0 - 4, width: x1 - x0 + 10, height: y1 - y0 + 8, rx: 4 });
      z.marks.append(f);
      setTimeout(() => f.remove(), 1700);
    }
  }

  // ---------------------------------------------------------------- feedback
  let ai = null, aiState = "wait", talk = null;         // ai: see host.js; aiState: wait, on, off (there is none), no (not allowed), tired (a limit is reached)
  let running = 0;
  const kind = u => u.parts.length === 1 ? u.parts[0].kind : "open", quick = u => kind(u) !== "open";
  const auto = () => P.auto === null ? !ai || ai.auto !== false : P.auto, nameAi = () => ai ? `${ai.where}:${ai.name}` : "", allowed = () => !!ai && P.allowed === nameAi();
  const few = (e, u) => !quick(u) && linesOf(e, u).reduce((a, g) => a + g.strokes.filter(k => parseInt(k.id, 36) > u.started).length, 0) < 10;      // hardly anything new since the last look
  const PAUSE = (e, u) => kind(u) === "choice" ? 2500 : kind(u) === "blank" ? 5000 : few(e, u) ? 18000 : 7000;      // so long the pen must rest (ms)
  const GAP = u => quick(u) ? 4000 : Math.min(15000 + 5000 * u.times, 45000);            // and so long after the last look at the same question

  // After a pause the AI looks at the questions that changed. It stays silent until it is worth an interruption (see judge).
  // Nothing is sent while the pen is down, and nothing twice.
  function resume(hit) {
    if (!E || line) return;
    if (E.late) { E.late = false; hold(() => spaces(E)); }      // news that had to wait for the pen
    for (const u of E.units) if (u.pending) {
      u.pending = false;
      clearTimeout(u.timer);
      u.timer = setTimeout(due, hit && hit.size && !hit.has(u) && !few(E, u) ? 60 : PAUSE(E, u), E, u);      // the pen writes somewhere else now, so this one is finished for the moment
    }
    for (const A of E.papers) if (A.ask.mine && !A.ask.timer && !A.ask.ctl) {
      if (fresh(E, A).length) A.ask.timer = setTimeout(question, tool === "pen" && hit && hit.size ? 60 : 3000, E, A);      // the pen writes work again, so the question is finished
      else A.ask.mine = false;
    }
    state();
  }
  function due(e, u) {
    u.timer = 0;
    if (E !== e) return;
    if (!e.ready && !(e.slow && written(e, u))) { u.pending = true; return state(); }              // first the saved writing must be here
    if (!changed(e, u) || tried(u)) return state();
    if (!u.sig) { if (u.mine) clear(e, u); return state(); }
    if (!auto() || !allowed() || aiState !== "on") return state();
    if (e.papers.some(A => A.ask.ctl || A.ask.timer)) { u.timer = setTimeout(due, 1500, e, u); return state(); }      // a question goes first
    if (u.busy || running >= (ai.parallel || 2)) { u.again = true; return state(); }
    const wait = u.started + GAP(u) - Date.now();
    if (wait > 0) { u.timer = setTimeout(due, wait, e, u); return state(); }
    check(e, e.units.filter(x => x === u || (x.q === u.q && x.again && !x.busy && changed(e, x))), false);
  }
  function clear(e, u) {                                // all writing was erased, so the feedback goes, too
    delete e.D.u[u.id];
    e.D.gone[u.id] = Date.now();
    e.dirty = true;
    saveSoon(e);
    refresh(e, u);
  }

  const spoken = x => !!x && x.s !== "empty" && x.s !== "wait";                                  // the student has seen feedback for this part
  const quiet = (e, u) => { const r = e.D.u[u.id]; return !!r && (r.lines.some(l => l.h) || Object.values(r.parts).some(x => x.s === "wait")); };      // something was read, but not commented

  // ---------- "You read it wrong" ----------
  // A line can have "no": the readings that the student has rejected, and "is": what the student has said about it. Both stay with the line as long as its strokes stay
  // the same, and the AI is told about them in every check. A rejected reading never counts again: a line that still has one is unclear (ok: -2).
  // u.re in the saved work: the line that was read again last, k: its key, p: the part where the student has said it.
  const bare = s => Exam.tokens(String(s)).map(x => x.t !== "math" ? x.s : x.s.replace(/\\[dt]frac(?![a-z])/gi, "\\frac").replace(/\\(?:(?:text|mathrm|operatorname|left|right|quad|qquad)(?![a-z])|[,;:! ])|\s+/gi, "")).join("").replace(/[{}$]/g, "").replace(/\s+/g, " ").replace(/(?<!\p{L}) | (?!\p{L})/gu, "");      // to compare two readings: without signs that change only the look of a formula. Spaces count only between two words
  const rejected = (l, text = l.text) => !!l.no && l.no.some(x => bare(x) === bare(text));
  const remarks = l => l && l.no ? { no: l.no, ...(l.is ? { is: l.is } : {}) } : {};
  const onOption = g => printed(g) && !!g.z.part && g.z.part.kind === "choice";            // a mark on the printed options
  const readings = (e, u, p) => {                       // the lines that the notes of a part can name, as they were read: [line on the paper, reading]
    const rec = e.D.u[u.id], known = new Map((rec ? rec.lines : []).map(l => [l.k, l]));
    return linesOf(e, u).map(g => [g, known.get(g.key)]).filter(([, l]) => l && !l.h && (u.parts.length === 1 || l.p === p.id || !u.parts.some(x => x.id === l.p)));
  };
  function misread(e, u, p, key, says = "") {
    const rec = e.D.u[u.id], l = rec && rec.lines.find(x => x.k === key), g = linesOf(e, u).find(x => x.key === key);
    if (!l || !g) return toast("This line has changed since the check. Press Check now.");
    const before = u.ctl, part = rec.parts[p.id];
    l.no = [...(l.no || []).filter(x => bare(x) !== bare(l.text)), l.text].slice(-4);
    if (says) l.is = says;
    l.ok = -2;
    if (part) rec.parts[p.id] = { s: "wait", p: 0, say: "", hint: "", ...(part.won ? { won: part.won } : {}) };      // the feedback that rests on the wrong reading goes away at once
    rec.t = Math.max(Date.now(), rec.t + 1);
    log(e, u, { t: rec.t, by: "wrong", n: g.n, p: p.id, text: l.text, ...(says ? { is: says } : {}) });
    e.dirty = true;
    saveSoon(e);
    check(e, [u], false, { k: key, p: p.id, n: g.n });
    refresh(e, u);
    if (before && !e.units.some(v => v.ctl === before)) before.abort();                  // a look that still had the old reading
  }

  async function check(e, list, byHand, re) {           // re: the line that was read wrong
    const q = list[0].q, full = list.filter(u => written(e, u)), now = batch(e, full), rest = full.filter(u => !now.includes(u));
    if (!now.length || !ai) return;
    let count = 0;
    const work = now.map(u => { const w = { u, re, lines: linesOf(e, u), sig: sigOf(e, u), rec: e.D.u[u.id] || { n: 0, lines: [], parts: {} }, off: count }; count += w.lines.length; return w; });      // off: in the pictures the lines of all parts are numbered in one row, so no number is there twice
    const ctl = new AbortController(), again = byHand && work.every(w => !changed(e, w.u)), valid = w => w.u.ctl === ctl;      // not valid any more: "Check now" has replaced a silent look
    const found = [], parts = work.flatMap(w => w.u.parts);      // found: questions between the work
    let stopped = false;
    running++;
    for (const u of list) u.again = !byHand && rest.includes(u);
    for (const w of work) {
      const at = new Map(w.lines.map(g => [g.key, g.n]));
      w.at = at;
      w.moved = new Map(w.rec.lines.map(l => [l.n, at.get(l.k)]));
      w.old = new Map(again ? [] : w.rec.lines.filter(l => !rejected(l)).map(l => [l.k, l]));
      w.said = new Map(w.rec.lines.filter(l => l.no).map(l => [l.k, l]));
      clearTimeout(w.u.timer);
      Object.assign(w.u, { busy: true, byHand: byHand || !!re, re: re ? re.n : 0, pending: false, error: "", held: "", live: null, ctl, started: Date.now(), timer: 0, times: w.u.times + 1 });
    }
    state();
    try {
      const shots = await pictures(e, work, re), anew = (l, g) => l.ok === 0 || l.ok === -2 || onOption(g);      // without the old reading, because one wrong reading would come back in every check
      const text = await ai.ask(Coach.check(e.c, q, {
        units: work.map(w => ({ parts: w.u.parts, from: w.off + 1, lines: w.lines.length, fresh: w.lines.filter(g => !w.old.has(g.key)).map(g => g.n + w.off), old: w.lines.filter(g => w.old.has(g.key)).map(g => { const o = w.old.get(g.key); return { n: g.n + w.off, part: o.p, ok: o.ok, text: o.text, anew: anew(o, g) }; }), said: w.lines.filter(g => w.said.has(g.key)).map(g => ({ n: g.n + w.off, ...remarks(w.said.get(g.key)) })), where: places(w) })),
        shots: shots.map(s => s.text), byHand, re: re && { n: re.n, part: re.p, close: shots.some(s => s.close) },
        before: again ? [] : work.flatMap(w => w.u.parts.filter(p => spoken(w.rec.parts[p.id]) && w.rec.parts[p.id].say).map(p => ({ id: p.id, say: Coach.renumber(w.rec.parts[p.id].say, new Map([...w.moved].map(([n, m]) => [n, m && m + w.off]))) })))
      }), {
        images: shots.map(s => s.blob), signal: ctl.signal, fresh: again,
        onText: t => { const r = Coach.parse(t, parts); for (const w of work) if (valid(w)) { w.u.live = judge(w, r, byHand); if (E === e) marks(e, w.u); } }
      });
      if (ctl.signal.aborted) throw { code: "cancelled" };
      const r = Coach.parse(text, parts);
      for (const w of work) if (valid(w)) {
        const u = w.u, t = Math.max(Date.now(), (w.rec.t || 0) + 1), j = judge(w, r, byHand), said = {};      // newer than the last one, also if the clock of this device is behind
        for (const p of u.parts) if (r.parts[p.id]) said[p.id] = { ...r.parts[p.id], say: onPaper(w, r.parts[p.id].say), hint: onPaper(w, r.parts[p.id].hint) };
        if (!Object.keys(said).length) { u.error = "unreadable"; u.held = w.sig; continue; }
        for (const p of u.parts) { const x = j.parts[p.id]; if (x && x.s === "done" && x.p === p.points && !x.won) x.won = t; }      // when the part was right for the first time
        e.D.u[u.id] = { t, n: w.rec.n + 1, sig: w.sig, parts: j.parts, lines: j.lines, ...(re ? { re: { k: re.k, p: re.p } } : {}) };
        const seen = j.lines.filter(l => !w.old.has(l.k) && j.told.includes(l.p)), all = byHand || j.told.length;
        u.focus = re ? re.p : j.told.length ? (seen.length ? seen.at(-1).p : j.told[0]) : "";
        const asks = j.lines.filter(l => l.ok === 2 && !asksOf(e, q).some(x => x.k && x.k.split(" ").includes(l.k)));
        if (asks.length) found.push({ u, lines: w.lines.filter(g => asks.some(l => l.k === g.key)) });
        log(e, u, { t, by: re ? "again" : byHand ? "hand" : "pause", told: j.told, parts: said, lines: j.lines.filter(l => all || !w.old.has(l.k)).map(l => [l.n, l.p, l.ok, l.text]) });
      }
      works(e);
      e.dirty = true;
      saveSoon(e);
    } catch (x) {
      const code = failed(x);
      stopped = true;
      for (const w of work) if (valid(w)) { w.u.error = code === "cancelled" ? "" : code; if (E === e) w.u.held = w.sig; }
    }
    running--;
    for (const w of work) if (valid(w)) { Object.assign(w.u, { live: null, busy: false, re: 0, ctl: null }); refresh(e, w.u); }
    intro();
    if (E !== e) return;
    for (const u of e.units) if (!u.busy && !u.timer && !u.pending) {
      if (u.again) { u.again = false; u.timer = setTimeout(due, 300, e, u); }
      else if (work.some(w => w.u === u) && !u.error && changed(e, u) && !tried(u)) u.timer = setTimeout(due, PAUSE(e, u), e, u);      // written while the answer was on its way
    }
    state();
    for (const x of found) question(e, paperOf(e, q.n), true, x);
    if (byHand && rest.length && !stopped) check(e, rest, true);                          // the parts that did not fit into the pictures
  }
  const onPaper = (w, s) => w.off ? Coach.renumber(s, new Map(w.lines.map(g => [g.n + w.off, g.n]))) : s;      // from the numbers in the pictures to the ones on the paper
  function works(e) { aiState = "on"; e.D.ai = nameAi(); if (!allowed()) { P.allowed = nameAi(); remember(); } }
  const LIMIT = ["rate_limited", "session_expired", "usage_limit"], GONE = ["sampling_disabled", "not_declared", "capability_disabled", "capability_removed", "images_unavailable", "not_connected"];
  function failed(x) {                                  // what an error means for this page; gives back its name
    const code = (x && x.code) || "page_error", why = x && x.reason === "usage_limit" ? "usage_limit" : code;
    if (code === "page_error") console.error(x);
    if (GONE.includes(code)) aiState = "off"; else if (code === "not_granted") aiState = "no"; else if (LIMIT.includes(why) || code === "wrong_key") aiState = "tired";
    if (x && x.message && !["cancelled", "page_error"].includes(code)) console.warn("AI:", code, x.message);
    return why;
  }

  // What the student gets to see of an answer. After "Check now": everything. After a pause: a part that is complete or at least about half done,
  // a mistake that the AI wants to stop right away, or the reply to a corrected line. Everything else is only remembered (h: hidden).
  // After "You read it wrong": this part always, the other parts as after a pause. If the AI gives a rejected reading once more, the line is unclear, and feedback that rests on it is not shown.
  function judge(w, r, byHand) {
    const { u, rec, re } = w, one = u.parts.length === 1, told = [], parts = {}, read = new Map(r.lines.filter(l => l.n > w.off && l.n <= w.off + w.lines.length).map(l => [l.n - w.off, { ...l, p: one ? u.parts[0].id : l.p }]));
    for (const p of u.parts) {
      const x = r.parts[p.id], o = rec.parts[p.id], old = o && { ...o, say: Coach.renumber(o.say, w.moved), hint: Coach.renumber(o.hint, w.moved) }, here = l => one || l.p === p.id;
      if (!x) { if (old) parts[p.id] = old; continue; }
      const sum = clamp(Math.round(x.p * 2) / 2 || 0, 0, p.points), wrong = [...read.values()].some(l => l.ok === 0 && here(l));
      const fixed = rec.lines.some(l => l.ok === 0 && !l.h && here(l) && (!w.at.has(l.k) || (read.get(w.at.get(l.k)) || l).ok === 1));      // a line that was called wrong has changed, or the AI sees now that it is right
      const there = w.lines.some(g => { const l = read.get(g.n) || w.old.get(g.key); return l && here(l); });      // "empty" cannot be right while lines of this part are on the paper
      const stale = w.lines.some(g => { const l = read.get(g.n), s = w.said.get(g.key); return l && s && here(l) && rejected(s, l.text) && (l.ok === 0 || (l.ok !== -2 && x.say.includes(`[[${g.n + w.off}]]`))); });
      if (x.s === "empty") parts[p.id] = old && there ? old : { s: "empty", p: 0, say: "", hint: onPaper(w, x.hint) };
      else if (byHand || (re && re.p === p.id) || x.s === "done" || (x.show && (wrong || fixed || sum >= 0.4 * p.points))) {
        parts[p.id] = { ...(stale ? { s: "wait", p: 0, say: "", hint: "" } : { s: x.s, p: sum, say: onPaper(w, x.say), hint: onPaper(w, x.hint) }), ...(o && o.won ? { won: o.won } : {}) };
        told.push(p.id);
      } else parts[p.id] = spoken(old) && !fixed ? old : { s: "wait", p: 0, say: "", hint: "" };          // earlier feedback stays as long as it is still true
    }
    const open = l => byHand || told.includes(l.p);
    const lines = w.lines.map(g => {
      const l = read.get(g.n), o = w.old.get(g.key), s = w.said.get(g.key), at = placeOf(g), seen = s || (o && !o.h);
      if (l && (open(l) || !o || o.h || (o.ok === 0 && l.ok === 1))) return { k: g.key, n: g.n, p: l.p, ok: s && rejected(s, l.text) ? -2 : l.ok, text: l.text, at, ...remarks(s), ...(open(l) || l.ok === 2 || seen ? {} : { h: 1 }) };
      if (!o) return s ? { ...s, n: g.n, at } : null;   // the line that was read wrong, and the answer does not say anything about it
      const { h, ...rest } = o;
      return { ...rest, n: g.n, at, ...(h && !open(o) ? { h: 1 } : {}) };
    }).filter(Boolean);
    return { told, parts, lines };
  }

  // ---------- the pictures for the AI: the writing with a red number at every line, on the pale print where it stands on the print ----------
  // A picture shows a piece of the paper that is not much higher than 430 points, so that small signs stay readable.
  const HIGH = 430, most = () => Math.max(1, ai && ai.max || 4), DARK = 0.55;
  const listOf = z => z.list = z.list || Type.record(z.el).filter(x => x.t !== "text" || x.x < 540);      // what is printed there, to be drawn again, without the points at the edge
  function boxIn(z, el) { const a = z.el.getBoundingClientRect(), b = el.getBoundingClientRect(), k = a.width / z.el.offsetWidth || 1; return [(b.left - a.left) / k, (b.top - a.top) / k, (b.right - a.left) / k, (b.bottom - a.top) / k]; }      // the place of something printed in its zone
  function nearby(z, y0, y1) {                         // the piece of the printed text that is shown with something between y0 and y1 on it: all of it, or, if the text is long, what is near
    if (z.cut <= 500) return [z.y, z.y + z.cut];
    let a = y0 - 60, b = y1 + 60;
    for (const el of z.el.querySelectorAll("figure,.opt,p,tr,.d,pre,li")) { const [, t, , d] = boxIn(z, el); if (t < y1 + 60 && d > y0 - 60 && d - t < 400) { a = Math.min(a, t - 4); b = Math.max(b, d + 4); } }
    return [z.y + Math.max(0, a), z.y + Math.min(z.cut, b)];
  }
  function rowsOf(work) {                               // the lines of all parts, and what must be seen with each of them; heights on the paper
    return work.flatMap(({ u, lines, off = 0 }) => lines.map(g => {
      const y0 = g.box[1] + g.z.y, y1 = g.box[3] + g.z.y, on = g.box[1] < g.z.cut - 6, [a, b] = on ? nearby(g.z, g.box[1], g.box[3]) : [y0, y1];
      return { u, g, n: g.n + off, on, x0: g.box[0], x1: g.box[2], y0: on ? Math.min(a, y0) : y0, y1: on ? Math.max(b, y1) : y1 };
    })).sort((a, b) => a.y0 - b.y0);
  }
  function pack(rows, high) {                           // divides them into pictures, without a cut through a line
    const out = [];
    for (const r of rows) {
      const t = out.at(-1);
      if (t && (Math.max(t.y1, r.y1) - t.y0 <= high || r.y0 < t.y1 - 2)) { t.rows.push(r); t.y1 = Math.max(t.y1, r.y1); } else out.push({ rows: [r], y0: r.y0, y1: r.y1 });
    }
    return out;
  }
  function batch(e, units) {                            // the parts that fit into one request
    const room = Math.max(1, most() - 1);
    let n = units.length;
    while (n > 1 && pack(rowsOf(units.slice(0, n).map(u => ({ u, lines: linesOf(e, u) }))), HIGH).length > room) n--;
    return units.slice(0, n);
  }
  const range = list => list.length > 1 ? `lines ${Math.min(...list)} to ${Math.max(...list)}` : `line ${list[0]}`;
  async function pictures(e, work, re) {
    const alone = re && most() > 1 && work[0].lines.find(g => g.key === re.k);             // the line that was read wrong gets a picture of its own
    const zones = new Set(work.flatMap(w => w.u.zones)), q = work[0].u.q, max = most() - (alone ? 1 : 0), stem = e.zones.find(z => z.id === "q" + q.n), extra = [];
    const seen = [...new Set([stem, ...work.flatMap(w => w.u.zones.filter(z => z.part))])].filter(Boolean), notes = stem && !zones.has(stem) ? inkOn(e, stem) : [];      // notes on a figure above the parts, if these parts are checked one by one
    const figures = seen.flatMap(z => regions(z, z === stem ? notes : []).map(box => ({ list: listOf(z), box, ink: z === stem ? notes : [] })));
    if (figures.length) extra.push({ text: `the printed figures of the question${notes.length ? ", with the notes of the student on them" : ", without the work of the student"}`, make: () => board(figures) });
    const right = proof(work.flatMap(w => w.u.parts).flatMap(p => [p.answer, p.solution]).filter(s => Exam.figures(s).length));
    if (right.length) extra.push({ text: "the figures of the correct solution (only for you)", make: () => board(right) });
    const rows = rowsOf(work);
    let high = HIGH, shots = pack(rows, high);
    while (shots.length > Math.max(1, max - extra.length) && high < 4000) shots = pack(rows, high *= 1.5);
    shots.length = Math.min(shots.length, max);
    const out = shots.map(t => {
      const print = t.rows.some(r => r.on), [left, right] = sides(t.rows.filter(r => r.on).map(r => r.g.z)), x0 = Math.min(...t.rows.map(r => r.x0)) - 34, x1 = Math.max(...t.rows.map(r => r.x1)) + 14, names = [...new Set(t.rows.map(r => r.g.z.name))], box = print ? [Math.min(x0, left), t.y0 - 10, Math.max(x1, right), t.y1 + 10] : [x0, t.y0 - 10, Math.max(x1, x0 + 180), t.y1 + 10];
      return { text: `${print ? t.rows.every(r => r.on) ? "the printed text of" : "the paper at" : "the space below"} ${names.length > 2 ? names.slice(0, -1).join(", ") + " and " + names.at(-1) : names.join(" and ")}, ${range(t.rows.map(r => r.n))}`, make: () => photo(box, [...zones], (c, k) => {
        for (const r of t.rows) for (const s of r.g.strokes) Ink.draw(c, s, k, box[0], box[1] - s.d);
        for (const r of t.rows) bar(c, k, r.x0 - box[0], r.g.box[1] + r.g.z.y - box[1], r.g.box[3] + r.g.z.y - box[1], r.n);
      }) };
    }).concat(extra).slice(0, max);
    if (alone) out.push(closeUp(e, work[0].u, alone));
    return Promise.all(out.map(async s => ({ text: s.text, close: !!s.close, blob: await s.make() })));
  }
  function closeUp(e, u, g) {                           // one line alone and large. The writing around it is pale, and a mark on printed options comes with everything that is printed beside it
    const on = g.box[1] < g.z.cut - 6, [x0, y0, x1, y1] = g.box, side = Math.max(14, (130 - x1 + x0) / 2), high = Math.max(on ? 24 : 12, (44 - y1 + y0) / 2), [left, right] = onOption(g) ? sides([g.z]) : [x0, x1], mine = new Set(g.strokes.map(k => k.id));
    const box = [Math.min(left, x0 - side), y0 + g.z.y - high, Math.max(right, x1 + side), y1 + g.z.y + high];
    return { close: true, text: `line ${g.n} alone, enlarged and without its red number. Writing that belongs to other lines is pale`, make: () => photo(box, u.zones, (c, k) => {
      for (const own of [false, true]) for (const s of e.sheets) if (s.zone.q === u.q) for (const t of s.strokes) {
        const d = shift(s);
        if (mine.has(t.id) !== own || t.c === "q" || t.box[3] + d < box[1] || t.box[1] + d > box[3]) continue;
        c.globalAlpha = own ? 1 : 0.22;
        Ink.draw(c, t, k, box[0], box[1] - d);
      }
      c.globalAlpha = 1;
    }, { most: 6 }) };
  }
  const inkOn = (e, z) => z.page.strokes.filter(k => k.c !== "q");
  function regions(z, notes = []) {                     // the places of the figures in a printed text, wider if there is ink beside them; options with figures belong together
    const boxes = new Set([...z.el.querySelectorAll("figure,img.fig")].map(f => f.closest(".options,.table") || f.closest("figure") || f));
    return [...boxes].map(b => {
      const [x0, y0, x1, y1] = boxIn(z, b), near = notes.filter(k => k.box[3] > y0 - 4 && k.box[1] < y1 + 4).map(k => k.box);
      return [Math.min(x0, ...near.map(k => k[0])) - 6, y0 - 4, Math.max(x1, ...near.map(k => k[2])) + 6, y1 + 4];
    });
  }
  function proof(texts) {                               // the figures in a text that does not stand on the paper
    const root = $("proof");
    root.replaceChildren(...texts.map(t => Type.print(make("div", { className: "text" }), t)));
    const boxes = texts.length ? regions({ el: root }) : [], list = boxes.length ? Type.record(root) : [];
    root.replaceChildren();
    return boxes.map(box => ({ list, box, ink: [] }));
  }
  const sides = zones => zones.some(z => z.el.querySelector(".edge")) ? [0, W] : [48, 548];      // from where to where the print goes

  const canvasOf = (w, h, size, most = 2.7) => { const k = size || Math.min(most, Math.sqrt(1.15e6 / (w * h)), 1560 / Math.max(w, h)), c = make("canvas", { width: Math.round(w * k), height: Math.round(h * k) }), x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); return [c, x, k]; };
  function finish(paint, type = "image/png") {          // some browsers do not give back a picture with certain figures in it: then without them
    const take = plain => new Promise((ok, no) => { try { const c = paint(plain); c.toBlob(b => { if (!b) return no({ code: "image_rejected" }); Object.assign(b, { w: c.width, h: c.height }); ok(b); }, type, 0.85); } catch (x) { no(x); } });
    return take(false).catch(() => take(true));
  }
  const without = (list, plain) => plain ? list.filter(x => x.t !== "img") : list;
  function photo([x0, y0, x1, y1], zones, front, { dark = DARK, list = listOf, size, type, most } = {}) {      // a piece of the paper: the print of these zones is pale, and front draws the ink; most: so many pixels for one point, if the picture does not get too large
    const prints = zones.filter(z => z.y < y1 && z.y + z.cut > y0).map(z => [z, list(z)]), spaces = zones.filter(z => z.part && z.h && Type.STEP[z.part.paper] && z.y + z.cut < y1 && z.y + z.cut + z.h > y0).map(z => ({ paper: z.part.paper, from: z.y + z.cut, to: z.y + z.cut + z.h }));
    return finish(plain => {
      const [c, x, k] = canvasOf(x1 - x0, y1 - y0, size, most);
      for (const s of spaces) { const a = Math.max(s.from, y0), b = Math.min(s.to, y1); x.save(); x.translate(0, (s.from - y0) * k); Type.pattern(x, s.paper, k, x0, a - s.from, x1, b - s.from, 0, 0.8); x.restore(); }
      for (const [z, list] of prints) { x.save(); x.beginPath(); x.rect(0, (z.y - y0) * k, c.width, z.cut * k); x.clip(); Type.play(x, without(list, plain), k, x0, y0 - z.y, dark); x.restore(); }
      front(x, k);
      return c;
    }, type);
  }
  function board(list) {                                // pieces of print below each other, in full contrast
    const wide = Math.max(...list.map(p => p.box[2] - p.box[0])), tall = list.reduce((h, p) => h + p.box[3] - p.box[1] + 8, 0);
    return finish(plain => {
      const [c, x, k] = canvasOf(wide, tall);
      let y = 0;
      for (const p of list) {
        const [x0, y0, x1, y1] = p.box;
        x.save(); x.beginPath(); x.rect(0, y * k, (x1 - x0) * k, (y1 - y0) * k); x.clip();
        Type.play(x, without(p.list, plain), k, x0, y0 - y);
        for (const s of p.ink) Ink.draw(x, s, k, x0, y0 - y);
        x.restore();
        y += y1 - y0 + 8;
      }
      return c;
    });
  }
  function bar(x, k, left, top, bottom, text, color = "#e0231a") {      // a bar with a number on the left of a line
    const bx = (left - 7) * k, by = (top - 1) * k;
    x.fillStyle = color;
    x.font = `bold ${Math.round(10 * k)}px sans-serif`;
    x.textAlign = "right";
    x.fillRect(bx, by, Math.max(1.5, 1.1 * k), (bottom - top + 2) * k);
    x.fillText(text, bx - 2 * k, by + 8.5 * k);
  }
  function places(w) {                                  // where the lines stand, in words: under a part, on an option, on a blank
    const out = [], many = w.u.parts.length > 1, say = (list, text) => out.push(`${list.length > 1 ? `Lines ${list[0] + w.off} to ${list.at(-1) + w.off} stand` : `Line ${list[0] + w.off} stands`} ${text}.`);
    for (const z of w.u.zones) {
      const here = w.lines.filter(g => g.z === z), below = here.filter(g => !printed(g)).map(g => g.n), on = here.filter(printed);
      if (many && below.length) say(below, `in the space under ${z.name}`);
      if (many && on.length) say(on.map(g => g.n), z.part ? `on the printed text of ${z.name}` : "on the text above the first part");
      if (!z.part || !on.length) continue;
      const opts = [...z.el.querySelectorAll(".opt")].map(o => [o.dataset.key, boxIn(z, o)]), blanks = [...z.el.querySelectorAll(".text .blank")].map((b, i) => [i + 1, boxIn(z, b)]);
      for (const g of on) {
        const [x0, y0, x1, y1] = g.box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, o = z.part.kind === "choice" && opts.find(([, b]) => cx > b[0] - 30 && cx < b[2] && cy > b[1] && cy < b[3] && y1 - y0 < 2 * (b[3] - b[1]) + 12), at = z.part.kind === "blank" ? blanks.filter(([, b]) => Math.min(x1, b[2]) - Math.max(x0, b[0]) > 8 && b[3] > y0 - 4 && b[3] < y1 + 16).map(b => b[0]) : [];
        if (o) say([g.n], `at option ${o[0]}`);
        if (at.length && blanks.length > 1) say([g.n], at.length > 1 ? `on the blanks ${at.join(" and ")}` : `on blank ${at[0]}`);
      }
    }
    return out;
  }

  // ---------- the paper as A4 pages, as the student sees it: for the PDF, and as pictures for the agent in the chat ----------
  const TOP = 34, SHEETS = { b: "#1d3fae", t: "#1d8a50", x: "#d0342a", n: "#d0342a", a: "#9a1fb0", q: "#a86400" };
  function signsOn(c, z, k, y0) {                       // the ticks, waves and numbers on the paper
    c.save();
    c.scale(k, k);
    c.translate(0, z.y - y0);
    c.lineCap = c.lineJoin = "round";
    for (const s of z.marks.querySelectorAll("path,circle,text")) {
      const at = n => +s.getAttribute(n), name = s.getAttribute("class") || "", color = SHEETS[name] || (s.previousElementSibling && /^(n|a)$/.test(s.previousElementSibling.getAttribute("class")) ? "#fff" : "#8b867b");
      c.fillStyle = c.strokeStyle = color;
      if (s.localName === "path") { c.lineWidth = name === "t" ? 1.7 : 1.1; c.stroke(new Path2D(s.getAttribute("d"))); }
      else if (s.localName === "circle") { c.beginPath(); c.arc(at("cx"), at("cy"), at("r"), 0, 7); c.fill(); }
      else { c.font = `600 ${name === "q" ? 12 : color === "#fff" ? 7.5 : 7}px sans-serif`; c.textAlign = color === "#fff" || name === "q" ? "center" : "right"; c.fillText(s.textContent, at("x"), at("y")); }
    }
    c.restore();
  }
  const tallOf = x => x.t === "text" ? [x.y - 11, x.y + 4] : x.t === "path" || x.t === "line" ? x.cut ? [x.cut[1], x.cut[1] + x.cut[3]] : null : x.t === "area" && (x.b[3] > 40 || x.b[2] < 3) ? null : [x.b[1], x.b[1] + x.b[3]];      // from where to where something printed goes; long edges and backgrounds can be cut
  function footer(c, k, left, right) { c.fillStyle = "#77736a"; c.font = `${9 * k}px "Times New Roman",serif`; c.textAlign = "left"; c.fillText(left, 62 * k, 818 * k); c.textAlign = "right"; c.fillText(right, 538 * k, 818 * k); }
  function leaves(e, A) {                               // the paper of a question: [paint a page(size, type, number)]
    const prints = new Map(A.zones.map(z => [z, Type.record(z.el)])), ink = e.sheets.flatMap(s => s.zone.q === A.q ? s.strokes.map(x => ({ x, d: shift(s) })) : []), lines = A.units.flatMap(u => linesOf(e, u).map(g => ({ g, y0: g.box[1] + g.z.y, y1: g.box[3] + g.z.y, many: u.lines.length > 1, known: (e.D.u[u.id] || { lines: [] }).lines.some(l => l.k === g.key && !l.h) })));
    const blocks = [...prints].flatMap(([z, list]) => list.map(tallOf).filter(Boolean).map(([a, b]) => [a + z.y, b + z.y])).concat(lines.map(l => [l.y0 - 3, l.y1 + 3]), ink.filter(o => o.x.c === "q").map(o => [o.x.box[1] + o.d - 2, o.x.box[3] + o.d + 2]));
    const all = A.high - FOOT / 2, end = Math.min(all, Math.max(...blocks.map(b => b[1])) + 12);      // no page with nothing but empty space
    return Save.cuts(end, 790, 790 - TOP, blocks).map(([y0, y1], i, list) => {
      const top = i ? TOP : 0, from = y0 - top;
      if (i === list.length - 1) y1 = Math.min(all, y0 + 790 - top);
      return (size, type, number) => photo([0, from, W, from + Save.PAGE[1]], A.zones, (c, k) => {
        for (const o of ink) if (o.x.box[3] + o.d > y0 - 4 && o.x.box[1] + o.d < y1 + 4) Ink.draw(c, o.x, k, 0, from - o.d);
        for (const z of A.zones) signsOn(c, z, k, from);
        c.font = `600 ${7 * k}px sans-serif`;
        c.fillStyle = "#8b867b";
        c.textAlign = "right";
        for (const l of lines) if (l.many && !l.known && l.y0 >= y0 - 1 && l.y0 < y1) c.fillText(l.g.n, Math.max(10, l.g.box[0] - 6) * k, ((l.y0 + l.y1) / 2 + 2.5 - from) * k);      // a line that was not checked yet has its number, too
        c.fillStyle = "#fff";
        c.fillRect(0, 0, c.canvas.width, top * k);
        c.fillRect(0, (top + y1 - y0) * k, c.canvas.width, c.canvas.height);
        footer(c, k, `${e.c.course ? e.c.course + " · " : ""}${titleOf(e)}`, `${Type.say("question", A.q.n)}${number ? " · " + number : ""}`);
      }, { dark: 1, list: z => prints.get(z), size, type });
    });
  }
  function report(e) {                                  // what is known about every question, as a text: points, feedback, how the writing was read, the questions with their answers, the time
    const plain = s => String(s || "").replace(/\[\[(\d+)\]\]/g, "$1"), time = s => s < 60 ? "less than a minute" : `${Math.round(s / 60)} minute${Math.round(s / 60) === 1 ? "" : "s"}`, out = [];
    let sum = 0, any = false;
    for (const A of e.papers) {
      const rows = [], q = A.q;
      let got = 0, seen = false;
      for (const u of A.units) for (const p of u.parts) {
        const rec = e.D.u[u.id], x = rec && rec.parts[p.id], used = e.D.shown[p.id] || {}, read = rec ? own(u, p, rec).filter(l => l.text) : [], open = [used.hint && "hint", used.sol && "solution"].filter(Boolean);
        if (spoken(x)) { got += x.p; seen = true; }
        if (!spoken(x) && !open.length) continue;
        rows.push(`**${p.id === q.n ? "Your answer" : p.id}:** ${verdict(u, p, rec)[1]}${spoken(x) ? `, ${x.p} of ${p.points} points` : ""}${changed(e, u) && spoken(x) ? " (you have written more since this check)" : ""}. ${plain(x && spoken(x) ? x.say : "")}${open.length ? ` *Opened: ${open.join(" and ")}.*` : ""}`);
        if (read.length) rows.push(`How the AI has read it:\n\n${read.map(l => `- ${l.n}: ${rejected(l) ? (l.is ? `${plain(l.is)} (your words)` : "(read wrong)") : plain(l.text) + (l.ok === 0 ? " (wrong)" : l.ok === -2 ? " (not readable with certainty)" : "")}`).join("\n")}`);
      }
      for (const x of asksOf(e, q)) rows.push(`**You asked${x.u && x.u !== q.n ? ` at ${x.u}` : ""}:** ${plain(x.q) || "(not readable)"}\n\n${plain(x.a).split("\n").join("\n\n")}`);
      sum += got;
      any = any || seen;
      if (rows.length || e.D.secs[q.n] > 59) out.push(`#### Question ${q.n}${q.title ? ": " + q.title : ""}\n\n${seen ? `${got} of ${q.points} points` : `${q.points} points`}${e.D.secs[q.n] ? `, ${time(e.D.secs[q.n])}` : ""}\n\n${rows.join("\n\n")}`);
    }
    if (out.length) out.unshift(`#### Feedback\n\n${any ? `${sum} of ${e.x.points} points so far. ` : ""}${ai || e.D.ai ? "The feedback comes from an AI. It can be wrong." : ""}`);
    return out;
  }
  function reportPages(e) {
    const text = report(e), root = $("proof");
    if (!text.length) return [];
    root.replaceChildren(...text.map(t => Type.print(make("div", { className: "text" }), t)));
    const list = Type.record(root), high = root.offsetHeight, blocks = list.map(tallOf).filter(Boolean);
    root.replaceChildren();
    return Save.cuts(high, 790 - TOP, 790 - TOP, blocks).map(([y0, y1]) => (size, type, number) => finish(plain => {
      const [canvas, c, k] = canvasOf(...Save.PAGE, size);
      Type.play(c, without(list, plain), k, 0, y0 - TOP);
      c.fillStyle = "#fff";
      c.fillRect(0, 0, canvas.width, TOP * k);
      c.fillRect(0, (TOP + y1 - y0) * k, canvas.width, canvas.height);
      footer(c, k, `${e.c.course ? e.c.course + " · " : ""}${titleOf(e)}`, `Feedback${number ? " · page " + number : ""}`);
      return canvas;
    }, type));
  }
  $("pdf").onclick = async () => {
    const e = E, b = $("pdf");
    if (!e) return;
    b.disabled = true;
    b.textContent = "Preparing…";
    beat();
    try {
      const pages = [], add = async (list, name) => { for (const [i, paint] of list.entries()) { const blob = await paint(2.1, "image/jpeg", pages.length + 1); pages.push({ blob, w: blob.w, h: blob.h, marks: i ? [] : [name] }); await new Promise(r => setTimeout(r)); } };
      for (const A of e.papers) await add(leaves(e, A), `${Type.say("question", A.q.n)}${A.q.title ? ": " + A.q.title : ""}`);
      await add(reportPages(e), "Feedback");
      await Host.give(`${Host.slug([e.c.course, titleOf(e)].filter(Boolean).join(" ")) || "exam"}-${new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10)}.pdf`, await Save.pdf(pages, `${e.c.course ? e.c.course + ": " : ""}${titleOf(e)}`, Type.code(e.c.language)));
      shut();
    } catch (x) { if (!x || x.code !== "declined") { console.error(x && (x.stack || x.message || x.code) || x); toast("The PDF could not be made here."); } }
    b.disabled = false;
    b.textContent = "Save as PDF";
  };

  // ---------- with the local server, the agent in the chat can look at the work, too: pages that have changed go there as pictures, a while after the last change ----------
  const faceOf = (e, A) => { const ids = e.sheets.flatMap(s => s.zone.q === A.q ? s.strokes.map(k => k.id) : []).sort(); return ids.length ? Ink.key([...ids, ...A.units.map(u => String((e.D.u[u.id] || {}).t || 0)), ...A.zones.map(z => String(Math.round(z.h)))]) : ""; };
  let showTimer = 0;
  function showLater(e) { if (S.kind !== "server" || R.state !== "on") return; clearTimeout(showTimer); showTimer = setTimeout(showWork, 12000, e); }
  async function showWork(e) {
    if (E !== e || e.showing) return;                   // the next time that this exam is open
    if (line || !e.ready) return showLater(e);
    e.showing = true;
    try {
      for (const A of e.papers) {
        const face = faceOf(e, A), at = `${e.id}/question-${A.n}`;
        if (face === (e.D.pics[A.n] || "")) continue;
        const list = face ? leaves(e, A) : [];
        for (const [i, paint] of list.entries()) { await Host.post(`${at}-page-${i + 1}.jpg`, await paint(1.8, "image/jpeg", 0)); await new Promise(r => setTimeout(r, 30)); if (E !== e || line) throw { code: "later" }; }
        await Host.post(`${at}?of=${list.length}`);
        if (face) e.D.pics[A.n] = face; else delete e.D.pics[A.n];
        e.dirty = true;
        saveSoon(e);
      }
    } catch (x) { if (x && x.code === "later") showLater(e); else console.warn("pictures of the work:", x && (x.message || x.code) || x); }
    e.showing = false;
  }

  // ---------- "give me a hint" without a check ----------
  async function askHint(e, u, p) {
    const rec = e.D.u[u.id], own = rec ? rec.lines.filter(l => u.parts.length === 1 || !l.p || l.p === p.id).map(l => rejected(l) ? l.is || "" : l.text).filter(Boolean).join("\n") : "";
    const text = await ai.ask(Coach.hint(e.c, u.q, p, own), {});
    works(e);
    intro();
    return Coach.tidy(text.trim());
  }

  // ---------------------------------------------------------------- questions to the AI, written by hand
  // Violet ink is a question, not work: the checks do not see it. It goes to the AI a moment after the last word, together with the paper around it.
  // An answer covers the violet strokes from its time "from" to its time "to"; newer ones are a new question.
  // A question in normal ink is found by the checks (a line with ok: 2) and answered here, too; its answer has the keys of these lines in "k".
  const KEEP = 20, TIP = "Write your question anywhere on the page, for example “why is this wrong?”. The answer comes here when you stop writing.";
  const when = k => parseInt(k.id, 36), asksOf = (e, q) => e.D.asks[q.n] || [];
  const hull = boxes => around(boxes.flatMap(b => [[b[0], b[1]], [b[2], b[3]]]));
  const answered = (e, A) => Math.max(0, ...asksOf(e, A.q).map(x => x.to || 0), ...A.units.map(u => (e.D.over[u.id] || {}).to || 0));
  function fresh(e, A) {                                // the violet strokes without an answer: [sheet, stroke]
    const to = answered(e, A);
    return e.sheets.flatMap(s => s.zone.q === A.q ? s.strokes.filter(k => k.c === "q" && when(k) > to).map(k => [s, k]) : []);
  }
  const inZone = (s, k) => { const d = startOf(s); return [s.zone, [k.box[0], k.box[1] + d, k.box[2], k.box[3] + d]]; };
  const spots = list => [...new Set(list.map(x => x[0]))].map(z => [z, hull(list.filter(x => x[0] === z).map(x => x[1]))]).sort((a, b) => a[0].y - b[0].y);      // from pairs [zone, box]: one box for each zone, from top to bottom
  function violet(e, u) {                               // the violet questions in a part: the answer (null: none yet) and their places
    const A = { q: u.q, units: e.units.filter(v => v.q === u.q) }, list = asksOf(e, u.q).filter(x => x.to), to = answered(e, A), out = new Map();
    for (const s of e.sheets) if (s.zone.q === u.q) for (const k of s.strokes) if (k.c === "q" && home(s) === u) {
      const t = when(k), x = t > to ? null : list.find(x => t >= x.from && t <= x.to);
      if (x === undefined) continue;                    // a very old question, its answer is only in the history
      if (!out.has(x)) out.set(x, []);
      out.get(x).push(inZone(s, k));
    }
    for (const [x, all] of out) out.set(x, spots(all));
    return out;
  }

  async function question(e, A, sure, found, redo) {    // sure: the student says that the question is finished; found: { u, lines } of a question in normal ink; redo: it was read wrong (see reread)
    const a = A.ask, q = A.q;
    clearTimeout(a.timer);
    a.timer = 0;
    if (a.ctl) { if (found) a.later = found; return; }
    const mine = redo ? redo.ink : fresh(e, A), own = found ? found.lines.flatMap(g => g.strokes) : mine.map(x => x[1]);
    let again = null;
    if (own.length && ((!e.ready && !e.slow) || aiState === "wait" || (!allowed() && !sure))) return state();      // it goes out later: the saved work is not here yet, or you have not turned on the AI
    if (!own.length || !ai || aiState === "no") { a.mine = false; return state(); }
    const times = own.map(when), ctl = a.ctl = new AbortController(), most = list => { const n = new Map(); for (const x of list) n.set(x, (n.get(x) || 0) + 1); return [...n].sort((x, y) => y[1] - x[1])[0][0]; };
    const u = found ? found.u : most(mine.map(x => home(x[0]))), z = most(found ? found.lines.map(g => g.z) : mine.filter(x => home(x[0]) === u).map(x => x[0].zone));      // the part, and the zone, where most of it stands
    Object.assign(a, { u, redo, live: null, wait: false, error: "", since: Date.now() });
    if (P.folded && narrow.matches) { P.folded = false; small(); }
    if (q.n === now) $("notes").scrollTop = 0;
    asking();
    if (redo) asked();
    state();
    try {
      const shots = await views(e, A, u, new Set(own.map(k => k.id))), place = u.id === q.n ? "question " + q.n : "part " + u.id;
      const read = x => { const at = new Map(linesOf(e, x).map(g => [g.key, g.n])), r = e.D.u[x.id]; return (r ? r.lines : []).filter(l => at.has(l.k) && l.ok !== 2).map(l => ({ n: at.get(l.k), ok: l.ok, text: l.text, no: rejected(l), is: l.is })); };
      const text = await ai.ask(Coach.question(e.c, q, {
        place, shots: shots.map(s => s.text), under: z.part && u.zones.length > 1 ? z.name : "", seen: q.parts.filter(p => (e.D.shown[p.id] || {}).sol).map(p => p.id), here: read(u),
        rest: A.units.filter(x => x !== u).map(x => ({ id: x.id, lines: read(x) })).filter(x => x.lines.length), old: asksOf(e, q).filter(x => !redo || x.t !== redo.x.t).slice(-4), sure: sure || !!found, redo,
        told: A.units.flatMap(v => v.parts.map(p => ({ id: p.id, x: (e.D.u[v.id] || { parts: {} }).parts[p.id] }))).filter(y => spoken(y.x) && y.x.say).map(y => ({ id: y.id, say: y.x.say }))
      }), {
        images: shots.map(s => s.blob), signal: ctl.signal, fresh: true,
        onText: t => { const r = Coach.reply(t, true); if (a.ctl !== ctl || !r.a) return; const first = !a.live; a.live = r; if (E === e && q.n === now) { asking(); if (first) state(); } }
      });
      if (ctl.signal.aborted) throw { code: "cancelled" };
      const r = Coach.reply(text);
      works(e);
      if (r.wait) Object.assign(a, sure || found ? { error: "unclear", mine: false } : { wait: true, mine: false });
      else if (!r.a) throw { code: "unreadable" };
      else {
        const t = Math.max(Date.now(), ...asksOf(e, q).map(x => x.t + 1)), at = {};      // after all others, also if the clock of this device is behind
        for (const m of r.a.matchAll(/\[\[(\d+)\]\]/g)) { const g = linesOf(e, u).find(g => g.n === +m[1]); if (g) at[g.n] = g.key; }      // the link leads to this line, also if its number changes later
        const x = { t, u: u.id, from: Math.min(...times), ...(found ? { k: found.lines.map(g => g.key).join(" ") } : { to: Math.max(...times) }), q: r.q, a: r.a, at, ...(redo ? { no: redo.no, ...(redo.is ? { is: redo.is } : {}), of: [...(redo.x.of || []), redo.x.t] } : {}) };      // of: the answers whose place it takes
        e.D.asks[q.n] = asksOf(e, q).filter(y => !redo || y.t !== redo.x.t).concat(x).slice(-KEEP);
        again = r.again && linesOf(e, u).find(g => g.n === r.again);
        shortenAsks(e.D);
        unfolded.clear();                               // only the newest answer is open
        e.dirty = true;
        saveSoon(e);
        log(e, u, { t, by: "ask", q: r.q, a: r.a });
        if (tool === "ask" && !line && !fresh(e, A).length) pick("pen");      // the next stroke is work again
        if (E === e && q.n !== now) tab(q.n).classList.add("news");
      }
    } catch (x) {
      const code = failed(x);
      if (code !== "cancelled") Object.assign(a, { error: code, mine: false });
    }
    Object.assign(a, { ctl: null, live: null, redo: null });
    intro();
    if (E !== e) return;
    const l = again && e.D.u[u.id] && e.D.u[u.id].lines.find(l => l.k === again.key);
    if (l) misread(e, u, u.parts.find(p => p.id === l.p) || u.parts[0], l.k, asksOf(e, q).at(-1).q);      // the question was about a line that the last check has read wrong
    marks(e, u);
    asking();
    asked();
    state();
    const next = a.later;
    a.later = null;
    if (next) question(e, A, true, next); else resume();                    // there can be new violet strokes
  }

  function reread(e, q, x, is) {                        // "You read it wrong" at a question by hand: the same strokes go out again, and the new answer takes the place of the old one
    const A = paperOf(e, q.n), u = e.units.find(u => u.id === x.u) || A.units[0], lines = x.k ? linesOf(e, u).filter(g => x.k.split(" ").includes(g.key)) : [];
    const ink = x.k ? [] : e.sheets.flatMap(s => s.zone.q === q ? s.strokes.filter(k => k.c === "q" && when(k) >= x.from && when(k) <= x.to).map(k => [s, k]) : []);
    if (!lines.length && !ink.length) return toast("This question is not on the page any more.");
    if (A.ask.ctl) return toast("Another question is on its way. Try again in a moment.");
    log(e, u, { t: Date.now(), by: "wrong", q: x.q, ...(is ? { is } : {}) });
    question(e, A, true, lines.length ? { u, lines } : undefined, { x, ink, is, no: [...(x.no || []), x.q].slice(-4) });
  }

  // ---------- the pictures for a question: the paper around it, as the student sees it ----------
  async function views(e, A, u, ids) {
    const max = most(), ink = e.sheets.flatMap(s => s.zone.q === A.q ? s.strokes.map(k => { const d = shift(s), me = ids.has(k.id); return { k: me ? { ...k, c: "q" } : k, d, me, z: s.zone, work: k.c !== "q" && !me && unitOf(s) === u, box: [k.box[0], k.box[1] + d, k.box[2], k.box[3] + d] }; }) : []);
    const mine = ink.filter(o => o.me), me = hull(mine.map(o => o.box)), lines = linesOf(e, u).filter(g => !g.strokes.some(k => ids.has(k.id)));
    const rows = rowsOf([{ u, lines }]), numbers = lines.map(g => ({ n: g.n, x: g.box[0], y0: g.box[1] + g.z.y, y1: g.box[3] + g.z.y })), at = new Set(mine.map(o => o.z));
    for (const [z, b] of spots(mine.map(o => [o.z, o.box]))) rows.push({ x0: b[0], x1: b[2], y0: b[1], y1: b[3], me: true });
    for (const z of new Set([...at, ...(u.parts.length === 1 ? u.zones.filter(z => z.part) : [])])) if (z.id !== "top") { const y = clamp(me[1] - z.y, 0, Math.max(0, z.cut - 40)), [a, b] = nearby(z, y, clamp(me[3] - z.y, y, z.cut)); rows.push({ x0: 62, x1: 534, y0: a, y1: b }); }      // the printed text of the part where the question stands
    rows.sort((a, b) => a.y0 - b.y0);
    const stem = e.zones.find(z => z.id === "q" + A.q.n), figures = [...new Set([stem, ...u.zones, ...at])].filter(Boolean).flatMap(z => regions(z).map(box => ({ list: listOf(z), box, ink: [] })));
    const room = Math.max(1, max - (figures.length ? 1 : 0)), far = t => Math.max(0, t.y0 - me[3], me[1] - t.y1);
    let high = HIGH, tiles = pack(rows, high);
    while (tiles.length > room && high < 640) tiles = pack(rows, high *= 1.25);
    if (tiles.length > room) tiles = tiles.sort((s, t) => far(s) - far(t)).slice(0, room).sort((s, t) => s.y0 - t.y0);      // the ones around the question
    const zones = e.zones.filter(z => z.q === A.q), [left, right] = sides([...at, ...u.zones]), x0 = Math.min(left, ...ink.filter(o => o.me || o.work).map(o => o.box[0] - 34)), x1 = Math.max(right, ...ink.filter(o => o.me || o.work).map(o => o.box[2] + 14));
    const out = tiles.map((t, i) => { const y0 = t.y0 - 10, y1 = t.y1 + 10; return { text: tiles.length > 1 ? `the paper at ${nameOf(u)}, piece ${i + 1} of ${tiles.length} from top to bottom` : `the paper at ${nameOf(u)}`, make: () => photo([x0, y0, x1, y1], zones, (x, k) => {
      for (const o of ink) if (o.box[3] > y0 - 4 && o.box[1] < y1 + 4) { x.globalAlpha = o.k.c === "q" && !o.me ? 0.3 : 1; Ink.draw(x, o.k, k, x0, y0 - o.d); }
      x.globalAlpha = 1;
      for (const r of numbers) if (r.y1 > y0 && r.y0 < y1) bar(x, k, r.x - x0, r.y0 - y0, r.y1 - y0, r.n);
      for (const [, b] of spots(mine.map(o => [o.z, o.box]))) if (b[3] > y0 && b[1] < y1) bar(x, k, b[0] - x0, b[1] - y0, b[3] - y0, "?", Ink.COLOR.q);
    }) }; });
    if (figures.length && out.length < max) out.push({ text: "the printed figures of the question, without handwriting", make: () => board(figures) });
    return Promise.all(out.map(async s => ({ text: s.text, blob: await s.make() })));
  }

  // ---------- the questions and answers in the notes ----------
  const unfolded = new Map();                           // the answers that you have opened or closed
  const link = (e, u, keys) => n => make("button", { className: "ref", textContent: n, title: "Show this line on the paper", onclick: () => showLine(e, u, n, keys && (keys[n] || "")) });      // a line of the student
  function card(e, q, x, live) {
    const u = live ? null : e.units.find(u => u.id === x.u) || paperOf(e, q.n).units[0], body = make("div", { className: "say" }), title = make("span");
    const el = make("details", { className: "asked" }, make("summary", { onclick: () => unfolded.set(x.t, !el.open) }, make("i", { textContent: "?" }), title), body);
    if (x.q) Type.rich(title, x.q); else title.textContent = "Your question";
    const fill = () => {
      if (body.childElementCount) return;
      for (const part of x.a.split("\n")) Type.rich(body.appendChild(make("p")), part, { link: u ? link(e, u, x.at || {}) : n => String(n) });
      if (live) return;
      const wrong = make("button", { textContent: "You read it wrong", onclick: () => { if (!x.no) reread(e, q, x); else if (body.lastChild.matches(".box")) body.lastChild.remove(); else body.append(words("What does your question say?", is => reread(e, q, x, is))); } });      // the second time it asks for the words
      body.append(make("div", { className: "acts" }, make("button", { textContent: "Ask more", onclick: () => pick("ask") }), make("button", { textContent: "Show on page", onclick: () => showAsk(e, u, x) }), aiState === "on" ? wrong : null));
    };
    el.open = live || (unfolded.has(x.t) ? unfolded.get(x.t) : x === asksOf(e, q).at(-1) && Date.now() - x.t < 120000);
    if (el.open) fill();
    if (!live) el.ontoggle = () => { if (el.open) { fill(); tame(body); } };
    return el;
  }
  function words(label, go) {                           // a field for what the student has written by hand; it can stay empty
    const i = make("input", { type: "text", maxLength: 200, autocomplete: "off", enterKeyHint: "send", onkeydown: ev => { if (ev.key === "Enter" && !ev.isComposing) send(); } }), send = () => go(i.value.replace(/\s+/g, " ").trim());
    return make("div", { className: "box words" }, make("label", {}, label, i), make("button", { textContent: "Read it again", onclick: send }), make("p", { textContent: "Or write it again on the page." }));
  }
  function asking() {                                   // the question that is on its way, or how it works
    if (!E) return;
    const A = paperOf(E, now), a = A.ask, box = $("asking");
    box.setAttribute("aria-busy", !!a.ctl);
    box.replaceChildren(...(a.ctl && a.live ? [card(E, A.q, a.live, true)] : tool === "ask" && !a.ctl ? [make("p", { className: "tip", textContent: TIP })] : []));
    tame(box);
  }
  function asked() {                                    // the answered questions, the newest first
    if (!E) return;
    const { q, ask: { redo } } = paperOf(E, now), cards = asksOf(E, q).filter(x => !redo || x.t !== redo.x.t).map(x => card(E, q, x)).reverse(), older = cards.splice(2);
    $("asked").replaceChildren(...cards, ...(older.length ? [make("details", { className: "older" }, make("summary", { textContent: older.length > 1 ? `${older.length} earlier questions` : "1 earlier question" }), ...older)] : []));
    tame($("asked"));
  }
  function showAsk(e, u, x) {
    const at = x.k ? spots(linesOf(e, u).filter(g => x.k.split(" ").includes(g.key)).map(g => [g.z, g.box])) : violet(e, u).get(x) || [];
    if (at.length) flash(e, at); else toast("This question is not on the page any more.");
  }

  // ---------------------------------------------------------------- the notes beside the paper
  const view = {};                                      // the blocks of the parts that are shown now
  const tab = n => $("tabs").querySelector(`[data-q="${CSS.escape(n)}"]`);
  const TICK = "M5 12.5l4.6 4.8L19 6.8", CROSS = "M6.5 6.5l11 11 M17.5 6.5l-11 11", HALF = "M5 13.5c3-5 5-5 7-1.5s4 3.5 7-1.5";
  const own = (u, p, rec) => rec.lines.filter(l => !l.h && (u.parts.length === 1 || l.p === p.id));
  function verdict(u, p, rec) {
    const x = rec && rec.parts[p.id];
    if (!x || x.s === "empty") return ["", "Not started", ""];
    if (x.s === "wait") return ["", "Started", ""];
    if (x.s === "done" && x.p >= p.points) return ["right", "Right", TICK];
    const bad = own(u, p, rec).find(l => l.ok === 0);
    if (x.s === "done" && x.p > 0) return ["partly", bad ? `Partly right, look at line ${bad.n}` : "Partly right", HALF];
    if (x.s === "done") return ["wrong", bad && p.kind !== "choice" ? `Look at line ${bad.n}` : "Not right yet", CROSS];
    if (bad) return ["wrong", `Look at line ${bad.n}`, CROSS];
    return own(u, p, rec).some(l => l.ok === 1) ? ["sofar", "Right so far, not complete", HALF] : ["", "Started", ""];
  }
  function show(n, always) {                            // the notes of one question
    if (!E || (n === now && !always)) return;
    if (n !== now || !last) beat();                     // drawing the same notes again is not an action
    now = E.D.at = n;
    $("title").textContent = "Question " + n;
    for (const k in view) delete view[k];
    $("parts").replaceChildren(...E.units.filter(u => u.q.n === n).flatMap(u => u.parts.map(p => block(E, u, p))));
    for (const b of $("tabs").children) { const me = b.dataset.q === n; b.setAttribute("aria-current", me); if (me) { b.classList.remove("news"); const t = $("tabs"), x = b.offsetLeft - t.offsetLeft; if (x < t.scrollLeft || x + b.offsetWidth > t.scrollLeft + t.clientWidth) t.scrollLeft = x - t.clientWidth / 2; } }
    for (const k in view) tame(view[k].say);
    wide();
    points(E);
    asking();
    asked();
    state();
    $("notes").scrollTop = 0;
  }
  function block(e, u, p) {
    const v = view[p.id] = { u, p }, whole = p.id === u.q.n;
    v.el = make("article", { className: "part", id: "part-" + p.id.replace(".", "-") },
      v.head = make("header", {}, make("h3", {}, make("span", { className: "vh", textContent: `${e.x.title}, ${whole ? "question " + p.id + ", " : "part "}` }), whole ? "Your answer" : p.id), " ", v.verdict = make("span", { className: "verdict" }), " ", v.pts = make("span", { className: "pts" })),
      v.say = make("div", { className: "say", hidden: true }),
      make("div", { className: "acts" }, v.hint = make("button", { textContent: "Hint", onclick: () => hint(e, v) }), v.sol = make("button", { textContent: "Solution", onclick: () => solution(e, v) }), v.ask = make("button", { textContent: "Ask in chat", onclick: () => ask(v) }), v.wrong = make("button", { textContent: "You read it wrong", onclick: () => lineList(e, v) })),
      v.lineBox = make("div", { className: "box lines", hidden: true }), v.hintBox = make("div", { className: "box", hidden: true }), v.solBox = make("div", { className: "box sol", hidden: true }));
    for (const b of [v.say, v.hintBox, v.solBox]) b.lang = Type.code(e.c.language);
    for (const b of [v.hint, v.sol, v.wrong]) b.setAttribute("aria-expanded", false);
    fill(e, v);
    return v.el;
  }
  function fill(e, v) {                                 // verdict and text of one part
    const { u, p } = v, rec = e.D.u[u.id], x = rec && rec.parts[p.id], [name, text, path] = verdict(u, p, rec);
    v.el.className = "part " + name;
    v.verdict.replaceChildren(...(path ? [icon(path)] : []), text);
    v.pts.textContent = spoken(x) ? `${x.p} of ${p.points}` : p.points === 1 ? "1 point" : `${p.points} points`;
    v.say.replaceChildren();
    const last = rec && rec.re || {}, one = u.parts.length === 1;      // last: the line that was read again last
    if (spoken(x)) {
      if (x.say) Type.rich(v.say.appendChild(make("p")), x.say, { link: link(e, u) });
      for (const l of own(u, p, rec).filter(l => l.ok === 0 && l.text && l.k !== last.k).slice(0, 2)) Type.rich(v.say.appendChild(make("p", { className: "read" }, `Line ${l.n} was read as: `)).appendChild(make("span")), l.text);      // so that a misreading is easy to notice
    }
    if (rec && !u.busy) for (const g of linesOf(e, u)) {
      const l = rec.lines.find(l => l.k === g.key);
      if (!l || l.h || (l.k === last.k ? last.p !== p.id : !rejected(l) || !(one || l.p === p.id))) continue;
      const row = v.say.appendChild(make("p", { className: "read" }));
      if (l.ok !== -2) { row.append(`Line ${g.n} is now read as: `); Type.rich(row.appendChild(make("span")), l.text); }
      else row.append(`Line ${g.n} is still unclear. Write it again, or `, make("button", { className: "ref", textContent: "say what it says", onclick: () => lineList(e, v, l.k) }), ".");
    }
    v.say.hidden = !v.say.childElementCount;
    if (v.el.isConnected) tame(v.say);
    const asked = e.D.hints[p.id], h = x && x.hint || (asked && asked.sig === sigOf(e, u) ? asked.text : "") || p.hint;      // from the last feedback, the answer to an earlier click, or from the exam file
    if (name === "right" || (h && h !== v.tip)) fold(v.hint, v.hintBox);                  // a new hint stays hidden until you ask for it
    v.tip = h;
    v.hint.hidden = name === "right" || (!h && !["on", "wait"].includes(aiState));
    v.ask.hidden = !talk;
    wrongs();
  }
  function wrongs() {                                   // "You read it wrong" is there as soon as a line on the paper has a reading
    for (const v of Object.values(view)) {
      v.wrong.hidden = aiState !== "on" || !readings(E, v.u, v.p).length;
      if (!v.lineBox.hidden && (v.wrong.hidden || v.lineAt !== E.D.u[v.u.id].t) && !v.lineBox.contains(document.activeElement)) fold(v.wrong, v.lineBox);      // the list is old
    }
  }
  function lineList(e, v, key) {                        // "You read it wrong": the lines of this part as they were read. key: this line, and the field for its words
    if (!v.lineBox.hidden && !key) return fold(v.wrong, v.lineBox);
    const { u, p } = v, rec = e.D.u[u.id], field = (g, l) => words(`What does line ${g.n} say?`, says => { fold(v.wrong, v.lineBox); misread(e, u, p, l.k, says); });
    const all = readings(e, u, p), bad = ([, l]) => l.ok === 0 || l.ok === -2;
    const rows = (key ? all.filter(([, l]) => l.k === key) : [...all.filter(bad), ...all.filter(x => !bad(x))]).map(([g, l]) => {      // what was called wrong or unclear comes first
      if (key) return field(g, l);
      const b = make("button", { className: "line", onclick: () => { if (l.no) return b.replaceWith(field(g, l)); fold(v.wrong, v.lineBox); misread(e, u, p, l.k); } }, make("b", { textContent: g.n })), text = b.appendChild(make("span"));      // the second time it asks for the words
      if (l.text && !rejected(l)) Type.rich(text, l.text); else text.textContent = "unclear";
      return b;
    });
    if (!rows.length) return toast("This line has changed since the check. Press Check now.");
    v.lineAt = rec.t;
    v.lineBox.replaceChildren(...(key ? [] : [make("b", { textContent: rows.length > 1 ? "Tap the line that was read wrong" : "Tap the line, and it is read again" })]), ...rows);
    v.lineBox.hidden = false;
    v.wrong.setAttribute("aria-expanded", true);
    tame(v.lineBox);
    reveal(v);
  }
  const fold = (b, box) => { b.setAttribute("aria-expanded", false); box.hidden = true; };
  async function hint(e, v) {
    if (!v.hintBox.hidden) return fold(v.hint, v.hintBox);
    let text = v.tip;
    const over = e.D.over[v.u.id];
    if (!text) {
      if (!ai) return toast("Hints are not available yet. Try again in a moment.");
      v.hint.disabled = true;
      v.hint.textContent = "Thinking…";
      try { const sig = sigOf(e, v.u), got = await askHint(e, v.u, v.p); if (e.D.over[v.u.id] === over) { v.tip = text = got; e.D.hints[v.p.id] = { t: Date.now(), text, sig }; e.dirty = true; saveSoon(e); } }      // not if the part was cleared in the meantime
      catch (x) { const code = failed(x); intro(); state(); toast(message(code)); }
      v.hint.disabled = false;
      v.hint.textContent = "Hint";
      if (!text) return;
    }
    v.hintBox.replaceChildren(make("b", { textContent: "Hint" }));
    if (text === v.p.hint) Type.print(v.hintBox, text); else Type.rich(v.hintBox.appendChild(make("span")), text, { link: link(e, v.u) });
    v.hintBox.hidden = false;
    v.hint.setAttribute("aria-expanded", true);
    tame(v.hintBox);
    reveal(v);
    opens(e, v.p.id, "hint");
  }
  function solution(e, v) {
    if (!v.solBox.hidden) { fold(v.sol, v.solBox); return wide(); }
    if (!v.solBox.childElementCount) {
      v.solBox.append(make("b", { textContent: v.p.id === v.u.q.n ? "Solution" : "Solution of " + v.p.id }));
      if (v.p.answer) Type.print(v.solBox.appendChild(make("div", { className: "answer" })), v.p.answer);
      Type.print(v.solBox.appendChild(make("div")), v.p.solution);
    }
    v.solBox.hidden = false;
    v.sol.setAttribute("aria-expanded", true);
    wide();
    tame(v.solBox);
    reveal(v);
    opens(e, v.p.id, "sol");
  }
  function wide() { document.body.classList.toggle("wide", Object.values(view).some(v => !v.solBox.hidden)); }      // a solution needs more room than the feedback
  function tame(box) {                                  // a formula that is too wide becomes a little smaller; if that is not enough, it scrolls
    for (const m of box.querySelectorAll(".d")) { m.style.fontSize = ""; if (m.scrollWidth > m.clientWidth + 1) m.style.fontSize = Math.max(0.75, m.clientWidth / m.scrollWidth * 0.97) + "em"; }
    const right = box.getBoundingClientRect().right;
    for (const m of box.querySelectorAll(".katex")) if (!m.closest(".d") && [...m.querySelectorAll(".base")].some(b => b.getBoundingClientRect().right > right + 1)) m.classList.add("long");
  }
  function reveal(v) {                                  // brings a part into view, below the title of the notes
    const n = $("notes"), r = v.el.getBoundingClientRect(), b = n.getBoundingClientRect(), top = b.top + $("head").offsetHeight;
    if (r.top < top || r.bottom > b.bottom) n.scrollTop += r.top - top - 4;
  }
  function opens(e, id, what) {                         // remembers when a hint or a solution was opened for the first time
    const x = e.D.shown[id] = { ...e.D.shown[id] };
    if (x[what]) return;
    x[what] = Date.now();
    e.dirty = true;
    saveSoon(e);
    clearable();
  }
  async function ask(v) {                               // a comment on this part goes to the chat
    const r = document.createRange();
    r.setStart(v.head, 0);
    r.setEndAfter(v.say.hidden ? v.head.lastChild : v.say.lastChild);
    try { const x = await talk.openComposer({ range: r }); if (!x.opened) toast("Press Ask in chat once more."); }
    catch { talk = null; Object.values(view).forEach(o => { o.ask.hidden = true; }); toast("Comments are not available here."); }
  }

  const MESSAGE = {
    rate_limited: "Too many checks in a short time. Your writing is safe. Press Check now a little later.",
    usage_limit: "The usage limit of your AI is reached for now. Your writing is safe. Press Check now later.",
    session_expired: "You are signed out. Sign in again and reload the page.",
    not_granted: "Feedback is off, because this page was not allowed to use the AI. Reload the page to be asked again.",
    unreadable: "The answer came in a form that this page cannot read. Press Check now to try again.",
    unclear: "The AI could not find a finished question there. Write a little more, or press Check now.",
    wrong_key: "The AI service does not accept the key or the sign-in. Check the connection, then press Check now.",
    no_model: "The AI service does not know this model. Check the connection, then press Check now.",
    no_images: "This AI model cannot read pictures, so it cannot read handwriting. Connect one that can.",
    too_large: "The pictures were too large for this AI service. Press Check now to try again.",
    refused: "The AI did not want to answer this. Press Check now to try again.",
    timeout: "The AI needed too long. Press Check now to try again.",
    nobody: "Nobody answers in the chat now. Ask your agent to wait for work, then press Check now.",
    offline: "The AI service cannot be reached. Check the internet connection, then press Check now.",
    unavailable: "The program on the computer does not answer. Your writing stays in this browser. Start it again, then press Check now.",
    other: "The feedback did not arrive. Press Check now to try again."
  };
  const message = code => MESSAGE[code] || MESSAGE.other;
  const clock = t => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const RULE = "Feedback comes when a good part is done, or if something is clearly wrong.";
  function state() {                                    // one short line: what happens with this question now
    if (!E) return;
    const e = E, A = paperOf(e, now), us = A.units, full = us.filter(u => written(e, u)), hand = us.some(u => u.busy && u.byHand), look = us.some(u => u.busy), bad = us.find(u => u.error), wait = !e.ready && !e.slow, s = $("state");
    clearable();
    wrongs();
    const a = A.ask, open = !a.ctl && !wait && fresh(e, A).length > 0;      // a question by hand
    let text = "", red = false;
    if (a.ctl) text = a.live ? "Answering your question" : "Reading your question";
    else if (hand) { const x = us.find(u => u.busy && u.re); text = x ? `Reading line ${x.re} again` : "Checking"; }
    else if (wait) text = "Opening your saved work";
    else if (aiState === "off") text = full.length ? "Your writing is saved. There is no feedback without an AI, but the solutions are here." : "Write on the page with your pen.";
    else if (aiState === "no") { text = MESSAGE.not_granted; red = true; }
    else if (a.error) { text = (MESSAGE[a.error] || "The answer to your question did not arrive. Press Check now to try again.").replace("Your writing", "Your question"); if (open) text = text.replace("Check now", "Ask now"); red = true; }
    else if (open) text = ai && !allowed() ? "Turn on feedback, or press Ask now." : a.mine ? "Your question goes out when you stop writing." : a.wait ? "Your question looks unfinished. Go on writing, or press Ask now." : "Your question has no answer yet. Press Ask now.";
    else if (look) text = "Reading your work";
    else if (bad) { text = message(bad.error); red = true; }
    else if (ai && !allowed()) text = full.length ? "Turn on feedback, or press Check now." : "Write on the page with your pen.";
    else if (!full.length) text = auto() ? "Write on the page. " + RULE : "Write on the page, then press Check now.";
    else if (full.some(u => changed(e, u))) text = auto() && aiState !== "tired" && !full.some(tried) ? RULE : "Press Check now for feedback.";
    else if (!full.some(u => Object.values(e.D.u[u.id].parts).some(spoken))) text = "Nothing to say yet. Keep going, or press Check now.";
    else text = "Checked at " + clock(Math.max(...full.map(u => e.D.u[u.id].t)));
    if (s.textContent !== text) s.textContent = text;
    s.classList.toggle("dots", !!a.ctl || hand || (look && !open) || wait);
    s.classList.toggle("bad", red);
    $("check").textContent = a.ctl || hand ? "Stop" : open ? "Ask now" : "Check now";
    $("check").hidden = aiState === "off";
    $("check").disabled = !a.ctl && !hand && ((!full.length && !open) || !ai || aiState === "off" || aiState === "no");
  }
  $("check").onclick = () => {
    const e = E, A = paperOf(e, now), us = A.units, hand = us.filter(u => u.busy && u.byHand), full = us.filter(u => written(e, u)), open = full.filter(u => changed(e, u) || quiet(e, u));
    beat();
    if (A.ask.ctl) { if (Date.now() - A.ask.since > 800) { A.ask.mine = false; A.ask.ctl.abort(); } return; }      // not if "Ask now" has turned into "Stop" just before the click
    if (hand.length) return hand.forEach(u => u.ctl && u.ctl.abort());
    if (fresh(e, A).length) return question(e, A, true);
    const silent = new Set(us.filter(u => u.busy).map(u => u.ctl));
    if (full.length) check(e, open.length ? open : full, true);
    for (const c of silent) c.abort();                  // the silent look is not needed any more
  };
  function refresh(e, u) {                              // after a check, or after news from another device
    if (E !== e) return;
    const focus = u.focus;                              // the part that got feedback just now
    u.focus = "";
    marks(e, u);
    points(e);
    state();
    if (u.q.n !== now) { if (focus) tab(u.q.n).classList.add("news"); return; }
    for (const p of u.parts) if (view[p.id]) fill(e, view[p.id]);
    if (focus && view[focus] && !line) reveal(view[focus]);
  }
  function points(e) {                                  // the points of this question, on the tabs, and in the table in the head of the exam
    const sums = e.x.questions.map(q => {
      const x = { n: q.n, of: q.points, sum: 0, any: false, wrong: false };
      for (const u of e.units) if (u.q === q) for (const p of u.parts) { const rec = e.D.u[u.id], y = rec && rec.parts[p.id]; if (spoken(y)) { x.any = true; x.sum += y.p; x.wrong = x.wrong || verdict(u, p, rec)[0] === "wrong"; } }
      return x;
    }), cells = e.zones[0].el, me = sums.find(x => x.n === now), put = (n, text) => { const c = cells.querySelector(`.s[data-q="${CSS.escape(n)}"]`); if (c && c.textContent !== String(text)) { c.textContent = text; e.zones[0].list = null; } };
    for (const x of sums) {
      put(x.n, x.any ? x.sum : "");
      const b = tab(x.n);
      b.lastElementChild.style.setProperty("--part", x.sum / x.of * 100 + "%");
      b.classList.toggle("wrong", x.wrong);
      b.setAttribute("aria-label", `Question ${x.n}, ${x.sum} of ${x.of} points`);
    }
    put("sum", sums.some(x => x.any) ? sums.reduce((a, x) => a + x.sum, 0) : "");
    $("points").textContent = `${me.sum} of ${me.of}`;
    $("points").setAttribute("aria-label", `${me.sum} of ${me.of} points`);
  }

  // ---------- turning on the AI: it is only asked after a click, and you see before that where your handwriting goes ----------
  const goal = () => auto() ? "It answers here when a good part of a problem is done, if something is clearly wrong, or if you write a question with the Ask pen." : "It answers here when you press Check now, or if you write a question with the Ask pen.";
  function intro() {
    const box = $("intro"), t = $("intro-text"), go = $("allow"), set = $("link"), on = ai && !allowed() && aiState === "on", none = !ai && aiState === "off" && !Host.claude && !P.alone;
    box.hidden = !on && !none;
    go.hidden = !on;
    set.hidden = !none || S.kind === "server";
    $("alone").hidden = !none;
    if (on) t.textContent = `An AI can read your handwriting while you work. ${goal()} ` + (ai.where === "claude" ? "It uses the limits of your own plan, so a window asks you once." : ai.where === "chat" ? "Your pages go to the agent in your chat." : `Your pages go to ${ai.name}${ai.where && ai.where !== ai.name ? ` (${ai.where})` : ""}, and ${/^(localhost|127\.|\[::1\])/.test(ai.where) ? "stay on this computer" : "every check counts for your plan or your bill there"}.`);
    if (none) t.textContent = S.kind === "server" ? "No AI is connected yet, so there is no feedback. Ask the agent that has set this up to connect one, then reload this page. The hints and solutions work without it." : "If you connect an AI, it can read your handwriting while you work. " + goal() + " The hints and solutions work without it.";
    $("ask").hidden = aiState === "off";
    if (aiState === "off" && tool === "ask") pick("pen");
    $("coach").textContent = ai ? "Feedback by " + (ai.where === "chat" ? "the agent in your chat" : ai.name) : "No AI is connected";
    $("change").hidden = !!Host.claude || S.kind === "server";
    $("change").textContent = ai ? "Change" : "Connect an AI";
    $("auto").checked = auto();
    $("auto").closest("label").hidden = aiState === "off";
  }
  const wake = e => { for (const u of e.units) if (changed(e, u)) u.pending = true; resume(); };         // everything without feedback gets its turn
  let offered = false;
  function usedBefore() {                               // this exam has feedback from this AI already, so you have turned it on earlier, on another device or before an update: no second click
    if (offered || allowed() || !ai || aiState !== "on" || !E || E.D.ai !== nameAi()) return;
    offered = true;
    allow(true);
  }
  $("allow").onclick = () => allow();
  async function allow(silent) {
    $("allow").disabled = true;
    $("allow").textContent = ai.where === "claude" ? "Waiting for your answer…" : "Connecting…";
    try {
      if (ai.where !== "chat") await ai.ask(Coach.READY, { tier: "quick" });
      P.allowed = nameAi();
      remember();
      if (!silent) toast(auto() ? "Feedback is on. It comes when a good part of a problem is done, or if something is clearly wrong." : "Feedback is on. Press Check now when you want it.");
      if (E) wake(E);
    } catch (x) { const code = failed(x); if (code !== "not_granted") { aiState = aiState === "off" ? "off" : "on"; if (!silent) toast(message(code).replace(/ (Press|then press) Check now[^.]*\./, "")); } }
    $("allow").disabled = false;
    $("allow").textContent = "Turn on feedback";
    intro();
    state();
  }
  $("alone").onclick = () => { P.alone = true; remember(); intro(); };
  $("auto").onchange = () => {
    P.auto = $("auto").checked;
    remember();
    if (!E) return;
    if (P.auto) { for (const u of E.units) u.held = ""; wake(E); } else for (const u of E.units) if (u.busy && !u.byHand) u.ctl.abort();
    state();
  };
  $("fold").onclick = () => { P.folded = !P.folded; remember(); small(); };
  function small() { document.body.classList.toggle("folded", P.folded); $("fold").setAttribute("aria-expanded", !P.folded); }
  let toastTimer = 0;
  function toast(text) { const t = $("toast"); t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 5000); }

  // ---------- an AI service that you connect here yourself (without the local server) ----------
  function connectAi() {
    const d = $("service"), s = $("s-name"), old = Host.chosen() || {}, field = id => $("s-" + id), fill = () => { const x = Host.SERVICES.find(x => x.id === s.value); field("url").value = old.id === x.id ? old.url : x.url; field("model").value = old.id === x.id ? old.model : x.model; field("key").value = old.id === x.id ? old.key || "" : ""; $("s-where").hidden = x.id !== "other"; $("s-error").textContent = ""; };
    if (!s.childElementCount) for (const x of Host.SERVICES) s.append(make("option", { value: x.id, textContent: x.name }));
    s.value = old.id || Host.SERVICES[0].id;
    s.onchange = fill;
    fill();
    $("s-off").hidden = !Host.chosen() && !ai;
    $("s-off").onclick = () => { Host.choose(null); d.close(); linkAi(); };
    $("s-form").onsubmit = async ev => {
      ev.preventDefault();
      const x = { id: s.value, kind: Host.SERVICES.find(y => y.id === s.value).kind, url: field("url").value.trim(), model: field("model").value.trim(), key: field("key").value.trim() }, b = $("s-go"), bad = $("s-error");
      if (!/^https?:\/\/[^\s/]+/.test(x.url) || !URL.canParse(x.url)) return bad.textContent = "This address is not valid.";
      b.disabled = true;
      b.textContent = "Testing…";
      bad.textContent = "";
      try {
        const wrong = await Host.test(Host.direct(x));
        if (wrong) throw wrong;
        Host.choose(x);
        await linkAi();
        P.allowed = nameAi();
        remember();
        d.close();
        intro();
        toast("The AI can read handwriting. Feedback is on.");
        if (E) wake(E);
      } catch (y) { const code = failed(y); aiState = ai ? "on" : "off"; bad.textContent = message(code).replace(/,? (Press|then press) Check now[^.]*\./, ".").replace("..", ".") + (y && y.message ? " " + String(y.message).slice(0, 200) : ""); }
      b.disabled = false;
      b.textContent = "Connect and test";
    };
    shut();
    d.showModal();
  }
  $("link").onclick = $("change").onclick = connectAi;
  $("s-cancel").onclick = () => $("service").close();

  // ---------------------------------------------------------------- time: seconds of work for each question
  let last = 0;
  function beat() {                                     // the time between two actions counts if it is under 5 minutes
    const t = Date.now();
    if (E && last && t - last < 300000) { E.D.secs[now] = Math.round(((E.D.secs[now] || 0) + (t - last) / 1000) * 10) / 10; E.dirty = true; }
    if (E && last) E.D.last = t;                        // opening an exam is not an action: it opens where you worked last, also on another device
    last = t;
  }
  for (const t of ["pointerdown", "keydown", "wheel"]) addEventListener(t, () => { if (Date.now() - last > 1000) beat(); }, { capture: true, passive: true });

  // ---------------------------------------------------------------- saving
  // .../EXAM (results and times), .../EXAM/ink/SHEET (the strokes of a sheet), .../EXAM/log/UNIT (all checks). Where this is, host.js knows.
  const R = { db: null, path: "", where: "", state: "wait" };      // state: wait, on, off
  const shelfName = (e, s) => `ink:${e.id}:${s.id}`, all = e => e.sheets.concat(Object.values(e.spare)), pathOf = e => R.path + e.id;
  function keepSoon(e) { clearTimeout(e.keepTimer); e.keepTimer = setTimeout(keep, 500, e); }
  function keep(e) {                                    // a copy in this browser until the storage has it
    clearTimeout(e.keepTimer);
    for (const s of all(e)) if (s.dirty) shelf.set(shelfName(e, s), { t: s.t, base: [...s.base], s: s.strokes.map(Ink.encode) });
    shelf.set("doc:" + e.id, e.D);
  }
  function saveSoon(e) {                                // 2 s after the last change, 10 s at the latest
    if (!e.unsaved) e.unsaved = Date.now();
    clearTimeout(e.saveTimer);
    e.saveTimer = setTimeout(save, clamp(e.unsaved + 10000 - Date.now(), 0, 2000), e);
    note(e);
    showLater(e);
  }
  function note(e) {
    if (E !== e) return;
    const here = R.where === "browser";
    $("saved").textContent = R.state === "off" ? "Saved in this browser only" : e.trouble || (e.slow && !e.ready) ? R.where === "online" ? "Not saved online yet" : "Not saved yet" : e.unsaved || e.saving ? "Saving…" : e.ready ? here ? "Saved in this browser" : "Saved" : "";
  }
  async function save(e, leaving) {                     // leaving: the page is being closed or put away
    clearTimeout(e.saveTimer);
    keep(e);
    if (R.state === "off") { e.unsaved = 0; return note(e); }
    if (e.saving || R.state !== "on") return;
    e.saving = true;
    e.unsaved = 0;
    note(e);
    const path = pathOf(e);
    let wait = 0;
    try {
      // Another device may have written since this page last heard from it, for example a tablet that was asleep.
      // A write replaces the whole entry, so what is stored is read first, and the two are put together.
      for (const s of all(e)) if (s.dirty && s.sure) {
        const doc = R.db.doc(`${path}/ink/${s.id}`);
        if (!leaving || !(Date.now() - s.looked < 10000)) { join(e, s, await stored(doc, () => s.heard)); s.looked = Date.now(); }      // leaving leaves no time to read first, unless it was done a moment ago
        let list = s.strokes.map(Ink.encode);
        if (JSON.stringify(list).length > 235000) { s.strokes = s.strokes.map(Ink.light); list = s.strokes.map(Ink.encode); }      // a very full sheet: fewer points for each stroke
        if (JSON.stringify(list).length > 255000) throw { code: "full" };
        s.sent = new Set(s.strokes.map(k => k.id));
        s.dirty = false;
        try { await doc.set({ v: 1, t: s.t, s: list }); s.base = s.sent; } catch (x) { s.dirty = true; throw x; } finally { s.sent = new Set(); }
        if (!s.dirty) shelf.drop(shelfName(e, s));
      }
      for (const id in e.logs) { const l = e.logs[id]; if (l.dirty && l.sure) { const doc = R.db.doc(`${path}/log/${id}`); addLog(l, await stored(doc)); l.dirty = false; try { await doc.set({ v: 1, c: l.c }); } catch (x) { l.dirty = true; throw x; } } }
      if (e.dirty && e.sure) {
        const doc = R.db.doc(path), snap = await stored(doc);
        if (canon(snap.exists ? snap.data() : null) !== e.known) takeStored(e, snap);      // written elsewhere since this page last saw it
        if (shortenAsks(e.D) && E === e) asked();
        const data = copy(e.D);
        e.dirty = false;
        try { await doc.set(data); e.known = canon(data); } catch (x) { e.dirty = true; throw x; }
      }
      e.trouble = false;
    } catch (x) {
      const code = x && x.code;
      e.trouble = true;
      if (["revoked", "not_granted", "capability_disabled", "capability_removed", "invalid_argument"].includes(code)) R.state = "off";
      else if (code === "quota_exceeded") toast("The online storage is full. Your writing stays in this browser.");
      else if (code === "full") toast("This page has too much writing to be saved. Use “More space” for the rest.");
      else if (code === "wrong_link") toast("This link is not valid any more. Open the page with the new link that the program on the computer shows.");
      else wait = code === "resource_exhausted" ? 15000 : 4000 + Math.random() * 2000;
      if (!code) console.error(x);
    }
    e.saving = false;
    if (wait) e.saveTimer = setTimeout(save, wait, e);
    else if (!e.trouble && (e.unsaved || all(e).some(s => s.dirty && s.sure))) saveSoon(e);
    note(e);
  }
  const within = (ms, p) => new Promise((ok, no) => { const t = setTimeout(no, ms, { code: "unavailable" }); p.then(x => { clearTimeout(t); ok(x); }, x => { clearTimeout(t); no(x); }); });
  async function stored(doc, news = () => 0) {          // what the storage holds now, not what this page remembers of it
    for (let n = 0; n < 3; n++) {
      const before = news(), snap = await within(20000, doc.get());
      if (snap.metadata.fromCache) break;               // the storage cannot be reached
      if (news() === before) return snap;               // else something newer has arrived during the read: once more
    }
    throw { code: "unavailable" };                      // nothing is written, and it is tried again soon
  }
  addEventListener("visibilitychange", () => { if (E && document.hidden) { beat(); last = 0; if (E.dirty || E.unsaved) save(E, true); } });
  addEventListener("pagehide", () => { if (E && (E.dirty || E.unsaved)) save(E, true); });

  // Every check is kept, so that the chat can see how an answer developed.
  async function log(e, u, entry) {                     // told: the parts whose feedback was shown at that moment; the others were only read
    const l = e.logs[u.id] = e.logs[u.id] || { c: [], sure: false, dirty: false };
    l.c.push(copy(entry));
    l.dirty = true;
    if (!l.sure && R.state === "on") try {
      const snap = await R.db.doc(`${pathOf(e)}/log/${u.id}`).get();
      if (!snap.metadata.fromCache) { addLog(l, snap); l.sure = true; }
    } catch { /* the next check tries again */ }
    trim(l);
    if (l.sure) saveSoon(e);
  }
  function addLog(l, snap) {                            // the checks that are stored and the ones of this page
    const d = snap.exists ? snap.data() : null, have = new Set(l.c.map(x => x.t));
    l.c = (d && Array.isArray(d.c) ? copy(d.c) : []).filter(x => !have.has(x.t)).concat(l.c).sort((a, b) => a.t - b.t);
    trim(l);
  }
  function trim(l) { while (l.c.length > 60 || (l.c.length > 1 && JSON.stringify(l.c).length > 180000)) l.c.shift(); }

  // Two devices: the writing is put together stroke by stroke. "base" are the strokes that were stored at the last contact, "sent" the ones on their way.
  function listen(e, s) {
    if (R.state !== "on" || E !== e || s.stop) return;
    s.stop = R.db.doc(`${pathOf(e)}/ink/${s.id}`).onSnapshot(snap => takeInk(e, s, snap), x => lost(e, x));
  }
  function takeInk(e, s, snap) {
    const { fromCache, hasPendingWrites } = snap.metadata;
    if (hasPendingWrites || (fromCache && (s.sure || s.base.size || s.strokes.length))) return;       // an own save, or an older copy
    const differs = join(e, s, snap);
    if (!fromCache) {
      s.heard = (s.heard || 0) + 1;
      s.sure = true;
      s.dirty = differs;
      if (s.dirty) saveSoon(e); else shelf.drop(shelfName(e, s));
    }
    settled(e);
  }
  function join(e, s, snap) {                           // puts the stored strokes of a sheet and the ones here together; says whether the storage lacks something
    const d = snap.exists ? snap.data() : null, theirs = (d && Array.isArray(d.s) ? d.s : []).map(Ink.decode).filter(Boolean), ids = new Set(theirs.map(k => k.id)), mine = new Set(s.strokes.map(k => k.id));
    const strokes = theirs.filter(k => mine.has(k.id) || (!s.base.has(k.id) && !s.sent.has(k.id))).concat(s.strokes.filter(k => !ids.has(k.id) && !s.base.has(k.id)));
    const same = strokes.length === mine.size && strokes.every(k => mine.has(k.id)), differs = strokes.length !== ids.size || strokes.some(k => !ids.has(k.id));
    s.base = ids;
    if (!same) {
      s.strokes = strokes.sort(inOrder);
      if (strokes.length && e.spare[s.id] === s) spaceSheet(e, s.zone, s.no);      // written on another device, after the space was closed here
      hold(() => spaces(e));
      paint(paperOf(e, s.zone.q.n));
      for (const u of e.units) if (u.q === s.zone.q) { u.lines = null; marks(e, u); u.zones.forEach(z => knobs(e, z)); }
      state();
    }
    return differs;
  }
  function takeDoc(e, T) {                              // the saved exam and the state of this page are put together: the newer entry wins
    const D = e.D;
    let news = false, more = !T;
    T = { u: {}, gone: {}, over: {}, hints: {}, shown: {}, extra: {}, asks: {}, secs: {}, input: {}, ...(T && copy(T)) };
    for (const k of new Set([...Object.keys(D.over), ...Object.keys(T.over)])) { const a = D.over[k], b = T.over[k]; if (b && (!a || b.t > a.t)) { D.over[k] = b; news = true; } else if (!b || a.t > b.t) more = true; }
    const cleared = id => { const u = unitNamed(e, id); return (u && D.over[u.id] || { at: 0 }).at; };
    for (const k of new Set([...Object.keys(D.gone), ...Object.keys(T.gone)])) { const a = D.gone[k] || 0, b = T.gone[k] || 0; D.gone[k] = Math.max(a, b); if (a > b) more = true; }
    for (const f of ["u", "extra", "hints"]) for (const k of new Set([...Object.keys(D[f]), ...Object.keys(T[f])])) {
      const a = D[f][k], b = T[f][k], dead = f === "u" ? Math.max(D.gone[k] || 0, cleared(k)) : f === "hints" ? cleared(k) : 0, ta = a && a.t > dead ? a.t : 0, tb = b && b.t > dead ? b.t : 0;
      const by = tb - ta || (f === "extra" && ta ? (b.h || 0) - (a.h || 0) : 0);        // of two heights from the same time, the larger one: no writing may be left out
      if (by > 0) { D[f][k] = b; news = true; } else if (a && !ta) { delete D[f][k]; news = true; } else if (by < 0) more = true;
    }
    for (const k of new Set([...Object.keys(D.asks), ...Object.keys(T.asks)])) {
      const a = D.asks[k] || [], b = T.asks[k] || [], old = new Set([...a, ...b].flatMap(x => x.of || [])), both = [...a, ...b.filter(x => !a.some(y => y.t === x.t))].filter(x => x.t > cleared(x.u || "") && !old.has(x.t)).sort((x, y) => x.t - y.t).slice(-KEEP);      // old: read wrong, and answered again
      if (both.length < a.length || both.some(x => !a.includes(x))) news = true;
      if (both.some(x => !b.some(y => y.t === x.t))) more = true;
      D.asks[k] = both;
    }
    for (const k of new Set([...Object.keys(D.shown), ...Object.keys(T.shown)])) {
      const x = Object.entries({ ...D.shown[k], ...T.shown[k] }).filter(y => y[1] > cleared(k));
      if (x.length) D.shown[k] = Object.fromEntries(x); else delete D.shown[k];
    }
    for (const f of ["secs", "input"]) for (const k in T[f]) D[f][k] = Math.max(D[f][k] || 0, T[f][k]);
    D.pics = { ...T.pics, ...D.pics };
    if (T.ai && !D.ai) D.ai = T.ai;
    if (T.first) D.first = Math.min(D.first, T.first);
    if (T.last > D.last) { D.last = T.last; if (!e.acts.length && T.at) D.at = T.at; }
    return { news, more };
  }
  const canon = x => JSON.stringify(x, (k, v) => v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v);      // the same text for the same content
  function shortenAsks(D) {                             // one saved document has room for 256 KB: the oldest questions go first
    let cut = false;
    for (let list; JSON.stringify(D).length > 2e5 && (list = Object.values(D.asks).sort((x, y) => y.length - x.length)[0] || []).length > 1; cut = true) list.shift();
    return cut;
  }
  function takeStored(e, snap) {                        // puts the stored exam and the state of this page together, and shows what is new
    const r = takeDoc(e, snap.exists ? snap.data() : null);
    if (r.news && E === e) { hold(() => spaces(e)); for (const u of e.units) refresh(e, u); asked(); state(); }
    return r;
  }
  function settled(e) {                                 // once all saved writing is here: check what has no feedback yet
    if (e.ready || E !== e || !e.sure || !e.sheets.every(s => s.sure)) return;
    e.ready = true;
    e.trouble = false;
    if (e.dirty || e.unsaved) saveSoon(e);
    note(e);
    wake(e);
    showLater(e);                                       // the page was closed soon after the last word
  }
  function lost(e, x) {                                 // a live connection ended
    if (E !== e || !e.stop) return;
    leaveStorage(e);
    if (["unavailable", "resource_exhausted"].includes(x && x.code)) { e.trouble = true; setTimeout(() => { if (E === e) follow(e); }, S.kind === "server" ? 4000 : 15000); }
    else { R.state = "off"; e.ready = true; wake(e); }
    note(e);
  }
  function leaveStorage(e) { if (e.stop) e.stop(); e.stop = null; for (const s of all(e)) { if (s.stop) s.stop(); s.stop = null; } }
  const placeIn = (e, n) => e.papers.some(A => A.n === String(n)) ? String(n) : e.papers[0].n;      // a question that is there
  function follow(e) {                                  // reads the saved exam and stays up to date with other devices
    if (R.state !== "on" || E !== e || e.stop) return;
    e.sure = false;
    for (const s of all(e)) s.sure = false;
    e.stop = R.db.doc(pathOf(e)).onSnapshot(snap => {
      if (snap.metadata.hasPendingWrites) return;
      const first = !e.sure, { more } = takeStored(e, snap);
      usedBefore();
      if (snap.metadata.fromCache) return;
      e.known = canon(snap.exists ? snap.data() : null);
      e.sure = true;
      if (more && (!first || Object.keys(e.D.u).length)) { e.dirty = true; saveSoon(e); }
      if (!e.placed) { e.placed = true; const n = placeIn(e, e.D.at); if (E === e && !e.acts.length && desk.scrollTop < 40 && n !== e.papers[0].n) goTo(n); }
      settled(e);
    }, x => lost(e, x));
    for (const s of all(e)) listen(e, s);
  }
  async function linkAi() {                             // which AI is there?
    aiState = "wait";
    try { ai = await Host.ai(); } catch { ai = null; }
    aiState = ai ? "on" : "off";
    intro();
    if (E) { Object.values(view).forEach(v => fill(E, v)); usedBefore(); wake(E); }
  }
  async function connect() {
    const off = () => { R.state = "off"; if (E) { E.ready = true; note(E); wake(E); } };
    linkAi();
    Host.talk().then(c => { talk = c; Object.values(view).forEach(v => { v.ask.hidden = !talk; }); }).catch(() => {});
    const r = await Host.store().catch(() => null);
    if (!r) return off();
    Object.assign(R, r, { state: "on" });
    if (E) { follow(E); note(E); }
  }

  // ---------------------------------------------------------------- opening an exam, moving between questions
  function leave() {
    const e = E;
    if (!e) return;
    shut();
    if (line) giveUp();
    beat();
    last = 0;
    clearTimeout(e.slowTimer);
    E = null;
    for (const u of e.units) { clearTimeout(u.timer); Object.assign(u, { timer: 0, pending: false, again: false }); if (u.ctl) u.ctl.abort(); }
    for (const { ask: a } of e.papers) { clearTimeout(a.timer); Object.assign(a, { timer: 0, mine: false, later: null }); if (a.ctl) a.ctl.abort(); }
    save(e);
    leaveStorage(e);
  }
  const texts = x => [x.intro, ...x.questions.flatMap(q => [q.before, q.stem, ...q.parts.flatMap(p => [p.text, p.answer, p.solution, p.hint, p.marking])])].filter(Boolean);
  const late = (id, ms) => new Promise(ok => { const s = $(id); if (!s || s.done) return ok(); s.addEventListener("load", ok); s.addEventListener("error", ok); setTimeout(ok, ms); });
  async function signs(x) {                             // the formulas need KaTeX, and chemistry its addition; an exam without formulas does not wait for them
    const s = texts(x).join("\n");
    if (!Exam.tokens(s).some(t => t.t === "math") && !/\$/.test(s)) return;
    if (!window.katex) await late("katex-js", 4000);
    if (!window.katex && $("katex-js").failed) toast("The formulas are shown as code, because the library for them did not load. Check the internet connection and reload the page.");
    if (window.katex && /\\(ce|pu)\s*\{/.test(s) && !$("mhchem")) { const c = make("script", { id: "mhchem", src: $("katex-js").dataset.chemistry, crossOrigin: "anonymous", integrity: $("katex-js").dataset.hash }); document.head.append(c); await late("mhchem", 4000); }
  }
  const drawings = x => texts(x).flatMap(Exam.figures);
  const loadFigures = x => Promise.all(drawings(x).map(f => f.s ? Type.load(Type.keyOf(f.s), async () => new Blob([f.s], { type: "image/svg+xml" })) : Type.load(f.src, () => S.file(f.src))));
  function printOf(e, z) {                              // the printed text of a zone
    const o = { missing: S.kind === "browser" ? (box, name) => { if (name.startsWith("svg:")) return; const f = make("input", { type: "file", accept: "image/*", hidden: true }); f.onchange = async () => { if (!f.files[0]) return; await Host.add([{ name, blob: f.files[0] }]); Type.shelf.delete(name); await loadFigures(e.x); reprint(e); }; box.append(make("button", { textContent: "Add the picture", onclick: () => f.click() }), f); } : null };
    Type.words(e.c.language, Exam.labels(e.c.labels));
    return z.id === "top" ? Type.top({ ...e.x, version: versionOf(e), course: e.c.course, minutes: e.c.minutes, conditions: e.c.conditions }, o) : z.part ? Type.part(z.q, z.part, o) : Type.stem(z.q, o);
  }
  function faults(e) {                                  // a file that a student has opened was perhaps never checked by the tool: what is wrong in it, for the AI that wrote it
    const box = $("faults"), list = S.kind !== "browser" ? [] : e.x.problems.filter(p => p.level === "error").map(p => `Line ${p.line}: ${p.text}`).concat([...new Set(drawings(e.x).filter(f => f.src).map(f => f.src.split("/").pop()))].filter(name => !S.files.has("figure:" + name)).map(name => `The picture ${name} is missing. Send it as a file, or write the drawing into the exam as SVG.`));
    box.hidden = !list.length;
    box.firstElementChild.textContent = `This exam file has ${list.length === 1 ? "a mistake" : list.length + " mistakes"}`;
    box.querySelector("ul").replaceChildren(...list.map(textContent => make("li", { textContent })));
    box.lastElementChild.onclick = async () => { try { await navigator.clipboard.writeText(`Please correct the exam file “${titleOf(e)}” and give me the whole file again:\n${list.map(t => "- " + t).join("\n")}`); toast("Copied. Paste it into the chat with your AI."); } catch { toast("This browser did not allow it. Select the list and copy it."); } };
  }
  function reprint(e) {                                 // the same text once more, with something that was missing before
    for (const z of e.zones) { const el = printOf(e, z); prints.unobserve(z.el); z.el.replaceWith(el); z.el = el; z.cut = 0; z.list = null; prints.observe(el); }
    if (E === e) { hold(() => spaces(e)); points(e); faults(e); }
  }
  function plan(e) {                                    // the units and the zones of an exam
    e.units = [];
    e.zones = [];
    for (const q of e.x.questions) {
      for (const p of q.parts) p.name = p.id === q.n ? "question " + q.n : "part " + p.id;
      const units = (q.separate ? q.parts.map(p => [p.id, [p]]) : [[q.n, q.parts]]).map(([id, parts]) => ({ id, q, parts, zones: [], head: null, timer: 0, pending: false, busy: false, byHand: false, re: 0, again: false, mine: false, focus: "", started: 0, times: 0, held: "", error: "", live: null, lines: null, sig: "", ctl: null }));
      const zone = (id, part, unit) => { const z = { id, q, part, unit, near: units[0], name: part ? part.name : "question " + q.n, min: part ? part.space : 0, cut: 0, h: part ? part.space : 0, y: 0, was: 0, run: -1, seat: 0, list: null, page: null, marks: null, more: null, less: null }; z.el = printOf(e, z); e.zones.push(z); if (unit) unit.zones.push(z); };
      if (q === e.x.questions[0]) zone("top", null, null);
      if (!q.whole) zone("q" + q.n, null, units[0]);
      for (const p of q.parts) zone(p.id, p, units.find(u => u.parts.includes(p)));
      e.units.push(...units);
    }
  }
  async function open(id, place) {
    const turn = ++opened;
    leave();
    document.body.classList.remove("empty");
    shelf.set("exam", id);
    pickers(id);
    let e = exams.get(id);
    if (!e) {
      stack.replaceChildren(make("p", { className: "wait", textContent: "Opening the exam…" }));
      $("parts").replaceChildren();
      $("tabs").replaceChildren();
      let x, why = "";
      try { const text = await S.text(id); x = Exam.parse(text, Host.courseOf(Exam.parse(text).meta)); if (!x.questions.length) throw new Error("This file has no questions."); await Promise.all([loadFigures(x), signs(x)]); } catch (y) { x = null; why = y && y.message || ""; }
      if (turn !== opened) return;
      if (!x) return stack.replaceChildren(make("p", { className: "wait" }, "The exam could not be opened. " + why + " ", make("button", { textContent: "Try again", onclick: () => open(id, place) })));
      e = { id, x, c: Host.courseOf(x.meta), D: blank(id), sheets: [], papers: [], spare: {}, late: false, acts: [], undone: [], logs: {}, stale: new Set(), sure: false, ready: false, slow: false, placed: !!place, dirty: false, unsaved: 0, formulas: !!window.katex };
      plan(e);
      const old = shelf.get("doc:" + id);
      if (old && old.u) takeDoc(e, old);
      e.papers = x.questions.map(q => newPaper(e, q));
      exams.set(id, e);
    }
    E = e;
    e.ready = R.state === "off";
    e.slow = false;
    e.slowTimer = setTimeout(() => { if (e.ready) return; e.slow = true; note(e); wake(e); }, 10000);
    stack.replaceChildren(...e.papers.map(A => A.el));
    $("tabs").replaceChildren(...e.x.questions.map(q => { const b = make("button", { textContent: q.n, onclick: () => { if (E === e) goTo(q.n); } }, make("i")); b.dataset.q = q.n; return b; }));
    spaces(e);
    for (const u of e.units) marks(e, u);
    goTo(placeIn(e, place && place.q || e.D.at));
    if (place && place.top) desk.scrollTop = place.top;
    buttons();
    note(e);
    faults(e);
    follow(e);
    if (e.ready) wake(e);
  }
  function goTo(n) {
    show(n, true);
    desk.scrollTop = Math.max(0, paperOf(E, n).el.offsetTop - 12);
  }
  let looking = 0;
  desk.addEventListener("scroll", () => {               // the notes follow the page that you look at
    if (Math.abs(desk.scrollTop - asksClear) > 30) shut(["restart"]);                 // the panel belongs to one place of the paper
    if (!looking) looking = requestAnimationFrame(() => {
      looking = 0;
      if (!E || line) return;
      const y = desk.scrollTop + desk.clientHeight * EYE;
      show((E.papers.filter(A => A.el.offsetTop <= y).at(-1) || E.papers[0]).n);
    });
  }, { passive: true });

  // ---------- the menu of the exams ----------
  const OPEN = " open", fromHash = () => { let h = ""; try { h = decodeURIComponent(location.hash.slice(1)); } catch { /* not an address of this page */ } const [id, q] = h.split("/"); return S.exams.some(x => x.id === id) ? { id, q } : null; };
  function menu() {                                     // one entry for each exam; the versions of one exam share it
    const found = new Map(), groups = new Map();
    for (const x of S.exams) {
      let key = JSON.stringify([x.group || "", x.title]);
      while (found.has(key) && found.get(key).some(y => letter(y) === letter(x))) key += "+";      // two files with one title and one version stay apart
      if (!found.has(key)) found.set(key, []);
      found.get(key).push(x);
    }
    family = new Map();
    for (const list of found.values()) {
      list.sort((a, b) => letter(a).localeCompare(letter(b), undefined, { numeric: true }));
      for (const x of list) family.set(x.id, list);
      const g = list[0].group || "";
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(make("option", { value: list[0].id, textContent: list[0].title }));
    }
    $("exam").replaceChildren(...[...groups].flatMap(([g, list]) => g ? [make("optgroup", { label: g }, ...list)] : list), ...(S.kind === "browser" ? [make("option", { value: OPEN, textContent: "Open other exams…" })] : []));
    $("exam").hidden = !S.exams.length;
    $("version").hidden = true;
  }
  function pickers(id) {                                // what the two menus show
    const list = family.get(id) || [];
    if (list.length) shelf.set("version:" + list[0].id, id);      // the version that was open last
    $("exam").value = list.length ? list[0].id : id;
    $("version").hidden = list.length < 2;
    $("version").replaceChildren(...list.map(x => make("option", { value: x.id, textContent: (slim.matches ? "" : "Version ") + letter(x) })));
    $("version").value = id;
  }
  slim.addEventListener("change", () => { if (E && !document.body.classList.contains("empty")) pickers(E.id); });
  const go = id => { history.replaceState(null, "", "#" + encodeURIComponent(id)); open(id); };
  $("exam").onchange = () => {
    const first = $("exam").value;
    if (first === OPEN) return welcome();
    const used = shelf.get("version:" + first);
    go((family.get(first) || []).some(x => x.id === used) ? used : first);
  };
  $("version").onchange = () => go($("version").value);
  addEventListener("hashchange", () => { const x = fromHash(); if (!x) return; if (E && x.id === E.id) { if (x.q) goTo(placeIn(E, x.q)); } else open(x.id, x.q ? { q: x.q } : null); });

  // ---------- without a server and without exams in the page: you open the files here ----------
  const isText = f => /\.(md|markdown|txt)$/i.test(f.name) || /^text\//.test(f.type);
  function welcome(note = "") {
    ++opened;
    leave();
    document.body.classList.add("empty");
    const pickFile = make("input", { type: "file", multiple: true, accept: ".md,.markdown,.txt,image/*", hidden: true }), area = make("textarea", { rows: 5, placeholder: "---\ntitle: Practice exam 1\n---\n\n## Question 1 (10 points)\n…" }), bad = make("p", { className: "bad", role: "alert", textContent: note });
    area.setAttribute("aria-label", "The text of an exam");
    const take = async list => { try { const ids = await Host.add(list); menu(); if (ids.length) { for (const id of ids) exams.delete(id); open(ids[0]); } else bad.textContent = list.some(f => f.blob) ? "The pictures are kept. Now open the exam file." : "There is no question in this text. It must have the form that the instructions for agents describe."; } catch (x) { bad.textContent = "This could not be opened. " + (x && x.message || ""); } };
    const files = async list => take(await Promise.all([...list].map(async f => isText(f) ? { name: f.name, text: await f.text() } : { name: f.name, blob: f })));
    pickFile.onchange = () => files(pickFile.files);
    const box = make("section", { className: "welcome" }, make("h2", { textContent: "Practice by pen" }), make("p", { textContent: "Practice exams on paper that you write on with a digital pen, with feedback on your handwriting." }),
      make("p", {}, make("button", { className: "main", textContent: "Open exam files", onclick: () => pickFile.click() }), " ", ...(location.protocol === "file:" ? [] : [make("button", { textContent: "Try the example", onclick: example })])), pickFile,      // a page from the disk may not read other files by itself
      make("p", { textContent: "Your AI has made the files for you: one text file for each exam, and the pictures that belong to it. Open them together, or drop them here." }),
      make("details", {}, make("summary", { textContent: "Paste the text of an exam" }), area, make("button", { textContent: "Open this text", onclick: () => take([{ name: "", text: area.value }]) })), bad,
      S.exams.length ? make("div", { className: "mine" }, make("h3", { textContent: "Your exams in this browser" }), ...[...new Set(family.values())].flat().map(x => make("p", {}, make("button", { textContent: x.title + (several(x.id) ? " · Version " + letter(x) : ""), onclick: () => open(x.id) }), " ", make("button", { className: "quiet", textContent: "Remove", title: "Remove this exam file. Your writing stays saved.", onclick: async () => { await Host.remove(x.id); menu(); welcome(); } })))) : null);
    async function example() {
      try { const base = "../examples/sampler/", list = await (await fetch(base + "files.json")).json(); await take(await Promise.all(list.map(async name => { const r = await fetch(base + name); if (!r.ok) throw new Error(name); return /\.md$/.test(name) ? { name, text: await r.text() } : { name, blob: await r.blob() }; }))); }
      catch { bad.textContent = "The example is not here. It is in the folder examples/sampler of the project."; }
    }
    box.ondragover = ev => ev.preventDefault();
    box.ondrop = ev => { ev.preventDefault(); files(ev.dataTransfer.files); };
    stack.replaceChildren(box);
    $("tabs").replaceChildren();
    $("parts").replaceChildren();
    $("exam").value = OPEN;
  }

  // ---------- pen options ----------
  for (const x of document.querySelectorAll("#menu [name=color]")) { x.checked = x.value === P.color; x.onchange = () => { P.color = x.value; pick("pen"); remember(); }; }
  for (const x of document.querySelectorAll("#menu [name=width]")) { x.checked = +x.value === P.width; x.onchange = () => { P.width = +x.value; if (tool === "eraser") pick("pen"); remember(); }; }
  $("finger").checked = P.finger;
  $("finger").onchange = () => { P.finger = $("finger").checked; root.classList.toggle("finger", P.finger); remember(); };
  root.classList.toggle("finger", P.finger);
  const again = () => { for (const e of exams.values()) if (!e.formulas) { e.formulas = true; reprint(e); } if (E) show(now, true); };      // the formulas came late
  $("katex-js").addEventListener("load", () => { $("katex-js").done = true; setTimeout(again); });
  $("katex-js").addEventListener("error", () => { $("katex-js").failed = true; });
  if (document.fonts) document.fonts.addEventListener("loadingdone", () => { for (const e of exams.values()) for (const z of e.zones) z.list = null; });

  // ---------- start ----------
  async function start(old) {
    small();
    zoom(SIZES.includes(P.zoom) ? P.zoom : 1);
    watch.observe(desk);
    try { S = await Host.start(); } catch (x) { stack.replaceChildren(make("p", { className: "wait", textContent: x && x.code === "wrong_link" ? "This link is not valid any more. Open the page with the link that the program on the computer shows." : "The exams could not be opened. Is the program on the computer still running? Start it again, then reload this page." })); return; }
    const name = S.course.meta.course;
    if (name) document.title = name + " – practice by pen";
    menu();
    const hash = fromHash(), kept = shelf.get("exam"), id = hash ? hash.id : S.exams.some(x => x.id === kept) ? kept : S.exams.length ? family.get(S.exams[0].id)[0].id : null;
    if (!id) { if (S.kind === "browser") welcome(); else stack.replaceChildren(make("p", { className: "wait", textContent: "There is no exam in this course yet." })); }
    else open(id, old && old.exam === id ? old : hash && hash.q ? { q: hash.q } : null);
    connect();
  }
  if (Host.hot && Host.hot.snapshot) Host.hot.snapshot(() => { if (!E) return {}; keep(E); return { exam: E.id, q: now, top: Math.round(desk.scrollTop) }; });      // a new version of the page starts at the same place
  if (Host.hot && Host.hot.ready) Host.hot.ready(start); else start(Host.hot && Host.hot.data);
}
