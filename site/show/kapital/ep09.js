// Episode 9 (Capital II, ch. 18-21): the whole society's year as two piles, with the book's own
// figures for a year that only repeats itself: 4000 + 1000 + 1000 of machines and materials,
// 2000 + 500 + 500 of things to eat and wear. A colour says what a part's price has to pay for;
// the thing itself is a gear or a loaf.

import { BLUE, CREAM, DEEP, FRONT, GREY, LEFT, ORANGE, PAPER, RIGHT, ROLES, RUST, TONE, YELLOW, cue, ease, episode, fly, lerp, mix, stand, tint } from "./kit.js";
import { amounts, arrow, balance, bread, gear, machine, rect, sheet, sign } from "./props.js";

const TAU = Math.PI * 2;
const U = 0.00034; // metres of pile per unit of value: the gear pile stands 2.04 m high
const W = 0.44; // how wide a pile is
const GX = -0.85; // the gear pile
const BX = 0.85; // the bread pile
const Z = -0.3; // both stand behind the people
const GEARS = [[4000, ORANGE], [1000, YELLOW], [1000, BLUE]];
const LOAVES = [[2000, ORANGE], [500, YELLOW], [500, BLUE]];
const WOOD = tint(YELLOW, 0.3);
const HALF = 2000 * U; // the height of each of the two parts that have to be traded
const SLICE = 500 * U;

// Amounts stacked upward from y0, centred on x.
const stack = (d, x, parts, y0 = 0, z = Z) => amounts(d, [x - W / 2, y0, z], parts, { unit: U, w: W });
// What a pile is made of, standing on top of it (y: the pile's top).
const gearOn = (d, x, y, turn = 0, r = 0.14) => gear(d, [x, y + r * 1.3, Z], r, turn);
const breadOn = (d, x, y, k = 1.25) => bread(d, [x, y + 0.012, Z], k);

function dashes(d, a, b, opts = {}) {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.11));
  for (let i = 0; i < n; i++) d.line(mix(a, b, i / n), mix(a, b, (i + 0.55) / n), { width: 0.7, ...opts });
}

// A thought: a round cloud over a head, two small puffs leading down to it.
function thought(d, at, r, k, toward = 1) {
  if (k <= 0.02) return false;
  d.ball([at[0] + toward * r * 0.25, at[1] - r * 1.5, at[2]], r * 0.13 * k, { fill: PAPER }, { width: 0.6 });
  d.ball([at[0] + toward * r * 0.1, at[1] - r * 1.2, at[2]], r * 0.2 * k, { fill: PAPER }, { width: 0.6 });
  d.ball(at, r * k, { fill: PAPER }, { width: 0.85 });
  return true;
}

// The whole account in small, as it stands on a page: `at` is the middle of its foot, h the
// height of the taller pile.
function account(d, at, h) {
  const opts = { unit: h / 6000, w: h * 0.26, outline: 0.6 };
  const gx = at[0] - h * 0.36;
  const bx = at[0] + h * 0.36;
  const g = amounts(d, [gx - opts.w / 2, at[1], at[2]], GEARS, opts);
  const b = amounts(d, [bx - opts.w / 2, at[1], at[2]], LOAVES, opts);
  gear(d, [gx, g.end[1] + h * 0.1, at[2]], h * 0.072);
  bread(d, [bx, b.end[1] + 0.008, at[2]], h * 0.62);
}

// Beat 2: a part of the bread pile slides out to its eater, is lifted to the mouth and goes.
function eaten(u, t0, from, hands, mouth) {
  const out = ease((u - t0) / 0.7);
  const up = ease((u - t0 - 0.8) / 0.6);
  return { at: mix(mix(from, hands, out), mouth, up), out, left: 1 - ease((u - t0 - 1.1) / 0.45) };
}
const forWorker = (u) => eaten(u, 0.7, [BX, 0.68 + SLICE / 2, Z], [0.46, 0.94, 0.2], [0.3, 1.36, 0.2]);
const forOwner = (u) => eaten(u, 1.6, [BX, 0.68 + SLICE * (1.5 - ease((u - 0.9) / 0.3)), Z], [1.1, 1.0, 0.2], [1.25, 1.36, 0.2]);

