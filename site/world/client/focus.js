// What's in front of you that you could act on, using the same reach rules as the simulation
// (sim/town.js REACH/TALK_REACH): zone interactables (doors, seats, boards, counters, switches),
// residents within talking distance, loose items within arm's reach.

import { collectWorldGeometry } from "../zones/index.js";
import { NPC_BY_ID } from "../npcs.js";
import { REACH, TALK_REACH } from "../sim/town.js";
import { itemName } from "../items-view.js";

export function gatherInteractables(state, time, life, bodyMap, view, lang, copy) {
  const { interactables } = collectWorldGeometry(state, time);
  const out = interactables.slice();
  if (!life) return out;
  for (const a of life.agents) {
    if (a.mode === "hidden" || Math.hypot(a.x - view.x, a.z - view.z) > TALK_REACH) continue;
    const npc = NPC_BY_ID.get(a.id);
    const name = npc?.character?.name?.[lang] || npc?.character?.name?.zh || a.id;
    out.push({ id: `agent-${a.id}`, kind: "agent", npcId: a.id, name, pos: [a.x, a.y + (a.mode === "sit" ? 0.7 : 1.1), a.z], radius: 3.0, label: { zh: name, en: name } });
  }
  // With Mr. Song's pass: ride a loop from the bus door while it's at the stop.
  if (life.play?.keepsakes.includes("pass") && life.bus.stopped) {
    out.push({ id: "bus-ride", kind: "act", pos: [7.75, 1.5, 3.2], radius: 3.0, label: { zh: copy.actions.ride, en: copy.actions.ride }, onInteract: (ctx) => ctx.act({ verb: "rideBus" }) });
  }
  // Bikes and the handcart within reach: get on / grab the handle.
  if (!life.player.bike && !life.player.cart) {
    for (const v of life.vehicles || []) {
      if (Math.hypot(v.pos[0] - view.x, v.pos[2] - view.z) > REACH + 0.5) continue;
      const label = v.kind === "bike" ? copy.actions.bike : copy.actions.cart;
      out.push({ id: `vehicle-${v.id}`, kind: "act", pos: [v.pos[0], v.pos[1] + 0.2, v.pos[2]], radius: 2.8, label: { zh: label, en: label }, onInteract: (ctx) => ctx.act({ verb: v.kind, target: v.id }) });
    }
  }
  for (const it of life.items) {
    const b = it.holder === null ? bodyMap.get(it.id) : null;
    if (b && Math.hypot(b[0] - view.x, b[2] - view.z) <= REACH) {
      const n = itemName(it.kind, lang);
      out.push({ id: `item-${it.id}`, kind: "item", itemId: it.id, pos: [b[0], b[1], b[2]], radius: 2.6, label: { zh: copy.actions.pickUp(n), en: copy.actions.pickUp(n) } });
    } else if (it.holder === "board") {
      out.push({ id: "item-board-keys", kind: "item", itemId: it.id, pos: [3.9, 1.2, -3.95], radius: 2.6, label: { zh: copy.takeFromBoard, en: copy.takeFromBoard } });
    }
  }
  return out;
}

// The interactable you're looking at: within its radius of your eyes and near the centre of view.
export function pickFocus(view, interactables, minDot) {
  const eyeY = view.eyeY();
  const dir = view.forward();
  let best = null;
  let bestScore = Infinity;
  for (const item of interactables) {
    const dx = item.pos[0] - view.x;
    const dy = item.pos[1] - eyeY;
    const dz = item.pos[2] - view.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > (item.radius ?? 3.4) || dist < 0.05) continue;
    const dot = (dx * dir[0] + dy * dir[1] + dz * dir[2]) / dist;
    if (dot < minDot) continue;
    const score = dist * (1.35 - dot);
    if (score < bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}
