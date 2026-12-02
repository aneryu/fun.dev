// Episode 7 (Capital I, ch. 22-24): the snowball. The blue part goes back in and comes out
// larger; what that does to wages and to the people at the gate; and where it all began.

import { BLUE, BROWN, CREAM, FRONT, GREY, LEFT, ORANGE, PAPER, RIGHT, ROLES, RUST, TONE, YELLOW, cue, ease, episode, fly, held, lerp, mix, stand, tint } from "./kit.js";
import { amounts, arrow, coins, crate, factory, fence, gate, gear, loom, machine, plot, rect, sheep, sign, yarn } from "./props.js";

const tend = { at: [0.2, -0.58, 0.62], pole: [0.4, 0, -1], wave: { amp: [0.1, 0.05, 0.03], freq: 2.4 } }; // hands busy at a machine
const point = { at: [0.22, 0.42, 0.72], pole: [0.6, -0.6, 0] }; // pointing up at the diagram
const shoulder = { at: [0.0, -0.1, 0.4], pole: [0.6, -0.8, 0] }; // holding a stick over the shoulder
const GHOST = tint(BLUE, 0.22); // a blue part that has been sent on
const LAND = tint(BROWN, 0.3);

// Beat 1: three rounds side by side. Round k starts with orange and yellow of 1.5^k each.
const U1 = 0.148;
const COL = [-0.95, 0, 0.95];
const WORK = [-0.4, 0.5, 1.4]; // where the three workers stand
const MACH = [-0.87, 0.03, 0.93];
const SENT = [3.3, 6.0]; // when round k's blue sets off for round k + 1

// Beat 2: everyone runs at the same pace; Mr Moneybags falters once and the others close in.
const RUN = 3.2;
const PITCH = 1.0; // how far apart they end up: the distance between meshing wheels
const X0 = -2.24; // where his run begins, a second before the beat does
const FALTER = 4.3; // when he has come to a stop
const LEG = RUN * (FALTER + 1 - 0.6);
// Distance covered t seconds into a walk of length L (cruising at v, ramping over r), as act.js does it.
const gone = (t, v, r, L) => { const total = L / v + r; return t <= 0 ? 0 : t >= total ? L : t < r ? (v * t * t) / (2 * r) : t > total - r ? L - (v * (total - t) ** 2) / (2 * r) : v * (t - r / 2); };
const leadX = (u) => X0 + gone(u + 1, RUN, 0.6, LEG) + gone(u - FALTER, RUN, 0.6, 60);

// Beat 3: how thick the yellow part of the day's new value is, and what that leaves to pile up.
const wage = (u) => 0.45 + 0.27 * (ease((u - 2.8) / 1.6) - ease((u - 6.4) / 1.2));
const pace = (u) => Math.max(0, (1 - wage(u) - 0.22) / 0.33); // 1: full speed
const PILED = [0]; // the running total of `pace`, every 0.05 s
for (let i = 1; i <= 260; i++) PILED.push(PILED[i - 1] + 0.05 * pace(i * 0.05));
const piled = (u) => { const x = Math.min(259.99, Math.max(0, u / 0.05)); const i = Math.floor(x); return lerp(PILED[i], PILED[i + 1], x - i); };

// Beat 4: the gate, and the share of orange in each new lot of capital.
const GATE = [-1.0, 0, -0.35];
const SHARE = [0.5, 0.65, 0.78, 0.88];
const LOT = [-0.05, 0.42, 0.89, 1.36];
const LOT_AT = [0.5, 1.2, 2.2, 3.2];
const SPOT = [[0.45, 0.2], [0.93, 0.48], [1.4, 0.15]]; // where the three stand outside
const inside = [GATE[0], -0.85];
const door = [GATE[0] + 0.05, 0.25];

// Beat 5: the blue pile, block by block (when each lands).
const PILE = Array.from({ length: 14 }, (_, i) => ({ w: 0.95 - 0.028 * i, t: i < 9 ? 0.9 + i * 0.44 : 6.5 + (i - 9) * 0.4 }));

// A stick over the shoulder with a bundle tied to its end.
function bindle(d, j, side, k = 1) {
  const hand = j[`hand${side}`];
  const top = j[`shoulder${side}`];
  const end = [top[0] - j.forward[0] * 0.42, top[1] + 0.2, top[2] - j.forward[2] * 0.42];
  d.line(hand, end, { width: 1, color: BROWN });
  d.ball([end[0], end[1] - 0.08, end[2]], 0.13 * k, { fill: TONE }, { width: 0.8 });
}
// A whip from a hand: `crack` 0 (hanging) to 1 (laid out as far as `to`).
function whip(d, hand, to, crack) {
  const pts = [];
  for (let i = 0; i <= 10; i++) {
    const k = i / 10;
    const hang = [hand[0] - 0.22 * Math.sin(k * 2.2), hand[1] - 0.7 * k, hand[2]];
    const out = mix(hand, to, k);
    pts.push(mix(hang, [out[0], out[1] + 0.14 * Math.sin(Math.PI * k), out[2]], crack));
  }
  d.stroke(pts, { width: 1, taper: 1.2 });
}

