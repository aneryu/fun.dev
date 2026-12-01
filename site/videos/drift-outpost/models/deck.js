// MODEL 1: Pontoon Raft, Lower Salvage Deck, Cantilevered Pier, Stilts, Upper Porch & Stairs
// Features lathe-ribbed steel oil drums, chamfered timber planks, beveled balustrade, and zero-clipping stairs.

import { TAU, lerp, mat4Multiply, mat4TRS } from "../../../video/gfx/math.js";
import { MATERIALS, SURFACES } from "./layout.js";

export function addRopeLashing(builder, pos, radius, height = 0.14) {
  const ropeCol = [0.78, 0.66, 0.44, 0.88];
  for (let i = 0; i < 3; i++) {
    const dy = (i - 1) * (height * 0.48);
    builder.addCylinder(
      radius,
      radius * 1.02,
      0.028,
      10,
      mat4TRS([pos[0], pos[1] + dy, pos[2]], [0.05 * (i - 1), 0, 0.04]),
      ropeCol,
      MATERIALS.rope
    );
  }
}

function addCoiledRope(builder, baseCenter, baseRadius = 0.20) {
  const ropeCol = [0.80, 0.68, 0.46, 0.92];
  for (let ring = 0; ring < 3; ring++) {
    const r = baseRadius - ring * 0.042;
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * TAU;
      pts.push({
        pos: [baseCenter[0] + Math.cos(a) * r, baseCenter[1] + 0.018 + ring * 0.018, baseCenter[2] + Math.sin(a) * r],
        radius: 0.018,
      });
    }
    builder.addTube(pts, 6, ropeCol, MATERIALS.rope);
  }
}

// Lathe-profiled 55-gallon coastal oil drum with rolled chimes & twin rolling ribs!
function addRibbedOilDrum(builder, pos, rotXYZ, drumCol) {
  const m = mat4TRS(pos, rotXYZ);
  const profile = [
    { r: 0.001, y: -0.46 },
    { r: 0.275, y: -0.46 },
    { r: 0.296, y: -0.445 }, // rolled bottom chime
    { r: 0.280, y: -0.425 },
    { r: 0.280, y: -0.175 },
    { r: 0.304, y: -0.155 }, // lower rolling rib
    { r: 0.280, y: -0.135 },
    { r: 0.280, y:  0.135 },
    { r: 0.304, y:  0.155 }, // upper rolling rib
    { r: 0.280, y:  0.175 },
    { r: 0.280, y:  0.425 },
    { r: 0.296, y:  0.445 }, // rolled top chime
    { r: 0.275, y:  0.46 },
    { r: 0.001, y:  0.46 },
  ];
  builder.addLathe(profile, 18, m, drumCol, MATERIALS.metal, { uvVScale: 0.75 });
}

