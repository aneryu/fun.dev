import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createStaticServer } from "./dev.mjs";
import { connectCDP, evaluate, startHeadlessChrome, waitForCondition } from "./cdp.mjs";
import { VIDEOS } from "../site/videos/index.js";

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

  const errors = [];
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

  // 1. Homepage desktop & mobile
  await setViewport(cdp, sessionId, 1280, 800);
  await cdp.send("Page.navigate", { url: `${baseUrl}/` }, sessionId);
  await waitForCondition(cdp, sessionId, `document.readyState === "complete" && !!document.querySelector(".poster-svg")`);
  const homeDesktop = await evaluate(
    cdp,
    sessionId,
    `({
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      hasStudioLink: !!document.querySelector('a[href^="/studio"]'),
      hasDuckSvg: !!document.querySelector('.poster-svg'),
    })`
  );
  if (homeDesktop.overflow) throw new Error("Homepage desktop has horizontal overflow.");
  // /studio is hidden for now: the page still works but the homepage must not link to it.
  if (homeDesktop.hasStudioLink || !homeDesktop.hasDuckSvg) {
    throw new Error(`Homepage has unexpected elements: ${JSON.stringify(homeDesktop)}`);
  }
  await saveScreenshot(cdp, sessionId, "home-desktop.png");

  await setViewport(cdp, sessionId, 375, 812);
  const homeMobileOverflow = await evaluate(
    cdp,
    sessionId,
    `document.documentElement.scrollWidth > window.innerWidth`
  );
  if (homeMobileOverflow) throw new Error("Homepage mobile (375px) has horizontal overflow.");
  await saveScreenshot(cdp, sessionId, "home-mobile.png");

  // 2. Studio desktop — verify every starter video renders non-blank animated frames
  await setViewport(cdp, sessionId, 1280, 800);
  await cdp.send("Page.navigate", { url: `${baseUrl}/studio?paused=1` }, sessionId);
  const readyState = await waitForCondition(
    cdp,
    sessionId,
    `document.body && document.body.dataset.studioReady ? document.body.dataset.studioReady : ""`,
    30000
  );
  if (readyState !== "true") {
    throw new Error(`Studio WebGPU did not become ready (state=${readyState}). Errors: ${errors.join(" | ")}`);
  }

  for (const video of VIDEOS) {
    await evaluate(cdp, sessionId, `window.__funVideoStudio.selectVideoById(${JSON.stringify(video.id)})`);
    const statsA = await evaluate(cdp, sessionId, `window.__funVideoStudio.sampleFrameStats(15)`);
    const statsB = await evaluate(cdp, sessionId, `window.__funVideoStudio.sampleFrameStats(120)`);
    if (statsA.contrast < 30 || statsB.contrast < 30) {
      throw new Error(`Video "${video.id}" rendered low-contrast/blank frame: ${JSON.stringify({ statsA, statsB })}`);
    }
    const delta =
      Math.abs(statsA.meanR - statsB.meanR) +
      Math.abs(statsA.meanG - statsB.meanG) +
      Math.abs(statsA.meanB - statsB.meanB);
    if (delta < 0.05) {
      throw new Error(`Video "${video.id}" appears static between frames: ${JSON.stringify({ statsA, statsB })}`);
    }
    await evaluate(cdp, sessionId, `window.__funVideoStudio.sampleFrameStats(15)`);
    await saveScreenshot(cdp, sessionId, `studio-${video.id}.png`);
    console.log(
      `Verified video "${video.id}" (${statsA.width}x${statsA.height}): contrast=${statsA.contrast.toFixed(1)}, motionDelta=${delta.toFixed(2)}`
    );
  }

  const studioDesktopOverflow = await evaluate(
    cdp,
    sessionId,
    `document.documentElement.scrollWidth > window.innerWidth`
  );
  if (studioDesktopOverflow) throw new Error("Studio desktop has horizontal overflow.");

  // 3. Studio mobile (375px)
  await setViewport(cdp, sessionId, 375, 812);
  const studioMobileOverflow = await evaluate(
    cdp,
    sessionId,
    `document.documentElement.scrollWidth > window.innerWidth`
  );
  if (studioMobileOverflow) throw new Error("Studio mobile (375px) has horizontal overflow.");
  await saveScreenshot(cdp, sessionId, "studio-mobile.png");

  // 4. Android Chrome WebGL2 fallback path (Pixel 412x915 viewport + Android UA emulation)
  await setViewport(cdp, sessionId, 412, 915);
  await cdp.send(
    "Emulation.setUserAgentOverride",
    { userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" },
    sessionId
  );
  await cdp.send("Page.navigate", { url: `${baseUrl}/studio?paused=1&backend=webgl2` }, sessionId);
  const glReady = await waitForCondition(
    cdp,
    sessionId,
    `document.body && document.body.dataset.studioReady ? document.body.dataset.studioReady : ""`,
    30000
  );
  if (glReady !== "true") {
    throw new Error(`Android WebGL2 fallback did not become ready (state=${glReady}). Errors: ${errors.join(" | ")}`);
  }
  const glBackend = await evaluate(cdp, sessionId, `document.body.dataset.studioBackend`);
  if (glBackend !== "webgl2") {
    throw new Error(`Expected webgl2 backend, got: ${glBackend}`);
  }
  const glStatsA = await evaluate(cdp, sessionId, `window.__funVideoStudio.sampleFrameStats(15)`);
  const glStatsB = await evaluate(cdp, sessionId, `window.__funVideoStudio.sampleFrameStats(120)`);
  if (glStatsA.contrast < 30 || glStatsB.contrast < 30) {
    throw new Error(`WebGL2 fallback rendered low-contrast frame: ${JSON.stringify({ glStatsA, glStatsB })}`);
  }
  await evaluate(cdp, sessionId, `window.__funVideoStudio.sampleFrameStats(15)`);
  const androidOverflow = await evaluate(
    cdp,
    sessionId,
    `document.documentElement.scrollWidth > window.innerWidth`
  );
  if (androidOverflow) throw new Error("Android Chrome (412px) layout has horizontal overflow.");
  await saveScreenshot(cdp, sessionId, "studio-android-webgl2.png");
  console.log(`Verified Android Chrome WebGL2 fallback (${glStatsA.width}x${glStatsA.height}): contrast=${glStatsA.contrast.toFixed(1)}`);

  if (errors.length > 0) {
    throw new Error(`Browser errors detected during verification:\n${errors.join("\n")}`);
  }

  console.log("Headless browser verification passed! Screenshots written to test-results/.");
} finally {
  try {
    if (cdpWs && cdpWs.readyState === WebSocket.OPEN) cdpWs.close();
  } catch {}
  try {
    if (chromeProc) chromeProc.kill("SIGKILL");
  } catch {}
  server.close();
}
