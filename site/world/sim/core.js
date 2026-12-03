// Deterministic town simulation core. Runs in a Web Worker in the browser and directly in Node
// for tests. Fixed 60 Hz physics ticks, 10 Hz "think" ticks; no Math.random, no wall clock.
//
// The town clock, the player's physics body (Jolt CharacterVirtual), static scenery colliders,
// kinematic movers (bus, door, residents), loose props, and town life (sim/life.js): residents
// with schedules and reactions, items, the duck, the bus timetable and the A–D chains.

import { collectWorldGeometry } from "../zones/index.js";
import { advanceSculpture } from "../zones/plaza.js";
import { buildNav, isBlocked } from "./nav.js";
import { POND, pondTriangles } from "./water.js";
import { createLife } from "./life/index.js";
import { DAY_END, DAY_START, SECONDS_PER_HOUR, wrapHour } from "../clock.js";
import { mulberry32 } from "./rng.js";

export const TICK_HZ = 60;
export const TICK_DT = 1 / TICK_HZ;
export const THINK_EVERY = 6; // 10 Hz decisions

export const WALK_SPEED = 4.2;
export const SPRINT_SPEED = 6.6;
export const JUMP_SPEED = 5.4;

// Loose props for P1 (shove-able crates on the plaza and by the bus stop).
export const CRATES = [
  { id: "crate-1", pos: [8.2, 0.35, -11.6], size: [0.7, 0.7, 0.7] },
  { id: "crate-2", pos: [8.2, 1.06, -11.6], size: [0.6, 0.6, 0.6] },
  { id: "crate-3", pos: [9.2, 0.3, -12.1], size: [0.6, 0.6, 0.6] },
  { id: "crate-4", pos: [-1.2, 0.25, 1.5], size: [0.5, 0.5, 0.5] },
];

function baseState() {
  return { homeDoorOpen: true, homeDoorAnim: 1, sculptureAngle: 0, sculptureBoost: 0 };
}

// Where you wake up after the page turns: beside your bed.
export const WAKE_SPOT = { x: -7.9, y: 0, z: -7.7, yaw: Math.PI };