export default episode({
  id: "kapital-07",
  no: 7,
  title: "雪球",
  beats: [
    // 1. The blue part goes back in as a new machine and a new hand; the next blue part is larger.
    {
      dur: 10.5,
      say: "把多出来的再投进去，生出更多的多出来。这叫积累。",
      cast: {
        blue: stand(-1.46, 0.3, RIGHT, [
          cue.look(-1, [-0.6, 1.0, 0]), cue.look(2.0, [COL[0], 2.3, 0], 0.4),
          cue.arm(3.1, point, "R", 0.3), cue.look(3.5, [COL[1], 2.4, 0], 0.5), cue.arm(4.4, "hip", "R", 0.4),
          cue.arm(5.8, point, "R", 0.3), cue.look(6.2, [COL[2], 2.6, 0], 0.5), cue.arm(7.1, "hip", "both", 0.4), cue.face(7.1, { smile: 0.9, brow: 0 }),
        ]),
        yellow: stand(WORK[0], 0.15, LEFT, [cue.arm(-1, tend), cue.look(-1, [MACH[0], 0.4, -0.3]), cue.look(4.7, [WORK[1], 1.4, 0.2], 0.3), cue.look(5.5, [MACH[0], 0.4, -0.3], 0.3)]),
        w2: { who: ROLES.worker2, ...stand(3.7, 0.3, LEFT, [cue.walk(2.45, [WORK[1], 0.15]), cue.arm(4.9, tend), cue.look(4.9, [MACH[1], 0.4, -0.3])]) },
        w3: { who: ROLES.worker3, ...stand(3.7, 0.3, LEFT, [cue.walk(5.7, [WORK[2], 0.15]), cue.arm(7.55, tend), cue.look(7.55, [MACH[2], 0.4, -0.3])]) },
      },
      draw(d, s) {
        const base = 1.95;
        const w = 0.44;
        machine(d, [MACH[0], 0, -0.35], 0.8, s.u, { speed: 1.4 });
        for (let r = 0; r < 2; r++) { const m = s.pop(SENT[r] + 0.95, 0.35); if (m > 0) machine(d, [MACH[r + 1], 0, -0.35], 0.8 * m, s.u, { speed: 1.4 }); }
        const grown = [s.ramp(2.2, 3.0), s.ramp(SENT[0] + 1.6, SENT[0] + 2.4), s.ramp(SENT[1] + 1.6, SENT[1] + 2.4)];
        for (let k = 0; k < 3; k++) {
          const born = k === 0 ? s.pop(1.8, 0.3) : s.ramp(SENT[k - 1] - 0.4, SENT[k - 1]);
          if (born <= 0) continue;
          const old = k === 0 ? 1 : 1.5 ** (k - 1);
          const add = k === 0 ? 0 : old / 2;
          const landed = k === 0 ? 0 : s.ramp(SENT[k - 1] + 0.8, SENT[k - 1] + 1.05);
          const gone_ = k < 2 ? s.ramp(SENT[k], SENT[k] + 0.4) : 0;
          const x = COL[k] - w / 2;
          const m = amounts(d, [x, base, 0], [[old, ORANGE, born], [add, ORANGE, landed], [old, YELLOW, born], [add, YELLOW, landed], [1.5 ** k, mix(BLUE, GHOST, gone_), grown[k]]], { unit: U1, w });
          if (k === 1) {
            const tag = s.show(SENT[0] + 1.0, SENT[1] - 0.5);
            s.label([x + w + 0.05, m[1][1], 0], "新机器", { size: 2.7, align: "left", alpha: tag });
            s.label([x + w + 0.05, m[3][1], 0], "新人手", { size: 2.7, align: "left", alpha: tag });
          }
          if (k > 0 && landed > 0.5) {
            const from = [COL[k - 1] + w / 2 + 0.03, base + (2 * old + old / 2) * U1, 0];
            arrow(d, from, [x - 0.03, m[1][1], 0], { width: 0.7, head: 0.07, alpha: 0.8 });
            arrow(d, from, [x - 0.03, m[3][1], 0], { width: 0.7, head: 0.07, alpha: 0.8 });
          }
          // The blue part on its way over: half of it turns orange, half yellow.
          if (k < 2) {
            const f = s.ramp(SENT[k], SENT[k] + 0.95);
            if (f > 0 && f < 0.97) {
              const mine = 1.5 ** k;
              const turn = Math.min(1, Math.max(0, (f - 0.3) / 0.5));
              const x1 = COL[k + 1] - w / 2;
              const a = fly([x, base + 2 * mine * U1, 0.01], [x1, base + mine * U1, 0.01], f, 0.3);
              const b = fly([x, base + 2.5 * mine * U1, 0.01], [x1, base + 2.5 * mine * U1, 0.01], f, 0.3);
              rect(d, a, w, (mine / 2) * U1, mix(BLUE, ORANGE, turn));
              rect(d, b, w, (mine / 2) * U1, mix(BLUE, YELLOW, turn));
            }
          }
        }
        if (s.u > 8.9) arrow(d, [COL[2] + w / 2 + 0.05, base + 6.5 * U1, 0], [COL[2] + w / 2 + 0.05 + 0.3 * s.ramp(8.9, 9.3), base + 6.5 * U1, 0], { width: 0.8 });
        s.label([COL[0], 2.78, 0], "积累", { size: 4.6, bg: true, alpha: s.show(8.5) });
      },
    },
    // 2. He runs, and so do the owners behind him: whoever stops growing loses what he has.
    {
      dur: 10.5,
      say: "他贪，可这不是他一个人的毛病：不扩大，就保不住本钱。他只是这台机器上的一个轮子。",
      ground: false,
      box: (u, tall) => { const cx = leadX(u) - lerp(-1.4, 1.0, ease(u / 1.8)); return tall ? [cx - 1.7, cx + 1.7, -1.0, 3.3] : [cx - 2.5, cx + 2.5, -0.55, 2.95]; },
      cast: {
        blue: { ...stand(X0, 0.25, RIGHT, (A) => [
          cue.walk(-1, [X0 + LEG, 0.25], { speed: RUN }), cue.walk(FALTER, [X0 + LEG + 60, 0.25], { speed: RUN }),
          cue.face(-1, { smile: 0.9, brow: 0.2, eyes: 1.2 }), cue.look(-1, (t) => [leadX(t) + 0.5, 2.3, 0.25]),
          cue.face(3.5, { smile: -0.4, open: 0.7, brow: 0.5, eyes: 0.9 }), cue.look(3.6, (t) => [leadX(t) + 0.6, 0.5, 0.6], 0.3),
          cue.look(4.15, (t) => A.boss2.spot(t), 0.2), cue.face(4.2, { eyes: 1.7, open: 0.9, brow: 1, smile: -0.5 }),
          cue.look(5.0, null, 0.3), cue.face(5.3, { smile: -0.5, open: 0.3, brow: -0.7, eyes: 1.1 }),
        ]), rhythm: { accel: 0.6 } },
        boss2: { who: ROLES.boss2, ...stand(X0 - 2.16 - PITCH, 0.1, RIGHT, (A) => [
          cue.walk(-1, [X0 + 90, 0.1], { speed: RUN }), cue.face(-1, { smile: 0.5, brow: -0.8, eyes: 1.1 }), cue.look(-1, (t) => A.blue.spot(t)),
          cue.arm(4.0, "chase", "R", 0.3), cue.arm(5.2, "swing", "R", 0.3),
        ]) },
        boss3: { who: ROLES.boss3, ...stand(X0 - 2.16 - 2 * PITCH, 0.3, RIGHT, (A) => [
          cue.walk(-1, [X0 + 90, 0.3], { speed: RUN }), cue.face(-1, { smile: 0.3, brow: -0.6 }), cue.look(-1, (t) => A.blue.spot(t)),
        ]) },
      },
      draw(d, s) {
        const u = s.u;
        d.line([-20, 0, -0.9], [70, 0, -0.9], { width: 0.8 });
        for (let i = 0; i < 4; i++) factory(d, [-3.5 + i * 6.3, 0, -0.75], 0.9 + 0.2 * ((i * 7) % 3), u, { smoke: false });
        for (let i = 0; i < 64; i++) d.line([-8 + i * 1.3, 0.004, 0.62], [-7.78 + i * 1.3, 0.004, 0.62], { width: 0.6, alpha: 0.5 });
        const names = ["blue", "boss2", "boss3"];
        const X = names.map((n) => s.A[n].performance.rootAt(u)[0]);
        // Each one's capital, over his head. His stops growing while he falters, and crumbles.
        const peak = 0.46 + 0.04 * 3.4;
        const size = [0.46 + 0.04 * Math.min(u, 3.4) - 0.2 * s.ramp(3.9, 5.0) + 0.085 * Math.max(0, u - 5.4), 0.38 + 0.042 * u, 0.32 + 0.042 * u];
        names.forEach((n, i) => {
          const growing = i > 0 || u < 3.4 || u > 5.4;
          const b = (u * 1.3 + i * 0.37) % 1;
          amounts(d, [X[i] - 0.16, 1.95, 0], [[size[i] / 2, ORANGE], [size[i] / 2, YELLOW], [growing ? 0.06 * (b < 0.8 ? b / 0.8 : (1 - b) / 0.2) : 0, BLUE]], { unit: 1, w: 0.32 });
        });
        s.label([X[0], 1.95 + size[0] + 0.24, 0], "本钱", { size: 3, alpha: s.show(0.7, 3.3) });
        const lost = s.show(3.9, 5.5, 0.2);
        if (lost > 0.02) {
          d.outline([[X[0] - 0.16, 1.95 + size[0], 0], [X[0] + 0.16, 1.95 + size[0], 0], [X[0] + 0.16, 1.95 + peak, 0], [X[0] - 0.16, 1.95 + peak, 0]], { width: 1, color: RUST, alpha: lost });
          [3.95, 4.2, 4.45, 4.7].forEach((t0, i) => {
            const f = u - t0;
            if (f > 0 && f < 0.75) rect(d, [X[0] - 0.2 + i * 0.11 + 0.3 * f * (i % 2 ? 1 : -1), 1.95 + size[0] - 2.4 * f * f, 0.01], 0.11, 0.08, i % 2 ? YELLOW : ORANGE, { outline: 0.7 });
          });
          sign(d, "!", [X[0] + 0.4, 1.5, 0.3], 0.13 * s.pop(4.2), { width: 1.8, color: RUST, alpha: lost });
        }
        // The wheels they turn out to be: three in mesh, and more before and after.
        [-1, 0, 1, 2, 3].forEach((i) => {
          const k = s.pop(6.9 + 0.15 * Math.abs(i - 0), 0.4);
          const x = i < 0 ? X[0] + PITCH : i > 2 ? X[2] - PITCH : X[i];
          if (k > 0) gear(d, [x, 0.95, -0.42], 0.47 * k, (i % 2 ? -1 : 1) * u * 2.4 + (i % 2 ? Math.PI / 8 : 0), TONE);
        });
      },
    },
    // 3. More capital hires more hands, wages rise, the blue part thins, he slows, wages fall back.
    {
      dur: 11,
      say: "工资可以涨，但只能涨到不妨碍雪球滚动为止。",
      cast: {
        blue: stand(1.34, 0.2, LEFT, [
          cue.arm(0.4, "hail", "L", 0.3), cue.look(0.4, [-1.2, 1.4, 0.2]), cue.face(0.4, { smile: 0.6, brow: 0 }),
          cue.arm(2.6, "swing", "L", 0.4), cue.look(2.9, [0.7, 2.6, 0], 0.4), cue.face(3.6, { smile: -0.6, brow: -0.8 }),
          cue.arm(4.4, "cross", "both", 0.4), cue.look(4.8, [-1.2, 1.4, 0.2], 0.4), cue.arm(4.9, "out", "L", 0.3), cue.arm(5.9, "cross", "L", 0.4),
          cue.look(6.4, [0.7, 2.4, 0], 0.4), cue.face(7.4, { smile: 0.8, brow: 0 }), cue.arm(7.6, "hip", "both", 0.4),
          cue.arm(8.3, "hail", "L", 0.3), cue.look(8.3, [-1.2, 1.4, 0.2], 0.4),
        ]),
        yellow: stand(0.4, 0.2, RIGHT, [
          cue.look(-1, [1.3, 1.5, 0.2]), cue.look(3.0, [0.7, 2.5, 0], 0.4), cue.face(3.3, { smile: 1, eyes: 1.3 }), cue.hop(3.7, 0.1), cue.arm(3.7, "up", "both", 0.25), cue.arm(4.5, "swing", "both", 0.4),
          cue.face(6.7, { smile: -0.5, brow: 0.7 }), cue.look(7.6, [0.6, 0.4, 0.8], 0.5),
        ]),
        w2: { who: ROLES.worker2, ...stand(-0.2, 0.3, RIGHT, [
          cue.look(-1, [1.3, 1.5, 0.2]), cue.look(3.1, [0.7, 2.5, 0], 0.4), cue.face(3.4, { smile: 1 }), cue.arm(3.9, "up", "R", 0.25), cue.arm(4.6, "swing", "R", 0.4),
          cue.face(6.8, { smile: -0.5, brow: 0.7 }), cue.arm(7.2, "out", "both", 0.4),
        ]) },
        w3: { who: ROLES.worker3, ...stand(-3.7, 0.2, RIGHT, [
          cue.walk(0.6, [-0.82, 0.15]), cue.look(3.2, [0.7, 2.5, 0], 0.4), cue.face(3.5, { smile: 1 }),
          cue.face(5.0, { smile: -0.5, brow: 0.6 }), cue.look(5.0, null), cue.walk(5.5, [-3.9, 0.3]), cue.walk(8.5, [-0.82, 0.15]),
        ]) },
        woman: { who: ROLES.woman, ...stand(-3.9, 0.35, RIGHT, [
          cue.walk(0.9, [-1.42, 0.3]), cue.look(3.3, [0.7, 2.5, 0], 0.4), cue.face(4.9, { smile: -0.5, brow: 0.6 }), cue.look(4.9, null), cue.walk(5.1, [-4.1, 0.4]),
        ]), rhythm: { bounce: 0.4, lift: 1 } },
      },
      draw(d, s) {
        const u = s.u;
        const base = 1.95;
        // The capital, growing by what the blue part sends over.
        const cap = 0.5 + 0.06 * piled(u);
        const cx = -1.2;
        amounts(d, [cx, base, 0], [[cap / 2, ORANGE], [cap / 2, YELLOW]], { unit: 1, w: 0.42 });
        s.label([cx + 0.21, base - 0.13, 0], "本钱", { size: 3 });
        // A day's new value: wages below, the blue part above.
        const H = 0.95;
        const f = wage(u);
        const nx = 0.5;
        const m = amounts(d, [nx, base, 0], [[f * H, YELLOW], [(1 - f) * H, BLUE]], { unit: 1, w: 0.42 });
        s.label(m[0], "工资", { size: 3, halo: false });
        s.label(m[1], "蓝段", { size: 3, halo: false });
        const rising = s.show(2.9, 4.3, 0.2);
        const falling = s.show(6.5, 7.5, 0.2);
        if (rising > 0.02) arrow(d, [nx + 0.54, base + f * H - 0.12, 0], [nx + 0.54, base + f * H + 0.12, 0], { width: 1.1, alpha: rising });
        if (falling > 0.02) arrow(d, [nx + 0.54, base + f * H + 0.12, 0], [nx + 0.54, base + f * H - 0.12, 0], { width: 1.1, alpha: falling });
        // Blue blocks on their way to the capital: as thick as the blue part, as fast as he is going.
        const from = [nx - 0.22, base + (f + (1 - f) / 2) * H - 0.06, 0.01];
        const to = [cx + 0.42, base + cap - 0.06, 0.01];
        const thick = 0.2 * (1 - f);
        for (let j = 0; j < 3; j++) {
          const k = (piled(u) * 0.75 + j / 3) % 1;
          const p = fly(from, to, k, 0.2);
          rect(d, [p[0], p[1] + 0.06 - thick / 2, p[2]], 0.2, thick, BLUE, { outline: 0.7 });
        }
      },
    },
    // 4. Each new lot of capital buys more machine and less labour; those let go wait at the gate.
    {
      dur: 13.5,
      say: "新钱多买机器，少买人。换下来的人成了后备军：忙时叫进来，闲时推出去。有他们在门外，门里的人不敢抬价。",
      cast: {
        blue: stand(-0.3, -0.15, 0.5, [
          cue.arm(-1, "hip", "both"), cue.look(-1, [0.4, 2.5, 0]), cue.face(-1, { smile: 0.5, brow: 0 }),
          cue.look(4.6, [0.9, 1.4, 0.3], 0.4), cue.arm(6.6, "hail", "R", 0.3), cue.look(7.8, [GATE[0], 1.2, 0], 0.4), cue.arm(8.2, "hip", "R", 0.3),
          cue.arm(8.4, "out", "R", 0.3), cue.look(8.9, [0.5, 1.4, 0.3], 0.5), cue.arm(9.6, "hip", "R", 0.4),
          cue.look(10.6, [GATE[0], 1.5, 0], 0.4), cue.face(12.0, { smile: 1, brow: 0 }),
        ]),
        yellow: { ...stand(inside[0], inside[1], FRONT, [
          cue.walk(9.7, [GATE[0], -0.2]), cue.arm(10.5, "up", "R", 0.3), cue.face(10.5, { smile: 0.4, brow: 0.4 }), cue.look(10.5, [-0.3, 1.5, 0]),
          cue.look(11.3, [0.9, 1.4, 0.3], 0.3), cue.face(11.5, { smile: -0.5, brow: 0.9, eyes: 1.3 }), cue.arm(11.8, "hang", "R", 0.5), cue.body(11.9, { crouch: 0.05, lean: 0.06, dur: 0.5 }), cue.look(12.3, [GATE[0] + 0.2, 0.3, 0.6], 0.5),
        ]), hide: (u) => u < 9.6 },
        w2: { who: ROLES.worker2, ...stand(inside[0], inside[1], FRONT, [
          cue.walk(1.9, SPOT[0], { via: [door] }), cue.turn(3.9, LEFT, 0.4), cue.face(3.9, { smile: -0.4, brow: 0.6 }),
          cue.face(6.8, { smile: 0.7 }), cue.walk(6.8, inside, { via: [door], speed: 2.0 }), cue.face(8.4, { smile: -0.5, brow: 0.6 }), cue.walk(8.5, SPOT[0], { via: [door] }), cue.turn(10.4, LEFT, 0.4),
          cue.look(10.8, [GATE[0], 1.5, -0.2], 0.3), cue.arm(11.0, "hail", "L", 0.25), cue.body(11.0, { lean: 0.1, dur: 0.3 }),
        ]), hide: (u) => u < 1.85 },
        w3: { who: ROLES.worker3, ...stand(inside[0], inside[1], FRONT, [
          cue.walk(2.9, SPOT[1], { via: [door] }), cue.turn(5.2, LEFT, 0.4), cue.face(5.2, { smile: -0.4, brow: 0.6 }), cue.look(6.8, [GATE[0], 1.3, 0], 0.4),
          cue.arm(11.1, "hail", "L", 0.25), cue.body(11.1, { lean: 0.1, dur: 0.3 }),
        ]), hide: (u) => u < 2.85 },
        woman: { who: ROLES.woman, ...stand(inside[0], inside[1], FRONT, [
          cue.walk(3.9, SPOT[2], { via: [door] }), cue.turn(6.5, LEFT, 0.4), cue.face(3.9, { smile: -0.4, brow: 0.6 }), cue.look(6.9, [GATE[0], 1.3, 0], 0.4),
          cue.arm(11.2, "hail", "L", 0.25), cue.body(11.2, { lean: 0.1, dur: 0.3 }),
        ]), rhythm: { bounce: 0.4, lift: 1 }, hide: (u) => u < 3.85 },
      },
      draw(d, s) {
        const u = s.u;
        const board = gate(d, GATE, 1);
        s.label(board, u < 8.25 ? "忙时" : "闲时", { size: 3, halo: false, color: RUST, alpha: s.show(6.6, 8.1, 0.15) + s.show(8.4, 9.9, 0.15) });
        // The new lots: the same size, more and more of it orange.
        const base = 2.25;
        s.label([0.655, 2.9, 0], "新添的本钱", { size: 3, alpha: s.show(0.4) });
        LOT.forEach((x, i) => {
          const k = s.pop(LOT_AT[i], 0.3);
          if (k <= 0) return;
          const m = amounts(d, [x - 0.15, base, 0], [[SHARE[i], ORANGE, k], [1 - SHARE[i], YELLOW, k]], { unit: 0.5, w: 0.3 });
          // A machine goes in at the gate for each of them...
          if (i > 0) {
            const f = s.ramp(LOT_AT[i] + 0.15, LOT_AT[i] + 0.85);
            if (f > 0 && f < 1) machine(d, fly([m[0][0], m[0][1], 0.02], [GATE[0], 0.55, GATE[2] + 0.2], f, 0.3), 0.45 * (1 - ease((f - 0.75) / 0.25)), u, { smoke: false });
          }
        });
        s.label([0.93, 1.96, 0.3], "后备军", { size: 4.2, bg: true, alpha: s.show(5.9) });
        // The one inside would ask for more.
        const ask = s.show(10.7);
        s.label([GATE[0], 2.42, 0], "抬价", { size: 3.2, bg: true, alpha: ask });
        if (u > 11.9) sign(d, "x", [GATE[0], 2.42, 0.02], 0.15 * s.pop(11.9), { width: 1.6, color: RUST });
      },
    },
    // 5. What he has made stands over him.
    {
      dur: 10.5,
      say: "这一大堆是工人自己干出来的，却站到他对面管着他。干得越多，它越大。书里叫异化。",
      cast: {
        yellow: stand(-1.1, 0.15, RIGHT, [
          cue.arm(-1, tend), cue.look(-1, [-0.45, 0.4, -0.3]),
          cue.arm(4.9, "hang", "both", 0.4), cue.look(4.9, [0.45, 2.4, 0], 0.5), cue.face(5.0, { eyes: 1.6, brow: 1, open: 0.5, smile: -0.3 }), cue.body(5.1, { lean: -0.12, dur: 0.5 }),
          cue.body(6.2, { lean: 0.05, dur: 0.4 }), cue.arm(6.3, tend), cue.look(6.3, [-0.45, 0.4, -0.3], 0.3), cue.face(6.3, { smile: -0.6, brow: 0.5, open: 0, eyes: 1 }),
          cue.look(8.7, [0.35, 2.7, 0], 0.5), cue.face(8.7, { eyes: 1.4, brow: 0.9, smile: -0.6 }),
        ]),
      },
      draw(d, s) {
        const u = s.u;
        machine(d, [-0.45, 0, -0.35], 1, u, { speed: u > 4.9 && u < 6.3 ? 0 : 1.6, smoke: u < 4.9 || u > 6.3 });
        const loom_ = s.ramp(4.8, 5.8); // how far it leans over him
        const h = 0.2;
        PILE.forEach((b, i) => {
          const f = (u - (b.t - 0.45)) / 0.45;
          if (f <= 0) return;
          const at = [0.9 - b.w / 2 - 0.62 * loom_ * (i / 13) ** 2 + (i % 2 ? 0.02 : -0.02), i * h, -0.25];
          if (f >= 1) rect(d, at, b.w, h, BLUE);
          else { const p = fly([-0.3, 0.7, -0.25], at, f, 0.6); rect(d, p, b.w * (0.35 + 0.65 * f), h, BLUE); }
        });
        s.label([-0.85, 2.5, 0], "异化", { size: 5, bg: true, alpha: s.show(8.5) });
      },
    },
    // 6. Long before: the land is fenced for sheep, and the law whips and brands those turned off it.
    {
      dur: 12.8,
      say: "最早那批一无所有的人从哪来？不是因为懒：他们被赶下土地，又被法律用鞭子和烙铁逼成听话的雇工。",
      cast: {
        farmer: { who: ROLES.farmer, ...stand(-0.95, 0.12, LEFT, [
          cue.arm(-1, { at: [0.12, -0.5, 0.6], pole: [0.4, 0, -1], wave: { amp: [0, 0.12, 0.1], freq: 1.1 } }), cue.look(-1, [-1.35, 0.1, 0.1]),
          cue.look(2.4, [-1.35, 0.4, -0.2], 0.3), cue.face(2.5, { smile: -0.5, brow: 0.9, eyes: 1.3 }), cue.arm(2.6, "swing", "L"), cue.arm(2.9, shoulder, "R", 0.4),
          cue.walk(2.9, [0.0, 0.2], { keepFacing: true }), cue.turn(5.0, RIGHT, 0.5), cue.look(5.0, null), cue.walk(5.4, [0.5, 0.2]),
          cue.look(6.6, [1.2, 1.4, 0.2], 0.4), cue.face(6.8, { smile: -0.6, brow: 1, eyes: 1.4 }),
          cue.body(8.1, { crouch: 0.1, lean: -0.1, dur: 0.12 }), cue.arm(8.1, "chest", "both", 0.12), cue.face(8.1, { eyes: 0, open: 0.6, smile: -0.8 }),
          cue.turn(8.6, 0.25, 0.4), cue.body(8.7, { crouch: 0.04, lean: 0, dur: 0.4 }), cue.arm(8.8, "hang", "both", 0.4),
          cue.face(9.45, { eyes: 0, open: 0.9, smile: -1, brow: 1 }), cue.body(9.45, { crouch: 0.1, dur: 0.1 }), cue.body(9.9, { crouch: 0.03, lean: 0.08, dur: 0.5 }),
          cue.face(10.3, { eyes: 0.5, open: 0, smile: -0.7, brow: 0.6 }), cue.arm(10.6, "out", "both", 0.5), cue.look(10.6, [0.5, 0.2, 1.2], 0.5),
        ]) },
        woman: { who: ROLES.woman, ...stand(-0.5, -0.12, LEFT, [
          cue.arm(-1, { at: [0.2, -0.75, 0.5], pole: [0.4, 0, -1], wave: { amp: [0.08, 0.05, 0], freq: 1.4 } }), cue.body(-1, { lean: 0.3 }), cue.look(-1, [-0.8, 0.1, 0]), cue.face(-1, { smile: 0.2 }),
          cue.body(2.5, { lean: 0, dur: 0.4 }), cue.arm(2.6, "swing", "L"), cue.arm(2.8, shoulder, "R", 0.3), cue.look(2.5, [-1.35, 0.4, -0.2], 0.3), cue.face(2.6, { smile: -0.6, brow: 0.9 }),
          cue.look(3.3, null), cue.walk(3.3, [3.9, 0.45], { speed: 1.15 }),
        ]), rhythm: { bounce: 0.3, lift: 0.9 } },
        child: { who: ROLES.child, ...stand(-1.32, 0.3, RIGHT, [
          cue.look(-1, [-0.95, 0.9, 0.1]), cue.look(2.3, [-1.4, 0.3, -0.2], 0.2), cue.hop(2.45, 0.06), cue.walk(2.7, [4.2, 0.6], { speed: 1.3 }),
        ]) },
        inspector: { who: ROLES.inspector, ...stand(3.8, 0.2, LEFT, [
          cue.walk(5.1, [1.2, 0.2]), cue.look(5.1, [0.5, 1.2, 0.2]), cue.face(-1, { smile: -0.3, brow: -0.8, eyes: 1 }),
          cue.arm(7.7, "up", "L", 0.25), cue.arm(8.02, "reach", "L", 0.1), cue.arm(8.6, "hang", "L", 0.4),
          cue.arm(9.0, "reach", "L", 0.35), cue.arm(9.8, "hang", "L", 0.5), cue.arm(10.4, "cross", "both", 0.5),
        ]) },
      },
      draw(d, s) {
        const u = s.u;
        const { farmer, woman, child, inspector } = s.j;
        plot(d, -1.62, -0.28, -0.5, 0.36, LAND);
        const tilled = 1 - s.ramp(2.5, 3.3);
        if (tilled > 0.02) for (let i = 1; i < 9; i++) d.line([-1.62 + i * 0.149, 0.006, -0.5], [-1.62 + i * 0.149, 0.006, 0.36], { width: 0.4, alpha: 0.5 * tilled });
        // The hoe, while there is still a field to hoe.
        if (u < 2.75) { const h = mix(farmer.handL, farmer.handR, 0.5); d.line([h[0] + 0.2, h[1] + 0.32, h[2]], [h[0] - 0.42, 0.03, h[2]], { width: 1, color: BROWN }); d.line([h[0] - 0.42, 0.03, h[2]], [h[0] - 0.34, 0.13, h[2]], { width: 1.4 }); }
        [[-1.36, -0.12, 2.3], [-0.9, -0.3, 2.9], [-0.52, -0.05, 3.5]].forEach(([x, z, t0], i) => { const k = s.pop(t0, 0.3); if (k > 0) sheep(d, [x, 0.01 * Math.max(0, Math.sin(u * 2 + i * 2)), z], 1.3 * k); });
        const closed = s.ramp(2.9, 4.6);
        if (closed > 0.02) fence(d, -1.64, -1.64 + 1.4 * closed, 0.42, 0.52);
        if (u > 3.0 && farmer) bindle(d, farmer, "R", u < 8.1 ? 1 : 0); // the stick stays in his hand; the bundle falls
        if (woman && u > 2.9) bindle(d, woman, "R");
        if (u > 8.1) { const f = Math.min(1, (u - 8.1) / 0.35); d.ball([0.22, lerp(1.2, 0.13, f * f), 0.35], 0.13, { fill: TONE }, { width: 0.8 }); }
        // The law: a whip, then the iron.
        if (inspector) {
          const hand = held(inspector, "L");
          const crack = s.ramp(7.98, 8.1) * (1 - s.ramp(8.25, 8.7));
          if (u < 8.9) whip(d, hand, [farmer.chest[0] + 0.1, farmer.chest[1], farmer.chest[2] + 0.1], crack);
          else if (u < 9.9) {
            const to = [farmer.chest[0] + 0.02, farmer.chest[1] - 0.13, farmer.chest[2] + 0.12];
            const tip = mix(hand, to, 0.3 + 0.7 * s.ramp(9.0, 9.4) * (1 - s.ramp(9.55, 9.85)));
            d.line(hand, tip, { width: 1.2 });
            d.ball(tip, 0.035, { fill: RUST }, { width: 0.5, color: RUST });
          }
        }
        // The brand: V, for vagabond.
        if (u > 9.42 && farmer) {
          const c = [farmer.chest[0] + farmer.forward[0] * 0.11, farmer.chest[1] - 0.14, farmer.chest[2] + farmer.forward[2] * 0.11];
          const k = 0.065 * s.pop(9.42, 0.25);
          d.stroke([[c[0] - k, c[1] + k, c[2]], [c[0], c[1] - k, c[2]], [c[0] + k, c[1] + k, c[2]]], { width: 1.5, color: RUST });
        }
      },
    },
    // 7. The picture tears in two: land and tools on one side, a man with two hands on the other.
    {
      dur: 9.5,
      say: "把人和他赖以为生的东西分开，是这一切的起点。",
      ground: false,
      cast: {
        yellow: stand(0.2, 0.1, LEFT, [
          cue.arm(-1, { at: [0.25, -0.25, 0.75], pole: [0.3, -1, 0], wave: { amp: [0.16, 0.03, 0], freq: 2.2 } }), cue.look(-1, [-0.5, 0.7, 0]),
          cue.face(1.2, { eyes: 1.6, brow: 1, open: 0.6, smile: -0.3 }), cue.arm(1.3, "reach", "both", 0.25), cue.walk(1.5, [0.5, 0.1], { keepFacing: true, speed: 0.5 }),
          cue.arm(2.7, "out", "both", 0.5), cue.look(2.8, [0.2, 0.7, 0.5], 0.4), cue.face(2.9, { eyes: 1, brow: 0.8, open: 0, smile: -0.7 }),
          cue.look(4.6, [-0.9, 0.8, 0], 0.4), cue.walk(5.0, [0.42, 0.15], { speed: 0.6 }), cue.look(6.2, [-0.45, 1.4, 0.15], 0.4),
        ]),
        blue: stand(-3.9, 0.15, RIGHT, [
          cue.walk(3.3, [-0.45, 0.15], { speed: 1.2 }), cue.arm(3.3, "halfUp", "R", 0.3), cue.look(3.3, [0.4, 1.4, 0.15]), cue.face(6.4, { smile: 0.8, brow: 0 }),
        ]),
      },
      draw(d, s) {
        const u = s.u;
        const gap = 0.26 * s.ramp(1.5, 2.6); // how far each half has moved
        const torn = s.ramp(1.0, 1.5); // how far down the tear has run
        // The wall behind, in two halves along a jagged line.
        const top = 4.6;
        const n = 20;
        const edge = (i) => [(i % 2 ? 0.07 : -0.07) * (i === 0 || i === n ? 0 : 1), top - (top * i) / n];
        for (let i = 0; i < n; i++) {
          const [xa, ya] = edge(i);
          const [xb, yb] = edge(i + 1);
          d.quad([-4 - gap, ya, -1], [xa - gap, ya, -1], [xb - gap, yb, -1], [-4 - gap, yb, -1], TONE);
          d.quad([xa + gap, ya, -1], [4 + gap, ya, -1], [4 + gap, yb, -1], [xb + gap, yb, -1], TONE);
          if (i / n < torn) for (const side of [-1, 1]) d.line([xa + side * gap, ya, -0.99], [xb + side * gap, yb, -0.99], { width: 1.1 });
        }
        d.line([-9, 0, -0.9], [-gap, 0, -0.9], { width: 0.8 });
        d.line([gap, 0, -0.9], [9, 0, -0.9], { width: 0.8 });
        // His land and his loom go with the other half.
        plot(d, -1.6 - gap, -0.42 - gap, 0.42, 0.85, LAND, 7);
        loom(d, [-0.42 - gap, 0, -0.2], 1);
        s.label([-1.0 - gap, 0.2, 0.85], "土地", { size: 3.2, bg: true, alpha: s.show(3.0), dy: 3 });
        s.label([-0.42 - gap, 1.3, -0.2], "工具", { size: 3.2, bg: true, alpha: s.show(3.4) });
        s.label([s.j.yellow.head[0] + 0.1, 2.0, 0], "只剩两只手", { size: 3.2, bg: true, alpha: s.show(3.8) });
        if (s.j.blue && u > 3.2) { const h = held(s.j.blue, "R", 0.05); coins(d, h, 5, { r: 0.05 }); }
      },
    },
    // 8. So far the blue part is a heap of yarn in a warehouse.
    {
      dur: 8.5,
      say: "可是到这里，蓝段还只是一堆纱。它得先卖出去。",
      cast: {
        blue: stand(1.2, 0.25, LEFT, [
          cue.look(-1, [0, 0.8, 0]), cue.arm(2.3, "reach", "L", 0.4), cue.body(2.3, { lean: 0.1, dur: 0.4 }), cue.arm(3.4, "halfUp", "L", 0.4), cue.body(3.4, { lean: 0, dur: 0.4 }), cue.look(3.5, [0.9, 1.0, 0.4], 0.3),
          cue.face(3.6, { smile: -0.7, brow: -0.6 }), cue.look(4.8, [0.9, 2.3, 0], 0.4), cue.arm(5.2, "scratch", "L", 0.4), cue.face(5.4, { smile: -0.3, brow: 0.8 }),
        ]),
      },
      draw(d, s) {
        const u = s.u;
        // The warehouse: crates to the left, the yarn in a heap.
        for (let row = 0; row < 3; row++) for (let col = 0; col < 2; col++) crate(d, [-1.42 + col * 0.34 + (row % 2) * 0.04, row * 0.26, -0.3], 1.05);
        const cones = [];
        for (let row = 0; row < 4; row++) for (let i = 0; i < 5 - row; i++) cones.push([-0.44 + (i + row / 2) * 0.22, row * 0.23, 0.1 - row * 0.02]);
        cones.forEach((c) => yarn(d, c, 1.25));
        // Its value, as in episode 3; the blue end of it is these few cones.
        const bar_ = s.pop(0.5, 0.35);
        if (bar_ > 0) {
          const m = amounts(d, [-1.2, 2.2, 0], [[24, ORANGE, bar_], [3, YELLOW, bar_], [3, BLUE, bar_]], { unit: 0.05, w: 0.26, dir: "x" });
          s.label([-1.28, 2.33, 0], "纱值", { size: 2.8, align: "right", alpha: s.show(0.7) });
          const ring = s.ramp(1.2, 2.2);
          if (ring > 0) {
            const c = [0.0, 0.8, 0.12];
            d.line([m[2][0], 2.2, 0], [m[2][0], lerp(2.2, 1.18, s.ramp(1.2, 1.6)), 0], { width: 1, color: BLUE });
            const pts = [];
            for (let i = 0; i <= Math.round(32 * ring); i++) { const a = Math.PI / 2 + (i / 32) * Math.PI * 2; pts.push([c[0] + Math.cos(a) * 0.3, c[1] + Math.sin(a) * 0.38, c[2]]); }
            if (pts.length > 1) d.stroke(pts, { width: 1.8, color: BLUE });
          }
          s.label([0.38, 1.0, 0.12], "蓝段", { size: 3.2, bg: true, align: "left", alpha: s.show(2.2) });
          // It has to become money first.
          const sell = s.ramp(4.4, 5.0);
          if (sell > 0) {
            arrow(d, [0.4, 2.33, 0], [0.4 + 0.5 * sell, 2.33, 0], { width: 1 });
            s.label([0.65, 2.52, 0], "卖", { size: 3.4, alpha: s.show(4.8) });
            const pts = [];
            for (let i = 0; i < 24; i += 2) { const a = (i / 24) * Math.PI * 2; const b = ((i + 1) / 24) * Math.PI * 2; pts.push([[1.2 + Math.cos(a) * 0.14, 2.33 + Math.sin(a) * 0.14, 0], [1.2 + Math.cos(b) * 0.14, 2.33 + Math.sin(b) * 0.14, 0]]); }
            if (u > 4.9) pts.forEach(([a, b]) => d.line(a, b, { width: 0.9, alpha: s.show(4.9) }));
            s.label([1.2, 2.33, 0], "？", { size: 3.2, alpha: s.show(5.2) });
          }
        }
      },
    },
  ],
});
