// How residents react to you (R-社会常识) and to what's handed to them: receiving things (story
// rules first, then generic: owners take back what's theirs, food gets eaten, anything else is
// handed back), topics, someone walking into their home, their lights going off, being shoved
// or hit by something thrown, a shout. Reactions need the resident to see or hear it.

import { LINES } from "../lines.js";
import { ROW_HOUSES, houseAt, houseGeometry } from "../../houses.js";
import { BUS_DOOR } from "./agents.js";
import { ITEM_KINDS } from "../town.js";
import { isBlocked } from "../nav.js";

const ITEM_MASS = (item) => ITEM_KINDS[item.kind]?.mass ?? 0.3;

const HOMES = { A: "gloomy", B: "courier-zip", C: "exact", D: "barista-milo", E: "painter-lin" };
const EASEL_BANK = [-17.3, -8.5];

export function installSocial(L) {
  const { sim } = L;
  for (const id of Object.keys(HOMES)) L.houses[id] = { light: false, visitor: false };

  const accept = (a, item) => L.giveTo(item, a.id);

  // ---- receiving things ---------------------------------------------------------------------------
  L.receive = (a, item) => {
    const kind = item.kind;
    const id = a.id;
    if (id === "driver-song" && kind === "coffee" && L.bus.stopped) {
      accept(a, item);
      L.reply(id, "songCoffee");
      L.consume(item);
      return L.chainA();
    }
    if (kind === "envelope" && id === "gloomy") {
      accept(a, item);
      return L.chainB(a);
    }
    if (kind === "envelope" && id === "courier-zip") {
      accept(a, item);
      L.reply(id, "zipDeliver");
      const g = L.agent("gloomy");
      L.errand(a, [{ to: { at: [g.x + 0.9, g.z] }, then: (z) => {
        const env = L.items.get("envelope");
        if (env && env.holder === z.id) L.giveTo(env, "gloomy");
        L.chainB(L.agent("gloomy"));
      } }]);
      return;
    }
    if (kind === "keys" && id === "courier-zip") {
      accept(a, item);
      L.reply(id, "zipKeys");
      return L.chainD();
    }
    if (id === "painter-lin" && (kind === "croissant" || kind === "breadBag")) {
      // She tears it up and scatters the crumbs on her bank of the pond.
      accept(a, item);
      L.reply(id, "linScatter");
      L.consume(item);
      for (let i = 0; i < 2; i++) L.spawnItem(L.newItemId("crumbs"), "crumbs", { at: [EASEL_BANK[0] + i * 0.35, 0.15, EASEL_BANK[1] - 0.15 * i] });
      return;
    }
    if (kind === "beret" && id === "painter-lin") {
      accept(a, item);
      item.holder = "head:painter-lin";
      a.holding = null;
      L.player.coins += 2;
      return L.reply(id, "linHatBack");
    }
    if (kind === "pencil" && id === "exact") {
      accept(a, item);
      L.spawnItem(L.newItemId("receipt"), "receipt", { holder: "player" });
      return L.reply(id, "exactReceipt");
    }
    if (kind === "pencil" && id === "detective-holmes") {
      accept(a, item);
      return L.reply(id, "holmesSolved");
    }
    if (kind === "coffee" && id === "exact") return L.reply(id, "exactWarmWater");
    if (kind === "coffee" && id === "barista-milo") return L.reply(id, "miloTakeIt");
    if (item.owner === id) {
      accept(a, item);
      L.player.coins += 2;
      return L.reply(id, "thanksMine");
    }
    if (item.tags.includes("food") || item.tags.includes("drink")) {
      accept(a, item);
      L.reply(id, item.tags.includes("drink") ? "slurp" : "yum");
      return L.consume(item);
    }
    L.reply(id, "whatsThis");
  };

  // ---- topics -----------------------------------------------------------------------------------------
  L.hearTopic = (a, topic) => {
    const id = a.id;
    const hour = L.hour();
    if (id === "driver-song" && topic === "milo-coffee" && L.bus.stopped && !L.flags.A) {
      const cup = L.items.get("coffee");
      L.reply(id, "songRunsForCoffee");
      L.disengage(a);
      L.errand(a, [
        { to: cup && cup.holder === null ? { at: [L.itemPos(cup)[0] - 0.6, L.itemPos(cup)[2]] } : "cafeCounter", run: true, then: (s) => {
          const c = L.items.get("coffee");
          if (c && c.holder === null) {
            L.giveTo(c, s.id);
            L.consume(c);
          }
          L.say(s.id, "songCoffee");
          if (L.bus.run === 8) L.say("exact", "exactLate");
          L.chainA();
        } },
        { to: { at: BUS_DOOR, yaw: Math.PI }, run: true },
      ]);
      return;
    }
    if (id === "gloomy" && topic === "blue-letter" && !L.flags.B) {
      L.reply(id, "gloomyGoesLooking");
      L.disengage(a);
      L.errand(a, [{ to: "lampW8", then: (g) => {
        const env = L.items.get("envelope");
        const p = env && env.holder === null ? L.itemPos(env) : null;
        if (p && Math.hypot(p[0] - g.x, p[2] - g.z) < 3 && L.canSee(g, p[0], p[2], { fov: -1 })) {
          L.giveTo(env, g.id);
          L.chainB(g);
        } else {
          L.say(g.id, "gloomyNobody");
        }
      } }]);
      return;
    }
    if (id === "courier-zip" && topic === "cafe-glint" && !L.flags.D) {
      const keys = L.items.get("keys");
      if (keys && keys.holder === null) {
        L.reply(id, "zipGlint");
        L.disengage(a);
        const p = L.itemPos(keys);
        L.errand(a, [{ to: { at: [p[0] + 0.4, p[2]] }, then: (z) => {
          const k = L.items.get("keys");
          const q = k && k.holder === null ? L.itemPos(k) : null;
          if (!q || Math.hypot(q[0] - z.x, q[2] - z.z) > 1.5) return false;
          L.giveTo(k, z.id);
          L.say(z.id, "zipKeys");
          L.chainD();
        } }]);
        return;
      }
    }
    if (id === "courier-zip" && topic === "key-on-board" && !L.flags.D && hour >= 18) {
      L.reply(id, "zipToBoard");
      L.disengage(a);
      L.errand(a, [{ to: "board", run: true, then: (z) => {
        const keys = L.items.get("keys");
        if (!keys || keys.holder !== "board") return false;
        L.giveTo(keys, z.id);
        L.board.keyNotice = false;
        L.say(z.id, "zipKeys");
        L.chainD();
      } }]);
      return;
    }
    const key = `topic:${id}:${topic}`;
    L.reply(id, LINES[key] ? key : `topic:*:${topic}`);
  };

  // ---- shoves, throws, shouts -------------------------------------------------------------------------
  const witnesses = (x, z, except) => [...L.agents.values()].filter((o) => o.id !== except && o.mode !== "hidden" && L.canSee(o, x, z, { range: 14 }));

  // A shove or a blow. `hard`: one that floors them (a kick, a throw, a bike at speed) — that
  // counts double, they hold it against you for minutes, and people come over to look.
  L.onShoved = (a, { hard = false } = {}) => {
    a.grudgeUntil = Math.max(a.grudgeUntil, sim.tick + 60 * (hard ? 300 : 60));
    if (hard) {
      a.hardGrudgeUntil = sim.tick + 60 * 300;
      a.flooredAt = sim.tick; // they say so when they're back on their feet (onRecovered)
    }
    L.offence(hard ? "assault" : "shove", a.x, a.z, hard ? 2 : 1);
    L.emote(a.id, "!", 240);
    L.say(a.id, "pushed");
    const seen = witnesses(a.x, a.z, a.id);
    for (const o of seen) {
      o.lookAt = "player";
      o.lookUntil = sim.tick + 150;
      L.emote(o.id, "!", 150);
      // The timid don't stay to watch.
      if (o.id === "timid" && hard && !o.errand && !o.talking) flee(o, 7);
    }
    if (a.id === "timid") flee(a, 6);
    if (hard) gather(a, seen);
  };

  // Onlookers: the nearest few who saw it walk over (from their side), stand round and stare at
  // you for a few seconds, say something, then go back to their day.
  const GAWKERS = 3;
  function gather(victim, seen) {
    const free = seen
      .filter((o) => !["patrol", "driver-song", "timid"].includes(o.id) && !o.errand && !o.talking && !o.onBus && !o.bodyBusy
        && o.goal?.activity !== "sleep" && (o.gawkedAt || -1e9) < sim.tick - 60 * 20 && Math.hypot(o.x - victim.x, o.z - victim.z) < 12)
      .sort((p, q) => Math.hypot(p.x - victim.x, p.z - victim.z) - Math.hypot(q.x - victim.x, q.z - victim.z))
      .slice(0, GAWKERS);
    free.forEach((o, i) => {
      const d = Math.hypot(o.x - victim.x, o.z - victim.z) || 1;
      const ang = Math.atan2(o.x - victim.x, o.z - victim.z) + (i - 1) * 0.5;
      const at = [victim.x + Math.sin(ang) * 2.6, victim.z + Math.cos(ang) * 2.6];
      if (isBlocked(L.nav, at[0], at[1])) return;
      o.gawkedAt = sim.tick;
      if (o.mode === "sit") o.mode = "stand";
      L.errand(o, [{ to: { at, yaw: Math.atan2(victim.x - at[0], victim.z - at[1]) }, run: d > 6, activity: "gawk", then: (b) => {
        b.lingerUntil = sim.tick + 60 * 6;
        b.lookAt = "player";
        b.lookUntil = sim.tick + 60 * 6;
        L.say(b.id, `gawk${1 + (i % 3)}`);
      } }]);
    });
  }

  // Walking into someone: they're nudged aside (a small push on their body, a step to keep their
  // balance) and say so — you don't ghost through people, and it isn't an assault either.
  let lastPos = null;
  L.bumpStep = () => {
    const p = L.playerPos();
    const v = lastPos ? [(p.x - lastPos[0]) * 60, (p.z - lastPos[1]) * 60] : [0, 0];
    lastPos = [p.x, p.z];
    const speed = Math.hypot(v[0], v[1]);
    if (speed < 0.8 || L.player.bike) return;
    for (const a of L.agents.values()) {
      if (a.mode === "hidden" || a.mode === "sit" || a.id === "patrol" || (a.bumpedAt || -1e9) > sim.tick - 60) continue;
      const dx = a.x - p.x;
      const dz = a.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.62 || d < 1e-3 || (dx * v[0] + dz * v[1]) / (d * speed) < 0.3) continue;
      a.bumpedAt = sim.tick;
      const k = 18 + speed * 6; // a brisk walk ≈ 40 N·s: a step, not a fall
      L.bodyImpulse(a, [(dx / d) * k, 0, (dz / d) * k], "torso");
      L.say(a.id, a.id === "timid" ? "startled" : "excuseMe");
    }
  };

  // Back on their feet after being floored.
  L.onRecovered = (a) => {
    if (!a.flooredAt || sim.tick - a.flooredAt > 60 * 30 || !(a.wentDown >= a.flooredAt)) return;
    a.flooredAt = 0;
    L.say(a.id, "floored");
    a.lookAt = "player";
    a.lookUntil = sim.tick + 60 * 4;
  };

  L.onHit = (a, item) => {
    const wet = item.tags.includes("wet");
    // The blow itself: momentum of the thrown thing into their body.
    const v = L.physics.bodyVelocity(item.id);
    const m = ITEM_MASS(item);
    if (v) L.bodyImpulse(a, [v[0] * m * 1.5, 0, v[2] * m * 1.5], "torso");
    if (wet) {
      a.wetUntil = L.hour() + 0.5;
      L.burstBalloon(item, [a.x, a.y + 1.2, a.z]);
      // Some people just throw one back — that's a water fight, not trouble.
      if (L.retaliate(a)) return;
    }
    a.grudgeUntil = sim.tick + 60 * 60;
    L.say(a.id, wet ? "soaked" : "ouch");
    L.offence("hit", a.x, a.z, wet ? 1 : 2);
    if (L.canSeePlayer(a, { fov: -1 })) {
      a.lookAt = "player";
      a.lookUntil = sim.tick + 180;
    }
  };

  L.flee = (a, dist) => flee(a, dist);
  function flee(a, dist) {
    const p = L.playerPos();
    const d = Math.hypot(a.x - p.x, a.z - p.z) || 1;
    L.goTo(a, { at: [a.x + ((a.x - p.x) / d) * dist, a.z + ((a.z - p.z) / d) * dist] }, "flee", { run: true });
    a.entry = -1; // back to the schedule afterwards
  }

  L.onShout = (p, range) => {
    let nearest = null;
    for (const a of L.agents.values()) {
      if (a.mode === "hidden" || !L.canHear(p.x, p.z, a.x, a.z, range)) continue;
      a.lookAt = "player";
      a.lookUntil = sim.tick + 150;
      L.emote(a.id, "!", 150);
      const d = Math.hypot(a.x - p.x, a.z - p.z);
      if (!nearest || d < nearest.d) nearest = { a, d };
      if (a.id === "timid" && d < 10) flee(a, 5);
    }
    if (nearest) L.say(nearest.a.id, nearest.a.id === "exact" ? "exactNoise" : nearest.a.goal?.activity === "sleep" ? "wokenUp" : "startled");
    // The nearest free person who heard (and isn't already beside you) comes over to see what
    // you want.
    const eligible = (o) => !["patrol", "driver-song", "timid", "exact"].includes(o.id) && o.mode !== "hidden" && !o.errand && !o.talking && !o.onBus && !o.bodyBusy
      && o.goal?.activity !== "sleep" && o.goal?.activity !== "work" && o.goal?.activity !== "drive" && sim.tick > (o.calledAt || -1e9) + 60 * 30
      && L.canHear(p.x, p.z, o.x, o.z, range);
    const n = [...L.agents.values()]
      .map((o) => ({ o, d: Math.hypot(o.x - p.x, o.z - p.z) }))
      .filter(({ o, d }) => d > 2.5 && d < 12 && eligible(o))
      .sort((x, y) => x.d - y.d || (x.o.id < y.o.id ? -1 : 1))[0]?.o;
    const free = Boolean(n);
    if (free && L.trouble.level < 2) {
      // A free spot 1.6 m from you on their side (or round a bit if that's blocked).
      const base = Math.atan2(n.x - p.x, n.z - p.z);
      const at = [0, 0.7, -0.7, 1.4, -1.4]
        .map((da) => [p.x + Math.sin(base + da) * 1.6, p.z + Math.cos(base + da) * 1.6])
        .find((c) => !isBlocked(L.nav, c[0], c[1]));
      if (at) {
        n.calledAt = sim.tick;
        if (n.mode === "sit") n.mode = "stand";
        L.errand(n, [{ to: { at, yaw: Math.atan2(p.x - at[0], p.z - at[1]) }, activity: "called", then: (b) => {
          b.lingerUntil = sim.tick + 60 * 5;
          b.lookAt = "player";
          b.lookUntil = sim.tick + 60 * 5;
          L.say(b.id, "calledOver");
        } }]);
      }
    }
    if (L.canHear(p.x, p.z, L.duck.x, L.duck.z, 14)) L.startleDuck(0.15);
  };

  // Thrown things that hit someone.
  L.checkHits = () => {
    for (const [itemId, f] of L.flying) {
      const item = L.items.get(itemId);
      const pos = item && item.holder === null ? L.physics.bodyPosition(itemId) : null;
      const vel = pos ? L.physics.bodyVelocity(itemId) : null;
      if (!pos || sim.tick > f.until || Math.hypot(vel[0], vel[1], vel[2]) < 2) {
        L.flying.delete(itemId);
        continue;
      }
      for (const a of L.agents.values()) {
        if (a.mode === "hidden" || f.hit.has(a.id)) continue;
        if (Math.hypot(pos[0] - a.x, pos[2] - a.z) < 0.4 && pos[1] > a.y + 0.1 && pos[1] < a.y + 1.9) {
          f.hit.add(a.id);
          L.onHit(a, item);
        }
      }
    }
  };

  // ---- homes: visitors and lights -------------------------------------------------------------------
  const residentHome = (h) => {
    const a = L.agent(HOMES[h]);
    const inside = a && a.mode !== "hidden" && houseAt(a.x, a.z)?.id === h;
    return inside ? a : null;
  };

  L.setLight = (h, on, byPlayer = false) => {
    const house = L.houses[h];
    if (house.light === on) return;
    house.light = on;
    if (!byPlayer) return;
    house.playerOff = !on;
    house.playerOn = on;
    const a = residentHome(h);
    if (a && a.goal?.activity !== "sleep" && L.canSeePlayer(a, { fov: -1, range: 8 })) {
      L.say(a.id, on ? "lightOnThanks" : "whoTurnedOff");
      if (!on) L.offence("lights", a.x, a.z, 1);
      if (!on && L.hour() > 18.5) {
        const g = houseGeometry(ROW_HOUSES.find((b) => b.id === h));
        L.errand(a, [{ to: { at: [g.doorX + 0.9, g.fz + 0.75] }, then: () => {
          L.houses[h].light = true;
        } }]);
      }
    }
  };

  L.socialThink = () => {
    const p = L.playerPos();
    const inHouse = houseAt(p.x, p.z)?.id || null;
    const hour = L.hour();
    for (const h of Object.keys(HOMES)) {
      const house = L.houses[h];
      const a = residentHome(h);
      // Residents keep their own lights: on when home and awake after dusk, off when asleep/out.
      const settled = a && a.mode !== "walk" && !a.errand;
      if (a && !house.wasHome) {
        // Coming home resets whatever a visitor did to the switch.
        house.playerOff = false;
        house.playerOn = false;
      }
      house.wasHome = Boolean(a);
      if (settled && a.goal?.activity !== "sleep" && hour > 18.5 && !house.light && !house.playerOff) house.light = true;
      if (settled && a.goal?.activity === "sleep" && house.light) house.light = false;
      if (!a && house.light && !house.playerOn && L.agent(HOMES[h]).mode !== "walk") house.light = false;
      // Visitors: the resident notices you walking in (once per visit).
      if (inHouse === h && !house.visitor) {
        if (a && L.canSeePlayer(a, { fov: -1, range: 9 })) {
          house.visitor = true;
          L.emote(a.id, a.goal?.activity === "sleep" ? "?" : "!", 200);
          L.say(a.id, a.goal?.activity === "sleep" ? "wokenUp" : `visitor:${a.id}`);
          // Sneaking into someone's home at night is trouble.
          if (L.hour() >= 21.5) L.trouble.points += 1;
          a.lookAt = "player";
          a.lookUntil = sim.tick + 240;
        }
      }
      if (inHouse !== h) house.visitor = false;
    }
  };

  // Owners spot their lost things right next to them and pick them up.
  L.ownersReclaim = () => {
    for (const a of L.agents.values()) {
      if (a.mode === "hidden" || a.mode === "walk" || a.errand || a.talking) continue;
      for (const { it } of L.looseNear(a.x, a.z, 1.4)) {
        if (it.owner !== a.id || it.kind === "envelope") continue;
        const p = L.itemPos(it);
        if (!L.canSee(a, p[0], p[2], { fov: -1 })) continue;
        L.giveTo(it, a.id);
        L.say(a.id, "foundMine");
        if (it.id === "keys") L.chainD();
        if (it.id === "beret") {
          it.holder = "head:painter-lin";
          a.holding = null;
        }
      }
    }
  };

  L.houseLights = () => {
    const out = {};
    for (const h of Object.keys(HOMES)) out[h] = { down: L.houses[h].light ? 1 : 0, up: 0 };
    return out;
  };
}
