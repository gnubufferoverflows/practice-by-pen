// Reads an exam file (Markdown, see docs/exam-format.md). penlib/exam.py does the same for the command line; tests/parsers.js compares both.
// Exam.parse(text)   -> { title, meta, intro, questions: [{ n, title, points, before, stem, parts: [...] }], problems }
// Exam.blocks(text)  -> the pieces of a text: paragraphs, lists, tables, formulas, figures ... (type.js prints them)
const Exam = (() => {
  "use strict";
  // ---------------------------------------------------------------- the structure of an exam
  const HEAD = /^(#{1,6})\s+(.+?)\s*#*\s*$/, FENCE = /^\s{0,3}(`{3,}|~{3,})(.*)$/;
  const QUESTION = /^(?:question|problem|exercise|task|aufgabe|frage|übung|exercice|problème|pregunta|ejercicio|problema|domanda|esercizio|questão|pergunta|exercício|vraag|opgave|oefening|问题|題目|题目|問題|问|题|問|題|문제)\s*(?:(?:no|nr)\.?\s*|[#№]\s*)?(\d+)(?![\p{L}\d]|[.,]\d)\s*[.:)、：]?\s*(.*)$/iu;
  const NUMBERED = /^(?:第\s*(\d+)\s*[题題问問]|(?!(?:part|section|chapter|unit|teil|abschnitt|kapitel|partie|parte|sección|seção|sezione|deel|page|figure|table)\b)(?:\p{L}[\p{L}.]*\s+)?(\d+)(?![\p{L}\d]|[.,]\d))\s*[.:)、：]?\s*(.*)$/iu;      // "3. Cells (10 points)": a question, too, if there are points
  const PART = /^(?:part\s+)?(?:(\d+)\.(\d+)(?![\d.])[.:)]?|(\d+)?\s*\(([a-z])\)|(\d+)?([a-z])[.:)](?=\s|$)|(\d+)?([a-z])(?=\s*(?:$|[([])))\s*(.*)$/;
  const FIELDS = [["answer", "answer|antwort|réponse|respuesta|risposta|resposta|antwoord|答案|정답"], ["solution", "solution|lösung|solución|soluzione|solução|oplossing|uitwerking|解答|解析|풀이"], ["marking", "marking|bewertung|barème|评分标准|評分標準|採点基準|채점 기준"],
    ["hint", "hint|hinweis|tipp|indice|pista|suggerimento|dica|提示|ヒント|힌트"], ["space", "space"], ["paper", "paper"], ["check", "check"]], some = n => FIELDS.slice(0, n).map(f => f[1]).join("|");      // the names are English; the most usual words of other languages are understood, too, so that no solution is printed by mistake
  const FIELD = new RegExp(`^(${some(7)})(?:s|\\s+scheme|\\s+notes?)?\\s*(?:[:：]\\s*(.*))?$`, "i"), BOLD = new RegExp(`^\\*\\*(${some(3)})s?\\s*[:：]?\\s*\\*\\*\\s*[:：]?\\s*(.*)$`, "i");
  const fieldOf = word => FIELDS.find(f => f[1].split("|").includes(word.toLowerCase()))[0];
  const POINTS = [/\s*[([（]\s*(\d+(?:[.,]\d+)?)\s*(?:points?|pts?\.?|marks?|p\.?|punkte?|pkt\.?|puntos?|punt[io]|pontos?|punten|балл[а-я]*|分|點|点|점)?\s*[)\]）]\s*$/i, /\s*[-–—:,]?\s*(\d+(?:[.,]\d+)?)\s*(?:points?|pts?\.?|marks?|punkte?|puntos?|punt[io]|pontos?|punten|分|點|点|점)\s*$/i];
  const OPTION = /^\s{0,3}(?:[-*+]\s+)?(?:\*\*)?\(?([A-Z])[.)](?:\*\*)?(?:\s+(\S.*)|\s*)$/, LOOSE = /^\s{0,3}(?:\*\*)?(?:\(?[a-h]\)|\d{1,2}\.\d{1,2}[.)]?)(?:\*\*)?\s+\S/;
  const LONG = ["answer", "solution", "hint", "marking"];                 // fields with a text of their own
  const PAPER = { blank: "blank", plain: "blank", lines: "lines", lined: "lines", ruled: "lines", grid: "grid", squared: "grid", squares: "grid", dots: "dots", dotted: "dots", staff: "staff", music: "staff" };
  const LINE = 24, SIZE = { none: 0, small: 72, medium: 168, large: 336 }, TALLEST = 2400;       // points

  function points(text) {                               // "Cells (5 points)" -> ["Cells", 5]
    for (const re of POINTS) { const m = re.exec(text); if (m) return [text.slice(0, m.index).trim(), parseFloat(m[1].replace(",", "."))]; }
    return [text.trim(), null];
  }
  function space(text) {                                // "12 lines, grid" -> { h: 288, paper: "grid", odd: [] }
    let s = String(text).toLowerCase();
    const out = { h: null, paper: null, odd: [] }, take = re => { const m = re.exec(s); if (m) s = s.replace(m[0], " "); return m; };
    let m = take(/(\d+(?:[.,]\d+)?)\s*(lines?|cm|mm|pages?)\b/);
    if (m) out.h = parseFloat(m[1].replace(",", ".")) * { l: LINE, c: 28.35, m: 2.835, p: 672 }[m[2][0]];
    else if (take(/\bhalf\s+(?:a\s+)?page\b/)) out.h = 336;
    else if (take(/\b(?:(?:full|whole|one|a)\s+)?page\b/)) out.h = 672;
    else if ((m = take(/\b(none|small|medium|large)\b/))) out.h = SIZE[m[1]];
    for (const w of s.match(/[a-z]+/g) || []) if (PAPER[w]) out.paper = PAPER[w]; else if (!["and", "of", "with", "paper"].includes(w)) out.odd.push(w);
    if (out.h !== null) out.h = Math.round(Math.min(TALLEST, out.h));
    return out;
  }
  function letters(answer) {                            // "B", "A, C", "B. Ribosome" -> the letters
    const m = /^([A-Z](?:\s*(?:,|;|&|\+|\/|and)\s*[A-Z])*)(?=[\s.:)]|$)/.exec(String(answer).replace(/[*$(]/g, " ").trim());
    return m ? m[1].match(/[A-Z]/g) : null;
  }

  const version = s => { s = String(s || "").trim(); return s.length === 1 ? s.toUpperCase() : s; };      // "b" and "B" are the same version
  function parse(source, course = {}) {                 // course: what course.md says, for example the paper style for all exams
    const rows = String(source).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n"), problems = [], meta = {};
    const error = (line, text) => problems.push({ line, level: "error", text }), warn = (line, text) => problems.push({ line, level: "warning", text });
    const X = { title: "", meta, intro: [], questions: [], problems };
    let i = 0;
    while (i < rows.length && !rows[i].trim()) i++;
    if (/^---\s*$/.test(rows[i] || "")) {                // the block at the top: "key: value"
      const from = ++i;
      for (; i < rows.length && !/^(---|\.\.\.)\s*$/.test(rows[i]); i++) {
        const m = /^\s*([A-Za-z][\w -]*?)\s*:\s*(.*?)\s*$/.exec(rows[i]);
        if (m) meta[m[1].toLowerCase()] = m[2].replace(/^(["'])(.*)\1$/, "$2"); else if (rows[i].trim() && !/^\s*#/.test(rows[i])) warn(i + 1, `This line is not of the form "key: value": ${rows[i].trim()}`);
      }
      if (i >= rows.length) { error(from, "The block at the top begins with --- but does not end with ---."); i = from; } else i++;
    }
    X.title = meta.title || "";
    X.version = version(meta.version);

    let q = null, p = null, body = X.intro, level = 0, before = [], fence = null;
    const newPart = (id, label, title, pts, line) => { p = { id, label, title, points: pts, line, text: [], answer: null, solution: null, hint: null, marking: null, space: null, paper: null, heads: [] }; q.parts.push(p); body = p.text; return p; };
    const own = line => {                               // a question without parts is one part
      const x = newPart(q.n, "", "", q.points, line);
      x.text = q.stem; q.stem = []; q.whole = true;
      return x;
    };
    for (; i < rows.length; i++) {
      const row = rows[i], line = i + 1, f = FENCE.exec(row);
      if (f) { if (!fence) fence = f[1]; else if (f[1][0] === fence[0] && f[1].length >= fence.length && !f[2].trim()) fence = null; body.push(row); continue; }
      const h = fence ? null : HEAD.exec(row);
      if (!h) {
        const b = !fence && q && BOLD.exec(row), k = b && fieldOf(b[1]);      // "**Answer:** B" instead of a heading, if this field is not there yet
        if (b && !(p && p[k])) { const x = p || own(line); body = x[k] = b[2] ? [b[2]] : []; } else body.push(row);
        continue;
      }
      const text = h[2].replace(/^\*\*(.*)\*\*$/, "$1").trim();
      let m = QUESTION.exec(text), name = m && m[2], n = m && m[1];
      if (!m && h[1].length === (level || 2) && (m = NUMBERED.exec(text))) { [n, name] = [m[1] || m[2], m[3]]; if (points(name)[1] === null) m = null; }
      if (m) {
        const [title, pts] = points(name);
        q = { n: String(+n), title: title.replace(/^[-–—:.\s]+/, ""), points: pts, line, before, stem: [], parts: [], space: null, paper: null, separate: null, whole: false };
        if (!level) level = h[1].length;
        X.questions.push(q);
        p = null; before = []; body = q.stem;
        continue;
      }
      if (q && (m = FIELD.exec(text))) {
        const k = fieldOf(m[1]), value = (m[2] || "").trim();
        if (LONG.includes(k)) {
          const x = p || own(line);
          if (x[k]) warn(line, `${x.id} has the field "${m[1]}" twice.`);
          body = x[k] = value ? [value] : [];
        } else {
          const x = p || q, id = p ? p.id : "Question " + q.n;
          if (!value) warn(line, `Write the value behind the colon, for example "Space: 8 lines".`);
          else if (k === "check") { if (/together|whole/i.test(value)) q.separate = false; else if (/part|separate|each/i.test(value)) q.separate = true; else warn(line, `Question ${q.n}: "Check" can be "parts" or "together", not "${value}".`); }
          else {
            const s = space(value);
            if (s.odd.length) warn(line, `${id}: "${value}" is not understood completely (${s.odd.join(", ")}).`);
            if (s.h !== null) x.space = s.h;
            if (s.paper) x.paper = s.paper;
          }
          body = p ? p.text : q.stem;
        }
        continue;
      }
      if (q && (m = PART.exec(text))) {
        const number = m[1] || m[3] || m[5] || m[7], letter = m[4] || m[6] || m[8], [title, pts] = points(m[9]);
        const id = m[2] ? `${+m[1]}.${+m[2]}` : q.n + letter;
        if (number && String(+number) !== q.n) error(line, `The part "${text}" stands under question ${q.n}.`);
        if (q.whole) { error(line, `Question ${q.n}: the part ${id} comes after an answer or a solution of the whole question.`); q.whole = false; }
        newPart(id, m[2] ? id : `(${letter})`, title.replace(/^[-–—:.\s]+/, ""), pts, line);
        continue;
      }
      if (!q && !X.title && h[1].length === 1) { X.title = text; continue; }
      if (!q && h[1].length === 1 && text === X.title) continue;      // the title stands in the block at the top, too
      if (q && h[1].length <= level) { before = [row]; body = before; p = null; continue; }      // a new section: it is printed above the next question
      if (q && points(text)[1] !== null) error(line, `The heading "${text}" is not understood. A question is "## Question 2 (10 points)", a part "### 2.1 (5 points)" or "### (a) (5 points)".`);
      if (p) p.heads.push(text);
      body.push(row);
    }
    if (fence) error(rows.length, "A code block or figure (```) does not end.");

    // ---------- put it in order, and look for mistakes ----------
    const clean = list => list === null ? "" : list.join("\n").replace(/^(?:[ \t]*\n)+|\s+$/g, "");
    X.intro = clean(X.intro);
    if (!X.title) { X.title = "Practice exam"; warn(1, "The exam has no title."); }
    if (!X.questions.length) error(1, 'There is no question. A question begins with a heading such as "## Question 1 (20 points)".');
    if (clean(before)) warn(rows.length, `Nothing follows after the heading "${before[0].replace(/^#+\s*/, "")}".`);
    const paper = space(meta.paper || course.paper || "").paper, seen = new Set();
    X.paper = paper || "blank";
    X.questions.forEach((q, k) => {
      if (!q.parts.length) { p = null; const x = { id: q.n, label: "", title: "", points: q.points, line: q.line, text: q.stem, answer: null, solution: null, hint: null, marking: null, space: null, paper: null, heads: [] }; q.parts.push(x); q.stem = []; q.whole = true; }
      q.before = clean(q.before);
      q.stem = clean(q.stem);
      if (q.n !== String(k + 1)) error(q.line, `Question ${q.n} should be question ${k + 1}: the questions are numbered 1, 2, 3 ...`);
      let sum = 0;
      for (const p of q.parts) {
        for (const f of ["text", ...LONG]) p[f] = clean(p[f]);
        if (seen.has(p.id)) error(p.line, `The number ${p.id} is there twice.`);
        seen.add(p.id);
        Object.assign(p, kindOf(p.text));
        if (p.points === null) error(p.line, q.whole ? `Question ${q.n} has no points: write "## Question ${q.n} (10 points)".` : `${p.id} has no points: write them behind the number, "### ${p.id} (5 points)".`);
        else { sum += p.points; if (p.points <= 0 || p.points * 2 % 1) error(p.line, `${p.id}: ${p.points} points are not possible. Use steps of 0.5.`); }
        if (!p.text && !q.stem && !p.title) error(p.line, `${p.id} has no text.`);
        const own = p.answer.split("\n")[0], keys = p.options.length ? letters(p.answer) : null;
        if (p.kind === "choice") {
          if (!p.answer) error(p.line, `${p.id} has no answer: write "#### Answer: B" below the options.`);
          else if (!keys) error(p.line, `${p.id}: the answer of a choice question is a letter, not "${own}".`);
          else for (const c of keys) if (!p.options.some(o => o.key === c)) error(p.line, `${p.id}: the answer is ${c}, but there is no option ${c}.`);
        } else if (p.kind === "blank" && p.answer) { const n = p.answer.split(/;|\n/).filter(x => x.trim()).length; if (n > 1 && n !== p.blanks) warn(p.line, `${p.id} has ${p.blanks} blank${p.blanks > 1 ? "s" : ""} but ${n} answers.`); }
        p.keys = p.kind === "choice" ? keys || [] : [];
        if (!p.solution) {
          const head = p.heads.length ? ` The heading "${p.heads.at(-1)}" is printed as text.` : "";
          if (p.kind !== "open" && p.answer) warn(p.line, `${p.id} has an answer but no reason: add it below "#### Solution".${head}`); else error(p.line, `${p.id} has no solution: write it below "#### Solution".${head}`);
        }
        delete p.heads;
        if (q.whole && p.text.split("\n").filter(r => LOOSE.test(r)).length > 1) warn(p.line, `Question ${q.n} has lines that look like parts. A part is a heading, "### ${q.n}.1 (5 points)", and an option of a choice begins with a capital letter, "A. ...".`);
        p.paper = p.paper || q.paper || X.paper;
        const h = p.space ?? q.space;
        p.space = h ?? { choice: 0, blank: 28 }[p.kind] ?? Math.ceil(Math.min(480, Math.max(110, 70 + 13 * (p.points || 0))) / LINE) * LINE;
        for (const f of ["text", ...LONG]) for (const t of odd(p[f])) warn(p.line, `${p.id}, ${f}: ${t}`);
      }
      for (const t of [...odd(q.stem), ...odd(q.before)]) warn(q.line, `Question ${q.n}: ${t}`);
      if (q.points === null) q.points = sum; else if (!q.whole && Math.abs(sum - q.points) > 1e-9) error(q.line, `Question ${q.n} has ${q.points} points, but its parts have ${sum} together.`);
      const quick = q.parts.every(p => p.kind !== "open");
      if (q.separate === null) q.separate = q.parts.length > 1 && (quick || q.parts.length > 4);
    });
    X.points = X.questions.reduce((n, q) => n + (q.points || 0), 0);
    problems.sort((a, b) => a.line - b.line);
    return X;
  }

  function kindOf(text) {                               // the options of a choice question, or the number of blanks
    const rows = text.split("\n"), options = [];
    let fence = false, from = -1, to = -1;
    for (let i = 0; i < rows.length; i++) {
      if (FENCE.test(rows[i])) { fence = !fence; if (from >= 0 && options.length) options.at(-1).text.push(rows[i]); continue; }
      const m = fence ? null : OPTION.exec(rows[i]);
      if (m && m[1] === String.fromCharCode(65 + options.length) && (from < 0 || to < 0)) { if (from < 0) from = i; options.push({ key: m[1], text: m[2] ? [m[2]] : [] }); continue; }
      if (from < 0 || to >= 0) continue;
      if (fence || (rows[i].trim() && (/^\s{2,}/.test(rows[i]) || rows[i - 1].trim() || !options.at(-1).text.some(x => x.trim())))) options.at(-1).text.push(rows[i].replace(/^\s{2,4}/, "")); else if (rows[i].trim()) to = i; else options.at(-1).text.push("");
    }
    const real = options.length > 1;
    if (to < 0) to = rows.length;
    const lead = real ? rows.slice(0, from).join("\n").trim() : text, tail = real ? rows.slice(to).join("\n").trim() : "", list = real ? options.map(o => ({ key: o.key, text: o.text.join("\n").trim() })) : [];
    const blanks = tokens(text).filter(t => t.t === "text").reduce((n, t) => n + (t.s.match(/_{3,}/g) || []).length, 0);
    return { kind: real && !tail ? "choice" : !real && blanks ? "blank" : "open", options: list, lead, tail, blanks };
  }
  function odd(text) {                                  // a formula that begins and does not end, a figure that is not one
    const out = [];
    for (const t of tokens(text)) if (t.t === "text") {
      const s = t.s, cut = i => s.slice(i, i + 40).replace(/\s+/g, " ").trim();
      for (const m of s.matchAll(/(?<!\\)\$\$|\\\[|\\\(/g)) out.push(`a formula begins with ${m[0]} and does not end: ${cut(m.index)}`);
      const good = new Set([...s.matchAll(FIGURE)].map(m => m.index));
      for (const m of s.matchAll(/!\[/g)) if (!good.has(m.index)) out.push(`this figure is not written as ![caption](figures/name.png "what it shows"): ${cut(m.index)}`);
    }
    return out;
  }
  function split(text) {                                // several exams in one text: each one begins with its own block "---, title: ..."
    const rows = String(text).replace(/\r\n?/g, "\n").split("\n"), out = [[]];
    let fence = null;
    rows.forEach((row, i) => {
      const f = FENCE.exec(row);
      if (f) { if (!fence) fence = f[1]; else if (f[1][0] === fence[0] && f[1].length >= fence.length && !f[2].trim()) fence = null; }
      if (!fence && /^---\s*$/.test(row) && /^\s*(title|course)\s*:/i.test(rows[i + 1] || "") && out.at(-1).some(x => x.trim())) out.push([]);
      out.at(-1).push(row);
    });
    return out.map(x => x.join("\n")).filter(x => x.trim());
  }

  // ---------------------------------------------------------------- formulas, code and text
  // A formula stands between $ and $ (or \( and \)), a large one between $$ and $$ (or \[ and \]). "$5 and $7" is no formula: there is no space behind
  // the first $ of a formula, and no space before and no digit behind the last one.
  function tokens(text) {
    const out = [], s = String(text);
    let from = 0, i = 0;
    const put = (t, end) => { if (i > from) out.push({ t: "text", s: s.slice(from, i) }); out.push(t); i = from = end; };
    while (i < s.length) {
      const c = s[i];
      if (c === "\\") {
        const close = s[i + 1] === "(" ? "\\)" : s[i + 1] === "[" ? "\\]" : "", end = close ? s.indexOf(close, i + 2) : -1;
        if (end > 0) put({ t: "math", s: s.slice(i + 2, end).trim(), big: close === "\\]" }, end + 2); else i += 2;
        continue;
      }
      if (c === "`") {
        const run = /^`+/.exec(s.slice(i))[0], fenced = run.length > 2 && /(^|\n)\s*$/.test(s.slice(0, i)), end = fenced ? s.slice(i + 3).search(new RegExp("\\n\\s*" + run)) : -1;
        if (fenced) { const stop = end < 0 ? s.length : i + 3 + end + /^\n\s*`+/.exec(s.slice(i + 3 + end))[0].length; put({ t: "code", s: s.slice(i, stop), fence: true }, stop); continue; }
        const at = s.indexOf(run, i + run.length);
        if (at > 0 && !/\n\s*\n/.test(s.slice(i, at))) put({ t: "code", s: s.slice(i + run.length, at).trim() }, at + run.length); else i += run.length;
        continue;
      }
      if (c === "$") {
        if (s[i + 1] === "$") { const end = s.indexOf("$$", i + 2); if (end > i + 2) put({ t: "math", s: s.slice(i + 2, end).trim(), big: true }, end + 2); else i += 2; continue; }
        const end = /\S/.test(s[i + 1] || "") ? closing(s, i + 1) : -1;
        if (end > 0) put({ t: "math", s: s.slice(i + 1, end), big: false }, end + 1); else i++;
        continue;
      }
      i++;
    }
    if (from < s.length) out.push({ t: "text", s: s.slice(from) });
    return out;
  }
  function closing(s, i) {
    for (; i < s.length; i++) {
      if (s[i] === "\\") { i++; continue; }
      if (s[i] === "\n" && /^\n\s*\n/.test(s.slice(i, i + 40))) return -1;      // not across paragraphs
      if (s[i] === "$") return /\S/.test(s[i - 1]) && !/\d/.test(s[i + 1] || "") ? i : -1;      // the next $ decides
    }
    return -1;
  }

  // ---------------------------------------------------------------- Markdown: blocks
  const captionOf = s => s.replace(/\{[^}]*\}\s*$/, "").trim().replace(/^"(.*)"$/, "$1");      // the words behind ```svg
  const FIGURE = /!\[((?:[^\]\\]|\\.)*)\]\(\s*<?([^\s)>]+)>?(?:\s+"([^"]*)")?\s*\)(?:\{[^}]*\})?/g;
  const ITEM = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/, IMAGE = /^!\[((?:[^\]\\]|\\.)*)\]\(\s*<?([^\s)>]+)>?(?:\s+"([^"]*)")?\s*\)\s*(?:\{([^}]*)\})?$/;
  const widthOf = s => { const m = /width\s*=\s*"?(?:(\d+(?:\.\d+)?)\s*%|(page))/.exec(s || ""); return !m ? null : m[2] || Math.min(100, +m[1]); };      // per cent of the text, or "page": from edge to edge of the paper
  function blocks(text) {
    const rows = String(text).split("\n"), out = [];
    let par = [];
    const flush = () => { if (par.length) out.push({ t: "p", in: inline(par.join("\n")) }); par = []; };
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i], f = FENCE.exec(row);
      let m;
      if (f) {                                          // code, a figure, a verse
        flush();
        const list = [];
        for (i++; i < rows.length && !new RegExp("^\\s{0,3}" + f[1][0] + "{" + f[1].length + ",}\\s*$").test(rows[i]); i++) list.push(rows[i]);
        const [, kind, rest] = /^\s*([\w+#-]*)\s*(.*)$/.exec(f[2]);
        if (kind === "svg") { const w = widthOf(rest); out.push({ t: "svg", s: list.join("\n"), caption: captionOf(rest), width: w }); }
        else if (kind === "verse") out.push({ t: "verse", in: inline(list.map(x => x.trimEnd()).join("\\\n")) });
        else if (kind === "math") out.push({ t: "math", s: list.join("\n").trim() });
        else out.push({ t: "code", s: list.join("\n") });
        continue;
      }
      if (!row.trim()) { flush(); continue; }
      const open = /^\s*(\$\$|\\\[)/.exec(row);
      if (open) {                                       // a formula on lines of its own
        const close = open[1] === "$$" ? "$$" : "\\]", start = row.indexOf(open[1]) + 2, list = [];
        let rest = row.slice(start), j = i, end = rest.indexOf(close);
        while (end < 0 && j + 1 < rows.length && rows[j + 1].trim()) { list.push(rest); rest = rows[++j]; end = rest.indexOf(close); }
        if (end >= 0 && /^[\s.,;:]*$/.test(rest.slice(end + 2))) { flush(); const dot = rest.slice(end + 2).trim(); out.push({ t: "math", s: [...list, rest.slice(0, end)].join("\n").trim() + (dot ? "\\text{" + dot + "}" : "") }); i = j; continue; }
      }
      if ((m = HEAD.exec(row))) { flush(); out.push({ t: "h", level: m[1].length, in: inline(m[2]) }); continue; }
      if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(row) && !(/^\s*_{3,}\s*$/.test(row))) { flush(); out.push({ t: "rule" }); continue; }      // a row of ____ is a blank, not a rule
      if ((m = IMAGE.exec(row.trim()))) { flush(); out.push({ t: "img", src: m[2], caption: m[1].replace(/\\(.)/g, "$1"), about: m[3] || "", width: widthOf(m[4]) }); continue; }
      if (/^\s{0,3}>/.test(row)) { flush(); const list = []; for (; i < rows.length && /^\s{0,3}>/.test(rows[i]); i++) list.push(rows[i].replace(/^\s{0,3}>\s?/, "")); i--; out.push({ t: "quote", blocks: blocks(list.join("\n")) }); continue; }
      if (row.includes("|") && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(rows[i + 1] || "") && (rows[i + 1] || "").includes("-") && (rows[i + 1].includes("|") || cells(row).length === 1)) {
        flush();
        const align = cells(rows[i + 1]).map(c => c.startsWith(":") ? c.endsWith(":") ? "center" : "left" : c.endsWith(":") ? "right" : ""), head = cells(row).map(inline), body = [];
        for (i += 2; i < rows.length && rows[i].includes("|") && rows[i].trim(); i++) body.push(cells(rows[i]).map(inline));
        i--;
        out.push({ t: "table", align, head: head.some(c => c.length) ? head : null, rows: body });
        continue;
      }
      if ((m = ITEM.exec(row)) && (!par.length || !/\d/.test(m[2]) || /^1[.)]/.test(m[2]))) {
        flush();
        const deep = m[1].length, ordered = /\d/.test(m[2]), items = [], start = ordered ? parseInt(m[2], 10) : 1;
        let item = null, inner = 0, wide = false;
        for (; i < rows.length; i++) {
          const x = ITEM.exec(rows[i]);
          if (x && x[1].length <= deep + 1 && /\d/.test(x[2]) === ordered) { item = [x[3]]; items.push(item); inner = rows[i].length - x[3].length; continue; }
          const indent = /^\s*/.exec(rows[i])[0].length;
          if (!rows[i].trim()) { const next = rows.slice(i + 1).find(r => r.trim()) || "", y = ITEM.exec(next); if (/^\s*/.exec(next)[0].length > deep + 1 || (y && y[1].length <= deep + 1 && /\d/.test(y[2]) === ordered)) { item.push(""); wide = true; continue; } break; }
          if (indent <= deep && (HEAD.test(rows[i]) || FENCE.test(rows[i]) || x)) break;
          if (indent <= deep && !item.at(-1).trim()) break;
          item.push(rows[i].slice(Math.min(indent, Math.max(inner, deep + 2))));
        }
        i--;
        out.push({ t: "list", ordered, start, wide, items: items.map(x => blocks(x.join("\n"))) });
        continue;
      }
      par.push(row);
    }
    flush();
    return out;
  }
  function cells(row) {                                 // "| a | $|x|$ |" -> ["a", "$|x|$"]
    let out = [""];
    for (const t of tokens(row.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, ""))) {
      if (t.t !== "text") { out[out.length - 1] += t.t === "math" ? (t.big ? `$$${t.s}$$` : `$${t.s}$`) : "`" + t.s + "`"; continue; }
      const parts = t.s.split(/(?<!\\)\|/);
      out[out.length - 1] += parts[0];
      out.push(...parts.slice(1));
    }
    return out.map(c => c.replace(/\\\|/g, "|").trim());
  }

  // ---------------------------------------------------------------- Markdown: inside a line
  const TAG = /^<(\/?)(sub|sup|u|b|i|br|em|strong)\s*\/?>/i, SAME = { em: "i", strong: "b" };
  function inline(text) {
    const flat = [];                                    // text in pieces; formulas and code are already found and are not read again
    for (const t of tokens(text)) flat.push(t.t === "text" ? t.s : t);
    const root = { in: [] }, stack = [root];
    const top = () => stack.at(-1), add = x => { const list = top().in; if (typeof x === "string" && typeof list.at(-1) === "string") list[list.length - 1] += x; else if (x !== "") list.push(x); };
    const close = k => { while (stack.length > k + 1) { const x = stack.pop(); x.raw ? (add(x.raw), x.in.forEach(add)) : add({ t: x.t, in: x.in }); } };      // a sign without a partner is only a sign
    flat.forEach((s, n) => {
      if (typeof s !== "string") return add(s.t === "math" ? { t: "math", s: s.s, big: s.big } : { t: "code", s: s.s });
      const before = k => k ? s[k - 1] : n ? "x" : " ", after = k => k < s.length ? s[k] : n < flat.length - 1 ? "x" : " ";
      for (let i = 0; i < s.length;) {
        const c = s[i], rest = s.slice(i);
        let m;
        if (c === "\\") { if (s[i + 1] === "\n") add({ t: "br" }); else add(/[!-/:-@[-`{-~]/.test(s[i + 1] || "") ? s[i + 1] : c); i += /[!-/:-@[-`{-~\n]/.test(s[i + 1] || "") ? 2 : 1; continue; }
        if ((m = /^_{3,}/.exec(rest))) { add({ t: "blank", n: m[0].length }); i += m[0].length; continue; }
        if (c === "*" || (c === "_" && !(/\w/.test(before(i)) && /\w/.test(after(i + (rest[1] === "_" ? 2 : 1)))))) {
          const mark = rest.startsWith("**") ? "**" : rest.startsWith("__") ? "__" : c, t = mark.length > 1 ? "b" : "i", at = stack.findLastIndex(x => x.raw === mark);
          if (at > 0 && /\S/.test(before(i))) { const x = stack[at]; close(at); stack.pop(); add({ t, in: x.in }); } else if (/\S/.test(after(i + mark.length))) stack.push({ t, raw: mark, in: [] }); else add(mark);
          i += mark.length;
          continue;
        }
        if (c === "<" && (m = TAG.exec(rest))) {
          const name = m[2].toLowerCase(), t = SAME[name] || name, at = stack.findLastIndex(x => x.t === t && !x.raw);
          if (t === "br") add({ t: "br" }); else if (!m[1]) stack.push({ t, in: [] }); else if (at > 0) { const x = stack[at]; close(at); stack.pop(); add({ t, in: x.in }); }
          i += m[0].length;
          continue;
        }
        if (c === "!" && (m = /^!\[((?:[^\]\\]|\\.)*)\]\(\s*([^\s)]+)[^)]*\)(?:\{([^}]*)\})?/.exec(rest))) { add({ t: "img", src: m[2], caption: m[1], width: widthOf(m[3]) }); i += m[0].length; continue; }
        if (c === "[" && (m = /^\[([^\]]+)\]\(([^)\s]+)[^)]*\)/.exec(rest))) { for (const x of inline(m[1])) add(x); i += m[0].length; continue; }      // of a link only the words
        if (c === "\n" || (c === " " && /^ {2,}\n/.test(rest))) { m = /^[ \t]*\n[ \t]*/.exec(rest); add(c === " " ? { t: "br" } : " "); i += m[0].length; continue; }
        m = /^(?:[^\\_*<![\n ]+| +)/.exec(rest);
        const word = m && !/^ {2,}\n/.test(rest) ? m[0] : c;
        add(word);
        i += word.length;
      }
    });
    close(0);
    return root.in;
  }

  // ---------------------------------------------------------------- the same text for the AI: figures become words
  function words(text) {
    const note = (caption, more) => `[Figure${caption ? ": " + caption : ""}${more ? `${caption ? "." : ":"} What it shows: ${more}` : ""}]`;
    const rows = String(text).split("\n"), out = [];
    for (let i = 0; i < rows.length; i++) {
      const f = /^\s{0,3}(`{3,}|~{3,})\s*svg\b\s*(.*)$/.exec(rows[i]);
      if (f) { const list = []; for (i++; i < rows.length && !rows[i].trim().startsWith(f[1]); i++) list.push(rows[i]); out.push(note(captionOf(f[2]), aboutSvg(list.join("\n")))); continue; }
      out.push(rows[i].replace(FIGURE, (m, a, src, b) => note(a, b)));
    }
    return out.join("\n");
  }
  const aboutSvg = svg => [...String(svg).matchAll(/<(?:title|desc)[^>]*>([^<]*)</gi)].map(m => m[1].replace(/\s+/g, " ").trim()).filter(Boolean).join(" ");
  function figures(text) {                              // [{ src, caption, about }]; an SVG in the text itself has no src but s
    const out = [];
    for (const t of tokens(text)) {
      if (t.t === "code" && t.fence) { const m = /^\s*[`]{3,}\s*svg\b[ \t]*([^\n]*)\n([^]*)/.exec(t.s); if (m) out.push({ src: "", caption: captionOf(m[1]), about: aboutSvg(m[2]), s: m[2].replace(/\n\s*`{3,}\s*$/, "") }); }
      if (t.t === "text") for (const m of t.s.matchAll(FIGURE)) out.push({ src: m[2], caption: m[1].replace(/\\(.)/g, "$1"), about: m[3] || "" });
    }
    return out;
  }
  const labels = text => Object.fromEntries(String(text || "").split(/[,;]/).map(x => x.split("=").map(y => y.trim())).filter(x => x.length === 2 && x[0] && x[1]).map(([k, v]) => [k.toLowerCase(), v]));      // "question=Aufgabe, points=Punkte"

  return { parse, split, blocks, inline, tokens, words, figures, labels, space, LINE, TALLEST };
})();
if (typeof module !== "undefined") module.exports = Exam;
