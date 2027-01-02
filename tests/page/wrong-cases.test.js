// "You read it wrong" when something comes in between: no answer, Stop, a look that is on its way, a line that has gone; a mark on a printed option; parts that are checked one by one.
"use strict";
const { server, page, is, end, sleep } = require("../lib/bench.js"), mixed = require("../lib/mixed.js"), button = require("../lib/wrong.js");
const quick = `# Quick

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
Name two gases.
#### Answer: for example neon and argon

### 1.5 (1 point)
Ice swims on water.
A. true
B. false
#### Answer: A
`;
async function broken() {
  const srv = await server(mixed.course()), p = button(await page(srv, "wrong-cases", { sheets: 5, fast: 4, settings: { allowed: "claude:Claude", auto: false } })), last = () => p.ev("H.asked.at(-1).text"), wrong = async n => { await p.press("1.2", "You read it wrong"); await p.tap(n); };
  await p.look("s-1.2-1", 40);
  await p.ev(`H.part="1.2";H.mode="wrong";H.bad=2;H.text=n=>"first "+n`);
  await p.write("s-1.2-1", w => { w.text("cell wall", 100, 20, 14); w.text("is stiff", 100, 50, 14); w.text("without", 100, 80, 14); });
  await p.clickOn("#check");
  await p.done(1);

  // no answer: the false correction stays away, and the next check still knows what was wrong
  await p.ev(`H.mode="usage"`);
  await wrong(2);
  await p.done(2);
  is("the limit of the AI is reached", [/usage limit/.test(await p.text("#state")), await p.marks(), await p.text("#check")], [true, [2, 0, 1], "Check now"]);
  await p.ev(`H.mode="right";H.text=n=>"second "+n`);
  await p.clickOn("#check");
  await p.done(3);
  is("Check now reads the line", [/Line 2 does not say "first 2"/.test(await last()), /New or changed: 1, 2, 3\./.test(await last()), await p.marks()], [true, true, [3, 0, 0]]);

  // Stop
  await p.ev("H.think=30000");
  await wrong(1);
  is("Stop is offered", await p.until(`document.getElementById("check").textContent==="Stop"&&document.getElementById("state").textContent==="Reading line 1 again"`, 3000), true);
  await p.clickOn("#check");
  is("Stop", [await p.until(`document.getElementById("check").textContent==="Check now"`, 3000), await p.ev("H.open"), (await p.marks())[2], await p.ev(`document.getElementById("state").classList.contains("bad")`)], [true, 0, 1, false]);
  await p.ev(`H.think=300;H.text=n=>"third "+n`);
  await p.clickOn("#check");
  await p.done(5);
  is("and after it", await p.marks(), [3, 0, 0]);

  // a silent look with the old reading is on its way: its answer does not count
  await p.ev(`H.think=20000;H.when="wait";document.getElementById("auto").click()`);
  await p.write("s-1.2-1", w => w.text("water", 100, 110, 14));
  is("a look by itself", [await p.until("H.asked.length===6", 9000), /WHEN TO SPEAK/.test(await last())], [true, true]);
  await p.ev("H.think=300");
  await wrong(3);
  await p.done(7);
  is("it is replaced", [await p.ev("[H.open,H.asked.length]"), /Line 3 does not say "third 3"/.test(await last()), /New or changed: 3, 4\./.test(await last())], [[0, 7], true, true]);
  await p.ev(`H.when="";document.getElementById("auto").click()`);

  // the line is rubbed out while the list is open
  await p.saved();
  await p.press("1.2", "You read it wrong");
  const [x, y, k] = await p.where("s-1.2-1", 98, 117), rows = (await p.rows()).map(r => r[0]);
  await p.clickOn("#eraser");
  await p.stroke(Array.from({ length: 12 }, (_, i) => [x + i * 9 * k, y, .5]));
  await p.clickOn("#pen");
  is("the list still has the line", [rows.includes("4"), await p.tap(4)], [true, true]);
  await sleep(200);
  is("but it is not sent, because it is not there any more", [await p.ev("H.asked.length"), await p.text("#toast")], [7, "This line has changed since the check. Press Check now."]);

  // a mark on a printed option: the picture has the whole row, and a wrong reading does not come back by itself
  await p.look("s-1.1", 20);
  const at = await p.ev(`(()=>{const a=document.querySelectorAll("#s-1\\\\.1 .key")[2].getBoundingClientRect(),b=document.getElementById("s-1.1").getBoundingClientRect(),k=b.width/595.276;return[(a.left-b.left)/k+8,(a.top-b.top)/k+8]})()`);
  await p.ev(`H.part="1.1";H.text=n=>n===1?"option B circled":"fourth "+n`);
  await p.write("s-1.1", w => w.stroke(Array.from({ length: 17 }, (_, i) => [at[0] + 13 * Math.cos(i / 16 * 6.3), at[1] + 10 * Math.sin(i / 16 * 6.3)])));
  await p.clickOn("#check");
  await p.done(8);
  await p.write("s-1.2-1", w => w.text("green", 300, 20, 14));
  await p.clickOn("#check");
  await p.done(9);
  is("the old reading of a mark is not in the next request", [/option B circled/.test(await last()), /\n1 \| 1\.1 \| - \| -\n/.test(await last()), /Where it is left out, read the line again as if for the first time/.test(await last())], [false, true, true]);
  await p.ev(`H.text=n=>n===1?"option C circled":"fifth "+n`);
  await p.press("1.1", "You read it wrong");
  await p.tap(1);
  await p.done(10);
  is("it is read again", [/Line 1 does not say "option B circled"/.test(await last()), /Line 1 is now read as: option C circled/.test(await p.text("#parts"))], [true, true]);
  const close = await p.colors(-1, await p.ev("H.asked.at(-1).images-1"));
  is("the picture shows all options", [close.w > 1400, close.blue > 300, close.ink > 3 * close.blue], [true, true, true]);
  is("messages of the browser", p.logs.filter(l => !/map\.png|404|rate_limited/.test(l)), []);
  await p.close();
  srv.close();
}
async function single() {                               // parts that are checked one by one: in the pictures the lines have one row of numbers, on the paper every part begins with 1
  const srv = await server(mixed.course({ exams: [{ id: "quick", title: "Quick", text: quick }] })), p = button(await page(srv, "wrong-single", { sheets: 1, fast: 4, settings: { allowed: "claude:Claude", auto: false } })), last = () => p.ev("H.asked.at(-1).text");
  await p.look("s-1.3-1", 20);
  await p.ev(`H.text=(n,t)=>/does not say/.test(t)?"copper":n===4?"cop per":"line "+n;H.mode="wrong";H.bad=4`);
  await p.write("s-1.2", w => w.text("fe", 230, 8, 12));
  await p.write("s-1.3-1", w => w.text("iron", 100, 15, 13));
  await p.write("s-1.4-1", w => { w.text("neon", 100, 15, 13); w.text("argon", 100, 42, 13); });
  await p.clickOn("#check");
  await p.done(1);
  is("three parts in one request", /each of the parts 1\.2, 1\.3, 1\.4, these/.test(await last()), true);
  is("the second line of part 1.4 was called wrong", [(await p.cards())[3][1], /Line 2 was read as: cop per/.test(await p.text("#parts"))], ["Look at line 2", true]);
  await p.ev(`H.mode="right"`);
  await p.press("1.4", "You read it wrong");
  is("only the lines of this part", await p.rows(), [["2", "cop per"], ["1", "line 3"]]);
  await p.tap(2);
  await p.done(2);
  const t = await last();
  is("only this part is read again", [/each of the parts 1\.4, these/.test(t), /read line 2 wrong/.test(t), /Line 2 does not say "cop per"/.test(t), /lines 1 to 2\. New or changed: 2\./i.test(t)], [true, true, true, true]);
  is("a space between two words makes another reading, and the other parts stay as they were", [(await p.cards()).map(c => c[1]), /Line 2 is now read as: copper/.test(await p.text("#parts"))], [["Not started", "Right so far, not complete", "Right so far, not complete", "Right so far, not complete", "Not started"], true]);
  await p.look("s-1.3-1", 20);
  await p.write("s-1.3-1", w => w.text("gold", 100, 42, 13));
  await p.write("s-1.4-1", w => w.text("helium", 100, 69, 13));
  await p.clickOn("#check");
  await p.done(3);
  is("with other parts in the request, the line has the number of the picture", [/each of the parts 1\.3, 1\.4, these/.test(await last()), /Line 4 does not say "cop per"/.test(await last())], [true, true]);
  is("messages of the browser", p.logs, []);
  await p.close();
  srv.close();
}
Promise.all([broken(), single()]).then(() => end("wrong-cases")).catch(x => { console.log("BROKEN", x.stack || x); process.exit(1); });
