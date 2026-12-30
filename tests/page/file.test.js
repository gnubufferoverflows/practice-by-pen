// The course as one file (pen.py build): opened straight from the disk, and published as a Claude artifact.
"use strict";
const { server, page, is, end, sleep } = require("../lib/bench.js"), { repo } = require("../lib/repo.js"), mixed = require("../lib/mixed.js"), fs = require("fs"), path = require("path"), { pathToFileURL } = require("url");
(async () => {
  const course = mixed.course(), x = course.exams[0], strange = x.text.replace("Answer **all** questions.", "Answer **all** questions. </script><!-- \u2028 $\\frac{1}{2}$ `<b>`");
  const R = repo("science", { ...course, meta: { course: "Science & <Art>", language: "English" }, exams: [{ ...x, id: "mixed", text: strange }] }), file = path.join(R.dir, "my course.html");
  is("build", R.pen("build", "--out", file).text, /1 exam and \d figures in one file/);
  const ink = `(c=>{if(!c||!c.width)return 0;const x=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<x.length;i+=4)if(x[i+2]>x[i]+60&&x[i+3]>100)n++;return n})(document.querySelector("#s-1\\\\.2-1 canvas"))`, figures = `[...document.querySelectorAll("#s-q1 img,#s-4 img,#s-1\\\\.3 img")].map(i=>i.naturalWidth>0)`;

  // from the disk
  const p = await page({ url: pathToFileURL(file).href }, "file", { host: false, sheets: 5, fast: 4 });
  is("title", [await p.ev("document.title"), await p.text("#q-1 h1")], ["Science & <Art> – practice by pen", "Mixed exam"]);
  is("figures", await p.until(`${figures}.every(Boolean)`, 4000), true);
  is("signs that could break the file", await p.text("#s-top"), /Answer all questions\. <\/script><!-- .*<b>/);
  is("formulas", await p.until(`document.querySelectorAll("#s-top .katex").length===1`, 5000), true);
  await p.look("s-1.2-1", 40);
  await p.write("s-1.2-1", w => w.text("cell wall", 100, 20, 14));
  is("saved in this browser", await p.until(`document.getElementById("saved").textContent==="Saved in this browser"`, 6000), true);
  is("an AI can be connected", await p.ev(`document.getElementById("link").hidden`), false);
  await sleep(400);
  await p.open(pathToFileURL(file).href);
  is("the writing is still there", await p.until(ink + ">100", 8000), true);
  is("its messages", p.logs, []);
  await p.close();

  // the bare page from the disk: a student pastes the text of an exam
  const bare = pathToFileURL(path.join(R.dir, "app", "index.html")).href, p3 = await page({ url: bare }, "bare", { host: false, sheets: 0, fast: 4 });
  await p3.until(`document.querySelector(".welcome")`);
  is("no example, because the page may not read it there", /example/i.test(await p3.text(".welcome")), false);
  await p3.ev(`(d=>{d.open=true;d.querySelector("textarea").value=${JSON.stringify("---\ntitle: Pasted\ncourse: Art\n---\n\n## Question 1 (4 points)\n\nWho painted it?\n\n![The picture](figures/night.png)\n\n#### Solution\n\nVan Gogh.\n")};d.querySelector("button").click()})(document.querySelector(".welcome details"))`);
  is("a pasted exam", await p3.until(`document.querySelectorAll(".sheet").length===1`, 4000), true);
  is("a figure can be added", await p3.text("#s-1 .missing"), /night\.png.*Add the picture/);
  await p3.look("s-1-1", 40);
  await p3.write("s-1-1", w => w.text("van gogh", 100, 20, 14));
  await p3.until(`document.getElementById("saved").textContent==="Saving…"`, 1500);
  is("saved in the browser", await p3.until(`document.getElementById("saved").textContent==="Saved in this browser"`, 6000), true);
  await sleep(400);
  await p3.open(bare);
  is("still there", await p3.until(ink.replace("#s-1\\\\.2-1", "#s-1-1") + ">100", 8000), true);
  is("its messages there", p3.logs, []);
  await p3.close();

  // as an artifact: the storage and the AI come from the host, and only scripts from inside the page and from cdnjs may run
  const srv = await server(course, fs.readFileSync(file, "utf8")), p2 = await page(srv, "artifact", { sheets: 5, fast: 4, settings: { allowed: "claude:Claude" } });
  is("figures there", await p2.until(`${figures}.every(Boolean)`, 4000), true);
  await p2.look("s-1.2-1", 40);
  await p2.write("s-1.2-1", w => { w.text("cell wall", 100, 16, 14); w.text("is stiff", 100, 50, 14); w.text("without", 100, 80, 14); });
  is("feedback", await p2.until(`/The start is right/.test(document.getElementById("parts").innerText)`, 15000), true);
  is("saved online", await p2.until(`document.getElementById("saved").textContent==="Saved"`, 6000), true);
  is("where", [...srv.docs.keys()].every(k => k.startsWith("data/users/u_1/mixed")), true);
  is("no pictures for a server", srv.stats.missing, []);
  is("its messages", p2.logs, []);
  await end("file", p2, srv, { close: () => R.close() });
})().catch(x => { console.log("BROKEN", x.stack || x); process.exit(1); });
