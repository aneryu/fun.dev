// Episode 2 (Capital I, ch. 4): how money becomes more money. The weaver sells in order to buy;
// Mr Moneybags buys in order to sell, 100 pounds out and 110 back. Trade alone cannot make the
// difference, so he needs one special thing to buy.

import { BLUE, BROWN, CREAM, FRONT, GREY, LEFT, MID, RIGHT, ROLES, RUST, TONE, YELLOW, cue, ease, episode, fly, held, lerp, mix, stand, tint, up } from "./kit.js";
import { arrow, bag, book, bread, bundle, coin, coins, cotton, gate, house, kid, loom, loop, rect, sack, sign } from "./props.js";

const work = { at: [0.25, -0.25, 0.75], pole: [0.3, -1, 0], wave: { amp: [0.16, 0.03, 0], freq: 2.2 } };
const two = (d, c) => { coin(d, [c[0] - 0.05, c[1], c[2]], 0.05); coin(d, [c[0] + 0.05, c[1] + 0.02, c[2] + 0.01], 0.05); };
// A brief swell, for a label that has just changed.
const pulse = (x, len = 0.4) => (x > 0 && x < len ? Math.sin((Math.PI * x) / len) : 0);
const dash = (d, a, b, o, len = 0.07) => {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (len * 2)));
  for (let i = 0; i < n; i++) d.line(mix(a, b, i / n), mix(a, b, (i + 0.55) / n), o);
};
// The hand loom of episode 1 as a dotted outline: where it used to stand.
function ghostLoom(d, at, s, alpha) {
  const p = (x, y, z) => [at[0] + x * s, at[1] + y * s, at[2] + z * s];
  const o = { width: 0.8, alpha, color: BROWN, taper: 0 };
  for (const x of [-0.36, 0.36]) for (const z of [-0.16, 0.16]) dash(d, p(x, 0, z), p(x, 1.05, z), o);
  for (const z of [-0.16, 0.16]) { dash(d, p(-0.36, 1.05, z), p(0.36, 1.05, z), o); dash(d, p(-0.36, 0.52, z), p(0.36, 0.52, z), o); }
  for (const x of [-0.36, 0.36]) { dash(d, p(x, 1.05, -0.16), p(x, 1.05, 0.16), o); dash(d, p(x, 0.52, -0.16), p(x, 0.52, 0.16), o); }
  for (let i = -4; i <= 4; i += 2) dash(d, p(i * 0.07, 0.53, 0.15), p(i * 0.07, 1.05, -0.16), { ...o, width: 0.4 });
}

// Beat 3: three sellers, each with a pile of money shown over their head; who pays whom, and when.
const SELL = [-1.1, 0, 1.1];
const PILE_Y = 2.1;
const COIN = { r: 0.085, t: 0.038 };
const PILE = (i) => [SELL[i], PILE_Y + 0.1, 0];
const HOPS = [[1, 0, 2.3, 2.95], [2, 1, 3.05, 3.7], [0, 2, 3.8, 4.6], [1, 0, 6.7, 7.4]]; // from, to, leaves, lands

// Beat 2: where the money is on its loop. Returns { lap, a } with a in turns from the top.
const LAPS = [[1.5, 3.0, 3.5, 5.0], [5.9, 7.0, 7.2, 8.3], [8.8, 9.9, 10.1, 11.2]];
function lapAt(u) {
  let lap = 0;
  while (lap < LAPS.length - 1 && u >= LAPS[lap + 1][0]) lap++;
  const [t0, t1, t2, t3] = LAPS[lap];
  return { lap, a: 0.5 * ease((u - t0) / (t1 - t0)) + 0.5 * ease((u - t2) / (t3 - t2)) };
}
const RING = { c: [0.45, 1.85, 0], rx: 0.62, ry: 0.6 };
const ringAt = (a) => [RING.c[0] + Math.sin(a * 2 * Math.PI) * RING.rx, RING.c[1] + Math.cos(a * 2 * Math.PI) * RING.ry, 0.03];

