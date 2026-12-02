// CPU frame-build benchmark for /world (Node): full redraw (old path) vs cached static layer +
// dynamic-only redraw (current path). GPU time is not measured here.
// Usage: node scripts/world-bench.mjs [frames]
import { performance } from "node:perf_hooks";
import { makeCamera } from "../site/show/draw.js";
import { WORLD_LOOK } from "../site/world/palette.js";
import { WorldDrawing } from "../site/world/lighting.js";
import { StaticLayer } from "../site/world/static-layer.js";
import { drawWorld } from "../site/world/zones/index.js";
import { drawNpcs } from "../site/world/npcs.js";
import { skyAt } from "../site/world/clock.js";

const frames = Number(process.argv[2] || 120);
const state = { homeDoorOpen: true, homeDoorAnim: 1, sculptureAngle: 0, sculptureBoost: 0 };
const player = { x: 0, y: 0, z: 0.8, yaw: 1.35, pitch: 0 };
const cam = makeCamera({ eye: [-3.5, 1.58, 0.8], target: [-2.5, 1.58, 1.0], fov: 62, aspect: 16 / 9 });
const env = skyAt(20.5);

function full(t) {
  const d = new WorldDrawing(WORLD_LOOK, cam, t, env);
  drawWorld(d, t, state, player);
  drawNpcs(d, t, player, null);
  return d.frame();
}

const t0 = performance.now();
const layer = new StaticLayer(WORLD_LOOK, (d) => drawWorld(d, 0, state, null));
const buildMs = performance.now() - t0;

function cached(t) {
  const d = new WorldDrawing(WORLD_LOOK, cam, t, env);
  d.part = "dynamic";
  drawWorld(d, t, state, player);
  drawNpcs(d, t, player, null);
  const f = d.frame();
  f.static = layer.select(cam);
  return f;
}

function bench(fn) {
  for (let i = 0; i < 10; i++) fn(i / 60);
  const s = performance.now();
  let last;
  for (let i = 0; i < frames; i++) last = fn(i / 60);
  return { ms: (performance.now() - s) / frames, fills: last.fillCount, segs: last.segCount };
}

const a = bench(full);
const b = bench(cached);
const sel = layer.select(cam);
const fmt = (x) => x.toFixed(2);
console.log(`static layer: ${layer.stats.chunks} chunks, ${layer.stats.fills} fill verts, ${layer.stats.segs} segs, built in ${fmt(buildMs)} ms`);
console.log(`visible: ${sel.visible.length} chunks, shadow casters: ${sel.casters.length}`);
console.log(`full redraw   : ${fmt(a.ms)} ms/frame (${a.fills} fill verts, ${a.segs} segs per frame)`);
console.log(`cached+dynamic: ${fmt(b.ms)} ms/frame (${b.fills} fill verts, ${b.segs} segs per frame)`);
console.log(`speed-up: ${fmt(a.ms / b.ms)}×`);
