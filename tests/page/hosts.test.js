// The page without anything around it: a student opens the files, or an example; the work stays in this browser; an AI service is connected with the student's own key.
"use strict";
const { server, page, is, end, sleep, writer } = require("../lib/bench.js"), mixed = require("../lib/mixed.js"), http = require("http"), fs = require("fs"), os = require("os"), path = require("path");

// a stand-in for the services: /openai and /anthropic answer as these do, with pieces, and they check the key
const asked = [];
let word = null;                                        // what it reads in the test picture; null: it reads well
const service = http.createServer((q, r) => {
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  if (q.method === "OPTIONS") { r.writeHead(204, cors); return r.end(); }
  let b = "";
  q.on("data", d => { b += d; }).on("end", () => {
    const x = JSON.parse(b), claude = q.url.startsWith("/anthropic"), key = claude ? q.headers["x-api-key"] : (q.headers.authorization || "").replace("Bearer ", ""), content = x.messages[0].content, text = content.find(c => c.type === "text").text, images = content.filter(c => c.type !== "text");
    asked.push({ url: q.url, key, x, text, images: images.length, head: q.headers });
    const no = (code, body) => { r.writeHead(code, { ...cors, "content-type": "application/json" }); r.end(JSON.stringify(body)); };
    if (key !== "test-key-1") return no(401, { error: { message: "Incorrect API key provided" } });
    if (x.model === "blind") return no(400, { error: { message: "this model does not support image input" } });
    if (x.model === "unknown") return no(404, { error: { message: "The model does not exist" } });
    const say = /What is written in the picture/.test(text) ? word || "RIVER 47 GARDEN 63 WINDOW 85 COPPER 29" : /^Reply with the single/.test(text) ? "ready" : "LINE 1 | 1.2 | right | cell wall\nPART 1.1 | empty | 0 | wait\nPART 1.2 | working | 4 | show\nSAY The wall is right.\nHINT What is it made of?\nPART 1.3 | empty | 0 | wait";
    r.writeHead(200, { ...cors, "content-type": "text/event-stream" });
    for (let i = 0; i < say.length; i += 9) r.write(claude ? `event: content_block_delta\ndata: ${JSON.stringify({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: say.slice(i, i + 9) } })}\n\n` : `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: say.slice(i, i + 9) } }] })}\n\n`);
    r.end(claude ? 'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"}}\n\n' : 'data: {"choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
  });
});
(async () => {
  await new Promise(ok => service.listen(0, "127.0.0.1", ok));
  const at = `http://127.0.0.1:${service.address().port}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), "pen-files-")), course = mixed.course();
  fs.writeFileSync(path.join(dir, "mixed.md"), course.exams[0].text.replace("title: Mixed exam", "title: Mixed exam\ncourse: Science\nlanguage: en"));
  for (const k in course.files) fs.writeFileSync(path.join(dir, path.basename(k)), course.files[k]);
  const srv = await server(null), p = await page(srv, "hosts", { host: false, sheets: 0, fast: 4 });
  await p.until(`document.querySelector(".welcome")`);
  is("start screen", await p.text(".welcome h2"), "Practice by pen");
  is("no notes", await p.ev(`document.getElementById("notes").getClientRects().length`), 0);

  // text that is no exam, then the files
  await p.ev(`(d=>{d.open=true;d.querySelector("textarea").value="Hello";d.querySelector("button").click()})(document.querySelector(".welcome details"))`);
  is("a text without questions", await p.until(`/There is no question in this text/.test(document.querySelector(".welcome .bad").textContent)`, 2000), true);
  const { root } = await p.send("DOM.getDocument"), { nodeId } = await p.send("DOM.querySelector", { nodeId: root.nodeId, selector: '.welcome input[type="file"]' });
  await p.send("DOM.setFileInputFiles", { nodeId, files: ["mixed.md", "cell.png", "scan.png", "axes.svg", "axes-solution.svg"].map(f => path.join(dir, f)) });
  is("opened", await p.until(`document.querySelectorAll(".sheet").length===5`, 6000), true);
  is("title", await p.text("#q-1 h1"), "Mixed exam");
  is("figures from the files", await p.ev(`[...document.querySelectorAll("#s-q1 img,#s-4 img,#s-1\\\\.3 img")].map(i=>i.naturalWidth>0)`), [true, true, true]);
  is("without an AI", [await p.text("#intro-text"), await p.ev(`document.getElementById("ask").hidden`), await p.ev(`document.getElementById("check").hidden`)], [(await p.text("#intro-text")).replace(/^(?!If you connect an AI).*/, "wrong text"), true, true]);
  is("what is wrong in the file", [await p.text("#faults summary"), await p.ev(`document.querySelector("#faults ul").textContent`)], ["This exam file has 2 mistakes", "Line 51: 1.3 has no solution: write it below \"#### Solution\".The picture map.png is missing. Send it as a file, or write the drawing into the exam as SVG."]);
  await p.ev(`navigator.clipboard.writeText=async t=>{window.COPY=t};document.querySelector("#faults button").click()`);
  is("copied for the AI", await p.until("window.COPY", 1000), /^Please correct the exam file “Mixed exam” and give me the whole file again:\n- Line 51: 1\.3 has no solution/);
  is("saved here", await p.until(`document.getElementById("saved").textContent==="Saved in this browser"`, 3000), true);

  // the picture that is missing can be added
  is("missing figure", await p.text("#s-5 .missing"), /map\.png.*Add the picture/);
  fs.writeFileSync(path.join(dir, "karte.png"), mixed.cell);
  await p.look("s-5", 200);
  await p.send("Page.setInterceptFileChooserDialog", { enabled: true });
  const chooser = new Promise(ok => p.hear.push(m => { if (m.method === "Page.fileChooserOpened") ok(m.params); }));
  await p.clickOn("#s-5 .missing button");
  const c = await Promise.race([chooser, sleep(3000)]);
  is("the button asks for a file", !!c, true);
  if (c) await p.send("DOM.setFileInputFiles", { backendNodeId: c.backendNodeId, files: [path.join(dir, "karte.png")] });
  is("and the figure is there", await p.until(`[...document.querySelectorAll("#s-5 figure img")].some(i=>i.alt==="A map"&&i.naturalWidth>0)`, 4000), true);
  is("one mistake less", await p.text("#faults summary"), "This exam file has a mistake");
  await p.send("Page.setInterceptFileChooserDialog", { enabled: false });

  // hints and solutions work without an AI
  await p.clickOn('#tabs [data-q="1"]');
  is("hint of the author", await p.press("1.2", "Hint"), true);
  is("no hint button without a hint", await p.press("1.3", "Hint"), false);
  is("solution", await p.press("1.2", "Solution"), true);
  await p.look("s-1.2-1", 40);
  await p.write("s-1.2-1", w => w.text("cell wall", 100, 20, 14));
  is("state", await p.text("#state"), "Your writing is saved. There is no feedback without an AI, but the solutions are here.");
  await p.until(`document.getElementById("saved").textContent==="Saving…"`, 1500); await p.until(`document.getElementById("saved").textContent==="Saved in this browser"`, 5000);

  // reload: exam, figures, writing
  await p.open(srv.url);
  is("the exam is still there", await p.until(`document.querySelectorAll(".sheet").length===5`, 6000), true);
  is("with the writing", await p.until(`(c=>{if(!c||!c.width)return false;const x=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<x.length;i+=4)if(x[i+2]>x[i]+60&&x[i+3]>100)n++;return n>100})(document.querySelector("#s-1\\\\.2-1 canvas"))`, 5000), true);
  is("and the added figure", await p.ev(`[...document.querySelectorAll("#s-5 figure img")].some(i=>i.alt==="A map"&&i.naturalWidth>0)`), true);

  // connect a service: wrong key, unknown model, a model that cannot see, one that reads badly, and a good one
  await p.clickOn("#link");
  is("dialog", await p.ev(`document.getElementById("service").open`), true);
  const set = o => p.ev(`(o=>{for(const k in o){const e=document.getElementById("s-"+k);e.value=o[k];if(k==="name")e.onchange()}})(${JSON.stringify(o)})`), go = async () => { await p.ev(`document.getElementById("s-go").click()`); await p.until(`document.getElementById("s-go").textContent!=="Testing…"||!document.getElementById("service").open`, 6000); return p.text("#s-error"); };
  await set({ name: "other" });
  await set({ url: at + "/openai/v1", model: "good", key: "no" });
  is("wrong key", await go(), /does not accept the key/);
  await set({ key: "test-key-1", model: "unknown" });
  is("unknown model", await go(), /does not know this model/);
  await set({ model: "blind" });
  is("a model without pictures", await go(), /cannot read pictures/);
  word = "I see nothing"; await set({ model: "good" });
  is("a model that reads badly", await go(), /cannot read pictures.*It should read/);
  await set({ url: "nonsense" });
  is("a wrong address", await go(), /This address is not valid/);
  word = null; await set({ url: at + "/openai/v1" });
  await go();
  is("a good one", [await p.ev(`document.getElementById("service").open`), await p.ev(`document.getElementById("intro").hidden`)], [false, true]);
  is("the key is not on the page", await p.ev(`document.body.innerHTML.includes("test-key-1")`), false);
  is("feedback for the writing that was there", await p.until(`/The wall is right/.test(document.getElementById("parts").innerText)`, 15000), true);
  is("which AI", await p.ev(`document.getElementById("coach").textContent`), "Feedback by good");
  const last = asked.at(-1);
  is("the request", [last.x.stream, last.images > 1, /^data:image\/png;base64,/.test(last.x.messages[0].content[0].image_url.url)], [true, true, true]);

  // Anthropic has its own form
  await p.ev(`document.getElementById("change").click()`);
  await set({ name: "anthropic" });
  await set({ url: at + "/anthropic/v1", key: "test-key-1" });
  await go();
  is("Anthropic", [await p.ev(`document.getElementById("service").open`), await p.ev(`document.getElementById("coach").textContent`)], [false, "Feedback by claude-opus-5-6"]);
  await p.look("s-1.2-1", 60);
  await p.write("s-1.2-1", w => { w.text("is stiff and", 100, 50, 14); w.text("strong", 100, 80, 14); });
  await p.clickOn("#check");
  await p.until(`/Checked at/.test(document.getElementById("state").textContent)`, 6000);
  const a = asked.at(-1);
  is("its request", [a.url, a.head["anthropic-version"], a.head["anthropic-dangerous-direct-browser-access"], a.x.messages[0].content[0].source.media_type, a.x.messages[0].content.at(-1).type], ["/anthropic/v1/messages", "2026-10-21", "true", "image/png", "text"]);

  // off again
  await p.ev(`document.getElementById("change").click();document.getElementById("s-off").click()`);
  is("disconnected", await p.until(`document.getElementById("coach").textContent==="No AI is connected"`, 2000), true);
  is("the key is gone", await p.ev(`JSON.stringify({...localStorage}).includes("test-key-1")`), false);

  // the example of the project
  await p.ev(`(s=>{s.value=" open";s.dispatchEvent(new Event("change"))})(document.getElementById("exam"))`);
  await p.until(`document.querySelector(".welcome")`);
  is("your exams", await p.text(".mine"), /Mixed exam Remove/);
  await p.ev(`[...document.querySelectorAll(".welcome button")].find(b=>b.textContent==="Try the example").click()`);
  is("the example", await p.until(`document.querySelectorAll(".sheet").length===6`, 6000), true);
  is("with its figure", await p.ev(`document.querySelector("#s-q1 img").naturalWidth>0`), true);
  is("messages of the browser", p.logs.filter(l => !/map\.png|404|401|400|console\.warning AI/.test(l)), []);
  fs.rmSync(dir, { recursive: true, force: true });
  service.closeAllConnections(); service.close();
  await end("hosts", p, srv);
})().catch(x => { console.log("BROKEN", x.stack || x); process.exit(1); });
