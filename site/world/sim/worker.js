// Web Worker host for the town simulation: loads Jolt, builds the sim, steps it on a fixed clock
// and posts snapshots back to the page. Protocol (page → worker):
//   { type: "init", startHour, seed, spawn }      → replies { type: "ready", snapshot }
//   { type: "input", forward, right, jump, sprint, yaw, frozen }
//   { type: "teleport", x, y, z }
//   { type: "setHour", hour }                      (rebuilds the day and fast-forwards to hour)
//   { type: "state", patch }                       (door open/closed etc. until P2 moves it here)
//   { type: "pauseClock", paused }                 (debug: freeze the town clock, physics runs)
//   { type: "act", verb, target?, topic?, ... }    (player actions: pickup/drop/throw/give/say/…)
// Worker → page: { type: "snap", snapshot } at the tick rate, batched per real-time frame.

import { createSim, TICK_DT, WAKE_SPOT } from "./core.js";
import { createJoltPhysics, loadJolt } from "./physics-jolt.js";
import { DAY_START } from "../clock.js";

let sim = null;
let last = 0;
let carry = 0;
let config = null;
let looping = false;

// Build the day from 06:00 and replay it up to `hour` (entry, or a debug time jump), so the town
// is exactly as it would be had you watched it all along.
async function buildDay(hour, spawn, { newDay = false } = {}) {
  const Jolt = await loadJolt(); // a fresh WebAssembly instance: the previous day's memory goes
  const physics = createJoltPhysics(Jolt);
  sim = createSim(physics, { startHour: DAY_START, seed: config.seed, spawn, customs: config.customs, keepsakes: config.keepsakes, coins: config.coins });
  const t0 = performance.now();
  sim.fastForwardTo(hour);
  postMessage({ type: "ready", snapshot: sim.snapshot(), ffMs: performance.now() - t0, newDay, day: config.day });
  last = performance.now();
  carry = 0;
}

async function init(msg) {
  config = { seed: msg.seed, customs: msg.customs || [], keepsakes: msg.keepsakes || [], coins: Number.isFinite(msg.coins) ? msg.coins : null, day: 1 };
  await buildDay(msg.startHour, msg.spawn);
  if (!looping) {
    looping = true;
    loop();
  }
}

function loop() {
  if (!sim) {
    setTimeout(loop, 4);
    return;
  }
  // Midnight (or bed): turn the page. Keepsakes and the coins you earned carry over; everything
  // else starts fresh.
  if (sim.dayOver) {
    config.keepsakes = [...sim.life.keepsakes];
    config.coins = sim.life.player.coins;
    config.day += 1;
    sim = null;
    buildDay(DAY_START, WAKE_SPOT, { newDay: true })
      .then(loop)
      .catch((err) => postMessage({ type: "error", message: String(err?.stack || err) }));
    return;
  }
  // Riding the bus loop: the hour aboard passes quickly.
  const fast = sim.life.player.riding ? 40 : 1;
  const now = performance.now();
  carry += Math.min(0.25, (now - last) / 1000);
  last = now;
  let stepped = 0;
  if (fast > 1) carry = TICK_DT * fast;
  while (carry >= TICK_DT && stepped < 8 * fast) {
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
    // Time jump (debug scrubber / screenshots): rebuild the day up to that hour, keeping you where
    // you stand and the clock's paused state.
    const p = sim.physics.playerState();
    const paused = !sim.clockRunning;
    const busy = sim;
    sim = null;
    void busy;
    buildDay(msg.hour, { x: p.x, y: p.y, z: p.z })
      .then(() => {
        sim.clockRunning = !paused;
      })
      .catch((err) => postMessage({ type: "error", message: String(err?.stack || err) }));
  } else if (msg.type === "pauseClock") sim.clockRunning = !msg.paused;
};
