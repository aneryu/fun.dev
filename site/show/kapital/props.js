// Things that appear in the Capital series, drawn with the same strokes and flat colours as the
// figures. Unless noted, `at` is the middle of a thing's base and `s` its scale; everything stands
// in the picture plane (x right, y up) at depth at[2].

import { TAU, add, mix } from "../math.js";
import { BLUE, BROWN, CREAM, DEEP, GOLD, GREY, INK, ORANGE, PAPER, RUST, TONE, YELLOW, tint } from "./kit.js";

const P = (at, s = 1) => (x, y, z = 0) => [at[0] + x * s, at[1] + y * s, at[2] + z * s];
const circle = (c, rx, ry, n = 24, a0 = 0, a1 = TAU) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [c[0] + Math.cos(a) * rx, c[1] + Math.sin(a) * ry, c[2]]; });

// ---- diagrams ----------------------------------------------------------------------------------------

// A flat rectangle; `at` is its bottom-left corner.
export function rect(d, at, w, h, color, { outline = 0.9, alpha = 1 } = {}) {
  const pts = [at, [at[0] + w, at[1], at[2]], [at[0] + w, at[1] + h, at[2]], [at[0], at[1] + h, at[2]]];
  if (color && w > 1e-4 && h > 1e-4) d.quad(...pts, color);
  if (outline && w > 1e-4 && h > 1e-4) d.outline(pts, { width: outline, alpha });
  return { mid: [at[0] + w / 2, at[1] + h / 2, at[2]], top: [at[0] + w / 2, at[1] + h, at[2]], right: [at[0] + w, at[1] + h / 2, at[2]], left: [at[0], at[1] + h / 2, at[2]], bottom: [at[0] + w / 2, at[1], at[2]] };
}

// A row of equal cells, `at` its bottom-left corner: the working day (one cell an hour), or any
// strip of parts. colors(i) gives a cell's colour (null leaves it empty). `upto` shows only the
// first so many cells (fractions allowed), for a bar that fills or stretches.
export function bar(d, at, n, colors, { cell = [0.2, 0.26], upto = n, outline = 1, ticks = true } = {}) {
  const [w, h] = cell;
  const shown = Math.min(n, Math.max(0, upto));
  const [x0, y0, z] = at;
  for (let i = 0; i < Math.ceil(shown - 1e-6); i++) {
    const k = Math.min(1, shown - i);
    const color = colors(i);
    if (color) d.quad([x0 + i * w, y0, z], [x0 + (i + k) * w, y0, z], [x0 + (i + k) * w, y0 + h, z], [x0 + i * w, y0 + h, z], color);
  }
  const x1 = x0 + shown * w;
  if (shown > 0.02) {
    d.outline([[x0, y0, z], [x1, y0, z], [x1, y0 + h, z], [x0, y0 + h, z]], { width: outline });
    if (ticks) for (let i = 1; i < shown - 0.02; i++) d.line([x0 + i * w, y0, z + 0.002], [x0 + i * w, y0 + h, z + 0.002], { width: 0.4, alpha: 0.5 });
  }
  return { x: (i) => x0 + i * w, mid: (i) => [x0 + (i + 0.5) * w, y0 + h / 2, z], over: (i) => [x0 + i * w, y0 + h, z], under: (i) => [x0 + i * w, y0, z], right: x1, h };
}

// Amounts as flat blocks laid end to end from `at` (bottom-left): upward, or rightward with
// dir "x". parts: [[amount, colour, k?]] where k (0..1) grows a part in. Returns each part's middle.
export function amounts(d, at, parts, { unit = 0.03, w = 0.42, dir = "y", outline = 0.9 } = {}) {
  let run = 0;
  const mids = [];
  for (const [amount, color, k = 1] of parts) {
    const len = amount * unit * Math.min(1, Math.max(0, k));
    const p = dir === "y" ? [at[0], at[1] + run, at[2]] : [at[0] + run, at[1], at[2]];
    const r = dir === "y" ? rect(d, p, w, len, color, { outline }) : rect(d, p, len, w, color, { outline });
    mids.push(r.mid);
    run += len;
  }
  mids.end = dir === "y" ? [at[0] + w / 2, at[1] + run, at[2]] : [at[0] + run, at[1] + w / 2, at[2]];
  mids.length_ = run;
  return mids;
}

