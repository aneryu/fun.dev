// Episode 13 (Capital III, ch. 37-47): the landlord. A waterfall nobody can build, four fields
// that yield 1, 2, 3 and 4 for the same outlay, a gate on the worst field, a sluice on the pipe
// to the pool, and what a piece of land sells for.

import { BLUE, BROWN, CREAM, FRONT, GREY, INK, LEFT, ORANGE, PAPER, RIGHT, ROLES, RUST, TONE, YELLOW, cue, episode, fly, held, lerp, mix, stand, tint } from "./kit.js";
import { P, bag, circle, clock, coin, coins, crate, factory, fence, gear, heap, plot, rect, sack, sheet, sign, tub, waterfall } from "./props.js";

const TAU = Math.PI * 2;
const EARTH = tint(BROWN, 0.28);
const WATER = tint(BLUE, 0.55);
const PALE = tint(BLUE, 0.42); // the usual profit; full blue is what comes on top of it
const RENT = tint(BLUE, 0.5); // behind the word "rent"
const UP = { cam: { raise: 2.2 } }; // seen a little from above, so the ground shows

function dashed(d, a, b, opts = {}, dash = 0.07, gap = 0.05) {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (dash + gap)));
  for (let i = 0; i < n; i++) d.line(mix(a, b, i / n), mix(a, b, Math.min(1, (i + dash / (dash + gap)) / n)), opts);
}

// ---- the waterfall and the mills (beats 1-3) -------------------------------------------------------

const U = 0.021; // metres of bar per unit of price
const X0 = -1.5;
const BW = 10 * U; // the block of 10
const BH = 0.2;
const COAL = [-1.36, -0.89, -0.42];
const work = { at: [0.25, -0.25, 0.75], pole: [0.3, -1, 0], wave: { amp: [0.16, 0.03, 0], freq: 2.2 } };

// A water wheel standing in the picture plane; `c` is its hub.
function wheel(d, c, r, turn) {
  d.poly(circle(c, r, r, 20).slice(0, 20), PAPER);
  d.stroke(circle(c, r, r, 20), { width: 0.9 });
  for (let i = 0; i < 6; i++) {
    const a = turn + (i / 6) * TAU;
    const q = [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2] + 0.003];
    d.line([c[0], c[1], c[2] + 0.003], q, { width: 0.5 });
    d.line([q[0] - Math.sin(a) * r * 0.24, q[1] + Math.cos(a) * r * 0.24, q[2]], [q[0] + Math.sin(a) * r * 0.24, q[1] - Math.cos(a) * r * 0.24, q[2]], { width: 0.9 });
  }
  d.ball([c[0], c[1], c[2] + 0.006], r * 0.14, { fill: INK }, { width: 0.3 });
}

// The waterfall of the prop box, with rocks on its lip, spray at its foot and a pool.
function cascade(d, at, sc, time) {
  waterfall(d, at, sc, time);
  const p = P(at, sc);
  d.quad(p(-0.12, 0, 0.004), p(0.12, 0, 0.004), p(0.12, 1.3, 0.004), p(-0.12, 1.3, 0.004), WATER);
  for (const k of [-1, 1]) {
    const rock = [p(k * 0.3, 1.3), p(k * 0.12, 1.3), p(k * 0.15, 1.39), p(k * 0.26, 1.42)];
    d.poly(rock, TONE);
    d.stroke([...rock, rock[0]], { width: 0.8 });
  }
  d.groundEllipse(p(0, 0, 0.2), 0.4 * sc, 0.2 * sc, 0, WATER, 0.012);
  for (let i = 0; i < 4; i++) {
    const k = (time * 0.7 + i / 4) % 1;
    d.ball(p(-0.12 + i * 0.08, 0.03 + 0.12 * k, 0.03), (0.03 + 0.035 * k) * sc, { fill: PAPER }, { width: 0.5, alpha: 1 - k });
  }
}

// The landlord's ground, the waterfall on it and the mill its water drives. `falls` and `mill`
// are where they stand along x; `grown` pops the mill in; `turn` is how far its wheel has gone round.
function site(d, s, { falls = 1.26, mill = 0.5, grown = 1, turn = s.u * 2.2, land = [-0.22, 1.66] } = {}) {
  plot(d, land[0], land[1], -0.86, 0.9, EARTH);
  cascade(d, [falls, 0, -0.5], 1.1, s.u);
  if (grown <= 0) return;
  factory(d, [mill, 0, -0.5], 0.55 * grown, 0, { smoke: false });
  const hub = [mill + 0.37, 0.19 * grown, -0.44];
  // Where the two stand apart, a trough carries the water over.
  const lip = falls - 0.33;
  if (lip - hub[0] > 0.25) {
    const q = [[lip, 0.56, -0.47], [lip, 0.49, -0.47], [hub[0], 0.385, -0.47], [hub[0], 0.455, -0.47]];
    d.quad(...q, WATER);
    d.outline(q, { width: 0.7 });
    for (const k of [0.3, 0.7]) d.line([lerp(lip, hub[0], k), 0, -0.47], [lerp(lip, hub[0], k), lerp(0.49, 0.385, k), -0.47], { width: 0.7 });
  }
  wheel(d, hub, 0.17 * grown, -turn);
}

// One row of the price diagram, 115 long: the cost, then what is left. parts: [[amount, colour, k]].
function row(d, y, parts, frame = 1) {
  if (frame > 0.01) rect(d, [X0, y, 0], 115 * U * frame, 0.26, PAPER);
  let x = X0;
  const mids = [];
  for (const [amount, color, k = 1] of parts) {
    if (k > 0.01) rect(d, [x, y, 0.002], amount * U * Math.min(1, k), 0.26, color);
    mids.push([x + (amount * U) / 2, y + 0.13, 0]);
    x += amount * U;
  }
  return mids;
}
// The block of 10, by its middle.
const ten = (d, c, k = 1) => rect(d, [c[0] - (BW * k) / 2, c[1] - (BH * k) / 2, c[2]], BW * k, BH * k, BLUE);
const hands = (j) => mix(held(j, "L"), held(j, "R"), 0.5);

