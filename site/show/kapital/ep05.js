// Episode 5 (Capital I, ch. 10-13): the machine arrives. The day is pinned at ten cells, so what
// moves now is the line inside it. The pence are the book's own example: 12 pieces a day worth 12d
// each; by the new method 24 pieces at 9d of labour each, sold at 10d.

import { BACK, BLUE, BROWN, CREAM, FRONT, GREY, LEFT, MID, PAPER, RIGHT, ROLES, RUST, TONE, WIDE, YELLOW, cue, episode, fly, held, lerp, mix, ramp, stand, tint } from "./kit.js";
import { arrow, bar, bread, circle, clock, cloth, coat, crate, factory, gate, loom, machine, rect, sign } from "./props.js";

const TAU = Math.PI * 2;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const pulse = (u, at, width = 0.16) => Math.exp(-(((u - at) / width) ** 2));
// Time as a wheel feels it when it speeds up between a and b (the integral of 1 + ramp).
const spedUp = (u, a, b) => { const k = clamp01((u - a) / (b - a)); return u < a ? 0 : u > b ? (b - a) / 2 + (u - b) : (b - a) * (k ** 3 - k ** 4 / 2); };

// Framings with headroom for a diagram that reaches y = 3.
const HIGH = { landscape: [-2.35, 2.35, -0.5, 3.2], portrait: MID.portrait };
const HIGHW = { landscape: [-2.6, 2.6, -0.55, 3.25], portrait: WIDE.portrait };
const WOOD = tint(YELLOW, 0.3);

const weave = { at: [0.25, -0.25, 0.75], pole: [0.3, -1, 0], wave: { amp: [0.16, 0.03, 0], freq: 2.2 } }; // as in episode 1
const tend = { at: [0.2, -0.3, 0.8], pole: [0.3, -1, 0], wave: { amp: [0.1, 0.06, 0], freq: 2.0 } };
const rush = { at: [0.2, -0.3, 0.8], pole: [0.3, -1, 0], wave: { amp: [0.13, 0.07, 0], freq: 3.3 } };
const idle = { at: [0.2, -0.3, 0.8], pole: [0.3, -1, 0], wave: { amp: [0.05, 0.03, 0], freq: 0.6 } };

// ---- things only this episode needs ---------------------------------------------------------------------

function dash(d, a, b, { on = 0.07, off = 0.05, ...opts } = {}) {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (on + off)));
  for (let i = 0; i < n; i++) d.line(mix(a, b, i / n), mix(a, b, (i + on / (on + off)) / n), { width: 0.7, ...opts });
}

// A bracket along x0..x1 at height y whose ends point at the bar above it.
function brace(d, x0, x1, y, opts = {}) {
  const o = { width: 0.8, ...opts };
  if (x1 - x0 < 0.02) return;
  d.stroke([[x0, y + 0.06, 0], [x0, y, 0], [x1, y, 0], [x1, y + 0.06, 0]], o);
  d.line([(x0 + x1) / 2, y, 0], [(x0 + x1) / 2, y - 0.06, 0], o);
}

// The working day with the line between its two parts anywhere, not only on the edge of a cell.
function day(d, at, n, split, { cell = [0.22, 0.28], upto = n } = {}) {
  const [x0, y0, z] = at;
  const [w, h] = cell;
  const xs = x0 + Math.min(split, upto) * w;
  const x1 = x0 + upto * w;
  if (xs > x0 + 1e-4) d.quad([x0, y0, z], [xs, y0, z], [xs, y0 + h, z], [x0, y0 + h, z], YELLOW);
  if (x1 > xs + 1e-4) d.quad([xs, y0, z], [x1, y0, z], [x1, y0 + h, z], [xs, y0 + h, z], BLUE);
  return bar(d, at, n, () => null, { cell, upto });
}

// A nail driven in from above; `tip` is where it goes in.
function nail(d, tip, s = 1) {
  const top = [tip[0] + 0.03 * s, tip[1] + 0.2 * s, tip[2] + 0.004];
  d.line([tip[0] - 0.008 * s, tip[1] - 0.06 * s, tip[2] + 0.004], top, { width: 1.7, color: RUST });
  d.line([top[0] - 0.075 * s, top[1] - 0.012 * s, top[2]], [top[0] + 0.075 * s, top[1] + 0.012 * s, top[2]], { width: 2.5, color: RUST });
}

// A market stall: bread and a coat on a table, and over them one price tag hung at the height of
// the price. `fall` (0..1) lets it down, leaving a ghost where it hung. Returns the tag's height.
function stall(d, s, x, fall, grow = 1) {
  const z = 0.1;
  d.box({ at: [x, 0, z], size: [0.86 * grow, 0.5 * grow, 0.34], fill: WOOD }, { width: 0.9 });
  if (grow < 0.95) return 0;
  bread(d, [x - 0.22, 0.5, z], 1);
  coat(d, [x + 0.2, 0.67, z + 0.02], 0.62);
  const hi = 1.74;
  const y = lerp(hi, 1.14, fall);
  d.line([x - 0.22, 0.66, z], [x - 0.05, y - 0.085, z], { width: 0.5, alpha: 0.6 });
  d.line([x + 0.2, 0.8, z], [x + 0.05, y - 0.085, z], { width: 0.5, alpha: 0.6 });
  if (fall > 0.04) {
    const ghost = [[x - 0.17, hi - 0.085, z], [x + 0.17, hi - 0.085, z], [x + 0.17, hi + 0.085, z], [x - 0.17, hi + 0.085, z]];
    ghost.forEach((p, i) => dash(d, p, ghost[(i + 1) % 4], { on: 0.045, off: 0.035, alpha: 0.6 }));
    if (hi - y > 0.2) arrow(d, [x + 0.3, hi + 0.05, z], [x + 0.3, y - 0.03, z], { color: RUST, width: 1.3, head: 0.085 });
  }
  rect(d, [x - 0.17, y - 0.085, z + 0.002], 0.34, 0.17, CREAM);
  s.label([x, y, z], "价钱", { size: 2.6, halo: false });
  return y;
}

// A day's output: n pieces stacked `cols` wide.
function pile(d, at, n, cols = 3, s = 0.5) {
  for (let i = 0; i < n; i++) crate(d, [at[0] + ((i % cols) - (cols - 1) / 2) * 0.31 * s, at[1] + Math.floor(i / cols) * 0.245 * s, at[2]], s);
}

// What one piece is worth, as a block: PENNY metres a penny, standing on FLOOR.
const PENNY = 0.08;
const FLOOR = 1.95;
const price = (pence) => FLOOR + pence * PENNY;

// A roof on posts over x0..x1. `lift` holds it above its place; `smoke` >= 0 gives it a chimney.
function shed(d, x0, x1, { eave = 1.92, ridge = 2.52, z = -0.25, lift = 0, smoke = -1 } = {}) {
  const o = { width: 1.1 };
  const xm = (x0 + x1) / 2;
  const roof = [[x0 - 0.16, eave + lift, z], [x1 + 0.16, eave + lift, z], [xm, ridge + lift, z]];
  if (smoke >= 0) {
    const cx = xm + 0.92;
    rect(d, [cx - 0.08, eave + lift + 0.1, z - 0.01], 0.16, 0.72, TONE);
    for (let i = 0; i < 3; i++) {
      const k = (smoke * 0.45 + i / 3) % 1;
      d.ball([cx + k * 0.16, eave + lift + 0.9 + k * 0.42, z], 0.05 + k * 0.07, { fill: PAPER }, { width: 0.6, alpha: 1 - k });
    }
  }
  d.tri(...roof, TONE);
  d.outline(roof, o);
  for (const x of [x0, x1]) d.line([x, lift, z], [x, eave + lift, z], o);
}

