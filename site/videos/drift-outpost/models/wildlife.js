// MODEL 8: Coastal Seagulls (gliding articulated wing-flap kit) & Refracted Underwater Fish Ecology!

import { mat4Multiply, mat4TRS } from "../../../video/gfx/math.js";
import { MeshBuilder, TEX_TERRACOTTA } from "../../../video/gfx/mesh.js";
import { buildFishEcology } from "../../../video/gfx/fish.js";

const GULL_SPECS = [
  { cx: -1.6, cz: -4.2, rx: 5.4, rz: 4.2, y: 7.4, speed: 0.36, phase: 0.5, scale: 1.0 },
  { cx: 1.2, cz: -6.8, rx: 6.2, rz: 4.8, y: 8.6, speed: 0.31, phase: 2.6, scale: 0.88 },
  { cx: -3.2, cz: -8.5, rx: 7.5, rz: 5.2, y: 9.4, speed: 0.27, phase: 4.2, scale: 0.82 },
  { cx: 3.4, cz: -12.0, rx: 8.2, rz: 5.5, y: 8.1, speed: 0.24, phase: 1.4, scale: 0.76 },
];

export function buildSeagullGeometry() {
  const bodyB = new MeshBuilder();
  const wingLB = new MeshBuilder();
  const wingRB = new MeshBuilder();
  const featherMat = { texLayer: TEX_TERRACOTTA, roughness: 0.78 };
  const whiteCol = [0.96, 0.95, 0.92, 1.0];
  const slateCol = [0.24, 0.28, 0.34, 0.96];
  const beakCol = [0.90, 0.54, 0.18, 1.0];

  bodyB.addEllipsoid(0.085, 0.072, 0.22, 12, 8, mat4TRS([0, 0, 0]), whiteCol, featherMat);
  bodyB.addEllipsoid(0.058, 0.056, 0.078, 10, 8, mat4TRS([0, 0.032, 0.21]), whiteCol, featherMat);
  bodyB.addCylinder(0.004, 0.024, 0.095, 8, mat4TRS([0, 0.022, 0.30], [Math.PI / 2, 0, 0]), beakCol, featherMat);
  bodyB.addBeveledBox([0.14, 0.018, 0.16], 0.004, mat4TRS([0, 0.01, -0.24], [0.12, 0, 0]), whiteCol, featherMat);

  const buildWing = (b, side) => {
    b.addBeveledBox([0.36, 0.022, 0.16], 0.005, mat4TRS([side * 0.18, 0.015, 0.02], [0, -side * 0.12, side * 0.10]), whiteCol, featherMat);
    b.addBeveledBox([0.32, 0.018, 0.12], 0.004, mat4TRS([side * 0.48, -0.01, -0.03], [0, -side * 0.28, -side * 0.14]), slateCol, featherMat);
  };
  buildWing(wingLB, -1);
  buildWing(wingRB, 1);

  return { bodyB, wingLB, wingRB };
}

export function buildWildlifeKit(renderer) {
  const { bodyB, wingLB, wingRB } = buildSeagullGeometry();
  const seagullKit = {
    bodyMesh: renderer.uploadMesh(bodyB, "seagull-body"),
    wingLMesh: renderer.uploadMesh(wingLB, "seagull-wing-l"),
    wingRMesh: renderer.uploadMesh(wingRB, "seagull-wing-r"),
    destroy() {
      this.bodyMesh?.destroy();
      this.wingLMesh?.destroy();
      this.wingRMesh?.destroy();
    },
  };
  const fishEcology = buildFishEcology(renderer);

  return {
    seagullKit,
    fishEcology,
    evaluate(t, bobWorldXZ) {
      const fishFrame = fishEcology.evalFish(t, bobWorldXZ, {
        panicScatter: 0,
        bioShoal: 0,
        enableAmbientLeap: false,
      });

      const gullDraws = [];
      for (const g of GULL_SPECS) {
        const ang = t * g.speed + g.phase;
        const gx = g.cx + Math.cos(ang) * g.rx;
        const gz = g.cz + Math.sin(ang) * g.rz;
        const gy = g.y + Math.sin(t * 1.3 + g.phase) * 0.25;
        const heading = Math.atan2(-Math.sin(ang) * g.rx, Math.cos(ang) * g.rz);
        const flap = Math.sin(t * 6.2 + g.phase * 3.0) * 0.30 * (0.45 + 0.55 * Math.max(0, Math.sin(t * 1.1 + g.phase)));
        const gullM = mat4TRS([gx, gy, gz], [0.05, heading, -0.22], [g.scale, g.scale, g.scale]);
        gullDraws.push(
          { mesh: seagullKit.bodyMesh, matrix: gullM, tint: [1, 1, 1, 0] },
          { mesh: seagullKit.wingLMesh, matrix: mat4Multiply(gullM, mat4TRS([-0.04, 0.02, 0.02], [0, 0, flap])), tint: [1, 1, 1, 0] },
          { mesh: seagullKit.wingRMesh, matrix: mat4Multiply(gullM, mat4TRS([0.04, 0.02, 0.02], [0, 0, -flap])), tint: [1, 1, 1, 0] }
        );
      }

      return { fishDraws: fishFrame.draws, gullDraws };
    },
    destroy() {
      seagullKit.destroy();
      fishEcology.destroy();
    },
  };
}
