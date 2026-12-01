import { mkdir, stat, unlink, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createStaticServer } from "./dev.mjs";
import { connectCDP, evaluate, startHeadlessChrome, waitForCondition } from "./cdp.mjs";
import { VIDEOS } from "../site/videos/index.js";
import { encodeWavPCM16 } from "../site/video/audio.js";

const repoRoot = resolve(fileURLToPath(new URL("../", import.meta.url)));

function parseArgs(argv) {
  const opts = {
    video: VIDEOS[0].id,
    out: null,
    width: null,
    height: null,
    fps: null,
    duration: null,
    seed: null,
    crf: 18,
    cpu: false,
    noAudio: false,
    list: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--list" || arg === "-l") opts.list = true;
    else if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--cpu") opts.cpu = true;
    else if (arg === "--no-audio") opts.noAudio = true;
    else if (arg === "--video" || arg === "-v") opts.video = argv[++i];
    else if (arg === "--out" || arg === "-o") opts.out = argv[++i];
    else if (arg === "--width") opts.width = Number(argv[++i]);
    else if (arg === "--height") opts.height = Number(argv[++i]);
    else if (arg === "--fps") opts.fps = Number(argv[++i]);
    else if (arg === "--duration") opts.duration = Number(argv[++i]);
    else if (arg === "--seed") opts.seed = Number(argv[++i]);
    else if (arg === "--crf") opts.crf = Number(argv[++i]);
    else if (!arg.startsWith("-")) opts.video = arg;
  }
  return opts;
}

function printHelp() {
  console.log(`Usage: npm run render -- [options]

Options:
  --video <id>       Video module id (default: ${VIDEOS[0].id})
  --list             List available videos and exit
  --out <path>       Output MP4 path (default: renders/<id>.mp4)
  --width <px>       Override video width
  --height <px>      Override video height
  --fps <n>          Override frame rate
  --duration <sec>   Override duration in seconds
  --seed <n>         Override deterministic seed
  --crf <n>          FFmpeg H.264 CRF quality (default: 18, lower is higher quality)
  --no-audio         Skip procedural audio synthesis & muxing
  --cpu              Force SwiftShader software WebGPU adapter
`);
}

const opts = parseArgs(process.argv.slice(2));

if (opts.help) {
  printHelp();
  process.exit(0);
}

if (opts.list) {
  for (const v of VIDEOS) {
    const title = typeof v.title === "string" ? v.title : v.title.en;
    const audioTag = typeof v.audio?.synthesize === "function" ? " +audio" : "";
    console.log(`${v.id.padEnd(18)} [${v.mode.padEnd(6)}${audioTag}] ${v.width}x${v.height} @ ${v.fps}fps, ${v.duration}s — ${title}`);
  }
  process.exit(0);
}

const targetVideo = VIDEOS.find((v) => v.id === opts.video);
if (!targetVideo) {
  console.error(`Unknown video "${opts.video}". Available: ${VIDEOS.map((v) => v.id).join(", ")}`);
  process.exit(1);
}

const outPath = resolve(repoRoot, opts.out || `renders/${targetVideo.id}.mp4`);
await mkdir(dirname(outPath), { recursive: true });
const siteRoot = resolve(repoRoot, "site");

let chromeProc = null;
let cdpWs = null;
let ffmpegProc = null;
let tempWavPath = null;

const server = createStaticServer(siteRoot, null, async (req, res) => {
  try {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(chunk);
    }
    const frameBuf = Buffer.concat(chunks);
    if (!ffmpegProc.stdin.write(frameBuf)) {
      await once(ffmpegProc.stdin, "drain");
    }
    res.writeHead(200, { "content-length": "2", connection: "close" }).end("ok");
  } catch (err) {
    console.error("\nFrame post handler error:", err);
    if (!res.headersSent) res.writeHead(500, { connection: "close" });
    res.end(err.message);
  }
});
server.keepAliveTimeout = 60_000;
server.headersTimeout = 65_000;
server.maxRequestsPerSocket = 0;
await new Promise((res) => server.listen(0, "127.0.0.1", res));
const { port } = server.address();

const studioUrl = new URL(`http://127.0.0.1:${port}/studio`);
studioUrl.searchParams.set("video", targetVideo.id);
studioUrl.searchParams.set("render", "1");
for (const key of ["width", "height", "fps", "duration", "seed"]) {
  if (Number.isFinite(opts[key]) && opts[key] > 0) {
    studioUrl.searchParams.set(key, String(opts[key]));
  }
}

