// Balance-based fighting (docs/town-life-design.md §0.6). No hit points: every blow spends the
// target's balance — a stagger, a fall; knocked down twice and they give up. You work the same
// way (player-body.js): blocked blows barely move you, unblocked ones knock you about.
//
// Your moves: shove (tap), kick (hold & release: stronger), grab a collar (drag, then throw),
// block (hold). Residents answer by temperament: brawlers fight back, the timid run, Exact calls
// Patrol Gu; Gu himself can't be knocked over.

import { REACH } from "../town.js";

const BRAWLERS = new Set(["sunny", "cool", "drama", "painter-lin", "courier-zip"]);
const SHOVE = 95; // N·s into their chest
const KICK_MIN = 120;
const KICK_MAX = 260;
const HARD_BLOW = 150; // N·s: a blow that floors people (a proper kick, a throw)

export function installCombat(L) {
  const { sim, physics } = L;
  L.player.blocking = false;
  L.player.collar = null; // { id, until }
  const kickReady = { at: 0 };
  const fights = new Map(); // agentId -> { downs, until, nextBlow }

  const ahead = (range) => {
    const p = L.playerPos();
    const yaw = sim.input.yaw;
    return { p, fx: Math.sin(yaw), fz: Math.cos(yaw), range };
  };

  // The person or thing your blow lands on: nearest within reach, roughly in front.
  function target(range) {
    const { p, fx, fz } = ahead(range);
    let best = null;
    for (const a of L.agents.values()) {
      if (a.mode === "hidden") continue;
      const dx = a.x - p.x;
      const dz = a.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > range || d < 0.05) continue;
      if ((dx * fx + dz * fz) / d < 0.55) continue;
      // (A bench or table edge between you at arm's length doesn't stop a shove; a wall does.)
      if (d > 1.2 && L.walls(p.x, p.z, a.x, a.z)) continue;
      if (!best || d < best.d) best = { kind: "agent", a, d };
    }
    for (const it of L.items.values()) {
      if (it.holder !== null) continue;
      const q = physics.bodyPosition(it.id);
      if (!q) continue;
      const dx = q[0] - p.x;
      const dz = q[2] - p.z;
      const d = Math.hypot(dx, dz);
      if (d > range || d < 0.05 || (dx * fx + dz * fz) / d < 0.55 || q[1] > p.y + 1.6) continue;
      if (!best || d < best.d) best = { kind: "item", it, d };
    }
    return best;
  }

  function struck(a, imp) {
    if (a.id === "patrol") {
      // Gu doesn't go over. He grabs you instead.
      L.say("patrol", "patrolStop", { range: 20 });
      L.trouble.points = Math.max(L.trouble.points, 3);
      return;
    }
    L.bodyImpulse(a, imp, "torso");
    const hard = Math.hypot(imp[0], imp[2]) >= HARD_BLOW;
    L.events.push({ type: "impact", hard }); // the page gives the camera a jolt
    L.onShoved(a, { hard }); // grudge, witnesses, trouble
    // (A brawler gets their feet back under them before hitting back: a beat, not instantly.)
    const f = fights.get(a.id) || { downs: 0, until: 0, nextBlow: sim.tick + 60 * 1.2 };
    f.until = sim.tick + 60 * 20;
    fights.set(a.id, f);
  }

  // Nothing within reach: someone a little further off? Then it's "too far", not "nobody".
  const miss = (range) => L.fail(target(range + 1.4) ? "tooFar" : "nothingThere");

  L.shove = () => {
    const t = target(REACH + 0.2);
    if (!t) return miss(REACH + 0.2);
    const { fx, fz } = ahead(0);
    if (t.kind === "agent") struck(t.a, [fx * SHOVE, 10, fz * SHOVE]);
    else physics.addImpulse(t.it.id, [fx * 25, 6, fz * 25]);
  };

  L.kick = (charge = 0) => {
    if (sim.tick < kickReady.at) return;
    kickReady.at = sim.tick + 36;
    const t = target(REACH + 0.35);
    const { fx, fz } = ahead(0);
    const power = KICK_MIN + (KICK_MAX - KICK_MIN) * Math.min(1, charge);
    if (!t) return miss(REACH + 0.35);
    if (t.kind === "agent") struck(t.a, [fx * power, power * 0.18, fz * power]);
    else {
      L.physics.addImpulse(t.it.id, [fx * power * 0.12, power * 0.05, fz * power * 0.12]);
      L.onKickItem?.(t.it, power);
    }
  };

  // In a fight with you right now (and hasn't given up)?
  L.inFight = (id) => {
    const f = fights.get(id);
    return Boolean(f && !f.gaveUp && BRAWLERS.has(id));
  };

  L.setBlock = (on) => {
    L.player.blocking = Boolean(on);
  };

  // Grab someone by the collar: they come along (dragged) until you let go or throw them.
  L.grabCollar = () => {
    if (L.player.collar) {
      L.player.collar = null;
      return;
    }
    if (L.player.hand) return L.fail("handsFull");
    const t = target(REACH);
    if (!t || t.kind !== "agent" || t.a.id === "patrol") return t ? L.fail("nothingThere") : miss(REACH);
    L.player.collar = { id: t.a.id, until: sim.tick + 60 * 5 };
    L.bodyImpulse(t.a, [0, 5, 0], "torso");
    L.say(t.a.id, "collared");
  };
  L.throwCollared = () => {
    const c = L.player.collar;
    if (!c) return false;
    const a = L.agent(c.id);
    const { fx, fz } = ahead(0);
    L.player.collar = null;
    if (a) {
      // A proper heave: off their feet and a couple of metres, tumbling (torso and legs pushed
      // opposite ways so they rotate).
      struck(a, [fx * 430, 160, fz * 430]);
      L.bodyImpulse(a, [-fx * 60, 0, -fz * 60], "pelvis");
    }
    return true;
  };

  // Each tick: the collared person is pulled along (they struggle free after a few seconds),
  // brawlers fight back, beaten ones give up.
  L.combatStep = () => {
    const c = L.player.collar;
    if (c) {
      const a = L.agent(c.id);
      const e = L.activeBodies.get(c.id);
      const p = L.playerPos();
      if (!a || !e || sim.tick > c.until) {
        L.player.collar = null;
        if (a) L.say(a.id, "wriggleFree");
        L.fail("slipped");
      } else {
        const { fx, fz } = ahead(0);
        const tx = p.x + fx * 0.7;
        const tz = p.z + fz * 0.7;
        const pp = e.rd.pelvisPos();
        if (Math.hypot(pp[0] - p.x, pp[2] - p.z) > 2.2) {
          // You walked off without them: the collar's out of your hand.
          L.player.collar = null;
          L.fail("slipped");
          return;
        }
        // Pulled along hard enough to keep up with a walk (stronger the further they lag).
        const gap = Math.hypot(tx - pp[0], tz - pp[2]);
        const k = 6 + gap * 10;
        e.rd.push([(tx - pp[0]) * k, 0, (tz - pp[2]) * k], "torso");
        e.rd.push([(tx - pp[0]) * k * 0.5, 0, (tz - pp[2]) * k * 0.5], "pelvis");
        e.bal.disturb?.();
        // They are where their body is (so it isn't rebuilt back at their old spot mid-drag).
        a.x = pp[0];
        a.z = pp[2];
      }
    }
  };

  L.combatThink = () => {
    const p = L.playerPos();
    for (const [id, f] of fights) {
      const a = L.agent(id);
      const e = L.activeBodies.get(id);
      if (!a || sim.tick > f.until) {
        fights.delete(id);
        continue;
      }
      // Count their trips to the floor.
      const state = e?.bal.state;
      if (state === "down" && f.lastState !== "down") f.downs++;
      f.lastState = state;
      if (f.downs >= 2 && !f.gaveUp) {
        f.gaveUp = true;
        L.say(id, "giveUp");
        a.grudgeUntil = sim.tick + 60 * 60;
        continue;
      }
      if (f.gaveUp || a.bodyBusy) continue;
      if (a.id === "timid") continue; // ran (social.js)
      if (a.id === "exact") {
        L.once(`exactReports:${Math.floor(sim.tick / 3600)}`, () => {
          L.say("exact", "reportToGu");
          L.trouble.points = Math.max(L.trouble.points, 3);
        });
        continue;
      }
      if (!BRAWLERS.has(id)) continue;
      // Brawlers come at you and shove back.
      const d = Math.hypot(a.x - p.x, a.z - p.z);
      if (d > 1.1) {
        if (!a.path || a.goal?.activity !== "brawl") L.goTo(a, { at: [p.x, p.z] }, "brawl", { run: true });
      } else if (sim.tick > f.nextBlow) {
        f.nextBlow = sim.tick + 60 * 1.1;
        f.blows = (f.blows || 0) + 1;
        a.yaw = Math.atan2(p.x - a.x, p.z - a.z);
        // Every third blow is a big one (knocks you down unless you block).
        const power = f.blows % 3 === 0 ? 125 : 70;
        L.hitPlayer([((p.x - a.x) / d) * power, ((p.z - a.z) / d) * power], { from: a });
        L.say(id, "takeThat");
      }
    }
  };
}