export function arrow(d, a, b, { width = 0.9, head = 0.09, color, alpha = 1 } = {}) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  d.line(a, b, { width, color, alpha });
  d.line(b, [b[0] - (ux * 0.9 - uy * 0.5) * head, b[1] - (uy * 0.9 + ux * 0.5) * head, b[2]], { width, color, alpha });
  d.line(b, [b[0] - (ux * 0.9 + uy * 0.5) * head, b[1] - (uy * 0.9 - ux * 0.5) * head, b[2]], { width, color, alpha });
}

// Signs written in the scene: "=", "+", "?", "x" (crossed out), "v" (a tick), "!".
export function sign(d, kind, c, s = 0.12, opts = {}) {
  const o = { width: 1.2, ...opts };
  const p = (x, y) => [c[0] + x * s, c[1] + y * s, c[2]];
  if (kind === "=") { d.line(p(-1, 0.35), p(1, 0.35), o); d.line(p(-1, -0.35), p(1, -0.35), o); }
  else if (kind === "+") { d.line(p(-1, 0), p(1, 0), o); d.line(p(0, -1), p(0, 1), o); }
  else if (kind === "x") { d.line(p(-1, -1), p(1, 1), o); d.line(p(-1, 1), p(1, -1), o); }
  else if (kind === "v") d.stroke([p(-1, 0), p(-0.3, -0.8), p(1.1, 1)], o);
  else if (kind === "?") { d.stroke([p(-0.6, 0.9), p(-0.3, 1.5), p(0.4, 1.5), p(0.7, 0.9), p(0.1, 0.3), p(0, -0.3)], o); d.ball(p(0, -1), s * 0.14, { fill: o.color || INK }, { width: 0.4, color: o.color }); }
  else if (kind === "!") { d.line(p(0, 1.5), p(0, -0.2), o); d.ball(p(0, -1), s * 0.14, { fill: o.color || INK }, { width: 0.4, color: o.color }); }
}

// ---- money -------------------------------------------------------------------------------------------

// A stack of n coins standing on `at`.
export function coins(d, at, n, { r = 0.055, color = GOLD, t = 0.022 } = {}) {
  for (let i = 0; i < n; i++) d.tube([at[0], at[1] + i * t, at[2]], r, [at[0], at[1] + (i + 0.82) * t, at[2]], r, { fill: color }, { width: 0.55 });
  return [at[0], at[1] + n * t, at[2]];
}

// Several stacks side by side: a heap of `n` coins.
export function heap(d, at, n, { per = 8, r = 0.055, color = GOLD } = {}) {
  const stacks = Math.ceil(n / per);
  for (let k = 0; k < stacks; k++) {
    const x = at[0] + (k - (stacks - 1) / 2) * r * 2.25;
    coins(d, [x, at[1], at[2] + (k % 2) * 0.03], Math.min(per, n - k * per), { r, color });
  }
}

// One coin seen face on.
export function coin(d, c, r = 0.06, color = GOLD) {
  d.ball(c, r, { fill: color }, { width: 0.7 });
  d.ball(c, r * 0.62, { fill: color }, { width: 0.35, alpha: 0.6 });
}

// A money bag.
export function bag(d, at, s = 1, color = tint(BROWN, 0.45)) {
  const p = P(at, s);
  d.poly(circle(p(0, 0.13), 0.15 * s, 0.13 * s, 20).slice(0, 20), color);
  d.stroke(circle(p(0, 0.13), 0.15 * s, 0.13 * s, 20), { width: 0.9 });
  d.quad(p(-0.05, 0.24), p(0.05, 0.24), p(0.085, 0.33), p(-0.085, 0.33), color);
  d.stroke([p(-0.05, 0.24), p(-0.085, 0.33), p(0.085, 0.33), p(0.05, 0.24)], { width: 0.9 });
  d.line(p(-0.06, 0.25), p(0.06, 0.25), { width: 1.1 });
}

