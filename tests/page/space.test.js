// More and less space, space that grows by itself, Clear beside a question, Reset for the exam, and a second device that sees it all.
"use strict";
const { server, page, is, end, sleep } = require("../lib/bench.js"), mixed = require("../lib/mixed.js");
(async () => {
  const srv = await server(mixed.course()), o = { sheets: 5, fast: 2, settings: { allowed: "claude:Claude", auto: false } }, [p, two] = await Promise.all([page(srv, "space", o), page(srv, "space2", o)]);
  const top = (id, q = p) => q.ev(`Math.round(document.getElementById(${JSON.stringify(id)}).getBoundingClientRect().top-document.getElementById("q-1").getBoundingClientRect().top)`), room = (id, q = p) => q.ev(`Math.round([...document.querySelectorAll('[id^="s-${id}-"]')].reduce((a,e)=>a+e.getBoundingClientRect().height,0)/parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--k")))`), doc = () => srv.docs.get("data/users/u_1/mixed");
  const more = id => p.clickOn(`[aria-label="More space for part ${id}"]`), less = id => p.clickOn(`[aria-label="Less space for part ${id}"]`), hidden = l => p.ev(`document.querySelector('[aria-label=${JSON.stringify(l)}]').hidden`);
  const ink = id => (srv.docs.get("data/users/u_1/mixed/ink/" + id) || { s: [] }).s.length;
  await p.look("s-1.3", 40);
  const h = await room("1.2"), y = await top("s-1.3"), k = await p.ev(`+getComputedStyle(document.documentElement).getPropertyValue("--k")`);
  is("first height", h, 168);
  is("less space is not offered", await hidden("Less space for part 1.2"), true);
  await more("1.2");
  const h2 = await room("1.2");
  is("more space", h2 > h + 100, true);
  is("the next part drops down by the same amount", Math.abs((await top("s-1.3") - y) / k - (h2 - h)) < 3, true);
  is("less space is offered now", await hidden("Less space for part 1.2"), false);
  await p.saved();
  is("the other device opens it, too", await two.until(`document.querySelectorAll('[id^="s-1.2-"]').length===${await p.ev(`document.querySelectorAll('[id^="s-1.2-"]').length`)}`, 5000) && await room("1.2", two), h2);
  await less("1.2");
  is("less space", await room("1.2"), h);

  // the space grows with the writing
  await p.look("s-1.2-1", 100);
  await p.write("s-1.2-1", w => { for (let i = 0; i < 4; i++) w.text("cell wall", 100, 15 + i * 35, 14); });
  const h3 = await room("1.2");
  is("it grew before the writing reached the end", h3 > h, true);
  await p.write("s-1.2-1", w => w.text("more words", 100, 170, 14));
  is("writing goes on in the new space", await room("1.2") >= h3, true);
  await p.saved();
  is("nothing lies on the next part", ink("1.3"), 0);

  // every part has its own space, also below the last one
  await more("1.3");
  is("part 1.3 on its own", [await room("1.3") > 200, await room("1.2") >= h3], [true, true]);
  await p.look("s-1.3-1", 60);
  await p.write("s-1.3-1", w => w.stroke([[120, 20], [120, 90], [240, 90]], 20));
  await p.clickOn("#check");
  await p.until(`/Checked at/.test(document.getElementById("state").textContent)`, 9000);
  await p.press("1.2", "Hint");
  await p.saved();
  is("points before", await p.text("#points"), /^[1-9]\d* of 12/);

  // Clear beside question 1
  await p.look("s-q1", 20);
  await p.clickOn('[aria-label="Clear question 1 and start over"]');
  await sleep(200);
  is("it asks first", await p.text("#restart-title"), "Clear question 1 and start over?");
  is("and says what goes", await p.text("#restart-text"), /^This removes everything on question 1: your writing, the extra space, the feedback \(\d+ of 12 points\), and your questions/);
  await p.clickOn('#restart [popovertargetaction="hide"]');
  is("Cancel changes nothing", [await p.ev(`document.getElementById("restart").matches(":popover-open")`), ink("1.2-1") > 20], [false, true]);
  await p.clear("question 1");
  is("cleared", [await room("1.2"), await room("1.3"), await p.text("#points"), await p.ev(`document.querySelectorAll("#q-1 .marks *").length`)], [168, 72, "0 of 12", 5]);
  await p.saved();
  is("cleared in the storage", [ink("1.2-1"), ink("1.3-1"), !!doc().u["1"]], [0, 0, false]);
  is("cleared on the other device", [await two.until(`document.getElementById("points").textContent==="0 of 12"`, 4000), await room("1.2", two)], [true, 168]);
  await p.clickOn("#undo");
  is("undo brings all of it back", [await p.text("#points") !== "0 of 12", await room("1.2") > 168], [true, true]);
  await p.saved();
  is("in the storage, too", ink("1.2-1") > 20, true);
  is("and on the other device", await two.until(`document.getElementById("points").textContent!=="0 of 12"`, 5000), true);

  // a name in the head, work in question 3, then Reset
  await p.look("s-top", 90);
  await p.write("s-top", w => w.text("sam", 330, 78, 10));
  await p.clickOn('#tabs [data-q="3"]');
  await p.look("s-3.1", 20);
  await p.write("s-3.1", w => w.text("lima", 210, 8, 13));
  await sleep(300);
  is("question 3 is cleared part by part", await p.ev(`[...document.querySelectorAll("#q-3 .wipe")].filter(b=>!b.hidden).map(b=>b.title)`), ["Clear part 3.1 and start over"]);
  await p.ev(`document.getElementById("desk").scrollTop=0`);
  await sleep(100);
  await p.clickOn('[aria-label="Reset this exam and start over"]');
  await sleep(500);
  is("Reset asks first", await p.text("#restart-text"), /^This removes everything on all 5 questions: .* The other exams stay as they are\. Undo can bring it back/);
  await p.clickOn("#restart-go");
  await p.saved();
  is("the exam is empty", [ink("top"), ink("1.2-1"), ink("3.1"), Object.keys(doc().u)], [0, 0, 0, []]);
  is("no button is left", await p.ev(`[...document.querySelectorAll(".wipe,.reset")].filter(b=>!b.hidden).length`), 0);
  await p.clickOn("#undo");
  await p.saved();
  is("undo", [ink("top") > 2, ink("1.2-1") > 20, ink("3.1") > 2], [true, true, true]);
  is("messages of the browser", [...p.logs, ...two.logs].filter(l => !/map\.png|404/.test(l)), []);
  await end("space", p, two, srv);
})().catch(x => { console.log("BROKEN", x.stack || x); process.exit(1); });