// The hand tools of beat 4, drawn from whatever holds them: a hand, or the machine's own arm.
function hammer(d, grip, tip) {
  d.line(grip, tip, { width: 1.3, color: BROWN });
  rect(d, [tip[0] - 0.04, tip[1] - 0.08, tip[2]], 0.08, 0.12, GREY, { outline: 0.8 });
}
function saw(d, grip) {
  const [x, y, z] = grip;
  const blade = [[x, y + 0.03, z], [x + 0.34, y + 0.012, z], [x + 0.34, y - 0.035, z], [x, y - 0.045, z]];
  d.quad(...blade, GREY);
  d.outline(blade, { width: 0.7 });
  d.stroke(Array.from({ length: 9 }, (_, i) => [x + 0.34 * (i / 8), y - 0.042 - (i % 2) * 0.022, z]), { width: 0.5 });
}
function wheel(d, c, r, turn, color = PAPER) {
  d.poly(circle(c, r, r, 22).slice(0, 22), color);
  d.stroke(circle(c, r, r, 22), { width: 0.9 });
  for (let i = 0; i < 4; i++) d.line(c, [c[0] + Math.cos(turn + (i * TAU) / 4) * r, c[1] + Math.sin(turn + (i * TAU) / 4) * r, c[2]], { width: 0.55 });
}

// A weight, as on a market scale; `at` is the middle of its base.
function weight(d, at, s = 1) {
  const [x, y, z] = at;
  const body = [[x - 0.15 * s, y, z], [x + 0.15 * s, y, z], [x + 0.1 * s, y + 0.2 * s, z], [x - 0.1 * s, y + 0.2 * s, z]];
  d.quad(...body, GREY);
  d.outline(body, { width: 0.9 });
  d.stroke(circle([x, y + 0.245 * s, z], 0.045 * s, 0.045 * s, 12), { width: 0.8 });
}

// A pay envelope; `c` is its middle.
function envelope(d, c, s = 1) {
  const [x, y, z] = c;
  const w = 0.1 * s;
  const h = 0.065 * s;
  const pts = [[x - w, y - h, z], [x + w, y - h, z], [x + w, y + h, z], [x - w, y + h, z]];
  d.quad(...pts, CREAM);
  d.outline(pts, { width: 0.7 });
  d.stroke([pts[3], [x, y - h * 0.15, z + 0.002], pts[2]], { width: 0.5 });
}

// The pay window seen side on: a wall with a hatch at counter height and a ledge, a roof, and
// room behind for the clerk. `x` is the wall.
function payWindow(d, x) {
  d.box({ at: [x, 0, 0], size: [0.08, 0.98, 0.5], fill: WOOD }, { width: 0.9 });
  d.box({ at: [x, 1.44, 0], size: [0.08, 0.58, 0.5], fill: WOOD }, { width: 0.9 });
  d.box({ at: [x - 0.03, 0.98, 0], size: [0.3, 0.04, 0.5], fill: WOOD }, { width: 0.8 });
  d.box({ at: [x + 0.8, 0, 0], size: [0.08, 2.02, 0.5], fill: WOOD }, { width: 0.9 });
  d.box({ at: [x + 0.39, 2.02, 0], size: [1.02, 0.07, 0.6], fill: WOOD }, { width: 0.9 });
}

// ---- beat 4: by hand, then by machine -------------------------------------------------------------------

const BENCH = { z: 0.42, top: 0.6, depth: 0.28 };
const SPOT = [-0.89, 0, 0.89]; // where the three stand, behind the bench
const BY_HAND = 1.1; // strokes a second
const BY_MILL = 2.3;
// 1 at the top of a stroke, 0 at the blow.
const stroke = (t, hz) => Math.abs(Math.sin(Math.PI * hz * t)) ** 0.8;
const hammerHand = (t) => [SPOT[0] - 0.2, 0.76 + 0.2 * stroke(t, BY_HAND), 0.34];
const sawHand = (t) => [SPOT[2] - 0.17 + 0.1 * Math.sin(TAU * 1.2 * t), 0.8, 0.36];
const CRANK = [-0.2, 0.86, 0.38];
const crankHand = (t) => [CRANK[0] + 0.11 * Math.cos(-TAU * 0.9 * t), CRANK[1] + 0.11 * Math.sin(-TAU * 0.9 * t), CRANK[2]];
// Once the machine has the tools, hands only feed it, at its pace.
const feedLeft = (t) => [SPOT[0] + 0.19 - 0.13 * stroke(t, BY_MILL), 0.7, 0.36];
const feedRight = (t) => [SPOT[2] - 0.2 + 0.1 * stroke(t, BY_MILL), 0.7, 0.36];
const restOnMill = (t) => [-0.06, 0.64 + 0.02 * Math.sin(TAU * BY_MILL * t), 0.3];

// Where the line between yellow and blue stands in beat 1.
const line1 = (t) => 6 - 2 * ramp(t, 4.4, 6.0);

