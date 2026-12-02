// Episode 1 (Capital I, ch. 1-3): what a thing is worth, and who decides.

import { BACK, BROWN, CLOSE, FRONT, MID, GREY, LEFT, RIGHT, TONE, YELLOW, cue, episode, fly, held, lerp, pop, recolour, stand, tint } from "./kit.js";
import { amounts, bag, book, bottle, bundle, clock, cloth, coat, coin, coins, gold, heap, loom, machine, sack, sign } from "./props.js";

const TAILOR = recolour("sunny", tint(BROWN, 0.5));
const WEAVER2 = recolour("yellow", tint(YELLOW, 0.5), GREY, BROWN);
const WEAVER3 = recolour("yellow", tint(YELLOW, 0.25), BROWN, GREY);
const DISTILLER = recolour("hasty", GREY);
const FARMER = recolour("slow", tint(BROWN, 0.35));
const work = { at: [0.25, -0.25, 0.75], pole: [0.3, -1, 0], wave: { amp: [0.16, 0.03, 0], freq: 2.2 } };
const sew = { at: [0.1, -0.3, 0.6], pole: [0.4, -1, 0], wave: { amp: [0.03, 0.07, 0], freq: 3 } };

export default episode({
  id: "kapital-01",
  no: 1,
  title: "值多少，谁说了算",
  beats: [
    // 1. Each at their own work; then twenty yards of linen for one coat.
    {
      dur: 10,
      say: "没人安排谁做什么。可为什么是二十码，不是五码、一百码？",
      cast: {
        yellow: stand(-1.15, 0.1, BACK, (A) => [
          cue.arm(-1, work), cue.arm(2.3, "chest", "R", 0.3), cue.arm(2.3, "swing", "L"),
          cue.walk(2.6, [-0.42, 0.25]), cue.arm(4.0, "reach", "R", 0.3), cue.look(3.6, (t) => A.tailor.spot(t)),
          cue.arm(5.3, "chest", "R", 0.3), cue.face(5.3, { smile: 0.8 }),
          cue.walk(5.9, [-1.0, 0.25]), cue.look(5.9, null), cue.turn(7.2, 0.5, 0.4),
          cue.look(7.3, (t) => A.tailor.spot(t), 0.25), cue.arm(7.6, "scratch", "L"), cue.face(7.6, { smile: -0.2, brow: 0.8, eyes: 1.2 }),
        ]),
        tailor: { who: TAILOR, ...stand(1.15, 0.1, BACK, (A) => [
          cue.arm(-1, sew), cue.arm(2.3, "chest", "L", 0.3), cue.arm(2.3, "swing", "R"),
          cue.walk(2.7, [0.42, 0.25]), cue.arm(4.0, "reach", "L", 0.3), cue.look(3.6, (t) => A.yellow.spot(t)),
          cue.arm(5.3, "chest", "L", 0.3), cue.walk(6.0, [1.15, 0.2]), cue.look(6.0, null),
        ]) },
      },
      draw(d, s) {
        const { yellow, tailor } = s.j;
        loom(d, [-1.15, 0, -0.45], 1);
        d.box({ at: [1.15, 0, -0.4], size: [0.6, 0.62, 0.36], fill: tint(YELLOW, 0.3) }, { width: 0.9 });
        // The two things change hands in the middle.
        const k = s.ramp(4.5, 5.1);
        const clothAt = s.u < 2.3 ? [-1.15, 0.62, -0.26] : fly(held(yellow, "R"), held(tailor, "L"), k);
        const coatAt = s.u < 2.3 ? [1.15, 0.88, -0.38] : fly(held(tailor, "L", -0.05), held(yellow, "R", -0.05), k);
        bundle(d, clothAt, 1);
        coat(d, coatAt, 0.72);
        const tags = s.show(2.6, 4.0) + s.show(5.3, 6.6);
        s.label([clothAt[0], clothAt[1] + 0.26, clothAt[2]], "二十码布", { size: 2.9, bg: true, alpha: tags });
        s.label([coatAt[0], coatAt[1] + 0.42, coatAt[2]], "一件上衣", { size: 2.9, bg: true, alpha: tags });
        if (s.u > 7.5) sign(d, "?", [yellow.head[0] + 0.32, yellow.head[1] + 0.42, yellow.head[2]], 0.13 * s.pop(7.5), { width: 1.4 });
        s.label([0, 2.45, 0], "20 码布 ＝ 1 件上衣", { size: 3.8, alpha: s.ramp(7.6, 8.0) });
      },
    },
    // 2. Their uses cannot be compared, yet an equals sign stands between them.
    {
      dur: 8,
      say: "用处不一样，没法比大小。能画等号，说明两边有一样东西相同。",
      box: CLOSE,
      cast: {
        yellow: stand(-0.8, 0.1, FRONT, [cue.arm(-1, "hang"), cue.look(3.4, [0, 2.3, 0], 0.4), cue.arm(4.2, "scratch", "R"), cue.face(4.2, { brow: 0.8, smile: 0 })]),
        tailor: { who: TAILOR, ...stand(0.8, 0.1, FRONT, [cue.arm(-1, "out", "both"), cue.arm(1.4, "hip", "both"), cue.look(3.6, [0, 2.3, 0], 0.4)]) },
      },
      draw(d, s) {
        const { yellow, tailor } = s.j;
        // The linen wrapped round one, the coat worn by the other.
        const front = (p, dx, dy) => [p[0] + dx, p[1] + dy, p[2] + 0.1];
        const wrap = [front(yellow.shoulderL, -0.07, 0.03), front(yellow.shoulderR, 0.07, 0.03), front(yellow.pelvis, 0.2, -0.12), front(yellow.pelvis, -0.2, -0.12)];
        d.quad(...wrap, TONE);
        d.outline(wrap, { width: 0.9 });
        d.line(front(yellow.shoulderL, -0.02, 0.03), front(yellow.pelvis, 0.12, -0.12), { width: 0.5, alpha: 0.6 });
        coat(d, [tailor.chest[0], tailor.chest[1] - 0.2, tailor.chest[2] + 0.09], 1.25);
        s.label([-0.8, 0.18, 0.5], "裹在身上", { size: 2.8, bg: true, alpha: s.ramp(0.8, 1.1), dy: 4 });
        s.label([0.8, 0.18, 0.5], "穿在身上", { size: 2.8, bg: true, alpha: s.ramp(1.2, 1.5), dy: 4 });
        // Above them, the two as they stand in the exchange.
        const k = s.pop(3.2, 0.35);
        if (k > 0) {
          bundle(d, [-0.55, 2.3, 0], 1.2 * k);
          coat(d, [0.55, 2.32, 0], 0.8 * k);
          sign(d, "=", [0, 2.3, 0], 0.13 * s.pop(3.9), { width: 1.5 });
        }
        s.label([0, 2.78, 0], "哪里相同？", { size: 3.4, alpha: s.ramp(5.0, 5.4) });
      },
    },
    // 3. Take the uses away: what is left to compare is the working time in each.
    {
      dur: 8.5,
      box: MID,
      say: "把用处拿掉，只剩一样可比：做它花了多少劳动时间。这就是价值。",
      cast: {
        yellow: stand(-1.12, 0.3, RIGHT, [cue.look(-1, [-0.6, 1.4, 0]), cue.arm(4.6, "halfUp", "R", 0.4), cue.face(4.8, { smile: 0.7, eyes: 1.2 })]),
        tailor: { who: TAILOR, ...stand(1.12, 0.3, LEFT, [cue.look(-1, [0.6, 1.4, 0])]) },
      },
      draw(d, s) {
        const fade = 1 - s.ramp(0.6, 1.6);
        if (fade > 0.02) { bundle(d, [-0.5, 0.12 + 0.5 * (1 - fade), -0.1], 1.2 * fade); coat(d, [0.5, 0.4 + 0.3 * (1 - fade), -0.1], 0.8 * fade); }
        // Each turns into the hours it took: two stacks, the same height.
        for (const x of [-0.5, 0.5]) {
          const parts = Array.from({ length: 6 }, (_, i) => [1, TONE, s.pop(1.3 + i * 0.32, 0.25)]);
          const mids = amounts(d, [x - 0.22, 0.02, -0.1], parts, { unit: 0.27, w: 0.44 });
          mids.forEach((m, i) => { if (parts[i][2] > 0.9) clock(d, [m[0], m[1], m[2] + 0.004], 0.085, 3 + i * 2); });
        }
        const k = s.ramp(3.6, 4.2);
        if (k > 0) d.line([-0.85, 1.66, -0.1], [lerp(-0.85, 0.85, k), 1.66, -0.1], { width: 0.8, alpha: 0.8 });
        s.label([-0.5, 1.9, -0.1], "二十码布", { size: 2.8, alpha: s.ramp(1.4, 1.8) });
        s.label([0.5, 1.9, -0.1], "一件上衣", { size: 2.8, alpha: s.ramp(1.4, 1.8) });
        s.label([0, 2.4, 0], "一样多的劳动时间", { size: 3.6, alpha: s.ramp(4.0, 4.4) });
        s.label([0, 2.85, 0], "价值", { size: 5.2, bg: true, alpha: s.ramp(5.6, 5.9) });
      },
    },
    // 4. The power loom: his hour now counts for half an hour.
    {
      dur: 10.5,
      say: "算数的不是他花的时间，是社会通常要花的时间。他没变，变的是他背后。",
      cast: {
        yellow: stand(-0.72, 0.15, LEFT, [
          cue.arm(-1, work), cue.look(-1, [-1.3, 0.6, -0.1]),
          cue.arm(6.6, "halfUp", "both", 0.4), cue.look(6.8, [-0.9, 0.7, 0.3], 0.3), cue.face(6.8, { smile: -0.5, brow: 0.9, eyes: 1.2 }),
          cue.turn(8.4, 1.2, 0.5), cue.look(8.6, [1.1, 1.0, -0.5], 0.3),
        ]),
      },
      draw(d, s) {
        loom(d, [-1.3, 0, -0.1], 1);
        const m = s.pop(2.2, 0.4);
        if (m > 0) machine(d, [1.1, 0, -0.5], 1.15 * m, s.u, { speed: 1.6 });
        s.label([1.1, 1.45, -0.5], "蒸汽织机", { size: 2.9, bg: true, alpha: s.ramp(2.5, 2.9) });
        // Above: what he put in, and what it counts for.
        const half = s.ramp(3.6, 4.8);
        s.label([-0.72, 2.92, 0], "他织了", { size: 2.9, alpha: s.ramp(0.5, 0.9) });
        amounts(d, [-0.94, 2.2, 0], [[1, TONE]], { unit: 0.44, w: 0.44 });
        clock(d, [-0.72, 2.42, 0.004], 0.14, s.u * 1.4);
        s.label([-0.72, 2.0, 0], "一小时", { size: 2.9 });
        s.label([0.62, 2.92, 0], "社会算他", { size: 2.9, alpha: s.ramp(0.9, 1.3) });
        amounts(d, [0.4, 2.2, 0], [[1 - 0.5 * half, TONE]], { unit: 0.44, w: 0.44 });
        d.outline([[0.4, 2.2, 0], [0.84, 2.2, 0], [0.84, 2.64, 0], [0.4, 2.64, 0]], { width: 0.5, alpha: 0.5 });
        s.label([0.62, 2.0, 0], half > 0.5 ? "半小时" : "一小时", { size: 2.9, color: half > 0.5 ? [0.61, 0.23, 0.07] : undefined });
        sign(d, "=", [-0.05, 2.42, 0], 0.1, { width: 1.3 });
        // And so what it fetches.
        const c = s.ramp(5.0, 5.6);
        if (s.u > 1.2) coat(d, [1.38, 2.42, 0], 0.62, tint(BROWN, 0.55), c > 0.5 ? 0.5 : 1);
        s.label([1.38, 2.0, 0], c > 0.5 ? "半件上衣" : "一件上衣", { size: 2.9, alpha: s.ramp(1.2, 1.6), color: c > 0.5 ? [0.61, 0.23, 0.07] : undefined });
      },
    },
    // 5. Too many weavers: the price sinks below the centre it turns about, someone leaves, it returns.
    {
      dur: 10.5,
      say: "想要的人多人少，只让价钱一时高一时低；它围着转的中心，是劳动时间。没人下命令：卖不掉，就是通知。",
      cast: {
        yellow: stand(-1.2, 0.2, FRONT, [cue.look(2.2, [0.3, 2.3, 0], 0.4), cue.face(3.0, { smile: -0.4, brow: 0.6 }), cue.face(8.2, { smile: 0.5 })]),
        w2: { who: WEAVER2, ...stand(-0.4, 0.2, FRONT, [cue.look(2.4, [0.3, 2.3, 0], 0.4), cue.face(3.2, { smile: -0.4 })]) },
        w3: { who: WEAVER3, ...stand(0.4, 0.2, FRONT, [
          cue.look(2.6, [0.3, 2.3, 0], 0.4), cue.face(3.6, { smile: -0.7, brow: 0.8 }), cue.look(4.2, [0.4, 0.2, 0.7], 0.3),
          cue.arm(4.6, "out", "both", 0.3), cue.arm(5.4, "swing"), cue.look(5.4, null), cue.walk(5.6, [2.9, 0.4]),
        ]) },
      },
      draw(d, s) {
        const xs = [-1.2, -0.4, 0.4];
        xs.forEach((x, i) => { if (i < 2 || s.u < 20) cloth(d, [x - 0.05, 0, 0.62], 0.9); });
        if (s.u > 3.8 && s.u < 9) sign(d, "x", [0.4, 0.5, 0.62], 0.11 * s.pop(3.8), { width: 1.5, color: [0.61, 0.23, 0.07] });
        s.label([0.4, 0.78, 0.62], "卖不掉", { size: 2.8, bg: true, alpha: s.ramp(4.0, 4.3) * (1 - s.ramp(8.6, 9.0)) });
        // The price, wandering about its centre.
        const y0 = 2.45;
        const priceAt = (u) => y0 + (u < 1.6 ? 0.1 * Math.sin(u * 2.4) : u < 4 ? lerp(0.1 * Math.sin(1.6 * 2.4), -0.42, ((u - 1.6) / 2.4) ** 0.8) : u < 6 ? -0.42 : -0.42 * Math.exp(-(u - 6) * 0.9) * Math.cos((u - 6) * 1.5));
        for (let x = -1.4; x < 1.4; x += 0.16) d.line([x, y0, 0], [x + 0.09, y0, 0], { width: 0.7, alpha: 0.7 });
        const trail = [];
        for (let u = Math.max(0, s.u - 5.2); u <= s.u; u += 0.08) trail.push([1.15 - (s.u - u) * 0.45, priceAt(u), 0]);
        if (trail.length > 1) d.stroke(trail, { width: 1.1, color: [0.61, 0.23, 0.07] });
        d.ball([1.15, priceAt(s.u), 0.004], 0.07, { fill: [0.61, 0.23, 0.07] }, { width: 0.6 });
        s.label([1.32, priceAt(s.u), 0], "布价", { size: 2.9, align: "left", dx: 1 });
        s.label([-1.4, y0 + 0.2, 0], "劳动时间定的中心", { size: 2.7, align: "left" });
      },
    },
    // 6. Nothing is written on the linen; everything is priced in one thing, and that thing is money.
    {
      dur: 9.5,
      say: "值多少，东西自己显不出来，要用另一样东西来标。大家都用金来标，金就成了钱。",
      draw(d, s) {
        cloth(d, [-1.25, 0, 0.2], 1.05);
        const stand_ = (x) => { d.line([x, 0, 0.2], [x, 0.62, 0.2], { width: 1 }); d.line([x - 0.12, 0, 0.2], [x + 0.12, 0, 0.2], { width: 1 }); };
        stand_(-0.55);
        coat(d, [-0.55, 0.72, 0.21], 0.75);
        sack(d, [0.1, 0, 0.2], 1);
        book(d, [0.68, 0, 0.2], 1.2);
        s.label([-1.25, 0.62, 0.2], "？", { size: 4.2, alpha: s.ramp(0.5, 0.8) * (1 - s.ramp(1.9, 2.2)) });
        s.label([-0.9, 0.86, 0.2], "＝", { size: 4, alpha: s.ramp(2.2, 2.5) * (1 - s.ramp(4.0, 4.3)) });
        // The gold comes in; everything states its worth in it.
        const g = s.pop(3.6, 0.4);
        if (g > 0) {
          d.box({ at: [1.35, 0, 0.2], size: [0.36, 0.5 * g, 0.3], fill: tint(YELLOW, 0.3) }, { width: 0.9 });
          gold(d, [1.35, 0.5 * g, 0.2], 1.25 * g);
        }
        [-1.25, -0.55, 0.1, 0.68].forEach((x, i) => {
          const k = s.ramp(4.4 + i * 0.5, 4.7 + i * 0.5);
          if (k > 0) d.line([x + 0.1, 1.0, 0.2], [1.2, 0.72, 0.2], { width: 0.45, alpha: 0.35 * k });
          s.label([x, 1.2, 0.2], "2 镑", { size: 3.1, bg: true, alpha: k });
        });
        s.label([1.35, 1.12, 0.2], "金", { size: 3.4, alpha: s.ramp(3.8, 4.2) * (1 - s.ramp(7.0, 7.3)) });
        const c = s.pop(7.0, 0.4);
        if (c > 0) heap(d, [1.35, 0, 0.72], Math.round(14 * Math.min(1, c)), { r: 0.07 });
        s.label([1.35, 1.12, 0.2], "钱", { size: 4.6, bg: true, alpha: s.ramp(7.2, 7.5) });
      },
    },
    // 7. Money splits exchange into selling and buying; whoever has sold need not buy.
    {
      dur: 11.5,
      say: "钱把交换拆成卖和买：卖了的可以先不买，后面的人就卖不掉。而钱，还有另一种用法。",
      cast: {
        yellow: stand(-1.5, 0.1, FRONT, [cue.arm(1.6, "reach", "R", 0.25), cue.arm(2.5, "chest", "R", 0.3), cue.turn(1.5, 0.9, 0.3), cue.face(2.6, { smile: 0.9 })]),
        bookman: { who: "cool", ...stand(-0.75, 0.1, FRONT, [cue.turn(1.5, -0.9, 0.3), cue.arm(1.6, "reach", "L", 0.25), cue.arm(2.5, "swing"), cue.turn(2.8, 0.9, 0.3), cue.arm(2.9, "reach", "R", 0.25), cue.arm(3.8, "chest", "R", 0.3), cue.turn(4.0, 0, 0.4)]) },
        distiller: { who: DISTILLER, ...stand(0.0, 0.1, FRONT, [cue.turn(2.8, -0.9, 0.3), cue.arm(2.9, "reach", "L", 0.25), cue.arm(3.9, "pocket", "L", 0.3), cue.turn(4.1, 0, 0.4), cue.arm(4.6, "cross", "both", 0.4), cue.look(5.0, [0, 1.3, 3])]) },
        farmer: { who: FARMER, ...stand(0.75, 0.1, FRONT, [cue.turn(4.3, -0.9, 0.3), cue.arm(4.5, "reach", "L", 0.3), cue.look(4.5, [0, 1.4, 0.1]), cue.face(5.8, { smile: -0.7, brow: 0.9 }), cue.arm(6.2, "out", "both", 0.3), cue.turn(6.2, 0, 0.4)]) },
        blue: stand(2.7, 0.3, LEFT, [cue.walk(7.4, [1.52, 0.3]), cue.arm(7.4, "halfUp", "R", 0.3), cue.look(8.3, [1.3, 0.9, 0.5], 0.3), cue.face(9.0, { smile: 0.9, brow: 0.2 }), cue.turn(8.6, -0.3, 0.4)]),
      },
      draw(d, s) {
        const { yellow, bookman, distiller, farmer, blue } = s.j;
        const two = (c) => { coin(d, [c[0] - 0.05, c[1], c[2]], 0.05); coin(d, [c[0] + 0.05, c[1] + 0.02, c[2] + 0.01], 0.05); };
        // The linen goes off to a buyer on the left; his two pounds come in.
        const sold = s.ramp(0.5, 1.2);
        if (sold < 1) cloth(d, [-1.5 - sold * 1.6, 0, 0.6], 0.9);
        const k1 = s.ramp(1.9, 2.5); // weaver pays, gets the book
        const k2 = s.ramp(3.2, 3.8); // bookseller pays, gets the brandy
        const coinsAt = s.u < 1.9 ? fly([-3.0, 0.9, 0.2], held(yellow, "R", 0.06), sold)
          : s.u < 3.2 ? fly(held(yellow, "R", 0.06), held(bookman, "L", 0.06), k1)
          : fly(held(bookman, "R", 0.06), held(distiller, "L", 0.02), k2);
        if (s.u < 4.3) two(coinsAt);
        if (k1 < 1) book(d, fly([bookman.pelvis[0] - 0.02, 0, 0.55], [yellow.pelvis[0] + 0.3, 0, 0.55], k1, 0.5), 1.1);
        else book(d, [yellow.pelvis[0] + 0.3, 0, 0.55], 1.1);
        if (k2 < 1) bottle(d, fly([distiller.pelvis[0] - 0.05, 0, 0.55], [bookman.pelvis[0] + 0.32, 0, 0.55], k2, 0.5), 1.1);
        else bottle(d, [bookman.pelvis[0] + 0.32, 0, 0.55], 1.1);
        sack(d, [farmer.pelvis[0] - 0.34, 0, 0.5], 0.9);
        s.label([-1.9, 1.95, 0], "卖", { size: 3.6, bg: true, alpha: s.ramp(0.6, 0.9) * (1 - s.ramp(1.7, 1.9)) });
        s.label([-1.12, 1.95, 0], "买", { size: 3.6, bg: true, alpha: s.ramp(2.0, 2.2) * (1 - s.ramp(3.0, 3.2)) });
        s.label([-0.38, 1.95, 0], "买", { size: 3.6, bg: true, alpha: s.ramp(3.3, 3.5) * (1 - s.ramp(4.3, 4.5)) });
        s.label([0, 1.98, 0], "先不买", { size: 3.2, bg: true, alpha: s.show(4.8) });
        if (s.u > 5.8) sign(d, "x", [0.4, 0.6, 0.5], 0.1 * s.pop(5.8), { width: 1.5, color: [0.61, 0.23, 0.07] });
        s.label([0.75, 1.9, 0], "卖不掉", { size: 3.2, bg: true, alpha: s.show(6.0) });
        // Mr Moneybags, weighing his coins.
        if (blue && s.u > 7.3) { const h = held(blue, "R", 0.05); coins(d, [h[0], h[1], h[2]], 5, { r: 0.05 }); }
      },
    },
  ],
});
