// The inside of a bus, seen with its near wall taken away: a back wall with windows, a row of
// seats, a handrail with straps, and a street going by outside.

import { add } from "../math.js";

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const tint = (c, k) => c.map((v) => 1 + (v - 1) * k);
const YELLOW = hex("#FFD43B");
const ORANGE = hex("#F28C28");
const BLUE = hex("#4BA3C7");

export const BUS = {
  wallZ: -1.0,
  aisleZ: 0.1,
  span: [-4.3, 4.3], // the rear and the front of the cabin
  roof: 2.4,
  rail: 2.02,
  railZ: 0.44, // the handrail runs beside the riders, so a raised arm clears the head
  seat: { w: 0.62, h: 0.44, d: 0.5 },
};
const WINDOWS = [-3.2, -1.6, 0, 1.6, 3.2];
const WIN = { w: 1.15, y0: 1.0, y1: 1.9 };

// Where someone sitting on the seat at x has their hips, and the seat as a thing to not sink into.
export const seatAt = (x) => [x, BUS.seat.h, BUS.wallZ + 0.36];
export function busColliders(seats) {
  const { wallZ, span, seat } = BUS;
  return [
    { name: "bus wall", type: "box", center: [0, 1.2, wallZ - 0.05], half: [30, 1.6, 0.05] },
    { name: "front of the bus", type: "box", center: [span[1] + 0.05, 1.2, 0], half: [0.05, 1.6, 3] },
    { name: "back of the bus", type: "box", center: [span[0] - 0.05, 1.2, 0], half: [0.05, 1.6, 3] },
    ...seats.map((x) => ({ name: "seat", type: "box", center: [x, seat.h / 2, wallZ + 0.05 + seat.d / 2], half: [seat.w / 2, seat.h / 2, seat.d / 2] })),
  ];
}

// The street outside, `gone` metres further along than at the start.
export function drawOutside(d, gone) {
  const period = 22;
  const things = [[0, 2.2, 3.4, BLUE, 0.25], [3.6, 1.5, 2.3, ORANGE, 0.22], [6.4, 2.6, 4.2, YELLOW, 0.3], [10.2, 1.8, 2.9, BLUE, 0.2], [13.4, 2.4, 3.6, ORANGE, 0.18], [17.2, 2.0, 2.5, YELLOW, 0.3]];
  for (const [at, w, h, color, k] of things) {
    for (const lap of [-1, 0, 1]) {
      const x = ((at - gone) % period + period) % period - period / 2 + lap * period;
      if (x < BUS.span[0] - 3 || x > BUS.span[1] + 3) continue;
      d.box({ at: [x, 0, BUS.wallZ - 2.2], size: [w, h, 0.4], fill: tint(color, k) }, { width: 0.7, alpha: 0.7 });
    }
  }
}

export function drawBus(d, seats) {
  const look = d.look;
  const { wallZ: z, span, roof, rail, railZ, seat } = BUS;
  const wall = tint(YELLOW, 0.32);
  const panel = (x0, x1, y0, y1) => d.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], wall);
  panel(-30, 30, 0, WIN.y0);
  panel(-30, 30, WIN.y1, roof + 2);
  let edge = -30;
  for (const x of WINDOWS) {
    panel(edge, x - WIN.w / 2, WIN.y0, WIN.y1);
    edge = x + WIN.w / 2;
    d.outline([[x - WIN.w / 2, WIN.y0, z], [x + WIN.w / 2, WIN.y0, z], [x + WIN.w / 2, WIN.y1, z], [x - WIN.w / 2, WIN.y1, z]], { width: 0.8 });
  }
  panel(edge, 30, WIN.y0, WIN.y1);
  d.quad([-30, 0.001, z], [30, 0.001, z], [30, 0.001, 40], [-30, 0.001, 40], look.tone);
  d.line([span[0], 0, z], [span[1], 0, z]);
  d.line([span[0], roof, z], [span[1], roof, z]);
  for (const x of span) {
    d.line([x, 0, z], [x, roof, z]);
    d.line([x, 0, z], [x, 0, 1.6], { taper: 1 });
  }
  for (const x of seats) {
    d.box({ at: [x, 0, z + 0.05 + seat.d / 2], size: [seat.w, seat.h, seat.d], fill: ORANGE }, { width: 0.8 });
    d.box({ at: [x, seat.h, z + 0.1], size: [seat.w, 0.5, 0.1], fill: ORANGE }, { width: 0.8 });
  }
  d.line([span[0], rail, railZ], [span[1], rail, railZ], { width: 0.9 });
}

// A strap from the rail down to a grip (a hand, or where it hangs when let go).
export function drawStrap(d, x, grip) {
  d.line([x, BUS.rail, BUS.railZ], grip, { width: 0.7 });
  d.stroke(d.ringPoints(add(grip, [0, -0.045, 0]), 0.045, [1, 0, 0], [0, 1, 0], 12), { width: 0.6 });
}
