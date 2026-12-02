// Touch-control check for /world (390×844 phone): floating left joystick and right-side look at
// the same time, run by pushing the stick out, release stops, quick tap interacts.
// Pointer events are dispatched inside the page so the result doesn't depend on headless input
// timing, and ?nocanvas skips drawing so software-rendered headless frames stay fast. Usage: node scripts/world-touch.mjs
import { createStaticServer } from "./dev.mjs";
import { connectCDP, evaluate, startHeadlessChrome, waitForCondition } from "./cdp.mjs";

const server = createStaticServer();
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await startHeadlessChrome({ width: 390, height: 844 });
const { cdp, ws } = await connectCDP(browser.wsUrl);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = false;
const check = (ok, msg) => {
  console.log(`${ok ? "✓" : "✗"} ${msg}`);
  if (!ok) failed = true;
};
try {
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  const send = (m, p) => cdp.send(m, p, sessionId);
  const ev = (expr) => evaluate(cdp, sessionId, expr);
  await send("Page.enable", {});
  cdp.on("Runtime.exceptionThrown", (p) => {
    console.log("✗ page exception:", p.exceptionDetails?.exception?.description?.split("\n").slice(0, 3).join(" | "));
    failed = true;
  });
  await send("Runtime.enable", {});
  // Headless only ticks requestAnimationFrame for a focused, front tab.
  await send("Page.bringToFront", {});
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  // Headless can't really go full screen; a pending fullscreen request stalls its frames.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "Object.defineProperty(document, 'fullscreenEnabled', { get: () => false }); Object.defineProperty(document, 'webkitFullscreenEnabled', { get: () => false });" });
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/world?time=12&pause&nocanvas` });
  await waitForCondition(cdp, sessionId, `Boolean(window.__WORLD__ && window.__WORLD__.teleport)`, 30000);
  await ev(`document.getElementById("enter-btn").click()`);
  // Headless only produces frames while something on the page changes; with ?nocanvas nothing
  // does, so keep a tiny animation running (keepFrames) or requestAnimationFrame stalls.
  await ev(`(() => { const s = document.createElement("style"); s.textContent = "@keyframes keepFrames{to{left:3px}} #keepFrames{position:fixed;left:0;top:0;width:2px;height:2px;animation:keepFrames 1s linear infinite}"; document.head.appendChild(s); const d = document.createElement("div"); d.id = "keepFrames"; document.body.appendChild(d); })()`);
  await ev(`window.__p = (type, id, x, y) => {
    const target = type === "pointerdown" ? document.getElementById("stage") : window;
    target.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", clientX: x, clientY: y, bubbles: true, cancelable: true, isPrimary: id === 1 }));
  }`);
  // Position from the simulation itself (input goes straight to it); yaw from the view.
  const get = async () => JSON.parse(await ev(`JSON.stringify({ x: __WORLD__.simPlayer().x, z: __WORLD__.simPlayer().z, yaw: __WORLD__.player.yaw })`));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  check(await ev(`document.getElementById("touch-controls").classList.contains("active")`), "touch controls shown on a touch device");

  // Tap-to-interact at the noticeboard.
  await ev(`__WORLD__.teleport(4.5, 0, -2.2, 3.14, 0)`);
  // Wait until the frame loop has the board in focus (software-rendered frames can be slow).
  await waitForCondition(cdp, sessionId, `__WORLD__.debug().focus === "plaza-board"`, 10000);
  await ev(`__p("pointerdown", 7, 280, 420); __p("pointerup", 7, 281, 421)`);
  await sleep(200);
  if (process.env.DEBUG) console.log(await ev(`JSON.stringify(__WORLD__.debug())`));
  check(await ev(`__WORLD__.dialogueOpen`), "quick tap on the right side opens the focused noticeboard");
  await ev(`window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" }))`);
  await waitForCondition(cdp, sessionId, `!__WORLD__.dialogueOpen`, 5000);

  // Two fingers: left joystick + right look.
  await ev(`__WORLD__.teleport(0, 0, 8.5, -1.57, 0)`);
  await sleep(200);
  const a = await get();
  if (process.env.DEBUG) console.log("before", await ev(`JSON.stringify(__WORLD__.debug())`));
  await ev(`__p("pointerdown", 1, 90, 650); __p("pointerdown", 2, 300, 500)`);
  for (let i = 1; i <= 20; i++) {
    await ev(`__p("pointermove", 1, 90, ${650 - Math.min(48, i * 4)}); __p("pointermove", 2, ${300 - i * 3}, 500)`);
    await sleep(40);
  }
  const b = await get();
  if (process.env.DEBUG) console.log("after", await ev(`JSON.stringify(__WORLD__.debug())`), a, b);
  const expectYaw = 60 * (2.8 / 390);
  check(dist(a, b) > 0.4, `joystick walks while the other finger looks (moved ${dist(a, b).toFixed(2)} m)`);
  check(Math.abs(b.yaw - a.yaw - expectYaw) < 0.01, `look follows only the right finger (Δyaw ${(b.yaw - a.yaw).toFixed(3)} vs ${expectYaw.toFixed(3)})`);
  await ev(`__p("pointerup", 2, 240, 500)`);
  await sleep(400);
  const c = await get();
  check(dist(b, c) > 0.3 && Math.abs(c.yaw - b.yaw) < 1e-6, "lifting the look finger keeps walking and doesn't turn");
  check(!(await ev(`__WORLD__.dialogueOpen`)), "a look drag is not mistaken for a tap");
  await ev(`__p("pointermove", 1, 90, 560)`);
  check(await ev(`document.getElementById("joystick").classList.contains("running")`), "pushing the stick past the rim switches to running");
  await sleep(400);
  const r0 = await get();
  await sleep(500);
  const r1 = await get();
  const runSpeed = dist(r0, r1) / 0.5;
  check(runSpeed > 5, `running speed ${runSpeed.toFixed(1)} m/s`);
  await ev(`__p("pointerup", 1, 90, 560)`);
  await sleep(150);
  const d = await get();
  await sleep(400);
  const e = await get();
  check(dist(d, e) < 0.01, "releasing the stick stops the player");
  check(!(await ev(`document.documentElement.scrollWidth > innerWidth`)), "no horizontal overflow at 390 px");
} finally {
  ws.close();
  browser.proc.kill();
  server.close();
}
process.exit(failed ? 1 : 0);
