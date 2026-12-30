// Makes penlib/test/: the request that "pen.py test-ai" sends, exactly as the page makes it. Run it again after a change of app/coach.js:  node tests/make_test_request.js
"use strict";
const { server, page, sleep } = require("./lib/bench.js"), fs = require("fs"), path = require("path"), OUT = path.join(__dirname, "../penlib/test");
const text = `---
title: Test
---

## Question 1: Two short answers

### 1.1 (1 point)

What is the capital of France?

#### Space: 2 lines

#### Solution

Paris

### 1.2 (2 points)

Work out 17 + 26.

#### Space: 3 lines

#### Solution

17 + 26 = 43
`;
(async () => {
  const srv = await server({ meta: { course: "Test", language: "English" }, exams: [{ id: "test", title: "Test", text }] }), p = await page(srv, "request", { settings: { allowed: "claude:Claude", auto: false } });
  await p.look("s-1.1-1", 30);
  await p.write("s-1.1-1", w => w.text("paris", 110, 12, 16));
  await p.write("s-1.2-1", w => w.text("17 + 26 = 33", 110, 16, 16), { seed: 3 });
  await p.clickOn("#check");
  await p.until("H.asked.length>1", 5000);
  await sleep(300);
  const n = await p.ev("H.asked.at(-1).blobs.length");
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) fs.unlinkSync(path.join(OUT, f));
  for (let i = 0; i < n; i++) await p.picture(-1, i, path.join(OUT, `picture-${i + 1}.png`));
  fs.writeFileSync(path.join(OUT, "request.md"), await p.ev("H.asked.at(-1).text") + "\n");
  console.log(n, "pictures, request.md with", fs.statSync(path.join(OUT, "request.md")).size, "bytes");
  await p.close(); srv.close(); process.exit();
})().catch(x => { console.log(x); process.exit(1); });
