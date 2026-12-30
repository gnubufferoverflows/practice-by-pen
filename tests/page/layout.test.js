// The page on screens of every size, light and dark: nothing is cut off, nothing lies on something else, and every button can be hit.
"use strict";
const { server, page, is, end, sleep } = require("../lib/bench.js"), mixed = require("../lib/mixed.js"), path = require("path"), fs = require("fs");
const OUT = process.env.OUT || "";
const LOOK = `(()=>{
  const seen=e=>!!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=="hidden",box=e=>e.getBoundingClientRect(),name=e=>e.id||e.title||e.getAttribute("aria-label")||e.textContent.trim().slice(0,30),out=[];
  if(document.documentElement.scrollWidth>innerWidth+1)out.push("the window can be moved sideways: "+document.documentElement.scrollWidth);
  for(const s of ["#bar","#notes","#head","#desk"]){const e=document.querySelector(s);if(!seen(e))continue;const r=box(e);if(r.left<-1||r.right>innerWidth+1)out.push(s+" is cut off: "+Math.round(r.right));if(s!=="#desk"&&e.scrollWidth>e.clientWidth+1)out.push(s+" has too wide contents: "+e.scrollWidth+" > "+e.clientWidth)}
  const buttons=[...document.querySelectorAll("#bar button,#bar select,#head button,#intro button,#parts button,#foot input,.room,.wipe,.reset")].filter(seen).filter(b=>!b.closest("#tabs"));
  for(const b of buttons){const r=box(b);if(!b.matches(".ref,input")&&(r.width<24||r.height<(b.matches(".room")?16:20)))out.push("too small: "+name(b)+" "+Math.round(r.width)+"x"+Math.round(r.height));if(!b.closest("#stack")&&(r.left<-1||r.right>innerWidth+1))out.push("outside: "+name(b))}
  for(let i=0;i<buttons.length;i++)for(let j=i+1;j<buttons.length;j++){const a=box(buttons[i]),b=box(buttons[j]);if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1.5&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1.5&&!buttons[i].contains(buttons[j])&&!buttons[j].contains(buttons[i])){const at=e=>e.closest("#bar")?1:e.closest("#desk")?2:e.closest("#head")?3:4;if(at(buttons[i])===at(buttons[j]))out.push("on top of each other: "+name(buttons[i])+" / "+name(buttons[j]))}}
  // the buttons on the paper must not cover printed words
  const words=[];for(const p of document.querySelectorAll(".print")){if(p.id==="proof")continue;const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);for(let n;(n=w.nextNode());)if(n.data.trim()){const r=document.createRange();r.selectNodeContents(n);for(const q of r.getClientRects())if(q.width>1&&!n.parentElement.closest(".katex-mathml"))words.push([q,n.data.trim().slice(0,24)])}}
  for(const b of document.querySelectorAll(".room,.wipe,.reset")){if(!seen(b))continue;const r=box(b);for(const [q,t] of words)if(Math.min(r.right,q.right)-Math.max(r.left,q.left)>2&&Math.min(r.bottom,q.bottom)-Math.max(r.top,q.top)>3){out.push(name(b)+" lies on the words: "+t);break}}
  return out})()`;
const COLOR = `(()=>{                                      // the contrast of all words in the notes and the bar
  const c=document.createElement("canvas").getContext("2d",{willReadFrequently:true}),rgb=s=>{c.clearRect(0,0,1,1);c.fillStyle="#000";c.fillStyle=s;c.fillRect(0,0,1,1);return[...c.getImageData(0,0,1,1).data]},lum=([r,g,b])=>{const f=v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4;return .2126*f(r)+.7152*f(g)+.0722*f(b)},out=[];
  for(const e of document.querySelectorAll("#bar *,#notes *")){if(!e.getClientRects().length||![...e.childNodes].some(n=>n.nodeType===3&&n.data.trim())||e.closest(":disabled,.katex-mathml,option,.vh,h1"))continue;let b=e,bg=[0,0,0,0];while(b&&bg[3]<255){const v=rgb(getComputedStyle(b).backgroundColor);if(v[3]>250)bg=v;b=b.parentElement}const f=rgb(getComputedStyle(e).color),[x,y]=[lum(f),lum(bg)].sort((p,q)=>q-p),k=(x+.05)/(y+.05);if(k<4.5)out.push(e.textContent.trim().slice(0,30)+" "+k.toFixed(2))}
  return [...new Set(out)]})()`;
(async () => {
  const srv = await server(mixed.course());
  const sizes = [[1920, 1080], [1280, 860], [1024, 768], [941, 700], [940, 700], [800, 1100], [768, 1024], [561, 900], [560, 900], [420, 880], [360, 740]];
  const half = async (dark, list) => {
    const p = await page(srv, "layout" + dark, { sheets: 5, fast: 4, dark, settings: { allowed: "claude:Claude", auto: false } }), what = dark ? "dark" : "light";
    await p.look("s-1.2-1", 40);
    if (!dark) {
      await p.write("s-1.2-1", w => { w.text("cell wall", 100, 20, 14); w.text("is stiff", 100, 50, 14); w.text("without", 100, 80, 14); });
      await p.ev(`H.mode="wrong";H.bad=2`);
      await p.clickOn("#check");
    }
    await p.until(`/Look at line 2/.test(document.getElementById("parts").innerText)`, 9000);
    for (const [w, h] of list) {
      await p.size(w, h, w < 600);
      await sleep(250);
      for (const [n, open] of [["1", false], ["3", false], ["1", true]]) {
        await p.ev(`document.querySelector('#tabs [data-q="${n}"]').click()`);
        if (open) { await p.press("1.2", "Solution"); await p.press("1.2", "Hint"); }
        await sleep(120);
        is(`${w} px, ${what}, question ${n}${open ? ", solution open" : ""}`, await p.ev(LOOK), []);
        if (OUT) await p.shot(path.join(OUT, `layout-${w}-${what}-${n}${open ? "s" : ""}.png`));
        if (open) { await p.press("1.2", "Solution"); await p.press("1.2", "Hint"); }
      }
      is(`${w} px, ${what}: colours`, await p.ev(COLOR), []);
    }
    is(what + ": messages of the browser", p.logs.filter(l => !/map\.png|404/.test(l)), []);
    return p;
  };
  const a = await half(false, sizes), b = await half(true, [sizes[1], sizes[4], sizes[9]]);
  // the menu, the panel and the dialog fit into a small window
  await a.size(360, 640, true);
  for (const [id, open] of [["menu", `document.getElementById("menu").showPopover()`], ["service", `document.getElementById("menu").hidePopover();document.getElementById("service").showModal()`]]) {
    await a.ev(open);
    await sleep(100);
    is(id + " in a small window", await a.ev(`(r=>[r.left>=0,r.right<=innerWidth,r.top>=0,r.bottom<=innerHeight+1])(document.getElementById(${JSON.stringify(id)}).getBoundingClientRect())`), [true, true, true, true]);
    if (OUT) await a.shot(path.join(OUT, `layout-${id}.png`));
  }
  await end("layout", a, b, srv);
})().catch(x => { console.log("BROKEN", x.stack || x); process.exit(1); });