// ---- goods -------------------------------------------------------------------------------------------

// A bolt of cloth lying at an angle, its loose end spread on the ground.
export function cloth(d, at, s = 1, color = TONE) {
  const p = P(at, s);
  const flap = [p(-0.06, 0.004, 0.16), p(0.3, 0.004, 0.02), p(0.38, 0.004, 0.2), p(0.02, 0.004, 0.34)];
  d.quad(...flap, color);
  d.outline(flap, { width: 0.7 });
  d.tube(p(-0.2, 0.1, 0.1), 0.1 * s, p(0.16, 0.1, -0.06), 0.1 * s, { fill: color }, { width: 0.9 });
  for (const k of [0.3, 0.6]) d.line(p(-0.2 + 0.36 * k, 0.2, 0.1 - 0.16 * k), p(-0.2 + 0.36 * k + 0.03, 0.02, 0.1 - 0.16 * k + 0.09), { width: 0.4, alpha: 0.5 });
}

// Cloth held as a bundle (carried, handed over).
export function bundle(d, c, s = 1, color = TONE) {
  d.tube([c[0] - 0.17 * s, c[1], c[2]], 0.075 * s, [c[0] + 0.17 * s, c[1], c[2]], 0.075 * s, { fill: color }, { width: 0.9 });
}

// A coat on its own: body, two sleeves, a collar. `c` is the middle of the chest.
export function coat(d, c, s = 1, color = tint(BROWN, 0.55), half = 1) {
  const p = (x, y) => [c[0] + x * s, c[1] + y * s, c[2]];
  const r = half < 1 ? 0 : 0.15; // half a coat: the left side only
  const body = [p(-0.15, 0.2), p(r, 0.2), p(r * 1.2, -0.26), p(-0.18, -0.26)];
  d.quad(...body, color);
  d.outline(body, { width: 0.9 });
  const sleeve = (k) => { const q = [p(k * 0.15, 0.2), p(k * 0.33, 0.02), p(k * 0.26, -0.06), p(k * 0.14, 0.06)]; d.quad(...q, color); d.outline(q, { width: 0.9 }); };
  sleeve(-1);
  if (half >= 1) {
    sleeve(1);
    d.stroke([p(-0.06, 0.2), p(0, 0.1), p(0.06, 0.2)], { width: 0.8 });
    d.line(p(0, 0.1), p(0, -0.26), { width: 0.6, alpha: 0.7 });
  }
}

// A sack of grain.
export function sack(d, at, s = 1, color = tint(BROWN, 0.35)) {
  const p = P(at, s);
  const body = [p(-0.16, 0), p(0.16, 0), p(0.2, 0.2), p(0.13, 0.36), p(-0.13, 0.36), p(-0.2, 0.2)];
  d.poly(body, color);
  d.stroke([...body, body[0]], { width: 0.9 });
  d.quad(p(-0.07, 0.36), p(0.07, 0.36), p(0.11, 0.45), p(-0.11, 0.45), color);
  d.stroke([p(-0.07, 0.36), p(-0.11, 0.45), p(0.11, 0.45), p(0.07, 0.36)], { width: 0.8 });
  d.line(p(-0.08, 0.37), p(0.08, 0.37), { width: 1.1 });
}

// A book (the family Bible of the book's own example).
export function book(d, at, s = 1, color = DEEP) {
  d.box({ at, size: [0.17 * s, 0.23 * s, 0.05 * s], fill: color }, { width: 0.8 });
  d.line([at[0] - 0.04 * s, at[1] + 0.23 * s, at[2] + 0.026 * s], [at[0] - 0.04 * s, at[1] + 0.1 * s, at[2] + 0.026 * s], { width: 0.7, color: YELLOW });
}

