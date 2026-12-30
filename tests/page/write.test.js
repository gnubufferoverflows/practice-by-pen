// Writing, erasing, undo, saving, and what is still there after a reload.
"use strict";
const { server, page, is, end, sleep } = require("../lib/bench.js"), mixed = require("../lib/mixed.js");
(async () => {
  const srv = await server(mixed.course()), p = await page(srv, "write", { sheets: 5 });
  const ink = id => { const d = srv.docs.get("data/users/u_1/mixed/ink/" + id); return d ? d.s.length : 0; };
  is("title of the window", await p.ev("document.title"), "Science – practice by pen");
  is("exams in the menu", await p.ev(`[...document.querySelectorAll("#exam option")].map(o=>o.textContent)`), ["Mixed exam", "Other exam"]);
  is("one tab for each question", await p.ev(`[...document.querySelectorAll("#tabs button")].map(b=>b.textContent)`), ["1", "2", "3", "4", "5"]);
  is("print", await p.text("#s-top"), /^Science Mixed exam 60 minutes · 37 points/);
  is("points to fill in", await p.ev(`[...document.querySelectorAll("#s-top .score tr")].map(r=>[...r.children].map(c=>c.innerText.trim()))`), [["1", "2", "3", "4", "5", "Total"], ["", "", "", "", "", ""], ["12", "8", "4", "10", "3", "37"]]);
  is("undo is off at the start", await p.ev(`[document.getElementById("undo").disabled,document.getElementById("redo").disabled]`), [true, true]);

  await p.until(`document.getElementById("saved").textContent==="Saved"`);
  await p.look("s-1.2-1", 30);
  await p.write("s-1.2-1", w => { w.text("cell wall", 100, 20, 14); w.text("stiff", 100, 50, 14); });
  const n = await p.until(`document.getElementById("saved").textContent==="Saved"`, 6000);
  is("saved", n, true);
  const count = ink("1.2-1");
  is("strokes in the storage", count > 12, true);
  is("no writing over an own save", srv.stats.over, 0);
  is("notes show this question", await p.text("#title"), "Question 1");
  is("clear button of this question", await p.ev(`[...document.querySelectorAll(".wipe")].filter(b=>!b.hidden).map(b=>b.title)`), ["Clear question 1 and start over"]);

  // undo, redo
  await p.clickOn("#undo");
  await p.key("z", 2);
  await p.saved();
  is("two strokes back", ink("1.2-1"), count - 2);
  await p.key("y", 2);
  await p.key("z", 10);
  await p.saved();
  is("and there again", ink("1.2-1"), count);

  // eraser: one stroke of it through the second line takes only this line
  await p.key("e");
  is("eraser is on", await p.ev(`document.getElementById("eraser").getAttribute("aria-pressed")`), "true");
  const [x0, y0, k] = await p.where("s-1.2-1", 95, 58);
  await p.stroke(Array.from({ length: 30 }, (_, i) => [x0 + i * 3 * k, y0 + (i % 2) * 5 * k, .5]));
  await p.saved();
  const left = ink("1.2-1");
  is("the second line is gone", left < count - 4 && left > 6, true);
  await p.clickOn("#undo");
  await p.key("p");
  // the other end of the pen erases, too
  await p.stroke(Array.from({ length: 20 }, (_, i) => [x0 + i * 4 * k, y0 + (i % 2) * 5 * k, .5]), { button: "right", buttons: 2 });
  await p.saved();
  is("side button erases", ink("1.2-1") < count - 3, true);
  await p.clickOn("#undo");

  // writing on the printed text and into a figure
  await p.look("s-q1", 90);
  await p.write("s-q1", w => w.stroke([[250, 100], [300, 110], [330, 140], [280, 170], [250, 100]], 12));
  await p.look("s-top", 90);
  await p.write("s-top", w => w.text("sam", 330, 78, 10));
  await p.saved();
  is("ink on the figure", ink("q1"), 1);
  is("ink in the head of the exam", ink("top") > 2, true);

  // reload: everything is there, at the same place
  await p.ev("scrollTo(0,0)");
  await p.clickOn('#tabs [data-q="3"]');
  await p.look("s-3.1", 20);
  await p.write("s-3.1", w => w.text("lima", 210, 8, 13));
  await p.saved();
  await p.open(srv.url);
  await p.until(`document.querySelectorAll(".sheet").length===5&&document.getElementById("saved").textContent==="Saved"`, 9000);
  is("it opens where you worked last", await p.text("#title"), "Question 3");
  is("strokes on the screen again", await p.ev(`(()=>{const c=document.querySelector("#s-3\\\\.1 canvas"),x=c.getContext("2d").getImageData(0,0,c.width||1,c.height||1).data;let n=0;for(let i=3;i<x.length;i+=4)if(x[i]>60)n++;return n>50})()`), true);
  is("nothing new was saved by the reload", ink("1.2-1"), count);

  // the other exam, and its address
  await p.ev(`(s=>{s.value="other";s.dispatchEvent(new Event("change"))})(document.getElementById("exam"))`);
  await p.until(`document.querySelectorAll(".sheet").length===1`);
  is("other exam", await p.text("#q-1 h1"), "Other exam");
  is("address", await p.ev("location.hash"), "#other");
  await p.ev(`location.hash="#mixed/4"`);
  await p.until(`document.querySelectorAll(".sheet").length===5`);
  is("an address with a question", await p.until(`document.getElementById("title").textContent==="Question 4"`), true);

  // size
  const w0 = await p.ev(`document.getElementById("q-1").offsetWidth`);
  await p.clickOn("#bigger");
  is("larger", await p.ev(`Math.round(document.getElementById("q-1").offsetWidth/${w0}*100)`), 125);
  is("the same question stays in view", await p.text("#title"), "Question 4");
  await p.clickOn("#zoom");
  is("fits again", await p.ev(`document.getElementById("q-1").offsetWidth`), w0);
  is("messages of the browser", p.logs.filter(l => !/map\.png|404/.test(l)), []);
  await end("write", p, srv);
})().catch(x => { console.log("BROKEN", x.stack || x); process.exit(1); });
