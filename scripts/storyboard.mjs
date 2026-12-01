// Director Storyboard Contact-Sheet Generator (`npm run storyboard`).
// Renders 10 key timestamps across all 5 shots into a 5x2 grid PNG for rapid visual review.

import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createStaticServer } from "./dev.mjs";
import { connectCDP, evaluate, startHeadlessChrome, waitForCondition } from "./cdp.mjs";
import { VIDEOS } from "../site/videos/index.js";

const repoRoot = resolve(fileURLToPath(new URL("../", import.meta.url)));
const outDir = resolve(repoRoot, "test-results");
const siteRoot = resolve(repoRoot, "site");

const videoId = process.argv[2] || VIDEOS[0].id;
const targetVideo = VIDEOS.find((v) => v.id === videoId) || VIDEOS[0];

// 10 curated timestamps spanning all 5 beats of "Bioluminescent Tide":
// Row 1: Dusk POV Calm (0.5s), Fish Scatter & Rod Tug (2.3s), Colossal Shadow (5.4s), Cyan Surge (7.9s), Mother Whale Breach Apex (10.2s)
// Row 2: Breach Splash Crash (12.6s), 3P Lanterns Ignite (16.8s), Calf Surprise Breach (19.3s), Aerial Twin-Whales Mother Leap (23.8s), Aerial Calf Leap Finale (26.4s)
const TIMESTAMPS = [0.5, 2.3, 5.4, 7.9, 10.2, 12.6, 16.8, 19.3, 23.8, 26.4];

await mkdir(outDir, { recursive: true });
const outPath = resolve(outDir, `storyboard-${targetVideo.id}.png`);

let ffmpeg = null;

const server = createStaticServer(siteRoot, null, async (req, res) => {
  try {
    for await (const chunk of req) {
      if (!ffmpeg.stdin.write(chunk)) {
        await once(ffmpeg.stdin, "drain");
      }
    }
    res.writeHead(200).end("ok");
  } catch (err) {
    res.writeHead(500).end(err.message);
  }
});

await new Promise((res) => server.listen(0, "127.0.0.1", res));
const { port } = server.address();

let chromeProc = null;
let cdpWs = null;

try {
  const browser = await startHeadlessChrome({ width: 640, height: 480 });
  chromeProc = browser.proc;
  const conn = await connectCDP(browser.wsUrl);
  cdpWs = conn.ws;
  const { cdp } = conn;

  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  await cdp.send("Page.enable", {}, sessionId);
  await cdp.send("Runtime.enable", {}, sessionId);

  const studioUrl = `http://127.0.0.1:${port}/studio?video=${encodeURIComponent(targetVideo.id)}&render=1`;
  await cdp.send("Page.navigate", { url: studioUrl }, sessionId);
  const readyState = await waitForCondition(
    cdp,
    sessionId,
    `document.body && document.body.dataset.studioReady ? document.body.dataset.studioReady : ""`,
    30000
  );
  if (readyState !== "true") {
    throw new Error(`Studio failed to initialize WebGPU (state=${readyState})`);
  }

  const meta = await evaluate(cdp, sessionId, "window.__funVideoStudio.meta");
  const tileW = 288;
  const tileH = Math.round((tileW * meta.height) / meta.width);

  ffmpeg = spawn(
    "ffmpeg",
    [
      "-y",
      "-loglevel", "error",
      "-f", "rawvideo",
      "-pix_fmt", "rgba",
      "-s", `${meta.width}x${meta.height}`,
      "-r", "1",
      "-i", "pipe:0",
      "-vf", `scale=${tileW}:${tileH}:flags=lanczos,tile=5x2:padding=8:margin=8:color=0x16140F`,
      "-frames:v", "1",
      "-update", "1",
      outPath,
    ],
    { stdio: ["pipe", "ignore", "pipe"] }
  );

  let stderr = "";
  ffmpeg.stderr.on("data", (c) => {
    stderr += c.toString("utf8");
  });
  const done = new Promise((res, rej) => {
    ffmpeg.on("error", rej);
    ffmpeg.on("close", (code) => {
      if (code === 0) res();
      else rej(new Error(`ffmpeg storyboard failed (${code}):\n${stderr}`));
    });
  });

  for (const sec of TIMESTAMPS) {
    const frame = Math.min(meta.totalFrames - 1, Math.max(0, Math.round(sec * meta.fps)));
    await evaluate(cdp, sessionId, `window.__funVideoStudio.postFrameRGBA(${frame}, false)`);
    console.log(`Captured t=${sec.toFixed(1)}s (frame ${frame})`);
  }

  ffmpeg.stdin.end();
  await done;
  console.log(`Storyboard contact sheet written to ${outPath}`);
} finally {
  try {
    if (cdpWs && cdpWs.readyState === WebSocket.OPEN) cdpWs.close();
  } catch {}
  try {
    if (chromeProc) chromeProc.kill("SIGKILL");
  } catch {}
  server.close();
}
