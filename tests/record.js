// Records the moving pictures of the README:  node tests/record.js [write|wrong|ask|draw]      (needs Python with Pillow)
// This is the real page with a scripted pen. The replies of the AI are prepared here, so every recording looks the same.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), { spawnSync } = require("child_process"), { server, page, sleep, writer, Ink } = require("./lib/bench.js"), { course, SAMPLER } = require("./lib/course.js"), python = require("./lib/python.js")();
const OUT = path.join(__dirname, "../docs/media"), W = 1000, H = 600;
const PEN = `addEventListener("DOMContentLoaded",()=>{const e=document.createElement("div");e.id="demo-pen";e.style.cssText="position:fixed;left:-99px;top:-99px;width:0;height:0;z-index:99;pointer-events:none";e.innerHTML='<svg width="70" height="70" viewBox="0 0 70 70" style="position:absolute;left:0;top:-70px"><path d="M0 70l4-13 9 9z" fill="#333"/><path d="M4 57L48 13l9 9L13 66z" fill="#f4f4f2" stroke="#444" stroke-width="1.6"/><path d="M48 13l6-6a4 4 0 0 1 6 0l3 3a4 4 0 0 1 0 6l-6 6z" fill="#8a8a86" stroke="#444" stroke-width="1.6"/></svg>';document.documentElement.append(e)})`;

async function record(name, act, o) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pen-demo-")), srv = await server(course(SAMPLER)), p = await page(srv, "demo", { w: W, h: H, fast: 5, think: 2500, settings: { allowed: "claude:Claude" }, before: PEN, ...o });
  const frames = [];
  let caption = "";
  const d = {
    p, say: t => { caption = t; },
    async frame(ms) { const file = path.join(dir, String(frames.length).padStart(4, "0") + ".png"); await p.shot(file); frames.push({ file, ms, caption }); },
    pen: (x, y) => p.ev(`(e=>{e.style.left="${x}px";e.style.top="${y}px"})(document.getElementById("demo-pen"))`),
    async stroke(pts, every = 0) {                      // points in the window; every: a picture after so many points
      await p.moveTo(pts[0][0], pts[0][1], { up: true });
      await p.down(pts[0][0], pts[0][1], { force: .5 });
      for (let i = 1; i < pts.length; i++) { await p.moveTo(pts[i][0], pts[i][1], { force: .5 }); if (every && i % every === 0) { await d.pen(...pts[i]); await d.frame(50); } }
      await p.up(...pts.at(-1).slice(0, 2));
      await d.pen(...pts.at(-1));
    },
    async write(id, text, x, y, h = 13, per = 3) {      // a line of handwriting on a piece of the paper; per: strokes in one picture
      const w = writer(Ink, { seed: 11 + text.length }), [l, t, k] = await p.where(id, 0, 0);
      w.text(text, x, y, h);
      for (let i = 0; i < w.raws.length; i++) { const r = w.raws[i]; await d.stroke(r.filter((_, j) => j % 3 === 0 || j === r.length - 1).map(q => [l + q[0] * k, t + q[1] * k])); if (i % per === per - 1) await d.frame(60); }
      await d.frame(250);
    },
    box: sel => p.ev(`(r=>[r.left,r.top,r.width,r.height])(document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect())`),
    async wait(test) {                                  // the AI reads: two pictures of it, then its answer
      await d.pen(-99, -99);
      await sleep(500); await d.frame(700);
      if (!await p.until(test, 9000)) throw new Error(name + ": no answer came: " + test);
      await sleep(400);
    }
  };
  await d.pen(-99, -99);
  await sleep(500);
  await act(d);
  await p.close();
  srv.close();
  const list = path.join(dir, "frames.json");
  fs.writeFileSync(list, JSON.stringify(frames));
  fs.mkdirSync(OUT, { recursive: true });
  const r = spawnSync(python[0], [...python.slice(1), path.join(__dirname, "lib/gif.py"), list, path.join(OUT, name + ".gif")], { encoding: "utf8" });
  console.log((r.stdout + r.stderr).trim());
  if (process.env.KEEP) console.log("pictures in", dir); else fs.rmSync(dir, { recursive: true, force: true });
}
const reply = list => `H.check=t=>{const a=/WHEN TO SPEAK/.test(t),n=H.asked.length-1,l=${JSON.stringify(list)};return l[Math.min(n,l.length-1)].replace(/ #/g,a?" | show":"")}`;
const card = (part, words) => `[...document.querySelectorAll("#parts .part")].some(e=>e.textContent.includes(${JSON.stringify(part)})&&e.innerText.includes(${JSON.stringify(words)}))`;

