// Capture /world at several town hours from fixed viewpoints (lighting review).
// Usage: CHROME_HW=1 CHROME_PATH=<chrome-headless-shell> node scripts/world-times.mjs [hours...] [--views=a,b] [--webgl2]
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createStaticServer } from "./dev.mjs";
import { connectCDP, evaluate, startHeadlessChrome, waitForCondition } from "./cdp.mjs";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const outDir = resolve(root, "test-results", "world-times");
const args = process.argv.slice(2);
const hours = args.filter((a) => !a.startsWith("--")).map(Number);
const viewArg = args.find((a) => a.startsWith("--views="));
const forceGL = args.includes("--webgl2");

// Named camera spots: [x, y, z, yaw, pitch]
const VIEWS = {
  street: [-3.5, 0, 0.8, 1.35, 0.02],
  plaza: [3.5, 0, -2.5, 2.2, 0.0],
  crates: [5.0, 0, -9.5, 2.2, -0.15],
  facade: [-4.0, 0, 7.5, 0.35, 0.05],
  morning: [1.0, 0, 5.5, -2.62, -0.05],
  counter: [16.9, 0, -9.0, -1.65, -0.12],
  bedroom: [-5.0, 0, -4.0, -2.4, -0.2],
  tap: [-12.8, 0, -14.2, -2.2, -0.2],
  sleepA: [-14.6, 0.28, 14.3, -0.2, -0.2],
  stop: [10.5, 0, 0.6, -0.75, -0.02],
  houseA: [-15.0, 0.28, 14.2, -0.3, -0.12],
  houseB: [-6.6, 0.28, 14.2, -0.25, -0.1],
  houseC: [1.2, 0.28, 14.2, -0.2, -0.08],
  houseD: [9.8, 0.28, 14.3, -0.4, -0.1],
  houseE: [18.5, 0.28, 14.2, -0.5, -0.05],
  park: [-12.0, 0, -3.0, -2.3, -0.05],
  terrace: [0.0, 3.2, -21.5, 3.14, -0.12],
  home: [-6.0, 0, -3.2, 3.14, -0.08],
  overview: [0.0, 3.2, -26.5, 0.0, -0.16],
  laundry: [-21.2, 0, -5.2, -1.95, -0.08],
};
const views = viewArg ? viewArg.slice(8).split(",") : ["street", "plaza", "park", "overview"];
const times = hours.length ? hours : [6.3, 9, 12.5, 17.5, 18.9, 19.6, 21, 23.5];

await mkdir(outDir, { recursive: true });
const server = createStaticServer();
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await startHeadlessChrome({ width: 1280, height: 720 });
const { cdp, ws } = await connectCDP(browser.wsUrl);
const errors = [];
try {
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  await cdp.send("Page.enable", {}, sessionId);
  await cdp.send("Runtime.enable", {}, sessionId);
  cdp.on("Runtime.exceptionThrown", (p) => errors.push(p.exceptionDetails?.exception?.description || "exception"));
  cdp.on("Runtime.consoleAPICalled", (p) => {
    if (p.type === "error" || p.type === "warning") errors.push((p.args || []).map((a) => a.value ?? a.description).join(" "));
  });
  if (forceGL) {
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: "Object.defineProperty(navigator, 'gpu', { get: () => undefined });" }, sessionId);
  }
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }, sessionId);
  await cdp.send("Page.navigate", { url: `${base}/world?time=12&pause${forceGL ? "" : "&nocanvas"}` }, sessionId);
  try {
    await waitForCondition(cdp, sessionId, `Boolean(window.__WORLD__ && window.__WORLD__.backend && window.__WORLD__.teleport)`, 30000);
  } catch (err) {
    console.log("status:", await evaluate(cdp, sessionId, `document.getElementById("backend-status")?.textContent`), errors);
    throw err;
  }
  await evaluate(cdp, sessionId, `window.__WORLD__.enter()`);
  // Headless only produces frames while something on the page changes; keep a tiny animation.
  await evaluate(cdp, sessionId, `(() => { const s = document.createElement("style"); s.textContent = "@keyframes keepFrames{to{left:3px}} #keepFrames{position:fixed;left:0;top:0;width:2px;height:2px;animation:keepFrames 1s linear infinite}"; document.head.appendChild(s); const d = document.createElement("div"); d.id = "keepFrames"; document.body.appendChild(d); })()`);
  const backend = await evaluate(cdp, sessionId, `window.__WORLD__.backend`);
  console.log("backend", backend, "sim", await evaluate(cdp, sessionId, `window.__WORLD__.sim`));
  for (const v of views) {
    const [x, y, z, yaw, pitch] = VIEWS[v];
    for (const h of times) {
      // Jumping in time rebuilds the day (fast-forward): wait for it, then place the camera.
      const days = await evaluate(cdp, sessionId, `window.__WORLD__.days`);
      await evaluate(cdp, sessionId, `window.__WORLD__.setHour(${h})`);
      await waitForCondition(cdp, sessionId, `window.__WORLD__.days > ${days}`, 30000);
      await evaluate(cdp, sessionId, `window.__WORLD__.teleport(${x}, ${y}, ${z}, ${yaw}, ${pitch})`);
      await new Promise((r) => setTimeout(r, Number(process.env.SETTLE_MS || 1500)));
      let data = (await cdp.send("Page.captureScreenshot", { format: "png" }, sessionId)).data;
      if (backend === "WebGPU") {
        const url = await evaluate(cdp, sessionId, `window.__WORLD__.capture()`);
        if (url) data = url.split(",")[1];
      }
      const name = `${v}-${String(h).replace(".", "_")}${forceGL ? "-gl" : ""}.png`;
      await writeFile(resolve(outDir, name), Buffer.from(data, "base64"));
    }
  }
  console.log(errors.length ? `console: ${[...new Set(errors)].join(" | ")}` : "console clean");
} finally {
  ws.close();
  browser.proc.kill();
  server.close();
}
