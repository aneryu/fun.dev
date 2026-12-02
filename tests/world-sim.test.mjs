// The town simulation must replay a day identically: same inputs → same state, tick for tick.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSim } from "../site/world/sim/core.js";
import { createJoltPhysics, loadJolt } from "../site/world/sim/physics-jolt.js";
import { hashFloats } from "../site/world/sim/rng.js";

const Jolt = await loadJolt();

// Scripted player: walk into the plaza crates, turn, jump, sprint up the terrace ramp.
function scriptedInput(tick) {
  const s = tick / 60;
  if (s < 2) return { forward: 1, right: 0, yaw: Math.PI / 2, jump: false, sprint: false };
  if (s < 3) return { forward: 0.6, right: 0.4, yaw: Math.PI / 2 + 0.6, jump: tick % 40 === 0, sprint: false };
  if (s < 6) return { forward: 1, right: 0, yaw: Math.PI, jump: false, sprint: true };
  return { forward: 0, right: 0, yaw: Math.PI, jump: false, sprint: false };
}

function run(ticks) {
  const sim = createSim(createJoltPhysics(Jolt), { startHour: 7.5, spawn: { x: 6, y: 0, z: -11.6 } });
  const trace = [];
  for (let i = 0; i < ticks; i++) {
    Object.assign(sim.input, scriptedInput(sim.tick));
    sim.step();
    if (sim.tick % 30 === 0) {
      const snap = sim.snapshot();
      const p = snap.player;
      trace.push(hashFloats(new Float32Array([p.x, p.y, p.z, p.vy, ...snap.bodies])));
    }
  }
  return { trace, final: sim.snapshot() };
}

test("same inputs replay the same day, tick for tick", () => {
  const a = run(600);
  const b = run(600);
  assert.deepEqual(a.trace, b.trace);
  assert.deepEqual(Array.from(a.final.bodies), Array.from(b.final.bodies));
  assert.equal(a.final.player.x, b.final.player.x);
});

test("the player actually moved and shoved a crate", () => {
  const { final } = run(600);
  assert.ok(final.player.x > 8 || final.player.z < -14, `player at ${final.player.x}, ${final.player.z}`);
  const crate1x = final.bodies[0];
  assert.ok(Math.abs(crate1x - 8.2) > 0.2, `crate-1 still at ${crate1x}`);
});

test("fast-forward reaches the requested hour and matches step-by-step play", () => {
  const ff = createSim(createJoltPhysics(Jolt), { startHour: 6 });
  ff.fastForwardTo(9);
  assert.ok(Math.abs(ff.hour() - 9) < 1e-6);
  const manual = createSim(createJoltPhysics(Jolt), { startHour: 6 });
  manual.input.frozen = true;
  manual.bodiesEnabled = false; // fast-forward runs without physical bodies (nobody's watching)
  while (manual.tick < ff.tick) manual.step();
  assert.deepEqual(Array.from(ff.snapshot().bodies), Array.from(manual.snapshot().bodies));
});
