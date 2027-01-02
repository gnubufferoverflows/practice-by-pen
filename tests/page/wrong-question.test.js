// "You read it wrong" at a question that was written by hand; and the student who writes by hand that a line was read wrong.
"use strict";
const { server, page, is, end, sleep } = require("../lib/bench.js"), mixed = require("../lib/mixed.js"), button = require("../lib/wrong.js");
const open = async (srv, name) => button(await page(srv, name, { sheets: 5, fast: 3, settings: { allowed: "claude:Claude", auto: false } }));
async function question() {
  const srv = await server(mixed.course()), p = await open(srv, "wrong-question"), last = () => p.ev("H.asked.at(-1).text"), asks = () => srv.docs.get("data/users/u_1/mixed").asks["1"], many = () => p.ev(`document.querySelectorAll("#asked .asked").length`);
  const acts = () => p.ev(`[...document.querySelectorAll("#asked .asked .acts button")].map(b=>b.textContent)`), wrong = () => p.ev(`[...document.querySelectorAll("#asked .asked .acts button")].find(b=>b.textContent==="You read it wrong").click()`);
  await p.look("s-1.2-1", 40);
  await p.ev(`H.reply=t=>/The student says that the question is: "why is it 1\\/4"/.test(t)?"ASKED why is it $\\\\frac14$?\\nANSWER Third answer.":/It does not say "why is it 114\\?"/.test(t)?"ASKED why is it 1y?\\nANSWER Second answer.":"ASKED why is it 114?\\nANSWER First answer."`);
  await p.clickOn("#ask");
  await p.write("s-1.2-1", w => w.text("why is it 1/4?", 90, 40, 13));
  await p.clickOn("#check");
  await p.done(1);
  is("the button stands at the answer", [await acts(), await p.text("#asked summary")], [["Ask more", "Show on page", "You read it wrong"], /why is it 114\?$/.exec(await p.text("#asked summary")) ? await p.text("#asked summary") : "why is it 114?"]);
  await p.saved();
  const first = asks()[0].t;
  await p.ev("H.think=1500");
  await wrong();
  await sleep(150);
  is("the old answer is gone while the AI reads", [await many(), /^Reading/.test(await p.text("#state"))], [0, true]);
  await p.done(2);
  const t = await last();
  is("what the AI is told", [/READ IT AGAIN/.test(t), /It does not say "why is it 114\?"\./.test(t), /Student: why is it 114/.test(t), /undefined|NaN|\[object/.test(t)], [true, true, false, false]);
  is("the same strokes go out again", (await p.colors(-1, 0)).violet > 300, true);
  is("the second answer", [/why is it 1y\?/.test(await p.text("#asked summary")), await many()], [true, 1]);
  await p.saved();
  is("it takes the place of the first one", [asks().length, asks()[0].no, asks()[0].of], [1, ["why is it 114?"], [first]]);

  // wrong again: now the student can say it in words
  await wrong();
  await sleep(150);
  is("a field", await p.text("#asked .words label"), "What does your question say?");
  await wrong();
  await sleep(100);
  is("it closes again", await p.ev(`document.querySelectorAll("#asked .words").length`), 0);
  await wrong();
  await sleep(100);
  await p.clickOn("#asked .words input");
  await p.type("why is it 1/4");
  await p.clickOn("#asked .words button");
  await p.done(3);
  is("the third answer", [/does not say "why is it 114\?" and not "why is it 1y\?"/.test(await last()), /Third answer/.test(await p.text("#asked")), await many()], [true, true, 1]);
  await p.saved();
  await sleep(200);
  is("what is saved", [asks().length, asks()[0].is, srv.docs.get("data/users/u_1/mixed/log/1").c.map(x => x.by)], [1, "why is it 1/4", ["ask", "wrong", "ask", "wrong", "ask"]]);

  // no answer: the old one is there again. And a device with the first answer does not bring it back
  await p.ev(`H.mode="usage"`);
  await wrong();
  await sleep(100);
  await p.clickOn("#asked .words button");
  await p.done(4);
  is("without an answer the old one stays", [await many(), /Third answer/.test(await p.text("#asked")), await p.ev(`document.getElementById("state").classList.contains("bad")`)], [1, true, true]);
  const now = srv.docs.get("data/users/u_1/mixed"), old = JSON.parse(JSON.stringify(now));
  old.asks["1"] = [{ ...now.asks["1"][0], t: first, q: "why is it 114?", a: "First answer.", no: undefined, is: undefined, of: undefined }];
  old.last = now.last + 1;
  srv.put("data/users/u_1/mixed", old);
  await sleep(700);
  is("an older copy from another device", [await many(), /Third answer/.test(await p.text("#asked"))], [1, true]);
  is("messages of the browser", p.logs.filter(l => !/map\.png|404|rate_limited/.test(l)), []);
  await p.close();
  srv.close();
}
async function line() {                                 // the student writes with the violet pen that a line was read wrong
  const srv = await server(mixed.course()), p = await open(srv, "wrong-line"), text = n => p.ev(`H.asked.at(${n}).text`);
  await p.look("s-1.2-1", 40);
  await p.ev(`H.part="1.2";H.mode="wrong";H.bad=2;H.text=(n,t)=>n===2?(/does not say/.test(t)?"is stiff":"is stuff"):"line "+n`);
  await p.write("s-1.2-1", w => { w.text("cell wall", 100, 20, 14); w.text("is stiff", 100, 50, 14); w.text("without", 100, 80, 14); });
  await p.clickOn("#check");
  await p.done(1);
  await p.ev(`H.mode="right";H.reply="ASKED I wrote stiff, not stuff\\nANSWER You are right: line 2 says *is stiff*.\\nThen the line is right.\\nAGAIN 2"`);
  await p.clickOn("#ask");
  await p.write("s-1.2-1", w => w.text("stiff not stuff", 300, 50, 13));
  await p.clickOn("#check");
  await p.done(3);
  is("the AI can say that a line was read wrong", [/\n2 \| wrong \| is stuff\n/.test(await text(1)), /\nAGAIN the number of the line/.test(await text(1))], [true, true]);
  is("the last row is not part of the answer", [/Then the line is right\./.test(await p.text("#asked")), /AGAIN/.test(await p.text("#asked"))], [true, false]);
  is("the line is then read again by itself", [/read line 2 wrong/.test(await text(2)), /Line 2 does not say "is stuff"\. The student about this line: "I wrote stiff, not stuff"/.test(await text(2)), await p.marks(), /Line 2 is now read as: is stiff/.test(await p.text("#parts"))], [true, true, [3, 0, 0], true]);
  await p.ev(`H.reply="ASKED why?\\nANSWER Because.\\nAGAIN 9"`);
  await p.clickOn("#ask");
  await p.write("s-1.2-1", w => w.text("why?", 300, 90, 13));
  await p.clickOn("#check");
  await p.done(4);
  await sleep(500);
  is("a line that does not exist", await p.ev("H.asked.length"), 4);
  is("messages of the browser", p.logs.filter(l => !/map\.png|404/.test(l)), []);
  await p.close();
  srv.close();
}
Promise.all([question(), line()]).then(() => end("wrong-question")).catch(x => { console.log("BROKEN", x.stack || x); process.exit(1); });
