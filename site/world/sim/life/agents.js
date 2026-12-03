// Residents' bodies and days: following the schedule, walking the nav grid without walking
// through you or each other (R-不穿人), stopping to talk (R-会理人), boarding and leaving the bus
// at the stop (R-上下车), sleeping where you can see them (R-睡觉), staggering when shoved.

import { BUS, PLACES, SCHEDULES, customSchedule, resolvePlace } from "../town.js";
import { findPath, isBlocked, navHeight } from "../nav.js";

const WALK = 1.35;
const RUN = 2.6;
const PERSONAL = 0.75; // m: how close they'll walk up to you before waiting
const AGENT_HALF = [0.26, 0.9, 0.26];
export const BUS_DOOR = [BUS.stopX + 2.25, BUS.z - 1.7];
export const DRIVER_SPOT = [BUS.stopX + 3.2, BUS.z - 1.55]; // Mr. Song stands beside the door

export function installAgents(L) {
  const { sim, nav } = L;

  const schedules = { ...SCHEDULES };
  (L.customs || []).forEach((c, i) => {
    schedules[c.id] = customSchedule(c.zone, i);
  });
  for (const id of Object.keys(schedules)) {
    const first = resolvePlace(schedules[id][0].place);
    L.agents.set(id, {
      id,
      x: first.at[0],
      z: first.at[1],
      y: navHeight(nav, first.at[0], first.at[1]),
      yaw: first.yaw ?? 0,
      mode: first.hidden ? "hidden" : "stand",
      onBus: Boolean(first.hidden),
      walkDist: 0,
      path: null,
      pathIdx: 0,
      entry: -1,
      goal: null,
      plan: schedules[id].map((e) => ({ ...e })),
      emote: null,
      emoteUntil: 0,
      stumble: null,
      grudgeUntil: 0,
      lookAt: null,
      lookUntil: 0,
      holding: null,
      talking: false,
      talkUntil: 0,
      waitTicks: 0,
      saidExcuse: false,
    });
  }

  // ---- goals ---------------------------------------------------------------------------------
  L.goTo = (a, place, activity, extra = {}) => {
    const name = typeof place === "string" ? place : null;
    const p = name ? resolvePlace(name) : place;
    if (!p) return;
    a.goal = {
      place: name,
      at: p.at,
      yaw: p.yaw,
      sit: Boolean(p.sit),
      indoors: Boolean(name && name.startsWith("house")),
      activity,
      ...extra,
    };
    if (a.onBus) return; // steps off at the next stop (busTick)
    route(a);
  };

  L.reroute = (a) => route(a);
  function route(a) {
    const g = a.goal;
    a.path = findPath(nav, [a.x, a.z], g.at);
    // Sitting down: the seat itself is inside its bench/chair, so step onto it at the end.
    if (a.path && (g.sit || g.activity === "sit" || g.activity === "sleep")) {
      const end = a.path[a.path.length - 1];
      if (Math.hypot(end[0] - g.at[0], end[1] - g.at[1]) > 0.05) a.path.push([g.at[0], g.at[1]]);
    }
    a.pathIdx = 1;
    a.waitTicks = 0;
    a.saidExcuse = false;
    if (a.path && a.path.length > 1 && Math.hypot(g.at[0] - a.x, g.at[1] - a.z) > 0.05) {
      a.mode = "walk";
    } else {
      a.path = null;
      settle(a);
    }
  }

  // Arrived: sit / stand / sleep (asleep indoors = slumped at the table, lights out).
  function settle(a) {
    const g = a.goal;
    if (!g) {
      a.mode = "stand";
      return;
    }
    if (g.yaw !== undefined) a.yaw = g.yaw;
    a.mode = g.sit || g.activity === "sit" || g.activity === "sleep" ? "sit" : "stand";
    if (g.then) {
      const then = g.then;
      g.then = null;
      then(a);
    }
    if (g.activity === "stroll") {
      const base = g.base || g.at;
      // Somewhere free to amble to (not on top of a parked bike or a box).
      let to = null;
      for (let k = 0; k < 8 && !to; k++) {
        const r = sim.rng();
        const ang = sim.rng() * Math.PI * 2;
        const c = [base[0] + Math.cos(ang) * (2 + r * 3), base[1] + Math.sin(ang) * (2 + r * 3)];
        if (!isBlocked(nav, c[0], c[1]) && !L.obstacles.some((o) => Math.hypot(o.x - c[0], o.z - c[1]) < o.r + 1.1)) to = c;
      }
      L.goTo(a, { at: to || base }, "stroll", { base });
    }
  }

  // ---- schedule ------------------------------------------------------------------------------
  L.runSchedules = () => {
    const hour = L.hour();
    for (const a of L.agents.values()) {
      if (a.id === "driver-song" || a.id === "patrol" || a.errand || a.talking || sim.tick < (a.lingerUntil || 0)) continue;
      let idx = -1;
      for (let i = 0; i < a.plan.length; i++) if (a.plan[i].at <= hour) idx = i;
      if (idx === a.entry || idx < 0) continue;
      a.entry = idx;
      const e = a.plan[idx];
      L.goTo(a, e.place, e.activity, e.activity === "stroll" ? { base: resolvePlace(e.place).at } : {});
      if (e.event) L.once(`${a.id}:${e.event}`, () => L.storyEvent(a, e.event));
    }
  };

  // ---- the bus: waiting, boarding, stepping off ------------------------------------------------
  L.agentsBusTick = () => {
    const bus = L.bus;
    for (const a of L.agents.values()) {
      if (a.id === "driver-song" || a.id === "patrol") continue;
      const wantsRide = a.goal?.activity === "ride";
      if (a.onBus) {
        // Step off at the stop when the schedule wants them somewhere in town.
        if (!wantsRide && bus.stopped && a.goal) {
          a.onBus = false;
          a.x = BUS_DOOR[0];
          a.z = BUS_DOOR[1];
          a.y = 0;
          a.yaw = Math.PI;
          route(a);
        }
        continue;
      }
      if (wantsRide && a.mode !== "walk" && bus.stopped) {
        const atStop = Math.hypot(a.x - PLACES.stop.at[0], a.z - PLACES.stop.at[1]) < 3.5;
        if (atStop && a.goal.boarding !== true) {
          a.goal.boarding = true;
          a.path = findPath(nav, [a.x, a.z], BUS_DOOR);
          a.pathIdx = 1;
          a.mode = a.path && a.path.length > 1 ? "walk" : a.mode;
          a.goal.then = (b) => board(b);
          if (a.mode !== "walk") board(a);
        }
      }
    }
  };
  function board(a) {
    if (!L.bus.stopped) {
      // Missed it: back to the platform to wait for the next one.
      a.goal.boarding = false;
      a.goal.then = null;
      route(a);
      return;
    }
    a.onBus = true;
    a.mode = "hidden";
    a.path = null;
  }

  // ---- engagement (talking) ---------------------------------------------------------------
  L.engage = (a) => {
    a.talking = true;
    a.talkUntil = sim.tick + 60 * 25;
    L.player.talkingTo = a.id;
  };
  L.disengage = (a) => {
    if (!a.talking) return;
    a.talking = false;
    if (L.player.talkingTo === a.id) L.player.talkingTo = null;
    if (a.goal && a.mode === "walk" && a.path) return; // carries on along the same path
  };

  // ---- per tick ---------------------------------------------------------------------------------
  L.stepAgents = (dt) => {
    const p = L.playerPos();
    for (const a of L.agents.values()) {
      if (a.mode === "hidden") continue;
      // Their physical body is busy staggering / on the ground / getting up: no walking.
      if (a.bodyBusy) continue;
      // Shoved: slide back (never into walls), then carry on.
      if (a.stumble) {
        if (sim.tick >= a.stumble.until) {
          a.stumble = null;
          if (a.goal && !a.talking) route(a);
        } else {
          const k = (a.stumble.until - sim.tick) / a.stumble.ticks;
          const nx = a.x + a.stumble.vx * k * dt;
          const nz = a.z + a.stumble.vz * k * dt;
          if (!isBlocked(nav, nx, nz)) {
            a.x = nx;
            a.z = nz;
            a.y = navHeight(nav, a.x, a.z);
          }
          continue;
        }
      }
      if (a.talking) {
        const d = Math.hypot(p.x - a.x, p.z - a.z);
        if (d > 3.2 || sim.tick > a.talkUntil || L.player.talkingTo !== a.id) {
          L.disengage(a);
        } else {
          turnTo(a, Math.atan2(p.x - a.x, p.z - a.z), dt);
          continue;
        }
      }
      if (a.lookAt === "player" && sim.tick < a.lookUntil && a.mode !== "walk") {
        turnTo(a, Math.atan2(p.x - a.x, p.z - a.z), dt);
      }
      if (a.mode !== "walk" || !a.path) continue;
      const target = a.path[a.pathIdx];
      const dx = target[0] - a.x;
      const dz = target[1] - a.z;
      const dist = Math.hypot(dx, dz);
      const fx = dist > 1e-4 ? dx / dist : 0;
      const fz = dist > 1e-4 ? dz / dist : 0;
      let blocked = blockedAhead(a, fx, fz, p);
      // A parked bike or cart in the way: walk round it straight away (people don't bump into
      // things that stand still).
      if (blocked === "thing" && sim.tick - (a.detourAt || -1e9) > 60) {
        a.detourAt = sim.tick;
        const avoid = L.obstacles.map((o) => ({ x: o.x, z: o.z, r: o.r + 0.55 })).filter((o) => Math.hypot(o.x - a.x, o.z - a.z) > o.r);
        const around = findPath(nav, [a.x, a.z], a.goal.at, avoid);
        if (around && around.length > 1) {
          a.path = around;
          a.pathIdx = 1;
          continue;
        }
      }
      // Already tried to go round: squeeze past (they'll brush it) rather than stand there.
      if (blocked === "thing") blocked = false;
      if (blocked) {
        a.waitTicks++;
        if (a.waitTicks === 75 && !a.saidExcuse && Math.hypot(p.x - a.x, p.z - a.z) < 1.4) {
          a.saidExcuse = true;
          L.say(a.id, "excuseMe");
        }
        if (a.waitTicks > 120) {
          // Still blocked: find a way around whoever is standing there.
          const avoid = [{ x: p.x, z: p.z, r: 0.65 }];
          for (const o of L.agents.values()) if (o !== a && o.mode !== "hidden" && o.mode !== "walk") avoid.push({ x: o.x, z: o.z, r: 0.6 });
          avoid.push(...L.obstacles);
          const around = findPath(nav, [a.x, a.z], a.goal.at, avoid.filter((o) => Math.hypot(o.x - a.x, o.z - a.z) > o.r));
          if (around && around.length > 1) {
            a.path = around;
            a.pathIdx = 1;
          } else {
            sidestep(a, fx, fz);
          }
          a.waitTicks = 0;
        }
        continue;
      }
      a.waitTicks = 0;
      const speed = a.goal?.speed ?? (a.goal?.run ? RUN : WALK);
      const step = speed * dt;
      if (dist <= step) {
        a.x = target[0];
        a.z = target[1];
        a.walkDist += dist;
        a.pathIdx++;
        if (a.pathIdx >= a.path.length) {
          a.path = null;
          settle(a);
        }
      } else {
        a.x += fx * step;
        a.z += fz * step;
        a.walkDist += step;
        turnTo(a, Math.atan2(dx, dz), dt);
      }
      a.y = navHeight(nav, a.x, a.z);
    }
  };

  function turnTo(a, want, dt) {
    let dy = want - a.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    a.yaw += dy * Math.min(1, dt * 8);
  }

  // Someone (you or another resident) right in front: wait rather than walk through them.
  function blockedAhead(a, fx, fz, p) {
    // In the corridor ahead: closer than r along the heading and within shoulder width of it.
    const check = (ox, oz, r, wide = 0.5) => {
      const dx = ox - a.x;
      const dz = oz - a.z;
      const along = dx * fx + dz * fz;
      const across = Math.abs(dx * fz - dz * fx);
      return along > 0 && along < r && across < wide;
    };
    if (check(p.x, p.z, PERSONAL)) return true;
    // Parked things count only if they stand between them and where they're going.
    const endAt = a.path?.[a.path.length - 1];
    const toEnd = endAt ? Math.hypot(endAt[0] - a.x, endAt[1] - a.z) : Infinity;
    for (const o of L.obstacles) if (Math.hypot(o.x - a.x, o.z - a.z) < toEnd - 0.3 && check(o.x, o.z, o.r + 0.8, o.r + 0.3)) return "thing";
    // Squeezing past at the very end (a doorway, the bus door) is fine.
    const end = a.path?.[a.path.length - 1];
    if (end && Math.hypot(end[0] - a.x, end[1] - a.z) < 0.8) return false;
    for (const o of L.agents.values()) {
      if (o === a || o.mode === "hidden") continue;
      // Deterministic right of way: the one with the "smaller" id waits.
      if (check(o.x, o.z, 0.6) && (o.mode !== "walk" || a.id < o.id)) return true;
    }
    return false;
  }

  function sidestep(a, fx, fz) {
    for (const side of [1, -1]) {
      const sx = a.x - fz * 0.9 * side;
      const sz = a.z + fx * 0.9 * side;
      if (!isBlocked(nav, sx, sz)) {
        a.path.splice(a.pathIdx, 0, [sx, sz]);
        a.waitTicks = 0;
        return;
      }
    }
  }

  // Kinematic bodies for everyone who's out and about.
  L.agentMovers = () => {
    const out = [];
    for (const a of L.agents.values()) {
      if (a.mode === "hidden" || a.hasBody) continue; // a physical body collides by itself
      out.push({ id: `agent-${a.id}`, center: [a.x, a.y + AGENT_HALF[1], a.z], half: AGENT_HALF });
    }
    return out;
  };

  L.agentSnapshot = (a) => ({
    id: a.id,
    x: a.x,
    y: a.y,
    z: a.z,
    yaw: a.yaw,
    mode: a.stumble ? "stumble" : a.mode,
    walk: a.walkDist,
    activity: a.goal?.activity || null,
    emote: a.emote,
    look: a.lookAt === "player" || a.talking,
    talking: a.talking,
    holding: a.holding ? L.items.get(a.holding)?.kind || null : null,
    grudge: sim.tick < a.grudgeUntil,
    body: L.bodySnapshot ? L.bodySnapshot(a) : null,
  });
}
