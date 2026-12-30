// Versions of an exam: the same questions with other numbers. One entry in the menu of the exams, a second menu for the version,
// and each version keeps its own work. The tool says when versions do not fit together.
"use strict";
const { server, page, is, end, sleep } = require("../lib/bench.js"), { repo } = require("../lib/repo.js"), fs = require("fs"), os = require("os"), path = require("path");

const exam = (title, n, version, extra = "") => `---\ntitle: ${title}\n${version ? `version: ${version}\n` : ""}---\n\n## Question 1 (4 points)\n\nWhat is ${n} times 3?\n\n#### Answer: ${n * 3}\n\n#### Solution\n\n$${n}\\cdot 3=${n * 3}$.\n\n## Question 2 (2 points)\n\nWhat is ${n} plus 1?\n\n#### Answer: ${n + 1}\n\n#### Solution\n\n${n + 1}.\n${extra}`;
const course = { meta: { course: "Numbers", subject: "arithmetic", language: "English" }, notes: "", files: {}, exams: [
  { id: "exam-1", text: exam("Practice exam 1", 4) },
  { id: "exam-1-b", text: exam("Practice exam 1", 7, "b") },
  { id: "exam-2", text: exam("Practice exam 2", 5) }
] };

const options = id => `[...document.querySelectorAll("#${id} option")].map(o=>o.textContent)`;
const pick = (id, value) => `(s=>{s.value=${JSON.stringify(value)};s.dispatchEvent(new Event("change"))})(document.getElementById("${id}"))`;
const head = `(document.querySelector("#s-top .print")||{}).innerText?.replace(/\\s+/g," ").trim()||""`;
const shows = (p, text) => p.until(`(${head}).startsWith(${JSON.stringify(text)})&&document.querySelectorAll(".sheet").length===2`, 6000);
const menus = `(()=>{const e=document.getElementById("exam"),v=document.getElementById("version"),a=e.getBoundingClientRect(),b=v.getBoundingClientRect();return[e.value,v.hidden?null:v.value,v.hidden||(b.left>=a.right-16&&b.left<a.right+40&&Math.abs((a.top+a.bottom)/2-(b.top+b.bottom)/2)<2)]})()`;      // the version stands right of the exam

