// Zone 5: Overlook Terrace — walkable stepped ramp climbing to y = 3.2m
// for a panoramic view across the entire hand-drawn town.

import { clamp } from "../../show/math.js";
import { PALETTE, surface, tint } from "../palette.js";
import { LAMP_WARM, drawPottedPlant, drawSlattedBench, drawTelescope } from "../props.js";

const DECK_Y = 3.2;
const RAMP_X0 = -1.7;
const RAMP_X1 = 1.7;
const RAMP_Z0 = -20.0; // top of ramp
const RAMP_Z1 = -13.6; // bottom of ramp (y=0)

export const terraceZone = {
  id: "terrace",
  name: { zh: "观景高台", en: "Overlook Terrace" },
  bounds: [-10, 10, -28.5, -13],

  colliders() {
    return [
      // Terrace structural block (blocks walking underneath from ground level)
      { x0: -8.6, x1: 8.6, z0: -27.2, z1: -20.0, yMin: 0, yMax: DECK_Y },
      // Ramp side walls
      { x0: RAMP_X0 - 0.18, x1: RAMP_X0, z0: RAMP_Z0, z1: RAMP_Z1, yMin: 0, yMax: DECK_Y + 1.0 },
      { x0: RAMP_X1, x1: RAMP_X1 + 0.18, z0: RAMP_Z0, z1: RAMP_Z1, yMin: 0, yMax: DECK_Y + 1.0 },
      // Safety railings around the upper deck (only active at deck elevation)
      { x0: -8.6, x1: 8.6, z0: -27.3, z1: -27.0, yMin: DECK_Y, yMax: DECK_Y + 1.4 },
      { x0: -8.7, x1: -8.4, z0: -27.2, z1: -20.0, yMin: DECK_Y, yMax: DECK_Y + 1.4 },
      { x0: 8.4, x1: 8.7, z0: -27.2, z1: -20.0, yMin: DECK_Y, yMax: DECK_Y + 1.4 },
      // South railing split around ramp opening
      { x0: -8.6, x1: RAMP_X0, z0: -20.15, z1: -19.9, yMin: DECK_Y, yMax: DECK_Y + 1.4 },
      { x0: RAMP_X1, x1: 8.6, z0: -20.15, z1: -19.9, yMin: DECK_Y, yMax: DECK_Y + 1.4 },
      // Pergola posts
      ...[[-7.4, -26.2], [-2.8, -26.2], [-7.4, -22.2], [-2.8, -22.2]].map(([px, pz]) => ({
        x0: px - 0.16, x1: px + 0.16, z0: pz - 0.16, z1: pz + 0.16, yMin: DECK_Y, yMax: DECK_Y + 2.9,
      })),
      // Bench under pergola
      { x0: -6.35, x1: -4.05, z0: -24.55, z1: -23.9, yMin: DECK_Y, yMax: DECK_Y + 1.0 },
      // Corner planters
      { x0: 7.25, x1: 7.95, z0: -21.15, z1: -20.45, yMin: DECK_Y, yMax: DECK_Y + 1.1 },
      { x0: -7.95, x1: -7.25, z0: -21.15, z1: -20.45, yMin: DECK_Y, yMax: DECK_Y + 1.1 },
      // Tripod viewfinder
      { x0: 3.25, x1: 3.95, z0: -20.8, z1: -20.25, yMin: DECK_Y, yMax: DECK_Y + 1.5 },
    ];
  },

  floors() {
    return [
      // Walkable ramp
      {
        x0: RAMP_X0,
        x1: RAMP_X1,
        z0: RAMP_Z0,
        z1: RAMP_Z1,
        yAt(_x, z) {
          const u = clamp((RAMP_Z1 - z) / (RAMP_Z1 - RAMP_Z0), 0, 1);
          return u * DECK_Y;
        },
      },
      // Upper terrace deck
      {
        x0: -8.5,
        x1: 8.5,
        z0: -27.1,
        z1: -20.0,
        y: DECK_Y,
      },
    ];
  },

  interactables() {
    return [
      {
        id: "terrace-viewfinder",
        kind: "inspect",
        pos: [3.6, DECK_Y + 1.25, -20.55],
        radius: 2.6,
        label: { zh: "透过望远镜俯瞰街区", en: "Look through telescope" },
        dialogue: {
          speaker: { zh: "高台望远镜", en: "Terrace Telescope" },
          lines: [
            {
              zh: "从这里一眼能望见整片街区：左前方是广场旋转的风向标，右前方是你的小屋和池塘小鸭，远处主街上的 7 路小黄巴正一趟趟驶过。",
              en: "From up here the whole neighborhood opens up: the spinning plaza sculpture, your sunlit room, the pond duck, and Route 7 rolling down Main Street.",
            },
          ],
        },
      },
      {
        id: "terrace-bench",
        kind: "seat",
        pos: [-5.2, DECK_Y + 0.55, -24.2],
        radius: 2.5,
        label: { zh: "在高台长椅歇会儿", en: "Sit on terrace bench" },
        seat: { x: -5.2, y: DECK_Y, z: -24.1, yaw: 0.25, standPos: [-5.2, DECK_Y, -23.1] },
      },
    ];
  },

  draw(d) {
    // Pergola lantern (hangs from the beams; lights the bench at night)
    if (d.part !== "static") {
      const on = d.env ? d.env.lamps : 0;
      const lp = [-5.1, DECK_Y + 2.45, -24.2];
      d.line([lp[0], DECK_Y + 2.9, lp[2]], [lp[0], lp[1] + 0.14, lp[2]], { width: 0.5 });
      d.ball(lp, 0.13, { fill: d.glow ? d.glow([1.0, 0.84, 0.5], on) : PALETTE.yellow }, { width: 0.55 });
      if (d.light) {
        d.light([lp[0], lp[1] - 0.2, lp[2]], LAMP_WARM, 8, 1.2 * on);
        d.halo(lp, LAMP_WARM, 0.8, on);
      }
    }
    if (d.part === "dynamic") return;
    const look = d.look;
    const paper = look.paper;
    const baseFill = surface(look, "plaza", tint(look.tone, 0.45, paper));

    // Main terrace podium block + projecting stone coping cap (压顶收边)
    const copingFill = tint(PALETTE.tone, 0.62, paper);
    d.box({ at: [0, 0, -23.6], size: [17.2, DECK_Y - 0.12, 7.2], fill: baseFill }, { width: 0.9 });
    d.box({ at: [0, DECK_Y - 0.12, -23.6], size: [17.44, 0.12, 7.44], fill: copingFill }, { width: 0.85 });

    // Walkable ramp surface & solid architectural cheek walls
    const r00 = [RAMP_X0, 0.01, RAMP_Z1];
    const r10 = [RAMP_X1, 0.01, RAMP_Z1];
    const r11 = [RAMP_X1, DECK_Y + 0.01, RAMP_Z0];
    const r01 = [RAMP_X0, DECK_Y + 0.01, RAMP_Z0];
    d.quad(r00, r10, r11, r01, surface(look, "table", tint(PALETTE.yellow, 0.22, paper)));
    d.outline([r00, r10, r11, r01], { width: 0.85 });
    for (let i = 1; i <= 11; i++) {
      const u = i / 12;
      const z = RAMP_Z1 + (RAMP_Z0 - RAMP_Z1) * u;
      const y = u * DECK_Y + 0.02;
      d.line([RAMP_X0, y, z], [RAMP_X1, y, z], { width: 0.5, alpha: 0.55 });
    }
    for (const rx of [RAMP_X0, RAMP_X1]) {
      const p0 = [rx, 0, RAMP_Z1];
      const p1 = [rx, 0, RAMP_Z0];
      const p2 = [rx, DECK_Y, RAMP_Z0];
      d.tri(p0, p1, p2, paper);
      d.outline([p0, p1, p2], { width: 0.85 });
      d.line([rx, 1.0, RAMP_Z1], [rx, DECK_Y + 1.0, RAMP_Z0], { width: 0.8 });
      d.line([rx, 0, RAMP_Z1], [rx, 1.0, RAMP_Z1], { width: 0.8 });
      // Square end-post plinth at base of ramp handrail
      d.box({ at: [rx, 0, RAMP_Z1], size: [0.2, 0.12, 0.2], fill: copingFill }, { width: 0.6 });
    }

    // Minimalist safety railing with vertical balusters on upper deck (y = DECK_Y + 1.0)
    const ry = DECK_Y + 1.0;
    const railSegs = [
      [[-8.5, ry, -20.0], [RAMP_X0, ry, -20.0]],
      [[RAMP_X1, ry, -20.0], [8.5, ry, -20.0]],
      [[-8.5, ry, -20.0], [-8.5, ry, -27.1]],
      [[8.5, ry, -20.0], [8.5, ry, -27.1]],
      [[-8.5, ry, -27.1], [8.5, ry, -27.1]],
    ];
    for (const [a, b] of railSegs) {
      d.line(a, b, { width: 0.85 });
      d.line([a[0], DECK_Y + 0.5, a[2]], [b[0], DECK_Y + 0.5, b[2]], { width: 0.5, alpha: 0.65 });
    }
    for (const [px, pz] of [[-8.5, -20.0], [-6.2, -20.0], [-3.9, -20.0], [RAMP_X0, -20.0], [RAMP_X1, -20.0], [3.9, -20.0], [6.2, -20.0], [8.5, -20.0], [-8.5, -23.5], [8.5, -23.5], [-8.5, -27.1], [-4.2, -27.1], [0, -27.1], [4.2, -27.1], [8.5, -27.1]]) {
      d.line([px, DECK_Y, pz], [px, ry, pz], { width: 0.72 });
    }

    // Slatted Sun Pergola with square column base plates
    const py = DECK_Y + 2.85;
    for (const [px, pz] of [[-7.4, -26.2], [-2.8, -26.2], [-7.4, -22.2], [-2.8, -22.2]]) {
      d.box({ at: [px, DECK_Y, pz], size: [0.24, 0.1, 0.24], fill: copingFill }, { width: 0.6 });
      d.tube([px, DECK_Y + 0.1, pz], 0.055, [px, py, pz], 0.055, { fill: paper }, { width: 0.8 });
    }
    d.quad([-7.6, py, -26.4], [-2.6, py, -26.4], [-2.6, py, -22.0], [-7.6, py, -22.0], surface(look, "shade", PALETTE.yellow));
    d.outline([[-7.6, py, -26.4], [-2.6, py, -26.4], [-2.6, py, -22.0], [-7.6, py, -22.0]], { width: 0.85 });
    for (let sx = -7.0; sx <= -3.2; sx += 0.75) {
      d.line([sx, py - 0.03, -26.4], [sx, py - 0.03, -22.0], { width: 0.55, alpha: 0.65 });
    }

    // Corner terracotta potted plants on the terrace
    drawPottedPlant(d, 7.6, DECK_Y, -20.8, 1.15);
    drawPottedPlant(d, -7.6, DECK_Y, -20.8, 1.15);

    // Slatted wooden bench under pergola
    drawSlattedBench(d, -5.2, DECK_Y, -24.2, 0, 2.2);

    // Accurate Tripod Observation Telescope overlooking Paper Town
    drawTelescope(d, 3.6, DECK_Y, -20.55);
  },
};
