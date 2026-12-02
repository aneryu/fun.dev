// Static geometry cache: everything that never changes (buildings, ground, props) is drawn once,
// split into 25 m chunks by centroid, uploaded once by the renderer, then only culled and drawn.
// Huge primitives (ground sheet, distant hills) go into an always-drawn "global" chunk.

import { FILL_STRIDE, SEG_STRIDE } from "../show/gfx.js";
import { makeCamera } from "../show/draw.js";
import { WorldDrawing } from "./lighting.js";

export const CHUNK_SIZE = 25;
const GLOBAL_EXTENT = 30;

class Bin {
  constructor(id) {
    this.id = id;
    this.fills = [];
    this.segs = [];
    this.min = [Infinity, Infinity, Infinity];
    this.max = [-Infinity, -Infinity, -Infinity];
  }
  grow(x, y, z, pad = 0) {
    const { min, max } = this;
    if (x - pad < min[0]) min[0] = x - pad;
    if (y - pad < min[1]) min[1] = y - pad;
    if (z - pad < min[2]) min[2] = z - pad;
    if (x + pad > max[0]) max[0] = x + pad;
    if (y + pad > max[1]) max[1] = y + pad;
    if (z + pad > max[2]) max[2] = z + pad;
  }
}

export class StaticLayer {
  // draw(d) must issue only static geometry (d.part === "static").
  constructor(look, draw, { realShadows = true } = {}) {
    const camera = makeCamera({ eye: [0, 10, 10], target: [0, 0, 0], fov: 60, aspect: 1 });
    const d = new WorldDrawing(look, camera, 0, null, { realShadows });
    d.part = "static";
    draw(d);
    this.chunks = split(d);
    this.version = 1;
    this.stats = {
      chunks: this.chunks.length,
      fills: this.chunks.reduce((n, c) => n + c.fillCount, 0),
      segs: this.chunks.reduce((n, c) => n + c.segCount, 0),
    };
  }

  // Chunks the camera can see (frustum + distance), and those that may cast shadows into view.
  select(camera, { maxDist = 140, shadowDist = 45 } = {}) {
    const visible = [];
    const casters = [];
    const eye = camera.eye;
    for (const c of this.chunks) {
      if (c.global) {
        visible.push(c);
        casters.push(c);
        continue;
      }
      const dx = Math.max(c.min[0] - eye[0], 0, eye[0] - c.max[0]);
      const dz = Math.max(c.min[2] - eye[2], 0, eye[2] - c.max[2]);
      const dist = Math.hypot(dx, dz);
      if (dist < shadowDist) casters.push(c);
      if (dist < maxDist && boxInFrustum(camera.viewProj, c.min, c.max)) visible.push(c);
    }
    return { visible, casters };
  }
}

function split(d) {
  const bins = new Map();
  const bin = (key) => {
    let b = bins.get(key);
    if (!b) bins.set(key, (b = new Bin(key)));
    return b;
  };
  const keyAt = (x, z) => `${Math.floor(x / CHUNK_SIZE)},${Math.floor(z / CHUNK_SIZE)}`;

  const f = d.fills.data;
  const triFloats = 3 * FILL_STRIDE;
  for (let o = 0; o < d.fills.length; o += triFloats) {
    let cx = 0;
    let cz = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let v = 0; v < 3; v++) {
      const x = f[o + v * FILL_STRIDE];
      const z = f[o + v * FILL_STRIDE + 2];
      cx += x / 3;
      cz += z / 3;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    const huge = maxX - minX > GLOBAL_EXTENT || maxZ - minZ > GLOBAL_EXTENT;
    const b = bin(huge ? "global" : keyAt(cx, cz));
    for (let i = 0; i < triFloats; i++) b.fills.push(f[o + i]);
    for (let v = 0; v < 3; v++) b.grow(f[o + v * FILL_STRIDE], f[o + v * FILL_STRIDE + 1], f[o + v * FILL_STRIDE + 2]);
  }

  const g = d.segs.data;
  for (let o = 0; o < d.segs.length; o += SEG_STRIDE) {
    const ax = g[o];
    const az = g[o + 2];
    const bx = g[o + 4];
    const bz = g[o + 6];
    const huge = Math.abs(ax - bx) > GLOBAL_EXTENT || Math.abs(az - bz) > GLOBAL_EXTENT;
    const b = bin(huge ? "global" : keyAt((ax + bx) / 2, (az + bz) / 2));
    for (let i = 0; i < SEG_STRIDE; i++) b.segs.push(g[o + i]);
    b.grow(ax, g[o + 1], az, 0.1);
    b.grow(bx, g[o + 5], bz, 0.1);
  }

  return [...bins.values()].map((b) => ({
    id: b.id,
    global: b.id === "global",
    fills: new Float32Array(b.fills),
    fillCount: b.fills.length / FILL_STRIDE,
    segs: new Float32Array(b.segs),
    segCount: b.segs.length / SEG_STRIDE,
    min: b.min,
    max: b.max,
  }));
}

// Conservative AABB-vs-frustum: reject only if all 8 corners are outside the same clip plane.
function boxInFrustum(m, min, max) {
  let outL = 0;
  let outR = 0;
  let outB = 0;
  let outT = 0;
  let outN = 0;
  let outF = 0;
  for (let i = 0; i < 8; i++) {
    const x = i & 1 ? max[0] : min[0];
    const y = i & 2 ? max[1] : min[1];
    const z = i & 4 ? max[2] : min[2];
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
    const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const cz = m[2] * x + m[6] * y + m[10] * z + m[14];
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cx < -cw) outL++;
    if (cx > cw) outR++;
    if (cy < -cw) outB++;
    if (cy > cw) outT++;
    if (cz < 0) outN++;
    if (cz > cw) outF++;
  }
  return !(outL === 8 || outR === 8 || outB === 8 || outT === 8 || outN === 8 || outF === 8);
}