export function bottle(d, at, s = 1, color = tint(BLUE, 0.3)) {
  const p = P(at, s);
  d.tube(p(0, 0), 0.055 * s, p(0, 0.2), 0.055 * s, { fill: color }, { width: 0.8 });
  d.tube(p(0, 0.2), 0.055 * s, p(0, 0.27), 0.02 * s, { fill: color, caps: [false, false], rings: [false, false] }, { width: 0.8 });
  d.tube(p(0, 0.27), 0.02 * s, p(0, 0.35), 0.02 * s, { fill: color }, { width: 0.8 });
}

// A lump of gold.
export function gold(d, at, s = 1) {
  const p = P(at, s);
  const body = [p(-0.13, 0), p(0.12, 0), p(0.17, 0.08), p(0.08, 0.17), p(-0.07, 0.18), p(-0.16, 0.09)];
  d.poly(body, YELLOW);
  d.stroke([...body, body[0]], { width: 0.95 });
  d.stroke([p(-0.07, 0.18), p(-0.02, 0.09), p(0.08, 0.17)], { width: 0.55, alpha: 0.7 });
  d.line(p(-0.02, 0.09), p(0.0, 0), { width: 0.55, alpha: 0.7 });
}

// Raw cotton: a soft heap.
export function cotton(d, at, s = 1) {
  const p = P(at, s);
  for (const [x, y, r] of [[-0.09, 0.07, 0.08], [0.08, 0.07, 0.085], [0, 0.15, 0.085]]) d.ball(p(x, y), r * s, { fill: PAPER }, { width: 0.8 });
}

// A cone of spun yarn.
export function yarn(d, at, s = 1, color = CREAM) {
  const p = P(at, s);
  d.tube(p(0, 0), 0.09 * s, p(0, 0.2), 0.035 * s, { fill: color }, { width: 0.85 });
  for (const y of [0.05, 0.1, 0.15]) d.line(p(-0.09 + y * 0.27, y, 0.05), p(0.09 - y * 0.27, y + 0.015, 0.05), { width: 0.45, alpha: 0.6 });
}

export function bread(d, at, s = 1, color = tint(BROWN, 0.4)) {
  const p = P(at, s);
  const body = [p(-0.16, 0), p(0.16, 0), p(0.18, 0.07), p(0.1, 0.14), p(-0.1, 0.14), p(-0.18, 0.07)];
  d.poly(body, color);
  d.stroke([...body, body[0]], { width: 0.85 });
  for (const x of [-0.07, 0, 0.07]) d.line(p(x - 0.02, 0.13), p(x + 0.02, 0.06), { width: 0.5, alpha: 0.7 });
}

// A cog wheel, standing: `c` is its centre. `turn` (radians) rotates it.
export function gear(d, c, r = 0.14, turn = 0, color = GREY) {
  const teeth = 8;
  for (let i = 0; i < teeth; i++) {
    const a = turn + (i / teeth) * TAU;
    const q = (rr, da) => [c[0] + Math.cos(a + da) * rr, c[1] + Math.sin(a + da) * rr, c[2]];
    const tooth = [q(r * 0.9, -0.16), q(r * 1.22, -0.11), q(r * 1.22, 0.11), q(r * 0.9, 0.16)];
    d.quad(...tooth, color);
    d.stroke([tooth[0], tooth[1], tooth[2], tooth[3]], { width: 0.7 });
  }
  d.poly(circle(c, r, r, 20).slice(0, 20), color);
  d.stroke(circle(c, r, r, 20), { width: 0.8 });
  d.ball([c[0], c[1], c[2] + 0.004], r * 0.3, { fill: PAPER }, { width: 0.7 });
}

