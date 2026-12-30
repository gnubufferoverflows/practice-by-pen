// Feedback: silent until a good part is done, marks on the paper, hints and solutions, and what happens when something goes wrong.
"use strict";
const { server, page, is, end, sleep } = require("../lib/bench.js"), mixed = require("../lib/mixed.js");
(async () => {
  const srv = await server(mixed.course()), p = await page(srv, "feedback", { sheets: 5, fast: 4 });
  const asked = () => p.ev("H.asked.length"), doc = () => srv.docs.get("data/users/u_1/mixed");
  is("asks first", await p.text("#intro-text"), /^An AI can read your handwriting while you work\. .* It uses the limits of your own plan/);
  is("nothing is sent before", await asked(), 0);
  is("cards of question 1", (await p.cards()).map(c => c[0]), ["1.1", "1.2", "1.3"]);
  await p.look("s-1.2-1", 40);
  await p.write("s-1.2-1", w => { w.text("cell wall", 100, 20, 14); w.text("is stiff", 100, 50, 14); w.text("without", 100, 80, 14); });
  await sleep(2600);
  is("still nothing is sent", await asked(), 0);
  is("state", await p.text("#state"), "Turn on feedback, or press Check now.");
  await p.clickOn("#allow");
  await p.until(`document.getElementById("intro").hidden`);
  is("a short test at the start", await p.ev("H.asked[0].text"), /^Reply with the single word/);
  is("then the first look by itself", await p.until("H.asked.length>1", 6000), true);
  const text = await p.ev("H.asked[1].text");
  is("course, language and level are in the request", /Science/.test(text) && /short answers/.test(text), true);
  is("the correct solution is in the request", /power stations/.test(text) && /cellulose 3 points/.test(text), true);
  is("the description of the figure, too", /the nucleus lies right of the middle/.test(text), true);
  is("feedback", await p.until(`/The start is right/.test(document.getElementById("parts").innerText)`, 6000), true);
  is("points", await p.text("#points"), "3 of 12");
  is("ticks on the paper", await p.ev(`document.querySelectorAll("#q-1 .marks .t").length`), 3);
  is("table in the head", await p.ev(`document.querySelector('#s-top .s[data-q="1"]').textContent`), "3");
  is("state after a look", await p.text("#state"), /^Checked at \d/);

  // nothing changes: nothing is sent again
  const n = await asked();
  await sleep(2500);
  is("no second request without news", await asked(), n);

  // the AI does not want to speak yet
  await p.ev(`H.when="wait"`);
  await p.clickOn('#tabs [data-q="2"]');
  await p.look("s-2-1", 40);
  await p.write("s-2-1", w => { w.text("the sun stands", 90, 20, 14); w.text("in the sky", 90, 50, 14); });
  await p.until(`H.asked.length>${n}`, 8000);
  await p.until(`!/Reading/.test(document.getElementById("state").textContent)`);
  is("silence", await p.text("#state"), "Nothing to say yet. Keep going, or press Check now.");
  is("no marks on the paper", await p.ev(`document.querySelectorAll("#q-2 .marks .t, #q-2 .marks .x").length`), 0);
  is("no points", await p.text("#points"), "0 of 8");
  is("but the reading is kept for the chat", doc() && doc().u && doc().u["2"] ? doc().u["2"].lines.every(l => l.h) : await p.until("false", 1200) || srv.docs.get("data/users/u_1/mixed").u["2"].lines.every(l => l.h), true);
  await p.clickOn("#check");
  await p.until(`/The start is right/.test(document.getElementById("parts").innerText)`, 6000);
  is("Check now: everything", await p.text("#points"), "3 of 8");
  is("formula in the picture list", await p.ev(`H.asked.at(-1).images>0`), true);

  // a mistake
  await p.ev(`H.when="";H.mode="wrong";H.bad=3`);
  await p.look("s-2-1", 80);
  await p.write("s-2-1", w => { w.text("it is nearer", 90, 80, 14); });
  is("a mistake is said", await p.until(`/this is not right yet/.test(document.getElementById("parts").innerText)`, 12000), true);
  is("wave under the line", await p.ev(`document.querySelectorAll("#q-2 .marks .x").length`), 1);
  is("verdict in words", (await p.cards())[0][1], "Look at line 3");
  is("tab in red", await p.ev(`document.querySelector('#tabs [data-q="2"]').classList.contains("wrong")`), true);
  await p.clickOn("#parts .say .ref");
  await sleep(100);
  is("the number leads to the line", await p.ev(`document.querySelectorAll("#q-2 .marks .flash").length`), 1);

  // hint and solution of the author
  await p.clickOn('#tabs [data-q="1"]');
  is("hint button", await p.press("1.2", "Hint"), true);
  await sleep(150);
  is("hint", /Which part does an animal cell not have|What comes after/.test(await p.text("#parts")), true);
  is("solution button", await p.press("1.3", "Solution"), true);
  await sleep(200);
  is("a solution with a figure", await p.ev(`(b=>[!!b.querySelector("figure img"),b.querySelector("figcaption").textContent,b.querySelector("img").naturalWidth>0])([...document.querySelectorAll("#parts .sol")].find(b=>!b.hidden))`), [true, "The curve", true]);
  is("it was noted that the solution is open", await p.until("1", 100) && (await sleep(900), !!srv.docs.get("data/users/u_1/mixed").shown["1.3"].sol), true);
  is("the marking notes of part 1.2 are not shown to the student", await p.press("1.2", "Solution") && (await sleep(150), /How the points are given|cellulose 3 points/.test(await p.text("#parts"))), false);

  // errors
  for (const [mode, text] of [["usage", /usage limit of your AI is reached/], ["rate_limited", /Too many checks/], ["odd", /cannot read/], ["session_expired", /signed out/], ["internal", /did not arrive/]]) {
    await p.ev(`H.mode=${JSON.stringify(mode)}`);
    await p.clickOn("#check");
    is("error " + mode, await p.until(`${text}.test(document.getElementById("state").textContent)`, 20000), true);
    is("in red " + mode, await p.ev(`document.getElementById("state").classList.contains("bad")`), true);
  }
  await p.ev(`H.mode="right"`);
  await p.clickOn("#check");
  is("well again", await p.until(`/^Checked at/.test(document.getElementById("state").textContent)`, 20000), true);

  // stop
  await p.ev("H.think=9000");
  await p.clickOn("#check");
  await p.until(`document.getElementById("check").textContent==="Stop"`);
  await p.clickOn("#check");
  is("stop", await p.until(`document.getElementById("check").textContent==="Check now"`), true);
  is("no message about it", await p.ev(`document.getElementById("state").classList.contains("bad")`), false);

  // automatic looks off
  await p.ev(`H.think=100;document.getElementById("auto").click()`);
  const m = await asked();
  await p.look("s-1.2-1", 100);
  await p.write("s-1.2-1", w => w.text("water goes away", 100, 110, 14));
  await sleep(3000);
  is("no look by itself", await asked(), m);
  is("state without looks", await p.text("#state"), "Press Check now for feedback.");
  is("messages of the browser", p.logs.filter(l => !/map\.png|404|console\.warning? AI: |console\.warning AI/.test(l)), []);
  await end("feedback", p, srv);
})().catch(x => { console.log("BROKEN", x.stack || x); process.exit(1); });
