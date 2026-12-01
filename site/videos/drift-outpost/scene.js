// LAYER 1 — SCENE ("场景"): Drift Outpost Floating Sanctuary Physical World
// Cleanly composed from 8 independent high-craft modular asset files under ./models/:
//   1. models/deck.js           — Pontoon oil drums, chamfered planks, pier, stilts, stairs
//   2. models/cabin.js          — Quonset corrugated arch, curved bulkheads, porthole, window, half-open door
//   3. models/interior.js       — 3-tier oak bookshelf, 16 books, desk, logbook, compass, bottles
//   4. models/machinery.js      — Cloth sail wind turbine & timber salvage jib crane
//   5. models/botanical.js      — Mediterranean olive tree, garden beds, lathe planters, ivy
//   6. models/pier-props.js     — Wavy straw sun hat, bamboo fishing rod, mug, watering can, bucket
//   7. models/lighting-ropes.js — Brass hurricane lanterns, festoon bulbs & pennant bunting
//   8. models/wildlife.js       — Gliding coastal seagulls & refracted underwater fish ecology

import {
  clamp,
  createRng,
  lerp,
  mat4Multiply,
  mat4TRS,
  sampleOceanHeight,
  sampleRaftMotion,
  smoothstep,
  transformPoint,
  v3Normalize,
} from "../../video/gfx/math.js";
import { MeshBuilder } from "../../video/gfx/mesh.js";
import { LEAF_INSTANCE_FLOATS } from "../../video/gfx/shaders.js";

import { MODEL_CATALOG, createModelRegistry } from "./models/layout.js";
import { buildDeckModel } from "./models/deck.js";
import { buildCabinModel } from "./models/cabin.js";
import { buildInteriorModel } from "./models/interior.js";
import { buildMachineryModel } from "./models/machinery.js";
import { buildBotanicalModel } from "./models/botanical.js";
import { buildPierPropsModel } from "./models/pier-props.js";
import { buildLightingAndRopesModel } from "./models/lighting-ropes.js";
import { buildWildlifeKit } from "./models/wildlife.js";

export { MODEL_CATALOG };

export const DEFAULT_SCENE_ENV = {
  sunElevation: 0.44,  // 0.05 (golden sunset) .. 0.68 (bright coastal afternoon)
  swellHeight: 1.25,   // 0.25 .. 2.8 m
  windSpeed: 9.0,      // 2.0 .. 16.0 m/s
  fogScale: 0.85,      // 0.4 .. 2.0
  lanternGlow: 0.65,   // 0.0 .. 1.5
};

/**
 * Evaluate physical coastal atmosphere lighting from live Scene env controls.
 * Smoothly shifts from luminous Mediterranean afternoon -> warm golden late-afternoon -> rose-amber sunset!
 */
export function evaluateAtmosphere(env = DEFAULT_SCENE_ENV) {
  const el = clamp(env.sunElevation ?? DEFAULT_SCENE_ENV.sunElevation, 0.05, 0.68);
  const golden = clamp(1.0 - smoothstep(0.08, 0.42, el), 0, 1);
  const dusk = golden * 0.72;

  const sunDir = v3Normalize([
    lerp(0.62, 0.82, golden),
    el,
    lerp(0.56, 0.36, golden),
  ]);
  const sunIntensity = lerp(2.95, 2.35, golden);

  const sunCol = [
    lerp(1.36, 1.72, golden),
    lerp(1.26, 0.96, golden),
    lerp(1.08, 0.50, golden),
  ];
  const skyZenith = [
    lerp(0.032, 0.045, golden),
    lerp(0.285, 0.155, golden),
    lerp(0.720, 0.460, golden),
  ];
  const skyHorizon = [
    lerp(0.62, 0.94, golden),
    lerp(0.86, 0.64, golden),
    lerp(0.95, 0.48, golden),
  ];
  const waterShallow = [
    lerp(0.024, 0.028, golden),
    lerp(0.415, 0.255, golden),
    lerp(0.485, 0.275, golden),
  ];
  const waterDeep = [
    lerp(0.005, 0.006, golden),
    lerp(0.125, 0.072, golden),
    lerp(0.285, 0.175, golden),
  ];

  const lanternBoost = clamp(env.lanternGlow ?? DEFAULT_SCENE_ENV.lanternGlow, 0, 1.8);
  const shelterLampPower = (2.2 + golden * 2.6) * lanternBoost;
  const pierLampPower = (0.50 + golden * 1.8) * lanternBoost;
  const bulbGlowBoost = (0.55 + golden * 2.8) * lanternBoost;

  return {
    dusk,
    sunDir,
    sunIntensity,
    sunCol,
    skyZenith,
    skyHorizon,
    waterShallow,
    waterDeep,
    shelterLampPower,
    pierLampPower,
    bulbGlowBoost,
    exposure: lerp(1.02, 1.12, golden),
    bloom: lerp(0.15, 0.24, golden),
    fadeAlpha: 1.0,
  };
}

/**
 * Pure CPU scene geometry & AABB placement assembly (usable both by WebGPU renderer
 * and headless Node unit tests for automated collision & geometry validation!).
 */
