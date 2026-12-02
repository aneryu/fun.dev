// Episode 3 (Capital I, ch. 5-7, 9): the day splits in two. The spinning example, with the
// book's own figures: 10 lb of cotton 10s, spindle wear 2s, a day's labour-power 3s.

import { BLUE, CLOSE, GREY, LEFT, MID, ORANGE, RIGHT, RUST, YELLOW, cue, episode, recolour, stand } from "./kit.js";
import { amounts, bar, clock, cotton, machine, sign, wedge, yarn } from "./props.js";

const MANAGER = recolour("exact", GREY);
const spin = { at: [0.2, -0.3, 0.8], pole: [0.3, -1, 0], wave: { amp: [0.1, 0.06, 0], freq: 2.4 } };
const U = 0.1; // metres of bar per shilling

// The spinning room: the machine, the cotton going in, the yarn coming out (k: how far through).
function room(d, s, k = 0, speed = 1) {
  machine(d, [0.35, 0, -0.45], 1.05, s.u, { smoke: false, speed });
  if (k < 0.97) cotton(d, [-0.25, 0, -0.5], 1.2 * (1 - 0.6 * k));
  const cones = Math.round(k * 4);
  for (let i = 0; i < cones; i++) yarn(d, [0.95 + i * 0.17, 0, -0.5 + (i % 2) * 0.1], 1);
}
// A row of amounts with a name to its left and a sum to its right.
function row(d, s, y, name, parts, total, alpha = 1, unit = U) {
  const x0 = -(total * unit) / 2 + 0.26;
  const mids = amounts(d, [x0, y, 0], parts, { unit, w: 0.24, dir: "x" });
  s.label([x0 - 0.08, y + 0.12, 0], name, { size: 2.8, align: "right", alpha });
  return mids;
}
const WORKER = (cues = []) => stand(-0.45, 0.1, RIGHT, [cue.arm(-1, spin), cue.look(-1, [0.3, 0.6, -0.3]), ...cues]);