export function createSim(physics, { startHour = DAY_START, seed = 20261202, spawn = { x: -6, y: 0, z: -5.4 }, customs = [], keepsakes = [], coins = null } = {}) {
  const sim = {
    tick: 0,
    bodiesEnabled: true,
    clockTick: 0, // advances with tick unless the clock is paused (debug / screenshots)
    clockRunning: true,
    seed,
    startHour: wrapHour(startHour),
    rng: mulberry32(seed),
    state: baseState(),
    input: { forward: 0, right: 0, jump: false, sprint: false, yaw: 0, frozen: false },
    physics,
  };

  // Static scenery: every collider without an id, at the start of the day.
  const { colliders, floors } = collectWorldGeometry(sim.state, 0);
  for (const c of colliders) if (!c.id && !c.navOnly) physics.addStaticBox(boxFromCollider(c));
  for (const f of floors) physics.addFloor(f);
  // The ground, with the park pond dug out of it (a real, wadeable bowl: sim/water.js).
  physics.addGround(POND);
  physics.addMesh(pondTriangles());
  // (Crates are items now: life/items.js spawns them so you can pick them up.)
  physics.createPlayer(spawn);
  physics.optimize();

  // Residents, items, the bus and the duck.
  sim.nav = buildNav(colliders, floors);
  sim.seats = collectWorldGeometry(sim.state, 0).interactables.filter((i) => i.kind === "seat");
  sim.life = createLife(sim, sim.nav, physics, { customs, keepsakes });
  if (Number.isFinite(coins)) sim.life.player.coins = coins; // earned on earlier loops
  // The page turns at midnight (or when you go to bed): the worker builds the next day.
  sim.dayOver = false;
  const lastTick = Math.round(((DAY_END - DAY_START) * SECONDS_PER_HOUR) / TICK_DT);
  sim.act = (msg) => sim.life.act(msg);

  sim.time = () => sim.clockTick * TICK_DT;
  // 06:00 → 24:00, no wrap: the day ends at midnight (dayOver) and a new one is built.
  sim.hour = () => Math.min(DAY_END - 1e-6, sim.startHour + sim.time() / SECONDS_PER_HOUR);

  sim.step = () => {
    const t = sim.time();
    if (sim.tick % THINK_EVERY === 0) sim.life.think();
    sim.life.step(TICK_DT);
    sim.state.bus = sim.life.bus;
    advanceSculpture(sim.state, TICK_DT);
    // Movers this tick: the bus and doors (zone colliders with ids) and residents.
    const { colliders: now } = collectWorldGeometry(sim.state, t);
    const movers = now.filter((c) => c.id).map((c) => ({ id: c.id, ...boxFromCollider(c) }));
    for (const m of sim.life.movers()) movers.push(m);
    physics.syncKinematics(movers, TICK_DT);

    // Player intent → desired horizontal velocity.
    const inp = sim.input;
    let vx = 0;
    let vz = 0;
    if (!inp.frozen && !sim.life.player.seated) {
      const fx = Math.sin(inp.yaw);
      const fz = Math.cos(inp.yaw);
      const rx = -fz;
      const rz = fx;
      vx = fx * inp.forward + rx * inp.right;
      vz = fz * inp.forward + rz * inp.right;
      const mag = Math.hypot(vx, vz);
      const speed = (inp.sprint ? SPRINT_SPEED : WALK_SPEED) * sim.life.carrySpeed();
      if (mag > 1e-4) {
        const k = (Math.min(1, mag) / mag) * speed;
        vx *= k;
        vz *= k;
      }
    }
    // Your own balance: a knock adds a slide you can't walk against; knocked down = no control.
    const pb = sim.life.player.body;
    if (pb.state === "down" || pb.state === "getUp" || sim.life.player.held) {
      vx = 0;
      vz = 0;
    }
    vx += pb.kick[0];
    vz += pb.kick[1];
    const decay = Math.exp(-TICK_DT * 5);
    pb.kick = [pb.kick[0] * decay, pb.kick[1] * decay];
    // On a bike you're carried (vehicles.js puts you on the saddle); otherwise you walk.
    if (!sim.life.player.bike) physics.movePlayer(vx, vz, !inp.frozen && !sim.life.player.seated && pb.state === "ok" && inp.jump ? JUMP_SPEED : 0, TICK_DT);
    physics.step(TICK_DT);
    sim.life.afterPhysics?.();
    unstick(Math.hypot(vx, vz) > 0.5 && !sim.life.player.bike && !sim.life.player.seated && pb.state === "ok");
    sim.tick++;
    if (sim.clockRunning && sim.clockTick < lastTick) sim.clockTick++;
    if (sim.clockTick >= lastTick || sim.life.pageTurnRequested) sim.dayOver = true;
  };

  // Wedged (between a plinth and someone's body, say): about three quarters of a second of trying
  // to walk — counted across separate key presses — without getting anywhere moves you to the
  // nearest free spot, preferring the way you were trying to go.
  let wedge = null;
  function unstick(trying) {
    const p = physics.playerState();
    if (!wedge || Math.hypot(p.x - wedge.x, p.z - wedge.z) > 0.25) wedge = { x: p.x, z: p.z, tries: 0 };
    if (!trying) return;
    if (++wedge.tries < 45) return;
    wedge = null;
    // Just walking into a wall isn't being stuck: only when you're inside something, hemmed in
    // by someone's body, or not standing on anything.
    const people = [...sim.life.agents.values()].filter((a) => a.mode !== "hidden");
    const hemmed = people.some((a) => Math.hypot(a.x - p.x, a.z - p.z) < 0.9);
    if (!hemmed && p.grounded && !isBlocked(sim.nav, p.x, p.z)) return;
    const yaw = sim.input.yaw;
    for (const r of [0.6, 0.9, 1.3, 1.8]) {
      for (let k = 0; k < 12; k++) {
        const ang = yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6);
        const x = p.x + Math.sin(ang) * r;
        const z = p.z + Math.cos(ang) * r;
        if (isBlocked(sim.nav, x, z) || sim.life.walls(p.x, p.z, x, z) > 0 || people.some((a) => Math.hypot(a.x - x, a.z - z) < 0.7)) continue;
        physics.teleportPlayer(x, Math.max(p.y, 0) + 0.05, z);
        return;
      }
    }
  }

  // Advance without a player watching (fast-forward to the entry hour).
  sim.fastForwardTo = (hour) => {
    const target = Math.round(((wrapHour(hour) - sim.startHour) * SECONDS_PER_HOUR) / TICK_DT);
    const frozen = sim.input.frozen;
    sim.input.frozen = true;
    // Nobody is watching a fast-forward: no physical bodies (they'd only cost time).
    sim.bodiesEnabled = false;
    while (sim.clockTick < target && !sim.dayOver) sim.step();
    sim.input.frozen = frozen;
    sim.bodiesEnabled = true;
  };

  sim.snapshot = () => ({
    tick: sim.tick,
    time: sim.time(),
    hour: sim.hour(),
    player: physics.playerState(),
    bodies: physics.readBodies(),
    bodyIds: physics.bodyIds(),
    life: sim.life.snapshot(),
    dayOver: sim.dayOver,
  });

  return sim;
}

export function boxFromCollider(c) {
  const yMin = c.yMin ?? 0;
  const yMax = c.yMax ?? 10;
  return {
    center: [(c.x0 + c.x1) / 2, (yMin + yMax) / 2, (c.z0 + c.z1) / 2],
    half: [Math.max(0.01, (c.x1 - c.x0) / 2), Math.max(0.01, (yMax - yMin) / 2), Math.max(0.01, (c.z1 - c.z0) / 2)],
  };
}
