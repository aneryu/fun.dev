// Prologue: how it looks from outside. Four incomes, nobody in charge, and now and then it jams.

import { BLUE, GREY, TONE, YELLOW, cue, episode, FRONT, pop, stand, tint } from "./kit.js";
import { crate, factory, gear, heap } from "./props.js";

const ROW = [-1.2, -0.4, 0.4, 1.2];
const NAMES = ["工资", "利润", "利息", "地租"];
const HEAPS = [6, 22, 12, 16];

export default episode({
  id: "kapital-00",
  no: 0,
  title: "序　看上去",
  beats: [
    {
      dur: 8,
      say: "干活的拿工资，办厂的拿利润，放贷的拿利息，出地的拿地租。",
      cast: {
        yellow: stand(ROW[0], 0, FRONT, [cue.look(2.0, [ROW[0], 0.2, 0.5], 0.3), cue.look(3.4, null, 0.3), cue.face(2.0, { smile: 0.2 })]),
        blue: stand(ROW[1], 0, FRONT, [cue.look(3.0, [ROW[1], 0.2, 0.5], 0.3), cue.arm(3.2, "hip"), cue.look(4.4, null, 0.3), cue.face(3.2, { smile: 0.8 })]),
        lender: { who: "gloomy", ...stand(ROW[2], 0, FRONT, [cue.look(4.0, [ROW[2], 0.2, 0.5], 0.3), cue.look(5.4, null, 0.3)]) },
        landlord: { who: "drama", ...stand(ROW[3], 0, FRONT, [cue.look(5.0, [ROW[3], 0.2, 0.5], 0.3), cue.arm(5.2, "cross"), cue.look(6.4, null, 0.3)]) },
      },
      draw(d, s) {
        ROW.forEach((x, i) => {
          const k = s.pop(1.9 + i, 0.35);
          if (k > 0) heap(d, [x, 0, 0.62], Math.max(1, Math.round(HEAPS[i] * Math.min(1, k))), { r: 0.085, per: 6 });
          s.label([x, 1.98, 0], NAMES[i], { size: 3.4, bg: true, alpha: s.ramp(1.9 + i, 2.2 + i) });
        });
      },
    },
    {
      dur: 5.5,
      say: "没有人指挥，一切照样运转。",
      draw(d, s) {
        factory(d, [-1.15, 0, -0.5], 1.25, s.u);
        // Crates leave the door one after another and travel off to the right.
        for (let i = 0; i < 6; i++) {
          const x = -0.9 + ((s.u * 0.55 + i * 0.62) % 3.7);
          if (x > -0.75) crate(d, [x, 0, 0.1], 0.8);
        }
        // The conductor's platform, with nobody on it.
        d.box({ at: [1.0, 0, 0.7], size: [0.62, 0.3, 0.4], fill: tint(YELLOW, 0.3) }, { width: 0.9 });
        d.line([0.78, 0.3, 0.86], [0.78, 0.86, 0.86], { width: 0.9 });
        d.line([1.22, 0.3, 0.86], [1.22, 0.86, 0.86], { width: 0.9 });
        d.line([0.78, 0.86, 0.86], [1.22, 0.86, 0.86], { width: 0.9 });
        s.label([1.0, 0.14, 0.92], "指挥台", { size: 2.6, alpha: s.ramp(0.8, 1.2) });
        s.label([1.0, 1.22, 0.7], "没有人", { size: 3.2, bg: true, alpha: s.ramp(1.6, 2.0) });
      },
    },
    {
      dur: 6.5,
      say: "可每隔些年，它就这样卡住一回。",
      cast: {
        yellow: stand(0.0, 0.35, FRONT, [cue.arm(-1, "hang"), cue.face(-1, { smile: -0.6, brow: -0.4 }), cue.look(1.2, [-1.1, 0.5, -0.5], 0.4), cue.look(3.4, [1.2, 0.4, 0], 0.4)]),
        w2: { who: "slow", ...stand(0.55, 0.5, -0.4, [cue.face(-1, { smile: -0.5 }), cue.look(2.0, [1.2, 0.4, 0], 0.5)]) },
        w3: { who: "timid", ...stand(-0.45, 0.6, 0.5, [cue.face(-1, { smile: -0.5 }), cue.look(2.6, [-1.1, 0.5, -0.5], 0.5)]) },
      },
      draw(d, s) {
        factory(d, [-1.15, 0, -0.5], 1.25, 0, { smoke: false });
        d.line([-1.3, 0.02, -0.2], [-1.0, 0.36, -0.2], { width: 1.1 });
        d.line([-1.3, 0.36, -0.2], [-1.0, 0.02, -0.2], { width: 1.1 });
        // The warehouse: full to the roof.
        for (let row = 0; row < 4; row++) for (let col = 0; col < 3 - (row === 3 ? 1 : 0); col++) {
          const k = s.pop(0.3 + (row * 3 + col) * 0.09, 0.25);
          if (k > 0) crate(d, [0.95 + col * 0.27 + (row % 2) * 0.05, row * 0.2, -0.35], 0.8);
        }
      },
    },
    {
      dur: 6.5,
      say: "底下是什么在转？从一次最简单的交换看起。",
      ground: false,
      // The picture sinks below the floor.
      box: (u, tall) => {
        const k = Math.min(1, Math.max(0, (u - 0.6) / 2.4));
        const e = k * k * (3 - 2 * k);
        const dy = -2.7 * e;
        return tall ? [-1.7, 1.7, -1.0 + dy, 3.3 + dy] : [-2.5, 2.5, -0.55 + dy, 2.95 + dy];
      },
      draw(d, s) {
        d.line([-9, 0, -0.9], [9, 0, -0.9], { taper: 1, width: 0.8 });
        factory(d, [-1.15, 0, -0.5], 1.25, 0, { smoke: false });
        for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) crate(d, [0.95 + col * 0.27 + (row % 2) * 0.05, row * 0.2, -0.35], 0.8);
        // Under the floor: the works.
        d.line([-9, -0.02, 0.4], [9, -0.02, 0.4], { width: 1.3 });
        const turn = s.u * 0.9;
        gear(d, [-0.75, -1.35, 0], 0.62, turn, tint(BLUE, 0.35));
        gear(d, [0.52, -1.72, 0], 0.5, -turn * 1.24 + 0.2, tint(YELLOW, 0.5));
        gear(d, [1.28, -0.98, 0], 0.34, turn * 1.82, GREY);
        gear(d, [-0.1, -2.45, 0], 0.36, turn * 1.72 + 0.3, TONE);
        s.label([0.2, -3.05, 0], "？", { size: 6, alpha: s.ramp(3.2, 3.6) });
      },
    },
  ],
});
