// Local-only production tools served by the dev server under /__pick and /__renders. Nothing here
// is deployed: the pages live in tools/, outside site/.

import { createReadStream } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(fileURLToPath(new URL("../", import.meta.url)));
const pickRoot = resolve(repoRoot, "tools/pick");
const rendersRoot = resolve(repoRoot, "renders");
const picksRoot = resolve(repoRoot, "picks");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mp4": "video/mp4",
  ".png": "image/png",
};

function inside(root, relative) {
  const file = resolve(root, `./${relative}`);
  return file.startsWith(`${root}/`) ? file : null;
}

async function sendFile(req, res, file) {
  const info = file && (await stat(file).catch(() => null));
  if (!info || !info.isFile()) {
    res.writeHead(404).end("Not found");
    return;
  }
  const headers = { "content-type": MIME[extname(file)] || "application/octet-stream", "cache-control": "no-store", "accept-ranges": "bytes" };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, info.size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
    if (start > end || start >= info.size) {
      res.writeHead(416, { "content-range": `bytes */${info.size}` }).end();
      return;
    }
    res.writeHead(206, { ...headers, "content-range": `bytes ${start}-${end}/${info.size}`, "content-length": end - start + 1 });
    createReadStream(file, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { ...headers, "content-length": info.size });
  createReadStream(file).pipe(res);
}

async function readBody(req, limit = 1 << 20) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error("Body too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

// Returns true when the request was one of the tool routes and has been answered.
export async function handleTools(req, res, url) {
  const path = decodeURIComponent(url.pathname);
  if (path.startsWith("/__renders/")) {
    await sendFile(req, res, inside(rendersRoot, path.slice("/__renders/".length)));
    return true;
  }
  if (path !== "/__pick" && !path.startsWith("/__pick/")) return false;

  const round = url.searchParams.get("round") || "";
  const roundFile = /^[a-z0-9-]+$/.test(round) ? resolve(picksRoot, `${round}.json`) : null;
  if (path === "/__pick/state") {
    const text = roundFile ? await readFile(roundFile, "utf8").catch(() => "{}") : "{}";
    res.writeHead(200, { "content-type": MIME[".json"], "cache-control": "no-store" }).end(text);
    return true;
  }
  if (path === "/__pick/save") {
    if (req.method !== "POST" || !roundFile) {
      res.writeHead(400).end("Bad request");
      return true;
    }
    const pick = JSON.parse(await readBody(req));
    await mkdir(picksRoot, { recursive: true });
    await writeFile(roundFile, `${JSON.stringify({ ...pick, round, savedAt: new Date().toISOString() }, null, 2)}\n`);
    res.writeHead(200, { "content-type": MIME[".json"] }).end('{"ok":true}');
    return true;
  }
  const relative = path === "/__pick" || path === "/__pick/" ? "index.html" : path.slice("/__pick/".length);
  await sendFile(req, res, inside(pickRoot, relative));
  return true;
}