export function house(d, at, s = 1, color = tint(YELLOW, 0.3)) {
  const p = P(at, s);
  rect(d, p(-0.14, 0), 0.28 * s, 0.18 * s, color);
  d.tri(p(-0.18, 0.18), p(0.18, 0.18), p(0, 0.33), tint(BROWN, 0.6));
  d.stroke([p(-0.18, 0.18), p(0, 0.33), p(0.18, 0.18)], { width: 0.9 });
  rect(d, p(-0.03, 0), 0.07 * s, 0.1 * s, PAPER, { outline: 0.6 });
}

// A small child, as a sign: a head and a body.
export function kid(d, at, s = 1, color = YELLOW) {
  const p = P(at, s);
  d.quad(p(-0.05, 0.08), p(0.05, 0.08), p(0.04, 0.2), p(-0.04, 0.2), color);
  d.outline([p(-0.05, 0.08), p(0.05, 0.08), p(0.04, 0.2), p(-0.04, 0.2)], { width: 0.7 });
  d.line(p(-0.03, 0.08), p(-0.035, 0), { width: 0.8 });
  d.line(p(0.03, 0.08), p(0.035, 0), { width: 0.8 });
  d.ball(p(0, 0.27), 0.065 * s, { fill: PAPER }, { width: 0.8 });
}

// A crate of finished goods.
export function crate(d, at, s = 1, color = TONE) {
  const v = d.box({ at, size: [0.3 * s, 0.24 * s, 0.24 * s], fill: color }, { width: 0.8 });
  d.line(v[3], v[6], { width: 0.5, alpha: 0.6 });
  d.line(v[2], v[7], { width: 0.5, alpha: 0.6 });
}

export function sheep(d, at, s = 1) {
  const p = P(at, s);
  for (const x of [-0.09, 0.07]) d.line(p(x, 0.12), p(x, 0), { width: 0.8 });
  d.poly(circle(p(0, 0.19), 0.16 * s, 0.1 * s, 18).slice(0, 18), PAPER);
  d.stroke(circle(p(0, 0.19), 0.16 * s, 0.1 * s, 18), { width: 0.85 });
  d.ball(p(0.17, 0.23), 0.055 * s, { fill: INK }, { width: 0.5 });
}

// ---- places and machines -------------------------------------------------------------------------------

// A hand loom: a wooden frame with the warp stretched across it and the cloth winding off the front.
export function loom(d, at, s = 1) {
  const p = P(at, s);
  const o = { width: 0.95, color: BROWN };
  for (const x of [-0.36, 0.36]) for (const z of [-0.16, 0.16]) d.line(p(x, 0, z), p(x, 1.05, z), o);
  for (const z of [-0.16, 0.16]) { d.line(p(-0.36, 1.05, z), p(0.36, 1.05, z), o); d.line(p(-0.36, 0.52, z), p(0.36, 0.52, z), o); }
  for (const x of [-0.36, 0.36]) { d.line(p(x, 1.05, -0.16), p(x, 1.05, 0.16), o); d.line(p(x, 0.52, -0.16), p(x, 0.52, 0.16), o); }
  d.quad(p(-0.33, 0.53, -0.15), p(0.33, 0.53, -0.15), p(0.33, 0.53, 0.15), p(-0.33, 0.53, 0.15), TONE);
  for (let i = -5; i <= 5; i++) d.line(p(i * 0.06, 0.53, 0.15), p(i * 0.06, 1.05, -0.16), { width: 0.35, alpha: 0.55 });
  d.tube(p(-0.33, 0.44, 0.17), 0.06 * s, p(0.33, 0.44, 0.17), 0.06 * s, { fill: TONE }, { width: 0.8 });
}

