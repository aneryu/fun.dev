// A Drawing collects one frame: ink strokes (3D polylines) and flat fills. Fills hide what is
// behind them; strokes get the look's hand (wobble, boil, pressure, taper, overshoot) applied here,
// on the CPU, so every look is just a set of numbers.

import {
  TAU, add, addScaled, clamp, cross, distance, hash, lerp, lookAt, mix, multiply, noise, normalize,
  perspective, scale, smoothstep, sub,
} from "./math.js";
import { FILL_STRIDE, SEG_STRIDE } from "./gfx.js";

const UP = [0, 1, 0];

export function makeCamera({ eye, target, fov, aspect }) {
  const forward = normalize(sub(target, eye));
  const right = normalize(cross(forward, UP));
  const up = cross(right, forward);
  const viewProj = multiply(perspective((fov * Math.PI) / 180, aspect, 0.1, 200), lookAt(eye, target));
  return { eye, target, fov, aspect, forward, right, up, viewProj };
}

class FloatList {
  constructor(initial) {
    this.data = new Float32Array(initial);
    this.length = 0;
  }
  reserve(extra) {
    if (this.length + extra <= this.data.length) return;
    const next = new Float32Array(Math.max(this.data.length * 2, this.length + extra));
    next.set(this.data.subarray(0, this.length));
    this.data = next;
  }
}

export class Drawing {
  constructor(look, camera, time = 0) {
    this.look = look;
    this.camera = camera;
    this.time = time;
    this.fills = new FloatList(6 * 1024);
    this.segs = new FloatList(12 * 4096);
    this.strokeIndex = 0;
    this.boilFrame = look.boilFps > 0 ? Math.floor(time * look.boilFps) : 0;
  }

  // ---- fills ---------------------------------------------------------------------------------

  tri(a, b, c, color = this.look.paper) {
    const f = this.fills;
    f.reserve(3 * FILL_STRIDE);
    for (const p of [a, b, c]) {
      f.data.set(p, f.length);
      f.data.set(color, f.length + 3);
      f.length += FILL_STRIDE;
    }
  }

  quad(a, b, c, d, color) {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }

  // Convex polygon as a fan.
  poly(pts, color) {
    for (let i = 1; i < pts.length - 1; i++) this.tri(pts[0], pts[i], pts[i + 1], color);
  }

  // ---- strokes -------------------------------------------------------------------------------

  line(a, b, opts) {
    this.stroke([a, b], opts);
  }

  // opts: width, color, alpha, wobble (multipliers on the look), overshoot (bool), taper (multiplier).
  stroke(points, opts = {}) {
    const look = this.look;
    const seed = this.strokeIndex++;
    if (points.length < 2) return;

    let pts = points;
    const over = opts.overshoot ? look.overshoot : 0;
    if (over > 0) {
      const n = pts.length;
      const d0 = normalize(sub(pts[0], pts[1]));
      const d1 = normalize(sub(pts[n - 1], pts[n - 2]));
      pts = pts.slice();
      pts[0] = addScaled(pts[0], d0, over * (0.3 + 0.7 * hash(seed, 11)));
      pts[n - 1] = addScaled(pts[n - 1], d1, over * (0.3 + 0.7 * hash(seed, 12)));
    }

    // Resample so long straight runs can bend.
    const dense = [pts[0]];
    const arc = [0];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const len = distance(pts[i - 1], pts[i]);
      const steps = Math.max(1, Math.ceil(len / look.segLen));
      for (let k = 1; k <= steps; k++) {
        dense.push(mix(pts[i - 1], pts[i], k / steps));
        arc.push(total + (len * k) / steps);
      }
      total += len;
    }
    if (total < 1e-6) return;

    const wobbleMul = opts.wobble ?? 1;
    const wobble = look.wobble * wobbleMul;
    const boil = look.boil * wobbleMul;
    const baseWidth = look.width * (opts.width ?? 1);
    const taper = clamp(look.taper * (opts.taper ?? 1), 0, 1);
    const pin = Math.min(0.14, total * 0.5);
    const taperLen = Math.min(0.22, total * 0.45);
    const color = opts.color || look.ink;
    const alpha = opts.alpha ?? 1;
    const phase = hash(seed, 3) * 100;