// ---- the fields (beats 4-5) --------------------------------------------------------------------------

const PX = [-1.27, -0.71, -0.15, 0.41]; // four plots, worst to best
const SOIL = [0.16, 0.24, 0.32, 0.4].map((k) => tint(BROWN, k));
const SK = 0.72; // sack size on the plots
const STEP = 0.3;
const GW = 0.4; // width of the blocks a price is made of
// What a sack from the worst field has to fetch: cost, the usual profit, and (later) rent.
// Returns where the tag goes.
function gauge(d, s, at, { profit = 1, rent = 0, names = [1, 1, 1] } = {}) {
  const [x, y] = at;
  rect(d, [x - GW / 2, y, 0], GW, 0.26, GREY);
  s.label([x, y + 0.13, 0], "成本", { size: 2.6, alpha: names[0] });
  let top = y + 0.26;
  if (profit > 0.01) {
    rect(d, [x - GW / 2, top, 0], GW, 0.17 * profit, PALE);
    s.label([x, top + 0.085, 0], "平均利润", { size: 2.4, alpha: names[1] * (profit > 0.9 ? 1 : 0) });
    top += 0.17 * profit;
  }
  if (rent > 0.01) {
    rect(d, [x - GW / 2, top, 0], GW, 0.17 * rent, BLUE);
    s.label([x, top + 0.085, 0], "地租", { size: 2.6, alpha: names[2] * (rent > 0.9 ? 1 : 0) });
    top += 0.17 * rent;
  }
  return [x, top + 0.13, 0];
}

// ---- the pool (beat 6) -------------------------------------------------------------------------------

// A channel along a path in the picture plane.
function pipe(d, pts, w, z = -0.06) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = [(-(b[1] - a[1]) / len) * (w / 2), ((b[0] - a[0]) / len) * (w / 2)];
    const q = [[a[0] + n[0], a[1] + n[1], z], [b[0] + n[0], b[1] + n[1], z], [b[0] - n[0], b[1] - n[1], z], [a[0] - n[0], a[1] - n[1], z]];
    d.quad(...q, PAPER);
    d.line(q[0], q[1], { width: 0.7 });
    d.line(q[3], q[2], { width: 0.7 });
  }
}
// The point a distance `run` along a path, and the way the path points there.
function along(pts, run) {
  for (let i = 0; i < pts.length - 1; i++) {
    const len = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    if (run <= len || i === pts.length - 2) {
      const k = Math.min(1, run / len);
      return { at: [lerp(pts[i][0], pts[i + 1][0], k), lerp(pts[i][1], pts[i + 1][1], k)], dir: [(pts[i + 1][0] - pts[i][0]) / len, (pts[i + 1][1] - pts[i][1]) / len], done: run > len };
    }
    run -= len;
  }
  return null;
}
const pathLength = (pts) => pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);

// ---- the four incomes (beat 8, the prologue's picture) -------------------------------------------------

const ROW = [-1.2, -0.4, 0.4, 1.2];
const NAMES = ["工资", "利润", "利息", "地租"];
const HEAPS = [6, 22, 12, 16];

