// Which residents have a physical (active ragdoll) body right now (docs/town-life-design.md §0.9):
// the nearest ≤ 8 standing/walking people within 15 m that you can see. Others are animated
// kinematic capsules as before. Anyone shoved or hit gets a body on the spot, wherever they are,
// and keeps it until they've recovered.
//
// While a body is "standing" it chases the resident's own animation (agentPose); staggering,
// falling and getting up are the balance controller's; afterwards the resident carries on from
// wherever the body ended up.

import { createRagdoll } from "./ragdoll.js";
import { createBalance } from "./balance.js";
import { pondFloor } from "../water.js";
import { NPC_BY_ID, agentPose } from "../../npcs.js";
import { solvePose } from "../../../show/figure.js";

const RANGE = 15;
const MAX_ACTIVE = 8;
const JOINT_KEYS = ["pelvis", "chest", "head", "shoulderL", "shoulderR", "elbowL", "elbowR", "handL", "handR", "hipL", "hipR", "kneeL", "kneeR", "footL", "footR", "spine", "right", "forward"];
export const BODY_JOINT_KEYS = JOINT_KEYS;

export function installBodies(L) {
  const { sim, physics } = L;
  const active = new Map(); // id -> { rd, bal, npc, forced }
  L.activeBodies = active;

  const animJoints = (a, npc) => {
    const pose = agentPose(npc, L.agentSnapshot(a), sim.time(), null);
    return solvePose(npc.fig, pose);
  };

  function activate(a, forced = false) {
    let e = active.get(a.id);
    if (e) {
      e.forced = e.forced || forced;
      return e;
    }
    const npc = NPC_BY_ID.get(a.id);
    if (!npc) return null;
    const J = animJoints(a, npc);
    const rd = createRagdoll(physics, npc.fig, J);
    const bal = createBalance(rd, npc.fig, { yaw: a.yaw, x: a.x, z: a.z, groundAt: pondFloor });
    e = { rd, bal, npc, forced };
    active.set(a.id, e);
    a.hasBody = true;
    return e;
  }

  function deactivate(id) {
    const e = active.get(id);
    if (!e) return;
    e.rd.remove();
    active.delete(id);
    const a = L.agent(id);
    if (a) {
      a.hasBody = false;
      a.bodyBusy = false;
    }
  }

  const eligible = (a) => a.mode !== "hidden" && a.mode !== "sit" && a.id !== "driver-song";

  // 10 Hz: pick who gets a body.
  L.bodiesThink = () => {
    if (!sim.bodiesEnabled) {
      for (const id of [...active.keys()]) deactivate(id);
      return;
    }
    const p = L.playerPos();
    const cand = [];
    for (const a of L.agents.values()) {
      if (!eligible(a)) continue;
      const d = Math.hypot(a.x - p.x, a.z - p.z);
      if (d < RANGE && L.walls(p.x, p.z, a.x, a.z) === 0) cand.push({ a, d });
    }
    cand.sort((x, y) => x.d - y.d || (x.a.id < y.a.id ? -1 : 1));
    const want = new Set(cand.slice(0, MAX_ACTIVE).map((c) => c.a.id));
    for (const [id, e] of active) {
      const a = L.agent(id);
      const busy = e.bal.disturbed || e.bal.state !== "stand";
      if (busy || e.forced) continue;
      if (!want.has(id) || !a || !eligible(a)) deactivate(id);
    }
    for (const id of want) if (active.size < MAX_ACTIVE + 2) activate(L.agent(id));
  };

  // 60 Hz: chase the animation, or balance.
  L.bodiesStep = (dt) => {
    for (const [id, e] of active) {
      const a = L.agent(id);
      if (!a || a.mode === "hidden") {
        deactivate(id);
        continue;
      }
      const pp0 = e.rd.pelvisPos();
      // Moved by the story (dispatched, off a bus, a new hour): the body doesn't sweep across
      // town to catch up — it's rebuilt where they are. And nobody falls out of the world.
      if (pp0[1] < -1.5 || (!e.bal.disturbed && e.bal.state === "stand" && Math.hypot(pp0[0] - a.x, pp0[2] - a.z) > 2)) {
        const forced = e.forced;
        deactivate(id);
        if (pp0[1] < -1.5) {
          a.bodyBusy = false;
          if (a.goal) L.reroute(a);
        }
        if (forced || pp0[1] >= -1.5) activate(a, false);
        continue;
      }
      const anim = e.bal.state === "stand" ? animJoints(a, e.npc) : null;
      e.bal.update(dt, { anim });
      a.bodyBusy = e.bal.disturbed || e.bal.state !== "stand";
      if (e.bal.state === "down") a.wentDown = sim.tick;
      if (e.bal.recovered) {
        // Carry on from where the body ended up.
        e.bal.recovered = false;
        e.forced = false;
        const pp = e.rd.pelvisPos();
        a.x = pp[0];
        a.z = pp[2];
        a.yaw = e.bal.yaw;
        if (a.goal) L.reroute(a);
        L.onRecovered?.(a);
      }
    }
  };

  // Shove / hit: the impulse lands on the body (giving them one if they had none).
  L.bodyImpulse = (a, impulse, part = "torso") => {
    if (!eligible(a) && a.mode !== "sit") return false;
    if (a.mode === "sit") {
      a.mode = "stand";
    }
    const e = activate(a, true);
    if (!e) return false;
    e.bal.disturb();
    e.rd.push(impulse, part);
    return true;
  };

  L.bodySnapshot = (a) => {
    const e = active.get(a.id);
    if (!e) return null;
    const J = e.rd.joints();
    const out = new Array(JOINT_KEYS.length * 3);
    JOINT_KEYS.forEach((k, i) => {
      out[i * 3] = +J[k][0].toFixed(3);
      out[i * 3 + 1] = +J[k][1].toFixed(3);
      out[i * 3 + 2] = +J[k][2].toFixed(3);
    });
    return { j: out, state: e.bal.state };
  };
}
