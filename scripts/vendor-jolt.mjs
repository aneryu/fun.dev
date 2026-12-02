// Copy the Jolt Physics WebAssembly build from node_modules into site/vendor/jolt/ so the site
// stays a plain static deployment (no bundler, no build step on Cloudflare Pages).
// Usage: npm install && npm run vendor:jolt
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const src = resolve(root, "node_modules/jolt-physics");
const out = resolve(root, "site/vendor/jolt");
const { version } = JSON.parse(await readFile(resolve(src, "package.json"), "utf8"));
await mkdir(out, { recursive: true });
for (const [from, to] of [
  ["dist/jolt-physics.wasm.js", "jolt-physics.wasm.js"],
  ["dist/jolt-physics.wasm.wasm", "jolt-physics.wasm.wasm"],
  ["LICENSE", "LICENSE"],
]) {
  await copyFile(resolve(src, from), resolve(out, to));
}
console.log(`vendored jolt-physics ${version} → site/vendor/jolt/`);