const SCENES = {
  // biology: an answer with a mistake, the feedback, the correction
  write: d => (async p => {
    await p.ev(reply([
      "LINE 1 | 1.2 | right | The cycle needs ATP and NADPH.\nLINE 2 | 1.2 | wrong | Both are made in the stroma.\nPART 1.1 | empty | 0 #\nSAY -\nHINT Where is the chlorophyll?\nPART 1.2 | working | 2 #\nSAY Line [[2]]: the stroma only uses ATP and NADPH. They are made somewhere else, and that process needs light.\nHINT Which reactions stop as soon as it is dark?",
      "LINE 3 | 1.2 | right | No: the light reactions make them.\nLINE 4 | 1.2 | right | In the dark there is no new ATP.\nPART 1.1 | empty | 0 #\nSAY -\nHINT Where is the chlorophyll?\nPART 1.2 | done | 5 #\nSAY Right. The cycle stops because its supply of ATP and NADPH stops.\nHINT -"]));
    d.say("Write your answer by hand, as in the exam");
    await p.look("s-1.2", 40); await d.frame(900);
    await d.write("s-1.2-1", "The cycle needs ATP and NADPH.", 74, 8);
    await d.write("s-1.2-1", "Both are made in the stroma.", 74, 32);
    d.say("Pause for a moment: the AI reads your handwriting");
    await d.wait(card("1.2", "Line 2"));
    d.say("It marks each line and explains the first mistake");
    await d.frame(4200);
    d.say("Correct it, and go on");
    await d.write("s-1.2-1", "No: the light reactions make them.", 74, 56);
    await d.write("s-1.2-1", "In the dark there is no new ATP.", 74, 80);
    await d.wait(card("1.2", "Right."));
    d.say("Done. Every part also has a hint and a full solution");
    await d.frame(3800);
  })(d.p),
  // chemistry: the AI overlooks a decimal point, and reads the line again
  wrong: d => (async p => {
    await p.ev(reply([
      "LINE 1 | 6.2 | right | $22 : 44 = 0.5$ mol\nLINE 2 | 6.2 | wrong | $3 \\cdot 0.5 = 15$ mol\nLINE 3 | 6.2 | open | $1.5 \\cdot 44 = 66$ g\nPART 6.1 | empty | 0 #\nSAY -\nHINT -\nPART 6.2 | working | 1 #\nSAY Line [[2]]: this product is ten times too large. Half a mole, taken three times, is less than 2 mol.\nHINT -",
      "LINE 2 | 6.2 | right | $3 \\cdot 0.5 = 1.5$ mol\nLINE 3 | 6.2 | right | $1.5 \\cdot 44 = 66$ g\nPART 6.1 | empty | 0 #\nSAY -\nHINT -\nPART 6.2 | done | 3 #\nSAY Right. Each mole of propane gives three moles of $\\ce{CO2}$, and 44 g/mol turns them into grams.\nHINT -"]));
    const button = `#parts .part:nth-child(2) .acts button:nth-child(4)`, tap = async sel => { const [x, y, w, h] = await d.box(sel); await d.pen(x + w * 0.9, y + h * 0.8); await d.frame(800); await p.clickOn(sel); await d.pen(-99, -99); await sleep(250); };
    d.say("Sometimes an AI misreads your handwriting");
    await p.look("s-6.2", 60); await d.frame(900);
    await d.write("s-6.2-1", "22 : 44 = 0.5 mol", 74, 8, 13, 5);
    await d.write("s-6.2-1", "3 * 0.5 = 1.5 mol", 74, 34, 13, 5);
    await d.write("s-6.2-1", "1.5 * 44 = 66 g", 74, 60, 13, 5);
    await d.wait(card("6.2", "Line 2"));
    d.say("The AI has overlooked the decimal point in line 2");
    await d.frame(3800);
    d.say("Press \u201cYou read it wrong\u201d ...");
    await tap(button); await d.frame(900);
    d.say("... and tap the line");
    await p.ev("H.think=9000");
    await tap(".lines:not([hidden]) .line");
    d.say("The AI looks at this line again, enlarged");
    await d.frame(1100);
    await d.wait(card("6.2", "Right."));
    d.say("It tells you what it reads now, and checks your work again");
    await d.frame(4800);
  })(d.p),
  // Spanish: a question by hand
  ask: d => (async p => {
    await p.ev(`H.reply="ASKED why not viví?\\nANSWER Living in Lima is the background here: it went on for years, and the sentence gives no end. For that Spanish takes the *imperfecto*: **vivía**. *Viví* would tell the whole time as one finished event, for example *viví dos años en Lima*."`);
    await p.ev(reply(["LINE 1 | 3.2 | right | era\nLINE 2 | 3.2 | wrong | viví\nPART 3.1 | empty | 0 #\nSAY -\nHINT -\nPART 3.2 | working | 1 #\nSAY The second verb is not right yet.\nHINT Did it happen once, or was it so for a long time?"]));
    d.say("Stuck? Take the violet pen ...");
    await p.look("s-3.2", 20); await d.frame(700);
    const t = await p.ev(`[...document.querySelectorAll('[id="s-3.2"] .blank')].map(e=>(r=>[r.left,r.top,r.width,r.height])(e.getBoundingClientRect()))`), [l, top, k] = await p.where("s-3.2", 0, 0), put = (i, s) => d.write("s-3.2", s, (t[i][0] - l) / k + 8, (t[i][1] - top) / k - 1, 12, 2);
    await put(0, "era"); await put(1, "viví");
    await p.clickOn("#ask"); await sleep(200); await d.frame(600);
    d.say("... and write your question on the paper");
    const y = (Math.max(...t.map(r => r[1] + r[3])) - top) / k;
    await d.write("s-3.2-1", "why not viví?", 120, 8, 13, 2);
    await d.wait(`document.getElementById("asked").innerText.includes("background")`);
    d.say("The AI reads the question and answers it");
    await d.frame(6000);
  })(d.p),
  // economics: drawing in a printed graph
  draw: d => (async p => {
    await p.ev(reply(["LINE 1 | 2.1 | right | the new supply curve $S_2$\nLINE 2 | 2.1 | right | $E_1$ and $E_2$\nPART 2.1 | done | 4 #\nSAY Right. The whole supply curve moves to the left, and the new equilibrium $E_2$ lies higher up on the same demand curve.\nHINT -\nPART 2.2 | empty | 0 #\nSAY -\nHINT -"]));
    d.say("Draw in the figures of your exam");
    await p.look("s-2.1", 150); await d.frame(1000);
    const [l, t, w] = await d.box('[id="s-2.1"] figure img'), k = w / 470, at = (x, y) => [l + x * k, t + y * k], line = (a, b, n = 26) => Array.from({ length: n }, (_, i) => { const u = i / (n - 1), z = Math.sin(u * 9) * .8; return at(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + z); });
    const sign = async (s, x, y) => { const g = writer(Ink, { seed: 5 }); g.text(s, x, y, 17); for (const r of g.raws) await d.stroke(r.filter((_, j) => j % 2 === 0).map(q => at(q[0], q[1]))); await d.frame(160); };
    await d.stroke(line([72, 205], [305, 57]), 2);
    await sign("S_2", 312, 38);
    const ring = (x, y) => Array.from({ length: 14 }, (_, i) => at(x + 5 * Math.cos(i / 2), y + 5 * Math.sin(i / 2)));
    await d.stroke(ring(247, 147), 5); await sign("E_1", 258, 138);
    await d.stroke(ring(194, 114), 5); await sign("E_2", 183, 84);
    d.say("The AI sees the figure and your drawing together");
    await d.wait(card("2.1", "Right."));
    await d.frame(4500);
    d.say("No room left? Every part can get more space");
    await p.look("s-2.2", 150); await d.frame(900);
    for (let i = 0; i < 2; i++) { await p.clickOn('[aria-label="More space for part 2.2"]'); await sleep(350); await d.frame(1100); }
  })(d.p)
};
const want = process.argv[2], HASH = { write: "#sampler/1", wrong: "#sampler/6", ask: "#sampler/3", draw: "#sampler/2" };
Promise.all(Object.keys(SCENES).filter(n => !want || n === want).map(n => record(n, SCENES[n], { hash: HASH[n] }))).then(() => process.exit(0), e => { console.log("BROKEN", e.stack); process.exit(1); });
