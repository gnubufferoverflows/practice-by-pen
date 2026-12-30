// A small course for the tests of the page, with every kind of question and of figure in it.
"use strict";
const zlib = require("zlib");

function png(w, h, at) {                                // at(x, y) -> [r, g, b]
  const rows = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rows.set(at(x, y), y * (w * 3 + 1) + 1 + x * 3);
  const chunk = (type, data) => { const b = Buffer.alloc(data.length + 12); b.writeUInt32BE(data.length, 0); b.write(type, 4, "latin1"); data.copy(b, 8); b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + data.length)) >>> 0, 8 + data.length); return b; };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}
const WHITE = [255, 255, 255], on = (d, w = 3) => Math.abs(d) < w;
const cell = png(480, 300, (x, y) => { const r = Math.hypot((x - 240) / 1.5, y - 150), n = Math.hypot(x - 280, y - 140); return on(r - 130) || on(n - 34) ? [20, 90, 40] : n < 34 ? [150, 210, 160] : WHITE; });
const scan = png(1240, 1000, (x, y) => (y % 60 < 6 && x > 120 && x < 1100 && (x >> 4) % 5) ? [60, 60, 60] : x > 700 && x < 1080 && y > 600 && y < 900 && (on(x - 702) || on(y - 897)) ? [0, 0, 0] : [250, 249, 244]);      // as from a scanner: rows of "text" and two axes
const axes = more => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 150" width="240" height="150" font-family="Arial" font-size="11"><path d="M30 10V125H230" fill="none" stroke="#222" stroke-width="1.5"/><text x="8" y="16">h</text><text x="222" y="142">t</text>${more}</svg>`;
const small = (id, d) => "```svg \"" + id + "\" {width=70%}\n<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 60 40\" width=\"60\" height=\"40\"><path d=\"" + d + "\" fill=\"none\" stroke=\"#333\" stroke-width=\"2\"/></svg>\n```";

const text = `---
title: Mixed exam
minutes: 60
---

Answer **all** questions.

## Question 1: Cells (12 points)

The picture shows a plant cell.

![A plant cell](figures/cell.png "a round plant cell; the nucleus lies right of the middle")

### 1.1 (2 points)

Which part makes most of the ATP?

A. Nucleus
B. Mitochondrion
C. Cell wall
D. Vacuole

#### Answer: B

#### Solution

The mitochondria are the power stations of the cell.

### 1.2 (6 points)

Why does the cell keep its shape without water?

#### Answer

The cell wall is stiff.

#### Solution

The **wall** is made of cellulose. The vacuole does not help without water.

#### Hint

Which part does an animal cell not have?

#### Marking

Wall 3 points, cellulose 3 points.

### 1.3 (4 points)

Draw how the height of a plant grows with time.

![Empty axes](figures/axes.svg "empty axes: the time t to the right, the height h upwards"){width=55%}

#### Space: small

#### Answer

A curve that rises and becomes flat.

![The curve](figures/axes-solution.svg "a curve that rises from the origin and becomes flat"){width=55%}

## Question 2: A long answer (8 points)

Explain why it is warmer in summer. Use the formula $E = P \\cdot t$ and this one:

$$\\bar P = \\frac{1}{T}\\int_0^T P(t)\\,dt$$

#### Answer

The sun stands higher, and the days are longer.

#### Solution

More power on each square metre, and more hours.

## Question 3: Words (4 points)

### 3.1 (2 points)

The capital of Peru is ______.

#### Answer: Lima

### 3.2 (2 points)

The capital of Kenya is ______.

#### Answer: Nairobi

## Question 4: From the scanner (10 points)

![Page 4 of the paper](figures/scan.png "a scanned page: a text about falling bodies, below it a graph of the way over the time"){width=page}

#### Answer

It falls faster and faster.

#### Solution

The way grows with the square of the time.

## Question 5: Which one? (3 points)

Which figure is a triangle?

A.
${small("first", "M10 5h40v30H10z")}
B.
${small("second", "M30 5L52 35H8z")}

![A map](figures/map.png "a map that nobody has added")

#### Answer: B

#### Solution

It has three sides.
`;
const course = (o = {}) => ({ meta: { course: "Science", language: "en", paper: "lines", ...o.meta }, notes: o.notes ?? "The course uses short answers.", exams: o.exams || [{ id: "mixed", title: "Mixed exam", text }, { id: "other", title: "Other exam", text: "# Other exam\n\n## Question 1 (5 points)\n\nWhat is a whale?\n\n#### Answer\n\nA mammal.\n" }], files: { "figures/cell.png": cell, "figures/scan.png": scan, "figures/axes.svg": axes(""), "figures/axes-solution.svg": axes('<path d="M30 125C70 60 130 40 225 35" fill="none" stroke="#1d3fae" stroke-width="2"/>'), ...o.files } });
module.exports = { course, text, png, cell, scan };
