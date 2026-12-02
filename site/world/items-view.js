// Drawing for simulation items: loose (from physics bodies), carried by residents, riding on
// the bus roof, pinned to the board, and held in the player's hand (first-person).

import { PALETTE, tint } from "./palette.js";
import { ITEM_KINDS } from "./sim/town.js";

export function itemName(kind, lang) {
  const k = ITEM_KINDS[kind];
  return k ? k.name[lang] || k.name.zh : kind;
}

// Draw one item at `pos` (its centre), turned by `yaw` about the vertical axis. `s` scales.
export function drawItem(d, kind, pos, yaw = 0, s = 1) {
  const paper = d.look.paper;
  const [x, y, z] = pos;
  const c = Math.cos(yaw);
  const sn = Math.sin(yaw);
  const at = (lx, ly, lz) => [x + (lx * c + lz * sn) * s, y + ly * s, z + (-lx * sn + lz * c) * s];
  switch (kind) {
    case "coffee":
      d.tube(at(0, -0.07, 0), 0.04 * s, at(0, 0.06, 0), 0.05 * s, { fill: paper }, { width: 0.5 });
      d.tube(at(0, -0.01, 0), 0.047 * s, at(0, 0.03, 0), 0.049 * s, { fill: PALETTE.orange }, { width: 0.4 });
      d.tube(at(0, 0.06, 0), 0.052 * s, at(0, 0.075, 0), 0.052 * s, { fill: tint(PALETTE.ink, 0.6, paper) }, { width: 0.4 });
      break;
    case "croissant":
      for (const [lx, r] of [[-0.06, 0.025], [-0.03, 0.035], [0, 0.04], [0.03, 0.035], [0.06, 0.025]]) {
        d.ball(at(lx, -Math.abs(lx) * 0.4, -Math.abs(lx) * 0.5), r * s, { fill: tint(PALETTE.orange, 0.75, PALETTE.yellow) }, { width: 0.4 });
      }
      break;
    case "breadBag":
      d.box({ at: at(0, -0.06, 0), size: [0.2 * s, 0.12 * s, 0.14 * s], yaw, fill: tint(PALETTE.yellow, 0.35, paper) }, { width: 0.5 });
      break;
    case "envelope":
      d.box({ at: at(0, -0.005, 0), size: [0.22 * s, 0.012 * s, 0.12 * s], yaw, fill: PALETTE.blue }, { width: 0.5 });
      d.stroke([at(-0.11, 0.008, -0.06), at(0, 0.008, 0.01), at(0.11, 0.008, -0.06)], { width: 0.4 });
      break;
    case "keys":
      d.stroke(d.ringPoints(at(0, 0, 0), 0.025 * s, [1, 0, 0], [0, 0, 1], 12), { width: 0.6 });
      d.box({ at: at(0.05, -0.005, 0), size: [0.06 * s, 0.01 * s, 0.018 * s], yaw, fill: PALETTE.yellow }, { width: 0.4 });
      d.box({ at: at(0.035, -0.005, 0.03), size: [0.05 * s, 0.01 * s, 0.016 * s], yaw: yaw + 0.6, fill: tint(PALETTE.ink, 0.3, paper) }, { width: 0.4 });
      break;
    case "pencil":
      d.tube(at(-0.09, 0, 0), 0.007 * s, at(0.07, 0, 0), 0.007 * s, { fill: PALETTE.yellow }, { width: 0.4 });
      d.tube(at(0.07, 0, 0), 0.007 * s, at(0.09, 0, 0), 0.001 * s, { fill: tint(PALETTE.orange, 0.4, paper) }, { width: 0.35 });
      break;
    case "beret":
      d.tube(at(0, -0.02, 0), 0.13 * s, at(0, 0.02, 0), 0.12 * s, { fill: tint(PALETTE.terracotta, 0.9, PALETTE.ink) }, { width: 0.5 });
      d.ball(at(0, 0.035, 0), 0.015 * s, { fill: PALETTE.ink }, { width: 0.3 });
      break;
    case "receipt":
      d.box({ at: at(0, -0.002, 0), size: [0.12 * s, 0.004 * s, 0.08 * s], yaw, fill: paper }, { width: 0.4 });
      break;
    case "crate":
    case "bigCrate":
    case "shard":
      // Drawn as oriented boxes by the frame (they tumble); see client/frame.js.
      break;
    case "waterBalloon":
      d.ball(at(0, 0, 0), 0.08 * s, { fill: tint(PALETTE.blue, 0.7, paper) }, { width: 0.5 });
      break;
    default:
      d.box({ at: at(0, -0.05, 0), size: [0.1 * s, 0.1 * s, 0.1 * s], yaw, fill: paper }, { width: 0.5 });
  }
}

// Yaw from a body quaternion (rotation about +y only is enough for small props on the ground).
export function yawOfQuat(qx, qy, qz, qw) {
  return Math.atan2(2 * (qw * qy + qx * qz), 1 - 2 * (qy * qy + qx * qx));
}