export default episode({
  id: "kapital-13",
  no: 13,
  title: "地主",
  beats: [
    // 1. The last one at the pool stands on his land. Coal mills and one by a waterfall: the same price, 10 more.
    {
      dur: 13,
      say: "他不出力也不出钱。先看一条瀑布：同样的货卖同样的价，靠瀑布的厂多赚 10。",
      ...UP,
      cast: {
        landlord: { who: ROLES.landlord, ...stand(0.08, 0.3, FRONT, [
          cue.arm(-1, "cross"), cue.face(-1, { smile: 0.4 }),
          cue.arm(2.0, "out", "both", 0.3), cue.face(2.0, { smile: 0.7, brow: 0.5 }),
          cue.turn(3.9, RIGHT, 0.45), cue.arm(3.9, "hip", "L", 0.3), cue.arm(4.0, { world: [1.0, 1.15, -0.3] }, "R", 0.35), cue.look(3.9, [1.2, 1.2, 0.3], 0.3),
          cue.turn(5.5, 0.15, 0.5), cue.arm(5.5, "hip", "both", 0.4), cue.look(5.7, [-0.5, 2.7, 2.2], 0.4),
          cue.look(8.3, [0, 2.5, 2.2], 0.4), cue.look(10.0, [0.5, 2.4, 2.0], 0.25),
          cue.face(10.3, { smile: 1, eyes: 1.4, brow: 0.7 }), cue.arm(10.5, "chest", "both", 0.3), cue.arm(11.5, { world: [0.5, 2.1, 0.3] }, "R", 0.4),
        ]) },
      },
      draw(d, s) {
        site(d, s, { grown: s.pop(5.05, 0.35) });
        COAL.forEach((x, i) => { const k = s.pop(4.3 + i * 0.25, 0.3); if (k > 0) factory(d, [x, 0, -0.5], 0.42 * k, s.u + i * 0.7); });
        // The same goods from both.
        const c = s.pop(5.5, 0.3);
        if (c > 0) { crate(d, [COAL[1], 0, 0.15], 0.8 * c); crate(d, [0.5, 0, 0.15], 0.8 * c); }
        s.label([0.08, 2.04, 0.3], "地主", { size: 3.4, bg: true, alpha: s.show(1.7, 3.9) });
        s.label([-0.5, 1.2, 0.3], "不出力", { size: 3, bg: true, alpha: s.show(2.1, 3.7) });
        s.label([0.66, 1.2, 0.3], "不出钱", { size: 3, bg: true, alpha: s.show(2.7, 3.8) });
        s.label([1.26, 1.68, -0.5], "瀑布", { size: 3, bg: true, alpha: s.show(4.1) });
        // Two rows: what each kind of mill sells for, what it costs, what is left.
        const grow = s.ramp(5.7, 6.5);
        const yA = 2.54;
        const yB = 1.97;
        const a = row(d, yA, [[100, GREY, s.ramp(7.3, 8.0)], [15, PALE, s.pop(9.2, 0.3)]], grow);
        const b = row(d, yB, [[90, GREY, s.ramp(8.2, 8.9)], [10, BLUE, s.pop(10.0, 0.3)], [15, PALE, s.pop(9.2, 0.3)]], grow);
        s.label([X0, yA + 0.4, 0], "烧煤的厂", { size: 2.8, align: "left", alpha: s.show(5.7) });
        s.label([X0, yB + 0.4, 0], "靠瀑布的厂", { size: 2.8, align: "left", alpha: s.show(5.7) });
        const end = X0 + 115 * U;
        if (s.u > 6.5) dashed(d, [end, yA, 0], [end, yB + 0.26, 0], { width: 0.6, alpha: 0.6 * s.ramp(6.5, 6.9) });
        s.label([end + 0.07, yA + 0.13, 0], "卖 115", { size: 3.2, align: "left", alpha: s.show(6.5) });
        s.label([end + 0.07, yB + 0.13, 0], "卖 115", { size: 3.2, align: "left", alpha: s.show(6.7) });
        s.label(a[0], "成本 100", { size: 3, alpha: s.show(7.9) });
        s.label([X0 + 45 * U, yB + 0.13, 0], "成本 90", { size: 3, alpha: s.show(8.8) });
        s.label([b[1][0], yB + 0.43, 0], "多赚 10", { size: 3.2, bg: true, alpha: s.show(10.2) });
      },
    },
    // 2. Any other edge is copied by every mill and levelled out; a waterfall cannot be built.
    {
      dur: 12.5,
      say: "别的多赚，迟早被竞争抹平（第 5 集）。瀑布不行——花多少本钱，也造不出一条瀑布。",
      ...UP,
      cast: {
        boss2: { who: ROLES.boss2, ...stand(-1.32, 0.3, RIGHT, [
          cue.arm(-1, "carry", "R"), cue.look(-1, [-1.2, 2.7, 2.0]), cue.look(4.8, [-0.55, 0.9, 0.3], 0.4),
          cue.arm(6.0, "reach", "L", 0.3), cue.face(6.0, { smile: 0.5 }),
          cue.arm(8.3, "out", "both", 0.3), cue.face(8.3, { smile: -0.7, brow: 0.8 }), cue.arm(9.8, "scratch", "L", 0.4),
        ]) },
        blue: stand(0.1, 0.35, -0.7, [
          cue.arm(-1, "halfUp", "R"), cue.arm(-1, "hip", "L"), cue.face(-1, { smile: 0.4, brow: 0 }), cue.look(-1, [-1.2, 2.7, 2.0]),
          cue.look(4.9, [-0.6, 0.9, 0.3], 0.4), cue.face(6.2, { smile: -0.2, brow: 0.6 }),
          cue.face(8.5, { smile: 1, brow: 0 }), cue.look(9.2, [0.1, 1.0, 1.2], 0.4), cue.hop(8.8, 0.06),
        ]),
      },
      draw(d, s) {
        const { boss2, blue } = s.j;
        // Above: one mill finds a trick and earns more; the others copy it; the extra is gone.
        const y = 2.02;
        const TOPX = [-1.2, -0.4, 0.4, 1.2];
        d.line([-1.55, y, 0], [1.55, y, 0], { width: 0.6, alpha: 0.6 });
        const from = [TOPX[0] - 0.1, y + 0.72, 0.01];
        TOPX.forEach((x, i) => {
          factory(d, [x, y, 0], 0.4, s.u + i * 0.6);
          const k = i === 0 ? s.pop(0.7, 0.3) : s.ramp(1.3 + i * 0.5, 1.8 + i * 0.5);
          if (k > 0) gear(d, i === 0 ? from : fly(from, [x - 0.1, y + 0.72, 0.01], k, 0.16), i === 0 ? 0.07 * k : 0.07, s.u * 2);
        });
        const born = s.pop(0.9, 0.3);
        const flat = 1 - s.ramp(3.5, 4.1);
        if (born > 0 && flat > 0.03) rect(d, [TOPX[0] + 0.02, y + 0.64, 0.01], 0.18 * born, 0.15 * flat, BLUE);
        else if (born > 0) d.line([TOPX[0] + 0.02, y + 0.64, 0.01], [TOPX[0] + 0.2, y + 0.64, 0.01], { width: 0.9 });
        s.label([-0.78, y + 0.72, 0], "新窍门", { size: 2.8, bg: true, alpha: s.show(1.0, 1.9) });
        s.label([TOPX[0] + 0.11, y + 0.86, 0], "抹平", { size: 3, bg: true, alpha: s.show(4.0) });
        // Below: the one thing that cannot be copied.
        site(d, s);
        s.label([1.26, 1.68, -0.5], "瀑布", { size: 3, bg: true });
        const c = held(blue, "R", 0.1);
        ten(d, c);
        s.label([c[0], c[1], c[2] + 0.01], "10", { size: 2.8 });
        const there = [-0.55, 0, -0.5];
        const ghost = s.ramp(5.0, 5.7) * (s.u < 6.2 || s.u > 8.2 ? 1 : 0.55 + 0.45 * Math.sin(s.u * 14));
        if (ghost > 0) {
          const p = P(there, 1.1);
          const o = { width: 0.8, alpha: 0.75 * ghost };
          for (const [a, b] of [[p(-0.3, 0), p(-0.3, 1.3)], [p(-0.3, 1.3), p(0.3, 1.3)], [p(0.3, 1.3), p(0.3, 0)], [p(-0.12, 0), p(-0.12, 1.3)], [p(0.12, 0), p(0.12, 1.3)]]) dashed(d, a, b, o);
        }
        // His money goes in; nothing comes of it.
        const purse = [boss2.handR[0], boss2.handR[1] - 0.34, boss2.handR[2] + 0.02];
        bag(d, purse, 1);
        for (let i = 0; i < 5; i++) {
          const k = (s.u - 6.2 - i * 0.36) / 0.6;
          if (k > 0 && k < 1) coin(d, fly(held(boss2, "L", 0.05), [there[0], 0.75, -0.3], k, 0.4), 0.055);
        }
        if (s.u > 8.2) sign(d, "x", [there[0], 0.78, -0.3], 0.3 * s.pop(8.2), { width: 1.7, color: RUST });
        s.label([there[0], 1.68, -0.5], "造不出", { size: 3.2, bg: true, alpha: s.show(8.5) });
      },
    },
    // 3. The owner of the waterfall holds out his hand; the 10 is handed over and renamed.
    {
      dur: 12,
      say: "这 10 归了瀑布的主人，改名叫地租。瀑布没造出价值，它只是让这里的劳动更出活。",
      ...UP,
      cast: {
        yellow: stand(-1.22, 0.3, RIGHT, [
          cue.arm(-1, work), cue.look(-1, [-0.7, 0.4, 0.5]),
          cue.arm(10.0, "swing"), cue.look(10.0, [1.2, 1.3, 0.6], 0.4), cue.face(10.2, { smile: -0.2, brow: 0.8 }), cue.arm(10.6, "scratch", "R", 0.4),
        ]),
        blue: stand(0.36, 0.35, LEFT, [
          cue.look(-1, [-0.7, 0.8, 0.5]), cue.arm(0.8, "halfUp", "both", 0.3), cue.face(1.9, { smile: 0.9, brow: 0 }),
          cue.look(2.2, [1.2, 1.4, 0.6], 0.3), cue.face(2.3, { smile: -0.3, brow: 0.6 }), cue.turn(2.5, RIGHT, 0.5), cue.arm(2.95, "reach", "both", 0.3),
          cue.arm(3.8, "swing"), cue.face(3.8, { smile: -0.7, brow: 0.5 }),
          cue.turn(6.8, LEFT, 0.5), cue.look(6.8, [-0.7, 0.8, 0.5], 0.3), cue.arm(7.0, "halfUp", "both", 0.3),
          cue.turn(8.5, RIGHT, 0.5), cue.look(8.5, [1.2, 1.4, 0.6], 0.3), cue.arm(9.05, "reach", "both", 0.3), cue.arm(9.9, "swing"), cue.face(9.9, { smile: -0.6, eyes: 0.6 }),
        ]),
        landlord: { who: ROLES.landlord, ...stand(1.26, 0.3, LEFT, [
          cue.arm(-1, "hip", "both"), cue.look(-1, [0.3, 1.3, 0.6]), cue.face(-1, { smile: 0.5 }),
          cue.arm(1.9, "reach", "L", 0.4), cue.arm(3.75, "chest", "L", 0.35), cue.face(3.8, { smile: 1 }),
          cue.arm(8.4, "reach", "R", 0.4), cue.arm(9.95, "chest", "R", 0.35),
        ]) },
      },
      draw(d, s) {
        const { blue, landlord } = s.j;
        site(d, s, { falls: 0.62, mill: -0.55, land: [-1.02, 1.66], turn: s.u * 2.2 + Math.max(0, s.u - 4.8) * 1.4 });
        // What the worker turns out: a pile that grows faster than at the other mills.
        const SLOT = [[-0.86, 0], [-0.66, 0], [-0.76, 0.16], [-0.46, 0], [-0.56, 0.16], [-0.66, 0.32]];
        const WHEN = [-1, -1, 0.2, 5.0, 5.5, 6.0];
        SLOT.forEach(([x, y], i) => { const k = WHEN[i] < 0 ? 1 : s.pop(WHEN[i], 0.25); if (k > 0) crate(d, [x, y, 0.5], 0.65 * k); });
        s.label([-0.66, 0.78, 0.5], "更出活", { size: 3, bg: true, alpha: s.show(6.2) });
        // A block of 10: out of the pile, to the mill's owner, on to the owner of the waterfall.
        const relay = (t0, top, to) => {
          const u = s.u - t0;
          const out = [-0.72, top, 0.52];
          const mid = hands(blue);
          if (u < 0) return null;
          if (u < 0.7) return [out[0], out[1] - 0.25 * (1 - s.ramp(t0, t0 + 0.3)), out[2]];
          if (u < 1.4) return fly(out, mid, (u - 0.7) / 0.7, 0.5);
          if (u < 2.6) return mid;
          if (u < 3.2) return fly(mid, to, (u - 2.6) / 0.6, 0.15);
          return to;
        };
        const first = relay(0.4, 0.6, held(landlord, "L", 0.08));
        const second = relay(6.6, 0.75, held(landlord, "R", 0.2));
        if (first) ten(d, first);
        if (second) ten(d, second);
        if (first) {
          s.label([first[0], first[1], first[2] + 0.01], "10", { size: 2.8, alpha: 1 - s.ramp(3.7, 3.9) });
          s.label([first[0], first[1] + 0.32, first[2]], "地租", { size: 3.4, bg: RENT, alpha: s.show(3.9) });
        }
        s.label([1.26, 2.06, 0.3], "瀑布的主人", { size: 3, bg: true, alpha: s.show(1.5, 6.4) });
      },
    },
    // 4. Four plots, the same outlay, 1 to 4 sacks. The worst sets the price; the rest goes to the landlord.
    {
      dur: 14.5,
      say: "种地一样。最差的地也要够本、有平均利润，粮价就得照它定；好地多出来的，全归地主。",
      ...UP,
      cast: {
        landlord: { who: ROLES.landlord, ...stand(0.88, 0.35, -0.9, [
          cue.arm(-1, "cross"), cue.look(-1, [-0.4, 2.4, 2.0]), cue.look(2.2, [-0.4, 0.6, 0.6], 0.4),
          cue.look(4.9, [-1.2, 2.5, 1.6], 0.4), cue.look(7.0, [-0.2, 0.5, 0.6], 0.4), cue.face(8.0, { smile: 0.9, eyes: 1.3 }),
          cue.turn(8.6, 0.5, 0.5), cue.arm(8.6, "out", "both", 0.3), cue.look(8.8, [1.3, 0.5, 0.6], 0.4),
          cue.arm(11.3, "hip", "both", 0.4), cue.face(11.3, { smile: 1 }), cue.look(12.2, null, 0.4),
        ]) },
      },
      draw(d, s) {
        PX.forEach((x, i) => plot(d, x - 0.24, x + 0.24, -0.75, 0.15, SOIL[i], 3));
        // The same outlay on each.
        PX.forEach((x, i) => {
          const k = s.pop(0.6 + i * 0.2, 0.3);
          if (k <= 0) return;
          if (i === 0) gauge(d, s, [x, 2.2], { profit: s.ramp(4.8, 5.4), names: [s.show(4.6), s.show(5.3), 0] });
          else rect(d, [x - (GW / 2) * k, 2.2, 0], GW * k, 0.26 * k, GREY);
          const a = s.ramp(1.6 + i * 0.1, 2.0 + i * 0.1);
          if (a > 0) { d.line([x, 2.14, 0], [x, 2.14 - 0.36 * a, 0], { width: 0.8 }); if (a > 0.95) { d.line([x, 1.78, 0], [x - 0.06, 1.86, 0], { width: 0.8 }); d.line([x, 1.78, 0], [x + 0.06, 1.86, 0], { width: 0.8 }); } }
        });
        s.label([-0.43, 2.74, 0], "同样的投入", { size: 3.2, alpha: s.show(0.9, 6.0) });
        s.label([PX[0], 2.76, 0], "粮价", { size: 3.2, bg: true, alpha: s.show(6.2) });
        // The harvests: 1, 2, 3 and 4 sacks. The extra ones leave for the landlord's barn, top first.
        const BARN = [[1.14, 0], [1.32, 0], [1.5, 0], [1.23, 0.2], [1.41, 0.2], [1.32, 0.4]];
        let leaving = 0;
        const order = [[3, 3], [3, 2], [2, 2], [3, 1], [2, 1], [1, 1]];
        PX.forEach((x, i) => {
          for (let n = 0; n <= i; n++) {
            const k = s.pop(2.2 + n * 0.4 + i * 0.05, 0.3);
            if (k <= 0) continue;
            const home = [x, n * STEP, -0.3];
            const turn = order.findIndex(([a, b]) => a === i && b === n);
            const go = turn < 0 ? 0 : (s.u - 8.8 - turn * 0.4) / 0.65;
            if (go >= 1) { leaving++; continue; }
            const at = go > 0 ? fly(home, [BARN[turn][0], BARN[turn][1], -0.3], go, 0.45) : home;
            sack(d, at, SK * k * (go > 0 ? lerp(1, 0.7, go) : 1));
            if (n > 0 && s.u > 8.0) rect(d, [at[0] - 0.06, at[1] + 0.08, at[2] + 0.01], 0.12 * s.pop(8.0, 0.25), 0.11 * s.pop(8.0, 0.25), BLUE, { outline: 0.6 });
          }
          s.label([x, (i + 1) * STEP + 0.2, -0.3], `${i + 1} 份`, { size: 3, alpha: s.show(3.8 + i * 0.12, 8.3) });
        });
        // What one sack has to fetch on the worst plot, drawn across all four.
        const line = s.ramp(7.0, 7.8);
        if (line > 0) dashed(d, [-1.56, 0.345, -0.28], [lerp(-1.56, 0.72, line), 0.345, -0.28], { width: 1, color: RUST });
        // The landlord's barn.
        rect(d, [1.04, 0, -0.5], 0.56, 0.56, TONE);
        d.tri([0.98, 0.56, -0.5], [1.66, 0.56, -0.5], [1.32, 0.86, -0.5], tint(BROWN, 0.6));
        d.stroke([[0.98, 0.56, -0.5], [1.32, 0.86, -0.5], [1.66, 0.56, -0.5], [0.98, 0.56, -0.5]], { width: 0.9 });
        for (let i = 0; i < leaving; i++) {
          sack(d, [BARN[i][0], BARN[i][1], -0.3], SK * 0.7);
          rect(d, [BARN[i][0] - 0.06, BARN[i][1] + 0.06, -0.29], 0.12, 0.11, BLUE, { outline: 0.6 });
        }
        s.label([1.32, 1.08, -0.5], "地租", { size: 3.4, bg: RENT, alpha: s.show(11.3) });
      },
    },
    // 5. The worst plot is fenced too: no rent, no tilling. The price of grain goes up by that much.
    {
      dur: 11.5,
      say: "最差的地也不白给种：不交租，谁也别想种。粮价因此还得再高一截。",
      ...UP,
      cast: {
        farmer: { who: ROLES.farmer, ...stand(-1.55, 0.5, RIGHT, [
          cue.walk(0.2, [-0.55, 0.5]), cue.look(0.2, [0.4, 0.4, 0.2]), cue.look(2.3, [0.7, 1.6, 0.6], 0.4), cue.face(2.4, { smile: -0.3, brow: 0.8 }),
          cue.arm(3.0, "scratch", "R", 0.5), cue.arm(4.0, "halfUp", "R", 0.4), cue.look(4.0, [-0.3, 1.0, 0.8], 0.3), cue.arm(4.55, "reach", "R", 0.4), cue.look(4.6, [0.7, 1.4, 0.6], 0.3),
          cue.arm(5.6, "swing"), cue.look(5.7, [0.2, 1.0, 0.2], 0.4), cue.face(5.9, { smile: 0.4 }),
          cue.walk(6.5, [0.62, -0.45], { via: [[0.15, 0.3]] }), cue.look(6.5, null),
          cue.turn(9.0, 0.6, 0.6), cue.arm(9.2, work), cue.look(9.2, [0.9, 0.2, 0]),
        ]) },
        landlord: { who: ROLES.landlord, ...stand(0.72, 0.5, LEFT, [
          cue.arm(-1, "cross"), cue.look(-1, [-0.6, 1.3, 0.6]), cue.face(-1, { smile: 0, brow: -0.6 }),
          cue.arm(1.7, { at: [0.15, 0.2, 0.92], pole: [0.2, -1, 0] }, "L", 0.3), cue.arm(1.7, "hip", "R", 0.3),
          cue.arm(2.8, "halfUp", "L", 0.4), cue.arm(5.45, "chest", "L", 0.3), cue.face(5.4, { smile: 0.9, brow: 0 }),
          cue.look(5.8, [-1.1, 2.8, 2.0], 0.5), cue.look(7.4, [0.6, 0.6, -0.4], 0.5),
        ]) },
      },
      draw(d, s) {
        const { farmer, landlord } = s.j;
        plot(d, -1.6, -0.3, -0.85, -0.05, SOIL[1], 5);
        plot(d, -0.05, 1.45, -0.85, -0.05, SOIL[0], 6);
        for (const n of [0, 1]) sack(d, [-0.95, n * STEP, -0.45], SK);
        s.label([0.7, 0.86, -0.45], "最差的地", { size: 3, bg: true, alpha: s.show(0.4) });
        const crop = s.pop(10.2, 0.3);
        if (crop > 0) sack(d, [1.08, 0, -0.5], SK * crop);
        // Fenced, like the rest; the way in is barred until the rent is paid.
        const Z = 0.14;
        fence(d, -1.65, -0.15, Z);
        fence(d, 0.45, 1.65, Z);
        for (const x of [-0.05, 0.35]) d.line([x, 0, Z], [x, 0.78, Z], { width: 1.5, color: BROWN });
        const open = s.ramp(5.7, 6.3) * 1.3;
        d.line([0.35, 0.45, Z], [0.35 - 0.42 * Math.cos(open), 0.45 + 0.42 * Math.sin(open), Z], { width: 1.7, color: RUST });
        // The rent, from the farmer's hand to the landlord's.
        const pay = s.ramp(4.7, 5.4);
        if (s.u > 4.1) {
          const k = s.pop(4.1, 0.25);
          const c = pay <= 0 ? held(farmer, "R", 0.12) : pay < 1 ? fly(held(farmer, "R", 0.12), held(landlord, "L", 0.12), pay, 0.2) : held(landlord, "L", 0.12);
          rect(d, [c[0] - 0.13 * k, c[1] - 0.085 * k, c[2]], 0.26 * k, 0.17 * k, BLUE);
          s.label([c[0], c[1] + 0.26, c[2]], "地租", { size: 3.2, bg: RENT, alpha: s.show(4.3, 6.4) });
        }
        // What a sack has to fetch: the rent goes in under the price tag and lifts it.
        const lift = s.ramp(6.2, 6.9);
        const tag = gauge(d, s, [-1.05, 1.95], { rent: lift });
        s.label(tag, "粮价", { size: 3.2, bg: true });
        if (lift > 0.9) { d.line([-0.72, 2.4, 0], [-0.72, 2.58, 0], { width: 1, color: RUST }); d.line([-0.72, 2.58, 0], [-0.77, 2.51, 0], { width: 1, color: RUST }); d.line([-0.72, 2.58, 0], [-0.67, 2.51, 0], { width: 1, color: RUST }); }
      },
    },
    // 6. The pool of episode 10: farming makes more blue than the others, and the landlord's sluice keeps it out.
    {
      dur: 15.5,
      say: "这一截不是凭空加的。书里的前提是同样的本钱，种地用人更多、蓝段更多；地主把多出的拦下一部分或全部，不让流进池子。",
      cast: {
        blue: stand(-1.42, 0.35, 1.1, [
          cue.arm(-1, "hip", "both"), cue.look(-1, [-0.2, 0.9, 0.5]), cue.face(-1, { smile: 0.5, brow: 0 }),
          cue.look(2.5, [-0.6, 2.6, 2.0], 0.4), cue.look(4.2, [0.8, 2.6, 2.0], 0.4),
          cue.look(7.2, [0.9, 1.7, 0.6], 0.3), cue.face(7.5, { smile: -0.6, brow: -0.8 }), cue.arm(9.2, "out", "both", 0.3), cue.arm(11.2, "hip", "both", 0.4), cue.look(11.4, [0.9, 0.5, 0.6], 0.4),
        ]),
        landlord: { who: ROLES.landlord, ...stand(1.34, 0.3, LEFT, [
          cue.arm(-1, "cross"), cue.look(-1, [0.8, 2.3, 1.2]), cue.face(-1, { smile: 0.3 }),
          cue.arm(6.5, { world: [1.02, 1.56, 0.1] }, "L", 0.5), cue.arm(6.5, "hip", "R", 0.4), cue.look(6.6, [0.9, 1.7, 0.4], 0.3),
          cue.face(9.1, { smile: 1 }), cue.look(9.0, [0.93, 0.3, 0.5], 0.4), cue.look(10.2, [0.9, 1.7, 0.4], 0.4), cue.look(12.9, [0.93, 0.3, 0.5], 0.4),
        ]) },
      },
      draw(d, s) {
        const CX = [-1.25, -0.6, 0.05, 0.85]; // three trades and, last, farming
        const END = [-0.52, -0.3, -0.05, 0.38];
        const y = 2.42;
        const T = 2.0; // seconds between one lot of blue and the next
        const GATE = 7.1;
        tub(d, [-0.1, 0.22, 0], 1.3, 0.72, 0.58);
        s.label([-0.1, 0.44, 0], "池子", { size: 3.2, alpha: s.show(0.5, 4.0) });
        let kept = 0;
        CX.forEach((cx, i) => {
          const farm = i === 3;
          const x0 = cx - 0.27;
          const hands_ = farm ? 0.22 : 0.11; // the yellow part, and the blue it makes
          const born = s.pop(0.3 + i * 0.25, 0.3);
          if (born <= 0) return;
          // The same capital in each, split differently; the blue it brings in.
          rect(d, [x0, y, 0], (0.44 - hands_) * born, 0.17, ORANGE);
          rect(d, [x0 + 0.44 - hands_, y, 0], hands_ * born, 0.17, YELLOW);
          rect(d, [x0 + 0.44, y, 0], hands_ * born, 0.17, BLUE);
          if (farm) {
            rect(d, [x0 + 0.05, y + 0.25, 0], 0.34, 0.07, EARTH);
            sack(d, [x0 + 0.22, y + 0.32, 0], 0.36);
            const glow = s.show(4.2, 6.2, 0.3) * (0.6 + 0.4 * Math.sin(s.u * 7));
            if (glow > 0) d.outline([[x0 + 0.22, y - 0.03, 0.01], [x0 + 0.69, y - 0.03, 0.01], [x0 + 0.69, y + 0.2, 0.01], [x0 + 0.22, y + 0.2, 0.01]], { width: 1.1, color: RUST, alpha: glow });
          } else factory(d, [x0 + 0.22, y + 0.25, 0], 0.27, s.u + i);
          // Its pipe to the pool, and the blue running down it.
          const px = x0 + 0.44 + hands_ / 2;
          const path = [[px, y - 0.02], [px, 2.08], [END[i], 1.0]];
          pipe(d, path, farm ? 0.3 : 0.16);
          const total = pathLength(path);
          for (let n = 0; n < 8; n++) {
            const run = s.u - 1.6 - n * T;
            if (run < 0) break;
            for (const lane of farm ? [-1, 1] : [0]) {
              const here = along(path, Math.min(run, total));
              const side = [-here.dir[1] * 0.07 * lane, here.dir[0] * 0.07 * lane];
              // The lane next to the landlord stops at his sluice and drops out to him.
              if (farm && lane === 1 && run >= 0.81 && s.u - (run - 0.81) >= GATE) {
                const fall = (run - 0.81) / 0.5;
                if (fall >= 1) { kept++; continue; }
                rect(d, [0.87, lerp(1.6, 0.02 + kept * 0.11, fall * fall), 0.3], 0.11, 0.11, BLUE);
                continue;
              }
              if (run > total) continue;
              rect(d, [here.at[0] + side[0] - 0.055, here.at[1] + side[1] - 0.055, 0], 0.11, 0.11, BLUE);
            }
          }
        });
        s.label([-0.7, 2.24, 0], "同样的本钱", { size: 2.8, alpha: s.show(2.4, 7.0) });
        s.label([1.36, y + 0.42, 0], "种地", { size: 3, bg: true, alpha: s.show(3.6) });
        // The sluice: a plate across half the farm pipe, with a handle.
        const g = s.pop(GATE - 0.1, 0.3);
        if (g > 0) {
          const at = [0.8585, 1.696];
          const n = [0.8163, -0.5776];
          d.line([at[0], at[1], 0.02], [at[0] + n[0] * 0.17 * g, at[1] + n[1] * 0.17 * g, 0.02], { width: 2.2, color: RUST });
          d.line([at[0] + n[0] * 0.17 * g, at[1] + n[1] * 0.17 * g, 0.02], [1.02, 1.56, 0.06], { width: 1.1, color: RUST });
        }
        s.label([0.52, 1.86, 0], "闸", { size: 3.4, bg: true, alpha: s.show(GATE + 0.2) });
        for (let i = 0; i < kept; i++) rect(d, [0.87, 0.02 + i * 0.11, 0.3], 0.11, 0.11, BLUE);
        s.label([0.93, 0.02 + Math.max(1, kept) * 0.11 + 0.2, 0.3], "地租", { size: 3.2, bg: RENT, alpha: s.show(9.3) });
      },
    },
    // 7. A price on what no labour made: the yearly rent, capitalised.
    {
      dur: 10.5,
      say: "地不是劳动造的，却有价钱。买的不是地，是以后年年收租的权利。",
      ...UP,
      box: { landscape: [-2.2, 2.2, -0.5, 3.0], portrait: [-1.45, 1.45, -0.9, 3.25] },
      cast: {
        blue: stand(-1.02, 0.3, RIGHT, [
          cue.arm(-1, "carry", "R"), cue.look(-1, [0, 0.6, 0]), cue.look(2.4, [-0.2, 2.6, 2.0], 0.4),
          cue.walk(6.0, [-0.42, 0.5]), cue.look(6.0, [0.4, 1.3, 0.6], 0.3), cue.arm(6.9, "reach", "R", 0.3), cue.arm(7.0, "halfUp", "L", 0.3),
          cue.arm(7.6, "swing", "R"), cue.look(7.7, [-0.2, 1.1, 1.2], 0.3), cue.face(7.8, { smile: 0.8, brow: 0 }),
        ]),
        landlord: { who: ROLES.landlord, ...stand(1.02, 0.3, LEFT, [
          cue.arm(-1, "halfUp", "L"), cue.look(-1, [0, 0.6, 0]), cue.face(-1, { smile: 0.4 }), cue.look(2.4, [0.2, 2.6, 2.0], 0.4),
          cue.walk(6.0, [0.44, 0.5]), cue.look(6.0, [-0.4, 1.3, 0.6], 0.3), cue.arm(6.3, "halfUp", "R", 0.3), cue.arm(6.95, "reach", "R", 0.3),
          cue.arm(7.7, "chest", "L", 0.3), cue.arm(7.7, "swing", "R"), cue.face(7.8, { smile: 1 }), cue.look(8.0, [0.5, 0.9, 1.4], 0.4),
        ]) },
      },
      draw(d, s) {
        const { blue, landlord } = s.j;
        plot(d, -0.45, 0.45, -0.8, 0.0, EARTH, 4);
        // No hours of work in it.
        const none = s.show(0.5, 2.6);
        if (none > 0.5) {
          rect(d, [-0.15, 0.55, -0.4], 0.3, 0.3, TONE);
          clock(d, [0, 0.7, -0.396], 0.1, 3);
          if (s.u > 1.1) sign(d, "x", [0, 0.7, -0.39], 0.17 * s.pop(1.1), { width: 1.6, color: RUST });
        }
        // The price tag.
        const tag = s.pop(2.3, 0.35);
        if (tag > 0) {
          d.line([-0.36, 0, -0.1], [-0.36, 1.98, -0.1], { width: 0.9, color: BROWN });
          rect(d, [-0.66, 1.98, -0.1], 1.32 * tag, 0.97 * tag, CREAM);
          if (s.u > 5.2) d.line([-0.5, 2.36, -0.09], [lerp(-0.5, 0.5, s.ramp(5.2, 5.5)), 2.36, -0.09], { width: 0.8 });
        }
        s.label([0, 2.76, -0.1], "年租 200 镑", { size: 3.3, alpha: s.show(3.0) });
        s.label([0, 2.52, -0.1], "利率 5%", { size: 3.3, alpha: s.show(4.2) });
        s.label([0, 2.17, -0.1], "标价 4000 镑", { size: 4.1, alpha: s.show(5.5) });
        // The rent comes in year after year, to whoever holds the title.
        const sold = s.u > 7.6;
        for (const t0 of [3.2, 4.6, 8.3, 9.5]) {
          const k = (s.u - t0) / 0.9;
          if (k <= 0 || k >= 1) continue;
          const to = t0 > 7.6 ? held(blue, "L", 0.05) : held(landlord, "L", 0.05);
          const at = k < 0.35 ? [0, 0.02, -0.3] : fly([0, 0.02, -0.3], to, (k - 0.35) / 0.65, 0.5);
          coins(d, at, 3, { r: 0.05 });
        }
        // The sale: money one way, the title the other.
        const swap = s.ramp(7.0, 7.6);
        const purse = swap <= 0 ? [blue.handR[0], blue.handR[1] - 0.34, blue.handR[2] + 0.02] : swap < 1 ? fly([blue.handR[0], blue.handR[1] - 0.34, blue.handR[2]], [landlord.handL[0], landlord.handL[1] - 0.3, landlord.handL[2]], swap, 0.2) : [landlord.handL[0], landlord.handL[1] - 0.3, landlord.handL[2] + 0.02];
        bag(d, purse, 1);
        const deed = s.pop(6.3, 0.3);
        if (deed > 0) {
          const c = swap <= 0 ? held(landlord, "R", 0.05) : swap < 1 ? fly(held(landlord, "R", 0.05), held(blue, "L", 0.05), swap, 0.25) : held(blue, "L", 0.05);
          sheet(d, [c[0] - 0.11 * deed, c[1] - 0.02, c[2]], 0.22 * deed, 0.28 * deed, PAPER, 3);
        }
        s.label([-0.5, 1.82, 0.5], "年年收租的权利", { size: 3, bg: true, alpha: s.show(8.0) });
        void sold;
      },
    },
    // 8. The prologue's picture, complete: four people, four heaps.
    {
      dur: 7.5,
      say: "工资、利润、利息、地租，到齐了。回到开头。",
      cast: {
        yellow: stand(ROW[0], 0, FRONT, [cue.look(0.4, [ROW[0], 0.2, 0.5], 0.3), cue.look(1.4, null, 0.3), cue.face(0.4, { smile: 0.2 }), cue.look(2.2, [1.2, 1.5, 0.6], 0.4), cue.look(4.4, null, 0.4)]),
        blue: stand(ROW[1], 0, FRONT, [cue.look(0.9, [ROW[1], 0.2, 0.5], 0.3), cue.arm(1.1, "hip"), cue.look(1.9, null, 0.3), cue.face(1.1, { smile: 0.8 }), cue.look(2.4, [1.2, 1.5, 0.6], 0.4), cue.look(4.6, null, 0.4)]),
        lender: { who: ROLES.lender, ...stand(ROW[2], 0, FRONT, [cue.look(1.4, [ROW[2], 0.2, 0.5], 0.3), cue.look(2.4, [1.4, 1.5, 0.4], 0.4), cue.look(4.8, null, 0.4)]) },
        landlord: { who: ROLES.landlord, ...stand(2.6, 0.1, LEFT, [
          cue.walk(0.9, [ROW[3], 0]), cue.turn(2.5, FRONT, 0.4), cue.look(3.0, [ROW[3], 0.2, 0.5], 0.3), cue.arm(3.3, "cross"), cue.look(4.3, null, 0.3), cue.face(3.3, { smile: 0.8 }),
        ]) },
      },
      draw(d, s) {
        ROW.forEach((x, i) => {
          const t0 = i < 3 ? 0.4 + i * 0.5 : 3.0;
          const k = s.pop(t0, 0.35);
          if (k > 0) heap(d, [x, 0, 0.62], Math.max(1, Math.round(HEAPS[i] * Math.min(1, k))), { r: 0.085, per: 6 });
          s.label([x, 1.98, 0], NAMES[i], { size: 3.4, bg: true, alpha: s.ramp(t0, t0 + 0.3) });
        });
      },
    },
  ],
});
