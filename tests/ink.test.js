// The handwriting module without a browser: storing, dividing into lines, and drawings as one block.
"use strict";
const Ink = require("../app/ink.js"), { writer } = require("./lib/hand.js");
let n = 0, bad = 0;
const is = (name, got, want) => { n++; if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log("BAD ", name, "| got", JSON.stringify(got), "| expected", JSON.stringify(want)); } };
const circle = (x, y, a, b = a) => Array.from({ length: 41 }, (_, i) => [x + a * Math.cos(i / 40 * 6.4), y + b * Math.sin(i / 40 * 6.4)]);
const bow = (x0, y0, x1, y1, by) => Array.from({ length: 21 }, (_, i) => { const t = i / 20; return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + by * Math.sin(Math.PI * t)]; });
const lines = f => { const w = writer(Ink); f(w); return Ink.lines(w.out); }, count = f => lines(f).map(l => l.strokes.length), size = f => lines(f).length;

// ---------- stored and read again ----------
const w = writer(Ink).text("abc 123", 70, 20).out;
is("a stroke survives as text", w.map(s => Ink.encode(Ink.decode(Ink.encode(s)))), w.map(Ink.encode));
is("no rubbish is read", [Ink.decode("x"), Ink.decode("a|b2|AAAA"), Ink.decode("a|z2|" + "A".repeat(7))], [null, null, null]);

// ---------- text ----------
is("three lines of text", size(w => w.text("the author is not named", 70, 20).text("so the source is hard to date", 70, 46).text("and we need another one", 70, 72)), 3);
is("fraction and matrix", size(w => { w.text("x =", 70, 40).frac("1", "2", 100, 46); w.matrix([["1", "2", "3", "4"], ["5", "6", "7", "8"], ["1", "0", "2", "0"], ["0", "4", "1", "1"]], 80, 110, 12); }), 2);
is("a frame around one line", size(w => w.text("x = 12", 90, 30).stroke([[80, 22], [160, 22], [160, 48], [80, 48], [80, 22]])), 1);
is("a circle around one result", size(w => w.text("x + 1 = 2", 90, 30, 12).text("| 4 + 1 | = 5", 90, 70, 12).stroke(circle(130, 76, 66, 26))), 2);
is("a frame around three lines is no drawing", size(w => w.text("the author is not named", 80, 20).text("so the source is hard to date", 80, 46).text("and we need another one", 80, 72).stroke([[70, 12], [350, 12], [350, 92], [70, 92], [70, 13]])) >= 3, true);
is("text that is crossed out stays text", size(w => w.text("the author is not named", 80, 20).text("so the source is hard to date", 80, 46).text("and we need another one", 80, 72).stroke([[75, 15], [340, 95]]).stroke([[340, 15], [75, 95]])) >= 3, true);
is("a long arrow between two lines", size(w => w.text("the first idea", 80, 20).text("and the second", 80, 120).stroke([[190, 36], [260, 110], [252, 108], [260, 110], [258, 101]])) >= 2, true);
is("an underline and a bracket at the side", size(w => w.text("first point", 80, 20).text("second point", 80, 46).text("third point", 80, 72).stroke([[60, 15], [55, 50], [60, 92]]).stroke([[80, 92], [190, 92]])), 3);

// ---------- drawings ----------
const graph = w => {
  w.stroke([[120, 20], [120, 180]]).stroke([[120, 180], [320, 180]]).stroke([[135, 40], [300, 165]]).stroke([[135, 165], [300, 40]]);
  return w.text("P", 100, 22).text("Q", 312, 190).text("S", 306, 34).text("D", 306, 160).text("E", 222, 84);
};
const letters = require("./lib/hand.js").F;
if (!letters.P) letters.P = [[[.2, 0], [.18, 1]], [[.2, .02], [.8, .15], [.75, .45], [.22, .5]]];
if (!letters.Q) letters.Q = [[[.5, 0], [.12, .3], [.15, .8], [.5, 1], [.85, .75], [.85, .25], [.5, 0]], [[.6, .7], [.95, 1.1]]];
is("a graph with its labels is one block", size(graph), 1);
is("a graph, and text above and below it", count(w => { w.text("supply and demand meet at a price", 70, -30); graph(w); w.text("so the price rises, because less is on the market now", 70, 222); }).length, 3);
is("a graph, and text beside it", size(w => { graph(w); w.text("here the price is the same", 345, 60).text("for everyone", 345, 86); }), 3);
is("axes in one stroke", size(w => w.stroke([[120, 20], [120, 100], [121, 179], [200, 180], [320, 180]]).stroke(bow(130, 170, 300, 40, 30)).text("t", 318, 188).text("v", 104, 20)), 1);
is("a sketch of a cell", size(w => w.stroke(circle(200, 100, 90, 60)).stroke(circle(180, 90, 20)).text("nucleus", 165, 118, 9).stroke([[232, 100], [260, 96]]).text("wall", 296, 60, 9).stroke([[292, 66], [276, 66]])), 1);
is("a triangle in three strokes", size(w => w.stroke([[100, 150], [260, 150]]).stroke([[260, 150], [200, 40]]).stroke([[200, 40], [100, 150]]).text("a", 176, 156).text("b", 240, 86).text("c", 134, 86)), 1);
is("a table", size(w => { for (const y of [20, 50, 80]) w.stroke([[80, y], [280, y]]); for (const x of [80, 180, 280]) w.stroke([[x, 20], [x, 80]]); w.text("x", 120, 30).text("y", 220, 30).text("1", 120, 60).text("2", 220, 60); }), 1);
is("two drawings", size(w => { graph(w); w.stroke(circle(200, 330, 70)).text("r", 230, 316); }), 2);
console.log(`ink: ${n} checks, ${bad} bad`);
process.exit(bad ? 1 : 0);
