// How the page takes a text apart: nothing that somebody has written may get lost.
"use strict";
const Exam = require("../app/exam.js");
let n = 0, bad = 0;
const is = (name, got, want) => { n++; if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log("BAD ", name, "| got", JSON.stringify(got), "| expected", JSON.stringify(want)); } };
const flat = list => list.map(x => typeof x === "string" ? x : x.t === "br" ? "/" : x.t === "math" ? `$${x.s}$` : x.t === "code" ? "`" + x.s + "`" : x.t === "blank" ? "_".repeat(x.n) : x.t === "img" ? `{${x.src}}` : `${x.t}(${flat(x.in)})`).join("");
for (const [text, want] of [
  ["a < b and c > d", "a < b and c > d"], ["x </script> y <!-- z", "x </script> y <!-- z"], ["if p < 0.05, then stop! Now [see below] go", "if p < 0.05, then stop! Now [see below] go"], ["What! No? ¡Hola! ¿Qué tal?", "What! No? ¡Hola! ¿Qué tal?"],
  ["List<String> x = {}; // [1, 2]", "List<String> x = {}; // [1, 2]"], ["#include <stdio.h> and more", "#include <stdio.h> and more"], ["2 * 3 * 4 = 24", "2 * 3 * 4 = 24"], ["a*b and c*d", "ai(b and c)d"], ["snake_case_name and __init__ here", "snake_case_name and b(init) here"], ["5 < 6 *is* right < 7", "5 < 6 i(is) right < 7"],
  ["H<sub>2</sub>O and x<sup>2</sup> < 4", "Hsub(2)O and xsup(2) < 4"], ["one<br>two", "one/two"], ["one  \ntwo\nthree", "one/two three"], ["one\\\ntwo", "one/two"], ["\\*no\\* 100\\% C:\\dir \\_\\_ \\<", "*no* 100% C:\\dir __ <"], ["The ____ is ___ .", "The ____ is ___ ."],
  ["**bold *and* more** end", "b(bold i(and) more) end"], ["**open and `a < b` and $x < y$ end", "**open and `a < b` and $x < y$ end"], ["see [the page](https://x.org/a) !", "see the page !"], ["a ![cell](figures/a.png){width=20%} b", "a {figures/a.png} b"], ["$5 and not $7 < $9", "$5 and not $7 < $9"], ["日本語 < 中文 ！ [注]", "日本語 < 中文 ！ [注]"], ["<b>bold</b> <unknown> </b> x", "b(bold) <unknown>  x"], ["-> <- <-> <= >= << >>", "-> <- <-> <= >= << >>"], ["a & b &lt; c", "a & b &lt; c"], ["Price: 3 € ! ", "Price: 3 € ! "]
]) is(text, flat(Exam.inline(text)), want);
// everything in one line, one after the other: no sign gets lost
const signs = "! \" # % & ' ( ) + , - . / : ; < = > ? @ [ ] ^ { | } ~".split(" ");
is("every sign alone", flat(Exam.inline(signs.join(" "))), signs.join(" "));
for (const s of signs) is("sign " + s, flat(Exam.inline(`a ${s} b${s} ${s}c`)), `a ${s} b${s} ${s}c`);
console.log(`text: ${n} checks, ${bad} bad`);
process.exit(bad ? 1 : 0);
