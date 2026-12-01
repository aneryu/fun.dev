// MODEL 5: Leaning Mediterranean Olive Tree, Beveled Hydroponic Garden Beds,
// Lathe-Turned Terracotta & Glazed Ceramic Planters, Windowsill Herb Pots & Trailing Ivy!

import { TAU, lerp, mat4TRS, v3Cross, v3Normalize, v3Sub } from "../../../video/gfx/math.js";
import { MATERIALS, SURFACES, pushLeafCard } from "./layout.js";

// Rolled-rim lathe-sculpted planter pot (grounded at local y = 0, soil disc recessed slightly below rim)
function addLathePlanter(builder, basePos, topR, botR, height, col, mat, segs = 16) {
  const rimH = Math.min(0.032, height * 0.16);
  const profile = [
    { r: 0.001, y: 0.0 },
    { r: botR, y: 0.0 },
    { r: botR * 1.03, y: 0.014 },
    { r: topR * 0.94, y: height - rimH },
    { r: topR * 1.05, y: height - rimH * 0.55 }, // rolled lip bulge
    { r: topR * 1.04, y: height },
    { r: topR * 0.86, y: height },
    { r: topR * 0.84, y: height - 0.024 },
  ];
  builder.addLathe(profile, segs, mat4TRS(basePos), col, mat, { uvVScale: 0.9 });
  // Dark organic soil surface tucked inside the planter rim
  builder.addCylinder(
    topR * 0.85,
    topR * 0.85,
    0.016,
    segs,
    mat4TRS([basePos[0], basePos[1] + height - 0.022, basePos[2]]),
    [0.24, 0.17, 0.12, 0.78],
    MATERIALS.dark
  );
}