export function buildDriftSceneGeometry() {
  const rng = createRng(90210);
  const registry = createModelRegistry();

  const outpost = new MeshBuilder();
  const rotor = new MeshBuilder();
  const hoistCrate = new MeshBuilder();
  const bobber = new MeshBuilder();
  const lanterns = new MeshBuilder();
  const leafFloats = [];

  buildDeckModel({ outpost, rng, registry });
  const cabinAnchors = buildCabinModel({ outpost, registry });
  buildInteriorModel({ outpost, registry, cabinAnchors });
  const machineryAnchors = buildMachineryModel({ outpost, rotor, hoistCrate, rng, registry });
  buildBotanicalModel({ outpost, leafFloats, rng, registry, cabinAnchors });
  const pierAnchors = buildPierPropsModel({ outpost, bobber, rng, registry });
  buildLightingAndRopesModel({ outpost, lanterns, registry, cabinAnchors, machineryAnchors });

  return {
    outpost,
    rotor,
    hoistCrate,
    bobber,
    lanterns,
    leafFloats,
    leafCount: leafFloats.length / LEAF_INSTANCE_FLOATS,
    registry,
    anchors: {
      mastHub: machineryAnchors.mastHub,
      craneTip: machineryAnchors.craneTip,
      rodTipLocal: pierAnchors.rodTipLocal,
      awningCorners: cabinAnchors.awningCorners,
    },
  };
}

/**
 * Build & upload the full Drift Outpost GPU scene from the 8 modular model builders.
 */
export function buildDriftScene(renderer) {
  const geom = buildDriftSceneGeometry();
  const wildlife = buildWildlifeKit(renderer);
  const { mastHub, craneTip, rodTipLocal } = geom.anchors;

  return {
    outpostMesh: renderer.uploadMesh(geom.outpost, "drift-outpost-main"),
    rotorMesh: renderer.uploadMesh(geom.rotor, "drift-outpost-rotor"),
    hoistCrateMesh: renderer.uploadMesh(geom.hoistCrate, "drift-outpost-hoist"),
    bobberMesh: renderer.uploadMesh(geom.bobber, "drift-outpost-bobber"),
    lanternsMesh: renderer.uploadMesh(geom.lanterns, "drift-outpost-lanterns"),
    wildlife,
    foliage: renderer.uploadFoliage(new Float32Array(geom.leafFloats), geom.leafCount),
    registry: geom.registry,
    mastHub,
    craneTip,
    rodTipLocal,

    evaluate(t, env = DEFAULT_SCENE_ENV) {
      const swellScale = clamp(env.swellHeight ?? DEFAULT_SCENE_ENV.swellHeight, 0.25, 2.8);
      const windScale = clamp((env.windSpeed ?? DEFAULT_SCENE_ENV.windSpeed) / 9.0, 0.2, 2.0);
      const tod = evaluateAtmosphere(env);

      const raftRaw = sampleRaftMotion(t);
      const raftY = raftRaw.y * swellScale;
      const raftPitch = raftRaw.pitch * swellScale;
      const raftRoll = raftRaw.roll * swellScale;
      const raftMatrix = mat4TRS([0, raftY, 0], [raftPitch, 0, raftRoll]);

      const rotorMatrix = mat4Multiply(
        raftMatrix,
        mat4TRS([mastHub[0], mastHub[1], mastHub[2] + 0.16], [0, 0, -t * 1.15 * windScale])
      );
      const swayX = Math.sin(t * 1.45) * 0.075 * windScale;
      const swayZ = Math.cos(t * 1.15) * 0.055 * windScale;
      const hoistMatrix = mat4Multiply(raftMatrix, mat4TRS(craneTip, [swayX, Math.sin(t * 0.65) * 0.22, swayZ]));

      const tipWorld = transformPoint(raftMatrix, [rodTipLocal[0], rodTipLocal[1], rodTipLocal[2] + 0.06]);
      const bobWorldX = tipWorld[0];
      const bobWorldZ = tipWorld[2];
      const bobY = sampleOceanHeight(bobWorldX, bobWorldZ, t) * swellScale + 0.015;
      const bobberMatrix = mat4TRS([bobWorldX, bobY, bobWorldZ], [Math.sin(t * 3.0) * 0.10, 0, Math.cos(t * 2.5) * 0.09]);

      const { fishDraws, gullDraws } = wildlife.evaluate(t, [bobWorldX, bobWorldZ]);

      return {
        tod,
        raftY,
        raftMatrix,
        lampWorld0: transformPoint(raftMatrix, [-0.52, 2.74, 0.08]),
        lampWorld1: transformPoint(raftMatrix, [1.92, 0.62, 3.44]),
        bobberXZ: [bobWorldX, bobWorldZ, 0.85],
        drawList: [
          ...fishDraws,
          { mesh: this.outpostMesh, matrix: raftMatrix, tint: [1, 1, 1, 0] },
          { mesh: this.rotorMesh, matrix: rotorMatrix, tint: [1, 1, 1, 0] },
          { mesh: this.hoistCrateMesh, matrix: hoistMatrix, tint: [1, 1, 1, 0] },
          { mesh: this.lanternsMesh, matrix: raftMatrix, tint: [1, 1, 1, tod.bulbGlowBoost] },
          { mesh: this.bobberMesh, matrix: bobberMatrix, tint: [1, 1, 1, 0] },
          ...gullDraws,
        ],
        foliageDraws: [{ foliage: this.foliage, matrix: raftMatrix }],
      };
    },

    destroy() {
      this.outpostMesh?.destroy();
      this.rotorMesh?.destroy();
      this.hoistCrateMesh?.destroy();
      this.bobberMesh?.destroy();
      this.lanternsMesh?.destroy();
      this.wildlife?.destroy();
      this.foliage?.destroy();
    },
  };
}
