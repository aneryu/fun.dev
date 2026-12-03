// Being in the pond (docs/town-life-design.md §0.8): things float or sink by what they're made of
// (Jolt buoyancy), people who end up in it are slowed by the water, and you wade — slowly,
// getting wet, rippling the surface.

import { POND, inPond } from "../water.js";

// How strongly things float (1 = neutral; >1 floats, <1 sinks slowly).
const FLOAT = { crate: 2.4, bigCrate: 2.2, shard: 2.0, envelope: 1.6, receipt: 1.6, croissant: 1.5, breadBag: 1.7, beret: 1.3, pencil: 1.5, coffee: 1.1, keys: 0.25 };
const PERSON = 0.95;

export function installWater(L) {
  const { sim, physics } = L;
  L.player.wading = false;
  const wasIn = new Set();
  let rippleAt = 0;
  let strides = 0;

  const base = L.carrySpeed;
  L.carrySpeed = () => base() * (L.player.wading ? 0.5 : 1);

  L.waterStep = (dt) => {
    // Loose things (and what you hold) in the water.
    for (const it of L.items.values()) {
      if (it.holder !== null && it.holder !== "player") continue;
      if (physics.isSoft(it.id)) continue;
      const p = physics.bodyPosition(it.id);
      if (!p) continue;
      const wet = inPond(p[0], p[2]) && p[1] < POND.surface + 0.3;
      if (wet) {
        physics.buoyancy(it.id, POND.surface, FLOAT[it.kind] ?? 1.3, 0.8, 0.2, dt);
        if (!wasIn.has(it.id)) {
          wasIn.add(it.id);
          const v = physics.bodyVelocity(it.id);
          if (v && Math.abs(v[1]) > 2) L.events.push({ type: "splash", at: [p[0], POND.surface + 0.1, p[2]] });
        }
      } else wasIn.delete(it.id);
    }
    // People (physical bodies) in the water: heavy drag, barely float.
    for (const [id, e] of L.activeBodies) {
      const pp = e.rd.pelvisPos();
      if (!inPond(pp[0], pp[2]) || pp[1] > 0.9) {
        wasIn.delete(id);
        continue;
      }
      // Splashing about while down; once they're getting up their legs do the work.
      const st = e.bal.state;
      if (st === "fall" || st === "down") for (const bodyId of e.rd.ids) physics.buoyancy(bodyId, POND.surface, PERSON, 1.6, 0.4, dt);
      if (!wasIn.has(id)) {
        wasIn.add(id);
        L.events.push({ type: "splash", at: [pp[0], POND.surface + 0.1, pp[2]] });
        const a = L.agent(id);
        if (a && L.hour() > (a.wetUntil || 0)) L.say(id, "inThePond");
        if (a) a.wetUntil = L.hour() + 0.5;
      }
    }
    // You: wading.
    const p = L.playerPos();
    const wading = inPond(p.x, p.z) && p.y < -0.08;
    if (wading && !L.player.wading) L.events.push({ type: "splash", at: [p.x, POND.surface + 0.1, p.z] });
    L.player.wading = wading;
    if (wading) {
      L.player.wetUntil = Math.max(L.player.wetUntil, L.hour() + 0.25);
      const moving = Math.abs(sim.input.forward) + Math.abs(sim.input.right) > 0.1 && !sim.input.frozen;
      if (moving && sim.tick >= rippleAt) {
        rippleAt = sim.tick + 24;
        // A bow wave just ahead of your legs.
        L.events.push({ type: "ripple", at: [p.x + Math.sin(sim.input.yaw) * 0.45, POND.surface, p.z + Math.cos(sim.input.yaw) * 0.45] });
        // Kicking through the water: a splash every other stride.
        if (strides++ % 2 === 0) L.events.push({ type: "splash", at: [p.x + Math.sin(sim.input.yaw) * 0.6, POND.surface + 0.1, p.z + Math.cos(sim.input.yaw) * 0.6] });
      }
    }
  };
}
