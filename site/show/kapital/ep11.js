// Episode 11 (Capital III, ch. 13-15): the rate of profit falls by the owners' own doing.
// The book's figures: 100 of wages and 100 of surplus against 50, 100, 200, 400 of machinery;
// 24 workers giving 2 unpaid hours each against 2 workers giving all 12.

import { BLUE, BROWN, DEEP, FRONT, GREY, LEFT, ORANGE, PAPER, RIGHT, ROLES, RUST, TONE, YELLOW, cue, episode, fly, lerp, mix, ramp, stand, tint } from "./kit.js";
import { P, amounts, bag, bar, circle, coin, crate, factory, gear, loop, machine, rect, sign, tub } from "./props.js";

// ---- things only this episode needs ----------------------------------------------------------------------

// A small worker, as a sign: `at` is between the feet.
function man(d, at, s = 1, color = YELLOW) {
  if (s < 0.05) return;
  const p = P(at, s);
  d.line(p(-0.03, 0.1), p(-0.04, 0), { width: 0.7 });
  d.line(p(0.03, 0.1), p(0.04, 0), { width: 0.7 });
  const body = [p(-0.055, 0.09), p(0.055, 0.09), p(0.045, 0.21), p(-0.045, 0.21)];
  d.quad(...body, color);
  d.outline(body, { width: 0.6 });
  d.ball(p(0, 0.265), 0.048 * s, { fill: PAPER }, { width: 0.7 });
}

function dashed(d, a, b, { dash = 0.06, gap = 0.045, ...opts } = {}) {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (dash + gap)));
  for (let i = 0; i < n; i++) d.line(mix(a, b, i / n), mix(a, b, (i + dash / (dash + gap)) / n), { taper: 0, ...opts });
}
// The outline of something that is no longer there; `at` is its bottom-left corner.
function ghost(d, at, w, h, opts = {}) {
  const [x, y, z] = at;
  const c = [[x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z]];
  c.forEach((p, i) => dashed(d, p, c[(i + 1) % 4], { width: 0.6, alpha: 0.6, ...opts }));
}

// A line drawn through `pts` as far as fraction k of its length; returns where the pen is.
// Without a drawing it only says where the pen would be (for eyes that follow it).
function trace(d, pts, k, opts = {}) {
  const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  let left = Math.max(0, Math.min(1, k)) * lens.reduce((a, b) => a + b, 0);
  const out = [pts[0]];
  for (let i = 0; i < lens.length && left > 1e-6; i++) {
    out.push(mix(pts[i], pts[i + 1], Math.min(1, left / lens[i])));
    left -= lens[i];
  }
  if (d && out.length > 1) d.stroke(out, { width: 1.2, color: RUST, ...opts });
  return out[out.length - 1];
}

// The pile of capital: a blue block that has grown ring by ring, standing on its bottom-right
// corner `at`. sizes: each ring's [w, h] from the inside out; n: how many rings have been added
// (fractions grow the next one).
function pile(d, at, sizes, n) {
  const i = Math.max(0, Math.min(sizes.length - 1, Math.floor(n)));
  const next = sizes[Math.min(sizes.length - 1, i + 1)];
  const f = Math.max(0, Math.min(1, n - i));
  const w = lerp(sizes[i][0], next[0], f);
  const h = lerp(sizes[i][1], next[1], f);
  rect(d, [at[0] - w, at[1], at[2]], w, h, BLUE);
  for (let j = 0; j <= i; j++) {
    const [a, b] = sizes[j];
    if (a < w - 0.02) d.stroke([[at[0] - a, at[1], at[2] + 0.003], [at[0] - a, at[1] + b, at[2] + 0.003], [at[0], at[1] + b, at[2] + 0.003]], { width: 0.55, alpha: 0.6 });
  }
  return { w, h, top: [at[0] - w / 2, at[1] + h, at[2]], mid: [at[0] - w / 2, at[1] + h / 2, at[2]] };
}

// A rack of shelves seen from the front; `at` is the middle of its foot. Returns where the
// crate in column c of board b stands.
function shelf(d, at, w, boards, gap = 0.34) {
  const [x, y, z] = at;
  const o = { width: 0.95, color: BROWN };
  const top = y + (boards - 1) * gap + 0.05;
  for (const sx of [-w / 2, w / 2]) for (const sz of [-0.13, 0.13]) d.line([x + sx, y, z + sz], [x + sx, top, z + sz], o);
  for (let b = 0; b < boards; b++) d.box({ at: [x, y + 0.02 + b * gap, z], size: [w, 0.03, 0.26], fill: tint(BROWN, 0.35) }, { width: 0.8 });
  return (b, c, n = 4) => [x - w / 2 + (w / n) * (c + 0.5), y + 0.05 + b * gap, z];
}