export function buildBotanicalModel({ outpost, leafFloats, rng, registry, cabinAnchors }) {
  const { LOWER_DECK_Y, UPPER_DECK_Y, WINDOW_SILL_Y } = SURFACES;
  const { rwX, fz } = cabinAnchors;

  // 1. Beveled Hydroponic Garden Beds grounded on LOWER_DECK_Y
  const addGardenBed = (id, pos, size) => {
    const [w, h, d] = size;
    // Chamfered timber walls + corner posts + recessed dark soil
    outpost.addBeveledBox([w, h, d], 0.010, mat4TRS([pos[0], pos[1] + h * 0.5, pos[2]]), [0.84, 0.72, 0.56, 0.92], MATERIALS.crate);
    // Decorative top mitered rim ledges
    outpost.addBeveledBox([w + 0.04, 0.032, 0.055], 0.005, mat4TRS([pos[0], pos[1] + h + 0.010, pos[2] + d * 0.5 - 0.018]), [0.88, 0.78, 0.62, 0.95], MATERIALS.salt);
    outpost.addBeveledBox([w + 0.04, 0.032, 0.055], 0.005, mat4TRS([pos[0], pos[1] + h + 0.010, pos[2] - d * 0.5 + 0.018]), [0.88, 0.78, 0.62, 0.95], MATERIALS.salt);
    outpost.addBeveledBox([w - 0.10, 0.045, d - 0.10], 0.004, mat4TRS([pos[0], pos[1] + h - 0.012, pos[2]]), [0.24, 0.18, 0.13, 0.75], MATERIALS.dark);

    for (let i = 0; i < 22; i++) {
      const px = pos[0] + (rng() - 0.5) * (w - 0.20);
      const pz = pos[2] + (rng() - 0.5) * (d - 0.20);
      const py = pos[1] + h + 0.01;
      const a = rng() * TAU;
      const upDir = v3Normalize([Math.cos(a) * 0.35, 0.94, Math.sin(a) * 0.35]);
      const rightDir = v3Normalize([-Math.sin(a), 0, Math.cos(a)]);
      pushLeafCard(leafFloats, [px, py, pz], rightDir, upDir, 0.34 + rng() * 0.24, 1, 0.55, [0.1, 0.95, 0.2], (rng() - 0.4) * 0.5);
      if (i % 4 === 0) {
        outpost.addEllipsoid(0.034, 0.034, 0.034, 8, 6, mat4TRS([px + 0.04, py + 0.18 + rng() * 0.14, pz + 0.04]), [0.78, 0.24, 0.15, 0.95], MATERIALS.clay);
      }
    }
    for (let v = 0; v < 8; v++) {
      const vx = pos[0] + (v / 7 - 0.5) * (w - 0.14);
      const vz = pos[2] + d * 0.5 + 0.03;
      const vy = pos[1] + h - 0.02;
      pushLeafCard(leafFloats, [vx, vy, vz], [0.95, 0.1, 0.2], [0.1, -0.96, 0.25], 0.28 + rng() * 0.16, 1, 0.72, [0.0, 0.3, 0.95], (rng() - 0.4) * 0.4);
    }

    registry.register({
      id,
      groupId: "botanical",
      surfaceY: LOWER_DECK_Y,
      minX: pos[0] - w * 0.5 - 0.02,
      maxX: pos[0] + w * 0.5 + 0.02,
      minY: pos[1],
      maxY: pos[1] + h + 0.03,
      minZ: pos[2] - d * 0.5 - 0.02,
      maxZ: pos[2] + d * 0.5 + 0.02,
    });
  };
  addGardenBed("botanical-garden-front", [1.38, LOWER_DECK_Y, 0.58], [1.14, 0.42, 0.70]);
  addGardenBed("botanical-garden-back", [1.42, LOWER_DECK_Y, -0.32], [1.10, 0.52, 0.66]);

  // 2. Lathe-Turned Terracotta Herb Planters on Upper Porch Deck (clean clearance from wall & railing!)
  const upperPots = [
    { id: "botanical-porch-pot-l", pos: [-2.36, UPPER_DECK_Y, 0.635], topR: 0.115, botR: 0.082, h: 0.23 },
    { id: "botanical-porch-pot-m", pos: [-1.76, UPPER_DECK_Y, 0.635], topR: 0.112, botR: 0.080, h: 0.22 },
    { id: "botanical-porch-pot-r", pos: [0.24, UPPER_DECK_Y, 0.68], topR: 0.128, botR: 0.092, h: 0.25 },
  ];
  for (const pot of upperPots) {
    addLathePlanter(outpost, pot.pos, pot.topR, pot.botR, pot.h, [0.76, 0.40, 0.24, 0.95], MATERIALS.clay);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * TAU;
      pushLeafCard(
        leafFloats,
        [pot.pos[0] + Math.cos(a) * 0.045, pot.pos[1] + pot.h - 0.01, pot.pos[2] + Math.sin(a) * 0.045],
        [-Math.sin(a), 0.1, Math.cos(a)],
        [Math.cos(a) * 0.3, 0.95, Math.sin(a) * 0.3],
        0.24 + rng() * 0.12,
        1,
        0.65,
        [0, 0.9, 0.3],
        (rng() - 0.4) * 0.4
      );
    }
    const r = pot.topR * 1.05;
    registry.register({
      id: pot.id,
      groupId: "botanical",
      surfaceY: UPPER_DECK_Y,
      minX: pot.pos[0] - r, maxX: pot.pos[0] + r,
      minY: pot.pos[1], maxY: pot.pos[1] + pot.h,
      minZ: pot.pos[2] - r, maxZ: pot.pos[2] + r,
    });
  }

  // 3. Two Miniature Lathe Terracotta Herb Pots resting flush on WINDOW_SILL_Y!
  for (const [idx, potDx] of [[-0.145], [0.145]].entries()) {
    const px = rwX + potDx[0];
    const pz = fz + 0.118;
    const h = 0.090;
    const topR = 0.045;
    addLathePlanter(outpost, [px, WINDOW_SILL_Y, pz], topR, 0.032, h, [0.82, 0.46, 0.28, 0.96], MATERIALS.clay, 12);
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * TAU + idx * 1.1;
      pushLeafCard(
        leafFloats,
        [px + Math.cos(ang) * 0.018, WINDOW_SILL_Y + h - 0.005, pz + Math.sin(ang) * 0.018],
        [Math.cos(ang), 0.1, Math.sin(ang)],
        [Math.sin(ang) * 0.25, 0.94, Math.cos(ang) * 0.25],
        0.14,
        1,
        0.55,
        [0, 0.8, 0.5],
        0.22
      );
    }
    registry.register({
      id: `botanical-sill-pot-${idx}`,
      groupId: "botanical",
      surfaceY: WINDOW_SILL_Y,
      minX: px - topR * 1.05, maxX: px + topR * 1.05,
      minY: WINDOW_SILL_Y, maxY: WINDOW_SILL_Y + h,
      minZ: pz - topR * 1.05, maxZ: pz + topR * 1.05,
    });
  }

  // 4. Glazed Turquoise & Cream Ceramic Planters on Lower Deck Path (zero overlap!)
  const glazedPots = [
    { id: "botanical-glazed-turquoise", pos: [1.14, LOWER_DECK_Y, 1.24], col: [0.22, 0.66, 0.66, 0.96] },
    { id: "botanical-glazed-cream", pos: [1.96, LOWER_DECK_Y, 1.12], col: [0.90, 0.84, 0.72, 0.96] },
  ];
  for (const gp of glazedPots) {
    const topR = 0.145;
    const h = 0.27;
    addLathePlanter(outpost, gp.pos, topR, 0.105, h, gp.col, MATERIALS.ceramicGlaze, 18);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      pushLeafCard(
        leafFloats,
        [gp.pos[0] + Math.cos(a) * 0.05, gp.pos[1] + h - 0.01, gp.pos[2] + Math.sin(a) * 0.05],
        [-Math.sin(a), 0.1, Math.cos(a)],
        [Math.cos(a) * 0.32, 0.94, Math.sin(a) * 0.32],
        0.24 + rng() * 0.12,
        1,
        0.62,
        [0, 0.9, 0.3],
        0.18 + (rng() - 0.4) * 0.35
      );
    }
    const r = topR * 1.05;
    registry.register({
      id: gp.id,
      groupId: "botanical",
      surfaceY: LOWER_DECK_Y,
      minX: gp.pos[0] - r, maxX: gp.pos[0] + r,
      minY: gp.pos[1], maxY: gp.pos[1] + h,
      minZ: gp.pos[2] - r, maxZ: gp.pos[2] + r,
    });
  }

  // 5. Cascading Coastal Ivy Drapes tucked strictly UNDER upper porch fascia (avoiding stacked crates below!)
  const deckY = SURFACES.UPPER_DECK_CENTER_Y;
  for (const [vx, maxLen] of [[-2.54, 5], [-2.22, 5], [-0.08, 4], [0.22, 3]]) {
    const drapeLen = maxLen;
    const vineStem = [];
    for (let k = 0; k <= drapeLen; k++) {
      const p = [vx + Math.sin(k * 0.9 + vx) * 0.032, deckY - 0.04 - k * 0.14, 0.89 + Math.cos(k * 0.7) * 0.020];
      vineStem.push({ pos: p, radius: lerp(0.007, 0.003, k / drapeLen) });
      if (k >= 1) {
        pushLeafCard(leafFloats, p, [0.94, 0.08, 0.22], [0.06, -0.98, 0.15], 0.25 + rng() * 0.12, 1, 0.85, [0.1, 0.3, 0.95], (rng() - 0.35) * 0.45);
      }
    }
    outpost.addTube(vineStem, 4, [0.32, 0.34, 0.20, 0.90], MATERIALS.dark);
  }

  // 6. Sculpted Leaning Mediterranean Olive Tree in Lathe Hooped Timber Barrel Planter!
  const treeBase = [1.48, LOWER_DECK_Y, -1.28];
  outpost.addLathe(
    [
      { r: 0.001, y: 0.0 }, { r: 0.44, y: 0.0 },
      { r: 0.47, y: 0.12 }, { r: 0.49, y: 0.14 }, { r: 0.47, y: 0.16 }, // lower hoop
      { r: 0.495, y: 0.42 }, { r: 0.515, y: 0.44 }, { r: 0.495, y: 0.46 }, // upper hoop
      { r: 0.50, y: 0.60 }, { r: 0.45, y: 0.60 }, { r: 0.44, y: 0.55 },
    ],
    18,
    mat4TRS(treeBase),
    [0.74, 0.58, 0.40, 0.92],
    MATERIALS.crate
  );
  outpost.addCylinder(0.45, 0.45, 0.03, 16, mat4TRS([treeBase[0], treeBase[1] + 0.56, treeBase[2]]), [0.24, 0.18, 0.12, 0.78], MATERIALS.dark);
  registry.register({
    id: "botanical-olive-barrel",
    groupId: "botanical",
    surfaceY: LOWER_DECK_Y,
    minX: treeBase[0] - 0.515, maxX: treeBase[0] + 0.515,
    minY: treeBase[1], maxY: treeBase[1] + 0.60,
    minZ: treeBase[2] - 0.515, maxZ: treeBase[2] + 0.515,
  });

  const barkCol = [0.64, 0.50, 0.36, 0.94];
  for (let r = 0; r < 4; r++) {
    const ra = r * (TAU / 4) + 0.4;
    outpost.addTube(
      [
        { pos: [1.48 + Math.cos(ra) * 0.10, 1.15, -1.28 + Math.sin(ra) * 0.10], radius: 0.095 },
        { pos: [1.48 + Math.cos(ra) * 0.26, 0.98, -1.28 + Math.sin(ra) * 0.26], radius: 0.062 },
        { pos: [1.48 + Math.cos(ra) * 0.38, 0.94, -1.28 + Math.sin(ra) * 0.38], radius: 0.030 },
      ],
      6,
      barkCol,
      MATERIALS.dark
    );
  }
  outpost.addTube(
    [
      { pos: [1.48, 0.94, -1.28], radius: 0.22 },
      { pos: [1.66, 1.78, -1.16], radius: 0.17 },
      { pos: [1.54, 2.68, -1.04], radius: 0.14 },
      { pos: [1.20, 3.58, -0.90], radius: 0.105 },
      { pos: [0.80, 4.42, -0.80], radius: 0.070 },
    ],
    10,
    barkCol,
    MATERIALS.dark
  );

  const boughs = [
    [{ pos: [1.38, 3.05, -0.98], radius: 0.100 }, { pos: [2.22, 3.66, -0.72], radius: 0.062 }, { pos: [2.88, 4.02, -0.52], radius: 0.026 }],
    [{ pos: [1.20, 3.58, -0.90], radius: 0.092 }, { pos: [0.28, 4.22, -0.54], radius: 0.056 }, { pos: [-0.46, 4.62, -0.34], radius: 0.024 }],
    [{ pos: [1.02, 3.96, -0.86], radius: 0.082 }, { pos: [1.82, 4.74, -1.16], radius: 0.048 }, { pos: [2.36, 5.18, -1.18], radius: 0.022 }],
    [{ pos: [0.80, 4.42, -0.80], radius: 0.072 }, { pos: [0.82, 5.28, -0.50], radius: 0.042 }, { pos: [0.58, 5.82, -0.28], radius: 0.020 }],
    [{ pos: [1.22, 3.68, -0.84], radius: 0.068 }, { pos: [1.62, 4.22, -0.14], radius: 0.040 }, { pos: [2.04, 4.54, 0.24], radius: 0.018 }],
    [{ pos: [0.68, 4.58, -0.74], radius: 0.052 }, { pos: [-0.08, 5.26, -0.88], radius: 0.032 }, { pos: [-0.54, 5.56, -0.92], radius: 0.016 }],
    [{ pos: [1.58, 4.44, -0.96], radius: 0.048 }, { pos: [1.46, 5.26, -0.18], radius: 0.028 }, { pos: [1.40, 5.66, 0.22], radius: 0.016 }],
  ];
  for (const pts of boughs) outpost.addTube(pts, 7, barkCol, MATERIALS.dark);

  // 8 airy, separated sunlit emerald-lime foliage tufts around branch tips (~660 crisp sprigs!)
  const tufts = [
    { c: [-0.44, 4.68, -0.34], rx: 0.78, ry: 0.36, rz: 0.66, count: 78 },
    { c: [-0.42, 5.56, -0.84], rx: 0.72, ry: 0.34, rz: 0.62, count: 72 },
    { c: [2.82, 4.08, -0.52], rx: 0.80, ry: 0.36, rz: 0.66, count: 80 },
    { c: [2.28, 5.20, -1.12], rx: 0.82, ry: 0.40, rz: 0.72, count: 86 },
    { c: [0.62, 5.84, -0.34], rx: 0.88, ry: 0.42, rz: 0.74, count: 96 },
    { c: [1.44, 5.64, 0.14], rx: 0.74, ry: 0.34, rz: 0.64, count: 76 },
    { c: [2.02, 4.56, 0.18], rx: 0.72, ry: 0.34, rz: 0.62, count: 76 },
    { c: [1.05, 4.86, -0.78], rx: 0.76, ry: 0.38, rz: 0.66, count: 76 },
  ];
  for (const tuft of tufts) {
    for (let i = 0; i < tuft.count; i++) {
      const theta = rng() * TAU;
      const phi = Math.acos(2 * rng() - 1);
      const rad = 0.52 + 0.48 * Math.cbrt(rng());
      const px = tuft.c[0] + Math.sin(phi) * Math.cos(theta) * tuft.rx * rad;
      const py = tuft.c[1] + Math.cos(phi) * tuft.ry * rad;
      const pz = tuft.c[2] + Math.sin(phi) * Math.sin(theta) * tuft.rz * rad;
      const crownN = v3Normalize(v3Sub([px, py, pz], [tuft.c[0], tuft.c[1] - 0.16, tuft.c[2]]));
      const yaw = rng() * TAU;
      const tilt = 0.35 + rng() * 1.15;
      const upDir = v3Normalize([
        Math.cos(yaw) * Math.sin(tilt) + crownN[0] * 0.55,
        Math.cos(tilt) * 0.62 + crownN[1] * 0.35 + 0.18,
        Math.sin(yaw) * Math.sin(tilt) + crownN[2] * 0.55,
      ]);
      const refAxis = Math.abs(upDir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const rightDir = v3Normalize(v3Cross(upDir, refAxis));
      const scale = 0.27 + rng() * 0.20;
      const tintShift = (rng() - 0.32) * 1.05 + (py - 4.7) * 0.34;
      pushLeafCard(leafFloats, [px, py, pz], rightDir, upDir, scale, 0, 0.82 + rng() * 0.45, crownN, tintShift);
    }
  }
}
