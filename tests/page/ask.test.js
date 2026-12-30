// Questions to the AI, written by hand on the page.
"use strict";
const { server, page, is, end, sleep } = require("../lib/bench.js"), mixed = require("../lib/mixed.js");
(async () => {
  const srv = await server(mixed.course()), p = await page(srv, "ask", { sheets: 5, fast: 3, settings: { allowed: "claude:Claude" } });
  const asks = () => p.ev(`[...document.querySelectorAll("#asked>.asked, #asked .older .asked")].map(e=>e.innerText.replace(/\\s+/g," ").trim())`), last = () => p.ev("H.asked.at(-1).text"), doc = () => srv.docs.get("data/users/u_1/mixed");
  await p.look("s-1.2-1", 40);
  await p.write("s-1.2-1", w => { w.text("cell wall", 100, 20, 14); w.text("is stiff", 100, 50, 14); });
  await p.clickOn("#ask");
  is("tip", await p.text(".tip"), /^Write your question anywhere on the page/);
  is("violet pen", await p.ev(`[document.getElementById("ask").getAttribute("aria-pressed"),document.querySelector(".sheet").className]`), ["true", "sheet ask"]);
  const before = await p.ev("H.asked.length");
  await p.write("s-1.2-1", w => w.text("what is a stroma", 100, 95, 13));
  is("the question goes out by itself", await p.until(`H.asked.slice(${before}).some(a=>/written a question to you by hand/.test(a.text))`, 6000), true);
  const text = await p.ev(`H.asked.find(a=>/written a question to you by hand/.test(a.text)).text`), at = await p.ev(`H.asked.findIndex(a=>/written a question to you by hand/.test(a.text))`), many = await p.ev("H.asked.length");
  is("it names the part", /part 1\.2/.test(text), true);
  is("the course is known", /Science/.test(text) && /short answers/.test(text), true);
  const c = await p.colors(at - many, 0);
  is("violet and blue ink in the picture", c.violet > 300 && c.blue > 200, true);
  is("the figure of the question is sent, too", (await p.colors(at - many, 1)).green > 1000, true);
  is("answer", await p.until(`/The fluid around the thylakoids/.test(document.getElementById("asked").innerText)`, 5000), true);
  is("bold words in it", await p.ev(`document.querySelector("#asked b")?.textContent`), "around");
  is("the question as it was read", (await asks())[0], /^\?? ?what is a stroma\?/);
  is("no asterisks are left", /\*/.test((await asks())[0]), false);
  is("the pen writes work again", await p.ev(`document.getElementById("pen").getAttribute("aria-pressed")`), "true");
  is("a sign on the paper", await p.ev(`document.querySelectorAll("#q-1 .marks .a").length`), 1);
  await p.clickOn("#asked .ref");
  is("the number leads to the line", await p.until(`document.querySelectorAll("#q-1 .marks .flash").length>0`, 1000), true);
  await p.saved();
  is("saved with its place", (x => [x.u, x.q, x.a.includes("[[2]]"), Object.keys(x.at)])(doc().asks["1"][0]), ["1", "what is a stroma?", true, ["2"]]);

  // a check does not see the question
  await p.until(`!/Reading|Checking/.test(document.getElementById("state").textContent)`, 9000);
  await p.clickOn("#check");
  await p.until(`/Checked at/.test(document.getElementById("state").textContent)`, 9000);
  is("a check sees only the work", [(await p.colors(-1, 0)).violet < 40, /what is a stroma/.test(await last())], [true, false]);
  is("two lines of work", /Lines 1 to 2|lines 1 to 2/.test(await last()), true);

  // an unfinished question waits; "Ask now" sends it
  await p.ev(`H.reply="WAIT"`);
  await p.key("a");
  await p.write("s-1.2-1", w => w.text("why is", 100, 125, 13));
  is("unfinished", await p.until(`/looks unfinished/.test(document.getElementById("state").textContent)`, 8000), true);
  is("button", await p.text("#check"), "Ask now");
  await p.ev(`H.reply="ASKED why is it so?\\nANSWER Because of $x^2$.\\n\\nLook at it."`);
  await p.clickOn("#check");
  is("Ask now", await p.until(`/Because of/.test(document.getElementById("asked").innerText)`, 5000), true);
  is("a formula in the answer", await p.ev(`!!document.querySelector("#asked .katex")`), true);
  is("the older one is folded", await p.ev(`[...document.querySelectorAll("#asked .asked")].map(e=>e.open)`), [true, false]);
  is("the earlier question is in the request", /what is a stroma/.test(await last()), true);

  // a question in another part and in another question; an error; Stop
  await p.clickOn('#tabs [data-q="3"]');
  await p.key("a");
  await p.look("s-3.2", 20);
  await p.write("s-3.2", w => w.text("is it lima", 330, 8, 12));
  is("part 3.2", await p.until(`/part 3\\.2/.test(H.asked.at(-1).text)`, 6000), true);
  await p.until(`/Because of/.test(document.getElementById("asked").innerText)`, 5000);
  await p.ev(`H.mode="internal"`);
  await p.key("a");
  await p.write("s-3.1", w => w.text("is it far", 330, 8, 12));
  is("an error is said", await p.until(`/did not arrive/.test(document.getElementById("state").textContent)`, 6000), true);
  await p.ev(`H.mode="right"`);
  await p.clickOn("#check");
  is("and it can be sent again", await p.until(`document.querySelectorAll("#asked .asked").length===2`, 6000), true);

  // the AI finds a question in normal ink while it checks
  await p.clickOn('#tabs [data-q="2"]');
  await p.look("s-2-1", 40);
  await p.ev(`H.q=2;H.reply="ASKED what is it?\\nANSWER It is the sun."`);
  await p.write("s-2-1", w => { w.text("the sun stands", 90, 20, 14); w.text("what is it", 90, 50, 14); w.text("in the sky", 90, 80, 14); });
  is("a question in the work gets its answer", await p.until(`/It is the sun/.test(document.getElementById("asked").innerText)`, 15000), true);
  is("after a reload the answers are there", (await p.saved(), await p.open(srv.url), await p.until(`/It is the sun/.test(document.getElementById("asked").textContent)`, 9000)), true);
  is("messages of the browser", p.logs.filter(l => !/map\.png|404|AI: internal/.test(l)), []);
  await end("ask", p, srv);
})().catch(x => { console.log("BROKEN", x.stack || x); process.exit(1); });