// Pockets pulled inside out: two empty linings hanging at the hips. j: the wearer's joints.
function pockets(d, j, k = 1) {
  if (k < 0.05) return;
  for (const side of [-1, 1]) {
    const hip = side < 0 ? j.hipL : j.hipR;
    const out = (len, drop) => [hip[0] + j.right[0] * side * len, hip[1] + drop, hip[2] + j.right[2] * side * len + 0.04];
    const lining = [out(0.02, 0.03), out(0.02 + 0.15 * k, 0.0), out(0.02 + 0.08 * k, -0.15 * k)];
    d.tri(...lining, PAPER);
    d.stroke([...lining, lining[0]], { width: 0.7 });
  }
}

// Smoke over a props.factory at the same place, strong or dying away (alpha).
function puffs(d, at, s, time, alpha) {
  if (alpha < 0.03) return;
  for (let i = 0; i < 3; i++) {
    const k = (time * 0.4 + i / 3) % 1;
    d.ball([at[0] + (0.42 + k * 0.16) * s, at[1] + (1.1 + k * 0.4) * s, at[2]], (0.05 + k * 0.07) * s, { fill: PAPER }, { width: 0.6, alpha: (1 - k) * alpha });
  }
}

// A factory that can go under: the outline of props.factory; fall 0 stands, 1 lies in a heap.
function works(d, at, s, fall = 0) {
  const color = tint(TONE, 1 - 0.45 * fall);
  const sink = 1 - 0.76 * fall;
  const p = (x, y) => [at[0] + x * s, at[1] + y * s * sink, at[2]];
  const wall = [p(-0.55, 0), p(0.55, 0), p(0.55 + 0.05 * fall, 0.55), p(-0.55 - 0.04 * fall, 0.55)];
  d.quad(...wall, color);
  d.outline(wall, { width: 0.9 });
  for (let i = 0; i < 3; i++) {
    const x = -0.55 + i * 0.3667;
    const tip = p(x + 0.14 * fall * (i - 0.5), 0.78 - 0.1 * fall * (i % 2));
    d.tri(p(x, 0.55), p(x + 0.3667, 0.55), tip, color);
    d.stroke([p(x + 0.3667, 0.55), tip, p(x, 0.55)], { width: 0.9 });
  }
  // The chimney comes down sideways.
  const a = fall * 1.45;
  const foot = p(0.42, 0.55);
  const q = (u, v) => [foot[0] + (u * Math.cos(a) + v * Math.sin(a)) * s, foot[1] + (-u * Math.sin(a) + v * Math.cos(a)) * s, foot[2] - 0.002];
  const stack = [q(-0.06, 0), q(0.06, 0), q(0.06, 0.5), q(-0.06, 0.5)];
  d.quad(...stack, color);
  d.outline(stack, { width: 0.9 });
}

// An empty bowl held out for a share; `c` is the hand under it.
function bowl(d, c, s = 1) {
  const rim = circle([c[0], c[1] + 0.1 * s, c[2]], 0.095 * s, 0.085 * s, 12, Math.PI, 2 * Math.PI);
  d.poly(rim, PAPER);
  d.stroke([...rim, rim[0]], { width: 0.85 });
  d.line([c[0] - 0.04 * s, c[1] + 0.012 * s, c[2]], [c[0] + 0.04 * s, c[1] + 0.012 * s, c[2]], { width: 0.85 });
}

const tend = { at: [0.2, -0.3, 0.8], pole: [0.3, -1, 0], wave: { amp: [0.1, 0.06, 0], freq: 2.4 } };
const offer = { at: [0.2, -0.28, 0.62], pole: [0.3, -1, 0] }; // a hand held out, palm up
const TALL = [-1.7, 1.7, -0.77, 3.83]; // a tall frame with room for a big diagram over the heads

// ---- beat 1: three firms ---------------------------------------------------------------------------------
const FIRMS = [-1.05, 0, 1.05];
const SWAP = (i) => 3.0 + i * 0.9; // when each owner trades hands for machines
// What every owner does: look up at his own block, order the swap, be pleased, then see the blue go.
const owner = (i, before = [], after = []) => [
  ...before,
  cue.look(1.5, [FIRMS[i] - 0.1, 2.5, 1.2], 0.4),
  cue.arm(SWAP(i) - 0.1, "up", "R", 0.3), cue.face(SWAP(i) + 0.3, { smile: 0.9, brow: 0.2 }),
  cue.arm(SWAP(i) + 1.5, "hip", "both", 0.35),
  cue.look(6.9, [FIRMS[i] - 0.1, 2.9, 0.9], 0.3), cue.face(7.4, { smile: -0.5, brow: 0.9, eyes: 1.4 }),
  ...after,
];

// ---- beats 4 and 7: the rate of profit as a line, capital as a pile ---------------------------------------
const RATE = [[-1.4, 2.88, 0], [-0.8, 2.7, 0], [-0.22, 2.63, 0], [0.48, 2.42, 0], [1.16, 2.3, 0], [1.4, 2.25, 0]];
const rateAt = (u) => trace(null, RATE, 0.9 * ramp(u, 0.5, 3.4) + 0.1 * ramp(u, 3.4, 9.5));
const HEAP = [[0.42, 0.38], [0.75, 0.68], [1.2, 1.05], [1.75, 1.45], [2.3, 1.85]];
const HEAP_AT = [1.58, 0, -0.6];
const heapAt = (u) => ramp(u, 5.4, 6.1) + ramp(u, 6.3, 7.0) + ramp(u, 7.2, 7.9) + ramp(u, 8.1, 8.8);

