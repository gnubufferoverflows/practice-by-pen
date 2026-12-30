// Choices, blanks, and parts that are checked one by one; the numbers of the lines when several parts go out in one request.
"use strict";
const { server, page, is, end, sleep } = require("../lib/bench.js"), mixed = require("../lib/mixed.js");
const text = `# Kinds

## Question 1: Quick ones (6 points)

### 1.1 (1 point)
Water boils at sea level at
A. 50 °C
B. 100 °C
C. 200 °C
#### Answer: B

### 1.2 (1 point)
The chemical sign of iron is ____.
#### Answer: Fe

### 1.3 (2 points)
Name two metals.
#### Answer: for example iron and copper

### 1.4 (1 point)
A whale is a ____ and breathes with ____.
#### Answer: mammal; lungs

### 1.5 (1 point)
Ice swims on water.
A. true
B. false
#### Answer: A

## Aufgabe 2 (3.5 Punkte)
Warum?
#### Antwort
Darum.
#### Lösung
Weil.
`;
(async () => {
  const srv = await server(mixed.course({ exams: [{ id: "kinds", title: "Kinds", text }] })), p = await page(srv, "kinds", { sheets: 2, fast: 3, settings: { allowed: "claude:Claude" } });
  is("one clear button for each part", await p.ev(`document.querySelectorAll("#q-1 .wipe").length`), 5);
  is("blanks", await p.ev(`document.querySelectorAll("#s-1\\\\.4 .blank").length`), 2);
  is("options beside each other", await p.ev(`document.querySelector("#s-1\\\\.1 .options").className`), /four|two/);
  const key = await p.ev(`(()=>{const a=document.querySelectorAll("#s-1\\\\.1 .key")[1].getBoundingClientRect(),b=document.getElementById("s-1.1").getBoundingClientRect(),k=b.width/595.276;return[(a.left-b.left)/k+8,(a.top-b.top)/k+8]})()`);
  await p.look("s-1.1", 20);
  await p.ev("H.done=1");
  await p.write("s-1.1", w => w.stroke([[key[0] - 12, key[1]], [key[0], key[1] - 12], [key[0] + 12, key[1]], [key[0], key[1] + 12], [key[0] - 10, key[1] - 4]], 12));
  is("a choice is checked soon", await p.until("H.asked.length>0", 2500), true);
  is("right", await p.until(`document.getElementById("points").textContent==="1 of 6"`, 3000), true);
  is("the request says how a choice is marked", /option/i.test(await p.ev("H.asked[0].text")), true);
  is("card", (await p.cards())[0].slice(0, 3), ["1.1", "Right", "1 of 1"]);

  // two parts at the same time: in the pictures the lines are numbered in one row, on the paper every part begins with 1
  await p.ev(`H.think=60;document.getElementById("auto").click()`);
  await p.look("s-1.3-1", 20);
  await p.write("s-1.2", w => w.text("fe", 230, 8, 12));
  await p.write("s-1.3-1", w => { w.text("iron", 100, 15, 13); w.text("water", 100, 42, 13); });
  await p.write("s-1.4", w => { w.text("mammal", 160, 6, 10); });
  await p.ev(`H.mode="wrong";H.bad=3;H.done=0`);
  await p.clickOn("#check");
  is("the wrong line has its own number on the paper", await p.until(`/Look at line 2/.test(document.getElementById("parts").innerText)`, 5000), true);
  const ask = await p.ev("H.asked.at(-1).text");
  is("three parts in one request", /each of the parts 1\.2, 1\.3, 1\.4, these/.test(ask), true);
  is("the text has the number of the paper, too", (await p.cards())[2][3], /^Line 2: this is not right yet/);
  is("the other parts are as they were", (await p.cards())[0][1], "Right");
  is("wave under it", await p.ev(`document.querySelectorAll("#s-1\\\\.3 ~ .marks .x, .marks .x").length`), 1);

  // a part is cleared on its own
  await p.clear("part 1.3");
  is("only this part", (await p.cards()).map(c => c[1]), ["Right", "Right so far, not complete", "Not started", "Right so far, not complete", "Not started"]);
  is("half points and words of another language", await p.text("#s-2"), /Question 2.*Warum\?/);
  is("messages of the browser", p.logs, []);
  await end("kinds", p, srv);
})().catch(x => { console.log("BROKEN", x.stack || x); process.exit(1); });