export default episode({
  id: "kapital-02",
  no: 2,
  title: "钱怎么变多",
  beats: [
    // 1. The weaver: linen into money, money into a Bible, and home with it. The chain ends there.
    {
      dur: 9,
      say: "织布人卖了再买，为的是用。东西到手，事情就完了。",
      cast: {
        yellow: stand(-0.25, 0.15, -0.4, (A) => [
          cue.arm(-1, "halfUp", "L"), cue.look(-1, (t) => A.merchant.spot(t)),
          cue.turn(1.9, -0.9, 0.3), cue.arm(2.0, "reach", "L", 0.3),
          cue.arm(3.0, "chest", "L", 0.3), cue.look(3.0, [-0.25, 1.0, 0.6], 0.25), cue.arm(3.3, "chest", "R", 0.3),
          cue.turn(3.6, 0.9, 0.4), cue.look(3.7, (t) => A.bookman.spot(t)), cue.arm(4.0, "reach", "R", 0.3), cue.arm(4.0, "swing", "L"),
          cue.arm(5.0, "chest", "both", 0.3), cue.face(5.0, { smile: 1, eyes: 1.2 }), cue.turn(5.3, 0.1, 0.4), cue.look(5.3, null), cue.hop(5.7, 0.07),
          cue.walk(6.5, [-2.8, 0.5], { speed: 1.05 }),
        ]),
        merchant: { who: ROLES.merchant, ...stand(-1.15, 0.15, 0.3, (A) => [
          cue.arm(-1, "halfUp", "R"), cue.look(-1, (t) => A.yellow.spot(t)),
          cue.turn(1.9, 0.9, 0.3), cue.arm(2.0, "reach", "R", 0.3), cue.arm(3.0, "chest", "R", 0.3),
          cue.look(3.3, null), cue.walk(3.5, [-2.9, 0.3], { speed: 1.3 }),
        ]) },
        bookman: { who: "cool", ...stand(0.85, 0.15, FRONT, (A) => [
          cue.arm(-1, "halfUp", "L"), cue.turn(3.7, -0.9, 0.3), cue.look(3.7, (t) => A.yellow.spot(t)), cue.arm(4.0, "reach", "L", 0.3),
          cue.arm(5.0, "halfUp", "L", 0.3), cue.look(5.1, [0.8, 1.0, 0.6], 0.3), cue.turn(5.4, 0, 0.4), cue.face(5.4, { smile: 0.6 }),
          cue.arm(6.6, "pocket", "L", 0.4), cue.look(6.9, (t) => A.yellow.spot(t)),
        ]) },
      },
      draw(d, s) {
        const { yellow, merchant, bookman } = s.j;
        // The linen for two pounds, the two pounds for the book.
        const k1 = s.ramp(2.3, 2.9);
        const k2 = s.ramp(4.3, 4.9);
        if (merchant) bundle(d, k1 < 1 ? fly(held(yellow, "L"), held(merchant, "R"), k1, 0.3) : held(merchant, "R"), 1);
        const pass = s.ramp(3.4, 3.8);
        if (s.u < 2.9) { if (merchant) two(d, fly(held(merchant, "R", 0.1), held(yellow, "L", 0.06), k1, 0.08)); }
        else if (s.u < 4.9) two(d, fly(mix(held(yellow, "L", 0.06), held(yellow, "R", 0.06), pass), held(bookman, "L", 0.06), k2, 0.08));
        else if (s.u < 6.9) two(d, held(bookman, "L", 0.06));
        const hug = mix(yellow.handL, yellow.handR, 0.5);
        if (k2 < 1) book(d, fly(held(bookman, "L", -0.05), held(yellow, "R", -0.05), k2, 0.3), 1.1);
        else book(d, [hug[0] + yellow.forward[0] * 0.03, hug[1] - 0.1, hug[2] + 0.05], 1.1);
        // Above: the chain, link by link. It stops at the thing he wanted.
        const y = 2.4;
        const a1 = s.show(2.6);
        const a2 = s.show(4.6);
        if (s.u > 1.8) bundle(d, [-0.85, y, 0], 1.1 * s.pop(1.8));
        s.label([-0.85, y - 0.32, 0], "布", { size: 3.1, alpha: s.show(1.9) });
        if (a1 > 0) { arrow(d, [-0.55, y, 0], [-0.3, y, 0], { alpha: a1 }); coin(d, [0, y, 0], 0.1 * s.pop(2.7)); }
        s.label([-0.42, y + 0.28, 0], "卖", { size: 3.3, bg: true, alpha: a1 });
        s.label([0, y - 0.32, 0], "钱", { size: 3.1, alpha: s.show(2.8) });
        if (a2 > 0) { arrow(d, [0.3, y, 0], [0.55, y, 0], { alpha: a2 }); book(d, [0.85, y - 0.14, 0], 1.25 * s.pop(4.7)); }
        s.label([0.42, y + 0.28, 0], "买", { size: 3.3, bg: true, alpha: a2 });
        s.label([0.85, y - 0.32, 0], "圣经", { size: 3.1, alpha: s.show(4.8) });
        if (s.u > 6.2) { d.line([1.2, y - 0.2, 0], [1.2, y + 0.2, 0], { width: 1.5 }); sign(d, "v", [1.42, y, 0], 0.1 * s.pop(6.4), { width: 1.5, color: RUST }); }
      },
    },
    // 2. Mr Moneybags: 100 pounds into cotton, cotton into 110 pounds, and round again at once.
    {
      dur: 10.5,
      say: "钱袋先生买了再卖，只为钱变多，而且没有尽头。这样用的钱，叫资本。",
      box: MID,
      cast: {
        blue: stand(-0.98, 0.2, 0.75, [
          cue.arm(-1, "halfUp", "R"), cue.look(-1, [-0.7, 1.1, 0.5]), cue.face(-1, { smile: 0.2, brow: 0 }),
          cue.arm(0.8, "up", "R", 0.35), cue.arm(1.6, "hip", "both", 0.4), cue.look(0.9, (t) => ringAt(lapAt(t).a), 0.3),
          cue.face(5.0, { smile: 1, eyes: 1.3, brow: 0.4 }), cue.arm(5.0, "up", "both", 0.25), cue.hop(5.1, 0.08),
          cue.arm(5.8, "hail", "R", 0.25), cue.arm(5.8, "hip", "L", 0.3), cue.arm(7.0, "hip", "R", 0.4),
          cue.arm(8.3, "up", "both", 0.25), cue.hop(8.4, 0.08), cue.arm(8.9, "hail", "R", 0.25), cue.arm(8.9, "hip", "L", 0.3),
        ]),
      },
      draw(d, s) {
        const { blue } = s.j;
        loop(d, RING.c, RING.rx, RING.ry, { alpha: s.ramp(0.2, 0.7), arrows: 4 });
        const { lap, a } = lapAt(s.u);
        const start = s.ramp(0.9, 1.5);
        const p = s.u < 1.5 ? fly(held(blue, "R", 0.02), ringAt(0), start, 0.25) : ringAt(a);
        // Money on the way out, cotton along the bottom, more money on the way back.
        const size = [0.85, 1.12, 1.4, 1.7];
        const goods = Math.min(ease((a - 0.2) / 0.1), 1 - ease((a - 0.7) / 0.1));
        const out = a < 0.5 ? 1 - goods : 0;
        const back = a >= 0.5 ? 1 - goods : 0;
        if (out > 0.02) bag(d, [p[0], p[1] - 0.15 * size[lap] * out, p[2]], size[lap] * out);
        if (back > 0.02) bag(d, [p[0], p[1] - 0.15 * size[lap + 1] * back, p[2]], size[lap + 1] * back);
        if (goods > 0.02) cotton(d, [p[0], p[1] - 0.11 * goods, p[2]], (1.25 + 0.2 * lap) * goods);
        const tag = (text, alpha, big) => s.label([p[0], p[1] + 0.36, p[2]], text, { size: big ? 4.2 : 3.4, bg: true, alpha });
        if (lap === 0) {
          tag("100 镑", out);
          s.label([p[0], p[1] - 0.34, p[2]], "棉花", { size: 3.1, alpha: goods });
          tag("110 镑", back, true);
        } else if (lap === 1) tag("110 镑", out * (1 - s.ramp(6.1, 6.5)), true);
        s.label([RING.c[0] + RING.rx + 0.2, RING.c[1], 0], "买", { size: 3.1, bg: true, alpha: s.show(2.0) });
        s.label([RING.c[0] - RING.rx - 0.2, RING.c[1], 0], "卖", { size: 3.1, bg: true, alpha: s.show(4.0) });
        s.label(RING.c, "资本", { size: 5, bg: true, alpha: s.show(7.4) });
      },
    },
  ],
});
