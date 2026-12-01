// MODEL 7: Lathe-Sculpted Brass Hurricane Lanterns, Overhead Festoon String Lights & Coastal Pennant Bunting!

import { mat4TRS, v3Lerp } from "../../../video/gfx/math.js";
import { MATERIALS, SURFACES } from "./layout.js";

// Detailed multi-part brass hurricane lantern grounded at basePos (y = 0 at bottom of stepped brass base!)
function addHurricaneLantern(outpost, lanterns, basePos, scale = 1.0, emissive = 1.0, withBail = true) {
  const s = scale;
  const brassCol = [0.56, 0.43, 0.23, 0.96];
  const darkBrassCol = [0.34, 0.26, 0.17, 0.95];
  const glowCol = [1.0, 0.82, 0.44, 1.0];
  const m = mat4TRS(basePos, [0, 0, 0], [s, s, s]);

  // Stepped oil fount / fuel base
  outpost.addLathe(
    [
      { r: 0.001, y: 0.0 },
      { r: 0.088, y: 0.0 },
      { r: 0.092, y: 0.016 },
      { r: 0.080, y: 0.048 },
      { r: 0.062, y: 0.066 },
      { r: 0.056, y: 0.072 },
    ],
    16,
    m,
    darkBrassCol,
    MATERIALS.brass
  );
  // Bulbous glowing hurricane glass globe
  lanterns.addLathe(
    [
      { r: 0.052, y: 0.070 },
      { r: 0.072, y: 0.125 },
      { r: 0.074, y: 0.175 },
      { r: 0.054, y: 0.232 },
    ],
    16,
    m,
    glowCol,
    { texLayer: MATERIALS.clay.texLayer, roughness: 0.14, emissive }
  );
  // Vented tiered brass hood & cap
  outpost.addLathe(
    [
      { r: 0.056, y: 0.230 },
      { r: 0.098, y: 0.248 },
      { r: 0.072, y: 0.268 },
      { r: 0.046, y: 0.294 },
      { r: 0.056, y: 0.304 },
      { r: 0.022, y: 0.324 },
      { r: 0.001, y: 0.328 },
    ],
    16,
    m,
    brassCol,
    MATERIALS.brass
  );
  // Twin side brass air-tubes framing the glass globe!
  for (const side of [-1, 1]) {
    outpost.addTube(
      [
        { pos: [basePos[0] + side * 0.074 * s, basePos[1] + 0.046 * s, basePos[2]], radius: 0.007 * s },
        { pos: [basePos[0] + side * 0.096 * s, basePos[1] + 0.148 * s, basePos[2]], radius: 0.007 * s },
        { pos: [basePos[0] + side * 0.080 * s, basePos[1] + 0.252 * s, basePos[2]], radius: 0.007 * s },
      ],
      6,
      brassCol,
      MATERIALS.brass
    );
  }
  if (withBail) {
    outpost.addTube(
      [
        { pos: [basePos[0] - 0.050 * s, basePos[1] + 0.280 * s, basePos[2]], radius: 0.005 * s },
        { pos: [basePos[0], basePos[1] + 0.375 * s, basePos[2]], radius: 0.005 * s },
        { pos: [basePos[0] + 0.050 * s, basePos[1] + 0.280 * s, basePos[2]], radius: 0.005 * s },
      ],
      5,
      darkBrassCol,
      MATERIALS.metal
    );
  }
}

