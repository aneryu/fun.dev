// What's in front of you that you could act on, using the same reach rules as the simulation
// (sim/town.js REACH/TALK_REACH): zone interactables (doors, seats, boards, counters, switches),
// residents within talking distance, loose items within arm's reach.

import { collectWorldGeometry } from "../zones/index.js";
import { NPC_BY_ID } from "../npcs.js";
import { REACH, TALK_REACH, VEHICLE_REACH } from "../sim/town.js";
import { itemName } from "../items-view.js";

export function gatherInteractables(state, time, life, bodyMap, view, lang, copy) {
  const { interactables } = collectWorldGeometry(state, time);
  const out = interactables.slice();
  if (!life) return out;
  for (const a of life.agents) {
    if (a.mode === "hidden" || Math.hypot(a.x - view.x, a.z - view.z) > TALK_REACH) continue;
    const npc = NPC_BY_ID.get(a.id);
    const name = npc?.character?.name?.[lang] || npc?.character?.name?.zh || a.id;
    const down = ["fall", "down", "getUp"].includes(a.body?.state);
    out.push({ id: `agent-${a.id}`, kind: "agent", npcId: a.id, name, down, dist: Math.hypot(a.x - view.x, a.z - view.z), pos: [a.x, a.y + (down ? 0.25 : a.mode === "sit" ? 0.7 : 1.1), a.z], radius: 3.0, size: 0.45, label: { zh: name, en: name } });
  }
  // With Mr. Song's pass: ride a loop from the bus door while it's at the stop.
  if (life.play?.keepsakes.includes("pass") && life.bus.stopped) {
    out.push({ id: "bus-ride", kind: "act", pos: [7.75, 1.5, 3.2], radius: 3.0, label: { zh: copy.actions.ride, en: copy.actions.ride }, onInteract: (ctx) => ctx.act({ verb: "rideBus" }) });
  }
  // Bikes and the handcart within reach: get on / grab the handle.
  if (!life.player.bike && !life.player.cart) {
    for (const v of life.vehicles || []) {
      if (Math.hypot(v.pos[0] - view.x, v.pos[2] - view.z) > VEHICLE_REACH) continue;
      const label = v.kind === "bike" ? copy.actions.bike : copy.actions.cart;
      out.push({ id: `vehicle-${v.id}`, kind: "act", vehicleId: v.id, pos: [v.pos[0], v.pos[1] + 0.15, v.pos[2]], radius: 3.2, size: 0.75, label: { zh: label, en: label }, onInteract: (ctx) => ctx.act({ verb: v.kind, target: v.id }) });
    }
  }
  for (const it of life.items) {
    const b = it.holder === null ? bodyMap.get(it.id) : null;
    if (b && Math.hypot(b[0] - view.x, b[2] - view.z) <= REACH) {
      const n = itemName(it.kind, lang);
      out.push({ id: `item-${it.id}`, kind: "item", itemId: it.id, pos: [b[0], b[1], b[2]], radius: 2.6, size: it.kind === "bigCrate" ? 0.45 : it.kind === "crate" ? 0.35 : 0.22, label: { zh: copy.actions.pickUp(n), en: copy.actions.pickUp(n) } });
    } else if (it.holder === "board") {
      out.push({ id: "item-board-keys", kind: "item", itemId: it.id, pos: [3.9, 1.2, -3.95], radius: 2.6, label: { zh: copy.takeFromBoard, en: copy.takeFromBoard } });
    }
  }
  return out;
}

// The interactable you're looking at. Reticle first: whatever the centre of the screen is on
// (the ray from your eyes passes within the thing's size); of several, the best-centred wins.
// Failing that, the old "roughly in front of you and close" pick, so awkward targets still come
// up. The one you had stays picked unless another is clearly better centred (no flicker between
// neighbours). `from` (a box): only from inside it (light switches: not through walls).
// `reach`: horizontal distance the simulation allows (so a prompt never says "out of reach").
export function pickFocus(view, interactables, minDot, prev = null) {
  const eyeY = view.eyeY();
  const dir = view.forward();
  let aimed = null;
  let aimedT = Infinity;
  let best = null;
  let bestScore = Infinity;
  for (const item of interactables) {
    const f = item.from;
    if (f && !(view.x > f.x0 && view.x < f.x1 && view.z > f.z0 && view.z < f.z1)) continue;
    const nf = item.notFrom; // the "come round to the other side" stand-in
    if (nf && view.x > nf.x0 && view.x < nf.x1 && view.z > nf.z0 && view.z < nf.z1) continue;
    // `near` / `notNear`: [x, z, r] — within / beyond r of a spot (where the sim serves you).
    const nr = item.near;
    if (nr && Math.hypot(view.x - nr[0], view.z - nr[1]) > nr[2]) continue;
    const nn = item.notNear;
    if (nn && Math.hypot(view.x - nn[0], view.z - nn[1]) <= nn[2]) continue;
    if (item.reach && Math.hypot(item.pos[0] - view.x, item.pos[2] - view.z) > item.reach) continue;
    const dx = item.pos[0] - view.x;
    const dy = item.pos[1] - eyeY;
    const dz = item.pos[2] - view.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > (item.radius ?? 3.4) || dist < 0.05) continue;
    const t = dx * dir[0] + dy * dir[1] + dz * dir[2];
    if (t <= 0) continue;
    const perp = Math.sqrt(Math.max(0, dist * dist - t * t));
    // How centred it is for its size (small things get a floor so they aren't pixel hunts).
    const tol = Math.max(0.25, item.size ?? 0.3) + 0.06 * t;
    const off = (perp / tol) * (prev && item.id === prev.id ? 0.7 : 1);
    if (off <= 1 && off < aimedT) {
      aimed = item;
      aimedT = off;
    }
    const dot = t / dist;
    if (dot < minDot) continue;
    const score = dist * (1.35 - dot);
    if (score < bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return aimed || best;
}
