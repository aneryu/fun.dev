// Zone 3: Central Plaza — open color-block square with a kinetic sculpture,
// community noticeboard, signpost, and sidewalk cafe seating.

import { PALETTE, surface, tint } from "../palette.js";
import { drawCafeSet, drawSwanLamp } from "../props.js";
import { CAFE_COUNTER } from "../sim/town.js";

// The kinetic sculpture turns slowly in the breeze; a push (boost) spins it up and decays.
// Owned by the simulation in /world; the homepage advances its own copy.
export function advanceSculpture(state, dt) {
  const k = dt * 60;
  if (state.sculptureBoost > 0.01) state.sculptureBoost *= 0.96 ** k;
  state.sculptureAngle = (state.sculptureAngle ?? 0) + (0.012 + (state.sculptureBoost || 0) * 0.03) * k;
}

export const plazaZone = {
  id: "plaza",
  name: { zh: "中心广场", en: "Central Plaza" },
  bounds: [1, 23, -17, 0],

  colliders() {
    return [
      // Stepped kinetic sculpture plinth (2.4m x 2.4m)
      { x0: 10.3, x1: 12.7, z0: -9.7, z1: -7.3, yMax: 4.7 },
      // Noticeboard
      { x0: 3.35, x1: 5.65, z0: -4.25, z1: -3.75, yMax: 2.3 },
      // Directional signpost
      { x0: 2.2, x1: 2.6, z0: -2.7, z1: -2.3, yMax: 2.4 },
      // Cafe tables + chairs
      { x0: 15.2, x1: 18.0, z0: -5.55, z1: -4.45, yMax: 1.0 },
      { x0: 15.2, x1: 18.0, z0: -11.55, z1: -10.45, yMax: 1.0 },
      // Pennant poles
      { x0: 14.22, x1: 14.58, z0: -2.78, z1: -2.42, yMax: 3.6 },
      { x0: 19.62, x1: 19.98, z0: -13.98, z1: -13.62, yMax: 3.6 },
      // Plaza streetlamps
      { x0: 3.0, x1: 3.4, z0: -14.6, z1: -14.2, yMax: 4.6 },
      { x0: 20.2, x1: 20.6, z0: -11.2, z1: -10.8, yMax: 4.6 },
      // Milo's service counter (you buy on its east side)
      { x0: CAFE_COUNTER.at[0] - CAFE_COUNTER.half[0], x1: CAFE_COUNTER.at[0] + CAFE_COUNTER.half[0], z0: CAFE_COUNTER.at[1] - CAFE_COUNTER.half[1], z1: CAFE_COUNTER.at[1] + CAFE_COUNTER.half[1], yMax: CAFE_COUNTER.top },
      // Perimeter planter boxes
      { x0: 18.85, x1: 20.15, z0: -2.95, z1: -2.05, yMax: 1.1 },
      { x0: 18.85, x1: 20.15, z0: -8.45, z1: -7.55, yMax: 1.1 },
      { x0: 9.35, x1: 10.65, z0: -15.25, z1: -14.35, yMax: 1.1 },
    ];
  },

  floors() {
    return [];
  },

  interactables(state) {
    return [
      {
        id: "plaza-board",
        kind: "inspect",
        pos: [4.5, 1.45, -4.0],
        radius: 2.8,
        label: { zh: "阅读广场布告栏", en: "Read noticeboard" },
        onInteract(ctx) {
          ctx.act?.({ verb: "readBoard" });
        },
        dialogue: {
          speaker: { zh: "街区布告栏", en: "Noticeboard" },
          lines: [
            {
              zh: "【街区导览】西边：你的小屋 & 小公园 · 南边：主街与 7 路小黄巴 · 北边：观景高台（顺着中央斜坡上去）。",
              en: "[Guide] West: Your Room & Park · South: Main Street & Bus 7 · North: Overlook Terrace (up the central ramp).",
            },
            {
              zh: "【失物招领】有人在风向标下面丢了一支 2B 铅笔。失主请联系戴眼镜的「较真」。",
              en: "[Lost & Found] Someone dropped a 2B pencil under the wind sculpture. Ask 'By the book' near the bus stop.",
            },
            ...(state?.board?.keyNotice
              ? [{ zh: "【失物招领】在咖啡座椅子下拾得钥匙一串，已妥善保管。——较真", en: "[Lost & Found] A bunch of keys found under a café chair, kept safe. — By the book" }]
              : []),
            ...(state?.board?.painting === "duck"
              ? [{ zh: "【画】一只很大的黄鸭子，正看着你。右下角写着：第 47 张。", en: "[Painting] A very large yellow duck, looking at you. Signed: No. 47." }]
              : state?.board?.painting === "dot"
                ? [{ zh: "【画】池塘，以及远处一个黄点。右下角写着：第 47 张。", en: "[Painting] A pond, and a yellow dot far away. Signed: No. 47." }]
                : []),
          ],
        },
      },
      ...(state?.cafeOpen
        ? [
            {
              id: "cafe-croissant",
              kind: "act",
              // From the customer's side of the counter (sim/life/actions.js atCounter()).
              from: { x0: CAFE_COUNTER.serve[0] - 0.6, x1: CAFE_COUNTER.serve[0] + 0.75, z0: CAFE_COUNTER.serve[1] - 0.75, z1: CAFE_COUNTER.serve[1] + 0.75 },
              pos: [CAFE_COUNTER.at[0] + 0.2, CAFE_COUNTER.top + 0.05, CAFE_COUNTER.at[1] - 0.35],
              radius: 1.9,
              label: { zh: "拿一个羊角面包（米洛请客）", en: "Take a croissant (Milo's treat)" },
              onInteract(ctx) {
                ctx.act?.({ verb: "croissant" });
              },
            },
            {
              // From anywhere else: where to stand to be served.
              id: "cafe-order-here",
              kind: "act",
              notFrom: { x0: CAFE_COUNTER.serve[0] - 0.6, x1: CAFE_COUNTER.serve[0] + 0.75, z0: CAFE_COUNTER.serve[1] - 0.75, z1: CAFE_COUNTER.serve[1] + 0.75 },
              pos: [CAFE_COUNTER.at[0], CAFE_COUNTER.top + 0.05, CAFE_COUNTER.at[1]],
              radius: 2.6,
              size: 0.6,
              label: { zh: "点单请到柜台东边（米洛面前）", en: "Order from the east side (in front of Milo)" },
              onInteract() {},
            },
            {
              id: "cafe-coffee",
              kind: "act",
              // From the customer's side of the counter (sim/life/actions.js atCounter()).
              from: { x0: CAFE_COUNTER.serve[0] - 0.6, x1: CAFE_COUNTER.serve[0] + 0.75, z0: CAFE_COUNTER.serve[1] - 0.75, z1: CAFE_COUNTER.serve[1] + 0.75 },
              pos: [CAFE_COUNTER.at[0] + 0.2, CAFE_COUNTER.top + 0.05, CAFE_COUNTER.at[1] + 0.35],
              radius: 1.9,
              label: { zh: "买一杯美式（3 小镇币）", en: "Buy an Americano (3 coins)" },
              onInteract(ctx) {
                ctx.act?.({ verb: "buyCoffee" });
              },
            },
          ]
        : []),
      {
        id: "plaza-cafe-seat",
        kind: "seat",
        pos: [15.5, 0.55, -5.0],
        radius: 2.5,
        label: { zh: "坐在露天咖啡桌旁", en: "Sit at cafe table" },
        seat: { x: 15.5, y: 0, z: -5.0, yaw: Math.PI / 2, standPos: [14.7, 0, -5.0] },
      },
      {
        id: "plaza-sculpture",
        kind: "inspect",
        pos: [11.5, 1.5, -8.5],
        radius: 3.2,
        label: { zh: "拨动风向雕塑", en: "Spin the wind sculpture" },
        onInteract(ctx) {
          ctx.act?.({ verb: "spin" });
        },
      },
    ];
  },

  draw(d, t, state) {
    const look = d.look;
    const paper = look.paper;
    const plazaFill = surface(look, "plaza", tint(look.tone, 0.55, paper));
    const S = d.part !== "dynamic"; // static layer (cached per chunk)
    const D = d.part !== "static"; // dynamic layer (rebuilt every frame)

    if (S) {
      // Plaza ground slab + raised stone perimeter edging (广场收边石) & crisp grid
      d.quad([2.0, 0.004, -15.5], [21.0, 0.004, -15.5], [21.0, 0.004, -1.8], [2.0, 0.004, -1.8], plazaFill);
      const edgeFill = tint(PALETTE.tone, 0.65, paper);
      d.box({ at: [11.5, 0, -15.5], size: [19.2, 0.06, 0.18], fill: edgeFill }, { width: 0.65 });
      d.box({ at: [11.5, 0, -1.8], size: [19.2, 0.06, 0.18], fill: edgeFill }, { width: 0.65 });
      d.box({ at: [2.0, 0, -8.65], size: [0.18, 0.06, 13.7], fill: edgeFill }, { width: 0.65 });
      d.box({ at: [21.0, 0, -8.65], size: [0.18, 0.06, 13.7], fill: edgeFill }, { width: 0.65 });
      for (let x = 5.8; x < 20; x += 3.8) d.line([x, 0.008, -15.4], [x, 0.008, -1.9], { width: 0.4, alpha: 0.3 });
      for (let z = -12.0; z < -2.0; z += 3.4) d.line([2.1, 0.008, z], [20.9, 0.008, z], { width: 0.4, alpha: 0.3 });
    }

    // Centerpiece Kinetic Bauhaus Wind Sculpture at (11.5, 0, -8.5)
    const sx = 11.5;
    const sz = -8.5;
    const ang = state?.sculptureAngle ?? 0;

    if (S) {
      // Stepped architectural plinth for the Kinetic Wind Sculpture
      d.box({ at: [sx, 0, sz], size: [2.4, 0.24, 2.4], fill: paper }, { width: 0.85 });
      d.box({ at: [sx, 0.24, sz], size: [1.65, 0.42, 1.65], fill: tint(PALETTE.yellow, 0.2, paper) }, { width: 0.85 });
      d.groundHatch([sx + 0.4, 0, sz + 0.4], 1.5, 1.2, 0.2);
      d.line([sx, 0.66, sz], [sx, 4.6, sz], { width: 1.15 });
    }
    if (D) {
      // Three rotating geometric vanes at different heights
      const vanes = [
        { y: 2.3, r: 1.35, a: ang, fill: surface(look, "sun", PALETTE.yellow), h: 0.55 },
        { y: 3.15, r: 1.05, a: -ang * 1.4 + 1.1, fill: surface(look, "seat", PALETTE.orange), h: 0.45 },
        { y: 3.9, r: 0.85, a: ang * 1.9 + 2.2, fill: surface(look, "window", PALETTE.blue), h: 0.42 },
      ];
      for (const v of vanes) {
        const ca = Math.cos(v.a);
        const sa = Math.sin(v.a);
        const p0 = [sx - ca * 0.25, v.y, sz - sa * 0.25];
        const p1 = [sx + ca * v.r, v.y, sz + sa * v.r];
        const p2 = [sx + ca * v.r, v.y + v.h, sz + sa * v.r];
        const p3 = [sx - ca * 0.25, v.y + v.h, sz - sa * 0.25];
        d.quad(p0, p1, p2, p3, v.fill);
        d.outline([p0, p1, p2, p3], { width: 0.8 });
      }
      d.ball([sx, 4.68, sz], 0.14, { fill: surface(look, "sun", PALETTE.yellow) }, { width: 0.7 });
    }

    if (D && state?.board) {
      // What's pinned today: Lin's painting (a dot… or the duck) and Exact's lost-keys notice.
      const z = -3.92;
      if (state.board.painting) {
        const big = state.board.painting === "duck";
        const x0 = big ? 3.7 : 4.7;
        const x1 = big ? 5.3 : 5.3;
        const y0 = big ? 0.42 : 0.42;
        const y1 = big ? 1.5 : 1.0;
        d.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], tint(PALETTE.blue, 0.45, paper));
        d.outline([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], { width: 0.5 });
        if (big) {
          d.disc([4.5, 0.95, z - 0.005], 0.28, PALETTE.yellow);
          d.disc([4.74, 1.12, z - 0.008], 0.13, PALETTE.yellow);
          d.disc([4.86, 1.1, z - 0.01], 0.05, PALETTE.orange);
        } else {
          d.disc([5.1, 0.6, z - 0.005], 0.02, PALETTE.yellow);
        }
      }
      if (state.board.keyNotice) {
        d.quad([3.65, 1.0, z - 0.002], [4.15, 1.0, z - 0.002], [4.15, 1.45, z - 0.002], [3.65, 1.45, z - 0.002], paper);
        d.outline([[3.65, 1.0, z - 0.002], [4.15, 1.0, z - 0.002], [4.15, 1.45, z - 0.002], [3.65, 1.45, z - 0.002]], { width: 0.45 });
        d.stroke(d.ringPoints([3.85, 1.2, z - 0.004], 0.05, [1, 0, 0], [0, 1, 0], 10), { width: 0.5 });
        d.line([3.9, 1.2, z - 0.004], [4.05, 1.2, z - 0.004], { width: 0.5 });
      }
    }

    if (S) {
      // Community Noticeboard at (4.5, 0, -4.0)
      const boardFill = surface(look, "board", tint(PALETTE.yellow, 0.28, paper));
      d.line([3.55, 0, -4.0], [3.55, 2.25, -4.0], { width: 0.95 });
      d.line([5.45, 0, -4.0], [5.45, 2.25, -4.0], { width: 0.95 });
      d.box({ at: [4.5, 0.95, -4.0], size: [2.05, 1.25, 0.12], fill: boardFill }, { width: 0.9 });
      // Pinned coloured notes on the board
      d.quad([3.75, 1.55, -3.93], [4.35, 1.55, -3.93], [4.35, 2.02, -3.93], [3.75, 2.02, -3.93], paper);
      d.outline([[3.75, 1.55, -3.93], [4.35, 1.55, -3.93], [4.35, 2.02, -3.93], [3.75, 2.02, -3.93]], { width: 0.55 });
      d.quad([4.6, 1.25, -3.93], [5.25, 1.25, -3.93], [5.25, 1.85, -3.93], [4.6, 1.85, -3.93], surface(look, "seat", PALETTE.orange));
      d.outline([[4.6, 1.25, -3.93], [5.25, 1.25, -3.93], [5.25, 1.85, -3.93], [4.6, 1.85, -3.93]], { width: 0.55 });

      // Directional Signpost at (2.4, 0, -2.5)
      d.line([2.4, 0, -2.5], [2.4, 2.35, -2.5], { width: 0.9 });
      d.box({ at: [2.8, 2.0, -2.5], size: [0.95, 0.24, 0.06], fill: surface(look, "sign", PALETTE.blue) }, { width: 0.7 });
      d.box({ at: [2.0, 1.68, -2.5], size: [0.95, 0.24, 0.06], fill: surface(look, "sun", PALETTE.yellow) }, { width: 0.7 });

      // Sidewalk Bistro Cafe Sets with Ribbed Parasols & Strung Pennant Flags
      drawSwanLamp(d, 3.2, -14.4, 1);
      drawSwanLamp(d, 20.4, -11.0, -1);
      drawCafeSet(d, 16.6, -5.0, PALETTE.yellow);
      drawCafeSet(d, 16.6, -11.0, PALETTE.orange);
    }

    // Festive catenary pennant string above the cafe corner
    if (S) {
      d.line([14.4, 0, -2.6], [14.4, 3.6, -2.6], { width: 0.85 });
      d.line([19.8, 0, -13.8], [19.8, 3.6, -13.8], { width: 0.85 });
    }
    const flagColors = [PALETTE.yellow, PALETTE.orange, PALETTE.blue];
    const stringPts = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      const x = 14.4 + (19.8 - 14.4) * u;
      const z = -2.6 + (-13.8 - -2.6) * u;
      const sag = Math.sin(u * Math.PI) * 0.55;
      stringPts.push([x, 3.5 - sag, z]);
    }
    if (S) {
      d.stroke(stringPts, { width: 0.55, alpha: 0.8 });
      for (let i = 1; i < 10; i++) {
        const a = stringPts[i - 1];
        const b = stringPts[i];
        const mid = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5 - 0.36, (a[2] + b[2]) * 0.5];
        d.tri(a, b, mid, flagColors[i % flagColors.length]);
        d.outline([a, b, mid], { width: 0.5 });
      }
    }
    if (D) {
      // Café string lights: Milo switches them on with the street lamps and off when he closes
      // (19:00 baseline; the simulation will drive this later).
      const env = d.env;
      const open = state?.cafeOpen ?? (env ? env.hour < 19 : false);
      const cafeOn = env ? env.lamps * (open ? 1 : 0) : 0;
      const bulbColor = [1.0, 0.8, 0.45];
      for (let i = 1; i < 10; i++) {
        const p = stringPts[i];
        d.ball([p[0], p[1] - 0.06, p[2]], 0.05, { fill: d.glow ? d.glow(bulbColor, cafeOn) : PALETTE.yellow }, { width: 0.35 });
        if (d.halo) d.halo([p[0], p[1] - 0.06, p[2]], bulbColor, 0.35, cafeOn);
      }
      if (d.light) {
        d.light([15.8, 2.6, -5.2], bulbColor, 7, 0.9 * cafeOn);
        d.light([18.3, 2.6, -10.6], bulbColor, 7, 0.9 * cafeOn);
      }
    }

    if (S) {
      // Perimeter planter boxes with rounded shrubs
      for (const [px, pz] of [[19.5, -2.5], [19.5, -8.0], [10.0, -14.8]]) {
        d.box({ at: [px, 0, pz], size: [1.3, 0.52, 0.85], fill: tint(PALETTE.terracotta, 0.55, paper) }, { width: 0.75 });
        d.ball([px - 0.25, 0.75, pz], 0.36, { fill: PALETTE.softGreen }, { width: 0.65 });
        d.ball([px + 0.25, 0.82, pz], 0.4, { fill: tint(PALETTE.yellow, 0.3, PALETTE.softGreen) }, { width: 0.65 });
      }
    }
    if (S) {
      // Service counter: a little cart with a striped front, croissant basket and cups
      const [cx, cz] = CAFE_COUNTER.at;
      const [hx, hz] = CAFE_COUNTER.half;
      d.box({ at: [cx, 0, cz], size: [hx * 2, CAFE_COUNTER.top, hz * 2], fill: tint(PALETTE.orange, 0.55, paper) }, { width: 0.8 });
      d.box({ at: [cx, CAFE_COUNTER.top, cz], size: [hx * 2 + 0.08, 0.04, hz * 2 + 0.08], fill: paper }, { width: 0.6 });
      for (const k of [-0.4, 0, 0.4]) d.line([cx + hx + 0.005, 0.1, cz + k], [cx + hx + 0.005, CAFE_COUNTER.top - 0.05, cz + k], { width: 0.5, color: PALETTE.yellow });
      d.tube([cx + 0.05, CAFE_COUNTER.top + 0.04, cz - 0.35], 0.16, [cx + 0.05, CAFE_COUNTER.top + 0.14, cz - 0.35], 0.18, { fill: tint(PALETTE.terracotta, 0.6, paper) }, { width: 0.55 });
      for (const k of [0.25, 0.42]) d.tube([cx + 0.05, CAFE_COUNTER.top + 0.04, cz + k], 0.045, [cx + 0.05, CAFE_COUNTER.top + 0.16, cz + k], 0.05, { fill: paper }, { width: 0.45 });
    }
    void t;
  },
};
