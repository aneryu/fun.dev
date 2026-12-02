// Cardboard breaks (docs/town-life-design.md §0.4): boxes burst into pieces when kicked hard or
// when they hit something at speed. Pieces are real (light) bodies you can pick up; they stay
// for the day (oldest ones are tidied away past a cap) and the page turn restores everything.

const PIECES = { crate: 4, bigCrate: 6 };
const KICK_BREAK = 180; // N·s
const IMPACT_BREAK = 6.5; // m/s, then a sudden stop
const MAX_SHARDS = 60;

export function installBreakables(L) {
  const { sim, physics } = L;
  const lastSpeed = new Map();
  const shards = [];

  function shatter(it) {
    const pos = physics.bodyPosition(it.id);
    const vel = physics.bodyVelocity(it.id) || [0, 0, 0];
    if (!pos) return;
    const n = PIECES[it.kind] || 4;
    L.consume(it);
    L.events.push({ type: "break", at: pos });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + sim.rng() * 0.6;
      const s = 1.5 + sim.rng() * 2;
      const id = L.newItemId("shard");
      L.spawnItem(id, "shard", {
        at: [pos[0] + Math.cos(a) * 0.15, pos[1] + 0.1 + i * 0.03, pos[2] + Math.sin(a) * 0.15],
        vel: [vel[0] * 0.5 + Math.cos(a) * s, 1.5 + sim.rng() * 2, vel[2] * 0.5 + Math.sin(a) * s],
      });
      shards.push(id);
    }
    while (shards.length > MAX_SHARDS) {
      const old = L.items.get(shards.shift());
      if (old && old.holder === null) L.consume(old);
    }
  }
  L.shatter = shatter;

  L.onKickItem = (it, power) => {
    if (it.tags.includes("breakable") && power >= KICK_BREAK) shatter(it);
  };

  // Thrown / kicked boxes that slam into something.
  L.breakablesStep = () => {
    for (const it of [...L.items.values()]) {
      if (!it.tags.includes("breakable") || it.holder !== null) continue;
      const v = physics.bodyVelocity(it.id);
      if (!v) continue;
      const s = Math.hypot(v[0], v[1], v[2]);
      const prev = lastSpeed.get(it.id) || 0;
      lastSpeed.set(it.id, s);
      if (prev > IMPACT_BREAK && s < prev * 0.45) shatter(it);
    }
  };
}
