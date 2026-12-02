// Zone 4: Sketch Park — geometric trees, a Water Blue pond with a drifting paper duck,
// and park benches where you can sit beside the pond.

import { PALETTE, surface, tint } from "../palette.js";
import { drawNaturalTree, drawSlattedBench, drawSwanLamp } from "../props.js";
import { WATER_TAP } from "../sim/town.js";
import { LAUNDRY } from "../sim/life/soft.js";

const TREES = [
  { x: -13.2, z: -4.2, h: 3.8, r: 1.15, crown: tint(PALETTE.yellow, 0.5) },
  { x: -22.5, z: -5.5, h: 4.5, r: 1.35, crown: PALETTE.softGreen },
  { x: -23.2, z: -14.2, h: 4.1, r: 1.25, crown: tint(PALETTE.yellow, 0.5) },
  { x: -14.0, z: -17.8, h: 4.6, r: 1.4, crown: PALETTE.softGreen },
  { x: -19.5, z: -18.5, h: 3.6, r: 1.1, crown: tint(PALETTE.orange, 0.45) },
];

export const parkZone = {
  id: "park",
  name: { zh: "纸面小公园", en: "Sketch Park" },
  bounds: [-27, -10.5, -21, 0],

  colliders() {
    return [
      // The pond: residents walk round it (you can wade in; physics has a real bowl there).
      { x0: -21.0, x1: -15.0, z0: -14.0, z1: -9.0, yMax: 2.0, navOnly: true },
      // Tree trunks
      ...TREES.map((tr) => ({ x0: tr.x - 0.35, x1: tr.x + 0.35, z0: tr.z - 0.35, z1: tr.z + 0.35, yMax: tr.h })),
      // Water tap (fill water balloons here)
      { x0: WATER_TAP.at[0] - 0.15, x1: WATER_TAP.at[0] + 0.15, z0: WATER_TAP.at[1] - 0.15, z1: WATER_TAP.at[1] + 0.15, yMax: 1.0 },
      // Washing-line posts
      ...[LAUNDRY.z0, LAUNDRY.z1].map((z) => ({ x0: LAUNDRY.x - 0.06, x1: LAUNDRY.x + 0.06, z0: z - 0.06, z1: z + 0.06, yMax: LAUNDRY.y + 0.1 })),
      // Park streetlamp
      { x0: -15.8, x1: -15.4, z0: -6.0, z1: -5.6, yMax: 4.6 },
      // Two park benches
      { x0: -19.6, x1: -16.8, z0: -7.5, z1: -6.8, yMax: 0.8 },
      { x0: -14.1, x1: -13.4, z0: -12.8, z1: -10.2, yMax: 0.8 },
    ];
  },

  floors() {
    return [];
  },

  interactables() {
    return [
      {
        id: "park-tap",
        kind: "act",
        pos: [WATER_TAP.at[0], 0.9, WATER_TAP.at[1]],
        radius: 2.0,
        label: { zh: "灌一个水气球", en: "Fill a water balloon" },
        onInteract(ctx) {
          ctx.act?.({ verb: "fillBalloon" });
        },
      },
      {
        id: "park-bench-south",
        kind: "seat",
        pos: [-18.2, 0.55, -7.15],
        radius: 2.6,
        label: { zh: "坐在池边长椅上", en: "Sit by the pond" },
        seat: { x: -18.2, y: 0, z: -7.25, yaw: Math.PI, standPos: [-18.2, 0, -6.2] },
      },
      {
        id: "park-pond",
        kind: "inspect",
        pos: [-17.5, 0.35, -11.2],
        radius: 4.2,
        label: { zh: "看池塘里的小纸鸭", en: "Watch the paper duck" },
        dialogue: {
          speaker: { zh: "池塘", en: "The Pond" },
          lines: [
            {
              zh: "一只明黄色的小鸭正沿着水面缓慢打转。水波是由几根细细的墨线画出来的。",
              en: "A bright yellow duck drifts in slow circles across a pond of flat blue and ink ripples.",
            },
          ],
        },
      },
    ];
  },

  draw(d, t, state) {
    drawSwanLamp(d, -15.6, -5.8, -1);
    const look = d.look;
    const paper = look.paper;
    const S = d.part !== "dynamic"; // static layer (cached per chunk)
    const D = d.part !== "static"; // dynamic layer (rebuilt every frame)

    if (S) {
      // Park meadow outline
      const meadow = look.id === "marker-flat" ? tint(PALETTE.yellow, 0.12, paper) : paper;
      d.quad([-25.5, 0.003, -20.0], [-11.2, 0.003, -20.0], [-11.2, 0.003, -1.8], [-25.5, 0.003, -1.8], meadow);
      d.outline([[-25.5, 0.006, -20.0], [-11.2, 0.006, -20.0], [-11.2, 0.006, -1.8], [-25.5, 0.006, -1.8]], { width: 0.7 });

      // Water Blue rectangular pond with raised stone coping rim (池岸石收口)
      const waterFill = surface(look, "water", tint(PALETTE.blue, 0.55, paper));
      const rimFill = tint(PALETTE.tone, 0.65, paper);
      d.quad([-21.0, 0.012, -14.0], [-15.0, 0.012, -14.0], [-15.0, 0.012, -9.0], [-21.0, 0.012, -9.0], waterFill);
      d.box({ at: [-18.0, 0, -14.1], size: [6.4, 0.1, 0.22], fill: rimFill }, { width: 0.7 });
      d.box({ at: [-18.0, 0, -8.9], size: [6.4, 0.1, 0.22], fill: rimFill }, { width: 0.7 });
      d.box({ at: [-21.1, 0, -11.5], size: [0.22, 0.1, 5.0], fill: rimFill }, { width: 0.7 });
      d.box({ at: [-14.9, 0, -11.5], size: [0.22, 0.1, 5.0], fill: rimFill }, { width: 0.7 });
    }

    if (D) {
      // The paper duck: swims on its own, or — from the simulation — paddles to food, waddles
      // ashore, poses for Lin, startles at shouts.
      const duckFill = surface(look, "sun", PALETTE.yellow);
      const sd = state?.duck;
      const yaw = sd ? sd.yaw : t * 0.45 + Math.PI;
      const dx = sd ? sd.x : -18.0 + Math.cos(t * 0.45) * 1.4;
      const dz = sd ? sd.z : -11.5 + Math.sin(t * 0.45) * 1.0;
      const onLand = sd ? sd.onLand : false;
      const bob = onLand ? Math.abs(Math.sin(t * 9)) * 0.03 : Math.sin(t * 2.4) * 0.03;
      const by = onLand ? 0.14 : 0.06;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      d.box({ at: [dx, by + bob, dz], size: [0.36, 0.16, 0.24], yaw: yaw - Math.PI / 2, fill: duckFill }, { width: 0.65 });
      const hx = dx + fx * 0.14;
      const hz = dz + fz * 0.14;
      d.ball([hx, by + 0.2 + bob, hz], 0.1, { fill: duckFill }, { width: 0.6 });
      d.ball([hx + fx * 0.1, by + 0.19 + bob, hz + fz * 0.1], 0.04, { fill: PALETTE.orange }, { width: 0.45 });
      if (onLand) {
        for (const side of [-1, 1]) d.line([dx - fz * 0.06 * side, by, dz + fx * 0.06 * side], [dx - fz * 0.06 * side, 0.005, dz + fx * 0.06 * side], { width: 0.5, color: PALETTE.orange });
      } else {
        const rr = 0.35 + ((t * 0.35) % 0.8);
        d.stroke(d.ringPoints([dx, 0.02, dz], rr, [1, 0, 0], [0, 0, 1], 18), { width: 0.5, alpha: Math.max(0.1, 0.65 - rr * 0.45) });
      }
    }

    if (S) {
      // Water tap on a little post, with a bucket of balloons
      const [tx, tz] = WATER_TAP.at;
      d.tube([tx, 0, tz], 0.07, [tx, 0.9, tz], 0.06, { fill: tint(PALETTE.blue, 0.6, paper) }, { width: 0.7 });
      d.stroke([[tx, 0.85, tz], [tx + 0.16, 0.9, tz], [tx + 0.18, 0.8, tz]], { width: 0.8 });
      d.ball([tx, 0.95, tz], 0.05, { fill: PALETTE.orange }, { width: 0.5 });
      d.tube([tx + 0.4, 0, tz + 0.1], 0.16, [tx + 0.4, 0.3, tz + 0.1], 0.19, { fill: PALETTE.yellow }, { width: 0.6 });
      for (const [bx, bz, c] of [[0.35, 0.05, PALETTE.blue], [0.46, 0.14, PALETTE.orange], [0.38, 0.17, PALETTE.softGreen]]) d.ball([tx + bx, 0.33, tz + bz], 0.07, { fill: c }, { width: 0.45 });
    }

    if (S) {
      // The washing line between two posts (the sheets on it are soft bodies, drawn live).
      for (const z of [LAUNDRY.z0, LAUNDRY.z1]) d.tube([LAUNDRY.x, 0, z], 0.05, [LAUNDRY.x, LAUNDRY.y + 0.1, z], 0.04, { fill: tint(PALETTE.terracotta, 0.7, paper) }, { width: 0.6 });
      d.stroke([[LAUNDRY.x, LAUNDRY.y + 0.06, LAUNDRY.z0], [LAUNDRY.x, LAUNDRY.y - 0.02, (LAUNDRY.z0 + LAUNDRY.z1) / 2], [LAUNDRY.x, LAUNDRY.y + 0.06, LAUNDRY.z1]], { width: 0.45 });
    }

    if (S) {
      // Pond stone border & reeds tufts
      for (const [rx, rz] of [[-20.8, -13.8], [-20.4, -9.2], [-15.3, -13.7], [-15.2, -9.3]]) {
        d.stroke([[rx, 0, rz], [rx + 0.05, 0.48, rz + 0.04], [rx + 0.12, 0.82, rz + 0.06]], { width: 0.6 });
        d.stroke([[rx + 0.14, 0, rz - 0.05], [rx + 0.1, 0.42, rz - 0.08], [rx + 0.04, 0.72, rz - 0.12]], { width: 0.55 });
      }

      // Stepping stones from east sidewalk into park
      for (const [sx, sz] of [[-12.2, -5.5], [-13.6, -6.2], [-15.2, -6.7], [-16.8, -6.8]]) {
        d.quad([sx - 0.42, 0.01, sz - 0.3], [sx + 0.42, 0.01, sz - 0.3], [sx + 0.42, 0.01, sz + 0.3], [sx - 0.42, 0.01, sz + 0.3], paper);
        d.outline([[sx - 0.42, 0.014, sz - 0.3], [sx + 0.42, 0.014, sz - 0.3], [sx + 0.42, 0.014, sz + 0.3], [sx - 0.42, 0.014, sz + 0.3]], { width: 0.55 });
      }

      // Sparse delicate hand-drawn grass tufts across the meadow
      for (const [gx, gz] of [[-12.6, -3.2], [-16.0, -4.4], [-21.8, -7.8], [-22.6, -11.4], [-17.5, -16.2], [-13.2, -15.5], [-20.5, -16.8]]) {
        d.line([gx, 0.01, gz], [gx - 0.07, 0.22, gz], { width: 0.48, alpha: 0.6 });
        d.line([gx + 0.04, 0.01, gz], [gx + 0.04, 0.27, gz], { width: 0.5, alpha: 0.65 });
        d.line([gx + 0.08, 0.01, gz], [gx + 0.16, 0.2, gz], { width: 0.48, alpha: 0.6 });
      }

      // Slatted wooden park benches with armrests
      drawSlattedBench(d, -18.2, 0, -7.15, Math.PI, 2.4);
      d.groundHatch([-18.0, 0, -6.9], 1.3, 0.45, 0.1);
      drawSlattedBench(d, -13.75, 0, -11.5, -Math.PI / 2, 2.4);

      // Accurate tapered-trunk layered trees
      for (const tr of TREES) {
        drawNaturalTree(d, tr.x, tr.z, tr.h, tr.r, tr.crown);
    }
    }
  },
};
