// MODEL 4: Coastal Cloth Wind Turbine & Timber Salvage Jib Crane (with animated rotor & hanging crate!)

import { TAU, mat4Multiply, mat4TRS } from "../../../video/gfx/math.js";
import { MATERIALS, SURFACES } from "./layout.js";
import { addRopeLashing } from "./deck.js";

export function addBeveledSlattedCrate(builder, baseCenter, rotY, size, rng) {
  const [w, h, d] = size;
  const baseM = mat4TRS([baseCenter[0], baseCenter[1] + h * 0.5, baseCenter[2]], [0, rotY, 0]);
  const tint = [0.92 + (rng() - 0.5) * 0.07, 0.84 + (rng() - 0.5) * 0.05, 0.70, 0.92];
  const px = w * 0.43;
  const pz = d * 0.43;
  for (const sx of [-px, px]) {
    for (const sz of [-pz, pz]) {
      builder.addBeveledBox([0.052, h, 0.052], 0.005, mat4Multiply(baseM, mat4TRS([sx, 0, sz])), [0.74, 0.64, 0.50, 0.76], MATERIALS.crate);
    }
  }
  const slatH = h * 0.24;
  for (const sy of [-h * 0.34, 0, h * 0.34]) {
    builder.addBeveledBox([w, slatH, 0.032], 0.004, mat4Multiply(baseM, mat4TRS([0, sy, d * 0.48])), tint, MATERIALS.crate);
    builder.addBeveledBox([w, slatH, 0.032], 0.004, mat4Multiply(baseM, mat4TRS([0, sy, -d * 0.48])), tint, MATERIALS.crate);
    builder.addBeveledBox([0.032, slatH, Math.max(0.05, d - 0.068)], 0.004, mat4Multiply(baseM, mat4TRS([w * 0.48, sy, 0])), tint, MATERIALS.crate);
    builder.addBeveledBox([0.032, slatH, Math.max(0.05, d - 0.068)], 0.004, mat4Multiply(baseM, mat4TRS([-w * 0.48, sy, 0])), tint, MATERIALS.crate);
  }
  // Top lid planks + bottom floor board (cleanly recessed inside corner posts)
  builder.addBeveledBox([w * 0.92, 0.028, d * 0.92], 0.004, mat4Multiply(baseM, mat4TRS([0, -h * 0.46, 0])), [0.64, 0.54, 0.42, 0.66], MATERIALS.crate);
  builder.addBeveledBox([w * 0.96, 0.026, d * 0.96], 0.005, mat4Multiply(baseM, mat4TRS([0, h * 0.487, 0])), [0.88, 0.80, 0.66, 0.94], MATERIALS.crate);
}

