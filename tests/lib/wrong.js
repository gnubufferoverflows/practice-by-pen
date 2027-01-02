// What the tests of "You read it wrong" need on a page of bench.js
"use strict";
const { sleep } = require("./bench.js");
module.exports = p => Object.assign(p, {
  there: id => p.ev(`(c=>{const b=c&&[...c.querySelectorAll(".acts button")].find(b=>b.textContent==="You read it wrong");return !!b&&!b.hidden})([...document.querySelectorAll("#parts .part")].find(e=>e.querySelector("h3").lastChild.textContent.trim()===${JSON.stringify(id)}))`),      // has this part the button?
  rows: () => p.ev(`[...document.querySelectorAll(".lines:not([hidden]) .line")].map(e=>[e.querySelector("b").textContent,(e.querySelector("annotation")||e.querySelector("span")).textContent])`),      // the list: [number, reading]
  tap: n => p.ev(`(b=>{if(!b)return false;b.click();return true})([...document.querySelectorAll(".lines:not([hidden]) .line")].find(e=>e.querySelector("b").textContent===${JSON.stringify(String(n))}))`),
  marks: (q = 1) => p.ev(`[".t",".x",".q"].map(c=>document.querySelectorAll("#q-${q} .marks "+c).length)`),      // on the paper: ticks, waves, question marks
  done: async n => {                                    // n requests have gone out since the page was opened, and the last one is answered
    if (!await p.until(`H.asked.length>=${n}&&H.open===0&&!/^(Reading|Checking|Answering)/.test(document.getElementById("state").textContent)`, 20000)) console.log("no answer to request", n, await p.ev("[H.asked.length,H.open,document.getElementById('state').textContent]"));
    await sleep(120);
  }
});
