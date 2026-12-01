import test from "node:test";
import assert from "node:assert/strict";
import { buildDriftSceneGeometry, MODEL_CATALOG } from "../site/videos/drift-outpost/scene.js";
import { SURFACES, validateSceneCollisions } from "../site/videos/drift-outpost/models/layout.js";
import { buildSeagullGeometry } from "../site/videos/drift-outpost/models/wildlife.js";
import { MeshBuilder, VERTEX_FLOATS } from "../site/video/gfx/mesh.js";

function assertValidMeshBuilder(builder, name) {
  assert.ok(builder.vertexCount > 0, `${name} should have vertices`);
  assert.ok(builder.indices.length > 0, `${name} should have indices`);
  assert.equal(builder.indices.length % 3, 0, `${name} indices must form triangles`);
  assert.equal(builder.verts.length, builder.vertexCount * VERTEX_FLOATS, `${name} vertex stride mismatch`);

  for (let i = 0; i < builder.verts.length; i++) {
    assert.ok(Number.isFinite(builder.verts[i]), `${name} has non-finite vertex float at ${i}`);
  }
  for (let i = 0; i < builder.indices.length; i++) {
    const idx = builder.indices[i];
    assert.ok(idx >= 0 && idx < builder.vertexCount, `${name} index ${idx} out of bounds [0, ${builder.vertexCount})`);
  }
}

test("MODEL_CATALOG defines all 8 modular asset groups with bilingual labels and focus orbits", () => {
  assert.equal(MODEL_CATALOG.length, 8);
  const ids = new Set();
  for (const m of MODEL_CATALOG) {
    assert.ok(m.id && !ids.has(m.id), `duplicate or empty model id: ${m.id}`);
    ids.add(m.id);
    assert.ok(m.label?.en && m.label?.zh, `missing bilingual label for ${m.id}`);
    assert.ok(m.focusOrbit && Array.isArray(m.focusOrbit.target) && m.focusOrbit.target.length === 3);
    assert.ok(Number.isFinite(m.focusOrbit.yaw) && Number.isFinite(m.focusOrbit.pitch) && m.focusOrbit.radius > 1.5);
  }
});

test("Drift Outpost modular scene geometry has zero NaNs, valid indices, and rich foliage", () => {
  const geom = buildDriftSceneGeometry();
  assertValidMeshBuilder(geom.outpost, "outpost");
  assertValidMeshBuilder(geom.rotor, "rotor");
  assertValidMeshBuilder(geom.hoistCrate, "hoistCrate");
  assertValidMeshBuilder(geom.bobber, "bobber");
  assertValidMeshBuilder(geom.lanterns, "lanterns");

  assert.ok(geom.leafCount >= 700, `expected >= 700 leaf cards, got ${geom.leafCount}`);
  for (let i = 0; i < geom.leafFloats.length; i++) {
    assert.ok(Number.isFinite(geom.leafFloats[i]), `non-finite foliage float at ${i}`);
  }

  const gull = buildSeagullGeometry();
  assertValidMeshBuilder(gull.bodyB, "seagull-body");
  assertValidMeshBuilder(gull.wingLB, "seagull-wing-l");
  assertValidMeshBuilder(gull.wingRB, "seagull-wing-r");
});

test("Drift Outpost grounded props have ZERO floor-sinking, ZERO AABB collisions, and ZERO arch clipping", () => {
  const geom = buildDriftSceneGeometry();
  assert.ok(geom.registry.placements.length >= 20, `expected >= 20 registered grounded props, got ${geom.registry.placements.length}`);

  const issues = validateSceneCollisions(geom.registry.placements);
  assert.deepEqual(issues, [], `Found scene placement/collision issues:\n${issues.join("\n")}`);
});

test("Sail canvas awning clears the Quonset arch roof and iron rim ribs at EVERY vertex", () => {
  const geom = buildDriftSceneGeometry();
  const ac = geom.anchors.awningCorners;
  assert.ok(ac, "awningCorners anchor should be exposed");

  const cloth = new MeshBuilder();
  cloth.addBillowingCloth(ac.poleA, ac.poleB, ac.poleBackB, ac.poleBackA, 16, 12, ac.sagY, ac.pillowDir);

  const arch = SURFACES.CABIN_ARCH;
  const rxOut = arch.rx + 0.066; // corrugated shell + iron rim rib outer radius
  const ryOut = arch.ry + 0.066;
  const zMin = arch.cz - arch.len * 0.5 - 0.12;
  const zMax = arch.cz + arch.len * 0.5 + 0.12;

  let minClearance = Infinity;
  for (let i = 0; i < cloth.verts.length; i += VERTEX_FLOATS) {
    const x = cloth.verts[i];
    const y = cloth.verts[i + 1];
    const z = cloth.verts[i + 2];
    if (z >= zMin && z <= zMax) {
      const nx = Math.abs(x - arch.cx) / rxOut;
      if (nx < 1.0) {
        const archTopY = arch.y0 + ryOut * Math.sqrt(1 - nx * nx);
        const clearance = y - archTopY;
        if (clearance < minClearance) minClearance = clearance;
        assert.ok(
          clearance >= 0.12,
          `Awning clips or crowds arch at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}): archTop=${archTopY.toFixed(2)}, clearance=${clearance.toFixed(3)}m`
        );
      }
    }
  }
  assert.ok(minClearance >= 0.12 && Number.isFinite(minClearance), `Unexpected min clearance: ${minClearance}`);
});
