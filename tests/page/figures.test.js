// Figures: how they are shown, how you write on them, and what of them the AI gets to see.
"use strict";
const { server, page, is, end, sleep } = require("../lib/bench.js"), mixed = require("../lib/mixed.js"), path = require("path"), fs = require("fs"), os = require("os");
const OUT = process.env.OUT || "";
(async () => {
  const srv = await server(mixed.course()), p = await page(srv, "figures", { sheets: 5, fast: 2, settings: { allowed: "claude:Claude", auto: false } });
  const img = sel => p.ev(`(i=>i&&(r=>[i.naturalWidth>0,Math.round(r.width/parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--k"))),i.alt])(i.getBoundingClientRect()))(document.querySelector(${JSON.stringify(sel)}))`);
  is("a photo or scan (PNG)", await img("#s-q1 figure img"), [true, 471, "A plant cell"]);
  is("its caption", await p.text("#s-q1 figcaption"), "A plant cell");
  is("a drawing (SVG), 55 per cent of the text", await img("#s-1\\.3 figure img"), [true, 243, "Empty axes"]);
  is("a whole page from the scanner, from edge to edge", await img("#s-4 figure img"), [true, 595, "Page 4 of the paper"]);
  is("nothing of it is cut off", await p.ev(`(()=>{const a=document.querySelector("#s-4 figure img").getBoundingClientRect(),b=document.getElementById("q-4").getBoundingClientRect(),c=document.getElementById("s-4").getBoundingClientRect();return[Math.abs(a.left-b.left)<1.5,Math.abs(a.right-b.right)<1.5,a.bottom<=c.bottom+1]})()`), [true, true, true]);
  is("figures as options", await p.ev(`[...document.querySelectorAll("#s-5 .opt img")].map(i=>i.naturalWidth>0&&i.getBoundingClientRect().width>60)`), [true, true]);
  is("the description is not shown", await p.ev(`/round plant cell; the nucleus/.test(document.getElementById("stack").innerText)`), false);
  is("a missing figure is named", await p.text("#s-5 .missing"), /map\.png/);
  is("without a button here", await p.ev(`!!document.querySelector("#s-5 .missing button")`), false);

  // draw into the axes, and look at what the AI gets
  await p.look("s-1.3", 60);
  const box = await p.ev(`(()=>{const a=document.querySelector("#s-1\\\\.3 figure img").getBoundingClientRect(),b=document.getElementById("s-1.3").getBoundingClientRect(),k=b.width/595.276;return[(a.left-b.left)/k,(a.top-b.top)/k,a.width/k,a.height/k]})()`), at = (x, y) => [box[0] + x / 240 * box[2], box[1] + y / 150 * box[3]];
  await p.write("s-1.3", w => w.stroke([at(30, 125), at(60, 70), at(100, 45), at(150, 36), at(220, 34)], 20));
  await p.look("s-q1", 60);
  await p.write("s-q1", w => w.stroke([[230, 110], [330, 120], [340, 190], [240, 200], [230, 110]], 20));
  await p.look("s-1.2-1", 30);
  await p.write("s-1.2-1", w => w.text("cell wall", 100, 20, 14));
  await p.clickOn("#check");
  await p.until(`/Checked at/.test(document.getElementById("state").textContent)`, 9000);
  const text = await p.ev("H.asked.at(-1).text"), n = await p.ev("H.asked.at(-1).images"), all = [];
  for (let i = 0; i < n; i++) { all.push(await p.colors(-1, i)); if (OUT) await p.picture(-1, i, path.join(OUT, `figures-${i}.png`)); }
  is("pictures", n >= 3 && n <= 5, true);
  is("the drawing lies on its axes in one picture", all.some(c => c.blue > 300 && c.dark + c.ink > 1500 && c.h > 250), true);
  is("the ink on the photo is there with the photo", all.some(c => c.blue > 150 && c.green > 800), true);
  is("the printed figures without the ink", /the printed figures/.test(text) && all.some(c => c.blue < 30 && c.green > 3000), true);
  is("the figure of the solution, too", /figures? of the correct solution/.test(text), true);
  is("descriptions in the request", /empty axes: the time t to the right/.test(text) && /rises from the origin and becomes flat/.test(text), true);
  is("the drawing is one line with one number", (await p.ev(`document.querySelectorAll('#q-1 .marks .t').length`)), 3);

  // the page from the scanner: writing on it
  await p.clickOn('#tabs [data-q="4"]');
  await p.look("s-4", 380);
  await p.write("s-4", w => { w.stroke([[340, 440], [380, 435], [430, 410], [500, 330]], 20); w.text("s", 505, 330, 11); });
  await p.look("s-4-1", 40);
  await p.write("s-4-1", w => w.text("faster", 100, 30, 14));
  await p.clickOn("#check");
  await p.until(`/Checked at/.test(document.getElementById("state").textContent)`, 9000);
  const m = await p.ev("H.asked.at(-1).images"), four = [];
  for (let i = 0; i < m; i++) { four.push(await p.colors(-1, i)); if (OUT) await p.picture(-1, i, path.join(OUT, `scan-${i}.png`)); }
  is("the page and the ink on it", four.some(c => c.blue > 200 && c.ink > 8000), true);
  is("the whole width of the page", four[0].w / four[0].h > 0.8, true);

  // options that are figures: a circle around one of them
  await p.clickOn('#tabs [data-q="5"]');
  await p.look("s-5", 160);
  const b = await p.ev(`(()=>{const a=document.querySelectorAll("#s-5 .opt img")[1].getBoundingClientRect(),b=document.getElementById("s-5").getBoundingClientRect(),k=b.width/595.276;return[(a.left-b.left)/k,(a.top-b.top)/k,a.width/k,a.height/k]})()`);
  await p.write("s-5", w => w.stroke([[b[0] - 24, b[1] + 6], [b[0] - 10, b[1] - 4], [b[0] - 4, b[1] + 8], [b[0] - 14, b[1] + 18], [b[0] - 25, b[1] + 8]], 20));
  await p.clickOn("#check");
  await p.until(`/Checked at/.test(document.getElementById("state").textContent)`, 9000);
  const c = await p.colors(-1, 0);
  if (OUT) await p.picture(-1, 0, path.join(OUT, "options.png"));
  is("the mark and the figures", c.blue > 60 && c.ink > 600, true);
  is("messages of the browser", p.logs.filter(l => !/map\.png|404/.test(l)), []);
  await end("figures", p, srv);
})().catch(x => { console.log("BROKEN", x.stack || x); process.exit(1); });