export default episode({
  id: "kapital-05",
  no: 5,
  title: "机器来了",
  beats: [
    // 1. The pinned day. Food and clothes get cheaper, and the line between yellow and blue moves left.
    {
      dur: 10,
      say: "吃的穿的便宜了，养活工人的花费就少，黄段就短。一天没变长，蓝段长了。",
      box: HIGH,
      cast: {
        yellow: stand(-1.05, 0.2, 0.6, [
          cue.look(-1, [0, 0.8, 0.1]), cue.face(3.0, { smile: 1 }), cue.arm(3.1, "halfUp", "R", 0.3),
          cue.look(4.7, [-0.3, 2.64, 0], 0.4), cue.arm(5.2, "scratch", "R"), cue.face(5.2, { smile: -0.2, brow: 0.8 }),
        ]),
        blue: stand(1.05, 0.2, -0.6, [
          cue.arm(-1, "hip", "both"), cue.look(-1, [0.22, 2.64, 0]), cue.look(2.3, [0.1, 1.4, 0.1], 0.3),
          cue.look(4.3, (t) => [-1.1 + 0.22 * line1(t), 2.64, 0], 0.3), cue.face(5.4, { smile: 0.9, eyes: 1.2 }),
          cue.arm(7.0, "up", "both", 0.25), cue.hop(7.1, 0.08), cue.arm(8.4, "hip", "both", 0.3),
        ]),
      },
      draw(d, s) {
        const cell = [0.22, 0.28];
        const [x0, y0] = [-1.1, 2.5];
        const split = line1(s.u);
        const b = day(d, [x0, y0, 0], 10, split, { cell });
        const xs = b.x(split);
        nail(d, [b.right, y0 + cell[1], 0], 1 + 0.35 * pulse(s.u, 6.5));
        const loud = s.show(6.3, 7.9, 0.2);
        s.label([0, 3.04, 0], "一天 10 小时", { size: 3.1, alpha: 1 - loud });
        s.label([0, 3.04, 0], "一天 10 小时", { size: 3.1, bg: true, alpha: loud });
        // The line, and how far it has come.
        d.line([xs, y0 - 0.07, 0.004], [xs, y0 + cell[1] + 0.07, 0.004], { width: 1.7, color: RUST });
        if (split < 5.6) arrow(d, [b.x(6), y0 + cell[1] + 0.11, 0], [xs + 0.02, y0 + cell[1] + 0.11, 0], { color: RUST, width: 1.1, head: 0.07 });
        // What the yellow part pays for.
        const mid = (x0 + xs) / 2;
        brace(d, x0, xs, y0 - 0.08);
        s.label([mid, y0 - 0.25, 0], "养活工人的花费", { size: 2.8, alpha: s.show(3.7) });
        const tagY = stall(d, s, 0, s.ramp(2.3, 3.5));
        const link = s.show(3.7);
        if (link > 0) d.line([mid, y0 - 0.34, 0], [0, tagY + 0.12, 0.1], { width: 0.5, alpha: 0.5 * link });
        s.label([0.44, 1.44, 0.1], "便宜了", { size: 3.2, color: RUST, align: "left", alpha: s.show(3.3) });
      },
    },
    // 2. One owner makes twice as many a day, each with less labour in it, and undersells the rest.
    {
      dur: 12.5,
      say: "可老板未必冲着这个去。他只想比别家便宜：别家跟上之前，他的工人干一天，算出的价值比别家多一截。",
      box: HIGHW,
      cast: {
        boss2: { who: ROLES.boss2, ...stand(-1.38, 0.2, 0.5, [
          cue.arm(-1, "hip", "both"), cue.look(-1, [-0.7, 0.3, 0]), cue.look(2.2, [-0.7, 2.5, 0], 0.4),
          cue.look(3.4, [1.3, 0.5, -0.5], 0.3), cue.face(3.6, { eyes: 1.4, brow: 0.8 }), cue.look(4.2, [0.25, 0.5, 0], 0.4),
          cue.arm(5.0, "hang"), cue.look(6.0, [0.25, 2.4, 0], 0.4),
          cue.look(8.1, [0.8, 2.7, 0], 0.3), cue.face(8.3, { smile: -0.7, brow: 1, eyes: 1.5, open: 0.6 }), cue.arm(8.4, "out", "both", 0.25), cue.body(8.4, { lean: -0.08, dur: 0.25 }),
          cue.face(10.0, { open: 0 }), cue.arm(10.0, "scratch", "R"),
        ]) },
        blue: stand(0.85, 0.2, -0.5, [
          cue.look(-1, [-0.7, 0.4, 0]), cue.arm(3.1, "up", "L", 0.3), cue.look(3.2, [1.3, 0.5, -0.5], 0.3), cue.face(3.2, { smile: 0.7 }),
          cue.arm(4.2, "hip", "both", 0.3), cue.look(4.0, [0.25, 0.6, 0], 0.3), cue.look(5.5, [0.25, 2.4, 0], 0.4),
          cue.arm(7.9, "up", "R", 0.3), cue.look(7.9, [0.6, 2.72, 0], 0.3), cue.face(8.0, { smile: 1, eyes: 1.2 }),
          cue.arm(9.3, "halfUp", "L", 0.3), cue.arm(9.3, "hip", "R"), cue.hop(9.5, 0.07), cue.look(9.6, [1.0, 1.0, 0.6], 0.3),
        ]),
      },
      draw(d, s) {
        // What the trade makes in a day, and what a piece is worth.
        pile(d, [-0.7, 0, 0], Math.floor(clamp01((s.u - 0.3) / 1.3) * 12 + 1e-6));
        s.label([-0.7, 0.68, 0], "一天 12 件", { size: 2.8, bg: true, alpha: s.show(1.7) });
        s.label([-1.38, 2.0, 0], "别家", { size: 3.2, alpha: s.show(0.4) });
        rect(d, [-0.9, FLOOR, 0], 0.4, 12 * PENNY * s.ramp(2.0, 2.6), TONE);
        s.label([-0.96, price(6), 0], "每件 12 便士", { size: 2.8, align: "right", alpha: s.show(2.6) });
        // The new method: twice as many, so less labour in each.
        const m = s.pop(3.2, 0.35);
        if (m > 0) machine(d, [1.32, 0, -0.5], 0.9 * m, s.u);
        s.label([1.32, 1.42, -0.5], "新办法", { size: 3, bg: true, alpha: s.show(3.4) });
        pile(d, [0.25, 0, 0], Math.floor(clamp01((s.u - 3.6) / 1.5) * 24 + 1e-6));
        s.label([0.25, 1.16, 0], "一天 24 件", { size: 2.8, bg: true, alpha: s.show(5.2) });
        rect(d, [0.05, FLOOR, 0], 0.4, 9 * PENNY * s.ramp(5.5, 6.1), TONE);
        s.label([0.53, price(4.5), 0], "只合 9 便士的工夫", { size: 2.8, align: "left", alpha: s.show(6.1) });
        // The market still reckons a piece at 12; he asks 10.
        const reach = s.ramp(6.9, 7.5);
        if (reach > 0) dash(d, [-0.5, price(12), 0], [lerp(-0.5, 0.5, reach), price(12), 0]);
        s.label([0.56, price(12), 0], "市面仍值 12", { size: 2.8, align: "left", alpha: s.show(7.5) });
        const sell = s.ramp(8.0, 8.5);
        if (sell > 0) rect(d, [0.05, price(9), 0.002], 0.4, PENNY * sell, BLUE);
        s.label([0.53, price(9.5), 0], "他卖 10 便士", { size: 2.8, bg: true, align: "left", alpha: s.show(8.3) });
        s.label([-0.02, price(9.5), 0], "多一截", { size: 2.8, bg: true, align: "right", alpha: s.show(9.3) });
        const got = s.pop(9.5, 0.3);
        if (got > 0) { const h = held(s.j.blue, "L", 0.03); rect(d, [h[0] - 0.09 * got, h[1], h[2]], 0.18 * got, 0.12 * got, BLUE); }
      },
    },
    // 3. The others follow one by one; whoever does not is crushed. The market price sinks to 9 and
    // his extra is gone, but the thing really is cheaper.
    {
      dur: 12,
      say: "不跟的被挤垮。都跟上了，多赚的消失，东西却真的便宜了。没人这样打算，结果就是这样。",
      box: HIGHW,
      cast: {
        boss4: { who: ROLES.boss4, ...stand(-1.4, 0.2, 0.3, [
          cue.arm(-1, "cross", "both"), cue.look(-1, [0.6, 1.3, 0.2]), cue.look(2.5, [-0.3, 1.4, 1], 0.25), cue.look(2.9, [0.6, 1.3, 0.2], 0.25),
          cue.look(3.3, [-1.4, 2.8, 0], 0.3), cue.face(3.6, { smile: -0.8, brow: 1, eyes: 1.5, open: 0.5 }), cue.arm(3.7, "out", "both", 0.2),
          cue.body(4.3, { lean: 0.3, dur: 0.5 }), cue.arm(4.3, "hang"), cue.look(4.3, [-1.2, 0.2, 0.8], 0.4), cue.face(4.4, { open: 0, eyes: 0.6 }),
          cue.walk(5.0, [-2.9, 0.4]),
        ]) },
        boss2: { who: ROLES.boss2, ...stand(-0.55, 0.2, 0.3, (A) => [
          cue.look(-1, [0.6, 0.5, -0.5]), cue.look(1.7, [-0.22, 0.5, -0.5], 0.3), cue.arm(1.9, "up", "L", 0.3), cue.face(2.0, { smile: 0.6 }),
          cue.arm(2.8, "hip", "both", 0.3), cue.look(2.4, [-0.55, 2.6, 0], 0.4), cue.look(3.2, [-0.1, 2.8, 0], 0.4),
          cue.look(4.0, (t) => A.boss4.spot(t), 0.3), cue.look(5.6, [0.2, 2.75, 0], 0.4), cue.face(5.6, { smile: -0.2 }),
          cue.look(7.0, [-1.32, 1.2, 0.1], 0.4),
          cue.arm(8.8, "out", "both", 0.3), cue.look(8.9, (t) => A.boss3.spot(t), 0.3), cue.arm(10.4, "hang"),
        ]) },
        boss3: { who: ROLES.boss3, ...stand(0.3, 0.2, 0.2, (A) => [
          cue.look(-1, [1.48, 0.5, -0.5]), cue.arm(0.9, "up", "L", 0.3), cue.face(1.0, { smile: 0.6 }), cue.look(0.9, [0.63, 0.5, -0.5], 0.3),
          cue.arm(1.8, "hip", "both", 0.3), cue.look(1.4, [0.3, 2.6, 0], 0.4), cue.look(3.2, [0, 2.8, 0], 0.4),
          cue.look(5.2, [1.15, 2.7, 0], 0.4), cue.face(5.6, { smile: -0.2 }), cue.look(7.2, [-1.32, 1.2, 0.1], 0.4),
          cue.arm(9.0, "out", "both", 0.3), cue.look(9.1, (t) => A.blue.spot(t), 0.3), cue.arm(10.6, "hang"),
        ]) },
        blue: stand(1.15, 0.2, -0.4, (A) => [
          cue.arm(-1, "halfUp", "R"), cue.arm(-1, "hip", "L"), cue.look(-1, [0.9, 1.1, 0.5]), cue.face(-1, { smile: 0.9 }),
          cue.look(1.0, [0.3, 1.4, 0.2], 0.3), cue.face(1.2, { smile: 0.2 }), cue.look(2.0, [-0.55, 1.4, 0.2], 0.3), cue.face(2.2, { smile: -0.3, brow: 0.5 }),
          cue.look(3.2, [0.6, 2.85, 0], 0.4), cue.look(4.2, [1.15, 2.72, 0], 0.3), cue.face(4.5, { smile: -0.7, brow: 1, eyes: 1.4, open: 0.5 }),
          cue.look(5.1, [0.9, 1.1, 0.5], 0.3), cue.face(5.6, { open: 0 }), cue.arm(5.8, "out", "both", 0.3),
          cue.look(7.4, [-1.32, 1.2, 0.1], 0.4), cue.arm(7.4, "hang"),
          cue.arm(9.2, "out", "both", 0.3), cue.look(9.3, (t) => A.boss3.spot(t), 0.3), cue.arm(10.8, "hang"),
        ]),
      },
      draw(d, s) {
        const u = s.u;
        // The new method spreads from the right.
        machine(d, [1.48, 0, -0.5], 0.75, u);
        const m3 = s.pop(0.8, 0.35);
        const m2 = s.pop(1.8, 0.35);
        if (m3 > 0) machine(d, [0.63, 0, -0.5], 0.75 * m3, u + 0.3);
        if (m2 > 0) machine(d, [-0.22, 0, -0.5], 0.75 * m2, u + 0.7);
        // What a piece costs each of them to make, and what the market gives for it.
        const market = 12 - 3 * s.ramp(3.0, 5.0);
        const gone = s.ramp(4.8, 5.4);
        const block = (x, cost) => rect(d, [x - 0.17, FLOOR, 0], 0.34, cost * PENNY, TONE);
        block(-0.55, 12 - 3 * s.ramp(2.1, 2.6));
        block(0.3, 12 - 3 * s.ramp(1.1, 1.6));
        block(1.15, 9);
        if (gone < 1) {
          // The one who kept the old way: whatever stands above the market line is lost.
          const top = 12 * (1 - gone);
          rect(d, [-1.57, FLOOR, 0], 0.34, Math.min(top, market) * PENNY, tint(TONE, 1 - gone));
          if (top > market) rect(d, [-1.57, price(market), 0], 0.34, (top - market) * PENNY, tint(RUST, 0.45));
          if (u > 3.7) sign(d, "x", [-1.4, price(5), 0.01], 0.14 * s.pop(3.7), { width: 1.6, color: RUST });
        }
        s.label([-1.4, price(12) + 0.13, 0], "挤垮", { size: 3, bg: true, color: RUST, alpha: s.show(4.0, 5.2) });
        dash(d, [-1.68, price(market), 0.004], [1.45, price(market), 0.004], { width: 0.9 });
        s.label([-0.12, price(market) + 0.11, 0], u < 3.05 ? "市价 12 便士" : u > 4.95 ? "市价 9 便士" : "市价", { size: 3, color: u > 4.95 ? RUST : undefined });
        // His extra: the part of the price above his own 9.
        const extra = Math.min(10, market) - 9;
        if (extra > 0.01) {
          rect(d, [0.98, price(9), 0.002], 0.34, extra * PENNY, BLUE);
          const h = held(s.j.blue, "R", 0.03);
          rect(d, [h[0] - 0.09 * extra, h[1], h[2]], 0.18 * extra, 0.12 * extra, BLUE);
        }
        s.label([0.73, price(9.5), 0], "多赚的", { size: 2.8, bg: true, alpha: 1 - s.ramp(4.3, 4.9) });
        // And things really are cheaper.
        const g = s.pop(6.4, 0.35);
        if (g > 0) stall(d, s, -1.32, s.ramp(6.9, 7.9), g);
        s.label([-1.32, 1.99, 0.1], "便宜了", { size: 3.2, color: RUST, alpha: s.show(7.9) });
      },
    },
    // 4. Fast forward through the methods: many under one roof, the work cut into single motions,
    // and at last the tools handed to a machine.
    {
      dur: 12.5,
      say: "办法早就在用：把人合起来，把活拆开，最后交给机器。从前人用工具，现在人伺候机器。",
      box: { landscape: [-2.6, 2.6, -0.55, 3.45], portrait: WIDE.portrait },
      cast: {
        yellow: stand(-2.5, 0.05, RIGHT, (A) => [
          cue.walk(0.2, [SPOT[0], 0.05]), cue.turn(1.5, FRONT, 0.3),
          cue.look(2.3, (t) => A.w2.spot(t), 0.3), cue.face(2.3, { smile: 0.9 }),
          cue.body(3.3, { lean: 0.1, dur: 0.3 }), cue.look(3.3, [SPOT[0], BENCH.top, BENCH.z], 0.3), cue.face(3.6, { smile: 0.3 }),
          cue.arm(3.3, { world: hammerHand }, "R", 0.3), cue.arm(3.3, { world: [SPOT[0] + 0.15, BENCH.top + 0.08, 0.36] }, "L", 0.3),
          cue.arm(7.25, "hang", "R", 0.4), cue.arm(7.7, { world: feedLeft }, "L", 0.3),
          cue.look(7.3, [-1.19, 1.0, BENCH.z], 0.3), cue.face(7.4, { smile: -0.2, brow: 0.8, eyes: 1.3 }),
          cue.look(8.6, [-1.04, 0.75, BENCH.z], 0.3), cue.face(9.2, { smile: -0.4, brow: 0, eyes: 0.9 }),
        ]),
        w2: { who: ROLES.worker2, ...stand(2.6, 0.05, LEFT, (A) => [
          cue.walk(0.2, [SPOT[1], 0.05]), cue.turn(2.25, FRONT, 0.3),
          cue.look(2.5, (t) => A.yellow.spot(t), 0.3), cue.face(2.5, { smile: 0.9 }),
          cue.body(3.3, { lean: 0.1, dur: 0.3 }), cue.look(3.4, CRANK, 0.3), cue.face(3.6, { smile: 0.3 }),
          cue.arm(3.4, { world: crankHand }, "R", 0.3), cue.arm(3.4, { world: [0.2, BENCH.top + 0.08, 0.36] }, "L", 0.3),
          cue.arm(6.95, "halfUp", "both", 0.25), cue.body(6.95, { lean: -0.06, dur: 0.25 }), cue.face(7.0, { smile: -0.2, brow: 0.9, eyes: 1.4 }),
          cue.look(7.0, [-0.18, 0.4, 0.65], 0.25),
          cue.body(8.0, { lean: 0.08, dur: 0.4 }), cue.arm(8.0, { world: restOnMill }, "R", 0.4), cue.arm(8.0, "hang", "L", 0.4), cue.face(9.2, { smile: -0.4, brow: 0, eyes: 0.9 }),
        ]) },
        w3: { who: ROLES.worker3, ...stand(3.3, 0.05, LEFT, (A) => [
          cue.walk(0.5, [SPOT[2], 0.05]), cue.turn(2.4, FRONT, 0.3),
          cue.look(2.6, (t) => A.w2.spot(t), 0.3), cue.face(2.6, { smile: 0.9 }),
          cue.body(3.3, { lean: 0.1, dur: 0.3 }), cue.look(3.4, [SPOT[2], BENCH.top, BENCH.z], 0.3), cue.face(3.6, { smile: 0.3 }),
          cue.arm(3.4, { world: sawHand }, "R", 0.3), cue.arm(3.4, { world: [SPOT[2] + 0.17, BENCH.top + 0.08, 0.36] }, "L", 0.3),
          cue.arm(7.25, { world: feedRight }, "R", 0.5), cue.arm(7.25, "hang", "L", 0.4),
          cue.look(7.3, [1.19, 1.0, BENCH.z], 0.3), cue.face(7.4, { smile: -0.2, brow: 0.8, eyes: 1.3 }),
          cue.look(8.6, [0.95, 0.72, BENCH.z], 0.3), cue.face(9.2, { smile: -0.4, brow: 0, eyes: 0.9 }),
        ]) },
      },
      draw(d, s) {
        const u = s.u;
        const { yellow, w2, w3 } = s.j;
        const z = BENCH.z;
        // One roof.
        shed(d, -1.52, 1.52, { lift: 2.3 * Math.max(0, 1 - s.pop(0.1, 0.45)), smoke: u > 7.8 ? u : -1 });
        [["把人合起来", 0.9, 3.0], ["把活拆开", 3.2, 6.8], ["交给机器", 7.0, 99]].forEach(([text, t0, t1]) => s.label([0, 2.15, -0.25], text, { size: 3.4, bg: true, alpha: s.show(t0, t1, 0.2) }));
        // One bench; then three, a motion each.
        const apart = s.ramp(3.1, 3.6);
        const mill = s.pop(6.9, 0.4);
        if (apart < 0.02) d.box({ at: [0, 0, z], size: [2.67, BENCH.top, BENCH.depth], fill: WOOD }, { width: 0.9 });
        else SPOT.forEach((x, i) => { if (i !== 1 || mill <= 0) d.box({ at: [x, 0, z], size: [lerp(0.89, 0.7, apart), BENCH.top, BENCH.depth], fill: WOOD }, { width: 0.9 }); });
        const cut = s.show(3.0, 3.7, 0.15);
        if (cut > 0) for (const x of [-0.445, 0.445]) dash(d, [x, 0, z + 0.15], [x, 0.85, z + 0.15], { color: RUST, width: 1.2, alpha: cut });
        const hold = s.pop(3.4, 0.3);
        const give = s.ramp(7.2, 7.7);
        const lift = 0.14 * Math.sin(Math.PI * give);
        const frame = s.pop(7.0, 0.3);
        const hz = TAU * BY_MILL * u;
        if (mill > 0) {
          // The machine, where the middle bench was; its wheel now turns by itself.
          machine(d, [0, 0, z], 1.25 * mill, u * 2.2, { smoke: false });
        } else if (hold > 0) {
          d.line([CRANK[0], BENCH.top, CRANK[2]], CRANK, { width: 1.1, color: BROWN });
          wheel(d, CRANK, 0.14 * hold, -TAU * 0.9 * u);
          if (w2) d.line(CRANK, [w2.handR[0], w2.handR[1], CRANK[2]], { width: 1.1, color: BROWN });
        }
        const pivotL = [-1.19, 1.0, z];
        const pivotR = [1.19, 1.0, z];
        if (frame > 0) for (const p of [pivotL, pivotR]) {
          d.line([p[0], BENCH.top, z], [p[0], lerp(BENCH.top, p[1], frame), z], { width: 1.2 });
          wheel(d, [p[0], lerp(BENCH.top, p[1], frame), z + 0.004], 0.06 * frame, -hz);
        }
        const belts = s.show(7.7);
        if (belts > 0) {
          const hub = [-0.175 * 1.25, 0.375 * 1.25, z + 0.225];
          for (const p of [pivotL, pivotR]) for (const side of [-1, 1]) {
            const len = Math.hypot(p[0] - hub[0], p[1] - hub[1]);
            const n = [(-(p[1] - hub[1]) / len) * side, ((p[0] - hub[0]) / len) * side];
            d.line([hub[0] + n[0] * 0.25, hub[1] + n[1] * 0.25, hub[2]], [p[0] + n[0] * 0.06, p[1] + n[1] * 0.06, p[2]], { width: 0.5, alpha: 0.75 * belts });
          }
        }
        if (hold > 0 && yellow && w3) {
          // The hammer: in his hand, then on the machine's arm.
          const swing = 0.2 + 0.85 * (1 - stroke(u, BY_MILL));
          const grip = mix(yellow.handR, pivotL, give);
          const tip = mix([yellow.handR[0] + 0.2 * hold, yellow.handR[1] - 0.02, yellow.handR[2]], [pivotL[0] + 0.3 * Math.cos(swing), pivotL[1] - 0.3 * Math.sin(swing), z], give);
          hammer(d, [grip[0], grip[1] + lift, grip[2]], [tip[0], tip[1] + lift, tip[2]]);
          // The saw, likewise.
          const slide = 0.07 * Math.sin(hz);
          const blade = mix([w3.handR[0] + 0.02, w3.handR[1], w3.handR[2]], [0.74 + slide, 0.745, z], give);
          saw(d, [blade[0], blade[1] + lift, blade[2]]);
          if (give >= 1) d.line([pivotR[0] + 0.06 * Math.cos(hz), pivotR[1] + 0.06 * Math.sin(hz), z], [blade[0] + 0.34, blade[1], z], { width: 0.9 });
          // What they work on.
          const fed = (u * BY_MILL) % 1;
          const blankX = give < 1 ? SPOT[0] : lerp(-0.76, -1.04, clamp01((fed - 0.1) / 0.7));
          d.box({ at: [blankX, BENCH.top, z], size: [0.14, 0.045, 0.12], fill: CREAM }, { width: 0.7 });
          d.box({ at: [give < 1 ? 0.99 : lerp(0.78, 0.95, clamp01((fed - 0.1) / 0.7)), BENCH.top, z], size: [0.09, 0.07, 0.22], fill: CREAM }, { width: 0.7 });
        }
      },
    },
    // 5. The dear machine must never stand idle: it runs round the clock and stretches the day,
    // until the law nails the day down. After that every hour is packed tighter.
    {
      dur: 13,
      say: "机器越贵越怕闲着，反倒把工作日拉长——上一集的法律就是这样逼出来的。钉住以后，改成把每一小时塞满。",
      box: HIGHW,
      cast: {
        yellow: stand(-0.8, 0.2, LEFT, [
          cue.arm(-1, tend), cue.look(-1, [-1.3, 0.5, -0.3]), cue.face(-1, { smile: 0 }),
          cue.look(5.5, [0.5, 2.9, 0], 0.25), cue.look(6.5, [-1.3, 0.5, -0.3], 0.3),
          cue.arm(7.4, rush), cue.face(7.6, { smile: -0.5, brow: 0.8, eyes: 1.3 }),
          cue.turn(8.1, RIGHT, 0.3), cue.look(8.1, [-0.3, 0.5, -0.3], 0.2),
          cue.turn(9.2, LEFT, 0.3), cue.look(9.2, [-1.3, 0.5, -0.3], 0.2),
          cue.turn(10.3, RIGHT, 0.3), cue.look(10.3, [-0.3, 0.5, -0.3], 0.2),
          cue.turn(11.4, LEFT, 0.3), cue.look(11.4, [-1.3, 0.5, -0.3], 0.2),
        ]),
        woman: { who: ROLES.woman, ...stand(2.6, 0.5, LEFT, [
          cue.face(-1, { smile: -0.2 }), cue.walk(0.4, [0.25, 0.2]), cue.turn(2.25, RIGHT, 0.3), cue.look(2.3, [0.7, 0.5, -0.3], 0.3),
          cue.arm(2.5, tend), cue.arm(7.5, rush), cue.face(7.7, { smile: -0.5, brow: 0.6 }),
        ]) },
        child: { who: ROLES.child, ...stand(3.1, 0.55, LEFT, [
          cue.walk(0.7, [1.15, 0.25]), cue.look(2.4, [0.7, 0.5, -0.3], 0.3), cue.arm(2.6, tend), cue.arm(7.6, rush),
        ]) },
        blue: stand(1.55, 0.05, 0.9, [
          cue.arm(0.1, "hail", "L", 0.3), cue.look(-1, [2.6, 1.3, 0.5]), cue.face(-1, { smile: 0.4 }),
          cue.turn(1.6, -1.0, 0.5), cue.arm(1.7, "reach", "R", 0.3), cue.arm(1.7, "swing", "L"), cue.look(1.7, [0.7, 0.8, -0.3], 0.3),
          cue.arm(3.2, "hip", "both", 0.3), cue.face(3.2, { smile: 0.9 }), cue.look(3.4, [0.6, 2.63, 0], 0.4),
          cue.body(5.65, { lean: -0.12, dur: 0.2 }), cue.face(5.65, { smile: -0.6, brow: 1, eyes: 1.5, open: 0.6 }), cue.arm(5.65, "out", "both", 0.2),
          cue.body(6.6, { lean: 0, dur: 0.4 }), cue.face(6.7, { open: 0, brow: -0.8, smile: -0.4, eyes: 1 }), cue.arm(6.7, "scratch", "R"),
          cue.face(7.3, { smile: 0.9, brow: 0.2 }), cue.arm(7.3, "bigWave", "R", 0.25), cue.arm(7.3, "hip", "L"), cue.look(7.3, [-0.3, 0.8, -0.3], 0.3),
          cue.arm(9.6, "hip", "both", 0.3), cue.look(9.8, [-0.2, 2.63, 0], 0.4),
        ]),
      },
      draw(d, s) {
        const u = s.u;
        // The wheels: steady, then faster.
        const turn = u + 1.5 * spedUp(u, 7.2, 8.0);
        machine(d, [-1.3, 0, -0.45], 0.85, turn, { smoke: false });
        machine(d, [0.7, 0, -0.45], 0.85, turn + 0.4, { smoke: false });
        const more = s.pop(7.5, 0.35);
        if (more > 0) machine(d, [-0.3, 0, -0.45], 0.85 * more, turn + 0.9, { smoke: false });
        // A clock that goes round and round, day and night.
        const face = 1 - s.ramp(6.0, 6.4);
        if (face > 0.02) {
          const hours = u * 9;
          clock(d, [-1.42, 2.63, 0], 0.2 * face, hours, { color: Math.floor(hours / 12) % 2 ? tint(GREY, 0.8) : PAPER });
        }
        s.label([-1.42, 2.3, 0], "昼夜不停", { size: 2.8, alpha: s.show(0.5, 5.6) });
        // The day: pulled longer and longer, then nailed at ten.
        const cell = [0.15, 0.26];
        const [x0, y0] = [-1.0, 2.5];
        const nailed = u > 5.6;
        const cells = nailed ? 10 : 12 + 4 * s.ramp(1.0, 4.6);
        const b = day(d, [x0, y0, 0], 16, 6, { cell, upto: cells });
        s.label([x0 + 0.02, y0 + 0.43, 0], "一天", { size: 2.9, align: "left" });
        if (!nailed && cells > 12.2) arrow(d, [b.right + 0.04, y0 + 0.13, 0], [b.right + 0.22, y0 + 0.13, 0], { color: RUST, width: 1.2, head: 0.08 });
        s.label([b.right - 0.12, y0 + 0.43, 0], "拉长", { size: 2.9, color: RUST, alpha: s.show(1.6, 5.4) });
        const tipX = x0 + 10 * cell[0];
        if (u > 5.3) {
          const drop = clamp01((u - 5.3) / 0.3) ** 2;
          nail(d, [tipX, lerp(y0 + 1.2, y0 + cell[1], drop), 0], 1.15);
        }
        if (nailed && u < 6.4) {
          // What was beyond ten breaks off.
          const k = (u - 5.6) / 0.8;
          for (let i = 0; i < 6; i++) rect(d, [tipX + 0.03 + i * cell[0] + k * 0.25, y0 - k * k * 0.9 - i * k * 0.05, 0], cell[0], cell[1], tint(BLUE, 1 - k), { outline: 0.7, alpha: 1 - k });
        }
        s.label([tipX + 0.14, y0 + 0.5, 0], "法律", { size: 3, bg: true, align: "left", alpha: s.show(5.7) });
        // What is done in each hour: one, then three.
        for (let i = 0; i < Math.floor(cells + 1e-6); i++) {
          const k = s.pop(8.3 + i * 0.17, 0.25);
          const at = (f) => [x0 + (i + 0.5) * cell[0], y0 + cell[1] * f, 0.004];
          if (k <= 0) d.ball(at(0.5), 0.03, { fill: PAPER }, { width: 0.5 });
          else for (const f of [0.2, 0.5, 0.8]) d.ball(at(lerp(0.5, f, Math.min(1, k))), 0.03, { fill: PAPER }, { width: 0.5 });
        }
        s.label([x0 + 5 * cell[0], y0 - 0.2, 0], "每一小时塞满", { size: 2.9, bg: true, alpha: s.show(10.0) });
      },
    },
    // 6. Later still: the steam mill beside the hand loom. The weaver's cloth fetches no price and he
    // goes to market with empty hands; those the machine replaces inside come out to stand there too.
    {
      dur: 13,
      say: "织布人就是这样空了手的（这已是后来的事）：手工织布被蒸汽织机挤垮。厂里换下的人，一样站到门外。",
      box: HIGHW,
      cast: {
        yellow: stand(-1.3, 0.1, BACK, (A) => [
          cue.arm(-1, weave), cue.arm(2.9, "swing"), cue.turn(3.0, 0.9, 0.4), cue.look(3.1, [0.3, 0.3, -0.4], 0.3),
          cue.face(3.6, { smile: -0.4, brow: 0.7 }), cue.look(3.8, [-0.72, 0.2, 0.5], 0.3),
          cue.arm(4.5, "halfUp", "both", 0.4), cue.look(4.6, [-1.0, 0.9, 0.6], 0.3), cue.face(4.6, { smile: -0.7, brow: 0.9, eyes: 1.2 }),
          cue.arm(5.4, "swing"), cue.look(5.5, null), cue.walk(5.5, [-0.25, 0.3]),
          cue.turn(6.6, 0.3, 0.4), cue.arm(6.9, "out", "both", 0.4), cue.look(7.5, (t) => A.w2.spot(t), 0.3),
          cue.arm(9.0, "hang"), cue.look(10.2, [0.2, 0.3, 1], 0.5),
        ]),
        w2: { who: ROLES.worker2, hide: (u) => u < 7.3, ...stand(1.2, -1.0, FRONT, (A) => [
          cue.face(-1, { smile: -0.5, brow: 0.5 }), cue.walk(7.4, [0.42, 0.35], { via: [[1.2, -0.1]] }), cue.turn(8.9, -0.2, 0.3),
          cue.arm(9.1, "out", "both", 0.3), cue.look(9.2, (t) => A.yellow.spot(t), 0.3), cue.arm(10.6, "hang"), cue.look(10.8, [0.4, 0.3, 1], 0.5),
        ]) },
        w3: { who: ROLES.worker3, hide: (u) => u < 7.9, ...stand(1.2, -1.5, FRONT, [
          cue.face(-1, { smile: -0.5, brow: 0.5 }), cue.walk(8.0, [0.95, 0.3], { via: [[1.2, -0.1]] }), cue.turn(9.5, -0.3, 0.3),
          cue.look(9.6, [1.2, 0.5, -0.3], 0.3), cue.arm(10.0, "scratch", "R"), cue.look(11.2, [0.9, 0.3, 1], 0.5),
        ]) },
      },
      draw(d, s) {
        const u = s.u;
        loom(d, [-1.3, 0, -0.35], 1);
        cloth(d, [-0.72, 0, 0.5], 0.95);
        // The mill goes up beside him, and its cloth pours out.
        const up = s.pop(1.0, 0.5);
        if (up > 0) {
          factory(d, [0.3, 0, -1.0], 1.25 * up, u);
          const sign_ = gate(d, [1.2, 0, -0.4], 0.95 * up);
          s.label(sign_, "非公莫入", { size: 2.5, halo: false, alpha: s.show(1.5) });
        }
        s.label([0.02, 1.2, -1.0], "蒸汽织机", { size: 3, bg: true, alpha: s.show(1.7, 5.4) });
        [[-0.3, -0.45], [0.12, -0.3], [0.5, -0.5]].forEach(([x, z], i) => { const k = s.pop(2.2 + i * 0.3, 0.3); if (k > 0) cloth(d, [x, 0, z], 0.78 * k); });
        // His own fetches no price; the loom is done for.
        if (u > 3.6) sign(d, "x", [-0.6, 0.34, 0.66], 0.13 * s.pop(3.6), { width: 1.6, color: RUST });
        s.label([-0.62, 0.74, 0.5], "卖不出价", { size: 2.9, bg: true, alpha: s.show(3.8, 6.2) });
        if (u > 4.9) sign(d, "x", [-1.3, 0.75, 0.2], 0.3 * s.pop(4.9), { width: 1.8, color: RUST });
        s.label([0.2, 2.02, 0], "市场", { size: 3.4, bg: true, alpha: s.show(6.6) });
        // Inside, a machine has taken their place.
        const m = s.pop(9.6, 0.4);
        if (m > 0) machine(d, [1.2, 0, -0.22], 0.7 * m, u, { smoke: false });
      },
    },
    // 7. Two columns: the machine in itself, and the machine as it is used here.
    {
      dur: 11.5,
      say: "机器本身省时间、减轻劳动；照这里的用法，却延长工时、加重劳动。毛病不在机器，在拿它做什么。",
      box: HIGH,
      cast: {
        yellow: stand(-1.15, 0.15, RIGHT, [
          cue.arm(-1, idle, "R"), cue.arm(-1, "hip", "L"), cue.look(-1, [-0.6, 0.5, -0.3]), cue.face(-1, { smile: 0.5 }),
          cue.look(1.3, [-0.9, 2.56, 0], 0.4), cue.face(2.6, { smile: 1 }), cue.look(4.2, [-0.6, 0.5, -0.3], 0.4),
        ]),
        twin: { who: "yellow", ...stand(0.38, 0.15, RIGHT, [
          cue.arm(-1, tend), cue.look(-1, [0.9, 0.5, -0.3]), cue.face(-1, { smile: -0.1 }),
          cue.arm(4.8, rush), cue.body(5.0, { lean: 0.2, dur: 1.4 }), cue.face(5.4, { smile: -0.7, eyes: 0.7, brow: 0.6 }),
        ]) },
        blue: stand(1.32, 0.25, -0.9, [
          cue.arm(-1, "cross", "both"), cue.look(-1, [0.4, 1.2, 0.2]), cue.face(4.8, { smile: 0.8 }),
          cue.look(6.3, [0.75, 2.3, 0], 0.4), cue.look(8.6, [0.4, 1.2, 0.2], 0.4), cue.arm(9.4, "hip", "both", 0.4),
        ]),
      },
      draw(d, s) {
        const u = s.u;
        // The same machine on both sides.
        machine(d, [-0.6, 0, -0.45], 0.8, u, { smoke: false });
        machine(d, [0.9, 0, -0.45], 0.8, u, { smoke: false });
        dash(d, [0, 0, -0.45], [0, 1.85, -0.45], { alpha: 0.45 });
        const blame = s.show(9.3);
        s.label([-0.75, 3.0, 0], "机器本身", { size: 3.2, bg: true, alpha: s.show(0.3) });
        s.label([0.75, 3.0, 0], "在这里的用法", { size: 3.2, bg: true, alpha: s.show(0.5) * (1 - blame) });
        s.label([0.75, 3.0, 0], "在这里的用法", { size: 3.2, bg: true, color: RUST, alpha: blame });
        // Hours: fewer there, more here. Each bar keeps the outline of the ten it started from.
        const cell = [0.085, 0.2];
        const y = 2.48;
        s.label([0, y + 0.1, 0], "工时", { size: 2.8, alpha: s.show(0.9) });
        const fewer = 10 - 4 * s.ramp(1.3, 2.7);
        const ghost = [[-1.3, y, 0], [-0.45, y, 0], [-0.45, y + cell[1], 0], [-1.3, y + cell[1], 0]];
        ghost.forEach((p, i) => dash(d, p, ghost[(i + 1) % 4], { on: 0.045, off: 0.035, alpha: 0.55 }));
        const left = bar(d, [-1.3, y, 0], 10, () => TONE, { cell, upto: fewer });
        if (fewer < 9.4) arrow(d, [-0.48, y + 0.1, 0], [left.right + 0.04, y + 0.1, 0], { color: RUST, width: 1.1, head: 0.07 });
        const longer = 10 + 3 * s.ramp(5.0, 6.4);
        const right = bar(d, [0.28, y, 0], 13, (i) => (i < 10 ? TONE : tint(RUST, 0.4)), { cell, upto: longer });
        if (longer > 10.6) arrow(d, [0.28 + 10 * cell[0], y + cell[1] + 0.08, 0], [right.right, y + cell[1] + 0.08, 0], { color: RUST, width: 1.1, head: 0.07 });
        // Labour: lighter there, heavier here.
        s.label([0, 2.1, 0], "劳动", { size: 2.8, alpha: s.show(0.9) });
        const lighter = s.ramp(2.9, 3.9);
        const heavier = s.ramp(6.6, 7.6);
        weight(d, [-0.78, 1.98, 0], 1 - 0.45 * lighter);
        weight(d, [0.72, 1.98, 0], 1 + 0.45 * heavier);
        if (lighter > 0.3) arrow(d, [-0.46, 2.26, 0], [-0.46, 2.26 - 0.22 * lighter, 0], { color: RUST, width: 1.2, head: 0.08 });
        if (heavier > 0.3) arrow(d, [1.1, 2.0, 0], [1.1, 2.0 + 0.26 * heavier, 0], { color: RUST, width: 1.2, head: 0.08 });
        // Nothing wrong with the machine.
        for (const x of [-0.6, 0.9]) if (u > 8.3) sign(d, "v", [x, 0.98, -0.45], 0.12 * s.pop(8.3 + (x > 0 ? 0.3 : 0)), { width: 1.6 });
      },
    },
    // 8. Knocking-off time: the queue at the pay window.
    {
      dur: 7.5,
      say: "一天里有一半是白干，工人自己怎么不觉得？",
      box: HIGHW,
      cast: {
        w2: { who: ROLES.worker2, ...stand(0.35, 0.1, RIGHT, [
          cue.arm(0.2, "reach", "R", 0.3), cue.look(-1, [0.8, 1.1, 0]), cue.arm(1.0, "chest", "R", 0.3), cue.look(1.0, [0.5, 1.0, 0.5], 0.3), cue.face(1.1, { smile: 0.9 }),
          cue.walk(1.4, [-2.9, 0.85], { via: [[0.05, 0.75]] }),
        ]) },
        yellow: stand(-0.2, 0.1, RIGHT, [
          cue.look(-1, [0.8, 1.1, 0]), cue.walk(2.0, [0.35, 0.1]), cue.arm(2.8, "reach", "R", 0.3), cue.arm(3.5, "chest", "R", 0.3),
          cue.turn(4.0, 0.6, 0.4), cue.look(3.7, [0.55, 1.0, 0.6], 0.3), cue.face(3.8, { smile: 1 }), cue.hop(4.6, 0.06),
        ]),
        w3: { who: ROLES.worker3, ...stand(-0.75, 0.1, RIGHT, [cue.look(-1, [0.8, 1.1, 0]), cue.walk(2.4, [-0.2, 0.1])]) },
        woman: { who: ROLES.woman, ...stand(-1.3, 0.1, RIGHT, [cue.look(-1, [0.8, 1.1, 0]), cue.face(-1, { smile: 0.2 }), cue.walk(2.8, [-0.75, 0.1])]) },
        clerk: { who: ROLES.manager, ...stand(1.2, 0, LEFT, [
          cue.arm(-1, { world: [0.84, 1.1, 0.05] }, "L"), cue.look(-1, [0.4, 1.3, 0.1]),
          cue.arm(1.1, "halfUp", "L", 0.3), cue.arm(2.4, { world: [0.84, 1.1, 0.05] }, "L", 0.3), cue.arm(3.6, "halfUp", "L", 0.3),
        ]) },
      },
      draw(d, s) {
        const { w2, yellow, clerk } = s.j;
        payWindow(d, 0.8);
        s.label([1.19, 2.27, 0], "工资", { size: 3.2, bg: true });
        // The day they have just worked.
        const b = day(d, [-1.1, 2.5, 0], 10, 4);
        s.label([-1.1, 2.94, 0], "一天", { size: 3, align: "left" });
        s.label([b.right - 0.05, 2.96, 0], "下班", { size: 3, bg: true, alpha: s.show(0.3) });
        brace(d, b.x(4), b.right, 2.42);
        s.label([b.x(7) - 0.12, 2.25, 0], "白干", { size: 2.9, alpha: s.show(0.6) });
        if (s.u > 5.0) sign(d, "?", [b.x(7) + 0.2, 2.22, 0], 0.1 * s.pop(5.0), { width: 1.4, color: RUST });
        // Envelopes across the ledge, one each.
        const k1 = s.ramp(0.5, 1.0);
        const k2 = s.ramp(3.0, 3.5);
        if (w2 && s.u < 3.4) envelope(d, fly(held(clerk, "L", 0.02), held(w2, "R", 0.03), k1, 0.06));
        if (s.u > 2.3) envelope(d, fly(held(clerk, "L", 0.02), held(yellow, "R", 0.03), k2, 0.06));
        for (let i = 0; i < 3; i++) envelope(d, [1.02, 1.03 + i * 0.012, -0.1 + i * 0.02], 0.9);
      },
    },
  ],
});
