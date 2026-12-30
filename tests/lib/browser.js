// Drives an installed Edge, Chrome or Chromium without a window, over its DevTools protocol. No packages needed (Node 22 or newer has WebSocket).
"use strict";
const fs = require("fs"), { tab, find, sleep } = require("./shared.js");

async function launch(name, { w = 1280, h = 860, dark = false, mobile = false, scale = 1, before = "", blocked = [], calm = true, bars = false } = {}) {
  const { send, hear, close } = await tab({ w, h, bars }), logs = [];
  hear.push(m => {
    if (m.method === "Runtime.exceptionThrown") logs.push("EXCEPTION " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    else if (m.method === "Runtime.consoleAPICalled" && m.params.type !== "log") logs.push("console." + m.params.type + " " + m.params.args.map(a => a.value ?? a.description).join(" "));
    else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") logs.push("log " + m.params.entry.text + " " + (m.params.entry.url || ""));
  });
  await Promise.all(["Runtime", "Page", "Log", "Network"].map(d => send(d + ".enable")));
  if (blocked.length) await send("Network.setBlockedURLs", { urls: blocked });
  const size = (w, h, mobile = false, scale = 1) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: scale, mobile });
  await size(w, h, mobile, scale);
  if (mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }, { name: "prefers-reduced-motion", value: calm ? "reduce" : "no-preference" }] });
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  if (before) await send("Page.addScriptToEvaluateOnNewDocument", { source: before });

  const ev = async expression => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const open = async url => { await send("Page.navigate", { url }); for (let i = 0; i < 300; i++) { await sleep(50); try { if (await ev("document.readyState") === "complete" && await ev("location.href") !== "about:blank") break; } catch { /* the old page is going */ } } };
  const VK = { Enter: 13, Tab: 9, ArrowRight: 39, ArrowLeft: 37, ArrowUp: 38, ArrowDown: 40, Backspace: 8, Escape: 27, Home: 36, End: 35, Delete: 46 };
  const key = async (k, mod = 0) => {                   // mod: 1 Alt, 2 Ctrl, 4 Meta, 8 Shift
    const special = k in VK, p = { key: k, windowsVirtualKeyCode: VK[k] || k.toUpperCase().charCodeAt(0), modifiers: mod };
    await send("Input.dispatchKeyEvent", { type: special && k !== "Enter" ? "rawKeyDown" : "keyDown", ...p, ...(special ? (k === "Enter" ? { text: "\r" } : {}) : { text: k }) });
    await send("Input.dispatchKeyEvent", { type: "keyUp", ...p });
  };
  const type = text => send("Input.insertText", { text });
  const click = async (x, y) => { for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 }); };
  const tap = async (x, y) => { await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }); await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); };
  const settle = () => ev("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(r,0))))");      // the page has finished moving
  const clickOn = async sel => {
    await settle();
    const p = await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e||!e.getClientRects().length)return null;let r=e.getBoundingClientRect();if(r.top<70||r.bottom>innerHeight-10){e.scrollIntoView({block:"center"});r=e.getBoundingClientRect()}return[r.x+r.width/2,r.y+r.height/2]})()`);
    if (!p) throw new Error("nothing to click: " + sel);
    await click(...p);
    return p;
  };
  const shot = async (file, clip) => { const r = await send("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { x: clip[0], y: clip[1], width: clip[2], height: clip[3], scale: 1 } } : {}) }); if (file) fs.writeFileSync(file, Buffer.from(r.data, "base64")); return r.data; };
  const until = async (x, ms = 5000) => {               // waits until something is true; a limit of 2 seconds or more is for a quiet computer, and a busy one gets four times as long
    const t = Date.now(), limit = ms < 2000 ? ms : ms * 4;
    for (;;) { let v; try { v = await ev(x); } catch { v = null; } if (v) return v; if (Date.now() - t > limit) return false; await sleep(40); }
  };
  return { send, ev, open, key, type, click, tap, settle, clickOn, shot, size, until, close, logs, hear, sleep };
}
module.exports = { launch, sleep, find };
