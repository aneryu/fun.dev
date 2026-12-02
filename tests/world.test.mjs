import test from "node:test";
import assert from "node:assert/strict";
import { Drawing, makeCamera } from "../site/show/draw.js";
import { WORLD_LOOK } from "../site/world/palette.js";
import {
  PLAYER_RADIUS,
  cameraFromPlayer,
  createPlayer,
  findFocusedInteractable,
  resolveCollisions,
  sampleFloorHeight,
  stepPlayer,
} from "../site/world/engine.js";
import { ZONES, collectWorldGeometry, drawWorld, zoneAt } from "../site/world/zones/index.js";
import { NPCS, drawNpcs, npcColliders, npcInteractables, npcPoseAt, standPose } from "../site/world/npcs.js";
import {
  ROLES,
  applyRoleTemplate,
  buildCharacter,
  decodeRecipe,
  encodeRecipe,
  randomizeRecipe,
} from "../site/show/character.js";
import { drawJoints, outfit } from "../site/show/cast.js";
import { makeFigure, solvePose } from "../site/show/figure.js";

test("open world registers five connected neighborhood zones", () => {
  assert.equal(ZONES.length, 5);
  assert.equal(zoneAt(-6, -6).id, "home");
  assert.equal(zoneAt(5, 4).id, "street");
  assert.equal(zoneAt(11, -8).id, "plaza");
  assert.equal(zoneAt(-18, -11).id, "park");
  assert.equal(zoneAt(0, -23).id, "terrace");
});

test("player walks, collides with closed home door, and climbs the terrace ramp", () => {
  const state = { homeDoorOpen: false };
  const { colliders, floors } = collectWorldGeometry(state, 0);

  // Blocked by closed front door at z = -2
  const p = createPlayer({ x: -6.0, y: 0, z: -2.6, yaw: 0, pitch: 0 });
  for (let i = 0; i < 30; i++) {
    stepPlayer(p, { forward: 1, right: 0, jump: false, sprint: false }, 0.03, { colliders, floors });
  }
  assert.ok(p.z < -2.0, `closed door should block player, got z=${p.z}`);

  // Walking up the Overlook Terrace ramp reaches y = 3.2m
  const hMid = sampleFloorHeight(0, -16.8, 2.0, floors);
  assert.ok(hMid > 1.2 && hMid < 2.2, `expected mid-ramp elevation, got ${hMid}`);
  const hTop = sampleFloorHeight(0, -22.0, 3.2, floors);
  assert.equal(hTop, 3.2);
});

test("interaction focus detects nearby door and NPCs in front of player", () => {
  const state = { homeDoorOpen: true };
  const { interactables } = collectWorldGeometry(state, 1.0);
  const p = createPlayer({ x: -6.0, y: 0, z: -3.5, yaw: 0, pitch: -0.1 });
  const focused = findFocusedInteractable(p, interactables);
  assert.equal(focused?.id, "home-door");
});

test("world and all living stick-figure NPCs draw cleanly into Drawing", () => {
  const state = { homeDoorOpen: true, homeDoorAnim: 1, sculptureAngle: 0, sculptureBoost: 0 };
  const p = createPlayer({ x: 0, y: 0, z: 0, yaw: 0.4, pitch: 0 });
  const cam = makeCamera(cameraFromPlayer(p, 16 / 9));
  const d = new Drawing(WORLD_LOOK, cam, 4.2);
  drawWorld(d, 4.2, state, p);
  drawNpcs(d, 4.2, p, null);
  const frame = d.frame();
  assert.ok(frame.fillCount > 200, `expected substantial flat fills, got ${frame.fillCount}`);
  assert.ok(frame.segCount > 500, `expected substantial ink strokes, got ${frame.segCount}`);
  // Mr. Song (simOnly) exists only in the simulation; every other resident works inline too.
  const inline = NPCS.filter((n) => !n.simOnly).length;
  assert.equal(npcInteractables(4.2, p).length, inline);
  assert.equal(npcColliders(4.2).length, inline);
});