export default episode({
  id: "kapital-03",
  no: 3,
  title: "一天分成两半",
  beats: [
    // 1. What Mr Moneybags has bought.
    {
      dur: 6.5,
      say: "一共花了 15 先令。",
      box: MID,
      cast: {
        yellow: stand(-1.0, 0.1, RIGHT, [cue.look(-1, [0, 2.4, 0])]),
        blue: stand(1.15, 0.15, LEFT, [cue.arm(2.0, "halfUp", "L", 0.3), cue.look(-1, [0, 2.4, 0]), cue.face(-1, { smile: 0.3 })]),
      },
      draw(d, s) {
        room(d, s, 0, 0);
        const parts = [[10, ORANGE, s.pop(1.9, 0.3)], [2, ORANGE, s.pop(2.9, 0.3)], [3, YELLOW, s.pop(3.9, 0.3)]];
        const m = row(d, s, 2.3, "花掉", parts, 15, s.show(1.8));
        s.label([m[0][0], 2.72, 0], "棉花 10", { size: 2.8, alpha: s.show(2.0) });
        s.label([m[1][0], 2.98, 0], "纱锭磨损 2", { size: 2.8, alpha: s.show(3.0) });
        s.label([m[2][0] + 0.12, 2.72, 0], "工人一天 3", { size: 2.8, alpha: s.show(4.0), align: "left", dx: -3 });
        s.label([0.12, 1.98, 0], "＝ 15 先令", { size: 3.4, alpha: s.show(4.8) });
      },
    },
    // 2. Six hours of spinning: 15 in, 15 out.
    {
      dur: 9.5,
      say: "花 15，得 15，一分没多。钱袋先生愣住了。",
      box: MID,
      cast: {
        yellow: WORKER([cue.arm(6.2, "swing"), cue.look(6.4, [1.1, 1.4, 0.2], 0.3)]),
        blue: stand(1.15, 0.2, LEFT, [cue.look(-1, [0, 2.4, 0]), cue.face(6.6, { eyes: 1.7, open: 0.8, brow: 1 }), cue.arm(6.6, "out", "both", 0.2), cue.body(6.6, { lean: -0.12, dur: 0.2 })]),
      },
      draw(d, s) {
        const k = s.ramp(0.8, 5.6);
        room(d, s, k, s.u < 5.8 ? 1.4 : 0);
        const c = [-1.12, 2.42, 0];
        clock(d, c, 0.24, 6 * k);
        wedge(d, c, 0.24, 0, 6 * k, YELLOW);
        clock(d, [c[0], c[1], c[2] + 0.002], 0.24, 6 * k, { color: null });
        s.label([c[0], 2.02, 0], `${Math.round(6 * k)} 小时`, { size: 2.9 });
        row(d, s, 2.62, "花掉", [[10, ORANGE], [2, ORANGE], [3, YELLOW]], 15);
        const m = row(d, s, 2.2, "纱值", [[12, ORANGE, s.ramp(0.9, 1.6)], [3, YELLOW, k]], 15);
        s.label([m[0][0], 2.32, 0], "12", { size: 2.8, alpha: s.show(1.6) });
        s.label([m[1][0], 2.32, 0], "3", { size: 2.8, alpha: s.show(5.6) });
        s.label([1.12, 2.74, 0], "15", { size: 3.2, align: "left" });
        s.label([1.12, 2.32, 0], "15", { size: 3.2, align: "left", alpha: s.show(5.8), color: RUST });
      },
    },
    // 3. His protests; the manager shrugs.
    {
      dur: 8,
      say: "这些也许都是真的，可哪一条也变不出多的那一分钱。",
      box: MID,
      cast: {
        yellow: stand(-1.0, 0.1, RIGHT, [cue.look(-1, [0.5, 1.5, 0.2]), cue.arm(-1, "hang")]),
        blue: stand(0.45, 0.2, 0.3, [cue.arm(0.6, "up", "R", 0.25), cue.face(0.6, { open: 0.8, brow: -0.6 }), cue.arm(2.2, "chest", "both", 0.25), cue.arm(3.8, "scratch", "R", 0.25), cue.face(5.6, { open: 0, smile: -0.5 }), cue.arm(5.6, "hip", "both", 0.3)]),
        manager: { who: MANAGER, ...stand(1.22, 0.15, -0.5, [cue.look(-1, [0.4, 1.5, 0.2]), cue.arm(5.2, "out", "both", 0.25), cue.body(5.2, { lean: -0.05, dur: 0.2 }), cue.arm(6.4, "swing")]) },
      },
      draw(d, s) {
        row(d, s, 2.62, "花掉", [[10, ORANGE], [2, ORANGE], [3, YELLOW]], 15);
        row(d, s, 2.2, "纱值", [[12, ORANGE], [3, YELLOW]], 15);
        s.label([1.12, 2.74, 0], "15", { size: 3.2, align: "left" });
        s.label([1.12, 2.32, 0], "15", { size: 3.2, align: "left", color: RUST });
        const head = s.j.blue.head;
        ["我出了本钱！", "我省着没花！", "我也操了心！"].forEach((t, i) => s.label([head[0] - 0.1 + i * 0.05, head[1] + 0.34 + i * 0.0, head[2]], t, { size: 3, bg: true, alpha: s.show(0.7 + i * 1.6, 2.1 + i * 1.6, 0.2) }));
      },
    },
    // 4. He laughs: he bought the whole day.
    {
      dur: 9,
      say: "他买的是一整天。养活工人一天只要 6 小时的劳动，可这不妨碍工人干 12 小时。",
      box: MID,
      cast: {
        yellow: stand(-1.0, 0.1, RIGHT, [cue.look(-1, [0.5, 1.5, 0.2]), cue.look(2.4, [0, 2.5, 0], 0.4), cue.face(4.5, { smile: -0.5, brow: 0.8 })]),
        blue: stand(0.75, 0.2, -0.5, [cue.face(0.4, { smile: 1, open: 0.5 }), cue.hop(0.6, 0.07), cue.arm(1.4, "up", "L", 0.3), cue.look(1.4, [0, 2.5, 0], 0.3), cue.face(2.4, { smile: 1, open: 0 })]),
      },
      draw(d, s) {
        room(d, s, 1, 0);
        // The day he bought: twelve cells, of which six pay for the worker's keep.
        const b = bar(d, [-1.02, 2.3, 0], 12, (i) => (i < 6 ? (s.u > 3.4 + i * 0.12 ? YELLOW : null) : null), { cell: [0.17, 0.3], upto: 12 * s.ramp(1.6, 2.6) });
        s.label([0, 2.82, 0], "他买下的一天：12 小时", { size: 3.1, alpha: s.show(2.4) });
        s.label([b.x(3), 2.1, 0], "养活他一天：6 小时", { size: 2.8, alpha: s.show(4.2) });
        s.label([b.x(9), 2.45, 0], "？", { size: 4, alpha: s.show(5.4) });
      },
    },
    // 5. The longer day: 27 in, 30 out.
    {
      dur: 9.5,
      say: "多出 3 先令。样样照价买卖，没有人被骗。",
      box: MID,
      cast: {
        yellow: WORKER(),
        blue: stand(1.15, 0.2, LEFT, [cue.look(-1, [0, 2.4, 0]), cue.face(6.6, { smile: 1, eyes: 1.2 }), cue.arm(6.8, "up", "both", 0.25), cue.hop(6.9, 0.08), cue.arm(8.2, "hip", "both", 0.3)]),
      },
      draw(d, s) {
        const k = s.ramp(0.6, 6.0);
        room(d, s, k, 1.6);
        const u = 0.055;
        const c = [-1.14, 2.42, 0];
        clock(d, c, 0.22, 12 * k);
        wedge(d, c, 0.22, 0, Math.min(6, 12 * k), YELLOW);
        if (k > 0.5) wedge(d, c, 0.22, 6, 12 * k, BLUE);
        clock(d, [c[0], c[1], c[2] + 0.002], 0.22, 12 * k, { color: null });
        s.label([c[0], 2.05, 0], `${Math.round(12 * k)} 小时`, { size: 2.9 });
        row(d, s, 2.62, "花掉", [[20, ORANGE], [4, ORANGE], [3, YELLOW]], 30, 1, u);
        const m = row(d, s, 2.2, "纱值", [[24, ORANGE, s.ramp(0.7, 1.4)], [3, YELLOW, Math.min(1, k * 2)], [3, BLUE, Math.max(0, k * 2 - 1)]], 30, 1, u);
        s.label([0.98, 2.74, 0], "27", { size: 3.2, align: "left" });
        s.label([1.14, 2.32, 0], "30", { size: 3.2, align: "left", alpha: s.show(6.0), color: RUST });
        s.label([m[2][0], 1.95, 0], "多出 3", { size: 3, bg: true, alpha: s.show(6.2) });
      },
    },
    // 6. The day as a bar: six cells for himself, six for nothing.
    {
      dur: 9.5,
      say: "前半天，他干出自己的工钱；后半天白干，归钱袋先生。这蓝色的一段，叫剩余价值。",
      box: MID,
      cast: {
        yellow: WORKER(),
        blue: stand(1.15, 0.2, LEFT, [cue.arm(-1, "hip", "both"), cue.look(-1, [0, 2.4, 0]), cue.face(-1, { smile: 0.8 })]),
      },
      draw(d, s) {
        room(d, s, s.ramp(0.6, 5.2), 1.6);
        const b = bar(d, [-1.02, 2.3, 0], 12, (i) => (i < 6 ? YELLOW : BLUE), { cell: [0.17, 0.3], upto: 12 * s.ramp(0.6, 5.2) });
        d.outline([[-1.02, 2.3, 0], [1.02, 2.3, 0], [1.02, 2.6, 0], [-1.02, 2.6, 0]], { width: 0.5, alpha: 0.5 });
        s.label([0, 2.84, 0], "一天", { size: 3.1 });
        s.label([b.x(3), 2.1, 0], "干出自己的工钱", { size: 2.8, alpha: s.show(2.6) });
        s.label([b.x(9), 2.1, 0], "白干", { size: 2.8, alpha: s.show(5.2) });
        s.label([b.x(9), 1.8, 0], "剩余价值", { size: 3.6, bg: true, alpha: s.show(7.0) });
      },
    },
    // 7. One act of labour does two things: carries the old value over, and adds new.
    {
      dur: 10.5,
      say: "同一道劳动办成两件事：把机器和原料的旧价值原样搬过去，再添上新的。多出来的，只来自正在干的活。",
      box: MID,
      cast: {
        yellow: WORKER(),
      },
      draw(d, s) {
        const k = s.ramp(1.0, 7.0);
        room(d, s, k, 1.6);
        const u = 0.036;
        // Left: what went in. Right: the product. The orange crosses over only while he works.
        const move = s.ramp(1.2, 3.6);
        const from = -1.3;
        const to = 0.2;
        s.label([from + 12 * u, 2.86, 0], "机器和原料", { size: 2.8 });
        s.label([to + 15 * u, 2.86, 0], "纱", { size: 2.8 });
        d.outline([[from, 2.3, 0], [from + 24 * u, 2.3, 0], [from + 24 * u, 2.54, 0], [from, 2.54, 0]], { width: 0.5, alpha: 0.4 });
        const m = amounts(d, [from + move * (to - from), 2.3, 0.002], [[24, ORANGE]], { unit: u, w: 0.24, dir: "x" });
        s.label([m[0][0], 2.42, 0], "24", { size: 2.8 });
        const grown = amounts(d, [to + 24 * u, 2.3, 0], [[3, YELLOW, s.ramp(3.8, 5.2)], [3, BLUE, s.ramp(5.4, 6.8)]], { unit: u, w: 0.24, dir: "x" });
        s.label([grown[0][0], 2.08, 0], "3", { size: 2.8, alpha: s.show(5.0) });
        s.label([grown[1][0], 2.08, 0], "3", { size: 2.8, alpha: s.show(6.6) });
        s.label([from + 12 * u, 2.08, 0], "原样搬过去，一分不多", { size: 2.7, alpha: s.show(3.4) });
        s.label([to + 27 * u, 1.8, 0], "新添的", { size: 2.9, bg: true, alpha: s.show(7.0), align: "right", dx: 6 });
      },
    },
    // 8. The longer the blue, the better. How long is a day?
    {
      dur: 6.5,
      say: "蓝段越长越好。那么，一天到底该有多长？",
      box: CLOSE,
      cast: {
        blue: stand(0.2, 0.2, 0.9, [cue.look(-1, [1.1, 2.4, 0]), cue.arm(1.6, "reach", "R", 0.4), cue.face(1.6, { smile: 0.9, eyes: 1.3 }), cue.body(1.8, { lean: 0.12, dur: 0.4 })]),
      },
      draw(d, s) {
        const b = bar(d, [-1.1, 2.3, 0], 12, (i) => (i < 6 ? YELLOW : BLUE), { cell: [0.14, 0.3] });
        // Beyond the end of the day: more cells, not yet there.
        for (let i = 0; i < 3; i++) {
          const x = b.right + i * 0.14;
          const a = 0.35 + 0.35 * Math.sin(s.u * 3 - i);
          d.outline([[x, 2.3, 0], [x + 0.14, 2.3, 0], [x + 0.14, 2.6, 0], [x, 2.6, 0]], { width: 0.6, alpha: Math.max(0.15, a) * s.ramp(1.2, 1.8) });
        }
        sign(d, "?", [b.right + 0.22, 2.9, 0], 0.11 * s.pop(2.6), { width: 1.4 });
      },
    },
  ],
});
