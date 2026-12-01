// Spatial Surface Anchors, Shared Materials, Model Catalog & Automated AABB Collision Validator
// Guarantees every prop rests cleanly on its declared support surface (y = 0 grounded pivot)
// with ZERO floor-sinking, ZERO prop-vs-prop interpenetration, and ZERO cabin-arch clipping!

import {
  TEX_CORRUGATED,
  TEX_CRATE_WOOD,
  TEX_DARK_BARK,
  TEX_LAGOON_PAINT,
  TEX_SAIL_CANVAS,
  TEX_SALTWOOD,
  TEX_SOLAR_METAL,
  TEX_TERRACOTTA,
} from "../../../video/gfx/mesh.js";

// Exact support surface elevations in raft-local coordinates (meters)
export const SURFACES = {
  LOWER_DECK_Y: 0.3925,    // exact top surface of main lower salvage deck planks (0.35 + 0.085/2)
  PIER_DECK_Y: 0.420,      // exact top surface of cantilevered pier planks (0.38 + 0.08/2)
  UPPER_DECK_Y: 1.630,     // exact top surface of elevated workshop porch deck (1.56 + 0.14/2)
  UPPER_DECK_CENTER_Y: 1.56,
  WINDOW_SILL_Y: 2.342,    // exact top surface of right timber window sill
  CABIN_ARCH: {
    cx: -1.08,
    y0: 1.630,
    cz: -0.62,
    rx: 1.56,
    ry: 1.98,
    innerRx: 1.505,
    innerRy: 1.925,
    len: 2.32,
    fz: -0.62 + 2.32 * 0.47, // +0.4704
    bz: -0.62 - 2.32 * 0.47, // -1.7104
  },
};

export const MATERIALS = {
  salt: { texLayer: TEX_SALTWOOD, roughness: 0.84, uvScale: 0.48 },
  crate: { texLayer: TEX_CRATE_WOOD, roughness: 0.82, uvScale: 0.80 },
  clay: { texLayer: TEX_TERRACOTTA, roughness: 0.78, uvScale: 0.85 },
  ceramicGlaze: { texLayer: TEX_TERRACOTTA, roughness: 0.22, uvScale: 0.85 },
  metal: { texLayer: TEX_CORRUGATED, roughness: 0.38, uvScale: 0.55 },
  copper: { texLayer: TEX_CORRUGATED, roughness: 0.30, uvScale: 0.45 },
  brass: { texLayer: TEX_CORRUGATED, roughness: 0.24, uvScale: 0.45 },
  canvas: { texLayer: TEX_SAIL_CANVAS, roughness: 0.88, uvU: 1.4, uvV: 1.4 },
  solar: { texLayer: TEX_SOLAR_METAL, roughness: 0.18, uvScale: 0.95 },
  dark: { texLayer: TEX_DARK_BARK, roughness: 0.90, uvScale: 0.65 },
  lagoon: { texLayer: TEX_LAGOON_PAINT, roughness: 0.78, uvScale: 0.46 },
  glass: { texLayer: TEX_TERRACOTTA, roughness: 0.045, emissive: 0.38 },
  glassFloat: { texLayer: TEX_TERRACOTTA, roughness: 0.055, emissive: 0.06 },
  rope: { texLayer: TEX_TERRACOTTA, roughness: 0.92 },
};

// 8 Inspectable Modular Model Groups (exposed in /studio Director -> Scene for 1-click focus inspection!)
export const MODEL_CATALOG = [
  {
    id: "deck",
    label: { en: "Pontoon Deck & Pier", zh: "浮筒甲板与栈桥" },
    focusOrbit: { yaw: 0.38, pitch: 0.24, radius: 9.8, target: [0.0, 0.85, 0.85] },
  },
  {
    id: "cabin",
    label: { en: "Quonset Arch Cabin", zh: "海蓝拱形小屋" },
    focusOrbit: { yaw: 0.26, pitch: 0.16, radius: 6.2, target: [-1.05, 2.55, 0.05] },
  },
  {
    id: "interior",
    label: { en: "Bookshelf & Interior", zh: "室内书架与家具" },
    focusOrbit: { yaw: 0.14, pitch: 0.12, radius: 4.1, target: [-0.52, 2.58, 0.12] },
  },
  {
    id: "machinery",
    label: { en: "Windmill & Crane", zh: "帆布风车与吊机" },
    focusOrbit: { yaw: -0.32, pitch: 0.22, radius: 9.2, target: [-2.45, 3.65, -0.35] },
  },
  {
    id: "botanical",
    label: { en: "Olive Tree & Planters", zh: "橄榄树与盆栽群" },
    focusOrbit: { yaw: 0.58, pitch: 0.20, radius: 8.6, target: [1.35, 3.25, -0.55] },
  },
  {
    id: "pier_props",
    label: { en: "Pier Hat, Rod & Props", zh: "栈桥草帽与渔具" },
    focusOrbit: { yaw: 0.54, pitch: 0.24, radius: 4.6, target: [1.48, 0.85, 3.25] },
  },
  {
    id: "lighting",
    label: { en: "Brass Lanterns & Flags", zh: "黄铜马灯与彩旗" },
    focusOrbit: { yaw: 0.12, pitch: 0.16, radius: 5.2, target: [-0.75, 2.85, 0.55] },
  },
  {
    id: "wildlife",
    label: { en: "Seagulls & Fish", zh: "海鸥与水下鱼群" },
    focusOrbit: { yaw: 0.22, pitch: 0.34, radius: 11.5, target: [0.45, 0.65, 2.25] },
  },
];

