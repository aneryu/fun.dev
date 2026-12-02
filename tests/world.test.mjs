import test from "node:test";
import assert from "node:assert/strict";
import { Drawing, makeCamera } from "../site/show/draw.js";
import { WORLD_LOOK } from "../site/world/palette.js";
import { createView } from "../site/world/client/view.js";
import { pickFocus } from "../site/world/client/focus.js";
import { createSim } from "../site/world/sim/core.js";
import { createJoltPhysics, loadJolt } from "../site/world/sim/physics-jolt.js";
import { isBlocked } from "../site/world/sim/nav.js";
import { ZONES, collectWorldGeometry, drawWorld, zoneAt } from "../site/world/zones/index.js";
import { NPCS, drawNpcs, standPose } from "../site/world/npcs.js";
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

test("the closed front door blocks you; the ramp takes you up to the terrace (simulation)", async () => {
  const sim = createSim(createJoltPhysics(await loadJolt()), { startHour: 7, spawn: { x: -6.0, y: 0, z: -3.0 } });
  sim.input.yaw = 0; // facing the door (+z)
  sim.life.act({ verb: "door" });
  assert.equal(sim.state.homeDoorOpen, false, "you can close your own door");
  sim.input.forward = 1;
  for (let i = 0; i < 90; i++) sim.step();
  assert.ok(sim.physics.playerState().z < -2.0, `closed door should block, got z=${sim.physics.playerState().z}`);
  sim.physics.teleportPlayer(0, 0.05, -12.5);
  sim.input.yaw = Math.PI;
  for (let i = 0; i < 240; i++) sim.step();
  assert.ok(Math.abs(sim.physics.playerState().y - 3.2) < 0.05, "on the terrace deck");
});

test("focus: looking at your door from inside picks the door", () => {
  const state = { homeDoorOpen: true };
  const { interactables } = collectWorldGeometry(state, 1.0);
  const view = createView({ x: -6.0, y: 0, z: -3.5, yaw: 0, pitch: -0.1 });
  assert.equal(pickFocus(view, interactables, 0.62)?.id, "home-door");
});

test("world and all stick-figure residents draw cleanly into Drawing", () => {
  const state = { homeDoorOpen: true, homeDoorAnim: 1, sculptureAngle: 0, sculptureBoost: 0 };
  const view = createView({ x: 0, y: 0, z: 0, yaw: 0.4, pitch: 0 });
  const cam = makeCamera(view.camera(16 / 9));
  const d = new Drawing(WORLD_LOOK, cam, 4.2);
  drawWorld(d, 4.2, state, view);
  drawNpcs(d, 4.2, view, null);
  const frame = d.frame();
  assert.ok(frame.fillCount > 200, `expected substantial flat fills, got ${frame.fillCount}`);
  assert.ok(frame.segCount > 500, `expected substantial ink strokes, got ${frame.segCount}`);
});

test("anti-clipping: spawn and every seat's stand-up spot are free of scenery", async () => {
  const sim = createSim(createJoltPhysics(await loadJolt()), { startHour: 6 });
  assert.ok(!isBlocked(sim.nav, -6.0, -5.4), "spawn");
  for (const seat of sim.seats) {
    const [x, , z] = seat.seat.standPos;
    assert.ok(!isBlocked(sim.nav, x, z), `seat ${seat.id} stand-up spot is inside scenery`);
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
