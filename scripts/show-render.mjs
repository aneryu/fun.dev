// Deterministic export for the line show (`npm run show:render`). Drives the local render page in
// headless Chrome and pipes raw frames into ffmpeg: MP4s into renders/, or with --sheet a strip
// of stills into test-results/ for a quick look.

import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createStaticServer } from "./dev.mjs";
import { connectCDP, evaluate, startHeadlessChrome, waitForCondition } from "./cdp.mjs";
import { CLIPS } from "../site/show/stage.js";
import { LOOKS } from "../site/show/looks.js";

const repoRoot = resolve(fileURLToPath(new URL("../", import.meta.url)));

const opts = { clip: CLIPS[0].id, actor: null, body: null, duo: null, lang: null, look: "all", aspect: "both", sheet: false, at: null, scale: null, crf: 16 };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === "--sheet") opts.sheet = true;
  else if (arg === "--clip") opts.clip = argv[++i];
  else if (arg === "--look") opts.look = argv[++i];
  else if (arg === "--actor") opts.actor = argv[++i];
  else if (arg === "--body") opts.body = argv[++i];
  else if (arg === "--duo") opts.duo = argv[++i];
  else if (arg === "--lang") opts.lang = argv[++i];
  else if (arg === "--aspect") opts.aspect = argv[++i];
  else if (arg === "--at") opts.at = argv[++i].split(",").map(Number);
  else if (arg === "--scale") opts.scale = Number(argv[++i]);
  else if (arg === "--crf") opts.crf = Number(argv[++i]);
  else {
    console.log(`Usage: npm run show:render -- [--clip id] [--look id|all] [--actor id|all|none] [--body line|slim|shaped] [--duo same|tall-short|thin-round] [--lang zh|en] [--aspect landscape|portrait|both]
       [--sheet [--at 1,3.5,9]] [--scale 0.5] [--crf 16]`);
    process.exit(arg === "--help" || arg === "-h" ? 0 : 1);
  }
}

const clip = CLIPS.find((c) => c.id === opts.clip);
if (!clip) {
  console.error(`Unknown clip "${opts.clip}". Available: ${CLIPS.map((c) => c.id).join(", ")}`);
  process.exit(1);
}
const looks = opts.look === "all" ? LOOKS.map((l) => l.id) : opts.look.split(",");
// Clips with a cast render once per actor; others have a single nameless one.
const cast = (clip.actors || [null]).filter((a) => a !== null);
const actors = cast.length === 0 || opts.actor === "none" ? [null] : !opts.actor || opts.actor === "all" ? cast : opts.actor.split(",");
const aspects = opts.aspect === "both" ? ["landscape", "portrait"] : [opts.aspect];
const scale = opts.scale || (opts.sheet ? 0.5 : 1);

let sink = null;
const server = createStaticServer(resolve(repoRoot, "site"), null, async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!sink.stdin.write(Buffer.concat(chunks))) await once(sink.stdin, "drain");
  res.writeHead(200, { "content-length": "2", connection: "close" }).end("ok");
}, true);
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
  const pageErrors = [];
  cdp.on("Runtime.exceptionThrown", (p) => pageErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || "exception"));

  for (const look of looks) for (const actor of actors) {
    for (const aspect of aspects) {
      const url = `http://127.0.0.1:${port}/__pick/render.html?clip=${clip.id}&look=${look}&aspect=${aspect}&scale=${scale}${actor ? `&actor=${actor}` : ""}${opts.body ? `&body=${opts.body}` : ""}${opts.duo ? `&duo=${opts.duo}` : ""}${opts.lang ? `&lang=${opts.lang}` : ""}`;
      await cdp.send("Page.navigate", { url }, sessionId);
      const ready = await waitForCondition(cdp, sessionId, `document.body && document.body.dataset.ready || ""`, 30000);
      if (ready !== "true") throw new Error(`Render page did not start (${ready}). ${pageErrors.join(" | ")}`);
      const meta = await evaluate(cdp, sessionId, "window.__show.meta");

      const times = opts.sheet
        ? opts.at || [0.12, 0.3, 0.48, 0.58, 0.7, 0.95].map((u) => u * meta.duration)
        : Array.from({ length: meta.totalFrames }, (_, i) => i / meta.fps);
      const outDir = resolve(repoRoot, opts.sheet ? "test-results" : "renders");
      await mkdir(outDir, { recursive: true });
      const name = [meta.clip, meta.actor, meta.body, meta.duo, meta.lang, meta.look, meta.aspect].filter(Boolean).join("-");
      const outPath = resolve(outDir, `show-${name}.${opts.sheet ? "png" : "mp4"}`);
      const input = ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${meta.width}x${meta.height}`, "-r", String(meta.fps), "-i", "pipe:0"];
      const output = opts.sheet
        ? ["-vf", `tile=${times.length}x1:padding=6:color=0x211F17`, "-frames:v", "1", outPath]
        : ["-c:v", "libx264", "-preset", "medium", "-crf", String(opts.crf), "-pix_fmt", "yuv420p", "-movflags", "+faststart", outPath];
      sink = spawn("ffmpeg", [...input, ...output], { stdio: ["pipe", "ignore", "pipe"] });
      let ffmpegErr = "";
      sink.stderr.on("data", (c) => { ffmpegErr += c; });
      const done = new Promise((res, rej) => {
        sink.on("error", rej);
        sink.on("close", (code) => (code === 0 ? res() : rej(new Error(`ffmpeg exited with ${code}: ${ffmpegErr}`))));
      });

      const started = Date.now();
      for (let i = 0; i < times.length; i++) {
        const sent = await evaluate(cdp, sessionId, `window.__show.postFrameAt(${times[i]})`);
        if (sent !== meta.width * meta.height * 4) throw new Error(`Frame ${i} has ${sent} bytes`);
      }
      sink.stdin.end();
      await done;
      if (pageErrors.length) throw new Error(`Page errors: ${pageErrors.join(" | ")}`);
      console.log(`${outPath}  (${times.length} frames, ${meta.width}x${meta.height}, ${((Date.now() - started) / 1000).toFixed(1)}s)`);
    }
  }
} finally {
  try { if (cdpWs && cdpWs.readyState === WebSocket.OPEN) cdpWs.close(); } catch {}
  try { if (chromeProc) chromeProc.kill("SIGKILL"); } catch {}
  server.closeAllConnections();
  server.close();
}
