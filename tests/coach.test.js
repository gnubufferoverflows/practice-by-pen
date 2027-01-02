// The words for the AI, and how the page takes an answer apart.
"use strict";
const Coach = require("../app/coach.js"), Exam = require("../app/exam.js");
let n = 0, bad = 0;
const is = (name, got, want) => { n++; if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log("BAD ", name, "| got", JSON.stringify(got), "| expected", JSON.stringify(want)); } };

// an answer to a question by hand; the row AGAIN says which line the last check has read wrong
const ASKED = "ASKED why?\nANSWER Because.";
for (const [name, text, want, unfinished] of [
  ["a plain answer", ASKED, { q: "why?", a: "Because.", again: 0 }],
  ["a line was read wrong", ASKED + "\nAGAIN 2", { q: "why?", a: "Because.", again: 2 }],
  ["in another form", "```\n" + ASKED + "\n**AGAIN** line [[12]]\n```", { q: "why?", a: "Because.", again: 12 }],
  ["in another place", "ASKED why?\nAGAIN 3\nANSWER Because.\nSo.", { q: "why?", a: "Because.\nSo.", again: 3 }],
  ["no line", ASKED + "\n\nAGAIN none", { q: "why?", a: "Because.", again: 0 }],
  ["the same word in the answer", "ASKED why?\nANSWER Again and again: 2.\nTry it AGAIN 5 times.", { q: "why?", a: "Again and again: 2.\nTry it AGAIN 5 times.", again: 0 }],
  ["while it comes in", ASKED + "\nAG", { q: "why?", a: "Because.", again: 0 }, true],
  ["while it comes in, the next row", ASKED + "\nA good idea", { q: "why?", a: "Because.\nA good idea", again: 0 }, true],
  ["nothing of the answer yet", "ASKED wh", { q: "", a: "", again: 0 }, true],
  ["an unfinished question", "WAIT", { wait: true }]
]) is(name, Coach.reply(text, unfinished), want);

// the request for a check
const c = { course: "Test", language: "English", notes: "" }, q = Exam.parse("# Test\n\n## Question 1 (4 points)\n\n### 1.1 (2 points)\n\nWhy?\n\n#### Solution\n\nSo.\n\n### 1.2 (2 points)\n\nHow?\n\n#### Solution\n\nLike this.\n").questions[0];
const lines = { parts: q.parts, from: 1, lines: 3, fresh: [3], old: [{ n: 1, part: "1.1", ok: 1, text: "one" }, { n: 2, part: "1.1", ok: 0, text: "an old reading", anew: true }], where: [] }, check = o => Coach.check(c, q, { units: [lines], shots: ["the paper"], ...o });
const usual = check({}), wrong = check({ units: [{ ...lines, said: [{ n: 3, no: ["tree", "free"], is: "three" }] }], re: { n: 3, part: "1.1", close: true } }), later = check({ units: [{ ...lines, said: [{ n: 3, no: ["tree"] }] }] });
is("a line that was right keeps its reading, a wrong one is read as if for the first time", [/\n1 \| 1\.1 \| right \| one\n2 \| 1\.1 \| - \| -\n/.test(usual), /an old reading/.test(usual), /as if for the first time, and write its row/.test(usual)], [true, false, true]);
is("usually nothing about wrong readings", /does not say|told you|enlarged|Do not apologise/.test(usual), false);
is("the student has said that a line was read wrong", [/told you that you have read line 3 wrong/, /Line 3 does not say "tree" and not "free"\. The student about this line: "three"\./, /\(line 3 is enlarged in the last picture\)/, /Judge line 3, and every line that depends on it/, /It is part 1\.1\. The student is waiting/].map(r => r.test(wrong)), [true, true, true, true, true]);
is("a later check", [/Line 3 does not say "tree"\./, /The student about this line/, /told you that you have read line/, /enlarged/, /The student is waiting for your answer there/].map(r => r.test(later)), [true, false, false, false, false]);
is("no holes in the words", [usual, wrong, later].some(t => /undefined|NaN|\[object/.test(t)), false);

// the request for a question by hand
const question = o => Coach.question(c, q, { place: "part 1.1", shots: ["the paper"], seen: "", here: [{ n: 1, ok: 1, text: "one" }], rest: [], told: [], old: [], sure: true, ...o });
is("a wrong reading is not repeated to the AI", [/1 \| right \| one/.test(question({})), /1 \| unclear \| the student says that it is not "one"/.test(question({ here: [{ n: 1, ok: -2, text: "one", no: true }] })), /1 \| unclear \| the student about it: "two"/.test(question({ here: [{ n: 1, ok: -2, text: "one", no: true, is: "two" }] }))], [true, true, true]);
is("the row AGAIN only if there is a line", [/AGAIN/.test(question({})), /AGAIN the number|add the row AGAIN/.test(question({ here: [] }))], [true, false]);
is("a question that was read wrong", [/READ IT AGAIN/.test(question({})), /It does not say "a" and not "\(nothing\)"\. The student says that the question is: "b"/.test(question({ redo: { no: ["a", ""], is: "b" } }))], [false, true]);
console.log(`coach: ${n} checks, ${bad} bad`);
process.exit(bad ? 1 : 0);