    const n = dense.length;
    const out = new Array(n);
    const widths = new Array(n);
    for (let i = 0; i < n; i++) {
      const s = arc[i];
      const edge = Math.min(s, total - s);
      let p = dense[i];
      if (wobble > 0 || boil > 0) {
        const env = smoothstep(0, pin, edge);
        const q = s * look.wobbleFreq + phase;
        p = [
          p[0] + env * (wobble * noise(q, seed * 3) + boil * noise(q * 1.3, seed * 3 + this.boilFrame * 977)),
          p[1] + env * (wobble * noise(q, seed * 3 + 1) + boil * noise(q * 1.3, seed * 3 + 1 + this.boilFrame * 977)),
          p[2] + env * (wobble * noise(q, seed * 3 + 2) + boil * noise(q * 1.3, seed * 3 + 2 + this.boilFrame * 977)),
        ];
      }
      out[i] = p;
      let w = baseWidth * (1 + look.pressure * noise(s * 1.9 + phase, seed + 5000));
      if (taper > 0) w *= lerp(1, 0.3 + 0.7 * smoothstep(0, taperLen, edge), taper);
      widths[i] = w;
    }

    const g = this.segs;
    g.reserve((n - 1) * SEG_STRIDE);
    for (let i = 0; i < n - 1; i++) {
      const o = g.length;
      const a = out[i];
      const b = out[i + 1];
      g.data[o] = a[0]; g.data[o + 1] = a[1]; g.data[o + 2] = a[2]; g.data[o + 3] = widths[i];
      g.data[o + 4] = b[0]; g.data[o + 5] = b[1]; g.data[o + 6] = b[2]; g.data[o + 7] = widths[i + 1];
      g.data[o + 8] = color[0]; g.data[o + 9] = color[1]; g.data[o + 10] = color[2]; g.data[o + 11] = alpha;
      g.length += SEG_STRIDE;
    }
  }

  // Outline of a flat polygon, one stroke per edge so corners can overshoot like a pencil sketch.
  outline(pts, opts = {}) {
    for (let i = 0; i < pts.length; i++) this.line(pts[i], pts[(i + 1) % pts.length], { overshoot: true, ...opts });
  }

  // ---- solids --------------------------------------------------------------------------------

  // Box standing on `at` (centre of its base), turned by yaw about the vertical axis.
  box({ at, size, yaw = 0, fill = this.look.paper, edges = true }, opts = {}) {
    const [w, h, d] = size;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const corner = (x, y, z) => [at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c];
    const hw = w / 2;
    const hd = d / 2;
    const v = [
      corner(-hw, 0, -hd), corner(hw, 0, -hd), corner(hw, 0, hd), corner(-hw, 0, hd),
      corner(-hw, h, -hd), corner(hw, h, -hd), corner(hw, h, hd), corner(-hw, h, hd),
    ];
    if (fill) {
      for (const [a, b, cc, dd] of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) {
        this.quad(v[a], v[b], v[cc], v[dd], fill);
      }
    }
    if (edges) {
      for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) {
        this.line(v[a], v[b], { overshoot: true, ...opts });
      }
    }
    return v;
  }

  // Circle in 3D: `u` and `v` are perpendicular unit vectors spanning its plane.
  ringPoints(center, r, u, v, segments = 28) {
    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * TAU;
      pts.push(add(center, add(scale(u, Math.cos(a) * r), scale(v, Math.sin(a) * r))));
    }
    return pts;
  }

  // Cylinder or cone frustum from p0 (radius r0) to p1 (radius r1). Only the two silhouette edges
  // are drawn on its side, found from where the camera stands.
  tube(p0, r0, p1, r1, { fill = this.look.paper, rings = [true, true], caps = [true, true] } = {}, opts = {}) {
    const axis = normalize(sub(p1, p0));
    const view = normalize(sub(mix(p0, p1, 0.5), this.camera.eye));
    let u = cross(axis, view);
    u = Math.hypot(u[0], u[1], u[2]) < 1e-4 ? normalize(cross(axis, [1, 0, 0])) : normalize(u);
    const v = cross(axis, u);
    const sides = 18;
    const ring0 = this.ringPoints(p0, r0, u, v, sides);
    const ring1 = this.ringPoints(p1, r1, u, v, sides);
    if (fill) {
      for (let i = 0; i < sides; i++) this.quad(ring0[i], ring0[i + 1], ring1[i + 1], ring1[i], fill);
      if (caps[0] && r0 > 0) this.poly(ring0.slice(0, sides), fill);
      if (caps[1] && r1 > 0) this.poly(ring1.slice(0, sides), fill);
    }
    this.line(addScaled(p0, u, r0), addScaled(p1, u, r1), opts);
    this.line(addScaled(p0, u, -r0), addScaled(p1, u, -r1), opts);
    if (rings[0] && r0 > 0) this.stroke(this.ringPoints(p0, r0, u, v), opts);
    if (rings[1] && r1 > 0) this.stroke(this.ringPoints(p1, r1, u, v), opts);
  }

  // Sphere drawn as its outline: a filled disc that always faces the camera.
  ball(center, r, { fill = this.look.paper } = {}, opts = {}) {
    const forward = normalize(sub(center, this.camera.eye));
    const right = normalize(cross(forward, UP));
    const up = cross(right, forward);
    const pts = this.ringPoints(center, r, right, up, 32);
    if (fill) this.poly(pts.slice(0, 32), fill);
    this.stroke(pts, opts);
  }

  // A flat disc facing the camera, colour only (no outline).
  disc(center, r, color) {
    const forward = normalize(sub(center, this.camera.eye));
    const right = normalize(cross(forward, UP));
    this.poly(this.ringPoints(center, r, right, cross(right, forward), 20).slice(0, 20), color);
  }

  // ---- ground marks --------------------------------------------------------------------------

  groundEllipse(center, rx, rz, yaw, color, y = 0.004) {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const pts = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * TAU;
      const x = Math.cos(a) * rx;
      const z = Math.sin(a) * rz;
      pts.push([center[0] + x * c + z * s, y, center[2] - x * s + z * c]);
    }
    this.poly(pts, color);
  }

  // Parallel pencil lines clipped to an ellipse on the ground: a drawn shadow.
  groundHatch(center, rx, rz, yaw, { angle = 0.6, spacing = 0.07 } = {}, opts = {}) {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const reach = Math.max(rx, rz);
    const count = Math.floor((2 * reach) / spacing);
    for (let i = 0; i <= count; i++) {
      const q = -reach + (i + 0.5) * spacing;
      // Point on the line: (-dz, dx) * q + (dx, dz) * t, intersected with the ellipse.
      const ox = -dz * q;
      const oz = dx * q;
      const A = (dx * dx) / (rx * rx) + (dz * dz) / (rz * rz);
      const B = 2 * ((ox * dx) / (rx * rx) + (oz * dz) / (rz * rz));
      const C = (ox * ox) / (rx * rx) + (oz * oz) / (rz * rz) - 1;
      const disc = B * B - 4 * A * C;
      if (disc <= 0) continue;
      const root = Math.sqrt(disc);
      const ends = [(-B - root) / (2 * A), (-B + root) / (2 * A)].map((t) => {
        const x = ox + dx * t;
        const z = oz + dz * t;
        return [center[0] + x * c + z * s, 0.004, center[2] - x * s + z * c];
      });
      if (distance(ends[0], ends[1]) > 0.04) this.line(ends[0], ends[1], { width: 0.6, ...opts });
    }
  }

  // ---- result --------------------------------------------------------------------------------

  frame() {
    const { look, camera } = this;
    return {
      viewProj: camera.viewProj,
      eye: camera.eye,
      paper: look.paper,
      fills: this.fills.data,
      fillCount: this.fills.length / FILL_STRIDE,
      segs: this.segs.data,
      segCount: this.segs.length / SEG_STRIDE,
      widthScale: 1,
      persp: look.persp,
      refDist: look.refDist,
    };
  }
}
