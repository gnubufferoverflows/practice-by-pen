// Handwriting: storing, drawing, erasing, and dividing it into lines.
// All lengths are points on the paper (A4: 595 x 842). A stroke is
//   { id: start time in ms (base 36), c: colour, w: width, p: [x, y, pressure 0..63, x, y, ...], box: [x0, y0, x1, y1] }
const Ink = (() => {
  const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const VALUE = Object.fromEntries([...ABC].map((c, i) => [c, i]));
  const COLOR = { b: "#1d3fae", k: "#17171a", q: "#9a1fb0" };      // q: a question to the AI
  const WIDTH = { 1: 0.9, 2: 1.35, 3: 2.1 };
  const thick = (w, pressure) => WIDTH[w] * (0.5 + pressure / 63);

  // ---------- one stroke as a short text: "id|colour width|points", 5 signs for each point ----------
  // first point: x and y with 3 signs each (tenths of a point), then steps with 2 signs each; pressure with 1 sign
  function encode(s) {
    let out = "", x = Math.round(s.p[0] * 10), y = Math.round(s.p[1] * 10);
    const three = v => ABC[(v >> 12) & 63] + ABC[(v >> 6) & 63] + ABC[v & 63];
    const two = v => ABC[((v + 2048) >> 6) & 63] + ABC[(v + 2048) & 63];
    out += three(x + 50000) + three(y + 50000) + ABC[s.p[2]];
    for (let i = 3; i < s.p.length; i += 3) {
      const nx = Math.round(s.p[i] * 10), ny = Math.round(s.p[i + 1] * 10);
      const parts = Math.max(1, Math.ceil(Math.max(Math.abs(nx - x), Math.abs(ny - y)) / 2000));      // very long steps are divided
      const sx = x, sy = y;
      for (let j = 1; j <= parts; j++) {
        const tx = Math.round(sx + (nx - sx) * j / parts), ty = Math.round(sy + (ny - sy) * j / parts);
        out += two(tx - x) + two(ty - y) + ABC[s.p[i + 2]];
        x = tx; y = ty;
      }
    }
    return `${s.id}|${s.c}${s.w}|${out}`;
  }
  function decode(text) {
    const m = /^([0-9a-z]+)\|([bkq])([123])\|([\w-]+)$/.exec(String(text));
    if (!m || m[4].length < 7 || (m[4].length - 7) % 5) return null;
    const v = i => VALUE[m[4][i]], three = i => ((v(i) << 12) | (v(i + 1) << 6) | v(i + 2)) - 50000, two = i => ((v(i) << 6) | v(i + 1)) - 2048;
    let x = three(0), y = three(3);
    const p = [x / 10, y / 10, v(6)];
    for (let i = 7; i < m[4].length; i += 5) { x += two(i); y += two(i + 2); p.push(x / 10, y / 10, v(i + 4)); }
    return finish({ id: m[1], c: m[2], w: +m[3], p });
  }
  function finish(s) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < s.p.length; i += 3) { x0 = Math.min(x0, s.p[i]); x1 = Math.max(x1, s.p[i]); y0 = Math.min(y0, s.p[i + 1]); y1 = Math.max(y1, s.p[i + 1]); }
    s.box = [x0, y0, x1, y1];
    return s;
  }

  // ---------- from the pen's points to a smooth stroke with few points ----------
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  function curve(a, c, b, put) {                       // the piece from a to b, pulled towards c
    const n = Math.min(8, Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.2)));
    for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; put([0, 1, 2].map(k => u * u * a[k] + 2 * u * t * c[k] + t * t * b[k])); }
  }
  function smooth(raw) {
    if (raw.length < 3) return raw;
    const out = [raw[0]];
    let from = raw[0];
    for (let i = 1; i < raw.length - 1; i++) { const to = i === raw.length - 2 ? raw[i + 1] : mid(raw[i], raw[i + 1]); curve(from, raw[i], to, q => out.push(q)); from = to; }
    return out;
  }
  function thin(pts, tolerance = 0.1) {                // leaves out points that lie on the line between their neighbours
    const keep = new Uint8Array(pts.length), todo = [[0, pts.length - 1]];
    keep[0] = keep[pts.length - 1] = 1;
    while (todo.length) {
      const [a, b] = todo.pop(), A = pts[a], B = pts[b], dx = B[0] - A[0], dy = B[1] - A[1], len = dx * dx + dy * dy;
      let worst = 0, at = -1;
      for (let i = a + 1; i < b; i++) {
        const P = pts[i], t = len ? Math.max(0, Math.min(1, ((P[0] - A[0]) * dx + (P[1] - A[1]) * dy) / len)) : 0;
        const d = Math.hypot(P[0] - A[0] - t * dx, P[1] - A[1] - t * dy) + Math.abs(P[2] - A[2] - t * (B[2] - A[2])) / 63 * 0.4;
        if (d > worst) { worst = d; at = i; }
      }
      if (worst > tolerance) { keep[at] = 1; todo.push([a, at], [at, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  }
  function make(id, c, w, raw) {                       // raw: [[x, y, pressure 0..1], ...]
    const pts = thin(smooth(raw.map(q => [q[0], q[1], q[2] * 63])));
    return finish({ id, c, w, p: pts.flatMap(q => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10, Math.max(0, Math.min(63, Math.round(q[2])))]) });
  }

  function light(s) {                                  // the same stroke with fewer points
    const pts = [];
    for (let i = 0; i < s.p.length; i += 3) pts.push([s.p[i], s.p[i + 1], s.p[i + 2]]);
    return finish({ id: s.id, c: s.c, w: s.w, p: thin(pts, 0.3).flat() });
  }

  // ---------- drawing: k = pixels for one point, (ox, oy) = the corner of the picture ----------
  function draw(ctx, s, k, ox = 0, oy = 0) {
    const p = s.p, X = i => (p[i] - ox) * k, Y = i => (p[i + 1] - oy) * k;
    ctx.strokeStyle = ctx.fillStyle = COLOR[s.c];
    ctx.lineCap = ctx.lineJoin = "round";
    if (s.box[2] - s.box[0] < 0.4 && s.box[3] - s.box[1] < 0.4) {          // a dot
      ctx.beginPath(); ctx.arc(X(0), Y(0), thick(s.w, Math.max(28, p[2])) * 0.72 * k, 0, 7); ctx.fill();
      return;
    }
    let i = 3;
    while (i < p.length) {
      const level = j => Math.round((p[j - 1] + p[j + 2]) / 8);            // neighbouring pieces of nearly the same width in one go
      const l = level(i);
      ctx.beginPath(); ctx.lineWidth = thick(s.w, l * 4) * k; ctx.moveTo(X(i - 3), Y(i - 3));
      do { ctx.lineTo(X(i), Y(i)); i += 3; } while (i < p.length && level(i) === l);
      ctx.stroke();
    }
  }

  // ---------- eraser ----------
  function touches(s, x, y, r) {
    r += WIDTH[s.w] / 2;
    const [x0, y0, x1, y1] = s.box, p = s.p;
    if (x < x0 - r || x > x1 + r || y < y0 - r || y > y1 + r) return false;
    if (p.length === 3) return true;
    for (let i = 3; i < p.length; i += 3) {
      const ax = p[i - 3], ay = p[i - 2], dx = p[i] - ax, dy = p[i + 1] - ay, len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0;
      if (Math.hypot(x - ax - t * dx, y - ay - t * dy) <= r) return true;
    }
    return false;
  }

  const gapX = (a, b) => Math.max(b.x0 - a.x1, a.x0 - b.x1, 0), gapY = (a, b) => Math.max(b.y0 - a.y1, a.y0 - b.y1, 0);

  // ---------- drawings: a graph, a sketch or a table that the student draws is one block ----------
  // What makes a drawing: two axes (or the lines of a table) that meet, axes in one stroke, a large closed shape, or several large strokes that touch each other.
  // But a circle around a result, a frame around a text, and strokes through a text are no drawings.
  function shapeOf(b) {                                // what one large stroke looks like
    const p = b.s.p, n = p.length / 3, x0 = Math.min(...p.filter((_, i) => i % 3 === 0)), y0 = Math.min(...p.filter((_, i) => i % 3 === 1)), at = [0, 0, 0, 0], big = Math.min(b.w, b.h);
    let long = 0;
    for (let i = 1; i < n; i++) {                      // how much of its way runs along the four sides of its box
      const X = p[3 * i] - x0, Y = p[3 * i + 1] - y0, d = Math.hypot(p[3 * i] - p[3 * i - 3], p[3 * i + 1] - p[3 * i - 2]), sides = [X, b.w - X, Y, b.h - Y], k = sides.indexOf(Math.min(...sides));
      long += d;
      if (sides[k] < 0.12 * big + 2) at[k] += d;
    }
    const closed = Math.hypot(p[0] - p[3 * n - 3], p[1] - p[3 * n - 2]) < 0.22 * (b.w + b.h) && long > 1.6 * (b.w + b.h) / 1.3 && long < 2.6 * (b.w + b.h);
    const corner = !closed && at[0] + at[1] > 0.75 * b.h && at[2] + at[3] > 0.75 * b.w && long < 1.25 * (b.w + b.h);
    return closed ? "closed" : corner ? "corner" : "open";
  }
  function drawings(B, H) {
    const level = B.filter(b => b.w > 6 * H && b.h < 0.2 * b.w), upright = B.filter(b => b.h > 6 * H && b.w < 0.2 * b.h), large = B.filter(b => b.w > 3.5 * H && b.h > 3.5 * H && !level.includes(b) && !upright.includes(b));
    if (!large.length && !(level.length && upright.length)) return [];
    const touch = (a, b) => gapX(a, b) < 0.8 * H && gapY(a, b) < 0.8 * H, parts = [...level, ...upright, ...large], done = new Set(), out = [];
    for (const first of parts) if (!done.has(first)) {
      const set = [first];
      done.add(first);
      for (const a of set) for (const b of parts) if (!done.has(b) && touch(a, b) && !(level.includes(a) && level.includes(b)) && !(upright.includes(a) && upright.includes(b))) { done.add(b); set.push(b); }
      const has = list => set.some(b => list.includes(b)), wide = set.filter(b => large.includes(b)), look = wide.map(b => b.w > 4 * H && b.h > 4 * H ? shapeOf(b) : "open");
      const axes = has(level) && has(upright) || look.includes("corner");
      if (!axes && !look.includes("closed") && wide.length < 3) continue;
      const g = { items: set, x0: Math.min(...set.map(b => b.x0)), y0: Math.min(...set.map(b => b.y0)), x1: Math.max(...set.map(b => b.x1)), y1: Math.max(...set.map(b => b.y1)) };
      const inside = B.filter(b => !set.includes(b) && b.cx > g.x0 && b.cx < g.x1 && b.cy > g.y0 && b.cy < g.y1);
      if (!axes && inside.length > 4 && lines(inside.map(b => b.s), true).some(l => l.strokes.length > 4 && l.box[2] - l.box[0] > 0.5 * (g.x1 - g.x0))) continue;      // a line of text runs through most of it: a frame around a result, or something crossed out
      out.push(g);
    }
    return out;
  }
  function label(g, d, H) {                            // does a group of signs belong to a drawing? If it stands in it, or if it is something short at its edge, such as the names and numbers of the axes
    const n = g.items.length, x = [...g.items].sort((a, b) => a.x0 - b.x0), gaps = x.slice(1).map((b, i) => b.x0 - x[i].x1).sort((a, b) => a - b);
    if (g.items.filter(b => b.cx > d.x0 && b.cx < d.x1 && b.cy > d.y0 && b.cy < d.y1).length >= 0.6 * n) return true;
    return gapX(g, d) < 1.6 * H && gapY(g, d) < 1.6 * H && (n < 15 || gaps[Math.floor(gaps.length / 2)] > 0.8 * H);
  }

  // ---------- lines of handwriting ----------
  // The strokes are read in the order of writing: a new line starts where the pen jumps to another height.
  // Then pieces that stand beside each other are put together (a sign that was added later, the rows of a matrix).
  function lines(strokes, plain) {                     // plain: without a look for drawings
    let B = strokes.map(s => ({ s, x0: s.box[0], y0: s.box[1], x1: s.box[2], y1: s.box[3], w: s.box[2] - s.box[0], h: s.box[3] - s.box[1], cx: (s.box[0] + s.box[2]) / 2, cy: (s.box[1] + s.box[3]) / 2 }));
    if (!B.length) return [];
    const order = s => parseInt(s.id, 36);
    B.sort((a, b) => order(a.s) - order(b.s));
    const hs = B.map(b => b.h).filter(h => h > 2.5).sort((a, b) => a - b), H = Math.min(20, Math.max(6, hs[Math.floor(hs.length * 0.75)] || 10));     // the usual height of a sign
    const pics = plain ? [] : drawings(B, Math.min(H, 13));
    if (pics.length) { const used = new Set(pics.flatMap(d => d.items)); B = B.filter(b => !used.has(b)); }
    const overlap = (a, b) => {                        // how much of the lower one lies beside the higher one, 0..1
      const pad = h => Math.max(0, 0.6 * H - h) / 2, a0 = a.y0 - pad(a.h), a1 = a.y1 + pad(a.h), b0 = b.y0 - pad(b.h), b1 = b.y1 + pad(b.h);
      return (Math.min(a1, b1) - Math.max(a0, b0)) / Math.min(a1 - a0, b1 - b0);
    };
    const flat = a => a.w > 0.75 * H && a.h < 0.3 * a.w;                               // a fraction line, an underline
    const tall = a => a.h > 1.7 * H && a.h < 10 * H && a.w < 1.5 * H;                  // a bracket around several rows, an integral sign
    const stacked = (a, b) => b.cx > a.x0 - 0.4 * H && b.cx < a.x1 + 0.4 * H;          // b above or below a
    const hangs = (a, b) => b.h < 0.75 * H && gapX(a, b) < 0.45 * H && gapY(a, b) < 0.55 * H;      // a small sign close to another one: a limit, an index
    const inside = (a, b) => tall(a) && b.cy > a.y0 && b.cy < a.y1 && gapX(a, b) < 4 * H;
    const grow = (g, b) => { g.items.push(b); g.x0 = Math.min(g.x0, b.x0); g.y0 = Math.min(g.y0, b.y0); g.x1 = Math.max(g.x1, b.x1); g.y1 = Math.max(g.y1, b.y1); g.h = g.y1 - g.y0; };
    const groups = [];
    let g = null;
    for (const b of B) {
      let same = false;
      if (g) {
        const last = g.items[g.items.length - 1], near = g.items.slice(-7).filter(a => gapX(a, b) < 5 * H);
        same = near.some(a => overlap(a, b) > 0.45)                                                                       // beside the last signs
          || b.x0 > last.x1 - 0.6 * H && b.x0 - last.x1 < 3 * H && Math.abs(b.cy - last.cy) < 1.35 * H                    // further right, a little higher or lower: a numerator, an exponent
          || near.some(a => hangs(a, b))
          || near.some(a => flat(a) && stacked(a, b) && b.cy > a.cy && b.y0 - a.cy < 0.9 * H)                             // under a fraction line
          || flat(b) && near.some(a => stacked(b, a) && b.cy > a.cy && b.cy - a.y1 < 0.8 * H)                             // the fraction line itself, an underline
          || g.items.some(a => inside(a, b));
      }
      if (!same) { g = { items: [], x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, h: 0 }; groups.push(g); }
      grow(g, b);
    }
    const around = items => { const u = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }; for (const a of items) { u.x0 = Math.min(u.x0, a.x0); u.y0 = Math.min(u.y0, a.y0); u.x1 = Math.max(u.x1, a.x1); u.y1 = Math.max(u.y1, a.y1); } u.h = u.y1 - u.y0; return u; };
    const beside = (a, b) => {                         // the end of one piece and the start of the other at the same height
      if (a.x0 > b.x0) [a, b] = [b, a];
      if (b.x0 < a.x1 - 0.5 * H || b.x0 > a.x1 + 2 * H) return false;
      return overlap(around(a.items.filter(x => x.x1 > a.x1 - 4 * H)), around(b.items.filter(x => x.x0 < b.x0 + 4 * H))) > 0.6;
    };
    const joins = (a, b) => {                          // do the signs of the smaller piece stand in the line of the other one?
      if (a.items.length < b.items.length) [a, b] = [b, a];
      if (beside(a, b)) return true;
      if (gapX(a, b) > 1.3 * H || gapY(a, b) > 0.55 * H) return false;
      if (b.items.every(x => x.h < 0.75 * H) && b.h < H && b.items.some(x => a.items.some(y => hangs(y, x)))) return true;
      const fits = b.items.filter(x => a.items.some(y => gapX(x, y) < 1.3 * H && overlap(x, y) > 0.5 || inside(y, x) || inside(x, y))).length;
      return fits >= 0.4 * b.items.length;
    };
    for (let changed = true; changed;) {
      changed = false;
      for (let i = 0; i < groups.length; i++) for (let j = groups.length - 1; j > i; j--) if (joins(groups[i], groups[j])) { groups[j].items.forEach(b => grow(groups[i], b)); groups.splice(j, 1); changed = true; }
    }
    for (const d of pics) {
      d.h = d.y1 - d.y0;
      const own = groups.filter(g => label(g, d, Math.max(10, Math.min(H, 13))));
      for (const g of own) { groups.splice(groups.indexOf(g), 1); g.items.forEach(b => grow(d, b)); }
    }
    const out = groups.filter(g => g.items.length > 1 || g.h > 2 || g.x1 - g.x0 > 2).concat(pics);      // a single small dot is not a line
    out.sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1);
    for (let i = 1; i < out.length; i++) for (let j = i; j > 0 && out[j].x0 < out[j - 1].x0 && overlap(out[j], out[j - 1]) > 0.6; j--) [out[j - 1], out[j]] = [out[j], out[j - 1]];
    return out.map(g => ({ box: [g.x0, g.y0, g.x1, g.y1], strokes: g.items.map(b => b.s), key: key(g.items.map(b => b.s.id)) }));
  }
  function key(ids) {                                  // the same strokes give the same key
    let a = 5381, b = 52711;
    for (const c of [...ids].sort().join(",")) { a = (Math.imul(a, 33) ^ c.charCodeAt(0)) >>> 0; b = (Math.imul(b, 31) + c.charCodeAt(0)) >>> 0; }
    return a.toString(36) + b.toString(36);
  }

  return { COLOR, WIDTH, thick, encode, decode, make, light, mid, curve, draw, touches, lines, key };
})();
if (typeof module !== "undefined") module.exports = Ink;