export function buildDeckModel({ outpost, rng, registry }) {
  const { LOWER_DECK_Y, PIER_DECK_Y, UPPER_DECK_CENTER_Y, UPPER_DECK_Y } = SURFACES;

  // 1. Lathe-ribbed multi-color steel oil drum pontoons
  const drumColors = [
    [0.16, 0.34, 0.48, 0.88],
    [0.54, 0.28, 0.20, 0.88],
    [0.62, 0.50, 0.28, 0.88],
    [0.20, 0.40, 0.44, 0.88],
  ];
  const drumLayout = [
    [-2.55, 0.05, 1.38], [-1.35, 0.05, 1.42], [-0.15, 0.05, 1.40], [1.05, 0.05, 1.38],
    [-2.55, 0.05, -1.88], [-1.35, 0.05, -1.86], [-0.15, 0.05, -1.88], [1.05, 0.05, -1.84], [2.05, 0.05, -1.78],
    [-2.88, 0.05, -0.25], [2.18, 0.05, -0.35],
    [1.12, 0.04, 2.75], [1.98, 0.04, 2.75], [1.55, 0.04, 3.88],
  ];
  for (let i = 0; i < drumLayout.length; i++) {
    const [dx, dy, dz] = drumLayout[i];
    const col = drumColors[i % drumColors.length];
    const rotZ = i < 9 ? Math.PI / 2 : 0;
    const rotX = i >= 9 ? Math.PI / 2 : 0;
    addRibbedOilDrum(outpost, [dx, dy, dz], [rotX, (rng() - 0.5) * 0.06, rotZ], col);
  }

  // 2. Main Lower Salvage Platform beveled planks (exact top = LOWER_DECK_Y = 0.3925)
  const mainPlanks = 16;
  for (let i = 0; i < mainPlanks; i++) {
    const z = -1.96 + (i / (mainPlanks - 1)) * 3.44;
    const jy = (rng() - 0.5) * 0.004;
    const tone = 0.89 + (rng() - 0.5) * 0.11;
    outpost.addBeveledBox(
      [5.18 + (rng() - 0.5) * 0.08, 0.085, 0.195],
      0.008,
      mat4TRS([-0.35, 0.35 + jy, z]),
      [tone, tone * 0.96, tone * 0.91, 0.93],
      MATERIALS.salt
    );
  }
  // Perimeter structural deck stringers (cleanly framed around planks)
  outpost.addBeveledBox([5.32, 0.13, 0.14], 0.010, mat4TRS([-0.35, 0.32, 1.56]), [0.76, 0.70, 0.62, 0.85], MATERIALS.salt);
  outpost.addBeveledBox([5.32, 0.13, 0.14], 0.010, mat4TRS([-0.35, 0.32, -2.04]), [0.76, 0.70, 0.62, 0.85], MATERIALS.salt);
  outpost.addBeveledBox([0.15, 0.13, 3.74], 0.010, mat4TRS([-2.96, 0.32, -0.24]), [0.76, 0.70, 0.62, 0.85], MATERIALS.salt);
  outpost.addBeveledBox([0.15, 0.13, 3.74], 0.010, mat4TRS([2.26, 0.32, -0.24]), [0.76, 0.70, 0.62, 0.85], MATERIALS.salt);

  // 3. Cantilevered Forward-Right Fishing Pier (exact top = PIER_DECK_Y = 0.420)
  const pierPlanks = 13;
  for (let i = 0; i < pierPlanks; i++) {
    const z = 1.62 + (i / (pierPlanks - 1)) * 2.50;
    const tone = 0.91 + (rng() - 0.5) * 0.10;
    outpost.addBeveledBox(
      [1.22 + (rng() - 0.5) * 0.04, 0.08, 0.18],
      0.008,
      mat4TRS([1.55, 0.38 + (rng() - 0.5) * 0.004, z]),
      [tone, tone * 0.96, tone * 0.91, 0.95],
      MATERIALS.salt
    );
  }
  outpost.addBeveledBox([0.10, 0.13, 2.74], 0.008, mat4TRS([0.98, 0.335, 2.84]), [0.74, 0.68, 0.60, 0.86], MATERIALS.salt);
  outpost.addBeveledBox([0.10, 0.13, 2.74], 0.008, mat4TRS([2.12, 0.335, 2.84]), [0.74, 0.68, 0.60, 0.86], MATERIALS.salt);

  // Pier mooring posts with chamfered post caps & hanging rope
  for (const pz of [1.85, 2.85, 3.92]) {
    outpost.addCylinder(0.064, 0.058, 0.76, 12, mat4TRS([0.96, PIER_DECK_Y + 0.38, pz]), [0.76, 0.68, 0.56, 0.90], MATERIALS.salt);
    outpost.addBeveledBox([0.145, 0.032, 0.145], 0.007, mat4TRS([0.96, PIER_DECK_Y + 0.776, pz]), [0.85, 0.77, 0.65, 0.94], MATERIALS.salt);
    addRopeLashing(outpost, [0.96, PIER_DECK_Y + 0.60, pz], 0.070, 0.08);
  }
  outpost.addTube(
    [
      { pos: [0.96, PIER_DECK_Y + 0.64, 1.85], radius: 0.018 },
      { pos: [0.96, PIER_DECK_Y + 0.54, 2.35], radius: 0.018 },
      { pos: [0.96, PIER_DECK_Y + 0.64, 2.85], radius: 0.018 },
      { pos: [0.96, PIER_DECK_Y + 0.53, 3.38], radius: 0.018 },
      { pos: [0.96, PIER_DECK_Y + 0.62, 3.92], radius: 0.018 },
    ],
    6,
    [0.82, 0.70, 0.48, 0.94],
    MATERIALS.rope
  );

  // Grounded coiled hemp rope + Japanese glass float on lower deck lip
  addCoiledRope(outpost, [-0.08, LOWER_DECK_Y, 1.22], 0.20);
  registry.register({
    id: "deck-coiled-rope",
    groupId: "deck",
    surfaceY: LOWER_DECK_Y,
    minX: -0.29, maxX: 0.13, minY: LOWER_DECK_Y, maxY: LOWER_DECK_Y + 0.08, minZ: 1.01, maxZ: 1.43,
  });

  // Lathe-sculpted glossy turquoise Japanese glass fishing float with rope cradle
  const floatPos = [0.28, LOWER_DECK_Y + 0.105, 1.24];
  outpost.addEllipsoid(0.105, 0.105, 0.105, 14, 12, mat4TRS(floatPos), [0.28, 0.68, 0.64, 0.96], MATERIALS.glassFloat);
  for (const ang of [0, Math.PI / 2]) {
    const strap = [];
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * TAU;
      strap.push({
        pos: [
          floatPos[0] + Math.cos(ang) * Math.cos(a) * 0.109,
          floatPos[1] + Math.sin(a) * 0.109,
          floatPos[2] + Math.sin(ang) * Math.cos(a) * 0.109,
        ],
        radius: 0.007,
      });
    }
    outpost.addTube(strap, 5, [0.76, 0.64, 0.44, 0.92], MATERIALS.rope);
  }
  registry.register({
    id: "deck-glass-float",
    groupId: "deck",
    surfaceY: LOWER_DECK_Y,
    minX: 0.17, maxX: 0.39, minY: LOWER_DECK_Y, maxY: LOWER_DECK_Y + 0.21, minZ: 1.13, maxZ: 1.35,
  });

  // Forged iron twin-horn mooring cleat sitting cleanly on pier deck corner
  const cleatY = PIER_DECK_Y;
  outpost.addBeveledBox([0.10, 0.018, 0.055], 0.004, mat4TRS([1.96, cleatY + 0.009, 3.86]), [0.22, 0.24, 0.26, 0.94], MATERIALS.metal);
  outpost.addCylinder(0.018, 0.022, 0.036, 8, mat4TRS([1.96, cleatY + 0.032, 3.86]), [0.22, 0.24, 0.26, 0.94], MATERIALS.metal);
  outpost.addBeveledBox([0.22, 0.024, 0.034], 0.006, mat4TRS([1.96, cleatY + 0.054, 3.86]), [0.26, 0.28, 0.30, 0.96], MATERIALS.metal);
  registry.register({
    id: "pier-iron-cleat",
    groupId: "deck",
    surfaceY: PIER_DECK_Y,
    minX: 1.85, maxX: 2.07, minY: PIER_DECK_Y, maxY: PIER_DECK_Y + 0.068, minZ: 3.83, maxZ: 3.89,
  });

  // Draped coastal fishing net + cork floats + red/white lathe fender buoy
  outpost.addBillowingCloth(
    [0.95, 0.98, 1.92], [0.95, 0.98, 2.80],
    [0.91, 0.48, 2.74], [0.91, 0.50, 1.98],
    8, 5, 0.08, [-0.04, 0, 0],
    [0.42, 0.52, 0.48, 0.82],
    { ...MATERIALS.canvas, wind: 0.42 }
  );
  for (let i = 0; i < 5; i++) {
    const cz = 2.02 + i * 0.18;
    outpost.addEllipsoid(0.026, 0.024, 0.036, 8, 6, mat4TRS([0.94, 0.96 - Math.sin((i / 4) * Math.PI) * 0.06, cz]), [0.80, 0.60, 0.36, 0.94], MATERIALS.crate);
  }
  outpost.addTube([{ pos: [2.10, 0.38, 3.72], radius: 0.011 }, { pos: [2.25, 0.24, 3.78], radius: 0.011 }], 5, [0.82, 0.70, 0.46, 0.92], MATERIALS.rope);
  outpost.addLathe(
    [
      { r: 0.001, y: -0.14 }, { r: 0.075, y: -0.11 }, { r: 0.115, y: -0.04 },
      { r: 0.118, y: 0.0 }, { r: 0.115, y: 0.04 }, { r: 0.075, y: 0.11 }, { r: 0.001, y: 0.14 },
    ],
    14,
    mat4TRS([2.26, 0.18, 3.78]),
    [0.78, 0.26, 0.18, 0.94],
    MATERIALS.clay
  );
  outpost.addCylinder(0.120, 0.120, 0.052, 14, mat4TRS([2.26, 0.18, 3.78]), [0.94, 0.91, 0.84, 0.96], MATERIALS.clay);

  // 4. Elevated Workshop Deck Stilts, Knee Braces, Porch Deck & Balustrade
  const stiltPts = [[-2.68, -1.78], [-0.95, -1.78], [0.68, -1.78], [-2.68, 0.72], [0.68, 0.72]];
  for (const [sx, sz] of stiltPts) {
    outpost.addBeveledBox([0.19, 1.18, 0.19], 0.012, mat4TRS([sx, 0.98, sz]), [0.80, 0.74, 0.66, 0.76], MATERIALS.salt);
    outpost.addBeveledBox([0.085, 0.40, 0.085], 0.006, mat4TRS([sx + (sx < 0 ? 0.16 : -0.16), 1.38, sz], [0, 0, sx < 0 ? -0.72 : 0.72]), [0.76, 0.70, 0.60, 0.78], MATERIALS.salt);
    addRopeLashing(outpost, [sx, 1.44, sz], 0.132, 0.11);
  }
  outpost.addBeveledBox([1.82, 0.085, 0.075], 0.006, mat4TRS([-1.82, 0.96, -1.78], [0, 0, 0.58]), [0.72, 0.66, 0.56, 0.68], MATERIALS.salt);
  outpost.addBeveledBox([1.82, 0.085, 0.075], 0.006, mat4TRS([-0.14, 0.96, -1.78], [0, 0, -0.58]), [0.72, 0.66, 0.56, 0.68], MATERIALS.salt);

  // Elevated porch planked deck (exact top = UPPER_DECK_Y = 1.630) + beveled fascia skirt trim
  outpost.addBeveledBox([3.72, 0.14, 2.78], 0.012, mat4TRS([-1.00, UPPER_DECK_CENTER_Y, -0.52]), [0.90, 0.85, 0.76, 0.93], MATERIALS.salt);
  outpost.addBeveledBox([3.80, 0.056, 0.056], 0.008, mat4TRS([-1.00, UPPER_DECK_CENTER_Y + 0.04, 0.89]), [0.82, 0.76, 0.66, 0.95], MATERIALS.salt);

  // Upper Porch Balustrade along front-left porch edge (grounded cleanly at UPPER_DECK_Y)
  for (const rx of [-2.72, -2.14, -1.56]) {
    outpost.addBeveledBox([0.072, 0.64, 0.072], 0.007, mat4TRS([rx, UPPER_DECK_Y + 0.32, 0.80]), [0.84, 0.78, 0.68, 0.92], MATERIALS.salt);
    outpost.addBeveledBox([0.106, 0.028, 0.106], 0.006, mat4TRS([rx, UPPER_DECK_Y + 0.654, 0.80]), [0.90, 0.84, 0.74, 0.96], MATERIALS.salt);
  }
  outpost.addBeveledBox([1.28, 0.048, 0.084], 0.008, mat4TRS([-2.14, UPPER_DECK_Y + 0.625, 0.80]), [0.88, 0.82, 0.72, 0.95], MATERIALS.salt);
  outpost.addBeveledBox([1.18, 0.032, 0.044], 0.005, mat4TRS([-2.14, UPPER_DECK_Y + 0.32, 0.80]), [0.80, 0.74, 0.64, 0.90], MATERIALS.salt);
  for (let b = 0; b < 7; b++) {
    const bx = lerp(-2.60, -1.68, b / 6);
    outpost.addBeveledBox([0.026, 0.58, 0.026], 0.004, mat4TRS([bx, UPPER_DECK_Y + 0.30, 0.80]), [0.82, 0.76, 0.66, 0.88], MATERIALS.salt);
  }

  // Cleanly tucked 4-step wooden stair connecting lower deck -> upper porch (zero fascia clipping!)
  for (const sx of [0.18, 0.86]) {
    outpost.addBeveledBox([0.068, 1.28, 0.095], 0.007, mat4TRS([sx, 0.90, 1.15], [-0.46, 0, 0]), [0.86, 0.80, 0.70, 0.94], MATERIALS.salt);
  }
  for (let s = 0; s < 4; s++) {
    outpost.addBeveledBox([0.74, 0.050, 0.20], 0.007, mat4TRS([0.52, 0.56 + s * 0.26, 1.36 - s * 0.16]), [0.92, 0.87, 0.78, 0.96], MATERIALS.salt);
  }
}