try {
  const browser = await startHeadlessChrome({ width: 640, height: 480, cpu: opts.cpu });
  chromeProc = browser.proc;
  const conn = await connectCDP(browser.wsUrl);
  cdpWs = conn.ws;
  const { cdp } = conn;

  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  await cdp.send("Page.enable", {}, sessionId);
  await cdp.send("Runtime.enable", {}, sessionId);

  const pageErrors = [];
  cdp.on("Runtime.exceptionThrown", (params) => {
    const msg = params.exceptionDetails?.exception?.description || params.exceptionDetails?.text || "Runtime exception";
    pageErrors.push(msg);
  });

  await cdp.send("Page.navigate", { url: studioUrl.toString() }, sessionId);
  const readyState = await waitForCondition(
    cdp,
    sessionId,
    `document.body && document.body.dataset.studioReady ? document.body.dataset.studioReady : ""`,
    30000
  );

  if (readyState !== "true") {
    throw new Error(`Studio failed to initialize WebGPU (state=${readyState}). Errors: ${pageErrors.join(" | ")}`);
  }

  const meta = await evaluate(cdp, sessionId, "window.__funVideoStudio.meta");
  if (!meta) {
    throw new Error("Could not read video metadata from studio page.");
  }

  // Synthesize synchronized stereo WAV track if video defines an audio synthesizer
  if (!opts.noAudio && typeof targetVideo.audio?.synthesize === "function") {
    const sampleRate = targetVideo.audio.sampleRate || 44100;
    const pcm = targetVideo.audio.synthesize(meta.duration, sampleRate);
    const wavBytes = encodeWavPCM16(pcm);
    tempWavPath = `${outPath}.tmp.wav`;
    await writeFile(tempWavPath, wavBytes);
  }

  console.log(
    `Rendering "${meta.id}" (${meta.width}x${meta.height} @ ${meta.fps} fps, ${meta.totalFrames} frames${tempWavPath ? ", stereo audio" : ""}) -> ${outPath}`
  );

  const ffmpegArgs = [
    "-y",
    "-loglevel", "error",
    "-f", "rawvideo",
    "-pix_fmt", "rgba",
    "-s", `${meta.width}x${meta.height}`,
    "-r", String(meta.fps),
    "-i", "pipe:0",
  ];

  if (tempWavPath) {
    ffmpegArgs.push("-i", tempWavPath);
  }

  ffmpegArgs.push(
    "-c:v", "libx264",
    "-preset", "medium",
    "-crf", String(opts.crf),
    "-pix_fmt", "yuv420p"
  );

  if (tempWavPath) {
    ffmpegArgs.push("-c:a", "aac", "-b:a", "192k", "-shortest");
  }

  ffmpegArgs.push("-movflags", "+faststart", outPath);

  ffmpegProc = spawn("ffmpeg", ffmpegArgs, { stdio: ["pipe", "ignore", "pipe"] });
  let ffmpegStderr = "";
  ffmpegProc.stderr.on("data", (chunk) => {
    ffmpegStderr += chunk.toString("utf8");
  });

  const ffmpegExit = new Promise((resolveExit, rejectExit) => {
    ffmpegProc.on("error", rejectExit);
    ffmpegProc.on("close", (code) => {
      if (code === 0) resolveExit();
      else rejectExit(new Error(`ffmpeg exited with code ${code}:\n${ffmpegStderr}`));
    });
  });

  const expectedBytes = meta.width * meta.height * 4;
  const startTime = Date.now();

  for (let frame = 0; frame < meta.totalFrames; frame++) {
    const sentBytes = await evaluate(
      cdp,
      sessionId,
      `window.__funVideoStudio.postFrameRGBA(${frame}, false)`
    );
    if (sentBytes !== expectedBytes) {
      throw new Error(`Frame ${frame} size mismatch: expected ${expectedBytes} bytes, got ${sentBytes}`);
    }

    if ((frame + 1) % Math.max(1, Math.floor(meta.fps / 2)) === 0 || frame + 1 === meta.totalFrames) {
      const pct = Math.round(((frame + 1) / meta.totalFrames) * 100);
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      process.stdout.write(`\r  [${frame + 1}/${meta.totalFrames}] ${pct}% (${elapsed}s)`);
    }
  }

  process.stdout.write("\n");
  ffmpegProc.stdin.end();
  await ffmpegExit;

  if (pageErrors.length > 0) {
    throw new Error(`Page errors occurred during render:\n${pageErrors.join("\n")}`);
  }

  const outInfo = await stat(outPath);
  const totalSec = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`Done in ${totalSec}s — ${(outInfo.size / 1024).toFixed(1)} KB written to ${outPath}`);
} finally {
  if (tempWavPath) {
    await unlink(tempWavPath).catch(() => {});
  }
  try {
    if (cdpWs && cdpWs.readyState === WebSocket.OPEN) cdpWs.close();
  } catch {}
  try {
    if (chromeProc) chromeProc.kill("SIGKILL");
  } catch {}
  server.close();
}