export default episode({
  id: "kapital-11",
  no: 11,
  title: "自己挖墙脚",
  beats: [
    // 1. Three owners, three blocks of capital: more orange, less yellow, and the blue thins with the yellow.
    {
      dur: 9.5,
      say: "对每个老板，用机器换人都是最划算的一步。可蓝只能从黄来。",
      cast: {
        blue: stand(FIRMS[0], 0.15, FRONT, owner(0, [cue.look(0.2, [0, 1.4, 0.4], 0.3)], [cue.arm(7.7, "scratch", "R", 0.3)])),
        boss2: { who: ROLES.boss2, ...stand(FIRMS[1], 0.15, FRONT, owner(1, [cue.look(0.3, [-1.05, 1.4, 0.4], 0.3)], [cue.arm(7.6, "out", "both", 0.3)])) },
        boss3: { who: ROLES.boss3, ...stand(FIRMS[2], 0.15, FRONT, owner(2, [cue.look(0.4, [0, 1.4, 0.4], 0.3)], [cue.body(7.5, { lean: -0.1, dur: 0.3 })])) },
      },
      draw(d, s) {
        const U = 0.0085;
        const y0 = 1.98;
        const thin = s.ramp(6.9, 7.8); // the blue follows the yellow
        FIRMS.forEach((cx, i) => {
          const born = s.pop(1.8 + i * 0.25, 0.3);
          if (born <= 0) return;
          const k = s.ramp(SWAP(i), SWAP(i) + 1.6);
          const orange = lerp(30, 62, k);
          const yellow = lerp(45, 13, k);
          const blue = lerp(45, yellow, thin);
          const x0 = cx - 0.42;
          const m = amounts(d, [x0, y0, 0], [[orange, ORANGE, born], [yellow, YELLOW, born], [blue, BLUE, born]], { unit: U, w: 0.4 });
          // Where the blue used to reach.
          if (thin > 0.02) ghost(d, [x0, m.end[1], 0], 0.4, (45 - blue) * U, { color: DEEP, alpha: 0.7 * thin });
          // Blue comes out of yellow only: a hook from the one to the other.
          const hook = s.show(6.2);
          if (hook > 0.02) {
            const xh = x0 - 0.1;
            d.stroke([[x0 - 0.02, m[1][1], 0], [xh, m[1][1], 0], [xh, m[2][1], 0], [x0 - 0.02, m[2][1], 0]], { width: 0.9, alpha: hook });
            d.line([x0 - 0.02, m[2][1], 0], [x0 - 0.075, m[2][1] + 0.045, 0], { width: 0.9, alpha: hook });
            d.line([x0 - 0.02, m[2][1], 0], [x0 - 0.075, m[2][1] - 0.045, 0], { width: 0.9, alpha: hook });
          }
          if (born < 0.9) return;
          // Beside the orange, cog wheels; beside the yellow, hands. One by one a wheel takes a hand's place.
          for (let j = 0; j < 3; j++) {
            const x = cx + 0.12 + j * 0.15;
            const wheel = j === 0 ? 1 : s.pop(SWAP(i) + (j === 1 ? 0.5 : 1.15), 0.25);
            if (wheel > 0) gear(d, [x, m[0][1], 0], 0.052 * Math.min(wheel, 1.15), s.u * 1.6 + j);
            const hand = j === 0 ? 1 : 1 - s.ramp(SWAP(i) + (j === 2 ? 0.25 : 0.9), SWAP(i) + (j === 2 ? 0.55 : 1.2));
            man(d, [x, m[1][1] - 0.13, 0], hand);
          }
        });
      },
    },
    // 2. The book's row: wages 100 and surplus 100 stay; machinery goes 50, 100, 200, 400.
    {
      dur: 10,
      say: "橙越堆越多，同样的蓝摊到全部本钱上，越摊越薄。",
      cast: {
        blue: stand(-1.18, 0.2, 0.5, [
          cue.look(-1, [0.6, 2.5, 0]), cue.face(-1, { smile: 0.5 }),
          cue.arm(2.7, "up", "L", 0.3), cue.arm(3.5, "swing", "L"), cue.arm(4.5, "up", "L", 0.3), cue.arm(5.3, "swing", "L"),
          cue.arm(6.3, "up", "L", 0.3), cue.arm(7.1, "swing", "L"),
          cue.look(5.6, [-0.2, 2.75, 0], 0.4), cue.face(5.7, { smile: -0.1, brow: 0.5 }),
          cue.look(7.4, [-0.6, 2.7, 0], 0.4), cue.face(7.5, { smile: -0.7, brow: 0.9, eyes: 1.4 }), cue.arm(8.0, "scratch", "R", 0.3),
        ]),
        yellow: stand(0.98, 0.1, LEFT, [cue.arm(-1, tend), cue.look(-1, [0.3, 0.6, -0.4]), cue.look(6.9, [-0.1, 1.2, -0.4], 0.5), cue.body(7.0, { lean: -0.08, dur: 0.5 })]),
      },
      draw(d, s) {
        const U = 0.0054;
        const xR = 1.35;
        const y0 = 2.28;
        const H = 0.28;
        let orange = 50;
        let named = 50;
        for (const [t, to] of [[2.9, 100], [4.7, 200], [6.5, 400]]) {
          orange = lerp(orange, to, s.ramp(t, t + 0.7));
          if (s.u > t + 0.4) named = to;
        }
        // On the floor: one worker as before, and more and more machine.
        const big = 0.62 * (orange / 50) ** 0.36;
        machine(d, [0.55 - 0.35 * big, 0, -0.45], big, s.u, { smoke: false, speed: 1.3 });
        // Above: the capital laid out as a bar, and the same blue spread over the whole of it.
        const whole = (100 + orange) * U;
        const m = amounts(d, [xR - whole, y0, 0], [[orange, ORANGE], [100, YELLOW]], { unit: U, w: H, dir: "x" });
        s.label(m[0], named, { size: 2.9 });
        s.label(m[1], "100", { size: 2.9 });
        const over = lerp(100 * U, whole, s.ramp(0.9, 1.8));
        const thick = (100 * U * H) / over;
        rect(d, [xR - over, y0 + H, 0.002], over, thick, BLUE);
        s.label([xR - 50 * U, y0 + H + thick + 0.12, 0], "100", { size: 2.9, color: DEEP });
        // The share of blue in the whole capital, step by step.
        s.label([-0.42, 1.99, 0], "蓝占全部本钱", { size: 2.8, align: "right", alpha: s.show(1.7) });
        [[1.9, "67%"], [3.7, "50%"], [5.5, "33%"], [7.3, "20%"]].forEach(([t, text], i, all) => {
          const last = i === all.length - 1 || s.u < all[i + 1][0];
          s.label([-0.15 + i * 0.45, 1.99, 0], text, { size: last ? 3.6 : 3, bg: last, alpha: s.show(t, 1e9, 0.2), color: last ? RUST : undefined });
        });
      },
    },
    // 3. The book's sum: 24 workers each give 2 hours for nothing; 2 workers cannot give more than 12.
    {
      dur: 12.5,
      say: "多榨一点、压工资、机器降价、同国外做买卖，都能顶一阵。可一天就那么长，人太少了，怎么榨也补不回。",
      box: { landscape: [-3.25, 1.75, -0.55, 2.95], portrait: TALL },
      cast: {
        blue: stand(1.05, 0.2, -0.5, [
          cue.look(-1, [-0.9, 2.3, 0]), cue.arm(-1, "hip", "both"), cue.face(-1, { smile: 0.4 }),
          cue.arm(5.3, "chase", "R", 0.3), cue.face(5.3, { smile: 0.8, brow: -0.6 }), cue.arm(7.6, "swing", "both", 0.4),
          cue.look(7.8, [-0.6, 1.8, 0], 0.4), cue.face(8.1, { smile: -0.8, brow: 0.8, eyes: 1.3 }),
          cue.arm(8.6, "out", "both", 0.3), cue.body(8.6, { lean: 0.12, dur: 0.5 }), cue.arm(10.2, "hang", "both", 0.6),
        ]),
      },
      draw(d, s) {
        // Tall: the sum stands over his head. Wide: it stands beside him.
        const o = s.tall ? [0, 0] : [-1.5, -1.39];
        const q = (x, y, z = 0) => [x + o[0], y + o[1], z];
        const C = 0.085; // one hour
        s.label(q(0, 4.13), "24 个工人，每人白干 2 小时", { size: 2.9, alpha: s.show(0.3) });
        for (let i = 0; i < 24; i++) {
          const at = q(-1.4025 + (i % 12) * 0.255, i < 12 ? 3.57 : 3.1);
          man(d, at, Math.min(1, s.pop(0.4 + i * 0.05, 0.2)));
          bar(d, [at[0] - C, at[1] + 0.33, 0], 2, () => BLUE, { cell: [C, C], upto: 2 * s.ramp(1.7 + i * 0.03, 2.0 + i * 0.03), outline: 0.7 });
        }
        amounts(d, q(-1.45, 2.81), [[48, BLUE, s.ramp(2.6, 3.4)]], { unit: 0.04, w: 0.14, dir: "x" });
        s.label(q(0.56, 2.88), "共 48 小时", { size: 3.3, align: "left", alpha: s.show(3.3) });
        // The two who replace them: however hard they are squeezed, a day has only twelve hours.
        s.label(q(0, 2.55), "2 个工人，就算 12 小时全白干", { size: 2.9, alpha: s.show(4.0) });
        const there = s.pop(4.3, 0.3);
        const hours = 2 + 10 * s.ramp(5.4, 7.6);
        if (there > 0) for (const cx of [-0.72, 0.72]) {
          man(d, q(cx, 1.93), Math.min(1, there));
          bar(d, q(cx - 6 * C, 2.26), 12, () => null, { cell: [C, C], outline: 0.7 });
          bar(d, q(cx - 6 * C, 2.26, 0.002), 12, () => BLUE, { cell: [C, C], upto: hours, outline: 0.7 });
          if (hours > 11.9) d.line(q(cx + 6 * C + 0.03, 2.21, 0.002), q(cx + 6 * C + 0.03, 2.26 + C + 0.05, 0.002), { width: 1.5, color: RUST });
        }
        if (there > 0) amounts(d, q(-1.45, 1.69), [[2 * hours, BLUE]], { unit: 0.04, w: 0.14, dir: "x" });
        s.label(q(-0.4, 1.76), "只有 24 小时", { size: 3.3, align: "left", alpha: s.show(7.7), color: RUST });
        const short = s.show(8.3);
        if (short > 0.02) ghost(d, q(-0.49, 1.69, 0), 0.96, 0.14, { color: RUST, alpha: short });
      },
    },
    // 4. The line goes down; the owners look at one another; behind them the pile rolls on, bigger each round.
    {
      dur: 12,
      say: "人人做对自己最有利的事，合起来却谁都不想要：利润率往下走。率在跌，总量还在涨，靠的是本钱越滚越大。",
      cast: {
        blue: stand(-1.3, 0.25, 0.3, [
          cue.look(0.4, rateAt, 0.4), cue.face(1.6, { smile: -0.3, brow: 0.6 }), cue.face(3.0, { smile: -0.7, brow: 0.9, eyes: 1.3 }),
          cue.look(3.6, [-0.7, 1.45, 0.3], 0.3), cue.arm(4.0, "scratch", "R", 0.3), cue.arm(5.3, "swing", "R"),
          cue.turn(5.6, 0.9, 0.5), cue.look(5.8, [0.5, 1.3, -0.3], 0.4), cue.face(6.6, { smile: 0.4, brow: 0.3, eyes: 1.2 }),
          cue.arm(8.9, "hip", "both", 0.4), cue.look(9.8, rateAt, 0.5), cue.face(10.0, { smile: -0.4, brow: 0.6 }),
        ]),
        boss2: { who: ROLES.boss2, ...stand(-0.7, 0.3, 0.1, [
          cue.look(0.5, rateAt, 0.4), cue.face(2.0, { smile: -0.5, brow: 0.7 }),
          cue.look(3.5, [-1.3, 1.45, 0.3], 0.3), cue.arm(3.9, "out", "both", 0.3), cue.look(4.4, [-0.1, 1.45, 0.3], 0.3), cue.arm(5.3, "swing", "both"),
          cue.turn(5.7, 1.1, 0.5), cue.look(5.9, [0.6, 1.4, -0.4], 0.4), cue.face(7.0, { smile: 0.3, eyes: 1.3 }),
          cue.look(10.2, rateAt, 0.5), cue.face(10.4, { smile: -0.4, brow: 0.6 }),
        ]) },
        boss3: { who: ROLES.boss3, ...stand(-0.1, 0.25, -0.2, [
          cue.look(0.6, rateAt, 0.4), cue.face(2.4, { smile: -0.5, brow: 0.8 }),
          cue.look(3.7, [-0.7, 1.45, 0.3], 0.3), cue.body(3.9, { lean: -0.06, dur: 0.3 }), cue.arm(4.2, "hip", "both", 0.3),
          cue.turn(5.5, 1.5, 0.5), cue.look(5.7, [0.9, 1.3, -0.5], 0.4), cue.arm(6.0, "halfUp", "L", 0.4), cue.face(7.4, { smile: 0.5, eyes: 1.3 }),
          cue.look(8.9, [1.0, 1.9, -0.5], 0.4),
        ]) },
      },
      draw(d, s) {
        // Capital, rolling up behind them.
        const heap = pile(d, HEAP_AT, HEAP, heapAt(s.u));
        s.label([heap.top[0], heap.top[1] - 0.17, HEAP_AT[2]], "本钱", { size: 3.2, bg: true, alpha: s.show(5.0) });
        // The rate of profit, falling.
        d.stroke([[-1.5, 3.0, 0], [-1.5, 2.12, 0], [1.5, 2.12, 0]], { width: 0.6, alpha: 0.55 });
        const pen = trace(d, RATE, 0.9 * s.ramp(0.5, 3.4) + 0.1 * s.ramp(3.4, 9.5));
        d.ball([pen[0], pen[1], 0.004], 0.06, { fill: RUST }, { width: 0.6 });
        s.label([-1.36, 2.3, 0], "利润率", { size: 3.2, align: "left", alpha: s.show(0.6), color: RUST });
      },
    },
    // 5. Everyone builds bigger; the shelves spill over; the workers turn out their pockets.
    {
      dur: 9.5,
      say: "于是都用做大来补。可工人的收入被压着，买得起的人跟不上。",
      cast: {
        yellow: stand(1.32, 0.35, -0.7, [
          cue.look(-1, [0.3, 0.7, 0.1]), cue.face(-1, { smile: -0.2, brow: 0.3 }),
          cue.look(5.0, [1.2, 0.7, 0.9], 0.3), cue.arm(5.3, "out", "both", 0.35), cue.face(5.4, { smile: -0.7, brow: 0.8 }),
          cue.look(6.6, [0.3, 0.9, 0.1], 0.4), cue.body(6.8, { lean: 0.06, dur: 0.4 }),
        ]),
        woman: { who: ROLES.woman, ...stand(-1.3, 0.4, 0.7, [
          cue.look(-1, [0, 0.7, 0.1]), cue.face(-1, { smile: -0.3 }),
          cue.look(5.6, [-1.2, 0.7, 0.9], 0.3), cue.arm(5.9, "out", "both", 0.35), cue.face(6.0, { smile: -0.8, brow: 0.7 }),
          cue.look(7.2, [0, 0.9, 0.1], 0.4),
        ]) },
      },
      draw(d, s) {
        // The works at the back: each grows, and more go up beside it.
        [[-1.08, 0.3, 0.72, 0.98], [0.02, 1.1, 0, 1.1], [1.1, 1.9, 0, 0.92]].forEach(([x, t, from, to]) => {
          const k = lerp(from, to, Math.min(1.08, s.pop(t, 0.5)));
          if (k > 0.05) factory(d, [x, 0, -0.75], k, s.u + x, { door: false });
        });
        // The shelves fill, then spill.
        const slot = shelf(d, [0.02, 0, 0.1], 0.96, 3);
        for (let i = 0; i < 12; i++) {
          const k = s.pop(1.6 + i * 0.2, 0.22);
          if (k > 0) crate(d, slot(Math.floor(i / 4), i % 4), 0.64 * Math.min(k, 1.1));
        }
        const spill = [[-0.34, 0.92, 0.1], [0.36, 0.92, 0.1], [0.72, 0, 0.5], [-0.62, 0, 0.55], [0.5, 0, 0.75], [0.04, 1.08, 0.1], [-0.4, 0, 0.8], [0.9, 0.16, 0.5]];
        spill.forEach((to, i) => {
          const t = 4.0 + i * 0.32;
          if (s.u < t) return;
          const from = [0.02 + (i % 2 ? 0.2 : -0.2), 0.9, 0.1];
          crate(d, to[1] > 0.5 ? [to[0], lerp(1.5, to[1], Math.min(1, s.pop(t, 0.25))), to[2]] : fly(from, to, (s.u - t) / 0.45, 0.35), 0.64);
        });
        if (s.j.yellow) pockets(d, s.j.yellow, s.ramp(5.4, 5.8));
        if (s.j.woman) pockets(d, s.j.woman, s.ramp(6.0, 6.4));
      },
    },
    // 6. The prologue's picture again: the works stopped, the goods heaped up, people standing outside.
    {
      dur: 11,
      say: "生产不是在需要满足时停下，是在赚不到钱时停下。机器、货、人，同时闲着：不是对人太多，是对赚钱太多。",
      cast: {
        yellow: stand(0.0, 0.35, FRONT, [
          cue.arm(-1, "hang"), cue.face(-1, { smile: -0.6, brow: -0.4 }), cue.look(1.2, [-1.1, 0.5, -0.5], 0.4),
          cue.look(2.8, [1.2, 0.4, 0], 0.4), cue.turn(3.0, 0.7, 0.4), cue.arm(3.3, "reach", "L", 0.4), cue.arm(4.4, "swing", "L", 0.6), cue.turn(4.6, 0, 0.5),
          cue.look(4.8, [0, 0.3, 1], 0.4), cue.look(7.2, null, 0.5), cue.arm(8.6, "out", "both", 0.4), cue.face(8.6, { smile: -0.7, brow: 0.7 }),
        ]),
        w2: { who: ROLES.worker2, ...stand(0.55, 0.5, -0.4, [cue.face(-1, { smile: -0.5 }), cue.look(2.0, [1.2, 0.4, 0], 0.5), cue.arm(5.2, "pocket", "L", 0.5), cue.look(7.4, null, 0.5)]) },
        w3: { who: ROLES.worker3, ...stand(-0.45, 0.6, 0.5, [cue.face(-1, { smile: -0.5 }), cue.look(1.4, [-1.1, 0.5, -0.5], 0.5), cue.arm(4.0, "cross", "both", 0.5), cue.look(7.6, null, 0.5)]) },
      },
      draw(d, s) {
        const at = [-1.15, 0, -0.5];
        factory(d, at, 1.25, 0, { smoke: false });
        puffs(d, at, 1.25, s.u, 1 - s.ramp(0.7, 1.7));
        const shut = s.pop(1.7, 0.3);
        if (shut > 0) {
          d.line([-1.15 - 0.15 * shut, 0.19 - 0.17 * shut, -0.2], [-1.15 + 0.15 * shut, 0.19 + 0.17 * shut, -0.2], { width: 1.1 });
          d.line([-1.15 - 0.15 * shut, 0.19 + 0.17 * shut, -0.2], [-1.15 + 0.15 * shut, 0.19 - 0.17 * shut, -0.2], { width: 1.1 });
        }
        // The warehouse: full to the roof.
        for (let row = 0; row < 4; row++) for (let col = 0; col < 3 - (row === 3 ? 1 : 0); col++) {
          const k = s.pop(0.3 + (row * 3 + col) * 0.09, 0.25);
          if (k > 0) crate(d, [0.95 + col * 0.27 + (row % 2) * 0.05, row * 0.2, -0.35], 0.8);
        }
        // All three idle at once.
        const names = [[[-1.15, 1.62, -0.5], "机器", 5.2], [[1.25, 1.12, -0.35], "货", 5.9], [[0.05, 1.98, 0.3], "人", 6.6]];
        const all = s.show(7.4);
        for (const [p, text, t] of names) {
          s.label(p, text, { size: 3.6, bg: true, alpha: s.show(t, 1e9, 0.2) });
          if (all > 0.02) d.line([p[0] * 0.25, 2.58, 0], [p[0], p[1] + 0.2, p[2]], { width: 0.5, alpha: 0.5 * all });
        }
        s.label([0, 2.76, 0], "同时闲着", { size: 4.2, alpha: all });
      },
    },
    // 7. Firms go under, the pile loses a ring, the line springs back; then everything sets off again, larger.
    {
      dur: 11.5,
      say: "危机毁掉一部分本钱，利润率回来，再来一遍。大机器十年上下一换，给这一起一落垫了底。",
      box: { landscape: [-1.95, 3.25, -0.55, 2.95], portrait: TALL },
      draw(d, s) {
        const again = 4.4; // when the new investments set off together
        // On the ground, left: the works. Two go under; then new ones go up all at once.
        [[-1.3, 0.6], [-0.75, null], [-0.2, 1.0]].forEach(([x, t], i) => {
          const fresh = t === null ? 0 : s.pop(again + i * 0.06, 0.35);
          if (t !== null && fresh <= 0) works(d, [x, 0, -0.5], 0.5, s.ramp(t, t + 0.6));
          else factory(d, [x, 0, -0.5], 0.5 * (t === null ? 1 : Math.min(fresh, 1.1)), s.u + i, { smoke: s.u > again + 0.4, door: false });
          if (t !== null && fresh <= 0 && s.u > t + 0.5) sign(d, "x", [x, 0.42, -0.45], 0.1 * s.pop(t + 0.5), { width: 1.4, color: RUST });
        });
        [[-1.02, 0.12], [-0.47, 0.2]].forEach(([x, dt], i) => {
          const fresh = s.pop(again + dt, 0.35);
          if (fresh > 0) factory(d, [x, 0, -0.05], 0.5 * Math.min(fresh, 1.1), s.u + 2 + i, { smoke: s.u > again + 0.5, door: false });
        });
        // Right: the pile of capital loses its outer ring, then grows past where it was.
        const sizes = [[0.3, 0.3], [0.5, 0.52], [0.75, 0.8], [1.0, 1.1], [1.22, 1.42]];
        const at = [1.56, 0, -0.5];
        const n = 3 - s.ramp(1.4, 2.4) + s.ramp(5.6, 6.4) + s.ramp(6.8, 7.6);
        const heap = pile(d, at, sizes, n);
        const lost = s.show(1.6, 6.0);
        if (lost > 0.02) ghost(d, [at[0] - 1.0, 0, at[2]], 1.0, 1.1, { color: RUST, alpha: lost, width: 0.8 });
        s.label([heap.mid[0], heap.top[1] - 0.17, at[2]], "本钱", { size: 3.2, bg: true });
        // Above (wide: to the right): capital's round. It stands still, then turns again, wider than before.
        const m = s.tall ? [0, 2.56] : [2.5, 1.3];
        const wide = s.ramp(again + 0.3, again + 1.3);
        const r = lerp(0.36, 0.56, wide);
        if (wide > 0.02) for (let i = 0; i < 20; i++) {
          const a = (i / 20) * 2 * Math.PI;
          const b = ((i + 0.55) / 20) * 2 * Math.PI;
          d.line([m[0] + Math.sin(a) * 0.36, m[1] + Math.cos(a) * 0.36, 0], [m[0] + Math.sin(b) * 0.36, m[1] + Math.cos(b) * 0.36, 0], { width: 0.6, alpha: 0.5, taper: 0 });
        }
        const on = loop(d, [m[0], m[1], 0], r, r, { width: s.u > again ? 1.1 : 0.8, alpha: s.u > again ? 1 : 0.55 });
        const turn = 0.6 + 0.42 * Math.max(0, s.u - again - 0.3);
        bag(d, [on(0)[0], on(0)[1] - 0.08, 0.004], 0.5);
        gear(d, [on(1 / 3)[0], on(1 / 3)[1], 0.004], 0.075, s.u > again ? s.u * 2 : 0.3);
        crate(d, [on(2 / 3)[0], on(2 / 3)[1] - 0.07, 0.004], 0.55);
        coin(d, [on(turn)[0], on(turn)[1], 0.01], 0.055);
        if (s.u < again) sign(d, "x", [on(0.6)[0] + 0.02, on(0.6)[1] + 0.16, 0.012], 0.07, { width: 1.3, color: RUST });
        // Top: the rate of profit. Down to the crash, back up, and down again toward the next.
        const c = s.tall ? [0, 0] : [0, -1.3];
        const q = (x, y) => [x + c[0], y + c[1], 0];
        d.stroke([q(-1.5, 4.3), q(-1.5, 3.3), q(1.5, 3.3)], { width: 0.6, alpha: 0.55 });
        const pts = [q(-1.4, 3.86), q(-0.55, 3.48), q(-0.42, 4.2), q(1.05, 3.52)];
        const k = 0.34 + 0.25 * s.ramp(2.6, 3.2) + 0.41 * s.ramp(7.3, 9.3);
        const pen = trace(d, pts, k);
        d.ball([pen[0], pen[1], 0.004], 0.06, { fill: RUST }, { width: 0.6 });
        s.label(q(-1.36, 3.46), "利润率", { size: 3.2, align: "left", color: RUST });
        const span = s.show(9.5);
        if (span > 0.02) {
          d.stroke([q(-0.55, 3.24), q(-0.55, 3.16), q(1.05, 3.16), q(1.05, 3.24)], { width: 0.8, alpha: span });
          s.label(q(0.25, 2.99), "大机器十年上下一换", { size: 2.9, alpha: span });
        }
      },
    },
    // 8. Capital in its own way; and at the pool of blue, others are waiting with their bowls.
    {
      dur: 9,
      say: "挡住资本的，是资本自己。而那池蓝色，还有别人等着分。",
      cast: {
        blue: stand(-0.42, 0.2, LEFT, [
          cue.arm(0.2, { world: [-0.9, 1.12, 0.1] }, "R", 0.35), cue.arm(0.2, { world: [-0.9, 1.12, 0.32] }, "L", 0.35),
          cue.body(0.3, { lean: 0.26, dur: 0.4 }), cue.face(0.3, { brow: -1, smile: -0.6 }), cue.body(1.2, { lean: 0.14, dur: 0.3 }), cue.body(1.6, { lean: 0.3, dur: 0.3 }),
          cue.body(2.6, { lean: 0, dur: 0.4 }), cue.arm(2.6, "swing", "both", 0.4), cue.look(2.8, [-1.2, 1.7, 0.2], 0.3), cue.arm(3.0, "scratch", "L", 0.3),
          cue.turn(4.2, RIGHT, 0.5), cue.arm(4.2, "swing", "L"), cue.look(4.4, [0.7, 1.2, -0.3], 0.3), cue.face(4.8, { eyes: 1.5, brow: 0.9, smile: -0.4 }),
          cue.arm(5.8, "hip", "both", 0.3), cue.face(6.4, { brow: -1, smile: -0.7, eyes: 1 }),
        ]),
        lender: { who: ROLES.lender, ...stand(3.6, -0.72, LEFT, [
          cue.walk(0.2, [0.42, -0.72], { speed: 1.0 }), cue.turn(4.1, 0.15, 0.5), cue.look(4.3, [0.6, 0.4, 0.2], 0.4), cue.arm(4.6, offer, "R", 0.5), { t: 5.5, do: "habit", on: 1 },
        ]) },
        landlord: { who: ROLES.landlord, ...stand(3.7, -0.74, LEFT, [
          cue.walk(1.6, [0.98, -0.74], { speed: 1.4 }), cue.turn(4.0, -0.15, 0.4), cue.look(4.2, [0.6, 0.4, 0.2], 0.4), cue.arm(4.4, offer, "L", 0.4), cue.arm(4.4, "hip", "R", 0.4), { t: 5.5, do: "habit", on: 1 },
        ]) },
        merchant: { who: ROLES.merchant, ...stand(3.6, 0.25, LEFT, [
          cue.walk(2.9, [1.47, 0.2]), cue.look(4.3, [0.6, 0.4, -0.2], 0.3), cue.arm(4.5, offer, "L", 0.3), { t: 5.2, do: "habit", on: 1 },
        ]) },
      },
      draw(d, s) {
        const heap = pile(d, [-0.9, 0, 0.2], [[0.3, 0.5], [0.45, 0.85], [0.6, 1.2], [0.72, 1.52]], 3);
        s.label([heap.mid[0], heap.top[1] - 0.17, 0.2], "本钱", { size: 3.2, bg: true });
        tub(d, [0.62, 0, -0.25], 1.0, 0.5, 0.8);
        for (const [name, side, t] of [["lender", "R", 4.6], ["landlord", "L", 4.4], ["merchant", "L", 4.5]]) {
          const j = s.j[name];
          const k = s.pop(t + 0.1, 0.3);
          if (j && k > 0) bowl(d, j[`hand${side}`], Math.min(k, 1.1));
        }
      },
    },
  ],
});