// A machine: a body, a flywheel that turns, a chimney that smokes when `smoke` is on.
// `time` drives the wheel and the smoke.
export function machine(d, at, s = 1, time = 0, { color = GREY, smoke = true, speed = 1, wheel = true } = {}) {
  const p = P(at, s);
  d.box({ at: p(0, 0), size: [0.7 * s, 0.46 * s, 0.34 * s], fill: color }, { width: 0.9 });
  d.box({ at: p(0.24, 0.46), size: [0.1 * s, 0.4 * s, 0.1 * s], fill: color }, { width: 0.8 });
  if (wheel) {
    const c = p(-0.14, 0.3, 0.18);
    d.poly(circle(c, 0.2 * s, 0.2 * s, 22).slice(0, 22), PAPER);
    d.stroke(circle(c, 0.2 * s, 0.2 * s, 22), { width: 1 });
    for (let i = 0; i < 4; i++) { const a = time * 2.6 * speed + (i * TAU) / 4; d.line(c, [c[0] + Math.cos(a) * 0.2 * s, c[1] + Math.sin(a) * 0.2 * s, c[2]], { width: 0.6 }); }
  }
  if (smoke) for (let i = 0; i < 3; i++) {
    const k = (time * 0.45 * speed + i / 3) % 1;
    d.ball(p(0.24 + k * 0.14, 0.92 + k * 0.42, 0), (0.04 + k * 0.07) * s, { fill: PAPER }, { width: 0.6, alpha: 1 - k });
  }
}

// A factory seen from outside: saw-tooth roof, chimney, a door. `at` is the middle of its base.
export function factory(d, at, s = 1, time = 0, { color = TONE, smoke = true, door = true } = {}) {
  const p = P(at, s);
  rect(d, p(-0.55, 0), 1.1 * s, 0.55 * s, color);
  for (let i = 0; i < 3; i++) {
    const x = -0.55 + i * 0.3667;
    d.tri(p(x, 0.55), p(x + 0.3667, 0.55), p(x, 0.78), color);
    d.stroke([p(x + 0.3667, 0.55), p(x, 0.78), p(x, 0.55)], { width: 0.9 });
  }
  rect(d, p(0.36, 0.55), 0.12 * s, 0.5 * s, color);
  if (door) rect(d, p(-0.09, 0), 0.18 * s, 0.3 * s, PAPER, { outline: 0.8 });
  if (smoke) for (let i = 0; i < 3; i++) {
    const k = (time * 0.4 + i / 3) % 1;
    d.ball(p(0.42 + k * 0.16, 1.1 + k * 0.4), (0.05 + k * 0.07) * s, { fill: PAPER }, { width: 0.6, alpha: 1 - k });
  }
}

// The factory gate: two posts, a lintel and a board for the sign. Returns where the sign goes.
export function gate(d, at, s = 1, color = tint(YELLOW, 0.3)) {
  const p = P(at, s);
  for (const x of [-0.42, 0.42]) d.box({ at: p(x, 0), size: [0.1 * s, 1.75 * s, 0.1 * s], fill: color }, { width: 0.9 });
  d.box({ at: p(0, 1.75), size: [1.0 * s, 0.1 * s, 0.12 * s], fill: color }, { width: 0.9 });
  rect(d, p(-0.3, 1.9), 0.6 * s, 0.24 * s, CREAM);
  d.quad(p(-0.37, 0, -0.04), p(0.37, 0, -0.04), p(0.37, 1.75, -0.04), p(-0.37, 1.75, -0.04), tint(INK, 0.82));
  return p(0, 2.02, 0.01);
}

// A clock face: `hours` moves the hand (12 to a turn). color null: no face, only rim and hand (to lay over a wedge).
export function clock(d, c, r = 0.2, hours = 0, { color = PAPER, hand } = {}) {
  if (color) d.poly(circle(c, r, r, 28).slice(0, 28), color);
  d.stroke(circle(c, r, r, 28), { width: 1 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; d.line([c[0] + Math.sin(a) * r * 0.84, c[1] + Math.cos(a) * r * 0.84, c[2] + 0.003], [c[0] + Math.sin(a) * r * 0.96, c[1] + Math.cos(a) * r * 0.96, c[2] + 0.003], { width: 0.45 }); }
  const a = (hours / 12) * TAU;
  d.line([c[0], c[1], c[2] + 0.004], [c[0] + Math.sin(a) * r * 0.7, c[1] + Math.cos(a) * r * 0.7, c[2] + 0.004], { width: 1.1, color: hand });
  d.ball([c[0], c[1], c[2] + 0.006], r * 0.07, { fill: INK }, { width: 0.3 });
}

// A wedge of a clock face from 12 o'clock to `hours`, for time gone by.
export function wedge(d, c, r, from, to, color) {
  const a0 = (from / 12) * TAU;
  const a1 = (to / 12) * TAU;
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 0.26));
  for (let i = 0; i < n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    const b = a0 + ((a1 - a0) * (i + 1)) / n;
    d.tri([c[0], c[1], c[2] + 0.001], [c[0] + Math.sin(a) * r, c[1] + Math.cos(a) * r, c[2] + 0.001], [c[0] + Math.sin(b) * r, c[1] + Math.cos(b) * r, c[2] + 0.001], color);
  }
}

