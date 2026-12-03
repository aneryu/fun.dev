// Items (rule R-有起因): every item is always somewhere — loose (a physics body), in someone's
// hand, in the player's hand or pocket, or pinned to the board. Items only appear by being
// made/dropped by someone and only disappear by being eaten, drunk or carried off the map.

import { ITEM_KINDS, START_ITEMS } from "../town.js";

const CRATES_AT = [
  { id: "crate-1", kind: "bigCrate", at: [8.2, 0.35, -11.6] },
  { id: "crate-2", kind: "crate", at: [8.2, 1.06, -11.6] },
  { id: "crate-3", kind: "crate", at: [9.2, 0.3, -12.1] },
  { id: "crate-4", kind: "crate", at: [0.9, 0.3, 0.6] },
  // A stack behind the bus shelter, a few by the park path and on the terrace.
  { id: "crate-5", kind: "bigCrate", at: [2.4, 0.35, 0.9] },
  { id: "crate-6", kind: "crate", at: [2.4, 1.0, 0.9] },
  { id: "crate-7", kind: "crate", at: [-11.8, 0.3, -2.6] },
  { id: "crate-8", kind: "crate", at: [-12.5, 0.3, -2.2] },
  { id: "crate-9", kind: "crate", at: [6.2, 3.5, -24.0] },
];

export function installItems(L) {
  const { physics } = L;

  L.spawnItem = (id, kind, { at = null, holder = null, owner = null, vel = null, marker = null } = {}) => {
    const def = ITEM_KINDS[kind];
    const item = { id, kind, holder: null, owner, marker, tags: def.tags };
    L.items.set(id, item);
    if (at) L.dropItem(item, at, vel);
    else L.giveTo(item, holder);
    return item;
  };

  L.newItemId = (kind) => `${kind}-${L.nextId++}`;

  // Into the world as a physics body.
  L.dropItem = (item, at, vel = null) => {
    const def = ITEM_KINDS[item.kind];
    L.detach(item);
    item.holder = null;
    L.addItemBody(item, at, vel, def.tags.includes("light") ? 0.35 : 1);
  };

  // Its physical body: a rigid box, or (water balloons) a pressurised soft body.
  L.addItemBody = (item, at, vel = null, gravityFactor = 1) => {
    const def = ITEM_KINDS[item.kind];
    if (def.soft) physics.addSoftBall(item.id, at, def.size[0] / 2, def.mass, vel);
    else physics.addDynamicBox(item.id, at, def.size, def.mass, vel, gravityFactor);
  };

  // Out of whatever has it now.
  L.detach = (item) => {
    // Loose, or in your (physical) hands: take its body out of the world.
    if ((item.holder === null || item.holder === "player") && physics.bodyPosition(item.id)) physics.removeDynamic(item.id);
    if (L.player.grip?.id === item.id) L.player.grip = null;
    const prev = item.holder ? L.agent(item.holder) : null;
    if (prev && prev.holding === item.id) prev.holding = null;
    if (item.holder === "player" || item.holder === "pocket") {
      if (L.player.hand === item.id) L.player.hand = null;
      L.player.pockets = L.player.pockets.map((p) => (p === item.id ? null : p));
    }
  };

  // Hand-to-hand (agent id, "player", "board", or null for "nowhere yet").
  L.giveTo = (item, holder) => {
    L.detach(item);
    item.holder = holder;
    item.marker = null;
    const a = holder ? L.agent(holder) : null;
    if (a) {
      if (a.holding && a.holding !== item.id) {
        // Hands are full: the previous thing goes into their bag (stays theirs, out of sight).
        const old = L.items.get(a.holding);
        if (old) old.holder = `bag:${a.id}`;
      }
      a.holding = item.id;
    }
    if (holder === "player") L.grip(item); // your hands are physical: it's a body in your grip
  };

  // Eaten / drunk / gone with someone: the only way an item stops existing.
  L.consume = (item) => {
    L.detach(item);
    L.items.delete(item.id);
  };

  L.itemPos = (item) => {
    if (!item) return null;
    if (item.holder === null) return physics.bodyPosition(item.id);
    const a = L.agent(item.holder);
    if (a) return [a.x, a.y + 1.0, a.z];
    if (item.holder === "player") {
      const p = L.playerPos();
      return [p.x, p.y + 1.2, p.z];
    }
    if (item.holder === "board") return [3.9, 1.2, -3.95];
    return null;
  };

  // Loose items near a point, optionally filtered by tag.
  L.looseNear = (x, z, r, tag = null) => {
    const out = [];
    for (const it of L.items.values()) {
      if (it.holder !== null) continue;
      if (tag && !it.tags.includes(tag)) continue;
      const p = physics.bodyPosition(it.id);
      if (!p) continue;
      const d = Math.hypot(p[0] - x, p[2] - z);
      if (d <= r) out.push({ it, p, d });
    }
    return out.sort((a, b) => a.d - b.d || (a.it.id < b.it.id ? -1 : 1));
  };

  for (const s of START_ITEMS) L.spawnItem(s.id, s.kind, { holder: s.holder, owner: s.owner });
  // Loose cardboard boxes around town (pick up, stack, kick, break).
  for (const c of CRATES_AT) L.spawnItem(c.id, c.kind, { at: c.at });
}
