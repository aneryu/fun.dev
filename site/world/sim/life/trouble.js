// Trouble (麻烦值) and the town patrol (docs/town-life-design.md §7).
//  - Mischief only counts if someone saw (or, for noise, heard) it: witnesses call it out.
//  - 1+ point: level 1 (people remember); 3+: level 2 (Patrol Gu comes running, whistle);
//    6+: level 3 (everyone keeps away, Milo won't serve you).
//  - Out of everyone's sight, it cools down; Gu gives up when he loses you long enough.
//  - Caught: walked home, door locked from outside for half a town-hour (GROUNDED_HOURS).
//  - Home with the door shut (and him outside): hidden — he waits at the door, then gives up.

import { findPath } from "../nav.js";

const LEVELS = [1, 3, 6];
const GROUNDED_HOURS = 0.5; // shut in at home for half a town-hour (≈22 s), then let out
const PATROL_RUN = 5.2; // m/s: you outrun him sprinting (6.6), not walking (4.2)
const PATROL_POST = [33.0, 6.5]; // east end of Main Street
// Where he can come into town from: both ends of Main Street, the park path, the terrace steps.
const ENTRIES = [PATROL_POST, [-32.0, 6.5], [-24.0, -12.0], [0.0, -26.0], [21.0, -12.0]];
const HOME_INSIDE = [-6.0, -6.4];
const HOME_DOOR = [-6.0, -2.0];
const HOME_ROOM = { x0: -10, x1: -2, z0: -10, z1: -2 }; // zones/home.js HOME_BOUNDS

