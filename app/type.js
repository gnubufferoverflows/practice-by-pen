// Prints the text of an exam as HTML, and paints such print into a picture for the AI.
// Nothing from an exam file or from an AI is ever used as HTML: all of it becomes elements and plain text.
const Type = (() => {
  "use strict";
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k !== null && k !== undefined)); return e; };

  // ---------------------------------------------------------------- printed words in other languages; "#" is the place of the number
  const WORDS = {
    en: { question: "Question", version: "Version #", points: "points", point: "point", minutes: "minutes", name: "Name", total: "Total" },
    de: { question: "Aufgabe", version: "Version #", points: "Punkte", point: "Punkt", minutes: "Minuten", name: "Name", total: "Summe" },
    fr: { question: "Question", version: "Version #", points: "points", point: "point", minutes: "minutes", name: "Nom", total: "Total" },
    es: { question: "Pregunta", version: "Versión #", points: "puntos", point: "punto", minutes: "minutos", name: "Nombre", total: "Total" },
    it: { question: "Domanda", version: "Versione #", points: "punti", point: "punto", minutes: "minuti", name: "Nome", total: "Totale" },
    pt: { question: "Questão", version: "Versão #", points: "pontos", point: "ponto", minutes: "minutos", name: "Nome", total: "Total" },
    nl: { question: "Vraag", version: "Versie #", points: "punten", point: "punt", minutes: "minuten", name: "Naam", total: "Totaal" },
    zh: { question: "第 # 题", version: "# 卷", points: "# 分", point: "# 分", minutes: "# 分钟", name: "姓名", total: "总分" },
    ja: { question: "問 #", version: "# 版", points: "# 点", point: "# 点", minutes: "# 分", name: "名前", total: "合計" },
    ko: { question: "문제 #", version: "#형", points: "#점", point: "#점", minutes: "#분", name: "이름", total: "총점" }
  };
  const NAMES = { english: "en", german: "de", deutsch: "de", french: "fr", "français": "fr", spanish: "es", "español": "es", italian: "it", italiano: "it", portuguese: "pt", "português": "pt", dutch: "nl", nederlands: "nl", chinese: "zh", "中文": "zh", mandarin: "zh", japanese: "ja", "日本語": "ja", korean: "ko", "한국어": "ko" };
  const code = language => { const s = String(language || "").trim().toLowerCase(), first = s.split(/[\s,(/-]/)[0]; return NAMES[first] || (WORDS[first] ? first : "en"); };
  let W = WORDS.en;
  const say = (word, n, text = W[word]) => text.includes("#") ? text.replace("#", n) : word === "question" || word === "version" ? `${text} ${n}` : `${n} ${text}`;
  const pts = n => say(n === 1 ? "point" : "points", n);

  // ---------------------------------------------------------------- formulas
  function formula(el, tex, big) {
    if (window.katex) try { katex.render(tex, el, { displayMode: !!big, throwOnError: false, errorColor: "currentColor", strict: "ignore", trust: false, maxSize: 30, maxExpand: 400 }); return; } catch (x) { console.warn("A formula is shown as text:", tex, String(x)); }
    el.textContent = tex;
  }

  // ---------------------------------------------------------------- figures: loaded before the paper is laid out, so that nothing jumps later
  const shelf = new Map();                              // the name in the exam file -> { img, url, w, h } or { error }
  function svgFile(text) {                              // makes an SVG usable as a picture: it needs its namespace and a size
    let s = String(text).replace(/^\uFEFF/, "").replace(/&nbsp;/g, "&#160;").trim();
    if (!/<svg[^>]*\sxmlns=/.test(s)) s = s.replace(/<svg\b/, '<svg xmlns="http://www.w3.org/2000/svg"');
    const doc = new DOMParser().parseFromString(s, "image/svg+xml"), svg = doc.documentElement;
    if (!svg || svg.localName !== "svg" || doc.querySelector("parsererror")) throw new Error("this SVG is not valid");
    const box = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number), px = a => /^[\d.]+(px)?$/.test(svg.getAttribute(a) || "") ? parseFloat(svg.getAttribute(a)) : 0;
    const w = px("width") || (box.length === 4 && box[2]) || 300, h = px("height") || (box.length === 4 && box[3] ? w * box[3] / box[2] : 150);
    if (box.length !== 4) svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("width", w);
    svg.setAttribute("height", h);
    return new Blob([new XMLSerializer().serializeToString(doc)], { type: "image/svg+xml" });
  }
  async function load(name, get) {                      // get: gives back the file as a Blob
    if (shelf.has(name) && !shelf.get(name).error) return shelf.get(name);
    let x;
    try {
      let file = await get();
      if (!file) throw new Error("not found");
      if (/svg/.test(file.type) || /\.svg$/i.test(name)) file = svgFile(await file.text());
      const url = URL.createObjectURL(file), img = new Image();
      img.src = url;
      await img.decode();
      x = { img, url, w: img.naturalWidth || 300, h: img.naturalHeight || 150 };
    } catch (e) { x = { error: e && e.message || "not found" }; }
    shelf.set(name, x);
    return x;
  }
  const keyOf = svg => { let a = 5381; for (const c of svg) a = (Math.imul(a, 33) ^ c.charCodeAt(0)) >>> 0; return "svg:" + a.toString(36) + svg.length; };      // a figure that stands in the text itself
  function picture(x, o) {
    const name = x.t === "svg" ? keyOf(x.s) : x.src, file = shelf.get(name);
    if (!file || file.error) {
      const box = make("span", { className: "missing" }, make("b", { textContent: "This figure is missing" }), " " + (x.src || "SVG"));
      if (o.missing) o.missing(box, name);
      return box;
    }
    const img = make("img", { className: "fig", src: file.url, alt: Exam.words(x.caption || "") || "Figure", width: file.w, height: file.h, draggable: false, decoding: "sync" });
    img.file = file;
    return img;
  }
  function figure(x, o) {                               // a figure with its caption
    const el = make("figure", {}, picture(x, o));
    if (x.width === "page") el.className = "edge"; else if (x.width) { el.style.width = x.width + "%"; el.classList.add("sized"); }
    if (x.caption) line(el.appendChild(make("figcaption")), Exam.inline(x.caption), o);
    return el;
  }

  // ---------------------------------------------------------------- text: o.link(n) makes a link of [[n]], a line of the student
  const TAG = { b: "b", i: "i", u: "u", sub: "sub", sup: "sup" };
  function words(el, s, o) {
    let at = 0;
    if (o.link) for (const m of s.matchAll(/\[\[(\d+)\]\]/g)) { el.append(s.slice(at, m.index), o.link(+m[1])); at = m.index + m[0].length; }
    el.append(s.slice(at));
  }
  function line(el, list, o = {}) {
    for (const x of list) {
      if (typeof x === "string") words(el, x, o);
      else if (x.t === "math") formula(el.appendChild(make(x.big ? "div" : "span", { className: x.big ? "d" : "m" })), x.s, x.big);
      else if (x.t === "code") el.append(make("code", { textContent: x.s }));
      else if (x.t === "br") el.append(make("br"));
      else if (x.t === "blank") { const b = el.appendChild(make("span", { className: "blank" })); b.style.width = clamp(x.n * 9, 64, 440) + "px"; }
      else if (x.t === "img") { const p = el.appendChild(picture(x, o)); if (x.width && x.width !== "page") p.style.width = x.width + "%"; }
      else line(el.appendChild(make(TAG[x.t])), x.in, o);
    }
    return el;
  }
  function blocks(el, list, o = {}) {
    for (const x of list) {
      if (x.t === "p") line(el.appendChild(make("p")), x.in, o);
      else if (x.t === "verse") line(el.appendChild(make("p", { className: "verse" })), x.in, o);
      else if (x.t === "h") line(el.appendChild(make("h" + clamp(x.level + 2, 4, 6))), x.in, o);
      else if (x.t === "math") formula(el.appendChild(make("div", { className: "d" })), x.s, true);
      else if (x.t === "code") el.append(make("pre", { textContent: x.s }));
      else if (x.t === "rule") el.append(make("hr"));
      else if (x.t === "quote") blocks(el.appendChild(make("blockquote")), x.blocks, o);
      else if (x.t === "list") { const l = el.appendChild(make(x.ordered ? "ol" : "ul", { className: x.wide ? "wide" : "" })); if (x.ordered && x.start !== 1) l.start = x.start; for (const y of x.items) { const li = l.appendChild(make("li")); if (!x.wide && y[0] && y[0].t === "p") { line(li, y[0].in, o); blocks(li, y.slice(1), o); } else blocks(li, y, o); } }
      else if (x.t === "table") {
        const t = make("table"), row = (cells, tag) => t.appendChild(make("tr", {}, ...cells.map((c, i) => { const e = make(tag); if (x.align[i]) e.style.textAlign = x.align[i]; return line(e, c, o); })));
        if (x.head) row(x.head, "th");
        x.rows.forEach(r => row(r, "td"));
        el.append(make("div", { className: "table" }, t));
      } else el.append(figure(x, o));
    }
    return el;
  }
  const print = (el, text, o) => blocks(el, Exam.blocks(text), o);
  function rich(el, text, o = {}) {                     // feedback: plain text with formulas, code and links to lines
    for (const t of Exam.tokens(String(text))) {
      if (t.t === "math") formula(el.appendChild(make(t.big ? "div" : "span", { className: t.big ? "d" : "m" })), t.s, t.big);
      else if (t.t === "code") el.append(make("code", { textContent: t.s.replace(/^`+\w*\n?|\n?`+$/g, "") }));
      else for (const s of t.s.split(/((?<![\p{L}\p{N}*])(?:\*\*[^\s*](?:[^*\n]*[^\s*])?\*\*|\*[^\s*](?:[^*\n]*[^\s*])?\*)(?![\p{L}\p{N}*]))/u)) {      // *words* and **words**; a star between numbers stays a star
        const m = /^(\*\*?)([^*]+)\1$/.exec(s);
        if (m) words(el.appendChild(make(m[1].length > 1 ? "b" : "i")), m[2], o);
        else words(el, s.replace(/\*\*(?=\S)|(?<=\S)\*\*/g, ""), o);
      }
    }
    return el;
  }

  // ---------------------------------------------------------------- the printed blocks of a question; all lengths are points on the paper
  function top(x, o) {                                  // the head of the exam: course, title, time and points, name, the table for the points, instructions
    const el = make("div", { className: "print top" }), facts = [x.version && say("version", x.version), x.minutes && say("minutes", x.minutes), pts(x.points)].filter(Boolean).join("  ·  "), cell = (q, text, cls) => { const c = make("td", { className: cls, textContent: text }); if (q) c.dataset.q = q; return c; };
    if (x.course) el.append(make("p", { className: "course", textContent: x.course }));
    el.append(make("h1", { textContent: x.title }), make("p", { className: "facts", textContent: facts }));
    if (x.conditions) line(el.appendChild(make("p", { className: "facts" })), Exam.inline(x.conditions), o);
    const name = el.appendChild(make("p", { className: "name" }, W.name + ":")), b = name.appendChild(make("span", { className: "blank" }));
    b.style.width = "260px";
    if (x.questions.length > 1) {                       // rows of up to 10 questions; the sum stands at the end
      const cells = [...x.questions.map(q => [q.n, q.n, q.points]), ["sum", W.total, x.points]], wide = cells.length > 11 ? Math.ceil(cells.length / Math.ceil(cells.length / 10)) : cells.length, t = make("table", { className: "score" });
      for (let i = 0; i < cells.length; i += wide) { const part = cells.slice(i, i + wide); t.append(make("tr", {}, ...part.map(c => cell("", c[1], "n"))), make("tr", {}, ...part.map(c => cell(c[0], "", "s"))), make("tr", {}, ...part.map(c => cell("", c[2], "of")))); }
      el.append(t);
    }
    if (x.intro) print(el.appendChild(make("div", { className: "text" })), x.intro, o);
    return el;
  }
  const mark = (el, n) => { el.dataset.head = n; return el; };                           // the number beside which the button "Clear" stands
  function head(q, o) {
    const h = make("h2", {}, mark(make("span", { textContent: say("question", q.n) }), q.n));
    if (q.title) line(h.appendChild(make("span", { className: "name" })), Exam.inline(q.title), o);
    h.append(make("span", { className: "pts", textContent: pts(q.points) }));
    return h;
  }
  function stem(q, o) {                                 // the number of the question, and the text before its first part
    const el = make("div", { className: "print stem" });
    if (q.before) print(el.appendChild(make("div", { className: "text before" })), q.before, o);
    el.append(head(q, o));
    if (q.stem) print(el.appendChild(make("div", { className: "text" })), q.stem, o);
    return el;
  }
  function part(q, p, o) {
    const el = q.whole ? stem(q, o) : make("div", { className: "print part" }), text = make("div", { className: "text" });
    if (!q.whole) { el.append(mark(make("span", { className: "label", textContent: p.label }), p.id), make("span", { className: "pts", textContent: pts(p.points) })); }
    if (p.title) line(text.appendChild(make("p", { className: "title" })), Exam.inline(p.title), o);
    print(text, p.lead, o);
    if (p.options.length) {                             // with a tail it is a choice whose reason is asked for, and so an open question
      const list = p.options.map(x => [x.key, Exam.blocks(x.text)]), long = Math.max(...p.options.map(x => Exam.figures(x.text).length ? 20 : x.text.replace(/\$[^$]*\$/g, "formula").length));
      const box = text.appendChild(make("div", { className: "options" + (long < 15 && list.length < 5 ? " four" : long < 38 ? " two" : "") }));
      for (const [key, b] of list) { const e = box.appendChild(make("div", { className: "opt" }, make("span", { className: "key", textContent: key }))); e.dataset.key = key; blocks(e.appendChild(make("div")), b, o); }
    }
    if (p.tail) print(text.appendChild(make("div", { className: "text" })), p.tail, o);
    el.append(text);
    return el;
  }

  // ---------------------------------------------------------------- the background of the space for writing
  const SIDE = [62, 538], STEP = { lines: 24, grid: 14, dots: 14, staff: 84 };
  function pattern(c, paper, k, x0, y0, x1, y1, down = 0, strong = 1) {      // from y0 to y1 of the space; (x0, down): the corner of the picture, seen from the start of the space
    const step = STEP[paper];
    if (!step) return;
    const X = x => (x - x0) * k, Y = y => (y - down) * k, a = SIDE[0], b = SIDE[1], thin = Math.max(1, 0.55 * k), snap = v => Math.round(v - thin / 2) + thin / 2;      // on whole pixels, so that the lines stay sharp
    c.save();
    c.globalAlpha *= strong;
    c.beginPath();
    c.rect(X(x0), Y(y0), (x1 - x0) * k, (y1 - y0) * k);
    c.clip();
    c.lineWidth = thin;
    c.strokeStyle = c.fillStyle = { lines: "#c5cede", grid: "#d6dce9", dots: "#aab4c8", staff: "#8b8f98" }[paper];
    c.beginPath();
    const from = Math.floor(y0 / step) * step;
    if (paper === "lines") for (let y = from; y <= y1; y += step) { c.moveTo(X(a), snap(Y(y))); c.lineTo(X(b), snap(Y(y))); }
    if (paper === "staff") for (let y = from; y <= y1; y += step) for (let i = 0; i < 5; i++) { c.moveTo(X(a), snap(Y(y + 28 + i * 7))); c.lineTo(X(b), snap(Y(y + 28 + i * 7))); }
    if (paper === "grid") { for (let y = from; y <= y1; y += step) { c.moveTo(X(a), snap(Y(y))); c.lineTo(X(b), snap(Y(y))); } for (let x = a; x <= b; x += step) { c.moveTo(snap(X(x)), Y(y0)); c.lineTo(snap(X(x)), Y(y1)); } }
    if (paper === "dots") { for (let y = from; y <= y1; y += step) for (let x = a; x <= b; x += step) { c.moveTo(X(x) + 0.8 * k, Y(y)); c.arc(X(x), Y(y), 0.8 * k, 0, 7); } c.fill(); } else c.stroke();
    c.restore();
  }

  // ---------------------------------------------------------------- from the print to a picture
  // The browser has already laid out the text. record() reads from there what stands where, play() draws it again at any size.
  const ruler = document.createElement("canvas").getContext("2d"), rise = new Map();
  function ascent(font) {
    if (!rise.has(font)) { ruler.font = font; const m = ruler.measureText("x"); rise.set(font, [m.fontBoundingBoxAscent, m.fontBoundingBoxAscent + m.fontBoundingBoxDescent]); }
    return rise.get(font);
  }
  function record(root) {
    const R = root.getBoundingClientRect(), k = R.width / root.offsetWidth || 1, out = [], range = document.createRange();
    const box = r => [(r.left - R.left) / k, (r.top - R.top) / k, r.width / k, r.height / k];
    const both = (a, b) => { if (!a) return b; const x = Math.max(a[0], b[0]), y = Math.max(a[1], b[1]); return [x, y, Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - x), Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - y)]; };
    function text(node, css, cut) {
      const font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`, [up, tall] = ascent(font);
      const put = (a, b) => {
        range.setStart(node, a);
        range.setEnd(node, b);
        const list = range.getClientRects();
        if (!list.length) return;
        if (list.length > 1 && b - a > 1) { let i = a; for (const c of node.data.slice(a, b)) { put(i, i + c.length); i += c.length; } return; }      // a long word, or a language without spaces, goes on in the next line
        const [x, y, w, h] = box(list[0]);
        if (w > 0) out.push({ t: "text", s: node.data.slice(a, b), x, y: y + (h - tall) / 2 + up, font, color: css.color, cut });
      };
      for (const m of node.data.matchAll(/\S+/g)) put(m.index, m.index + m[0].length);
    }
    function drawing(svg, css, cut) {                   // roots, brackets and arrows of a formula
      const b = box(svg.getBoundingClientRect()), v = (svg.getAttribute("viewBox") || `0 0 ${b[2]} ${b[3]}`).split(/[\s,]+/).map(Number), fit = svg.getAttribute("preserveAspectRatio") || "", s = /none/.test(fit) ? [b[2] / v[2], b[3] / v[3]] : Array(2).fill((/slice/.test(fit) ? Math.max : Math.min)(b[2] / v[2], b[3] / v[3]));
      const x = b[0] + (/xMin/.test(fit) ? 0 : /xMax/.test(fit) ? b[2] - v[2] * s[0] : (b[2] - v[2] * s[0]) / 2);
      cut = both(cut, b);
      for (const p of svg.querySelectorAll("path")) out.push({ t: "path", d: new Path2D(p.getAttribute("d")), m: [s[0], 0, 0, s[1], x - v[0] * s[0], b[1] - v[1] * s[1]], color: css.color, cut });
      for (const l of svg.querySelectorAll("line")) { const at = (a, n) => { const t = l.getAttribute(a) || "0"; return t.endsWith("%") ? parseFloat(t) / 100 * n : parseFloat(t); }; out.push({ t: "line", a: [b[0] + at("x1", b[2]), b[1] + at("y1", b[3])], b: [b[0] + at("x2", b[2]), b[1] + at("y2", b[3])], w: parseFloat(getComputedStyle(l).strokeWidth) || 0.7, color: css.color, cut }); }
    }
    function walk(el, cut) {
      const css = getComputedStyle(el);
      if (css.display === "none" || css.visibility === "hidden" || el.matches(".katex-mathml,.vh")) return;
      if (el.localName === "svg") return drawing(el, css, cut);
      const b = box(el.getBoundingClientRect());
      if (el.localName === "img") { if (el.file) out.push({ t: "img", img: el.file.img, b, cut }); return; }
      if (el !== root) {
        const [t, r, d, l] = ["Top", "Right", "Bottom", "Left"].map(s => css[`border${s}Style`] === "none" ? 0 : parseFloat(css[`border${s}Width`])), clear = /^(transparent|rgba\(.*, 0\))$/.test(css.backgroundColor);
        if (!clear) out.push({ t: "area", b, color: css.backgroundColor, cut });
        if (t && css.borderTopLeftRadius === "50%") out.push({ t: "ring", b, w: t, color: css.borderTopColor, cut });
        else for (const [w, c, x] of [[t, css.borderTopColor, [b[0], b[1], b[2], t]], [d, css.borderBottomColor, [b[0], b[1] + b[3] - d, b[2], d]], [l, css.borderLeftColor, [b[0], b[1], l, b[3]]], [r, css.borderRightColor, [b[0] + b[2] - r, b[1], r, b[3]]]]) if (w) out.push({ t: "area", b: x, color: c, cut });
      }
      if (css.overflowX !== "visible") cut = both(cut, b);
      for (const n of el.childNodes) if (n.nodeType === 3) { if (n.data.trim()) text(n, css, cut); } else if (n.nodeType === 1) walk(n, cut);
      if (el.localName === "li") { const o = el.parentElement, i = [...o.children].indexOf(el), f = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`, first = out.find(x => x.t === "text" && x.y > b[1] && x.y < b[1] + b[3] + 2); if (first) out.push({ t: "text", s: o.localName === "ol" ? `${(o.start || 1) + i}.` : "•", x: b[0] - (o.localName === "ol" ? 16 : 11), y: first.y, font: f, color: css.color, cut }); }      // the browser prints the number of an item itself
    }
    walk(root, null);
    return out;
  }
  function play(c, list, k, x0 = 0, y0 = 0, alpha = 1) {      // (x0, y0): the corner of the picture, seen from the print
    c.save();
    c.scale(k, k);
    c.translate(-x0, -y0);
    c.textAlign = "left";
    c.textBaseline = "alphabetic";
    for (const x of list) {
      c.save();
      c.globalAlpha = alpha;
      if (x.cut) { c.beginPath(); c.rect(...x.cut); c.clip(); }
      c.fillStyle = c.strokeStyle = x.color || "#000";
      if (x.t === "text") { c.font = x.font; c.fillText(x.s, x.x, x.y); }
      else if (x.t === "area") c.fillRect(...x.b);
      else if (x.t === "ring") { c.lineWidth = x.w; c.beginPath(); c.ellipse(x.b[0] + x.b[2] / 2, x.b[1] + x.b[3] / 2, (x.b[2] - x.w) / 2, (x.b[3] - x.w) / 2, 0, 0, 7); c.stroke(); }
      else if (x.t === "path") { c.transform(...x.m); c.fill(x.d); }
      else if (x.t === "line") { c.lineWidth = x.w; c.beginPath(); c.moveTo(...x.a); c.lineTo(...x.b); c.stroke(); }
      else if (x.t === "img") c.drawImage(x.img, ...x.b);
      c.restore();
    }
    c.restore();
  }

  return { make, load, keyOf, print, rich, formula, top, stem, part, pattern, record, play, say, pts, code, SIDE, STEP, words: (language, own) => (W = { ...WORDS[code(language)], ...own }), get W() { return W; }, shelf };
})();
