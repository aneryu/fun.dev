// Web Worker host for the town simulation: loads Jolt, builds the sim, steps it on a fixed clock
// and posts snapshots back to the page. Protocol (page → worker):
//   { type: "init", startHour, seed, spawn }      → replies { type: "ready", snapshot }
//   { type: "input", forward, right, jump, sprint, yaw, frozen }
//   { type: "teleport", x, y, z }
//   { type: "setHour", hour }                      (debug: jumps the clock)
//   { type: "state", patch }                       (door open/closed etc. until P2 moves it here)
//   { type: "pauseClock", paused }                 (debug: freeze the town clock, physics runs)
//   { type: "act", verb, target?, topic?, ... }    (player actions: pickup/drop/throw/give/say/…)
// Worker → page: { type: "snap", snapshot } at the tick rate, batched per real-time frame.

import { createSim, TICK_DT } from "./core.js";
import { createJoltPhysics, loadJolt } from "./physics-jolt.js";
import { DAY_START } from "../clock.js";

let sim = null;
let last = 0;
let carry = 0;

async function init(msg) {
  const Jolt = await loadJolt();
  const physics = createJoltPhysics(Jolt);
  sim = createSim(physics, { startHour: DAY_START, seed: msg.seed, spawn: msg.spawn, customs: msg.customs || [] });
  // Replay the day from 06:00 up to the entry hour so the town is in the right state.
  const t0 = performance.now();
  sim.fastForwardTo(msg.startHour);
  const ffMs = performance.now() - t0;
  postMessage({ type: "ready", snapshot: sim.snapshot(), ffMs });
  last = performance.now();
  loop();
}

function loop() {
  const now = performance.now();
  carry += Math.min(0.25, (now - last) / 1000);
  last = now;
  let stepped = 0;
  while (carry >= TICK_DT && stepped < 8) {
    sim.step();
    carry -= TICK_DT;
    stepped++;
  }
  if (stepped) {
    const snapshot = sim.snapshot();
    postMessage({ type: "snap", snapshot }, [snapshot.bodies.buffer]);
  }
  setTimeout(loop, 4);
}

onmessage = (e) => {
  const msg = e.data;
  if (msg.type === "init") {
    init(msg).catch((err) => postMessage({ type: "error", message: String(err?.stack || err) }));
    return;
  }
  if (!sim) return;
  if (msg.type === "input") Object.assign(sim.input, msg.input);
  else if (msg.type === "teleport") sim.physics.teleportPlayer(msg.x, msg.y, msg.z);
  else if (msg.type === "state") Object.assign(sim.state, msg.patch);
  else if (msg.type === "act") sim.act(msg);
  else if (msg.type === "setHour") {
    // Debug scrubber: shift the start so the clock reads `hour` now (no replay).
    sim.startHour = sim.startHour + (msg.hour - sim.hour());
  } else if (msg.type === "pauseClock") sim.clockRunning = !msg.paused;
};
