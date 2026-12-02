// Physics lab for the active ragdoll (docs/town-life-design.md §0.2): runs pushes of different
// strengths in Node and writes joint trajectories (JSON) + a contact sheet PNG per scenario
// (front and side views, 15 fps) so balance can be tuned against real reference footage.
// Usage: node scripts/body-lab.mjs [scenario...]
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createJoltPhysics, loadJolt } from "../site/world/sim/physics-jolt.js";
import { createRagdoll } from "../site/world/sim/body/ragdoll.js";
import { createBalance } from "../site/world/sim/body/balance.js";
import { NPC_BY_ID } from "../site/world/npcs.js";
import { solvePose } from "../site/show/figure.js";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const out = resolve(root, "test-results", "body-lab");
await mkdir(out, { recursive: true });

// Impulses (N·s) at the torso, at t = 1 s. Body mass ≈ 62 kg.
const SCENARIOS = {
  idle: [],
  nudge: [{ t: 1, imp: [0, 0, 45] }],
  shove: [{ t: 1, imp: [0, 0, 110] }],
  sideShove: [{ t: 1, imp: [110, 0, 0] }],
  fromBehind: [{ t: 1, imp: [0, 0, -120] }],
  slam: [{ t: 1, imp: [0, 30, 260] }],
  slamBack: [{ t: 1, imp: [0, 30, -260] }],
};
const pick = process.argv.slice(2);
const names = pick.length ? pick : Object.keys(SCENARIOS);
const fig = NPC_BY_ID.get("painter-lin").fig;

for (const name of names) {
  const Jolt = await loadJolt();
  const physics = createJoltPhysics(Jolt);
  physics.addGround();
  const startPose = solvePose(fig, {
    pelvis: [0, fig.leg * 0.965, 0], yaw: 0, lean: 0,
    footL: [-fig.stance, 0, 0], footR: [fig.stance, 0, 0],
    handL: [-0.16, fig.leg * 0.965 + fig.torso - fig.shoulderDrop - fig.arm * 0.95, 0],
    handR: [0.16, fig.leg * 0.965 + fig.torso - fig.shoulderDrop - fig.arm * 0.95, 0],
  });
  const rd = createRagdoll(physics, fig, startPose);
  const bal = createBalance(rd, fig, { yaw: 0, x: 0, z: 0 });
  physics.optimize();
  const dt = 1 / 60;
  const frames = [];
  const events = SCENARIOS[name].slice();
  for (let tick = 0; tick < 60 * 6.5; tick++) {
    const t = tick * dt;
    while (events.length && events[0].t <= t) rd.push(events.shift().imp);
    bal.update(dt);
    physics.step(dt);
    if (tick % 4 === 0) {
      const j = rd.joints();
      frames.push({ t: +t.toFixed(3), state: bal.state, j: Object.fromEntries(["pelvis", "chest", "head", "shoulderL", "shoulderR", "elbowL", "elbowR", "handL", "handR", "hipL", "hipR", "kneeL", "kneeR", "footL", "footR"].map((k) => [k, j[k].map((v) => +v.toFixed(3))])) });
    }
  }
  const file = resolve(out, `${name}.json`);
  await writeFile(file, JSON.stringify({ name, frames }));
  const states = [...new Set(frames.map((f) => f.state))].join(" → ");
  const last = frames[frames.length - 1];
  console.log(`${name.padEnd(11)} states: ${states.padEnd(40)} end pelvis y=${last.j.pelvis[1].toFixed(2)} at (${last.j.pelvis[0].toFixed(2)}, ${last.j.pelvis[2].toFixed(2)})`);
}
spawnSync("python3", [resolve(root, "scripts/body-lab-sheet.py"), out, ...names], { stdio: "inherit" });