// Beat 3: the two parts that are left trade places: lifted, carried across, set down.
const LIFT = 1.2;
function traded(u, from, to, t0) {
  const lift = ease((u - t0) / 0.5);
  const cross = ease((u - t0 - 0.5) / 1.2);
  return [lerp(from, to, cross), LIFT * (lift - cross)];
}
const gearsAt = (u) => traded(u, GX, BX, 2.7);
const loavesAt = (u) => traded(u, BX, GX, 2.82);

// Both hands on a sheet held low in front, to be read.
const read = { at: [0.03, -0.36, 0.52], pole: [0.8, -0.6, -0.2] };
const reading = (x, z, extra = []) => [
  cue.arm(-1, read), cue.look(-1, [x, 0.92, z + 0.6]),
  cue.hop(6.72, 0.05), cue.face(6.75, { eyes: 1.6, open: 0.7, brow: 1, dur: 0.12 }), cue.look(6.8, [0, 2.1, 0.2], 0.2),
  cue.look(8.2, [x, 0.92, z + 0.6], 0.4), cue.face(8.2, { eyes: 1, open: 0, brow: 0 }),
  ...extra,
];
// How the balance over the account leans: it sways, happens to stand level, drifts off, and is jerked back.
function drift(u) {
  if (u >= 6.7) return 0.45 * Math.exp(-3.2 * (u - 6.7)) * Math.cos(9 * (u - 6.7));
  return 0.13 * Math.sin(u * 2.4) * (1 - ease((u - 2.8) / 0.6)) + 0.45 * ease((u - 4.8) / 1.6);
}
// A balance with a gear in one pan and a loaf in the other.
function scales(d, at, k, tilt) {
  const [l, r] = balance(d, at, k, tilt);
  gear(d, [l[0], l[1] + 0.085 * k, l[2] + 0.002], 0.07 * k);
  bread(d, [r[0], r[1] + 0.004, r[2] + 0.002], 0.55 * k);
}

const watching = (dt = 0) => [cue.look(2.0 + dt, [GX - 0.5, 1.8, 0.6], 0.3), cue.look(2.8 + dt, [BX + 0.5, 1.0, 0.6], 0.3), cue.look(4.3 + dt, [0.1, 2.3, 0.3], 0.4)];

