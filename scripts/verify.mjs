import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createStaticServer } from "./dev.mjs";
import { connectCDP, evaluate, startHeadlessChrome, waitForCondition } from "./cdp.mjs";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const outDir = resolve(root, "test-results");

async function saveScreenshot(cdp, sessionId, filename) {
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png" }, sessionId);
  await writeFile(resolve(outDir, filename), Buffer.from(data, "base64"));
}

async function setViewport(cdp, sessionId, width, height) {
  await cdp.send(
    "Emulation.setDeviceMetricsOverride",
    { width, height, deviceScaleFactor: 1, mobile: width < 500 },
    sessionId
  );
}

const server = createStaticServer();
await new Promise((res) => server.listen(0, "127.0.0.1", res));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

let chromeProc = null;
let cdpWs = null;
const errors = [];

try {
  await mkdir(outDir, { recursive: true });
  const browser = await startHeadlessChrome({ width: 1280, height: 800 });
  chromeProc = browser.proc;
  const conn = await connectCDP(browser.wsUrl);
  cdpWs = conn.ws;
  const { cdp } = conn;

  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  await cdp.send("Page.enable", {}, sessionId);
  await cdp.send("Runtime.enable", {}, sessionId);

  cdp.on("Runtime.exceptionThrown", (params) => {
    const desc = params.exceptionDetails?.exception?.description || params.exceptionDetails?.text || "Runtime exception";
    errors.push(`Exception: ${desc}`);
  });
  cdp.on("Runtime.consoleAPICalled", (params) => {
    if (params.type === "error") {
      const text = (params.args || []).map((a) => a.value ?? a.description ?? "").join(" ");
      errors.push(`Console error: ${text}`);
    }
  });

  // 1. Live 3D Cover Homepage / (desktop & mobile)
  await setViewport(cdp, sessionId, 1280, 800);
  await cdp.send("Page.navigate", { url: `${baseUrl}/` }, sessionId);
  await waitForCondition(cdp, sessionId, `Boolean(window.__HOME__ && window.__HOME__.backend)`, 15000);
  await new Promise((r) => setTimeout(r, 350));
  const homeDesk = await evaluate(
    cdp,
    sessionId,
    `({
      backend: window.__HOME__.backend,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      hasWorldLink: !!document.querySelector('a[href="/world"]'),
      hasAssetsLink: !!document.querySelector('a[href="/assets"]'),
    })`
  );
  if (homeDesk.overflow || !homeDesk.hasWorldLink || !homeDesk.hasAssetsLink) {
    throw new Error(`Homepage desktop check failed: ${JSON.stringify(homeDesk)}`);
  }
  await saveScreenshot(cdp, sessionId, "home-desktop.png");

  await setViewport(cdp, sessionId, 375, 812);
  const homeMobileOverflow = await evaluate(cdp, sessionId, `document.documentElement.scrollWidth > window.innerWidth`);
  if (homeMobileOverflow) throw new Error("Homepage mobile (375px) has horizontal overflow.");
  await saveScreenshot(cdp, sessionId, "home-mobile.png");

  // 2. 3D Open World /world (desktop & mobile)
  await setViewport(cdp, sessionId, 1280, 800);
  await cdp.send("Page.navigate", { url: `${baseUrl}/world` }, sessionId);
  await waitForCondition(cdp, sessionId, `Boolean(window.__WORLD__ && window.__WORLD__.backend)`, 15000);
  await new Promise((r) => setTimeout(r, 350));

  const worldDesk = await evaluate(
    cdp,
    sessionId,
    `({
      backend: window.__WORLD__.backend,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    })`
  );
  if (worldDesk.overflow) throw new Error("/world desktop has horizontal overflow.");
  await evaluate(
    cdp,
    sessionId,
    `(() => {
      window.__WORLD__.enter();
      const p = window.__WORLD__.player;
      p.x = -2.2; p.y = 0; p.z = -1.2; p.yaw = 0.65; p.pitch = -0.05;
    })()`
  );
  await new Promise((r) => setTimeout(r, 350));
  await saveScreenshot(cdp, sessionId, "world-street-desktop.png");

  await setViewport(cdp, sessionId, 375, 812);
  await new Promise((r) => setTimeout(r, 250));
  const worldMobileOverflow = await evaluate(cdp, sessionId, `document.documentElement.scrollWidth > window.innerWidth`);
  if (worldMobileOverflow) throw new Error("/world mobile (375px) has horizontal overflow.");

  // 3. 360° 3D Asset Inspector /assets (props & architecture, desktop & mobile)
  await setViewport(cdp, sessionId, 1280, 800);
  await cdp.send("Page.navigate", { url: `${baseUrl}/assets` }, sessionId);
  await waitForCondition(cdp, sessionId, `Boolean(window.__ASSETS__ && window.__ASSETS__.backend && window.__ASSETS__.count >= 12)`, 15000);
  await new Promise((r) => setTimeout(r, 350));
  const assetsDesk = await evaluate(
    cdp,
    sessionId,
    `({
      backend: window.__ASSETS__.backend,
      count: window.__ASSETS__.count,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    })`
  );
  if (assetsDesk.overflow) throw new Error("/assets desktop has horizontal overflow.");
  await saveScreenshot(cdp, sessionId, "assets-desktop.png");

  await setViewport(cdp, sessionId, 375, 812);
  await new Promise((r) => setTimeout(r, 250));
  const assetsMobileOverflow = await evaluate(cdp, sessionId, `document.documentElement.scrollWidth > window.innerWidth`);
  if (assetsMobileOverflow) throw new Error("/assets mobile (375px) has horizontal overflow.");
  await saveScreenshot(cdp, sessionId, "assets-mobile.png");

  // 4. Dedicated Character Lab & Citizens /characters (desktop & mobile)
  await setViewport(cdp, sessionId, 1280, 800);
  await cdp.send("Page.navigate", { url: `${baseUrl}/characters` }, sessionId);
  await waitForCondition(cdp, sessionId, `Boolean(window.__CHARACTERS__ && window.__CHARACTERS__.backend && window.__CHARACTERS__.count >= 12)`, 15000);
  await new Promise((r) => setTimeout(r, 350));
  const charsDesk = await evaluate(
    cdp,
    sessionId,
    `({
      backend: window.__CHARACTERS__.backend,
      count: window.__CHARACTERS__.count,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    })`
  );
  if (charsDesk.overflow) throw new Error("/characters desktop has horizontal overflow.");
  await saveScreenshot(cdp, sessionId, "characters-desktop.png");

  await setViewport(cdp, sessionId, 375, 812);
  await new Promise((r) => setTimeout(r, 250));
  const charsMobileOverflow = await evaluate(cdp, sessionId, `document.documentElement.scrollWidth > window.innerWidth`);
  if (charsMobileOverflow) throw new Error("/characters mobile (375px) has horizontal overflow.");
  await saveScreenshot(cdp, sessionId, "characters-mobile.png");

  if (errors.length > 0) {
    throw new Error(`Browser errors detected: ${errors.join(" | ")}`);
  }
  console.log(`Verified /, /world (${worldDesk.backend}), /assets (${assetsDesk.backend}, ${assetsDesk.count} props), and /characters (${charsDesk.backend}, ${charsDesk.count} citizens) on desktop & mobile with 0 console errors.`);
} catch (err) {
  if (errors.length > 0) console.error("Captured browser errors:", errors.join(" | "));
  throw err;
} finally {
  if (cdpWs) cdpWs.close();
  if (chromeProc) chromeProc.kill("SIGTERM");
  server.close();
}