// A tub seen from the front, filled to `level` (0..1): the pool everything is shared out of.
export function tub(d, at, w, h, level, color = BLUE) {
  const [x, y, z] = at;
  if (level > 0.005) d.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h * Math.min(1, level), z], [x - w / 2, y + h * Math.min(1, level), z], color);
  d.stroke([[x - w / 2, y + h * 1.12, z], [x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h * 1.12, z]], { width: 1.1 });
  if (level > 0.005 && level < 1) d.line([x - w / 2, y + h * level, z + 0.002], [x + w / 2, y + h * level, z + 0.002], { width: 0.6 });
  return [x, y + h * Math.min(1, level), z];
}

// A balance: `tilt` > 0 sinks the right pan. Returns the two pans' positions.
export function balance(d, at, s = 1, tilt = 0) {
  const p = P(at, s);
  d.line(p(0, 0), p(0, 0.7), { width: 1.1 });
  d.line(p(-0.14, 0), p(0.14, 0), { width: 1.1 });
  const dx = Math.cos(tilt) * 0.5;
  const dy = Math.sin(tilt) * 0.5;
  const L = p(-dx, 0.7 + dy);
  const R = p(dx, 0.7 - dy);
  d.line(L, R, { width: 1.1 });
  const pans = [L, R].map((q) => {
    const pan = [q[0], q[1] - 0.26 * s, q[2]];
    d.line(q, [pan[0] - 0.13 * s, pan[1], pan[2]], { width: 0.6 });
    d.line(q, [pan[0] + 0.13 * s, pan[1], pan[2]], { width: 0.6 });
    d.stroke(circle(pan, 0.14 * s, 0.035 * s, 14, Math.PI, TAU), { width: 1 });
    d.line([pan[0] - 0.14 * s, pan[1], pan[2]], [pan[0] + 0.14 * s, pan[1], pan[2]], { width: 1 });
    return pan;
  });
  return pans;
}

// A loop a thing travels round (capital's circuit): returns at(a) for a point on it, a in turns
// (0 at the top, clockwise).
export function loop(d, c, rx, ry, { width = 0.9, alpha = 1, arrows = 3, color } = {}) {
  const at = (a) => [c[0] + Math.sin(a * TAU) * rx, c[1] + Math.cos(a * TAU) * ry, c[2]];
  d.stroke(Array.from({ length: 49 }, (_, i) => at(i / 48)), { width, alpha, color });
  for (let i = 0; i < arrows; i++) {
    const a = (i + 0.5) / arrows;
    const q = at(a);
    const f = at(a + 0.012);
    const t = [f[0] - q[0], f[1] - q[1]];
    const len = Math.hypot(t[0], t[1]) || 1;
    const ux = t[0] / len;
    const uy = t[1] / len;
    d.line(q, [q[0] - (ux * 0.9 - uy * 0.55) * 0.08, q[1] - (uy * 0.9 + ux * 0.55) * 0.08, q[2]], { width, alpha, color });
    d.line(q, [q[0] - (ux * 0.9 + uy * 0.55) * 0.08, q[1] - (uy * 0.9 - ux * 0.55) * 0.08, q[2]], { width, alpha, color });
  }
  return at;
}

