// MODEL 3: Cozy Cabin Interior — 3-Tier Beveled Oak Bookshelf, 16 Colorful Leaning Books,
// Lathe-Turned Ceramic Vase & Amber Jar, Work Desk, Maritime Bottles & Open Ledger!

import { mat4TRS } from "../../../video/gfx/math.js";
import { MATERIALS, SURFACES } from "./layout.js";

export function buildInteriorModel({ outpost, registry }) {
  const { UPPER_DECK_Y, CABIN_ARCH } = SURFACES;
  const { cx, fz } = CABIN_ARCH;
  const rwX = cx + 0.83;

  // 1. Handcrafted 3-Tier Beveled Oak Bookshelf (tucked strictly inside the curved Quonset arch!)
  const shelfX = cx + 0.78;
  const shelfZ = fz - 0.44;
  const caseW = 0.62;
  const caseH = 1.28;
  outpost.addBeveledBox([caseW, caseH, 0.036], 0.005, mat4TRS([shelfX, UPPER_DECK_Y + caseH * 0.5, shelfZ - 0.13]), [0.42, 0.30, 0.20, 0.66], MATERIALS.crate);
  for (const sx of [-caseW * 0.5 + 0.018, caseW * 0.5 - 0.018]) {
    outpost.addBeveledBox([0.036, caseH, 0.24], 0.005, mat4TRS([shelfX + sx, UPPER_DECK_Y + caseH * 0.5, shelfZ]), [0.64, 0.48, 0.30, 0.84], MATERIALS.crate);
  }
  // Top crown cap board
  outpost.addBeveledBox([caseW, 0.028, 0.24], 0.005, mat4TRS([shelfX, UPPER_DECK_Y + caseH - 0.014, shelfZ]), [0.68, 0.50, 0.32, 0.86], MATERIALS.crate);

  const bookPalette = [
    [0.86, 0.30, 0.22, 0.96],
    [0.95, 0.76, 0.28, 0.96],
    [0.22, 0.54, 0.76, 0.96],
    [0.36, 0.68, 0.44, 0.96],
    [0.95, 0.91, 0.82, 0.96],
    [0.78, 0.46, 0.26, 0.96],
    [0.24, 0.70, 0.68, 0.96],
  ];
  const shelfYs = [UPPER_DECK_Y + 0.68, UPPER_DECK_Y + 0.91, UPPER_DECK_Y + 1.12];
  for (let row = 0; row < shelfYs.length; row++) {
    const sy = shelfYs[row];
    outpost.addBeveledBox([caseW - 0.04, 0.028, 0.24], 0.004, mat4TRS([shelfX, sy, shelfZ]), [0.70, 0.52, 0.34, 0.86], MATERIALS.crate);
    if (row < 2) {
      let bx = shelfX - caseW * 0.5 + 0.05;
      for (let b = 0; b < 8; b++) {
        const bw = 0.040 + (b % 3) * 0.010;
        const bh = 0.140 + ((b * 7 + row * 3) % 4) * 0.014;
        const bCol = bookPalette[(b + row * 4) % bookPalette.length];
        const lean = b === 7 ? -0.16 : (b % 5 === 0 ? 0.05 : 0);
        outpost.addBeveledBox([bw, bh, 0.145], 0.004, mat4TRS([bx + bw * 0.5, sy + 0.014 + bh * 0.5, shelfZ + 0.02], [0, 0, lean]), bCol, MATERIALS.clay);
        bx += bw + 0.014;
        if (bx > shelfX + caseW * 0.5 - 0.10) break;
      }
    } else {
      // Top shelf: Lathe-turned glazed turquoise ceramic vase + amber apothecary jar + framed sea chart!
      outpost.addLathe(
        [
          { r: 0.001, y: 0.0 }, { r: 0.038, y: 0.0 }, { r: 0.050, y: 0.044 },
          { r: 0.044, y: 0.084 }, { r: 0.024, y: 0.106 }, { r: 0.031, y: 0.126 }, { r: 0.020, y: 0.126 },
        ],
        14,
        mat4TRS([shelfX - 0.14, sy + 0.014, shelfZ + 0.02]),
        [0.24, 0.74, 0.70, 0.98],
        MATERIALS.ceramicGlaze
      );
      outpost.addLathe(
        [
          { r: 0.001, y: 0.0 }, { r: 0.035, y: 0.0 }, { r: 0.038, y: 0.078 },
          { r: 0.022, y: 0.096 }, { r: 0.026, y: 0.114 }, { r: 0.018, y: 0.114 },
        ],
        14,
        mat4TRS([shelfX + 0.01, sy + 0.014, shelfZ + 0.02]),
        [0.94, 0.62, 0.24, 0.98],
        MATERIALS.ceramicGlaze
      );
      outpost.addBeveledBox([0.12, 0.12, 0.020], 0.004, mat4TRS([shelfX + 0.15, sy + 0.075, shelfZ - 0.02], [0, -0.18, 0]), [0.95, 0.90, 0.78, 0.96], MATERIALS.crate);
    }
  }
  registry.register({
    id: "interior-bookshelf",
    groupId: "interior",
    surfaceY: UPPER_DECK_Y,
    minX: shelfX - caseW * 0.5, maxX: shelfX + caseW * 0.5,
    minY: UPPER_DECK_Y, maxY: UPPER_DECK_Y + caseH,
    minZ: shelfZ - 0.15, maxZ: shelfZ + 0.12,
    insideArch: true,
  });

  // 2. Interior Workshop Desk + Wall Shelf + Lathe Sea-Glass Bottles (grounded cleanly on UPPER_DECK_Y)
  const deskZ = fz - 1.15;
  const deskH = 0.72;
  outpost.addBeveledBox([1.36, 0.055, 0.52], 0.008, mat4TRS([cx, UPPER_DECK_Y + deskH, deskZ]), [0.68, 0.52, 0.34, 0.76], MATERIALS.crate);
  for (const lx of [-0.62, 0.62]) {
    for (const lz of [-0.21, 0.21]) {
      outpost.addBeveledBox([0.055, deskH, 0.055], 0.005, mat4TRS([cx + lx, UPPER_DECK_Y + deskH * 0.5, deskZ + lz]), [0.58, 0.44, 0.28, 0.70], MATERIALS.crate);
    }
  }
  // Open sea logbook + brass compass on the desk
  outpost.addBeveledBox([0.24, 0.022, 0.18], 0.003, mat4TRS([cx - 0.12, UPPER_DECK_Y + deskH + 0.039, deskZ + 0.04], [0, 0.18, 0]), [0.94, 0.90, 0.80, 0.95], MATERIALS.canvas);
  outpost.addCylinder(0.038, 0.042, 0.022, 12, mat4TRS([cx + 0.24, UPPER_DECK_Y + deskH + 0.039, deskZ + 0.02]), [0.78, 0.62, 0.26, 0.96], MATERIALS.brass);

  registry.register({
    id: "interior-desk",
    groupId: "interior",
    surfaceY: UPPER_DECK_Y,
    minX: cx - 0.68, maxX: cx + 0.68,
    minY: UPPER_DECK_Y, maxY: UPPER_DECK_Y + deskH + 0.06,
    minZ: deskZ - 0.26, maxZ: deskZ + 0.26,
    insideArch: true,
  });

  // Back wall shelf + lathe sea-glass bottles
  const wallShelfY = UPPER_DECK_Y + 1.14;
  outpost.addBeveledBox([1.08, 0.038, 0.24], 0.005, mat4TRS([cx, wallShelfY, deskZ - 0.16]), [0.64, 0.48, 0.32, 0.72], MATERIALS.crate);
  const bottleProfile = [
    { r: 0.001, y: 0.0 }, { r: 0.038, y: 0.0 }, { r: 0.042, y: 0.078 },
    { r: 0.016, y: 0.105 }, { r: 0.016, y: 0.142 }, { r: 0.020, y: 0.150 },
  ];
  outpost.addLathe(bottleProfile, 12, mat4TRS([cx - 0.22, wallShelfY + 0.019, deskZ - 0.14]), [0.34, 0.74, 0.70, 0.96], MATERIALS.glassFloat);
  outpost.addLathe(bottleProfile, 12, mat4TRS([cx + 0.18, wallShelfY + 0.019, deskZ - 0.14]), [0.90, 0.56, 0.24, 0.96], MATERIALS.glassFloat);
}
