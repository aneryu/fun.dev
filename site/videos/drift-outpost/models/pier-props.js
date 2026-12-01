// MODEL 6: Poetic Lived-In Pier & Deck Storytelling Props
// Features lathe-sculpted organic wavy-brim straw sun hat, bamboo fishing rod with brass reel & line guides,
// lathe enamel camp mug with curved handle, vintage turquoise watering can, hooped stave catch bucket,
// fish-drying rack, salvaged stacked beveled crates, and lathe cork bobber!

import { mat4Multiply, mat4TRS } from "../../../video/gfx/math.js";
import { addPierCatchFish } from "../../../video/gfx/fish.js";
import { MATERIALS, SURFACES } from "./layout.js";
import { addBeveledSlattedCrate } from "./machinery.js";

function crateRotatedHalfExtents(w, d, rotY) {
  const c = Math.abs(Math.cos(rotY));
  const s = Math.abs(Math.sin(rotY));
  return [w * 0.5 * c + d * 0.5 * s, w * 0.5 * s + d * 0.5 * c];
}

export function buildPierPropsModel({ outpost, bobber, rng, registry }) {
  const { LOWER_DECK_Y, PIER_DECK_Y } = SURFACES;

  // 1. Salvaged Beveled Slatted Wooden Crates grounded cleanly on LOWER_DECK_Y (including stacked crate!)
  const addGroundedCrate = (id, baseCenter, rotY, size, surfaceY) => {
    addBeveledSlattedCrate(outpost, baseCenter, rotY, size, rng);
    const [hx, hz] = crateRotatedHalfExtents(size[0], size[2], rotY);
    registry.register({
      id,
      groupId: "pier_props",
      surfaceY,
      minX: baseCenter[0] - hx,
      maxX: baseCenter[0] + hx,
      minY: baseCenter[1],
      maxY: baseCenter[1] + size[1],
      minZ: baseCenter[2] - hz,
      maxZ: baseCenter[2] + hz,
    });
  };
  addGroundedCrate("props-crate-left-base", [-1.62, LOWER_DECK_Y, 0.92], 0.14, [0.62, 0.52, 0.54], LOWER_DECK_Y);
  addGroundedCrate("props-crate-left-top", [-1.58, LOWER_DECK_Y + 0.52, 0.90], -0.22, [0.46, 0.40, 0.44], LOWER_DECK_Y + 0.52);
  addGroundedCrate("props-crate-center", [-0.64, LOWER_DECK_Y, 0.98], -0.10, [0.54, 0.44, 0.48], LOWER_DECK_Y);

  // 2. Pier Stool-Crate + Lathe-Sculpted Organic Curled-Brim Woven Straw Sun Hat!
  const pierCrateH = 0.38;
  const pierCratePos = [1.34, PIER_DECK_Y, 3.38];
  addGroundedCrate("props-pier-stool-crate", pierCratePos, 0.24, [0.46, pierCrateH, 0.44], PIER_DECK_Y);

  const hatSurfaceY = PIER_DECK_Y + pierCrateH;
  const hatM = mat4TRS([pierCratePos[0], hatSurfaceY, pierCratePos[2]], [0, -0.38, 0]);
  const strawCol = [0.93, 0.81, 0.53, 0.96];
  // Gently curled wide straw brim + recessed crown + soft rounded dome (strictly >= hatSurfaceY!)
  outpost.addLathe(
    [
      { r: 0.165, y: 0.002 },
      { r: 0.245, y: 0.012 },
      { r: 0.300, y: 0.028 }, // wide outer brim tip (waveFn gently curls it up/down by <= 0.012)
      { r: 0.296, y: 0.036 },
      { r: 0.238, y: 0.024 },
      { r: 0.166, y: 0.018 }, // base of crown
      { r: 0.154, y: 0.072 },
      { r: 0.136, y: 0.128 },
      { r: 0.095, y: 0.156 },
      { r: 0.045, y: 0.165 },
      { r: 0.001, y: 0.166 },
    ],
    26,
    hatM,
    strawCol,
    MATERIALS.canvas,
    {
      uvVScale: 1.6,
      waveFn: (angle, r) => {
        const brimWeight = Math.max(0, (r - 0.17) / 0.13);
        const dy = (Math.sin(angle * 2.0 + 0.5) * 0.014 + Math.cos(angle * 3.0) * 0.006) * brimWeight * brimWeight;
        return Math.max(-0.010 * brimWeight, dy);
      },
    }
  );
  // Terracotta woven hat ribbon + fluttering knotted tail resting cleanly on the brim
  outpost.addLathe(
    [{ r: 0.167, y: 0.018 }, { r: 0.163, y: 0.050 }, { r: 0.158, y: 0.052 }],
    24,
    hatM,
    [0.78, 0.28, 0.20, 0.96],
    MATERIALS.clay
  );
  outpost.addFlatRibbon(
    [
      { pos: [pierCratePos[0] + 0.15, hatSurfaceY + 0.038, pierCratePos[2] + 0.06], width: 0.028, normal: [0, 1, 0] },
      { pos: [pierCratePos[0] + 0.24, hatSurfaceY + 0.034, pierCratePos[2] + 0.10], width: 0.026, normal: [0, 1, 0] },
      { pos: [pierCratePos[0] + 0.31, hatSurfaceY + 0.024, pierCratePos[2] + 0.14], width: 0.022, normal: [0, 1, 0] },
    ],
    [0.78, 0.28, 0.20, 0.96],
    MATERIALS.clay
  );
  registry.register({
    id: "props-pier-straw-hat",
    groupId: "pier_props",
    surfaceY: hatSurfaceY,
    minX: pierCratePos[0] - 0.30, maxX: pierCratePos[0] + 0.30,
    minY: hatSurfaceY, maxY: hatSurfaceY + 0.17,
    minZ: pierCratePos[2] - 0.30, maxZ: pierCratePos[2] + 0.30,
  });

  // 3. Curved Bamboo Fishing Rod + Lathe Brass Spinning Reel + Grounded Rubber Butt Cap + Lashed Holder!
  const rodButt = [1.03, PIER_DECK_Y + 0.014, 3.68];
  const rodRest = [1.11, 1.00, 3.92];
  const rodMid = [1.46, 1.72, 4.48];
  const rodTipLocal = [1.78, 2.02, 5.05];
  // Lashed rod holder tube + iron bracket fixed solidly to front pier mooring post (x=0.96, z=3.92)
  outpost.addBeveledBox([0.15, 0.036, 0.036], 0.005, mat4TRS([1.03, 0.96, 3.92]), [0.24, 0.24, 0.24, 0.95], MATERIALS.metal);
  outpost.addLathe(
    [{ r: 0.030, y: -0.09 }, { r: 0.036, y: 0.08 }, { r: 0.042, y: 0.095 }, { r: 0.032, y: 0.095 }],
    12,
    mat4TRS([1.10, 0.96, 3.92], [0.42, 0.14, -0.14]),
    [0.34, 0.30, 0.26, 0.94],
    MATERIALS.metal
  );
  // Rubber butt cap resting cleanly on PIER_DECK_Y
  outpost.addEllipsoid(0.022, 0.018, 0.022, 8, 6, mat4TRS(rodButt), [0.18, 0.18, 0.18, 0.96], MATERIALS.dark);
  outpost.addTube(
    [
      { pos: rodButt, radius: 0.017 },
      { pos: rodRest, radius: 0.0145 },
      { pos: rodMid, radius: 0.0105 },
      { pos: rodTipLocal, radius: 0.0048 },
    ],
    8,
    [0.84, 0.68, 0.40, 0.96],
    MATERIALS.crate
  );
  // Cork grip + lathe brass spinning reel near rod rest
  outpost.addCylinder(0.020, 0.020, 0.18, 10, mat4TRS([1.07, 0.72, 3.80], [0.40, 0.14, -0.14]), [0.76, 0.56, 0.34, 0.94], MATERIALS.clay);
  outpost.addLathe(
    [{ r: 0.001, y: -0.022 }, { r: 0.040, y: -0.020 }, { r: 0.028, y: 0.0 }, { r: 0.040, y: 0.020 }, { r: 0.001, y: 0.022 }],
    14,
    mat4TRS([1.15, 0.88, 3.89], [0, 0.25, Math.PI / 2]),
    [0.72, 0.56, 0.28, 0.98],
    MATERIALS.brass
  );
  // Taut white fishing line descending gracefully from propped rod tip down to floating bobber
  outpost.addTube(
    [
      { pos: rodTipLocal, radius: 0.0032 },
      { pos: [rodTipLocal[0], 1.10, rodTipLocal[2] + 0.04], radius: 0.0028 },
      { pos: [rodTipLocal[0], 0.14, rodTipLocal[2] + 0.06], radius: 0.0028 },
    ],
    4,
    [0.95, 0.96, 0.94, 0.92],
    MATERIALS.canvas
  );

  // 4. Lathe-Sculpted Enamel Coastal Camp Mug with Curved Loop Handle (grounded at PIER_DECK_Y)
  const mugPos = [1.68, PIER_DECK_Y, 3.66];
  outpost.addLathe(
    [
      { r: 0.001, y: 0.0 }, { r: 0.039, y: 0.0 }, { r: 0.042, y: 0.010 },
      { r: 0.044, y: 0.088 }, { r: 0.047, y: 0.095 }, { r: 0.040, y: 0.095 }, { r: 0.038, y: 0.015 },
    ],
    16,
    mat4TRS(mugPos),
    [0.94, 0.91, 0.85, 0.97],
    MATERIALS.ceramicGlaze
  );
  // Cobalt-blue rolled enamel rim + curved handle
  outpost.addLathe(
    [{ r: 0.044, y: 0.086 }, { r: 0.048, y: 0.094 }, { r: 0.045, y: 0.098 }, { r: 0.039, y: 0.096 }],
    16,
    mat4TRS(mugPos),
    [0.16, 0.46, 0.62, 0.98],
    MATERIALS.ceramicGlaze
  );
  outpost.addTube(
    [
      { pos: [mugPos[0] + 0.042, mugPos[1] + 0.076, mugPos[2]], radius: 0.006 },
      { pos: [mugPos[0] + 0.072, mugPos[1] + 0.068, mugPos[2]], radius: 0.006 },
      { pos: [mugPos[0] + 0.074, mugPos[1] + 0.036, mugPos[2]], radius: 0.006 },
      { pos: [mugPos[0] + 0.041, mugPos[1] + 0.024, mugPos[2]], radius: 0.006 },
    ],
    6,
    [0.94, 0.91, 0.85, 0.97],
    MATERIALS.ceramicGlaze
  );
  registry.register({
    id: "props-pier-enamel-mug",
    groupId: "pier_props",
    surfaceY: PIER_DECK_Y,
    minX: mugPos[0] - 0.050, maxX: mugPos[0] + 0.080,
    minY: PIER_DECK_Y, maxY: PIER_DECK_Y + 0.10,
    minZ: mugPos[2] - 0.050, maxZ: mugPos[2] + 0.050,
  });

  // 5. Lathe-Sculpted Vintage Turquoise Watering Can grounded on LOWER_DECK_Y in front of garden bed!
  const canPos = [1.54, LOWER_DECK_Y, 1.20];
  const canCol = [0.20, 0.62, 0.64, 0.96];
  outpost.addLathe(
    [
      { r: 0.001, y: 0.0 }, { r: 0.125, y: 0.0 }, { r: 0.130, y: 0.014 },
      { r: 0.118, y: 0.230 }, { r: 0.124, y: 0.244 }, { r: 0.108, y: 0.244 },
      { r: 0.105, y: 0.215 }, { r: 0.001, y: 0.215 },
    ],
    18,
    mat4TRS(canPos),
    canCol,
    MATERIALS.metal
  );
  // Long angled spout + lathe brass sprinkler rose head + sweeping arched handle
  outpost.addTube(
    [
      { pos: [canPos[0] + 0.105, canPos[1] + 0.055, canPos[2] + 0.03], radius: 0.022 },
      { pos: [canPos[0] + 0.240, canPos[1] + 0.195, canPos[2] + 0.08], radius: 0.014 },
      { pos: [canPos[0] + 0.295, canPos[1] + 0.250, canPos[2] + 0.10], radius: 0.011 },
    ],
    8,
    canCol,
    MATERIALS.metal
  );
  outpost.addLathe(
    [{ r: 0.012, y: 0.0 }, { r: 0.038, y: 0.038 }, { r: 0.040, y: 0.046 }, { r: 0.001, y: 0.048 }],
    12,
    mat4TRS([canPos[0] + 0.295, canPos[1] + 0.250, canPos[2] + 0.10], [0.35, 0.25, -0.82]),
    [0.78, 0.62, 0.30, 0.98],
    MATERIALS.brass
  );
  outpost.addTube(
    [
      { pos: [canPos[0] - 0.105, canPos[1] + 0.07, canPos[2] - 0.02], radius: 0.011 },
      { pos: [canPos[0] - 0.185, canPos[1] + 0.18, canPos[2] - 0.04], radius: 0.011 },
      { pos: [canPos[0] - 0.140, canPos[1] + 0.29, canPos[2] - 0.03], radius: 0.011 },
      { pos: [canPos[0] + 0.020, canPos[1] + 0.31, canPos[2] + 0.01], radius: 0.011 },
      { pos: [canPos[0] + 0.095, canPos[1] + 0.23, canPos[2] + 0.03], radius: 0.011 },
    ],
    7,
    canCol,
    MATERIALS.metal
  );
  registry.register({
    id: "props-watering-can",
    groupId: "pier_props",
    surfaceY: LOWER_DECK_Y,
    minX: canPos[0] - 0.19, maxX: canPos[0] + 0.22,
    minY: LOWER_DECK_Y, maxY: LOWER_DECK_Y + 0.32,
    minZ: canPos[2] - 0.14, maxZ: canPos[2] + 0.14,
  });

  // 6. Lathe Hooped Wooden Stave Catch Bucket + Pier Fish-Drying Rack + Fresh Catch!
  const bucketPos = [1.82, PIER_DECK_Y, 3.04];
  outpost.addLathe(
    [
      { r: 0.001, y: 0.0 }, { r: 0.135, y: 0.0 },
      { r: 0.146, y: 0.06 }, { r: 0.154, y: 0.07 }, { r: 0.148, y: 0.08 }, // lower iron band
      { r: 0.165, y: 0.21 }, { r: 0.173, y: 0.22 }, { r: 0.167, y: 0.23 }, // upper iron band
      { r: 0.172, y: 0.28 }, { r: 0.152, y: 0.28 }, { r: 0.144, y: 0.23 },
    ],
    16,
    mat4TRS(bucketPos),
    [0.66, 0.52, 0.36, 0.90],
    MATERIALS.crate
  );
  registry.register({
    id: "props-pier-catch-bucket",
    groupId: "pier_props",
    surfaceY: PIER_DECK_Y,
    minX: bucketPos[0] - 0.174, maxX: bucketPos[0] + 0.174,
    minY: PIER_DECK_Y, maxY: PIER_DECK_Y + 0.28,
    minZ: bucketPos[2] - 0.174, maxZ: bucketPos[2] + 0.174,
  });

  // Fish drying rack grounded cleanly on PIER_DECK_Y (shifted cleanly forward onto pier planks!)
  const rackX = 2.04;
  for (const rz of [1.90, 2.56]) {
    outpost.addCylinder(0.024, 0.028, 0.86, 8, mat4TRS([rackX, PIER_DECK_Y + 0.43, rz]), [0.76, 0.66, 0.52, 0.92], MATERIALS.salt);
  }
  outpost.addCylinder(0.018, 0.018, 0.74, 8, mat4TRS([rackX, PIER_DECK_Y + 0.84, 2.23], [Math.PI / 2, 0, 0]), [0.80, 0.70, 0.56, 0.94], MATERIALS.salt);
  registry.register({
    id: "props-fish-drying-rack",
    groupId: "pier_props",
    surfaceY: PIER_DECK_Y,
    minX: rackX - 0.06, maxX: rackX + 0.06,
    minY: PIER_DECK_Y, maxY: PIER_DECK_Y + 0.88,
    minZ: 1.86, maxZ: 2.60,
  });

  addPierCatchFish(outpost, [bucketPos[0], bucketPos[1] + 0.14, bucketPos[2]], [rackX, PIER_DECK_Y + 0.82, 2.23]);

  // 7. Lathe-Sculpted Red-and-White Cork Fishing Bobber (animated in world water!)
  bobber.addLathe(
    [
      { r: 0.001, y: -0.075 }, { r: 0.032, y: -0.055 }, { r: 0.056, y: -0.008 }, { r: 0.058, y: 0.002 },
    ],
    14,
    mat4TRS([0, 0, 0]),
    [0.95, 0.92, 0.86, 0.96],
    MATERIALS.clay
  );
  bobber.addLathe(
    [
      { r: 0.058, y: 0.002 }, { r: 0.055, y: 0.035 }, { r: 0.036, y: 0.068 }, { r: 0.010, y: 0.082 },
    ],
    14,
    mat4TRS([0, 0, 0]),
    [0.82, 0.24, 0.16, 0.96],
    MATERIALS.clay
  );
  bobber.addCylinder(0.007, 0.009, 0.11, 8, mat4TRS([0, 0.125, 0]), [0.86, 0.76, 0.56, 0.96], MATERIALS.clay);

  return { rodTipLocal };
}
