import { accessSync, constants } from "node:fs";
import { spawn } from "node:child_process";

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);

export function findChromeExecutable() {
  for (const candidate of CHROME_CANDIDATES) {
    try {
      accessSync(candidate, constants.X_OK);
      return candidate;
    } catch {
      // Try next path
    }
  }
  throw new Error(
    `Could not find Chrome/Chromium executable. Set CHROME_PATH or install Google Chrome. Checked:\n${CHROME_CANDIDATES.join("\n")}`
  );
}

export function startHeadlessChrome({ width = 1280, height = 800, cpu = false } = {}) {
  const chromePath = findChromeExecutable();
  const isMac = process.platform === "darwin";
  const args = [
    "--headless=new",
    "--remote-debugging-port=0",
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--enable-unsafe-webgpu",
    `--window-size=${width},${height}`,
  ];

  // CHROME_HW=1 asks for the real GPU through Vulkan (needs a Chrome build that supports it, set
  // with CHROME_PATH); otherwise Linux and --cpu runs use the SwiftShader software adapter.
  if (process.env.CHROME_HW === "1" && !cpu) {
    args.push("--enable-features=Vulkan,VulkanFromANGLE", "--use-angle=vulkan", "--ignore-gpu-blocklist");
  } else if (cpu || !isMac) {
    args.push(
      "--enable-features=Vulkan",
      "--use-vulkan=swiftshader",
      "--use-webgpu-adapter=swiftshader"
    );
  }

  args.push("about:blank");

  return new Promise((resolvePromise, rejectPromise) => {
    const proc = spawn(chromePath, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    const timer = setTimeout(() => {
      proc.kill("SIGKILL");
      rejectPromise(new Error(`Timed out waiting for Chrome DevTools endpoint.\n${stderr}`));
    }, 15000);

    const onData = (chunk) => {
      stderr += chunk.toString("utf8");
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        proc.stderr.off("data", onData);
        resolvePromise({ proc, wsUrl: match[1], chromePath });
      }
    };

    proc.stderr.on("data", onData);
    proc.on("error", (err) => {
      clearTimeout(timer);
      rejectPromise(err);
    });
    proc.on("exit", (code) => {
      if (code !== null && !stderr.includes("DevTools listening on")) {
        clearTimeout(timer);
        rejectPromise(new Error(`Chrome exited early with code ${code}.\n${stderr}`));
      }
    });
  });
}

export class CDPSession {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();

    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: res, reject: rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
        else res(msg.result);
        return;
      }
      if (msg.method) {
        const list = this.listeners.get(msg.method) || [];
        for (const fn of list) fn(msg.params, msg.sessionId);
      }
    });
  }

  send(method, params = {}, sessionId = undefined) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((res, rej) => {
      this.pending.set(id, { resolve: res, reject: rej });
      this.ws.send(JSON.stringify(payload));
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
}

export async function connectCDP(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", (e) => reject(new Error(`CDP WebSocket error: ${e.message || "connection failed"}`)), {
      once: true,
    });
  });
  return { ws, cdp: new CDPSession(ws) };
}

export async function evaluate(cdp, sessionId, expression) {
  const res = await cdp.send(
    "Runtime.evaluate",
    { expression, returnByValue: true, awaitPromise: true },
    sessionId
  );
  if (res.exceptionDetails) {
    const desc =
      res.exceptionDetails.exception?.description ||
      res.exceptionDetails.text ||
      JSON.stringify(res.exceptionDetails);
    throw new Error(`Page evaluation error: ${desc}`);
  }
  return res.result?.value;
}

export async function waitForCondition(cdp, sessionId, expression, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await evaluate(cdp, sessionId, expression);
    if (val) return val;
    await new Promise((r) => setTimeout(r, 60));
  }
  throw new Error(`Timed out waiting for condition: ${expression}`);
}