// A sheet of paper with a few lines of writing; `at` is its bottom-left corner.
export function sheet(d, at, w, h, color = CREAM, lines = 3) {
  rect(d, at, w, h, color);
  for (let i = 0; i < lines; i++) d.line([at[0] + w * 0.15, at[1] + h * (0.78 - i * 0.2), at[2] + 0.002], [at[0] + w * (i === lines - 1 ? 0.6 : 0.85), at[1] + h * (0.78 - i * 0.2), at[2] + 0.002], { width: 0.45, alpha: 0.6 });
}

// A fence along x from x0 to x1 at depth z.
export function fence(d, x0, x1, z, h = 0.5) {
  const o = { width: 0.9, color: BROWN };
  for (let x = x0; x <= x1 + 1e-6; x += 0.3) d.line([x, 0, z], [x, h, z], o);
  d.line([x0, h * 0.8, z], [x1, h * 0.8, z], o);
  d.line([x0, h * 0.4, z], [x1, h * 0.4, z], o);
}

// A plot of land on the ground: x0..x1, z0..z1.
export function plot(d, x0, x1, z0, z1, color, rows = 0) {
  const pts = [[x0, 0.004, z0], [x1, 0.004, z0], [x1, 0.004, z1], [x0, 0.004, z1]];
  d.quad(...pts, color);
  d.outline(pts, { width: 0.7 });
  for (let i = 1; i <= rows; i++) d.line([x0 + ((x1 - x0) * i) / (rows + 1), 0.006, z0], [x0 + ((x1 - x0) * i) / (rows + 1), 0.006, z1], { width: 0.35, alpha: 0.5 });
}

// A waterfall coming down a rock face; `time` moves the water.
export function waterfall(d, at, s = 1, time = 0) {
  const p = P(at, s);
  rect(d, p(-0.3, 0), 0.6 * s, 1.3 * s, TONE);
  rect(d, p(-0.12, 0), 0.24 * s, 1.3 * s, tint(BLUE, 0.55), { outline: 0.7 });
  for (let i = 0; i < 5; i++) {
    const k = (time * 0.9 + i / 5) % 1;
    d.line(p(-0.07 + (i % 3) * 0.07, 1.3 - k * 1.2, 0.003), p(-0.07 + (i % 3) * 0.07, 1.3 - k * 1.2 - 0.14, 0.003), { width: 0.6, color: PAPER });
  }
  d.groundEllipse(p(0, 0, 0.16), 0.36 * s, 0.1 * s, 0, tint(BLUE, 0.55));
}

// A curtain let down from above over x0..x1: `drop` 0 (up) to 1 (down to y0).
export function curtain(d, x0, x1, y0, y1, z, color, drop = 1) {
  const y = y1 - (y1 - y0) * Math.min(1, Math.max(0, drop));
  if (y1 - y < 0.01) return [(x0 + x1) / 2, y1, z];
  d.quad([x0, y, z], [x1, y, z], [x1, y1, z], [x0, y1, z], color);
  d.outline([[x0, y, z], [x1, y, z], [x1, y1, z], [x0, y1, z]], { width: 0.9 });
  return [(x0 + x1) / 2, (y + y1) / 2, z];
}

// A tree whose fruit is `fruit(d, at)`; `at` is the foot of the trunk.
export function tree(d, at, s = 1, fruit = null) {
  const p = P(at, s);
  d.line(p(0, 0), p(0, 0.5), { width: 1.4, color: BROWN });
  d.poly(circle(p(0, 0.72), 0.3 * s, 0.26 * s, 22).slice(0, 22), tint(YELLOW, 0.3));
  d.stroke(circle(p(0, 0.72), 0.3 * s, 0.26 * s, 22), { width: 0.9 });
  if (fruit) for (const [x, y] of [[-0.15, 0.66], [0.02, 0.82], [0.16, 0.68], [0.0, 0.6]]) fruit(d, p(x, y, 0.004));
}

export { P, circle, add, mix, RUST, ORANGE };
