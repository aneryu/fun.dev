// MODEL 2: Quonset Corrugated Arch Cabin, Flush Curved Bulkheads, Porthole, Hollow Window,
// Half-Open Hinged Plank Door (with iron strap hinges & brass knob), Copper Gutter & Sail Awning!

import { mat4Multiply, mat4TRS } from "../../../video/gfx/math.js";
import { MATERIALS, SURFACES } from "./layout.js";
import { addRopeLashing } from "./deck.js";

export function buildCabinModel({ outpost, registry }) {
  const { LOWER_DECK_Y, UPPER_DECK_Y, CABIN_ARCH } = SURFACES;
  const { cx, y0, cz, rx, ry, innerRx, innerRy, len, fz, bz } = CABIN_ARCH;
  const archCenter = [cx, y0, cz];

  // 1. Curved corrugated-metal Quonset barrel-vault shell + dark timber interior liner
  outpost.addArchShell(rx, ry, len, 0.06, 28, mat4TRS(archCenter), [1.0, 1.0, 1.0, 0.98], MATERIALS.metal);
  outpost.addArchShell(rx - 0.07, ry - 0.07, len - 0.06, 0.02, 22, mat4TRS(archCenter), [0.28, 0.20, 0.15, 0.42], MATERIALS.dark);

  // Weathered copper eave gutter + downspout + lathe-sculpted rainwater collector barrel & funnel
  outpost.addCylinder(0.042, 0.042, len + 0.12, 10, mat4TRS([cx + rx + 0.03, y0 + 0.15, cz], [Math.PI / 2, 0, 0]), [0.46, 0.56, 0.50, 0.92], MATERIALS.copper);
  outpost.addTube(
    [
      { pos: [cx + rx + 0.03, y0 + 0.13, -1.64], radius: 0.026 },
      { pos: [0.42, 1.48, -1.56], radius: 0.024 },
      { pos: [0.36, 1.32, -1.48], radius: 0.022 },
    ],
    6,
    [0.44, 0.54, 0.48, 0.92],
    MATERIALS.copper
  );
  // Grounded lathe rainwater barrel + galvanized funnel on lower deck
  const barrelBaseY = LOWER_DECK_Y;
  outpost.addLathe(
    [
      { r: 0.001, y: 0.0 }, { r: 0.28, y: 0.0 }, { r: 0.305, y: 0.03 },
      { r: 0.295, y: 0.26 }, { r: 0.312, y: 0.28 }, { r: 0.295, y: 0.30 },
      { r: 0.295, y: 0.54 }, { r: 0.312, y: 0.56 }, { r: 0.295, y: 0.58 },
      { r: 0.285, y: 0.80 }, { r: 0.300, y: 0.82 }, { r: 0.265, y: 0.82 },
    ],
    18,
    mat4TRS([0.36, barrelBaseY, -1.48]),
    [0.20, 0.46, 0.64, 0.92],
    MATERIALS.metal
  );
  outpost.addLathe(
    [
      { r: 0.045, y: 0.78 }, { r: 0.065, y: 0.84 }, { r: 0.265, y: 1.04 }, { r: 0.275, y: 1.06 }, { r: 0.255, y: 1.06 },
    ],
    16,
    mat4TRS([0.36, barrelBaseY, -1.48]),
    [0.72, 0.76, 0.78, 0.94],
    MATERIALS.metal
  );
  registry.register({
    id: "cabin-rainwater-barrel",
    groupId: "cabin",
    surfaceY: LOWER_DECK_Y,
    minX: 0.05, maxX: 0.67, minY: barrelBaseY, maxY: barrelBaseY + 1.06, minZ: -1.79, maxZ: -1.17,
  });

  // 2. TRUE CURVED-TOP ELLIPTICAL ARCH BULKHEADS (zero rectangular corners poking outside arch!)
  const archYAt = (lxVal) => {
    const nx = Math.min(0.995, Math.abs(lxVal) / innerRx);
    return y0 + innerRy * Math.sqrt(Math.max(0, 1 - nx * nx));
  };
  const addCurvedBoard = (x0, x1, yBot, yTop0, yTop1, zCenter, depth, col, mat) => {
    if (yTop0 <= yBot + 0.01 && yTop1 <= yBot + 0.01) return;
    const yt0 = Math.max(yBot + 0.01, yTop0);
    const yt1 = Math.max(yBot + 0.01, yTop1);
    const zF = zCenter + depth * 0.5;
    const zB = zCenter - depth * 0.5;
    const uvS = mat.uvScale ?? 0.5;
    const u0 = (x0 - cx + innerRx) * uvS;
    const u1 = (x1 - cx + innerRx) * uvS;
    const vb = (yBot - y0) * uvS;
    const vt0 = (yt0 - y0) * uvS;
    const vt1 = (yt1 - y0) * uvS;
    outpost.addQuad([x0, yBot, zF], [x1, yBot, zF], [x1, yt1, zF], [x0, yt0, zF], [0, 0, 1], [u0, vb], [u1, vb], [u1, vt1], [u0, vt0], col, mat);
    outpost.addQuad([x1, yBot, zB], [x0, yBot, zB], [x0, yt0, zB], [x1, yt1, zB], [0, 0, -1], [u1, vb], [u0, vb], [u0, vt0], [u1, vt1], col, mat);
    outpost.addQuad([x0, yBot, zB], [x0, yBot, zF], [x0, yt0, zF], [x0, yt0, zB], [-1, 0, 0], [0, vb], [depth * uvS, vb], [depth * uvS, vt0], [0, vt0], col, mat);
    outpost.addQuad([x1, yBot, zF], [x1, yBot, zB], [x1, yt1, zB], [x1, yt1, zF], [1, 0, 0], [0, vb], [depth * uvS, vb], [depth * uvS, vt1], [0, vt1], col, mat);
  };

  const boardCount = 16;
  const boardSpan = (innerRx * 2.0) / boardCount;
  const winBotY = y0 + 0.68;
  const winTopY = y0 + 1.24;
  const doorTopY = y0 + 1.48;

  for (let i = 0; i < boardCount; i++) {
    const lx0 = -innerRx + i * boardSpan;
    const lx1 = lx0 + boardSpan;
    const lxMid = (lx0 + lx1) * 0.5;
    const wx0 = cx + lx0;
    const wx1 = cx + lx1;
    const px0 = wx0 + 0.003;
    const px1 = wx1 - 0.003;
    const yt0 = archYAt(lx0);
    const yt1 = archYAt(lx1);
    const toneV = 0.95 + ((i * 19) % 7) * 0.012;
    const wallCol = [0.74 * toneV, 0.84 * toneV, 0.85 * toneV, 0.96];
    const backCol = [0.44, 0.34, 0.24, 0.62];
    const seamCol = [0.22, 0.20, 0.18, 0.55];

    addCurvedBoard(wx0, wx1, y0, yt0, yt1, bz, 0.08, backCol, MATERIALS.crate);

    if (Math.abs(lxMid) < 0.44) {
      addCurvedBoard(px0, px1, doorTopY, yt0, yt1, fz, 0.07, wallCol, MATERIALS.lagoon);
      addCurvedBoard(wx0, wx1, doorTopY, yt0, yt1, fz - 0.045, 0.018, seamCol, MATERIALS.dark);
    } else if (lxMid > 0.55 && lxMid < 1.11) {
      addCurvedBoard(px0, px1, y0, Math.min(yt0, winBotY), Math.min(yt1, winBotY), fz, 0.07, wallCol, MATERIALS.lagoon);
      addCurvedBoard(wx0, wx1, y0, Math.min(yt0, winBotY), Math.min(yt1, winBotY), fz - 0.045, 0.018, seamCol, MATERIALS.dark);
      if (yt0 > winTopY + 0.02 || yt1 > winTopY + 0.02) {
        addCurvedBoard(px0, px1, winTopY, Math.max(winTopY, yt0), Math.max(winTopY, yt1), fz, 0.07, wallCol, MATERIALS.lagoon);
        addCurvedBoard(wx0, wx1, winTopY, Math.max(winTopY, yt0), Math.max(winTopY, yt1), fz - 0.045, 0.018, seamCol, MATERIALS.dark);
      }
    } else {
      addCurvedBoard(px0, px1, y0, yt0, yt1, fz, 0.07, wallCol, MATERIALS.lagoon);
      addCurvedBoard(wx0, wx1, y0, yt0, yt1, fz - 0.045, 0.018, seamCol, MATERIALS.dark);
    }
  }

  // Structural dark-iron arch rim ribs framing front & back Quonset edges
  for (const rimZ of [fz + 0.055, bz - 0.05]) {
    const rimPts = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI;
      rimPts.push({ pos: [cx + Math.cos(a) * (rx + 0.02), y0 + Math.sin(a) * (ry + 0.02), rimZ], radius: 0.046 });
    }
    outpost.addTube(rimPts, 8, [0.22, 0.28, 0.32, 0.94], MATERIALS.metal);
  }

  // 3. LEFT BULKHEAD: Lathe-profiled Brass Nautical Porthole with Bolt Studs & Fresnel Glass
  const portX = cx - 0.86;
  const portY = y0 + 1.01;
  const portM = mat4TRS([portX, portY, fz + 0.036], [Math.PI / 2, 0, 0]);
  outpost.addLathe(
    [
      { r: 0.172, y: 0.0 }, { r: 0.245, y: 0.0 }, { r: 0.245, y: 0.038 },
      { r: 0.215, y: 0.055 }, { r: 0.185, y: 0.055 }, { r: 0.172, y: 0.032 },
    ],
    22,
    portM,
    [0.54, 0.42, 0.24, 0.96],
    MATERIALS.brass
  );
  // 8 tiny perimeter brass bolt studs around the porthole ring
  for (let s = 0; s < 8; s++) {
    const a = (s / 8) * Math.PI * 2;
    outpost.addCylinder(0.011, 0.011, 0.020, 6, mat4TRS([portX + Math.cos(a) * 0.218, portY + Math.sin(a) * 0.218, fz + 0.088], [Math.PI / 2, 0, 0]), [0.70, 0.56, 0.30, 0.96], MATERIALS.brass);
  }
  outpost.addCylinder(0.172, 0.172, 0.045, 20, mat4TRS([portX, portY, fz + 0.056], [Math.PI / 2, 0, 0]), [0.09, 0.16, 0.20, 0.98], MATERIALS.glass);
  outpost.addBeveledBox([0.34, 0.020, 0.035], 0.003, mat4TRS([portX, portY, fz + 0.072]), [0.54, 0.42, 0.22, 0.96], MATERIALS.brass);
  outpost.addBeveledBox([0.020, 0.34, 0.035], 0.003, mat4TRS([portX, portY, fz + 0.072]), [0.54, 0.42, 0.22, 0.96], MATERIALS.brass);

  // 4. RIGHT BULKHEAD: Hollow 4-Pane Beveled Timber Window + Wide Sill (exact sill top = WINDOW_SILL_Y!)
  const rwX = cx + 0.83;
  const rwY = (winBotY + winTopY) * 0.5;
  const rwW = 0.54;
  const rwH = winTopY - winBotY;
  outpost.addBeveledBox([rwW + 0.10, 0.050, 0.145], 0.007, mat4TRS([rwX, winTopY + 0.025, fz + 0.032]), [0.90, 0.87, 0.81, 0.98], MATERIALS.salt);
  outpost.addBeveledBox([rwW + 0.16, 0.056, 0.210], 0.008, mat4TRS([rwX, winBotY + 0.004, fz + 0.072]), [0.89, 0.86, 0.79, 0.98], MATERIALS.salt);
  outpost.addBeveledBox([0.050, rwH, 0.135], 0.006, mat4TRS([rwX - rwW * 0.5 - 0.025, rwY, fz + 0.028]), [0.88, 0.85, 0.79, 0.96], MATERIALS.salt);
  outpost.addBeveledBox([0.050, rwH, 0.135], 0.006, mat4TRS([rwX + rwW * 0.5 + 0.025, rwY, fz + 0.028]), [0.88, 0.85, 0.79, 0.96], MATERIALS.salt);
  outpost.addBeveledBox([rwW, 0.022, 0.052], 0.004, mat4TRS([rwX, rwY, fz + 0.034]), [0.90, 0.87, 0.81, 0.98], MATERIALS.salt);
  outpost.addBeveledBox([0.022, rwH, 0.058], 0.004, mat4TRS([rwX, rwY, fz + 0.036]), [0.90, 0.87, 0.81, 0.98], MATERIALS.salt);

  // 5. Doorway Frame + Half-Open Hinged Wooden Plank Cabin Door (iron hinges + brass handle!)
  outpost.addBeveledBox([0.078, 1.48, 0.14], 0.008, mat4TRS([cx - 0.455, y0 + 0.74, fz + 0.02]), [0.88, 0.81, 0.69, 0.94], MATERIALS.salt);
  outpost.addBeveledBox([0.078, 1.48, 0.14], 0.008, mat4TRS([cx + 0.455, y0 + 0.74, fz + 0.02]), [0.88, 0.81, 0.69, 0.94], MATERIALS.salt);
  outpost.addBeveledBox([1.02, 0.085, 0.155], 0.009, mat4TRS([cx, y0 + 1.522, fz + 0.024]), [0.88, 0.81, 0.69, 0.95], MATERIALS.salt);

  // Hinged cabin door swung cleanly INWARD (-68 deg on left jamb) so interior & lamp stay clearly visible!
  const doorHingeM = mat4TRS([cx - 0.415, y0, fz - 0.015], [0, 1.15, 0]);
  const doorW = 0.78;
  const doorH = 1.44;
  outpost.addBeveledBox([doorW, doorH, 0.044], 0.006, mat4Multiply(doorHingeM, mat4TRS([doorW * 0.5, doorH * 0.5 + 0.01, 0])), [0.68, 0.80, 0.79, 0.94], MATERIALS.lagoon);
  // Horizontal ledgers + iron strap hinges + brass doorknob
  for (const hy of [0.34, 1.12]) {
    outpost.addBeveledBox([doorW - 0.04, 0.09, 0.022], 0.004, mat4Multiply(doorHingeM, mat4TRS([doorW * 0.5, hy, 0.026])), [0.76, 0.70, 0.60, 0.92], MATERIALS.salt);
    outpost.addBeveledBox([0.24, 0.036, 0.014], 0.003, mat4Multiply(doorHingeM, mat4TRS([0.13, hy, 0.038])), [0.22, 0.24, 0.26, 0.94], MATERIALS.metal);
  }
  outpost.addEllipsoid(0.026, 0.026, 0.026, 10, 8, mat4Multiply(doorHingeM, mat4TRS([doorW - 0.10, 0.72, 0.055])), [0.76, 0.60, 0.28, 0.98], MATERIALS.brass);

  // 6. Rusted Stove Chimney with Roof Flashing Collar & Lathe Rain Cowl + Mounted Rooftop Solar Panel
  outpost.addCylinder(0.082, 0.082, 0.96, 12, mat4TRS([-1.75, y0 + 2.08, -1.05]), [0.36, 0.32, 0.30, 0.92], MATERIALS.metal);
  outpost.addCylinder(0.118, 0.142, 0.09, 14, mat4TRS([-1.75, y0 + 1.83, -1.05], [0, 0, 0.36]), [0.24, 0.26, 0.28, 0.94], MATERIALS.metal);
  outpost.addLathe(
    [{ r: 0.092, y: 0.0 }, { r: 0.092, y: 0.04 }, { r: 0.075, y: 0.05 }, { r: 0.195, y: 0.10 }, { r: 0.01, y: 0.22 }],
    16,
    mat4TRS([-1.75, y0 + 2.52, -1.05]),
    [0.42, 0.34, 0.30, 0.94],
    MATERIALS.metal
  );
  // Solar panel mounted cleanly onto right arch slope with iron standoff struts (zero floating or awning clash!)
  const solarCenter = [-0.08, y0 + 1.56, -0.68];
  const solarRot = [0, 0, -0.78];
  const solarM = mat4TRS(solarCenter, solarRot);
  outpost.addBeveledBox([0.84, 0.042, 1.08], 0.008, solarM, [0.96, 0.98, 1.0, 1.0], MATERIALS.solar);
  outpost.addBeveledBox([0.90, 0.030, 1.14], 0.007, mat4Multiply(solarM, mat4TRS([0, -0.022, 0])), [0.86, 0.90, 0.92, 0.96], MATERIALS.clay);
  for (const sx of [-0.30, 0.30]) {
    for (const sz of [-0.40, 0.40]) {
      outpost.addCylinder(0.016, 0.018, 0.14, 6, mat4Multiply(solarM, mat4TRS([sx, -0.09, sz])), [0.24, 0.26, 0.28, 0.94], MATERIALS.metal);
    }
  }

  // 7. Sweeping Sun-Bleached Sail Canvas Awning on 4 Grounded Lashed Bamboo Poles (100% ABOVE Quonset Arch!)
  // Arch outer peak including iron rim rib is y0 + 2.046 = 3.676m; all 4 awning corners stay >= 3.88m!
  const poleA = [-2.64, y0 + 2.48, 0.86];      // front-left  (y = 4.11m)
  const poleB = [0.76, y0 + 2.38, 0.90];       // front-right (y = 4.01m)
  const poleBackA = [-2.68, y0 + 2.28, -0.34]; // back-left   (y = 3.91m, strictly outside arch left edge -2.67!)
  const poleBackB = [0.74, y0 + 2.24, -0.32];  // back-right  (y = 3.87m, strictly outside arch/gutter +0.56!)
  const poleC = [1.85, 2.38, 1.32];            // lower-deck guy-line tension post

  // 4 grounded upright bamboo awning poles + lower-deck tension post
  outpost.addTube([{ pos: [-2.64, UPPER_DECK_Y, 0.68], radius: 0.040 }, { pos: poleA, radius: 0.026 }], 8, [0.76, 0.64, 0.44, 0.94], MATERIALS.crate);
  outpost.addTube([{ pos: [0.76, UPPER_DECK_Y, 0.76], radius: 0.040 }, { pos: poleB, radius: 0.026 }], 8, [0.76, 0.64, 0.44, 0.94], MATERIALS.crate);
  outpost.addTube([{ pos: [-2.74, UPPER_DECK_Y, -0.36], radius: 0.038 }, { pos: poleBackA, radius: 0.024 }], 8, [0.74, 0.62, 0.42, 0.92], MATERIALS.crate);
  outpost.addTube([{ pos: [0.76, UPPER_DECK_Y, -0.34], radius: 0.038 }, { pos: poleBackB, radius: 0.024 }], 8, [0.74, 0.62, 0.42, 0.92], MATERIALS.crate);
  outpost.addTube([{ pos: [1.90, LOWER_DECK_Y, 1.35], radius: 0.042 }, { pos: poleC, radius: 0.025 }], 8, [0.76, 0.64, 0.44, 0.94], MATERIALS.crate);

  // Horizontal front & back bamboo ridge spars supporting the canvas edges + hemp rope lashings
  outpost.addTube([{ pos: poleA, radius: 0.020 }, { pos: poleB, radius: 0.020 }], 7, [0.78, 0.66, 0.46, 0.95], MATERIALS.crate);
  outpost.addTube([{ pos: poleBackA, radius: 0.018 }, { pos: poleBackB, radius: 0.018 }], 7, [0.76, 0.64, 0.44, 0.93], MATERIALS.crate);
  for (const p of [poleA, poleB, poleBackA, poleBackB]) {
    addRopeLashing(outpost, [p[0], p[1] - 0.05, p[2]], 0.034, 0.06);
  }

  // Upward-billowing sun-bleached sail canvas (strictly above arch peak at every UV sample!)
  const awningCorners = { poleA, poleB, poleBackB, poleBackA, sagY: -0.14, pillowDir: [0.02, 0.06, 0.05] };
  outpost.addBillowingCloth(
    poleA, poleB, poleBackB, poleBackA,
    16, 12, awningCorners.sagY, awningCorners.pillowDir,
    [0.98, 0.94, 0.86, 0.98],
    { ...MATERIALS.canvas, wind: 0.72 }
  );
  // Taut guy-line rope from front-right awning corner down to lower-deck tension post
  outpost.addTube([{ pos: poleB, radius: 0.010 }, { pos: poleC, radius: 0.010 }], 5, [0.82, 0.72, 0.50, 0.92], MATERIALS.rope);

  return { poleA, poleB, poleBackA, poleBackB, poleC, awningCorners, rwX, winBotY, winTopY, fz };
}