export default episode({
  id: "kapital-09",
  no: 9,
  title: "全社会的一本账",
  beats: [
    // 1. Everyone together, and what they made in a year: two piles, each painted in three parts.
    {
      dur: 11.5,
      say: "把所有老板、所有工人合起来，看一年。先假定规模不变：橙那份要拿去补机器，黄和蓝那份拿去吃穿。",
      cast: {
        yellow: stand(-0.16, 0.42, FRONT, [
          cue.look(0.2, [-1.8, 1.4, 0.5], 0.3), cue.arm(0.3, "wave", "R", 0.3), cue.arm(1.5, "swing", "R"),
          ...watching(), cue.arm(6.5, "chest", "R", 0.3), cue.face(6.5, { smile: 1 }),
        ]),
        blue: stand(0.16, 0.42, FRONT, [
          cue.look(0.2, [1.8, 1.4, 0.5], 0.3),
          ...watching(0.1), cue.arm(7.2, "hip", "both", 0.3), cue.face(7.2, { smile: 0.6, brow: 0 }),
        ]),
        worker2: { who: ROLES.worker2, ...stand(-1.62, 0.12, RIGHT, [cue.walk(0.25, [-0.48, 0.12]), cue.turn(1.3, FRONT, 0.4), ...watching(0.05), cue.face(6.5, { smile: 1 })]) },
        worker3: { who: ROLES.worker3, ...stand(-2.4, -0.18, RIGHT, [cue.walk(0.1, [-0.31, -0.18]), cue.turn(1.78, FRONT, 0.4), ...watching(0.15)]) },
        boss2: { who: ROLES.boss2, ...stand(1.62, 0.12, LEFT, [cue.walk(0.25, [0.48, 0.12], { speed: 1.4 }), cue.turn(1.58, FRONT, 0.4), ...watching(0.2), cue.face(7.2, { smile: 0.5, brow: 0 })]) },
        boss3: { who: ROLES.boss3, ...stand(2.4, -0.18, LEFT, [cue.walk(0.1, [0.31, -0.18], { speed: 1.6 }), cue.turn(1.9, FRONT, 0.4), ...watching(0.25)]) },
      },
      draw(d, s) {
        // Each pile rises plain; then the colours wash in from the bottom.
        const wash = [s.ramp(4.2, 5.0), s.ramp(6.2, 6.8), s.ramp(6.9, 7.5)];
        [[GX, GEARS, s.pop(1.9, 0.45)], [BX, LOAVES, s.pop(2.6, 0.45)]].forEach(([x, parts, up], i) => {
          if (up <= 0) return;
          const total = parts.reduce((sum, p) => sum + p[0], 0);
          const top = stack(d, x, [[total, TONE, up]]).end[1];
          let run = 0;
          parts.forEach(([amount, color], n) => {
            if (wash[n] > 0) rect(d, [x - W / 2, run * U, Z + 0.004], W, amount * U * wash[n], color);
            s.label([x, (run + amount / 2) * U, Z], amount, { size: 2.8, alpha: s.show([4.9, 6.7, 7.4][n]) });
            run += amount;
          });
          if (i === 0) gearOn(d, x, top, 0, 0.14 * Math.min(1, up));
          else breadOn(d, x, top, 1.25 * Math.min(1, up));
        });
        s.label([GX, 2.62, Z], "机器和原料", { size: 2.8, alpha: s.show(2.3) });
        s.label([BX + 0.06, 1.46, Z], "吃的穿的", { size: 2.8, alpha: s.show(3.0) });
        s.label([0, 2.86, 0], "一年的产品", { size: 3.4, alpha: s.show(3.4) });
        // What each colour has to pay for.
        const key = (y, colors, text, k) => {
          if (k <= 0) return;
          colors.forEach((c, i) => rect(d, [-0.36 + i * 0.19, y - 0.075, 0], 0.15, 0.15, c, { outline: 0.8 }));
          s.label([-0.36 + colors.length * 0.19 + 0.03, y, 0], text, { size: 3.3, align: "left", alpha: k });
        };
        key(2.42, [ORANGE], "补机器", s.ramp(4.9, 5.2));
        key(2.1, [YELLOW, BLUE], "吃穿", s.ramp(7.3, 7.6));
      },
    },
    // 2. Two parts never leave home: the bread side eats its own bread, the gear side fits its own gears.
    {
      dur: 9.5,
      say: "这两份不用出门：做面包的吃自己的面包，做齿轮的用自己的齿轮。",
      cast: {
        yellow: stand(0.08, 0.2, RIGHT, [
          cue.look(-1, [BX, 0.8, 0.2]),
          cue.arm(0.8, { world: (t) => { const e = forWorker(t); return [e.at[0] + 0.02, e.at[1] - 0.12, 0.27]; } }, "R", 0.35),
          cue.arm(0.8, { world: (t) => { const e = forWorker(t); return [e.at[0] + 0.02, e.at[1] - 0.12, 0.13]; } }, "L", 0.35),
          cue.face(1.75, { open: 1, dur: 0.15 }), cue.face(2.2, { open: 0, dur: 0.1 }), cue.face(2.4, { open: 0.5, dur: 0.1 }), cue.face(2.6, { open: 0, dur: 0.1 }),
          cue.face(2.8, { open: 0.4, dur: 0.1 }), cue.face(3.0, { open: 0, smile: 1, dur: 0.1 }),
          cue.arm(2.3, "swing"), cue.arm(3.0, "chest", "R", 0.3), cue.look(2.5, null, 0.3),
          cue.arm(4.0, "swing", "R"), cue.turn(4.1, -0.9, 0.5), cue.look(4.3, [GX, 0.9, 0.3], 0.3),
        ]),
        blue: stand(1.46, 0.2, LEFT, [
          cue.look(-1, [BX, 0.9, 0.2]),
          cue.arm(1.7, { world: (t) => { const e = forOwner(t); return [e.at[0] - 0.02, e.at[1] - 0.12, 0.13]; } }, "R", 0.3),
          cue.arm(1.7, { world: (t) => { const e = forOwner(t); return [e.at[0] - 0.02, e.at[1] - 0.12, 0.27]; } }, "L", 0.3),
          cue.face(2.65, { open: 1, dur: 0.15 }), cue.face(3.1, { open: 0, dur: 0.1 }), cue.face(3.3, { open: 0.5, dur: 0.1 }), cue.face(3.5, { open: 0, dur: 0.1 }),
          cue.face(3.7, { open: 0.4, dur: 0.1 }), cue.face(3.9, { open: 0, smile: 0.7, brow: 0, dur: 0.1 }),
          cue.arm(3.2, "swing"), cue.arm(3.9, "hip", "both", 0.3), cue.look(4.4, [GX, 0.9, 0.3], 0.3),
        ]),
      },
      draw(d, s) {
        const { u } = s;
        // The gear pile's orange is gears already: it flashes, a few go into the machine beside it.
        const flash = u > 4.2 && u < 5.4 ? 0.5 - 0.5 * Math.cos(((u - 4.2) / 0.4) * TAU) : 0;
        const done = s.ramp(6.0, 6.6);
        stack(d, GX, [[4000, tint(ORANGE, 1 - 0.55 * flash - 0.55 * done)], [1000, YELLOW], [1000, BLUE]]);
        gearOn(d, GX, 2.04);
        [[0.62, 4000], [1.53, 1000], [1.87, 1000]].forEach(([y, n]) => s.label([GX, y, Z], n, { size: 2.8 }));
        machine(d, [-1.42, 0, -0.35], 0.7, Math.max(0, u - 5.0), { smoke: u > 5.2, speed: 1.5 });
        for (let i = 0; i < 3; i++) {
          const k = (u - 4.6 - i * 0.3) / 0.55;
          if (k > 0 && k < 1) gear(d, fly([GX - 0.2, 1.0 - i * 0.25, Z + 0.02], [-1.42, 0.42, -0.33], ease(k), 0.3), 0.065, u * 5);
        }
        s.label([GX, 1.04, Z], "自己补上", { size: 2.9, bg: true, alpha: s.show(5.3) });
        if (u > 6.2) sign(d, "v", [GX, 0.28, Z + 0.01], 0.09 * s.pop(6.2), { width: 1.4 });
        // The bread pile's yellow and blue are bread already: its own worker and owner eat them.
        stack(d, BX, [[2000, ORANGE]]);
        s.label([BX, 0.34, Z], 2000, { size: 2.8 });
        for (const [e, color] of [[forWorker(u), YELLOW], [forOwner(u), BLUE]]) {
          if (e.left <= 0.02) continue;
          const w = W * e.left;
          const h = SLICE * e.left;
          rect(d, [e.at[0] - w / 2, e.at[1] - h / 2, e.at[2]], w, h, color);
          if (e.out > 0.5) bread(d, [e.at[0], e.at[1] - 0.05 * e.left, e.at[2] + 0.004], 0.85 * e.left);
          s.label(e.at, 500, { size: 2.8, alpha: 1 - e.out * 2.5 });
        }
        breadOn(d, BX, 0.68 + SLICE * (2 - s.ramp(0.9, 1.2) - s.ramp(1.75, 2.05)));
        s.label([BX, 1.26, Z], "自己吃掉", { size: 2.9, bg: true, alpha: s.show(3.9) });
      },
    },
    // 3. What is left: gears where people want bread, bread where a factory wants gears. They cross.
    {
      dur: 11.8,
      say: "剩下的必须交叉对换，2000 对 2000。差一点，就有货卖不掉，或者有厂开不了工。",
      cast: {
        worker2: { who: ROLES.worker2, ...stand(-1.46, 0.2, 0.5, [
          cue.look(-1, [GX, 1.7, 0.2]), cue.look(0.7, [GX, 0.5, 0.2], 0.3), cue.face(1.2, { smile: -0.5, brow: 0.6 }), cue.arm(1.3, "chest", "L", 0.3),
          cue.look(1.9, [BX, 0.5, 0.2], 0.3), cue.look(2.85, (t) => { const p = loavesAt(t); return [p[0], p[1] + 0.4, 0.2]; }, 0.2),
          cue.face(4.5, { smile: 1, open: 0.5 }), cue.arm(4.5, "up", "both", 0.3), cue.hop(4.6, 0.07), cue.arm(5.6, "swing"), cue.face(5.6, { open: 0 }),
          cue.look(6.6, [BX, 0.9, 0.2], 0.3), cue.face(6.9, { smile: -0.6, brow: 0.9 }), cue.arm(7.0, "scratch", "R"), cue.arm(8.4, "swing"),
          cue.face(10.9, { smile: 0.3, brow: 0 }),
        ]) },
        blue: stand(1.46, 0.2, -0.5, [
          cue.look(-1, [BX, 0.5, 0.2]), cue.arm(1.7, "scratch", "L", 0.3), cue.look(2.2, [GX, 0.5, 0.2], 0.3), cue.arm(2.7, "swing"),
          cue.look(2.75, (t) => { const p = gearsAt(t); return [p[0], p[1] + 0.4, 0.2]; }, 0.2),
          cue.face(4.5, { smile: 0.8, brow: 0 }), cue.arm(4.6, "hip", "both", 0.3),
          cue.look(6.6, [BX, 0.9, 0.2], 0.3), cue.face(8.9, { smile: -0.8, brow: -0.6, eyes: 1.3 }), cue.arm(9.0, "out", "both", 0.3), cue.body(9.0, { lean: -0.08, dur: 0.3 }),
          cue.arm(10.8, "swing"), cue.body(10.8, { lean: 0 }), cue.face(10.9, { smile: 0.2, brow: 0, eyes: 1 }),
        ]),
      },
      draw(d, s) {
        const { u } = s;
        // What was settled in the last beat goes.
        const gone = s.ramp(0.2, 0.8);
        if (gone < 1) {
          rect(d, [GX - W / 2, 0, Z], W, 4000 * U, tint(ORANGE, 0.45 * (1 - gone)), { alpha: 1 - gone });
          sign(d, "v", [GX, 0.28, Z + 0.01], 0.09, { width: 1.4, alpha: 1 - gone });
        }
        // The gear pile's yellow and blue drop to the ground beside the bread pile's orange: the same height.
        const fall = Math.min(1, Math.max(0, (u - 0.5) / 0.45));
        const drop = 4000 * U * (1 - fall * fall) + (u > 0.95 && u < 1.15 ? 0.04 * Math.sin(((u - 0.95) / 0.2) * Math.PI) : 0);
        const g = gearsAt(u);
        const b = loavesAt(u);
        // "A little off": the gears come out a little more, then a little less, than the bread they meet.
        const off = 0.14 * (s.ramp(6.6, 7.0) - 2 * s.ramp(8.3, 8.7) + s.ramp(10.7, 11.1));
        if (u > 2.2 && u < 4.9) {
          const k = s.ramp(2.2, 2.6);
          const a = s.show(2.2, 4.5);
          for (const side of [-1, 1]) {
            const from = [side * 0.48, 1.28, Z - 0.03];
            arrow(d, from, mix(from, [-side * 0.5, 0.58, Z - 0.03], k), { width: 1.1, head: 0.11 * k, alpha: a });
          }
        }
        stack(d, g[0], [[1000, YELLOW], [1000 + off / U, BLUE]], drop + g[1]);
        gearOn(d, g[0], drop + g[1] + HALF + off);
        stack(d, b[0], [[2000, ORANGE]], b[1], Z - 0.012);
        breadOn(d, b[0], b[1] + HALF);
        s.label([g[0], drop + g[1] + HALF / 2, Z], 2000, { size: 3, alpha: s.show(1.0, 6.4) + s.show(11.1) });
        s.label([b[0], b[1] + HALF / 2, Z], 2000, { size: 3, alpha: s.show(1.1) });
        // Each side wants what the other has.
        const want = (k) => k * (1 - s.ramp(4.5, 4.8));
        if (thought(d, [-1.46, 2.12, 0.1], 0.2, want(s.pop(1.4)))) bread(d, [-1.46, 2.07, 0.11], 0.8 * want(s.pop(1.4)));
        if (thought(d, [1.46, 2.12, 0.1], 0.2, want(s.pop(1.9)), -1)) gear(d, [1.46, 2.12, 0.11], 0.085 * want(s.pop(1.9)));
        s.label([0, 2.4, 0], "2000 对 2000", { size: 4.2, bg: true, alpha: s.show(4.9) });
        // The line both must come up to, and what happens when one does not.
        const line = s.show(6.3, 11.2);
        if (line > 0) dashes(d, [-1.14, HALF, Z + 0.03], [1.14, HALF, Z + 0.03], { alpha: 0.8 * line });
        if (off > 0.01) {
          const pts = [[BX - W / 2, HALF, Z + 0.01], [BX + W / 2, HALF, Z + 0.01], [BX + W / 2, HALF + off, Z + 0.01], [BX - W / 2, HALF + off, Z + 0.01]];
          d.quad(...pts, tint(RUST, 0.45));
          d.outline(pts, { width: 1.3, color: RUST });
        } else if (off < -0.01) {
          const y0 = HALF + off;
          for (const [p, q] of [[[BX - W / 2, y0], [BX - W / 2, HALF]], [[BX + W / 2, y0], [BX + W / 2, HALF]]]) dashes(d, [p[0], p[1], Z + 0.03], [q[0], q[1], Z + 0.03], { color: RUST, width: 1.2 });
        }
        s.label([BX, 1.42, Z], "卖不掉", { size: 3.2, bg: true, color: RUST, alpha: s.show(6.9, 8.2) });
        s.label([BX, 1.42, Z], "开不了工", { size: 3.2, bg: true, color: RUST, alpha: s.show(8.8, 10.6) });
      },
    },
    // 4. The account lies on a table with nobody at it; every owner reads only his own orders.
    {
      dur: 9.5,
      say: "这本账必须对上，却没人管。对上是碰巧；对不上，就被硬扳回来。",
      cast: {
        boss2: { who: ROLES.boss2, ...stand(-1.42, 0.15, 0.25, reading(-1.42, 0.15)) },
        boss3: { who: ROLES.boss3, ...stand(-0.92, 0.32, -0.2, reading(-0.92, 0.32, [cue.arm(2.2, "scratch", "R", 0.3), cue.arm(3.6, read, "R", 0.3)])) },
        blue: stand(0.92, 0.32, 0.2, reading(0.92, 0.32, [cue.face(1.6, { smile: 0.5, brow: 0 })])),
        boss4: { who: ROLES.boss4, ...stand(1.42, 0.15, -0.25, reading(1.42, 0.15)) },
      },
      draw(d, s) {
        const { u } = s;
        d.box({ at: [0, 0, -0.2], size: [1.0, 0.72, 0.5], fill: WOOD }, { width: 0.9 });
        rect(d, [-0.46, 0.72, -0.2], 0.92, 0.76, CREAM);
        account(d, [0, 0.8, -0.196], 0.52);
        s.label([0, 0.38, 0.06], "没人管", { size: 3.2, bg: true, alpha: s.show(1.3) });
        // The orders each of them holds.
        for (const j of Object.values(s.j)) {
          const c = mix(j.handL, j.handR, 0.5);
          sheet(d, [c[0] - 0.11, c[1] - 0.07, c[2] + 0.03], 0.22, 0.26, PAPER, 2);
        }
        // The balance on top of it.
        const tilt = drift(u);
        scales(d, [0, 1.48, -0.2], 1, tilt);
        if (u > 3.3 && u < 4.7) sign(d, "v", [0, 2.42, -0.2], 0.1 * s.pop(3.3), { width: 1.5, alpha: s.show(3.3, 4.4) });
        s.label([0, 2.74, 0], "碰巧", { size: 3.2, bg: true, alpha: s.show(3.4, 4.5) });
        s.label([0, 2.74, 0], "对不上", { size: 3.2, bg: true, color: RUST, alpha: s.show(5.5, 6.6) });
        s.label([0, 2.74, 0], "硬扳回来", { size: 3.4, bg: true, color: RUST, alpha: s.show(6.85) });
        if (u > 6.7 && u < 7.5) for (const side of [-1, 1]) {
          const a = 1 - s.ramp(6.9, 7.5);
          d.line([side * 0.72, 2.3, -0.2], [side * 0.9, 2.42, -0.2], { width: 1.2, color: RUST, alpha: a });
          d.line([side * 0.74, 2.1, -0.2], [side * 0.95, 2.1, -0.2], { width: 1.2, color: RUST, alpha: a });
        }
      },
    },
    // 5. To grow, the gear pile has to grow first; the balance swings harder.
    {
      dur: 8.5,
      say: "要扩大，做齿轮的就得跑在前头，比例更难对。",
      cast: {
        boss2: { who: ROLES.boss2, ...stand(-1.46, 0.2, 0.6, [
          cue.look(-1, [GX, 2.0, 0.2]), cue.arm(1.0, "up", "L", 0.35), cue.face(1.2, { smile: 0.8, brow: 0 }),
          cue.arm(3.4, "swing", "L"), cue.look(3.8, [0, 1.7, 0.2], 0.4), cue.face(4.2, { smile: -0.4, brow: 0.8, eyes: 1.3 }), cue.arm(4.6, "scratch", "L", 0.3),
        ]) },
        blue: stand(1.46, 0.2, -0.6, [
          cue.look(-1, [GX, 2.0, 0.2]), cue.look(2.4, [0, 1.7, 0.2], 0.3), cue.face(2.8, { eyes: 1.6, open: 0.6, brow: 1 }),
          cue.arm(3.0, "onHead", "both", 0.3), cue.body(3.0, { lean: -0.08, dur: 0.3 }),
        ]),
      },
      draw(d, s) {
        const { u } = s;
        // Both piles would like to be bigger; the gear pile has to get there first.
        const more = 0.3;
        const k = s.ramp(1.0, 2.2);
        stack(d, GX, [...GEARS, [more / U, TONE, k]]);
        stack(d, BX, LOAVES);
        const wish = s.show(0.4);
        for (const [x, y0, h] of [[GX, 2.04, more], [BX, 1.02, more / 2]]) {
          const c = [[x - W / 2, y0], [x - W / 2, y0 + h], [x + W / 2, y0 + h], [x + W / 2, y0]];
          for (let i = 0; i < 3; i++) dashes(d, [c[i][0], c[i][1], Z + 0.03], [c[i + 1][0], c[i + 1][1], Z + 0.03], { alpha: 0.75 * wish });
        }
        if (k > 0.6) sign(d, "+", [GX, 2.04 + more / 2, Z + 0.01], 0.07 * s.pop(1.8), { width: 1.3 });
        gearOn(d, GX, 2.04 + more * k, u > 1 ? (u - 1) * 2 : 0, 0.13);
        breadOn(d, BX, 1.02);
        s.label([GX, 2.9, Z], "跑在前头", { size: 3, bg: true, alpha: s.show(2.3) });
        // The balance between them.
        const wild = 0.1 + 0.36 * s.ramp(2.2, 6.0);
        const tilt = -0.16 * s.ramp(1.0, 2.2) + wild * Math.sin(u < 2.2 ? u * 2.4 : 2.2 * 2.4 + (u - 2.2) * 5.2);
        d.line([0, 0, 0], [0, 1.25, 0], { width: 1.1 });
        d.line([-0.2, 0, 0], [0.2, 0, 0], { width: 1.1 });
        scales(d, [0, 1.25, 0], 1, tilt);
      },
    },
    // 6. Mr Moneybags shuts the big ledger and opens his own.
    {
      dur: 8.5,
      say: "这是从天上往下看。老板们自己的账本上，记的完全是另一回事。",
      cast: {
        blue: stand(0.5, 0.25, LEFT, [
          cue.look(-1, [-0.5, 1.5, 0]),
          cue.arm(1.3, { world: (t) => [-0.55 + 0.65 * Math.cos(Math.PI * ease((t - 1.8) / 1.0)), 1.45, 0.36] }, "L", 0.4), cue.arm(2.5, "swing", "L"),
          cue.turn(3.0, 0.15, 0.5), cue.arm(3.3, read, "both", 0.4), cue.look(3.4, [0.5, 0.92, 0.9], 0.4),
          cue.face(4.8, { smile: 0.8, brow: 0 }),
        ]),
      },
      draw(d, s) {
        const { u } = s;
        const spine = -0.55;
        const page = 0.65;
        const turn = Math.PI * s.ramp(1.8, 2.8);
        const c = Math.cos(turn);
        d.box({ at: [spine, 0, -0.32], size: [1.4, 0.98, 0.4], fill: WOOD }, { width: 0.9 });
        // The big ledger: one pile to a page. The right-hand page comes over and the cover shuts on it.
        rect(d, [spine - page, 0.98, -0.1], page, 0.9, CREAM);
        const gearPile = amounts(d, [spine - page / 2 - 0.09, 1.06, -0.096], GEARS, { unit: 0.62 / 6000, w: 0.18, outline: 0.7 });
        gear(d, [spine - page / 2, gearPile.end[1] + 0.075, -0.096], 0.05);
        if (c > 0.02) {
          rect(d, [spine, 0.98, -0.1], page * c, 0.9, CREAM);
          if (c > 0.97) {
            const breadPile = amounts(d, [spine + page / 2 - 0.09, 1.06, -0.096], LOAVES, { unit: 0.62 / 6000, w: 0.18, outline: 0.7 });
            bread(d, [spine + page / 2, breadPile.end[1] + 0.008, -0.096], 0.5);
          }
        } else if (c < -0.02) {
          rect(d, [spine + page * c, 0.98, -0.09], -page * c, 0.9, DEEP);
          if (c < -0.9) d.line([spine - 0.1, 1.88, -0.085], [spine - 0.1, 1.5, -0.085], { width: 0.9, color: YELLOW });
        }
        d.line([spine, 0.98, -0.085], [spine, 1.88, -0.085], { width: 1.1 });
        s.label([lerp(spine, spine - page / 2, s.ramp(1.8, 2.8)), 2.04, 0], "总账", { size: 3.4, bg: true, alpha: s.show(0.5) });
        // His own little ledger, and a closer look at its page.
        const j = s.j.blue;
        const open = s.ramp(3.9, 4.3);
        const k = s.pop(3.5);
        if (k > 0) {
          const h = mix(j.handL, j.handR, 0.5);
          const at = [h[0], h[1] - 0.04, h[2] + 0.04];
          if (open < 0.05) rect(d, [at[0] - 0.07 * k, at[1], at[2]], 0.14 * k, 0.19 * k, DEEP);
          else {
            rect(d, [at[0] - 0.14 * open, at[1], at[2]], 0.14 * open, 0.19, CREAM);
            rect(d, [at[0], at[1], at[2]], 0.14 * open, 0.19, CREAM);
          }
          const z = s.pop(4.5, 0.35);
          if (z > 0) {
            const x0 = 0.02;
            const y0 = 1.98;
            const w = 1.0 * Math.min(1, z);
            const hh = 0.72 * Math.min(1, z);
            d.line([at[0] - 0.14, at[1] + 0.19, at[2]], [x0, y0, 0], { width: 0.5, alpha: 0.45 });
            d.line([at[0] + 0.14, at[1] + 0.19, at[2]], [x0 + w, y0, 0], { width: 0.5, alpha: 0.45 });
            rect(d, [x0, y0, 0], w, hh, CREAM);
            d.line([x0 + w / 2, y0, 0.002], [x0 + w / 2, y0 + hh, 0.002], { width: 0.9 });
            if (z >= 1) for (let i = 0; i < 4; i++) for (const side of [0, 1]) {
              const lx = x0 + 0.07 + side * 0.5;
              d.line([lx, y0 + 0.58 - i * 0.14, 0.002], [lx + (i === 3 ? 0.2 : 0.36), y0 + 0.58 - i * 0.14, 0.002], { width: 0.6, color: GREY });
            }
          }
        }
        s.label([0.52, 2.86, 0], "自己的账本", { size: 3.2, alpha: s.show(4.9) });
        s.label([0.52, 2.34, 0], "？", { size: 6.5, color: RUST, alpha: s.show(5.6) });
      },
    },
  ],
});
