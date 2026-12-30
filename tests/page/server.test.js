// The page on its real server (pen.py serve): exams and figures, the work as files, two devices, every kind of connection to an AI, and the link for a tablet.
"use strict";
const { page, is, end, sleep } = require("../lib/bench.js"), { repo, answer } = require("../lib/repo.js"), mixed = require("../lib/mixed.js"), http = require("http"), fs = require("fs"), os = require("os"), path = require("path");
const asked = [];
let how = "good", closed = 0;
const service = http.createServer((q, r) => {
  let b = "";
  q.on("data", d => { b += d; }).on("end", () => {
    const x = JSON.parse(b), claude = q.url.endsWith("/messages"), content = x.messages[0].content, text = content.find(c => c.type === "text").text;
    asked.push({ url: q.url, head: q.headers, text, images: content.length - 1, x });
    if (typeof how === "number") { r.writeHead(how, { "content-type": "application/json", "retry-after": "0" }); return r.end(JSON.stringify({ error: { message: "no" } })); }
    r.writeHead(200, { "content-type": "text/event-stream" });
    if (how === "hangs") { r.write(": wait\n\n"); q.socket.on("close", () => { closed++; }); return; }
    const say = /^Reply with the single/.test(text) ? "ready" : /has written a question to you by hand/.test(text) ? "ASKED why?\nANSWER Because of the wall." : answer(text);
    for (let i = 0; i < say.length; i += 9) r.write(claude ? `event: content_block_delta\ndata: ${JSON.stringify({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: say.slice(i, i + 9) } })}\n\n` : `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: say.slice(i, i + 9) } }] })}\n\n`);
    r.end(claude ? 'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"}}\n\n' : 'data: {"choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
  });
});
const free = () => new Promise(ok => { const s = require("net").createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });
(async () => {
  await new Promise(ok => service.listen(0, "127.0.0.1", ok));
  const url = `http://127.0.0.1:${service.address().port}/v1`, course = mixed.course(), x = course.exams[0], R = repo("science", { ...course, meta: { course: "Science", language: "English" }, exams: [{ ...x, id: "mixed" }] });
  R.settings({ kind: "openai", url, model: "m-1", key_env: "PEN_TEST_KEY" });
  const port = await free(), s = R.start("serve", "--port", String(port)), link = await s.until(/On this computer: +(\S+)/);
  is("the server says where", !!link, true);
  const srv = { url: link[1], close: () => R.close() }, p = await page(srv, "server", { host: false, sheets: 5, fast: 4 });
  is("exam and figures", [await p.text("#q-1 h1"), await p.ev(`[...document.querySelectorAll("#s-q1 img,#s-4 img,#s-1\\\\.3 img")].map(i=>i.naturalWidth>0)`)], ["Mixed exam", [true, true, true]]);
  is("asks first, and says where the pictures go", await p.text("#intro-text"), /m-1.*127\.0\.0\.1/);
  is("nobody can change the connection here", await p.ev(`document.getElementById("link").hidden`), true);
  is("nothing is sent before", asked.length, 0);
  await p.clickOn("#allow");
  await p.look("s-1.2-1", 40);
  await p.write("s-1.2-1", w => { w.text("cell wall", 100, 16, 14); w.text("is stiff", 100, 50, 14); w.text("without", 100, 80, 14); });
  is("feedback by itself", await p.until(`/The start is right/.test(document.getElementById("parts").innerText)`, 15000), true);
  const a = asked.at(-1);
  is("the request", [a.url, a.head.authorization, a.x.model, a.images > 1, /QUESTION 1: Cells/.test(a.text)], ["/v1/chat/completions", "Bearer test-key-1", "m-1", true, true]);
  is("saved", await p.until(`document.getElementById("saved").textContent==="Saved"`, 6000), true);
  await sleep(300);
  is("as files", [!!(R.json("mixed.json") || { u: {} }).u["1.2"] || !!(R.json("mixed.json") || { u: {} }).u["1"], (R.json("mixed", "ink", "1.2-1.json") || { s: [] }).s.length > 20], [true, true]);
  for (let i = 0; i < 100 && !fs.existsSync(R.work("mixed", "pictures", "question-1-page-1.jpg")); i++) await sleep(100);
  is("pictures of the pages", [fs.existsSync(R.work("mixed", "pictures", "question-1-page-1.jpg")), fs.readdirSync(R.work("mixed", "pictures")).every(f => /^question-1-page-\d\.jpg$/.test(f))], [true, true]);
  if (process.env.OUT) fs.copyFileSync(R.work("mixed", "pictures", "question-1-page-1.jpg"), path.join(process.env.OUT, "server-page.jpg"));
  const read = R.pen("read", "science", "mixed").text;
  is("the agent can read it", [/QUESTION 1: Cells/.test(read), /1\.2: unfinished, 3 of 6 points/.test(read), /line 1, right, read as: text of line 1/.test(read), /question-1-page-1\.jpg/.test(read)], [true, true, true, true]);

  // a second device, at the same time
  const p2 = await page(srv, "server2", { host: false, sheets: 5, fast: 4 }), ink = id => `(c=>{if(!c||!c.width)return 0;const x=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<x.length;i+=4)if(x[i+2]>x[i]+60&&x[i+3]>100)n++;return n})(document.querySelector("#${id.replace(/\./g, "\\\\.")} canvas"))`;
  await p2.look("s-1.2-1", 40);
  is("the other device has the writing", await p2.until(ink("s-1.2-1") + ">100", 6000), true);
  await p2.write("s-1.2-1", w => w.text("water", 100, 110, 14), { seed: 5 });
  const before = await p.ev(ink("s-1.2-1"));
  is("and the first one gets what is new", await p.until(`${ink("s-1.2-1")}>${before}+60`, 8000), true);
  await p2.saved();
  await p2.close();

  // Stop, and what can go wrong
  how = "hangs";
  await p.write("s-1.2-1", w => w.text("so strong", 230, 16, 14), { seed: 9 });
  await p.clickOn("#check");
  await p.until(`/Stop/.test(document.getElementById("check").textContent)`, 3000);
  await sleep(500);
  const n = asked.length;
  await p.clickOn("#check");
  for (let i = 0; i < 60 && !closed; i++) await sleep(100);
  is("Stop ends the request at the service, too", closed > 0, true);
  for (const [code, want] of [[401, /does not accept the key/], [404, /does not know this model/], [402, /usage limit of your AI/], [500, /./]]) {
    how = code;
    await p.write("s-1.2-1", w => w.text("x", 260, 40 + code % 100 * 12, 14), { seed: code });
    await p.ev(`document.getElementById("state").textContent=""`);
    await p.clickOn("#check");
    is("error " + code, await p.until(`${want}.test(document.getElementById("state").textContent)&&!/Stop/.test(document.getElementById("check").textContent)`, 9000), true);
  }
  is("errors are named in the window of the server", /The AI did not answer: wrong_key/.test(s.said()), true);

  // another connection: the page asks again, because the pictures go somewhere else now
  how = "good";
  R.settings({ kind: "anthropic", url, model: "claude-opus-5-6", key_env: "PEN_TEST_KEY", name: "Claude" });
  const again = async () => { await p.open(srv.url); await p.until(`document.querySelectorAll(".sheet").length===5`, 9000); await p.until(`!document.getElementById("intro").hidden`, 4000); const t = await p.text("#intro-text"); await p.clickOn("#allow"); return t; };
  is("asks again", /Claude/.test(await again()), true);
  await p.look("s-2-1", 40);
  await p.write("s-2-1", w => w.text("green", 100, 20, 14));
  await p.clickOn("#check");
  await p.until(`/Checked at/.test(document.getElementById("state").textContent)`, 9000);
  is("Anthropic", [asked.at(-1).url, asked.at(-1).head["x-api-key"], await p.text("#coach")], ["/v1/messages", "test-key-1", "Feedback by Claude"]);

  // a program on this computer
  fs.writeFileSync(path.join(R.dir, "agent.py"), `import os, sys\nt = sys.stdin.buffer.read().decode("utf-8")\nopen(r"${path.join(R.dir, "seen.txt")}", "w").write(" ".join(sys.argv[1:]) + " " + str(all(os.path.exists(f) for f in sys.argv[2:])))\nprint("ready" if t.startswith("Reply with the single") else "LINE 1 | 2 | right | green\\nPART 2 | working | 2 | show\\nSAY Read by the program.\\nHINT -")\n`);
  R.settings({ kind: "command", command: [R.python[0], ...R.python.slice(1), path.join(R.dir, "agent.py"), "-i", "{each picture}"], name: "My program" });
  is("a program", /My program/.test(await again()), true);
  await p.look("s-2-1", 40);
  await p.write("s-2-1", w => w.text("leaf", 100, 50, 14));
  await p.clickOn("#check");
  is("its feedback", await p.until(`/Read by the program/.test(document.getElementById("parts").innerText)`, 15000), true);
  is("it had the pictures", fs.readFileSync(path.join(R.dir, "seen.txt"), "utf8"), /^-i picture-1\.png.* True$/);

  // the agent in the chat answers by itself
  R.settings({ kind: "chat" });
  is("the chat", /chat/i.test(await again()), true);
  await p.look("s-2-1", 40);
  await p.write("s-2-1", w => w.text("sun", 100, 80, 14));
  const w = R.start("wait", "--minutes", "0.5");
  await sleep(1500);
  await p.clickOn("#check");
  const came = await w.until(/A request has come: (\S+)[^]*\(this sends/, 20000);
  is("a request comes", !!came, true);
  if (came) {
    const box = path.join(R.dir, ".pen", "chat", came[1]), text = fs.readFileSync(path.join(box, "request.md"), "utf8");
    is("with text and pictures", [/QUESTION 2/.test(text), fs.existsSync(path.join(box, "picture-1.png"))], [true, true]);
    fs.writeFileSync(path.join(box, "reply.txt"), answer(text).replace("The start is right.", "Read in the chat."));
    is("sent", R.pen("answer", came[1], "--no-wait").text.trim(), "Sent.");
    is("and it is on the page", await p.until(`/Read in the chat/.test(document.getElementById("parts").innerText)`, 9000), true);
  }
  is("messages of the browser", p.logs.filter(l => !/console\.warning AI|401|404|402|500/.test(l)), []);
  const saved = R.json("mixed.json");
  await s.stop();
  await p.look("s-2-1", 40);
  await p.write("s-2-1", w => w.text("and", 200, 20, 14));
  is("the server is off", await p.until(`document.getElementById("saved").textContent==="Not saved yet"`, 9000), true);
  const s2 = R.start("serve", "--port", String(port));
  await s2.until(/Ctrl\+C/);
  is("it is on again", await p.until(`document.getElementById("saved").textContent==="Saved"`, 20000), true);
  is("nothing is lost", [R.json("mixed.json").first === saved.first, R.json("mixed", "ink", "2-1.json").s.length > 12], [true, true]);
  await s2.stop();

  // a tablet in the same network
  const port3 = await free(), s3 = R.start("serve", "--lan", "--port", String(port3)), far = await s3.until(/same network: +(\S+)/);
  const reach = far && await fetch(far[1], { redirect: "manual", signal: AbortSignal.timeout(4000) }).then(r => r.status, () => 0);
  if (reach === 302) {
    const p3 = await page({ url: far[1] }, "tablet", { host: false, sheets: 5, fast: 4, mobile: true, w: 820, h: 1180 });
    is("the key is not in the address any more", await p3.ev("location.search"), "");
    await p3.look("s-2-1", 40);
    is("the work is there", await p3.until(ink("s-2-1") + ">100", 6000), true);
    is("and it is saved", await p3.until(`document.getElementById("saved").textContent==="Saved"`, 6000), true);
    is("its messages", p3.logs.filter(l => !/map\.png/.test(l)), []);
    await p3.close();
  } else console.log("     (this computer has no address in a network, so the link for a tablet was not tried)");
  await s3.stop();
  service.closeAllConnections(); service.close();
  await end("server", p, srv);
})().catch(x => { console.log("BROKEN", x.stack || x); process.exit(1); });