export function installTrouble(L) {
  const { sim, nav } = L;
  L.trouble = { points: 0, lastSeen: -1e9, level: 0, grounded: false, caughtAt: null, holding: 0 };
  L.player.held = false; // in Gu's grip for a moment before he walks you home

  const level = () => {
    const p = L.trouble.points;
    return p >= LEVELS[2] ? 3 : p >= LEVELS[1] ? 2 : p >= LEVELS[0] ? 1 : 0;
  };

  // Something naughty happened at (x, z). `noise`: also counts if merely heard.
  L.offence = (kind, x, z, weight = 1, { noise = 0, except = null } = {}) => {
    const witnesses = [];
    for (const a of L.agents.values()) {
      if (a.mode === "hidden" || a.id === except || a.goal?.activity === "sleep") continue;
      const sees = L.canSee(a, x, z, { range: 18 });
      const hears = noise > 0 && L.canHear(x, z, a.x, a.z, noise);
      if (sees || hears) witnesses.push(a);
    }
    if (!witnesses.length) return false;
    L.trouble.points += weight;
    L.trouble.lastSeen = sim.tick;
    const w = witnesses.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    if (w.id !== "patrol") L.say(w.id, kind === "noise" ? "noiseComplaint" : "sawThat");
    for (const a of witnesses) {
      a.lookAt = "player";
      a.lookUntil = sim.tick + 180;
      if (kind !== "noise") a.sawOffenceAt = sim.tick; // they'll bring it up if you talk to them
    }
    return true;
  };

  // ---- the patrol ---------------------------------------------------------------------------------
  const gu = () => L.agent("patrol");
  // He comes in from whichever edge of town is a fair run from you (not on top of you, not from
  // the far end), heading for where the trouble was reported.
  function dispatch() {
    const g = gu();
    const p = L.playerPos();
    const byDist = ENTRIES.map((e) => ({ e, d: Math.hypot(e[0] - p.x, e[1] - p.z) })).sort((a, b) => a.d - b.d);
    const from = (byDist.find((x) => x.d >= 22) || byDist[byDist.length - 1]).e; // a real head start
    g.onBus = false;
    g.mode = "stand";
    g.x = from[0];
    g.z = from[1];
    g.y = 0;
    g.yaw = Math.atan2(p.x - from[0], p.z - from[1]);
    g.goal = { activity: "chase", at: [p.x, p.z], run: true };
    g.chase = { lastKnown: [p.x, p.z], lostAt: sim.tick, repath: 0, since: sim.tick };
    L.events.push({ type: "sound", name: "whistle", at: [g.x, g.z] });
    L.say("patrol", "patrolComing", { range: 40 });
  }
  function standDown() {
    const g = gu();
    g.chase = null;
    L.goTo(g, { at: PATROL_POST }, "patrolHome", {
      then: (a) => {
        a.mode = "hidden";
        a.onBus = true;
      },
    });
  }

  // Caught: Gu has you by the arm for a moment (you see him, he says so), then walks you home.
  function collar() {
    const g = gu();
    const p = L.playerPos();
    L.trouble.holding = sim.tick + 100;
    if (L.player.bike) L.dismount();
    if (L.player.cart) L.grabCart();
    L.player.held = true;
    g.chase = null;
    g.path = null;
    g.mode = "stand";
    g.yaw = Math.atan2(p.x - g.x, p.z - g.z);
    L.player.face = { yaw: Math.atan2(g.x - p.x, g.z - p.z), pitch: 0.05, tick: sim.tick };
    L.say("patrol", "patrolGotYou", { range: 40 });
    L.events.push({ type: "caught" });
  }

  function caught() {
    const g = gu();
    L.player.held = false;
    L.trouble.holding = 0;
    L.trouble.points = 0;
    L.trouble.grounded = true;
    L.trouble.groundedUntil = L.hour() + GROUNDED_HOURS;
    L.trouble.caughtAt = sim.tick;
    L.say("patrol", "patrolCaught", { range: 40 });
    // Walked home: you're placed inside and the door is locked behind you.
    const pl = L.player;
    if (pl.hand) {
      const it = L.items.get(pl.hand);
      if (it?.tags.includes("wet")) L.consume(it);
    }
    pl.seated = null;
    L.physics.teleportPlayer(HOME_INSIDE[0], 0.05, HOME_INSIDE[1]);
    sim.state.homeDoorOpen = false;
    sim.state.homeDoorLocked = true;
    g.x = HOME_DOOR[0];
    g.z = HOME_DOOR[1] + 1.2;
    g.chase = null;
    standDown();
  }

  L.troubleThink = () => {
    const t = L.trouble;
    if (t.grounded && L.hour() >= t.groundedUntil) {
      // Time served: the door's unlocked (a note under it: "Behave. — Gu").
      t.grounded = false;
      sim.state.homeDoorLocked = false;
      L.events.push({ type: "notice", key: "released" });
    }
    if (t.holding) {
      if (sim.tick >= t.holding) caught();
      return;
    }
    const p = L.playerPos();
    // Seen by anyone awake? Then it doesn't cool down.
    let seen = false;
    for (const a of L.agents.values()) {
      if (a.mode === "hidden" || a.goal?.activity === "sleep") continue;
      if (L.canSee(a, p.x, p.z, { range: a.id === "patrol" ? 26 : 12 })) {
        seen = true;
        break;
      }
    }
    if (seen && t.points > 0) t.lastSeen = sim.tick;
    // Cooling: a point every 10 town-minutes out of sight (after 10 quiet minutes).
    const quiet = sim.tick - t.lastSeen;
    if (t.points > 0 && quiet > 600 && quiet % 600 < 6) t.points = Math.max(0, t.points - 1);
    t.level = level();

    const g = gu();
    if (t.level >= 2 && g.mode === "hidden" && !t.grounded) dispatch();
    if (g.chase) {
      // Home with the door shut: you're hidden — he won't break in (he waits outside, then gives up).
      const inRoom = (x, z) => x > HOME_ROOM.x0 && x < HOME_ROOM.x1 && z > HOME_ROOM.z0 && z < HOME_ROOM.z1;
      const atHome = inRoom(p.x, p.z);
      // (Only if he's outside: shut the door with him in the room and you're simply caught.)
      const hidden = atHome && !sim.state.homeDoorOpen && !inRoom(g.x, g.z);
      if (atHome && !hidden) L.once(`closeDoorHint:${g.chase.since}`, () => L.events.push({ type: "notice", key: "closeDoor" }));
      const sees = !hidden && L.canSee(g, p.x, p.z, { range: 26, fov: 0.2 });
      if (sees) {
        g.chase.lastKnown = [p.x, p.z];
        g.chase.lostAt = sim.tick;
        g.chase.atDoor = false; // (hide again later and he goes back to the door)
        t.lastSeen = sim.tick; // nothing cools while he has eyes on you
        L.once(`patrolShout:${Math.floor(sim.tick / 900)}`, () => L.say("patrol", "patrolStop", { range: 30 }));
      } else if (hidden && g.chase.lastKnown && !g.chase.atDoor) {
        // He comes to your door and stands there.
        g.chase.atDoor = true;
        g.chase.lastKnown = [HOME_DOOR[0], HOME_DOOR[1] + 1.2];
        g.chase.repath = 0;
      } else if (!hidden && seen && sim.tick >= (g.chase.tipAt || 0)) {
        // Someone else can see you: they point him your way ("That way!").
        g.chase.tipAt = sim.tick + 120;
        g.chase.lastKnown = [p.x, p.z];
        g.chase.lostAt = sim.tick;
        g.chase.repath = 0;
      }
      // (Not in his first few seconds out: you always get a moment to run.)
      if (!hidden && Math.hypot(p.x - g.x, p.z - g.z) < 1.4 && sim.tick - g.chase.since > 60 * 5) return collar();
      if (sim.tick - g.chase.lostAt > 60 * 60 * 0.33 || (t.level < 2 && !sees)) {
        // Lost you for 20 town-minutes (or you've cooled down): he gives up.
        L.say("patrol", "patrolGivesUp", { range: 20 });
        L.events.push({ type: "patrolGaveUp" });
        t.points = Math.min(t.points, 2);
        return standDown();
      }
      if (sim.tick >= g.chase.repath && g.chase.lastKnown) {
        g.chase.repath = sim.tick + 30;
        g.path = findPath(nav, [g.x, g.z], g.chase.lastKnown);
        g.pathIdx = 1;
        g.goal = { activity: "chase", at: g.chase.lastKnown, run: true, speed: PATROL_RUN };
        g.mode = g.path && g.path.length > 1 ? "walk" : "stand";
      }
    }
    // Someone you knocked flat keeps out of your way for a while (brawlers come back at you instead).
    for (const a of L.agents.values()) {
      if (!(sim.tick < (a.hardGrudgeUntil || 0)) || a.id === "patrol" || a.mode === "hidden" || a.errand || a.talking || a.bodyBusy) continue;
      if (a.fleeUntil > sim.tick || L.inFight?.(a.id)) continue;
      if (Math.hypot(a.x - p.x, a.z - p.z) < 2.6 && L.canSee(a, p.x, p.z)) {
        a.fleeUntil = sim.tick + 300;
        L.flee(a, 4);
        L.say(a.id, "flooredGrudge");
      }
    }
    // Level 3: people who see you keep their distance.
    if (t.level >= 3) {
      for (const a of L.agents.values()) {
        if (a.id === "patrol" || a.mode === "hidden" || a.errand || a.talking || a.fleeUntil > sim.tick) continue;
        if (Math.hypot(a.x - p.x, a.z - p.z) < 5 && L.canSee(a, p.x, p.z)) {
          a.fleeUntil = sim.tick + 240;
          L.flee(a, 6);
          L.emote(a.id, "!", 120);
        }
      }
    }
  };

  L.troubleSnapshot = () => {
    const g = gu();
    const p = L.playerPos();
    // How far off Gu is while he's after you (whole metres, for the badge).
    const guDist = g.chase ? Math.round(Math.hypot(g.x - p.x, g.z - p.z)) : null;
    return { level: L.trouble.level, points: L.trouble.points, grounded: L.trouble.grounded, chased: Boolean(g.chase), guDist };
  };
}
