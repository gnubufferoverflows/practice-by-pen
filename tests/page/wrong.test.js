// "You read it wrong": the AI has read a line wrong, and reads it again. The whole way, and what is remembered.
"use strict";
const { server, page, is, end, sleep } = require("../lib/bench.js"), mixed = require("../lib/mixed.js"), button = require("../lib/wrong.js");
(async () => {
  const srv = await server(mixed.course()), o = { sheets: 5, fast: 3, settings: { allowed: "claude:Claude", auto: false } }, p = button(await page(srv, "wrong", o));
  const rec = () => srv.docs.get("data/users/u_1/mixed").u["1"], log = () => srv.docs.get("data/users/u_1/mixed/log/1").c;
  await p.look("s-1.2-1", 40);
  is("no button before there is something to read", [await p.there("1.1"), await p.there("1.2"), await p.there("1.3")], [false, false, false]);
  await p.ev(`H.part="1.2";H.mode="wrong";H.bad=2;H.text=(n,t)=>n===2?(/does not say/.test(t)?"is $s_t$ff":"is $s_{tu}$ff"):"line "+n`);
  await p.write("s-1.2-1", w => { w.text("cell wall", 100, 20, 14); w.text("is stiff", 100, 50, 14); w.text("without", 100, 80, 14); });
  await p.clickOn("#check");
  await p.done(1);
  is("a false correction", [await p.marks(), /Line 2 was read as/.test(await p.text("#parts")), (await p.cards())[1].slice(0, 3)], [[2, 1, 0], true, ["1.2", "Look at line 2", "1 of 6"]]);
  is("the button, where a line was read", [await p.there("1.1"), await p.there("1.2"), await p.there("1.3")], [false, true, false]);

  // the list of the lines
  await p.press("1.2", "You read it wrong");
  is("the list begins with the line that was called wrong", [await p.text(".lines:not([hidden])>b"), (await p.rows()).map(r => r[0])], ["Tap the line that was read wrong", ["2", "1", "3"]]);
  is("a formula in it", await p.ev(`!!document.querySelector(".lines .line .katex")`), true);
  await p.press("1.2", "You read it wrong");
  is("it closes again", await p.ev(`document.querySelectorAll(".lines:not([hidden])").length`), 0);
  await p.press("1.2", "You read it wrong");
  await p.ev(`H.think=1500;H.mode="right"`);
  await p.tap(2);
  await sleep(150);
  is("the false correction goes away at once", [await p.marks(), (await p.cards())[1], await p.text("#points"), await p.text("#state"), await p.text("#check")], [[2, 0, 1], ["1.2", "Started", "6 points", ""], "0 of 12", "Reading line 2 again", "Stop"]);

  // what the AI gets
  await p.done(2);
  const t = await p.ev("H.asked[1].text");
  is("the student has said it", /has just told you that you have read line 2 wrong\. Read it again/.test(t), true);
  is("the line counts as new, the others keep their reading", [/lines 1 to 3\. New or changed: 2\./i.test(t), /\n1 \| 1\.2 \| right \| line 1\n3 \| 1\.2 \| right \| line 3\n/.test(t)], [true, true]);
  is("the reading that it must not give again", /Line 2 does not say "is \$s_\{tu\}\$ff"\./.test(t), true);
  is("the old feedback is not in the request", [/EARLIER FEEDBACK/.test(t), /this is not right yet/.test(t)], [false, false]);
  is("nothing is broken in the words", /undefined|NaN|\[object|null/.test(t), false);
  const [all, more] = await p.ev("[H.asked[0].images,H.asked[1].images]");
  is("one picture more, the last one shows the line alone", [more - all, new RegExp(`Picture ${more}: line 2 alone, enlarged`).test(t), /in the last picture/.test(t)], [1, true, true]);
  const [whole, close] = [await p.colors(1, 0), await p.colors(1, more - 1)];
  is("enlarged: this line alone has more ink than all three in the first picture", close.blue > whole.blue && whole.blue > 1000, true);

  // the new reading
  is("the new reading is shown", [await p.marks(), /Line 2 is now read as/.test(await p.text("#parts")), /was read as/.test(await p.text("#parts")), (await p.cards())[1][1], await p.text("#check")], [[3, 0, 0], true, false, "Right so far, not complete", "Check now"]);
  await p.saved();
  await sleep(200);
  is("what is saved", [rec().lines.map(l => [l.n, l.ok, l.text, l.no]), rec().re.p, log().map(x => [x.by, x.n, x.text])], [[[1, 1, "line 1", undefined], [2, 1, "is $s_t$ff", ["is $s_{tu}$ff"]], [3, 1, "line 3", undefined]].map(r => r.map(x => x ?? null)), "1.2", [["hand", null, null], ["wrong", 2, "is $s_{tu}$ff"], ["again", null, null]]]);

  // later checks still know it
  await p.write("s-1.2-1", w => w.text("water", 100, 110, 14));
  await p.clickOn("#check");
  await p.done(3);
  const u = await p.ev("H.asked[2].text");
  is("the next check knows it, without the special words", [/New or changed: 4\./.test(u), /Line 2 does not say "is \$s_\{tu\}\$ff"/.test(u), /told you that you have read line/.test(u), /is now read as/.test(await p.text("#parts")), await p.ev("H.asked[2].images") === all], [true, true, false, false, true]);
  await p.saved();
  await p.open(srv.url);
  is("after a reload", [await p.until(`document.querySelectorAll("#q-1 .marks .t").length===4`, 9000), await p.there("1.2"), await p.there("1.3")], [true, true, false]);

  // the second reading is wrong, too: a line with the same reading is unclear, and the student can say what it says
  await p.ev(`H.part="1.2";H.text=(n,t)=>n===3?(/The student about this line: "without water"/.test(t)?"without water":"line$\\\\,{3}$"):"other "+n`);
  await p.press("1.2", "You read it wrong");
  await p.tap(3);
  await p.done(1);
  is("the same reading does not count, also in another form", [await p.marks(), /Line 3 is still unclear\. Write it again, or say what it says/.test(await p.text("#parts"))], [[3, 0, 1], true]);

  // the AI insists on it and calls it wrong: feedback that rests on a rejected reading is not shown, and the sentence stays
  await p.ev(`H.mode="wrong";H.bad=3`);
  await p.clickOn("#check");
  await p.done(2);
  is("no second false correction", [await p.marks(), (await p.cards())[1]], [[3, 0, 1], ["1.2", "Started", "6 points", "Line 3 is still unclear. Write it again, or say what it says."]]);
  await p.ev(`H.mode="right"`);
  await p.clickOn("#parts .say .read .ref");
  await sleep(150);
  is("a field for this line", [await p.text(".lines .words label"), await p.ev(`document.querySelectorAll(".lines:not([hidden]) .line").length`)], ["What does line 3 say?", 0]);
  await p.clickOn(".lines .words input");
  await p.type("without  water");
  is("the keys write into the field, not on the page", [await p.ev(`document.querySelector(".lines .words input").value`), await p.ev(`document.getElementById("pen").getAttribute("aria-pressed")`)], ["without  water", "true"]);
  await p.key("Enter");
  await p.done(3);
  const s = await p.ev("H.asked.at(-1).text");
  is("the AI gets the words", /Line 3 does not say "line\$\\,\{3\}\$"\. The student about this line: "without water"\./.test(s), true);
  is("and reads the line", [await p.marks(), /Line 3 is now read as: without water/.test(await p.text("#parts"))], [[4, 0, 0], true]);
  await p.press("1.2", "You read it wrong");
  await p.tap(3);
  await sleep(150);
  is("the next time the list asks for the words at once", [await p.text(".lines .words label"), await p.ev(`document.querySelectorAll(".lines:not([hidden]) .line").length`), await p.ev("H.asked.length")], ["What does line 3 say?", 3, 3]);
  await p.clickOn(".lines .words button");
  await p.done(4);
  is("the field can stay empty", /Line 3 does not say "line\$\\,\{3\}\$" and not "without water"\. The student about this line: "without water"/.test(await p.ev("H.asked.at(-1).text")), true);
  await p.saved();
  await sleep(200);
  is("the words are saved", [rec().lines[2].is, rec().lines[2].no, log().filter(x => x.by === "wrong").map(x => x.is || "")], ["without water", ["line$\\,{3}$", "without water"], ["", "", "without water", ""]]);

  // a second device sees all of this, and its checks know it
  const r = button(await page(srv, "wrong-2", o));
  await r.look("s-1.2-1", 40);
  await r.until(`document.querySelectorAll("#q-1 .marks .t").length===3`, 9000);
  await p.ev(`H.text=(n,t)=>"new "+n;H.think=10000`);
  await p.press("1.2", "You read it wrong");
  await p.tap(1);
  is("the other device drops the feedback, too", await r.until(`document.querySelectorAll("#q-1 .marks .q").length===2`, 9000), true);
  await p.done(5);
  is("and gets the new reading", await r.until(`/Line 1 is now read as: new 1/.test(document.getElementById("parts").innerText.replace(/\\s+/g," "))`, 9000), true);
  await r.write("s-1.2-1", w => w.text("more", 100, 140, 14));
  await r.clickOn("#check");
  await r.done(1);
  is("its check knows what was rejected", [/Line 1 does not say "other 1"/.test(await r.ev("H.asked[0].text")), /Line 3 does not say "line\$\\,\{3\}\$" and not "without water"/.test(await r.ev("H.asked[0].text"))], [true, true]);
  is("messages of the browser", [...p.logs, ...r.logs].filter(l => !/map\.png|404/.test(l)), []);
  await end("wrong", p, r, srv);
})().catch(x => { console.log("BROKEN", x.stack || x); process.exit(1); });