export function createModelRegistry() {
  const placements = [];
  return {
    placements,
    /**
     * Register a grounded prop or structural component with its exact raft-local AABB
     * so automated tests can guarantee zero floor-sinking and zero prop interpenetration!
     */
    register({
      id,
      groupId,
      surfaceY = null,
      minX, maxX, minY, maxY, minZ, maxZ,
      insideArch = false,
      allowOverlap = false,
    }) {
      placements.push({
        id,
        groupId,
        surfaceY,
        aabb: { minX, maxX, minY, maxY, minZ, maxZ },
        insideArch,
        allowOverlap,
      });
    },
  };
}

export function aabbOverlapVolume(a, b, tolerance = 0.004) {
  const ox = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) - tolerance;
  const oy = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) - tolerance;
  const oz = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ) - tolerance;
  if (ox > 0 && oy > 0 && oz > 0) {
    return { ox, oy, oz, vol: ox * oy * oz };
  }
  return null;
}

/**
 * Validate all registered prop placements against:
 *  1) Surface grounding (no prop sinking below its support deck/sill by > 2mm)
 *  2) Pairwise AABB collisions (no two solid props interpenetrating by > 4mm)
 *  3) Inner Quonset arch clearance for interior/arch-bounded items
 */
export function validateSceneCollisions(placements) {
  const issues = [];
  const arch = SURFACES.CABIN_ARCH;

  for (const p of placements) {
    if (p.surfaceY !== null && p.aabb.minY < p.surfaceY - 0.002) {
      issues.push(
        `Sinking prop "${p.id}": minY=${p.aabb.minY.toFixed(4)} < surfaceY=${p.surfaceY.toFixed(4)}`
      );
    }
    if (p.insideArch) {
      const checkCorners = [
        [p.aabb.minX, p.aabb.maxY],
        [p.aabb.maxX, p.aabb.maxY],
      ];
      for (const [cx, cy] of checkCorners) {
        const dx = (cx - arch.cx) / arch.innerRx;
        const dy = Math.max(0, cy - arch.y0) / arch.innerRy;
        const ell = dx * dx + dy * dy;
        if (ell > 1.02) {
          issues.push(
            `Arch penetration "${p.id}" at (${cx.toFixed(2)}, ${cy.toFixed(2)}): ellipse=${ell.toFixed(3)} > 1.0`
          );
        }
      }
    }
  }

  for (let i = 0; i < placements.length; i++) {
    const a = placements[i];
    if (a.allowOverlap) continue;
    for (let j = i + 1; j < placements.length; j++) {
      const b = placements[j];
      if (b.allowOverlap) continue;
      const ov = aabbOverlapVolume(a.aabb, b.aabb, 0.004);
      if (ov) {
        issues.push(
          `Collision "${a.id}" <-> "${b.id}" (overlap dx=${ov.ox.toFixed(3)}, dy=${ov.oy.toFixed(3)}, dz=${ov.oz.toFixed(3)})`
        );
      }
    }
  }

  return issues;
}

export function pushLeafCard(arr, pos, rightDir, upDir, scale, layer, windWeight, crownNormal, tintShift) {
  arr.push(
    pos[0], pos[1], pos[2], scale,
    rightDir[0], rightDir[1], rightDir[2], layer,
    upDir[0], upDir[1], upDir[2], windWeight,
    crownNormal[0], crownNormal[1], crownNormal[2], tintShift
  );
}