export function buildLightingAndRopesModel({ outpost, lanterns, registry, cabinAnchors, machineryAnchors }) {
  const { PIER_DECK_Y, UPPER_DECK_Y } = SURFACES;
  const { poleA, fz } = cabinAnchors;
  const { craneTip } = machineryAnchors;

  // 1. Interior Hanging Brass Hurricane Lantern suspended from Quonset ceiling ridge
  const interiorLanternBase = [-1.08, UPPER_DECK_Y + 1.18, fz - 0.32];
  outpost.addTube(
    [
      { pos: [-1.08, UPPER_DECK_Y + 1.88, fz - 0.32], radius: 0.007 },
      { pos: [-1.08, interiorLanternBase[1] + 0.36, fz - 0.32], radius: 0.007 },
    ],
    5,
    [0.24, 0.22, 0.20, 0.92],
    MATERIALS.dark
  );
  addHurricaneLantern(outpost, lanterns, interiorLanternBase, 1.0, 1.45, true);

  // 2. Exterior Forged-Iron Porch Sconce Bracket + Hanging Brass Lantern beside Doorway
  const sconceBase = [-0.52, UPPER_DECK_Y + 1.14, fz + 0.24];
  outpost.addTube(
    [
      { pos: [-0.52, UPPER_DECK_Y + 1.46, fz + 0.05], radius: 0.011 },
      { pos: [-0.52, UPPER_DECK_Y + 1.46, fz + 0.24], radius: 0.009 },
      { pos: [-0.52, sconceBase[1] + 0.26, fz + 0.24], radius: 0.006 },
    ],
    6,
    [0.22, 0.22, 0.22, 0.94],
    MATERIALS.metal
  );
  addHurricaneLantern(outpost, lanterns, sconceBase, 0.74, 0.88, true);

  // 3. Standing Brass Hurricane Lantern grounded cleanly on PIER_DECK_Y!
  const pierLampBase = [1.92, PIER_DECK_Y, 3.44];
  addHurricaneLantern(outpost, lanterns, pierLampBase, 0.92, 0.72, true);
  registry.register({
    id: "lighting-pier-lantern",
    groupId: "lighting",
    surfaceY: PIER_DECK_Y,
    minX: pierLampBase[0] - 0.095, maxX: pierLampBase[0] + 0.095,
    minY: PIER_DECK_Y, maxY: PIER_DECK_Y + 0.36,
    minZ: pierLampBase[2] - 0.095, maxZ: pierLampBase[2] + 0.095,
  });

  // 4. Overhead Catenary Festoon String Lights with Lathe Glass Bulbs (cleanly ABOVE sail canvas awning!)
  const stringPts = [];
  for (let i = 0; i <= 18; i++) {
    const u = i / 18;
    const p = v3Lerp([-2.52, 5.12, -0.92], [1.15, 4.78, -0.65], u);
    p[1] -= Math.sin(u * Math.PI) * 0.34;
    p[2] += Math.sin(u * Math.PI) * 0.48;
    stringPts.push({ pos: p, radius: 0.010 });
    if (i >= 2 && i <= 16 && i % 2 === 0) {
      outpost.addCylinder(0.016, 0.016, 0.024, 8, mat4TRS([p[0], p[1] - 0.014, p[2]]), [0.22, 0.20, 0.18, 0.95], MATERIALS.metal);
      lanterns.addLathe(
        [
          { r: 0.014, y: 0.0 }, { r: 0.036, y: -0.028 }, { r: 0.042, y: -0.056 },
          { r: 0.028, y: -0.084 }, { r: 0.001, y: -0.094 },
        ],
        10,
        mat4TRS([p[0], p[1] - 0.024, p[2]]),
        [1.0, 0.84, 0.48, 1.0],
        { texLayer: MATERIALS.clay.texLayer, roughness: 0.16, emissive: 0.38 }
      );
    }
  }
  outpost.addTube(stringPts, 5, [0.16, 0.15, 0.14, 0.95], MATERIALS.dark);

  // 5. Fluttering Triangular Coastal Pennant Bunting between Sail Pole & Salvage Crane
  const buntingPts = [];
  const buntingColors = [
    [0.80, 0.34, 0.22, 0.96],
    [0.90, 0.72, 0.36, 0.96],
    [0.24, 0.54, 0.56, 0.96],
    [0.92, 0.86, 0.74, 0.96],
  ];
  for (let i = 0; i <= 14; i++) {
    const u = i / 14;
    const p = v3Lerp(poleA, craneTip, u);
    p[1] -= Math.sin(u * Math.PI) * 0.42;
    buntingPts.push({ pos: p, radius: 0.0085 });
    if (i >= 2 && i <= 12 && i % 2 === 0) {
      const fCol = buntingColors[(i / 2) % buntingColors.length];
      outpost.addFlatRibbon(
        [
          { pos: [p[0], p[1] - 0.01, p[2]], width: 0.14, normal: [0.2, 0.1, 0.95] },
          { pos: [p[0] - 0.02, p[1] - 0.12, p[2] + 0.03], width: 0.08, normal: [0.25, 0.05, 0.95] },
          { pos: [p[0] - 0.04, p[1] - 0.22, p[2] + 0.05], width: 0.012, normal: [0.3, 0.0, 0.95] },
        ],
        fCol,
        { texLayer: MATERIALS.clay.texLayer, roughness: 0.86, windFn: (v) => v * 1.35 }
      );
    }
  }
  outpost.addTube(buntingPts, 4, [0.78, 0.68, 0.48, 0.92], MATERIALS.rope);
}