(async () => {
  // the page that "pen.py build" makes
  const R = repo("numbers", course);
  const built = R.pen("build", "numbers");
  is("built", built.code, 0);
  const srv = await server(null, fs.readFileSync(path.join(R.dir, "dist", "numbers.html"), "utf8"));
  const p = await page(srv, "versions", { sheets: 2 });
  const ink = e => { const d = srv.docs.get(`data/users/u_1/${e}/ink/1-1`); return d ? d.s.length : 0; };
  is("one entry for each exam", await p.ev(options("exam")), ["Practice exam 1", "Practice exam 2"]);
  is("its versions", await p.ev(options("version")), ["Version A", "Version B"]);
  is("it begins with version A", [await p.ev(menus), !!await shows(p, "Numbers Practice exam 1 Version A · 6 points")], [["exam-1", "exam-1", true], true]);

  await p.until(`document.getElementById("saved").textContent==="Saved"`);
  await p.look("s-1-1", 30);
  await p.write("s-1-1", w => w.text("12", 100, 30, 14));
  await p.saved();
  const a = ink("exam-1");
  is("work of version A is saved", a > 0, true);

  await p.ev(pick("version", "exam-1-b"));
  is("version B", [!!await shows(p, "Numbers Practice exam 1 Version B · 6 points"), await p.ev(menus), await p.ev("location.hash")], [true, ["exam-1", "exam-1-b", true], "#exam-1-b"]);
  is("its question", await p.text("#s-1") !== null && /What is 7 times 3\?/.test(await p.text("#s-1")), true);
  await p.until(`document.getElementById("saved").textContent==="Saved"`);
  await p.look("s-1-1", 30);
  await p.write("s-1-1", w => w.text("21", 100, 30, 14));
  await p.saved();
  is("each version has its own work", [ink("exam-1"), ink("exam-1-b") > 0], [a, true]);

  await p.ev(pick("exam", "exam-2"));
  is("an exam with one version has no second menu", [!!await shows(p, "Numbers Practice exam 2 6 points"), await p.ev(menus)], [true, ["exam-2", null, true]]);
  await p.ev(pick("exam", "exam-1"));
  is("back to the version that was open last", [!!await shows(p, "Numbers Practice exam 1 Version B"), await p.ev(menus)], [true, ["exam-1", "exam-1-b", true]]);

  await p.open(srv.url);
  is("after a reload", [!!await shows(p, "Numbers Practice exam 1 Version B"), await p.ev(menus)], [true, ["exam-1", "exam-1-b", true]]);
  await p.ev(`location.hash="#exam-1"`);
  is("an address of version A", [!!await shows(p, "Numbers Practice exam 1 Version A"), await p.ev(menus)], [true, ["exam-1", "exam-1", true]]);
  // the bar at the top: the second menu costs no line, and nothing lies on something else (compared with the same page without the menu)
  const bar = `(()=>{const v=document.getElementById("version"),height=()=>Math.round(document.getElementById("bar").getBoundingClientRect().height),two=height();v.hidden=true;const one=height();v.hidden=false;
    const all=[...document.querySelectorAll("#bar button,#bar select")].filter(e=>e.getClientRects().length&&!e.closest("#tabs")).map(e=>[e.id,e.getBoundingClientRect()]),bad=[];
    all.forEach(([n,r],i)=>{if(r.left<-1||r.right>innerWidth+1)bad.push(n+" is outside");for(const [m,q] of all.slice(i+1))if(Math.min(r.right,q.right)-Math.max(r.left,q.left)>1.5&&Math.min(r.bottom,q.bottom)-Math.max(r.top,q.top)>1.5)bad.push(n+" lies on "+m)});
    return[two<=one,bad,v.selectedOptions[0].textContent]})()`;
  for (const w of [1280, 1180, 1024, 941, 940, 860, 768, 700, 420, 360]) {
    await p.size(w, 900, w < 600);
    await sleep(150);
    is(`the bar at ${w} px`, await p.ev(bar), [true, [], w > 1180 ? "Version A" : "A"]);
  }
  await p.size(1280, 860);
  await sleep(150);
  is("its work is shown again", !!await p.until(`(b=>b&&!b.hidden)(document.querySelector(".reset"))`, 6000), true);
  await p.ev(`document.getElementById("desk").scrollTop=0`);
  await sleep(100);
  await p.clickOn('[aria-label="Reset this exam and start over"]');
  await sleep(500);
  is("the reset panel", await p.text("#restart-text"), /The other versions stay as they are\./);
  await p.key("Escape");
  is("messages of the browser", p.logs, []);

  // without a server: a student opens the files of two versions
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pen-versions-"));
  fs.writeFileSync(path.join(dir, "exam-1-b.md"), exam("Practice exam 1", 7, "B"));
  fs.writeFileSync(path.join(dir, "exam-1.md"), exam("Practice exam 1", 4));
  const bare = await server(null), q = await page(bare, "versions-files", { host: false, sheets: 0 });
  await q.until(`document.querySelector(".welcome")`);
  const { root } = await q.send("DOM.getDocument"), { nodeId } = await q.send("DOM.querySelector", { nodeId: root.nodeId, selector: '.welcome input[type="file"]' });
  await q.send("DOM.setFileInputFiles", { nodeId, files: ["exam-1-b.md", "exam-1.md"].map(f => path.join(dir, f)) });
  await q.until(`document.querySelectorAll(".sheet").length===2`, 6000);
  is("opened files: one entry", await q.ev(options("exam")), ["Practice exam 1", "Open other exams…"]);
  is("opened files: two versions", await q.ev(options("version")), ["Version A", "Version B"]);
  await q.ev(pick("exam", " open"));
  is("the list of the opened exams", await q.ev(`[...document.querySelectorAll(".welcome .mine p")].map(p=>p.firstChild.textContent)`), ["Practice exam 1 · Version A", "Practice exam 1 · Version B"].sort());
  is("no second menu on the start screen", await q.ev(`document.getElementById("version").getClientRects().length`), 0);

  // the local server
  const port = await new Promise(ok => { const s = require("net").createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });
  const running = R.start("serve", "--port", String(port)), link = await running.until(/On this computer: +(\S+)/), s = await page({ url: link[1] }, "versions-server", { host: false, sheets: 2 });
  is("from the local server", [await s.ev(options("exam")), await s.ev(options("version"))], [["Practice exam 1", "Practice exam 2"], ["Version A", "Version B"]]);
  await running.stop();

  // the tool: what it says about versions
  const names = R.pen("read", "numbers").text;
  is("read names the version", /exam-1: Practice exam 1, version A\. Not started\.\s+exam-1-b: Practice exam 1, version B\./.test(names), true);
  let out = R.pen("check", "numbers").text;
  is("check: versions that fit", [/exam-1-b\.md: version B of "Practice exam 1", 2 questions/.test(out), /version/i.test(out.split("\n").filter(l => /warning|error/i.test(l)).join(" "))], [true, false]);
  const put = (name, text) => fs.writeFileSync(path.join(R.at, "exams", name), text);
  put("exam-1-c.md", exam("Practice exam 1", 4, "C"));
  put("exam-1-d.md", exam("Practice exam 1", 9, "D").split("## Question 2")[0]);
  put("exam-3.md", exam("Practice exam 3", 8, "B"));
  put("exam-4.md", exam("Practice exam 1", 6, "b"));
  const r = R.pen("check", "numbers");
  out = r.text.replace(/\s+/g, " ");
  is("check: a version with the same numbers", /This version is the same as exam-1\.md: change the numbers\./.test(out), true);
  is("check: a version with other questions", /This version is not built like exam-1\.md: question 2 is missing\./.test(out), true);
  is("check: a version of nothing", /This is version B, but no other exam has the title "Practice exam 3"\./.test(out), true);
  is("check: one version twice", [r.code, /exam-1-b\.md and exam-4\.md are both version B of "Practice exam 1"\./.test(out)], [1, true]);
  R.close();
  fs.rmSync(dir, { recursive: true, force: true });
  await end("versions", p, q, s, srv, bare);
})().catch(x => { console.log("BROKEN", x.stack || x); process.exit(1); });
