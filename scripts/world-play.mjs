// Scripted play-through in the real page (headless): ride a bike, push the cart, wade into the
// pond, walk through the washing — capturing frames at each beat for review.
// Usage: node scripts/world-play.mjs [--only=bike,cart,pond,laundry]
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createStaticServer } from "./dev.mjs";
import { connectCDP, evaluate, startHeadlessChrome, waitForCondition } from "./cdp.mjs";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const outDir = resolve(root, "test-results", "world-play");
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",");
await mkdir(outDir, { recursive: true });
const server = createStaticServer();
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await startHeadlessChrome({ width: 1280, height: 720 });
const { cdp, ws } = await connectCDP(browser.wsUrl);
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  const S = (m, p = {}) => cdp.send(m, p, sessionId);
  const E = (js) => evaluate(cdp, sessionId, js);
  await S("Page.enable");
  await S("Runtime.enable");
  cdp.on("Runtime.exceptionThrown", (p) => errors.push(p.exceptionDetails?.exception?.description || "exception"));
  cdp.on("Runtime.consoleAPICalled", (p) => {
    if (p.type === "error" || p.type === "warning") errors.push((p.args || []).map((a) => a.value ?? a.description).join(" "));
  });
  await S("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await S("Emulation.setFocusEmulationEnabled", { enabled: true });
  await S("Page.navigate", { url: `${base}/world?time=11&nocanvas` });
  await waitForCondition(cdp, sessionId, `Boolean(window.__WORLD__ && window.__WORLD__.backend && window.__WORLD__.teleport)`, 30000);
  await E(`window.__WORLD__.enter()`);
  await S("Page.bringToFront");
  await E(`(() => { const s = document.createElement("style"); s.textContent = "@keyframes keepFrames{to{left:3px}} #keepFrames{position:fixed;left:0;top:0;width:2px;height:2px;animation:keepFrames 1s linear infinite}"; document.head.appendChild(s); const d = document.createElement("div"); d.id = "keepFrames"; document.body.appendChild(d); })()`);
  const backend = await E(`window.__WORLD__.backend`);
  const shot = async (name) => {
    let data = (await S("Page.captureScreenshot", { format: "png" })).data;
    if (backend === "WebGPU") {
      const url = await E(`window.__WORLD__.capture()`);
      if (url) data = url.split(",")[1];
    }
    await writeFile(resolve(outDir, `${name}.png`), Buffer.from(data, "base64"));
    console.log("shot", name, await E(`JSON.stringify(window.__WORLD__.debug().view.map(v=>+v.toFixed(2)))`));
  };
  const key = async (code, down) => S("Input.dispatchKeyEvent", { type: down ? "keyDown" : "keyUp", code, key: code.replace("Key", "").toLowerCase(), windowsVirtualKeyCode: code.startsWith("Key") ? code.charCodeAt(3) : code === "ShiftLeft" ? 16 : 0 });
  const hold = async (codes, ms) => {
    for (const c of codes) await key(c, true);
    await sleep(ms);
    for (const c of codes) await key(c, false);
  };
  const want = (n) => !only || only.includes(n);

  if (want("bike")) {
    await E(`window.__WORLD__.teleport(-4.2, 0, -0.4, 0, -0.2)`);
    await sleep(1200);
    await shot("bike-0-parked");
    await E(`window.__WORLD__.act({ verb: "bike", target: "bike-1" })`);
    await sleep(500);
    await shot("bike-1-mounted");
    await hold(["KeyW"], 800);
    await key("KeyD", true);
    await hold(["KeyW", "ShiftLeft"], 750);
    await key("KeyD", false);
    await hold(["KeyW", "ShiftLeft"], 1600);
    await shot("bike-2-riding");
    await key("KeyW", true);
    await key("KeyA", true);
    await sleep(900);
    await shot("bike-3-leaning");
    await key("KeyA", false);
    await key("KeyW", false);
    await hold(["KeyS"], 1500);
    await E(`window.__WORLD__.act({ verb: "bike" })`);
    await sleep(1500);
    await E(`(() => { const p = window.__WORLD__.player; window.__WORLD__.teleport(p.x - 2.2, 0, p.z - 1.2, 0.9, -0.25); })()`);
    await sleep(1200);
    await shot("bike-4-left-lying");
  }
  if (want("cart")) {
    // Come at it from the side (it points +x): taking the handle walks you round to it.
    await E(`window.__WORLD__.teleport(3.5, 0, -7.4, 0, -0.2)`);
    await sleep(1200);
    await shot("cart-0");
    await key("KeyE", true);
    await key("KeyE", false);
    await sleep(300);
    await hold(["KeyW"], 1200);
    await shot("cart-1-pushing");
  }
  if (want("pond")) {
    await E(`window.__WORLD__.teleport(-15.6, 0, -8.0, ${Math.PI + 0.35}, -0.3)`);
    await sleep(1000);
    await hold(["KeyW"], 1300);
    await key("KeyW", true);
    await sleep(250);
    await shot("pond-1-wading");
    await key("KeyW", false);
  }
  if (want("laundry")) {
    await E(`window.__WORLD__.teleport(-27.0, 0, -7.4, ${Math.PI / 2}, 0)`);
    await sleep(1000);
    await hold(["KeyW"], 450);
    await shot("laundry-1-through");
  }
  console.log(errors.length ? `console: ${[...new Set(errors)].join(" | ")}` : "console clean");
} finally {
  ws.close();
  browser.proc.kill();
  server.close();
}