export function buildMachineryModel({ outpost, rotor, hoistCrate, rng }) {
  const { LOWER_DECK_Y, UPPER_DECK_Y } = SURFACES;

  // 1. Coastal Cloth Wind Turbine anchored cleanly OUTSIDE arch back-left corner
  const mastHub = [-2.52, 5.75, -1.05];
  outpost.addTube([{ pos: [-2.68, UPPER_DECK_Y, -1.22], radius: 0.072 }, { pos: mastHub, radius: 0.042 }], 8, [0.76, 0.68, 0.56, 0.94], MATERIALS.salt);
  outpost.addTube([{ pos: [-2.68, UPPER_DECK_Y, -1.78], radius: 0.044 }, { pos: [-2.52, 4.45, -1.08], radius: 0.030 }], 6, [0.74, 0.66, 0.54, 0.90], MATERIALS.salt);
  outpost.addTube([{ pos: [-2.78, UPPER_DECK_Y, -0.48], radius: 0.044 }, { pos: [-2.52, 4.45, -1.02], radius: 0.030 }], 6, [0.74, 0.66, 0.54, 0.90], MATERIALS.salt);
  addRopeLashing(outpost, [-2.52, 4.45, -1.05], 0.068, 0.10);

  // Lathe-turned turbine nacelle housing + terracotta rudder vane
  outpost.addLathe(
    [{ r: 0.001, y: -0.28 }, { r: 0.082, y: -0.26 }, { r: 0.115, y: 0.0 }, { r: 0.105, y: 0.24 }, { r: 0.001, y: 0.28 }],
    14,
    mat4TRS([-2.52, 5.75, -1.18], [Math.PI / 2, 0, 0]),
    [0.34, 0.44, 0.48, 0.94],
    MATERIALS.metal
  );
  outpost.addBeveledBox([0.024, 0.36, 0.52], 0.004, mat4TRS([-2.52, 5.82, -1.65]), [0.88, 0.46, 0.24, 0.96], MATERIALS.clay);

  // 4-Blade Cloth Sail Rotor (centered at local origin for smooth spin!)
  rotor.addLathe(
    [{ r: 0.001, y: -0.10 }, { r: 0.095, y: -0.08 }, { r: 0.095, y: 0.06 }, { r: 0.045, y: 0.12 }, { r: 0.001, y: 0.13 }],
    14,
    mat4TRS([0, 0, 0], [Math.PI / 2, 0, 0]),
    [0.28, 0.32, 0.36, 0.96],
    MATERIALS.metal
  );
  for (let b = 0; b < 4; b++) {
    const a = (b / 4) * TAU;
    const ca = Math.cos(a), sa = Math.sin(a), rx = -sa, ry = ca;
    rotor.addTube([{ pos: [0, 0, 0], radius: 0.024 }, { pos: [ca * 1.44, sa * 1.44, 0], radius: 0.014 }], 6, [0.78, 0.66, 0.46, 0.96], MATERIALS.crate);
    rotor.addBillowingCloth(
      [ca * 0.24, sa * 0.24, 0.02],
      [ca * 1.38, sa * 1.38, 0.02],
      [ca * 1.32 + rx * 0.34, sa * 1.32 + ry * 0.34, -0.08],
      [ca * 0.28 + rx * 0.18, sa * 0.28 + ry * 0.18, -0.05],
      6, 4, 0.0, [0, 0, 0.06], [1.0, 0.96, 0.88, 0.98], { ...MATERIALS.canvas, wind: 0.25 }
    );
  }

  // 2. Wooden Salvage Jib Crane + Grooved Pulley Wheel + Suspended Animated Slatted Cargo Crate
  const cranePivot = [-2.42, LOWER_DECK_Y, 1.28];
  const craneTip = [-2.96, 2.98, 1.88];
  outpost.addTube([{ pos: cranePivot, radius: 0.072 }, { pos: [-2.42, 1.92, 1.28], radius: 0.062 }], 8, [0.76, 0.68, 0.54, 0.94], MATERIALS.salt);
  outpost.addTube([{ pos: [-2.42, 1.15, 1.28], radius: 0.056 }, { pos: craneTip, radius: 0.036 }], 8, [0.78, 0.70, 0.56, 0.94], MATERIALS.salt);
  outpost.addTube([{ pos: [-2.42, 1.92, 1.28], radius: 0.016 }, { pos: craneTip, radius: 0.016 }], 5, [0.82, 0.72, 0.50, 0.94], MATERIALS.rope);
  outpost.addLathe(
    [{ r: 0.115, y: -0.026 }, { r: 0.086, y: 0.0 }, { r: 0.115, y: 0.026 }],
    14,
    mat4TRS(craneTip, [0, 0.6, Math.PI / 2]),
    [0.24, 0.26, 0.28, 0.95],
    MATERIALS.metal
  );

  // Suspended swinging cargo crate (origin at pulley pivot)
  hoistCrate.addTube([{ pos: [0, 0, 0], radius: 0.015 }, { pos: [0, -1.56, 0], radius: 0.015 }], 6, [0.86, 0.74, 0.50, 0.96], MATERIALS.rope);
  addBeveledSlattedCrate(hoistCrate, [0, -2.08, 0], 0.35, [0.62, 0.52, 0.58], rng);

  return { mastHub, craneTip };
}
