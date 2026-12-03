// Weighted physics hands (docs/town-life-design.md §0.3). What you hold stays a real body: each
// tick it is pulled (with limited force, scaled by how heavy it is) towards where your hands are,
// so it bumps into walls and people, and if it snags too far away you lose your grip.
//
// Weight classes (kg): light < 2 (one hand) · medium < 30 (both arms, you walk slower) ·
// heavy (can't lift — you drag it along the ground, slowly).

import { ITEM_KINDS } from "../town.js";

export const LIGHT = 2;
export const MEDIUM = 30;

export function installHands(L) {
  const { sim, physics } = L;
  L.player.grip = null; // { id, mass, cls: "light"|"medium"|"heavy" }

  const massOf = (item) => ITEM_KINDS[item.kind]?.mass ?? 1;
  const classOf = (m) => (m < LIGHT ? "light" : m < MEDIUM ? "medium" : "heavy");

  // Grab a loose item's body (called by actions.pickup once reach etc. are checked).
  L.grip = (item) => {
    const m = massOf(item);
    item.holder = "player";
    item.marker = null;
    L.player.hand = item.id;
    const p0 = L.playerPos();
    L.player.grip = { id: item.id, mass: m, cls: classOf(m), last: [p0.x, p0.z], lift: sim.tick + 40, snag: 0 };
    if (!physics.bodyPosition(item.id)) {
      // Coming out of a pocket / someone's hand: it appears in yours.
      const p = L.playerPos();
      L.addItemBody(item, [p.x + Math.sin(sim.input.yaw) * 0.55, p.y + 1.2, p.z + Math.cos(sim.input.yaw) * 0.55]);
    }
  };

  // Let go: optional throw velocity [x, y, z].
  L.ungrip = (vel = null) => {
    const g = L.player.grip;
    if (!g) return null;
    L.player.grip = null;
    const item = L.items.get(g.id);
    if (item) item.holder = null;
    if (L.player.hand === g.id) L.player.hand = null;
    if (vel) physics.setVelocity(g.id, vel);
    return item;
  };

  // Where your hands are: in front of your chest, lower for heavier things, on the ground for
  // things you drag.
  const handTarget = () => {
    const p = L.playerPos();
    const yaw = sim.input.yaw;
    const pitch = Math.max(-0.9, Math.min(0.6, sim.input.pitch || 0));
    const g = L.player.grip;
    // Winding up a throw pulls it back over your shoulder (not for things you drag).
    const wind = g.cls === "heavy" ? 0 : Math.max(0, Math.min(1, sim.input.charge || 0));
    const dist = (g.cls === "light" ? 0.55 : g.cls === "medium" ? 0.75 : 1.1) - wind * 0.4;
    const y = g.cls === "heavy" ? p.y + 0.35 : p.y + 1.2 + Math.sin(pitch) * dist * 0.8 - (g.cls === "medium" ? 0.2 : 0) + wind * 0.3;
    const side = wind * 0.25; // to your right
    return [p.x + Math.sin(yaw) * dist - Math.cos(yaw) * side, y, p.z + Math.cos(yaw) * dist + Math.sin(yaw) * side];
  };

  L.handsStep = (dt) => {
    const g = L.player.grip;
    if (!g) return;
    const item = L.items.get(g.id);
    const pos = physics.bodyPosition(g.id);
    if (!item || !pos || item.holder !== "player") {
      L.player.grip = null;
      return;
    }
    const t = handTarget();
    // You moved without walking (a page turn, a bus ride, stepping off at a stop): what you
    // hold comes with you.
    const p = L.playerPos();
    if (g.last && Math.hypot(p.x - g.last[0], p.z - g.last[1]) > 1.5) physics.setPosition(g.id, t);
    g.last = [p.x, p.z];
    const now = physics.bodyPosition(g.id);
    pos[0] = now[0];
    pos[1] = now[1];
    pos[2] = now[2];
    const d = [t[0] - pos[0], t[1] - pos[1], t[2] - pos[2]];
    const dist = Math.hypot(d[0], d[1], d[2]);
    // Snagged on something (or yanked away): you lose your grip.
    // (Not while it's still coming up off the floor; and only if it stays snagged a moment.)
    g.snag = dist > (g.cls === "heavy" ? 1.6 : 0.9) && sim.tick > g.lift ? g.snag + 1 : 0;
    if (g.snag > 8 && g.cls === "light") {
      // Small things you just hold tighter: back into your hand.
      physics.setPosition(g.id, t);
      physics.setVelocity(g.id, [0, 0, 0]);
      g.snag = 0;
    } else if (g.snag > 8) {
      L.ungrip();
      L.fail("lostGrip");
      return;
    }
    // Velocity drive towards the hands; heavier things respond more sluggishly.
    const k = g.cls === "light" ? 14 : g.cls === "medium" ? 8 : 4;
    const maxV = g.cls === "light" ? 9 : g.cls === "medium" ? 5 : 2.2;
    let v = [d[0] * k, d[1] * k, d[2] * k];
    if (g.cls === "heavy") v[1] = Math.min(v[1], 0); // dragged, not lifted
    const vm = Math.hypot(v[0], v[1], v[2]);
    if (vm > maxV) v = v.map((x) => (x * maxV) / vm);
    physics.setVelocity(g.id, v);
    physics.dampSpin(g.id, g.cls === "heavy" ? 0.6 : 0.2);
    void dt;
  };

  // Carrying slows you down.
  L.carrySpeed = () => {
    const g = L.player.grip;
    if (!g) return 1;
    return g.cls === "light" ? 1 : g.cls === "medium" ? 0.65 : 0.4;
  };
}
