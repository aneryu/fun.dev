// Physics stress test for the /world simulation (Node, single thread, like the worker):
// 8 residents knocked flat at once, 12 soft bodies (balloons + the washing), 200 cardboard
// pieces, both bikes ridden/moving, the cart pushed — then time each 60 Hz step.
// Budget (docs/town-life-design.md §0.9): ≤ 8 ms per step on a phone ⇒ aim well under on desktop.
// Usage: node scripts/world-stress.mjs [seconds]
import { performance } from "node:perf_hooks";
import { createSim } from "../site/world/sim/core.js";
import { createJoltPhysics, loadJolt } from "../site/world/sim/physics-jolt.js";

const seconds = Number(process.argv[2] || 6);
const sim = createSim(createJoltPhysics(await loadJolt()), { startHour: 12 });
const L = sim.life;
const P = sim.physics;
sim.input.frozen = true;
for (let i = 0; i < 120; i++) sim.step();

// Stand in the park by the washing line; knock over 8 residents (brought over first).
const centre = [-20.0, -4.5];
P.teleportPlayer(centre[0], 0.05, centre[1]);
const people = [...L.agents.values()].filter((a) => a.mode !== "hidden" && a.id !== "patrol" && a.id !== "driver-song").slice(0, 8);
people.forEach((a, i) => {
  const ang = (i / people.length) * Math.PI * 2;
  a.mode = "stand";
  a.path = null;
  a.x = centre[0] + Math.cos(ang) * 2.5;
  a.z = centre[1] + Math.sin(ang) * 2.5;
});
for (let i = 0; i < 12; i++) sim.step();
for (const a of people) L.bodyImpulse(a, [Math.cos(a.x) * 200, 40, Math.sin(a.z) * 200], "torso");

// 200 pieces of cardboard raining down, 9 balloons in the air (+3 sheets = 12 soft bodies).
for (let i = 0; i < 200; i++) {
  const id = L.newItemId("shard");
  L.spawnItem(id, "shard", { at: [centre[0] + ((i * 37) % 11) * 0.4 - 2, 1 + (i % 7) * 0.3, centre[1] + ((i * 53) % 13) * 0.35 - 2], vel: [0, 0, 0] });
}
for (let i = 0; i < 9; i++) {
  const b = L.spawnItem(L.newItemId("waterBalloon"), "waterBalloon", { at: [centre[0] + i * 0.4 - 1.6, 2.5, centre[1] + 3], vel: [0, 2, -3] });
  void b;
}
// Bikes rolling, the washing within range (so it's simulated): you stand between.
P.placeVehicle("bike-1", [centre[0] - 4, 0.71, centre[1] + 4], Math.PI / 2);
P.placeVehicle("bike-2", [centre[0] + 4, 0.71, centre[1] - 4], -Math.PI / 2);
P.vehicleRidden("bike-1", true);
P.vehicleRidden("bike-2", true);
P.vehicleInput("bike-1", 1, 0.3, 0, 0);
P.vehicleInput("bike-2", 1, -0.3, 0, 0);

const times = [];
const n = Math.round(seconds * 60);
let softPeak = 0;
for (let i = 0; i < n; i++) {
  const t0 = performance.now();
  sim.step();
  if (sim.tick % 6 === 0) L.snapshot();
  times.push(performance.now() - t0);
  softPeak = Math.max(softPeak, [...L.items.values()].filter((it) => P.isSoft(it.id)).length + (L.softSnapshot() ? 3 : 0));
}
times.sort((a, b) => a - b);
const q = (p) => times[Math.min(times.length - 1, Math.floor(p * times.length))].toFixed(2);
const soft = softPeak;
console.log(`bodies: ${L.activeBodies.size} ragdolls, up to ${soft} soft (balloons + sheets), ${[...L.items.values()].filter((it) => it.kind === "shard").length} pieces, 2 bikes + cart`);
console.log(`step ms over ${n} steps — median ${q(0.5)}, p95 ${q(0.95)}, max ${q(1)}`);