test("anti-clipping: spawn, seat stand positions, and standing/walking NPCs stay clear of world colliders", () => {
  const state = { homeDoorOpen: true };
  const { colliders, interactables } = collectWorldGeometry(state, 0);

  // Player spawn must not clip any collider
  const spawn = createPlayer();
  const [sx, sz] = resolveCollisions(spawn.x, spawn.z, spawn.y, colliders, PLAYER_RADIUS);
  assert.ok(Math.hypot(sx - spawn.x, sz - spawn.z) < 1e-4, `player spawn clips collider: (${spawn.x},${spawn.z}) -> (${sx},${sz})`);

  // Every seat's standPos must be clear of colliders
  for (const item of interactables) {
    if (item.kind !== "seat" || !item.seat) continue;
    const [px, py, pz] = item.seat.standPos;
    const [rx, rz] = resolveCollisions(px, pz, py, colliders, PLAYER_RADIUS);
    assert.ok(
      Math.hypot(rx - px, rz - pz) < 1e-4,
      `seat ${item.id} standPos clips collider: (${px},${pz}) -> (${rx},${rz})`,
    );
  }

  // Every standing/walking NPC stays clear of world colliders across a 30s loop
  for (let t = 0; t < 30; t += 1.0) {
    const { colliders: colsAtT } = collectWorldGeometry(state, t);
    for (const npc of NPCS) {
      if (npc.mode === "sit") continue; // seated NPC intentionally occupies its bench
      const pose = npcPoseAt(npc, t, null, null);
      const yBase = npc.y ?? npc.basePos?.[1] ?? 0;
      const [rx, rz] = resolveCollisions(pose.pelvis[0], pose.pelvis[2], yBase, colsAtT, 0.24);
      assert.ok(
        Math.hypot(rx - pose.pelvis[0], rz - pose.pelvis[2]) < 1e-3,
        `NPC ${npc.id} clips collider at t=${t}s: (${pose.pelvis[0].toFixed(2)},${pose.pelvis[2].toFixed(2)}) -> (${rx.toFixed(2)},${rz.toFixed(2)})`,
      );
    }
  }
});

test("parametric character engine: all 14 roles draw cleanly, seed is deterministic, URL encoding round-trips", () => {
  assert.ok(ROLES.length >= 14, `expected at least 14 roles, got ${ROLES.length}`);
  const r1 = randomizeRecipe("paper-town-42");
  const r2 = randomizeRecipe("paper-town-42");
  const r3 = randomizeRecipe("paper-town-99");
  assert.deepEqual(r1, r2);
  assert.notDeepEqual(r1, r3);

  // URL round-trip
  const encoded = encodeRecipe(r1);
  const decoded = decodeRecipe(encoded);
  assert.deepEqual(decoded, r1);

  // Role template preserves build & hair while switching role outfit
  const astro = applyRoleTemplate(r1, "astronaut");
  assert.equal(astro.role, "astronaut");
  assert.equal(astro.hat.style, "helmet");
  assert.deepEqual(astro.build, r1.build);
  assert.deepEqual(astro.hair, r1.hair);

  // Every role draws finite fills and ink strokes
  const cam = makeCamera({ eye: [0, 1.4, 3.2], target: [0, 0.95, 0], fov: 38, aspect: 16 / 9 });
  for (const role of ROLES) {
    const recipe = randomizeRecipe(`role-${role.id}`, { role: role.id, keepRoleTemplate: true });
    const char = buildCharacter(recipe);
    const wear = outfit(char, "mixed");
    const fig = makeFigure(wear.build);
    const pose = standPose(fig, char, 0, 0, 0, 0, 1.5, 0);
    const joints = solvePose(fig, pose);
    const enriched = { ...pose, head: joints.head, chest: joints.chest };
    const d = new Drawing(WORLD_LOOK, cam, 1.5);
    drawJoints(d, fig, char, wear.body, joints, { pose: enriched, past: () => enriched, wind: [0.3, 0, 0.1] });
    const frame = d.frame();
    assert.ok(frame.fillCount > 20, `role ${role.id} should emit fills`);
    assert.ok(frame.segCount > 30, `role ${role.id} should emit ink strokes`);
    for (let i = 0; i < frame.segCount * 12; i++) assert.ok(Number.isFinite(frame.segs[i]), `non-finite seg in role ${role.id}`);
  }
});
