// World-only Drawing extension: time-of-day environment, point lights and emissive fills.
// Emissive fills are encoded by adding 2.0 to each colour channel (colours are otherwise 0..1),
// so the shared fill vertex layout from site/show/gfx.js stays unchanged.

import { Drawing } from "../show/draw.js";
import { SEG_STRIDE } from "../show/gfx.js";
import { lookAt, multiply } from "../show/math.js";
import { invertMat4 } from "./palette.js";

export const MAX_LIGHTS = 16;
export const SHADOW_EXTENT = 30;

export class WorldDrawing extends Drawing {
  constructor(look, camera, time, env, { realShadows = true, shadowSize = 2048 } = {}) {
    super(look, camera, time);
    this.shadowSize = shadowSize;
    this.env = env;
    this.realShadows = realShadows;
    this.lights = [];
  }

  // Glowing colour when `level` > 0 (windows, bulbs, headlights); plain colour otherwise.
  glow(color, level = 1) {
    if (level <= 0.01) return color;
    return color.map((c) => 2 + c * level);
  }

  // Soft glow around a bright bulb: stacked round emissive dots (zero-length capsules) whose
  // alphas add up to a falloff. Widths are in stroke units, so the halo scales with distance.
  halo(pos, color, size = 1, level = 1) {
    if (level <= 0.01) return;
    const g = this.segs;
    const layers = [[110, 0.045], [70, 0.06], [40, 0.09], [18, 0.2]];
    g.reserve(layers.length * SEG_STRIDE);
    for (const [w, a] of layers) {
      const o = g.length;
      g.data.set(pos, o);
      g.data[o + 3] = w * size;
      g.data.set(pos, o + 4);
      g.data[o + 7] = w * size;
      g.data[o + 8] = 2 + color[0];
      g.data[o + 9] = 2 + color[1];
      g.data[o + 10] = 2 + color[2];
      g.data[o + 11] = a * level;
      g.length += SEG_STRIDE;
    }
  }

  light(pos, color, radius = 8, intensity = 1) {
    if (intensity <= 0.01) return;
    this.lights.push({ pos, color, radius, intensity });
  }

  // Real shadow maps replace the drawn hatch shadows on the WebGPU path.
  groundHatch(...args) {
    if (this.realShadows) return;
    super.groundHatch(...args);
  }

  frame() {
    const base = super.frame();
    const eye = this.camera.eye;
    // Keep the nearest lights when over budget.
    const lights = this.lights
      .map((l) => ({ ...l, d: Math.hypot(l.pos[0] - eye[0], l.pos[1] - eye[1], l.pos[2] - eye[2]) - l.radius }))
      .sort((a, b) => a.d - b.d)
      .slice(0, MAX_LIGHTS);
    return {
      ...base,
      env: this.env,
      lights,
      invViewProj: invertMat4(this.camera.viewProj),
      lightViewProj: shadowMatrix(this.env.keyDir, this.camera, this.shadowSize),
    };
  }
}

// WebGPU-style orthographic projection (depth 0..1), right-handed view looking down -z.
function ortho(l, r, b, t, n, f) {
  const m = new Float32Array(16);
  m[0] = 2 / (r - l);
  m[5] = 2 / (t - b);
  m[10] = -1 / (f - n);
  m[12] = -(r + l) / (r - l);
  m[13] = -(t + b) / (t - b);
  m[14] = -n / (f - n);
  m[15] = 1;
  return m;
}

// Orthographic sun/moon shadow box centred a little ahead of the camera, snapped to whole
// shadow texels so edges don't shimmer while walking.
export function shadowMatrix(dir, camera, size = 2048) {
  const e = SHADOW_EXTENT;
  const f = camera ? camera.forward : [0, 0, -1];
  const c = camera ? [camera.eye[0] + f[0] * e * 0.45, 0, camera.eye[2] + f[2] * e * 0.45] : [0, 0, -4];
  const dist = 80;
  const up = Math.abs(dir[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0];
  const d = [dir[0], Math.max(dir[1], 0.08), dir[2]];
  const view0 = lookAt([d[0] * dist, d[1] * dist, d[2] * dist], [0, 0, 0], up);
  // Snap the centre in light space.
  const texel = (2 * e) / size;
  const lx = view0[0] * c[0] + view0[4] * c[1] + view0[8] * c[2];
  const ly = view0[1] * c[0] + view0[5] * c[1] + view0[9] * c[2];
  const sx = Math.round(lx / texel) * texel;
  const sy = Math.round(ly / texel) * texel;
  return multiply(ortho(sx - e, sx + e, sy - e, sy + e, dist - 60, dist + 60), view0);
}

// Frames from plain Drawings (homepage, /assets, /characters) carry no time of day: render them
// in a flat "studio" light on paper, matching the original unlit look.
const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
export function withEnvironment(frame) {
  if (frame.env) return frame;
  const sun = [0.45, 0.76, 0.46].map((v) => v / Math.hypot(0.45, 0.76, 0.46));
  return {
    ...frame,
    studio: true,
    lights: [],
    invViewProj: IDENTITY,
    lightViewProj: IDENTITY,
    env: {
      zenith: frame.paper,
      horizon: frame.paper,
      ambSky: [1.04, 1.04, 1.03],
      ambGround: [0.9, 0.91, 0.93],
      ink: [0.169, 0.149, 0.125],
      sunDir: sun,
      sunVisible: 0,
      sunColor: [1, 1, 1],
      moonDir: sun,
      moonVisible: 0,
      keyDir: sun,
      keyColor: [0, 0, 0],
      night: 0,
      lamps: 0,
    },
  };
}
