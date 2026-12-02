// Town life: residents as simulated agents (schedule + perception + reactions), the duck, the
// Route 7 bus, loose items, speech bubbles and the four cause-and-effect chains (A–D) of
// docs/town-day-script.md. Pure logic on top of the physics adapter; deterministic.
//
// Systemic rules (tags + stimuli) cover the general case — food draws the duck, owners take back
// what's theirs, a shout turns heads, a shove earns a grudge — and the chain rules override them
// for the scripted moments.

import { BUS, ITEM_KINDS, PLACES, SCHEDULES, START_ITEMS, resolvePlace } from "./town.js";
import { findPath, navHeight } from "./nav.js";
import { LINES } from "./lines.js";

const WALK = 1.35;
const RUN = 2.6;
const HEAR = 8; // m: overheard bubbles teach the player a topic
const AGENT_HALF = [0.26, 0.9, 0.26];
const POND = { x0: -21.0, x1: -15.0, z0: -14.0, z1: -9.0 };
const EASEL_BANK = [-17.4, -8.5];

const yawTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);

export function createLife(sim, nav, physics) {
  const life = {
    agents: new Map(),
    items: new Map(),
    flags: { A: false, B: false, C: false, D: false },
    events: [], // bubbles + emotes this tick (drained into snapshots)
    fired: new Set(), // once-per-day events
    player: { hand: null, pockets: [null, null, null], topics: new Set(), coins: 0 },
    duck: { x: -18, z: -11.5, yaw: 0, mode: "swim", target: null, until: 0, posing: false },
    board: { painting: "dot", keyNotice: false },
    cafeClose: 19,
    houseOverride: {},
    bus: { x: -40, visible: false, stopped: false, run: null },
    busPlan: { 12: { departDelay: 60, }, 13: { cancel: true }, 14: { departDelay: 16 } },
    nextItem: 1,
  };

  // ---- agents ---------------------------------------------------------------------------------
  for (const id of Object.keys(SCHEDULES)) {
    const first = resolvePlace(SCHEDULES[id][0].place);
    life.agents.set(id, {
      id,
      x: first.at[0],
      z: first.at[1],
      y: navHeight(nav, first.at[0], first.at[1]),
      yaw: first.yaw ?? 0,
      mode: first.hidden ? "hidden" : "stand",
      walkDist: 0,
      path: null,
      pathIdx: 0,
      entry: -1,
      goal: null,
      plan: SCHEDULES[id].map((e) => ({ ...e })),
      emote: null,
      emoteUntil: 0,
      stumbleUntil: 0,
      grudgeUntil: 0,
      lookAt: null,
      lookUntil: 0,
      holding: null,
      wet: false,
    });
  }
  const agent = (id) => life.agents.get(id);

  // ---- items ----------------------------------------------------------------------------------
  function spawnItem(id, kind, { at = null, holder = null, owner = null, vel = null, marker = null } = {}) {
    const def = ITEM_KINDS[kind];
    const item = { id, kind, holder, owner, marker, tags: def.tags };
    life.items.set(id, item);
    if (at) placeLoose(item, at, vel);
    return item;
  }
  function placeLoose(item, at, vel = null) {
    const def = ITEM_KINDS[item.kind];
    item.holder = null;
    physics.addDynamicBox(item.id, at, def.size, def.mass, vel);
  }
  function takeItem(item, holder) {
    if (!item.holder) physics.removeDynamic(item.id);
    item.holder = holder;
    item.marker = null;
  }
  function itemPos(item) {
    if (item.holder) return null;
    return physics.bodyPosition(item.id);
  }
  for (const s of START_ITEMS) {
    spawnItem(s.id, s.kind, { holder: s.holder, owner: s.owner });
    if (s.holder && life.agents.has(s.holder)) agent(s.holder).holding = s.id;
  }

  // ---- speech -----------------------------------------------------------------------------------
  function say(agentId, key, extra = {}) {
    const line = LINES[key];
    if (!line) return;
    const a = agent(agentId);
    life.events.push({ type: "bubble", agent: agentId, zh: line.zh, en: line.en, topic: line.topic || null, ...extra });
    if (line.topic && a && a.mode !== "hidden") {
      const p = physics.playerState();
      if (Math.hypot(p.x - a.x, p.z - a.z) < HEAR) life.player.topics.add(line.topic);
    }
    if (line.emote) emote(agentId, line.emote);
  }
  function emote(agentId, sym, ticks = 180) {
    const a = agent(agentId);
    if (!a) return;
    a.emote = sym;
    a.emoteUntil = sim.tick + ticks;
  }
  const once = (key, fn) => {
    if (life.fired.has(key)) return;
    life.fired.add(key);
    fn();
  };

  // ---- movement -----------------------------------------------------------------------------------
  function goTo(a, place, activity, extra = {}) {
    const p = typeof place === "string" ? resolvePlace(place) : place;
    if (!p) return;
    if (a.mode === "hidden" && !p.hidden) {
      // Coming back on the bus: step off at the stop.
      a.x = PLACES.stop.at[0];
      a.z = PLACES.stop.at[1];
    }
    a.goal = { at: p.at, yaw: p.yaw, sit: Boolean(p.sit), hidden: Boolean(p.hidden), indoors: typeof place === "string" && place.startsWith("house"), activity, ...extra };
    a.path = findPath(nav, [a.x, a.z], p.at);
    a.pathIdx = 1;
    a.mode = a.path && a.path.length > 1 ? "walk" : arrive(a);
  }
  function arrive(a) {
    const g = a.goal;
    if (!g) return "stand";
    if (g.hidden || g.activity === "ride") return "hidden";
    if (g.yaw !== undefined) a.yaw = g.yaw;
    // Asleep at home = upstairs (out of sight); asleep outdoors = slumped where they are.
    if (g.activity === "sleep") return g.indoors ? "hidden" : "sit";
    if (g.sit || g.activity === "sit") return "sit";
    return "stand";
  }
  function stepAgent(a, dt) {
    if (a.mode !== "walk" || !a.path) return;
    if (sim.tick < a.stumbleUntil) return;
    const target = a.path[a.pathIdx];
    const dx = target[0] - a.x;
    const dz = target[1] - a.z;
    const dist = Math.hypot(dx, dz);
    const speed = a.goal?.run ? RUN : WALK;
    const step = speed * dt;
    if (dist <= step) {
      a.x = target[0];
      a.z = target[1];
      a.walkDist += dist;
      a.pathIdx++;
      if (a.pathIdx >= a.path.length) {
        a.path = null;
        a.mode = arrive(a);
        onArrive(a);
      }
    } else {
      a.x += (dx / dist) * step;
      a.z += (dz / dist) * step;
      a.walkDist += step;
      const want = Math.atan2(dx, dz);
      let dy = want - a.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      a.yaw += dy * Math.min(1, dt * 8);
    }
    a.y = navHeight(nav, a.x, a.z);
  }

  // Strollers pick a new nearby point when they arrive.
  function onArrive(a) {
    const g = a.goal;
    if (!g) return;
    if (g.activity === "stroll") {
      const base = g.base || g.at;
      const r = sim.rng();
      const ang = sim.rng() * Math.PI * 2;
      const at = [base[0] + Math.cos(ang) * (2 + r * 3), base[1] + Math.sin(ang) * (2 + r * 3)];
      goTo(a, { at }, "stroll", { base });
    }
    if (g.then) g.then(a);
  }

  // ---- bus ------------------------------------------------------------------------------------------
  function busAt(hour) {
    for (let run = BUS.firstHour; run <= BUS.lastHour; run++) {
      const plan = life.busPlan[run] || {};
      if (plan.cancel) continue;
      const stopAt = run + (BUS.arrive + (plan.arriveDelay || 0)) / 60;
      const leaveAt = run + (BUS.depart + (plan.departDelay || 0)) / 60;
      const inAt = stopAt - BUS.approach / 60;
      const outAt = leaveAt + BUS.approach / 60;
      if (hour < inAt || hour > outAt) continue;
      if (hour < stopAt) {
        const k = (hour - inAt) / (stopAt - inAt);
        const e = 1 - (1 - k) * (1 - k);
        return { x: -40 + (BUS.stopX + 40) * e, visible: true, stopped: false, run };
      }
      if (hour <= leaveAt) return { x: BUS.stopX, visible: true, stopped: true, run };
      const k = (hour - leaveAt) / (outAt - leaveAt);
      return { x: BUS.stopX + (42 - BUS.stopX) * k * k, visible: true, stopped: false, run };
    }
    return { x: -40, visible: false, stopped: false, run: null };
  }
  const songAtDoor = () => [BUS.stopX + 2.25, BUS.z - 1.7];

  // ---- the duck ---------------------------------------------------------------------------------
  function stepDuck(dt) {
    const d = life.duck;
    const hour = sim.hour();
    // Look for food: loose duckFood within 8 m.
    if (d.mode === "swim" || d.mode === "toFood") {
      let best = null;
      for (const it of life.items.values()) {
        if (it.holder || !it.tags.includes("duckFood")) continue;
        const p = itemPos(it);
        if (!p) continue;
        const dist = Math.hypot(p[0] - d.x, p[2] - d.z);
        if (dist < 8 && (!best || dist < best.dist)) best = { it, p, dist };
      }
      if (best) {
        d.mode = "toFood";
        d.target = best;
      } else if (d.mode === "toFood") d.mode = "swim";
    }
    if (d.mode === "swim") {
      const t = sim.time();
      const pull = life.gloomyFeeding ? [-15.6, -11.0] : null;
      const tx = pull ? pull[0] : -18 + Math.cos(t * 0.15) * 1.6;
      const tz = pull ? pull[1] : -11.5 + Math.sin(t * 0.15) * 1.2;
      moveDuck(tx, tz, 0.5, dt);
    } else if (d.mode === "toFood") {
      const { p, it } = d.target;
      if (moveDuck(p[0], p[2], 0.9, dt) < 0.3) {
        // Eat it.
        physics.removeDynamic(it.id);
        life.items.delete(it.id);
        life.events.push({ type: "emote", target: "duck", sym: "♪" });
        // Chain C: fed on the easel bank while Lin paints → the duck poses for her.
        const lin = agent("painter-lin");
        const nearEasel = Math.hypot(d.x - EASEL_BANK[0], d.z - EASEL_BANK[1]) < 3.5;
        if (nearEasel && lin.goal?.activity === "paint" && hour >= 9 && hour <= 14.5 && !life.flags.C) {
          d.mode = "pose";
          d.until = hour + 0.5;
          life.flags.C = true;
          say("painter-lin", "linDuckPoses");
          life.player.coins += 3;
        } else {
          d.mode = "waddleBack";
        }
      }
    } else if (d.mode === "pose") {
      const lin = agent("painter-lin");
      d.yaw = yawTo(d.x, d.z, lin.x, lin.z);
      if (hour > d.until) d.mode = "waddleBack";
    } else if (d.mode === "waddleBack") {
      if (moveDuck(-18, -11.5, 0.7, dt) < 0.5) d.mode = "swim";
    } else if (d.mode === "startled") {
      if (moveDuck(-19.5, -12.8, 1.4, dt) < 0.3 || hour > d.until) d.mode = "swim";
    }
  }
  function moveDuck(tx, tz, speed, dt) {
    const d = life.duck;
    const dx = tx - d.x;
    const dz = tz - d.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1e-3) {
      const s = Math.min(dist, speed * dt);
      d.x += (dx / dist) * s;
      d.z += (dz / dist) * s;
      d.yaw = Math.atan2(dx, dz);
    }
    d.onLand = !(d.x > POND.x0 && d.x < POND.x1 && d.z > POND.z0 && d.z < POND.z1);
    return dist;
  }

  // ---- schedule + scripted day -------------------------------------------------------------------
  function scheduleTick() {
    const hour = sim.hour();
    for (const a of life.agents.values()) {
      if (a.id === "driver-song") continue;
      let idx = -1;
      for (let i = 0; i < a.plan.length; i++) if (a.plan[i].at <= hour) idx = i;
      if (idx === a.entry || idx < 0) continue;
      a.entry = idx;
      const e = a.plan[idx];
      goTo(a, e.place, e.activity, e.activity === "stroll" ? { base: resolvePlace(e.place).at } : {});
      if (e.event) once(`${a.id}:${e.event}`, () => scriptEvent(a, e.event));
    }
    timedBeats(hour);
    songTick(hour);
  }

  function timedBeats(hour) {
    const at = (h, key, fn) => {
      if (hour >= h) once(key, fn);
    };
    at(6.85, "cafeOpenBell", () => say("barista-milo", "miloOpen"));
    at(7.0, "coffeeOut", () => spawnItem("coffee", "coffee", { at: [16.6, 0.85, -5.0] }));
    at(7.08, "miloCoffee", () => say("barista-milo", "miloCoffee"));
    at(7.83, "exactArrives", () => say("exact", "exactTolerance"));
    at(8.5, "gloomyBench", () => say("gloomy", "gloomyNoWork"));
    at(9.0, "linDuck", () => say("painter-lin", "linDuck"));
    at(9.5, "zipLetter", () => say("courier-zip", "zipLetter"));
    at(9.67, "miloDrinks", () => {
      const cup = life.items.get("coffee");
      if (cup && !cup.holder) {
        takeItem(cup, "barista-milo");
        life.items.delete("coffee");
        say("barista-milo", "miloDrinks");
      }
    });
    at(10.03, "hatBlows", () => {
      const beret = life.items.get("beret");
      if (beret && beret.holder === "painter-lin") {
        beret.holder = "busRoof:pending";
        agent("painter-lin").holding = null;
        say("painter-lin", "linHat");
      }
    });
    at(10.3, "hatOnBus", () => {
      const beret = life.items.get("beret");
      if (beret && beret.holder === "busRoof:pending") beret.holder = "busRoof";
    });
    at(12.0, "gloomyFeeds", () => {
      if (agent("gloomy").goal?.activity === "feedDuck") {
        life.gloomyFeeding = true;
        say("gloomy", "gloomyFeeds");
      }
    });
    at(12.5, "gloomyFeedsEnd", () => {
      life.gloomyFeeding = false;
    });
    at(12.5, "miloLunch", () => {
      if (!life.flags.A) say("barista-milo", "miloLunch");
    });
    at(15.0, "miloBicker", () => say("barista-milo", "miloBicker"));
    at(16.0, "wizardSpell", () => say("wizard-mira", "wizardSpell"));
    at(20.0, "zipSearch", () => {
      if (!life.flags.D) say("courier-zip", "zipSearch");
    });
    at(21.0, "harmonica", () => {
      if (life.flags.D) say("courier-zip", "zipHarmonica");
    });
    at(21.0, "stars", () => say("astro-nova", "novaStars"));
  }

  function scriptEvent(a, ev) {
    const hour = sim.hour();
    switch (ev) {
      case "dropEnvelope": {
        const env = life.items.get("envelope");
        if (env && env.holder === "courier-zip") {
          a.goal.then = () => {
            spawnItem("envelope", "envelope", { at: [PLACES.lampW8.at[0] + 0.4, 0.3, PLACES.lampW8.at[1] + 0.2] });
            life.items.get("envelope").owner = "gloomy";
            life.items.get("envelope").marker = "?";
          };
        }
        break;
      }
      case "missingLetter":
        if (!life.flags.B && life.items.get("envelope")?.holder !== "gloomy") {
          say("courier-zip", "zipMissing");
          say("gloomy", "gloomyNobody");
        }
        break;
      case "dropKeys": {
        const keys = life.items.get("keys");
        if (keys && keys.holder === "courier-zip") {
          a.holding = null;
          spawnItem("keys", "keys", { at: [15.5, 0.2, -11.4], owner: "courier-zip" });
          life.items.get("keys").owner = "courier-zip";
        }
        break;
      }
      case "glint":
        if (life.items.get("keys") && !life.items.get("keys").holder) say("detective-holmes", "holmesGlint");
        break;
      case "timetableParcel":
        say("courier-zip", "zipTimetables");
        break;
      case "exactFindsKeys": {
        const keys = life.items.get("keys");
        if (keys && !keys.holder) {
          takeItem(keys, "exact");
          a.holding = "keys";
          say("exact", "exactLostProperty");
        }
        break;
      }
      case "postKeyNotice": {
        const keys = life.items.get("keys");
        if (keys && keys.holder === "exact") {
          keys.holder = "board";
          a.holding = null;
          life.board.keyNotice = true;
        }
        break;
      }
      case "postPainting":
        life.board.painting = life.flags.C ? "duck" : "dot";
        if (!life.flags.C) say("painter-lin", "lin47");
        break;
      case "zipLockedOut":
        if (life.flags.D) {
          goTo(a, "houseB.table", "sit");
        } else {
          say("courier-zip", "zipLockedOut");
        }
        break;
      case "zipSleepsAtStop":
        if (life.flags.D) goTo(a, "houseB.table", "sleep");
        break;
      case "cafeClose":
        if (life.flags.A && hour < 21.5) {
          // Dinner with Mr. Song: the café stays open (and lit) until 21:30.
          goTo(a, "cafeSouth", "sit");
          a.plan.splice(a.entry + 1, 0, { at: 21.5, place: "houseD.table", activity: "sit" });
        }
        break;
      case "spell":
        if (life.duck.mode === "swim") life.events.push({ type: "emote", target: "duck", sym: "?" });
        break;
      default:
        break;
    }
    void hour;
  }

  // Mr. Song lives on the bus: at the door while it stops, otherwise out of sight.
  function songTick(hour) {
    const song = agent("driver-song");
    const bus = life.bus;
    const lunch = hour >= 12.36 && hour < 13.4 && bus.stopped;
    const dinner = life.flags.A && hour >= 19.35 && hour < 20.6 && bus.stopped;
    if (lunch || dinner) {
      if (song.goal?.place !== "cafeNorth") {
        goTo(song, "cafeNorth", "sit");
        song.goal.place = "cafeNorth";
      }
    } else if (bus.stopped) {
      const [x, z] = songAtDoor();
      if (song.mode === "hidden") {
        song.x = x;
        song.z = z;
        song.mode = "stand";
        song.yaw = Math.PI;
        song.goal = { at: [x, z], activity: "drive", place: "door" };
        if (bus.run === 7 || bus.run === 8 || bus.run === 9) {
          if (!life.flags.A) once(`songYawn${bus.run}`, () => say("driver-song", "songYawn"));
        }
        if (bus.run === 10) once("songWindy", () => say("driver-song", "songWindy"));
        if (bus.run === 22) once("songLast", () => say("driver-song", agent("courier-zip").goal?.activity === "sleep" && !life.flags.D ? "songBlanket" : "songEmptyBench"));
      } else if (song.goal?.place !== "door" && song.mode !== "walk") {
        goTo(song, { at: [x, z], yaw: Math.PI }, "drive");
        song.goal.place = "door";
      }
      if (bus.run === 14 && !life.flags.A) {
        if (hour >= 14.33 && hour < 14.67) {
          once("songNap", () => say("driver-song", "songNap"));
          emote("driver-song", "💧", 30);
        }
        if (hour >= 14.67) {
          once("honk", () => {
            life.events.push({ type: "sound", name: "longHorn", at: [BUS.stopX, BUS.z] });
            say("cool", "coolBrake");
            life.duck.mode = "startled";
            life.duck.until = hour + 0.2;
          });
        }
      }
    } else if (song.mode !== "hidden" && (!bus.visible || bus.x !== BUS.stopX)) {
      song.mode = "hidden";
      song.path = null;
    }
  }

  // ---- player actions -----------------------------------------------------------------------------
  const playerPos = () => physics.playerState();
  const near = (a, r) => {
    const p = playerPos();
    return a && a.mode !== "hidden" && Math.hypot(p.x - a.x, p.z - a.z) < r;
  };
  function reply(agentId, key) {
    say(agentId, key);
    life.events.push({ type: "reply", agent: agentId, key });
  }
  function grudging(a) {
    if (sim.tick < a.grudgeUntil) {
      reply(a.id, "grudge");
      return true;
    }
    return false;
  }

  function give(agentId) {
    const a = agent(agentId);
    const itemId = life.player.hand;
    if (!a || !itemId || !near(a, 3)) return;
    if (grudging(a)) return;
    const item = life.items.get(itemId);
    const kind = item.kind;
    const accept = () => {
      life.player.hand = null;
      item.holder = agentId;
      a.holding = itemId;
    };
    // Chain rules first.
    if (agentId === "driver-song" && kind === "coffee" && life.bus.stopped) {
      accept();
      life.items.delete(itemId);
      life.flags.A = true;
      delete life.busPlan[14];
      life.busPlan[19] = { departDelay: 66 };
      life.busPlan[20] = { cancel: true };
      life.cafeClose = 21.5;
      life.player.coins += 5;
      return reply(agentId, "songCoffee");
    }
    if (kind === "envelope" && agentId === "gloomy") {
      accept();
      return chainB(a);
    }
    if (kind === "envelope" && agentId === "courier-zip") {
      accept();
      reply(agentId, "zipDeliver");
      const g = agent("gloomy");
      goTo(a, { at: [g.x + 0.8, g.z] }, "deliver", {
        then: (z) => {
          life.items.get("envelope").holder = "gloomy";
          z.holding = null;
          chainB(g);
        },
      });
      return;
    }
    if (kind === "keys" && agentId === "courier-zip") {
      accept();
      chainD();
      return reply(agentId, "zipKeys");
    }
    if (agentId === "painter-lin" && (kind === "croissant" || kind === "breadBag")) {
      accept();
      life.items.delete(itemId);
      a.holding = null;
      reply(agentId, "linScatter");
      for (let i = 0; i < 3; i++) spawnItem(`crumbs-${life.nextItem++}`, "croissant", { at: [EASEL_BANK[0] + i * 0.3, 0.2, EASEL_BANK[1] - 0.2] });
      return;
    }
    if (kind === "beret" && agentId === "painter-lin") {
      accept();
      life.player.coins += 2;
      return reply(agentId, "linHatBack");
    }
    if (kind === "pencil" && agentId === "exact") {
      accept();
      life.items.delete(itemId);
      spawnItem(`receipt-${life.nextItem++}`, "receipt", { holder: "player" });
      life.player.hand = [...life.items.values()].find((i) => i.holder === "player" && i.kind === "receipt").id;
      return reply(agentId, "exactReceipt");
    }
    if (kind === "pencil" && agentId === "detective-holmes") {
      accept();
      return reply(agentId, "holmesSolved");
    }
    if (kind === "coffee" && agentId === "exact") return reply(agentId, "exactWarmWater");
    if (kind === "coffee" && agentId === "barista-milo") return reply(agentId, "miloTakeIt");
    // Generic: owners take back what's theirs; food gets eaten; anything else is handed back.
    if (item.owner === agentId) {
      accept();
      life.player.coins += 2;
      return reply(agentId, "thanksMine");
    }
    if (item.tags.includes("food")) {
      accept();
      life.items.delete(itemId);
      a.holding = null;
      return reply(agentId, "yum");
    }
    reply(agentId, "whatsThis");
  }

  // Chain D resolved: Zip gets home tonight — lights on, harmonica at 21:00, no night on the bench.
  function chainD() {
    if (life.flags.D) return;
    life.flags.D = true;
    life.player.coins += 5;
    const z = agent("courier-zip");
    const hour = sim.hour();
    z.plan = [
      ...z.plan.filter((e) => e.at < 19.3 || e.at <= hour),
      { at: Math.max(19.3, hour + 0.01), place: "houseB.table", activity: "sit" },
      { at: 23.4, place: "houseB.table", activity: "sleep" },
    ].filter((e, i, arr) => !(e.at >= 19.3 && e.place !== "houseB.table" && arr.some((o) => o.place === "houseB.table" && o.at <= e.at)));
    z.entry = -1;
  }

  function chainB(g) {
    life.flags.B = true;
    life.player.coins += 5;
    say("gloomy", "gloomyHoliday");
    emote("gloomy", "♪", 600);
    g.plan = [
      ...g.plan.filter((e) => e.at < sim.hour()),
      { at: Math.max(sim.hour() + 0.05, 16.0), place: "houseA.inside", activity: "stand" },
      { at: 16.67, place: "stop", activity: "stand", event: "holidayBag" },
      { at: 17.34, place: "offmap", activity: "ride" },
    ];
    g.entry = -1;
    life.houseOverride.A = { down: 0, up: 0 };
  }

  function sayTopic(agentId, topic) {
    const a = agent(agentId);
    if (!a || !near(a, 3.5) || !life.player.topics.has(topic)) return;
    if (grudging(a)) return;
    const hour = sim.hour();
    if (agentId === "driver-song" && topic === "milo-coffee" && life.bus.stopped && !life.flags.A) {
      reply(agentId, "songRunsForCoffee");
      const run = life.bus.run;
      life.busPlan[run] = { ...(life.busPlan[run] || {}), departDelay: (life.busPlan[run]?.departDelay || 0) + 10 };
      goTo(a, "cafeNorth", "fetch", {
        then: () => {
          life.items.delete("coffee");
          life.flags.A = true;
          delete life.busPlan[14];
          life.busPlan[19] = { departDelay: 66 };
          life.busPlan[20] = { cancel: true };
          life.cafeClose = 21.5;
          say("driver-song", "songCoffee");
          if (run === 8) say("exact", "exactLate");
          goTo(a, { at: songAtDoor(), yaw: Math.PI }, "drive");
          a.goal.place = "door";
        },
      });
      return;
    }
    if (agentId === "driver-song" && topic === "lin-hat" && life.bus.stopped && life.items.get("beret")?.holder === "busRoof") {
      if (life.player.hand) return reply(agentId, "handsFull");
      life.items.get("beret").holder = "player";
      life.player.hand = "beret";
      return reply(agentId, "songHat");
    }
    if (agentId === "gloomy" && topic === "blue-letter" && !life.flags.B) {
      reply(agentId, "gloomyGoesLooking");
      goTo(a, "lampW8", "search", {
        then: (g) => {
          const env = life.items.get("envelope");
          if (env && !env.holder) {
            takeItem(env, "gloomy");
            chainB(g);
          } else {
            say("gloomy", "gloomyNobody");
            goTo(g, "pondEastBench", "sit");
          }
        },
      });
      return;
    }
    if (agentId === "courier-zip" && topic === "cafe-glint" && !life.flags.D) {
      const keys = life.items.get("keys");
      if (keys && !keys.holder) {
        reply(agentId, "zipGlint");
        goTo(a, { at: [15.3, -11.6] }, "fetch", {
          then: (z) => {
            if (!keys.holder) {
              takeItem(keys, "courier-zip");
              chainD();
              say("courier-zip", "zipKeys");
            }
            z.entry = -1;
          },
        });
        return;
      }
    }
    if (agentId === "courier-zip" && topic === "key-on-board" && !life.flags.D && hour >= 18) {
      reply(agentId, "zipToBoard");
      goTo(a, "board", "fetch", {
        run: true,
        then: (z) => {
          const keys = life.items.get("keys");
          if (keys && (keys.holder === "board" || keys.holder === "exact")) keys.holder = "courier-zip";
          life.board.keyNotice = false;
          chainD();
          say("courier-zip", "zipKeys");
        },
      });
      return;
    }
    const key = `topic:${agentId}:${topic}`;
    reply(agentId, LINES[key] ? key : `topic:*:${topic}`);
  }

  function push(agentId) {
    const a = agent(agentId);
    if (!a || !near(a, 2.2)) return;
    const p = playerPos();
    const d = Math.hypot(a.x - p.x, a.z - p.z) || 1;
    a.x += ((a.x - p.x) / d) * 0.6;
    a.z += ((a.z - p.z) / d) * 0.6;
    a.stumbleUntil = sim.tick + 90;
    a.grudgeUntil = sim.tick + 60 * 60; // one town hour
    emote(agentId, "!", 240);
    say(agentId, "pushed");
    life.events.push({ type: "stimulus", kind: "shove", at: [a.x, a.z] });
    for (const o of life.agents.values()) {
      if (o.id !== agentId && o.mode !== "hidden" && Math.hypot(o.x - a.x, o.z - a.z) < 10) lookAtPlayer(o, 120);
    }
    if (a.goal) goTo(a, { at: a.goal.at, yaw: a.goal.yaw, sit: a.goal.sit }, a.goal.activity);
  }

  function lookAtPlayer(a, ticks) {
    a.lookAt = "player";
    a.lookUntil = sim.tick + ticks;
  }

  function shout() {
    const p = playerPos();
    let first = null;
    for (const a of life.agents.values()) {
      if (a.mode === "hidden") continue;
      const d = Math.hypot(a.x - p.x, a.z - p.z);
      if (d > 18) continue;
      lookAtPlayer(a, 150);
      emote(a.id, "!", 150);
      if (!first || d < first.d) first = { a, d };
      if (a.id === "timid" && d < 10) {
        const k = 5 / (d || 1);
        goTo(a, { at: [a.x + (a.x - p.x) * k, a.z + (a.z - p.z) * k] }, "flee", { run: true });
      }
    }
    if (first) say(first.a.id, first.a.id === "exact" ? "exactNoise" : "startled");
    if (Math.hypot(life.duck.x - p.x, life.duck.z - p.z) < 14 && life.duck.mode !== "pose") {
      life.duck.mode = "startled";
      life.duck.until = sim.hour() + 0.15;
    }
    life.events.push({ type: "sound", name: "shout", at: [p.x, p.z] });
  }

  function pickup(itemId) {
    const item = life.items.get(itemId);
    const p = playerPos();
    if (!item || life.player.hand) return;
    if (item.holder === "sculpture") return;
    if (item.holder === "board") {
      if (Math.hypot(p.x - 4.5, p.z + 4) > 3) return;
      item.holder = "player";
      life.player.hand = itemId;
      life.board.keyNotice = false;
      return;
    }
    if (item.holder) return;
    const pos = itemPos(item);
    if (!pos || Math.hypot(pos[0] - p.x, pos[2] - p.z) > 2.4) return;
    takeItem(item, "player");
    life.player.hand = itemId;
  }

  function release(throwSpeed, yaw, pitch) {
    const itemId = life.player.hand;
    if (!itemId) return;
    const item = life.items.get(itemId);
    const p = playerPos();
    const fx = Math.sin(yaw) * Math.cos(pitch);
    const fy = Math.sin(pitch);
    const fz = Math.cos(yaw) * Math.cos(pitch);
    const at = [p.x + fx * 0.55, p.y + 1.35 + fy * 0.3, p.z + fz * 0.55];
    const vel = throwSpeed > 0 ? [fx * throwSpeed, fy * throwSpeed + 2.2, fz * throwSpeed] : [0, 0, 0];
    life.player.hand = null;
    placeLoose(item, at, vel);
    if (throwSpeed > 4) life.events.push({ type: "stimulus", kind: "throw", at: [p.x, p.z] });
  }

  function stow(slot) {
    const pl = life.player;
    const cur = pl.pockets[slot];
    const hand = pl.hand;
    if (hand && !ITEM_KINDS[life.items.get(hand).kind].pocket) return;
    pl.pockets[slot] = hand;
    pl.hand = cur;
  }

  function spinSculpture() {
    const pencil = life.items.get("pencil");
    if (pencil && pencil.holder === "sculpture") {
      pencil.holder = null;
      placeLoose(pencil, [11.0, 2.6, -7.6], [-0.8, 0.5, 0.6]);
      say("detective-holmes", "holmesPencil");
    }
  }

  function buyCoffee() {
    const milo = agent("barista-milo");
    if (!near(milo, 3.5) || milo.goal?.activity !== "work" || life.player.hand) return;
    if (life.player.coins < 3) return reply("barista-milo", "miloNoCoins");
    life.player.coins -= 3;
    const id = `coffee-${life.nextItem++}`;
    spawnItem(id, "coffee", { holder: "player" });
    life.player.hand = id;
    reply("barista-milo", "miloSells");
  }

  function takeCroissant() {
    const milo = agent("barista-milo");
    if (!near(milo, 3.5) || milo.goal?.activity !== "work" || life.player.hand) return;
    const id = `croissant-${life.nextItem++}`;
    spawnItem(id, "croissant", { holder: "player" });
    life.player.hand = id;
    reply("barista-milo", "miloCroissant");
  }

  life.act = (msg) => {
    switch (msg.verb) {
      case "pickup": return pickup(msg.target);
      case "drop": return release(0, msg.yaw, msg.pitch);
      case "throw": return release(Math.min(11, 3 + msg.charge * 8), msg.yaw, msg.pitch);
      case "give": return give(msg.target);
      case "say": return sayTopic(msg.target, msg.topic);
      case "talk": {
        const a = agent(msg.target);
        if (a && near(a, 3.5) && !grudging(a)) reply(msg.target, talkLine(a));
        return;
      }
      case "push": return push(msg.target);
      case "shout": return shout();
      case "stow": return stow(msg.slot);
      case "spin": return spinSculpture();
      case "buyCoffee": return buyCoffee();
      case "croissant": return takeCroissant();
      case "readBoard":
        if (life.board.keyNotice) life.player.topics.add("key-on-board");
        return;
      case "toggleLight": {
        const cur = life.houseOverride[msg.target];
        life.houseOverride[msg.target] = cur && cur.manual ? null : { down: 0, up: 0, manual: true };
        return;
      }
      default:
    }
  };

  function talkLine(a) {
    const hour = sim.hour();
    const key = `talk:${a.id}:${hour < 12 ? "am" : hour < 18 ? "pm" : "night"}`;
    return LINES[key] ? key : `talk:${a.id}`;
  }

  // ---- per-tick ---------------------------------------------------------------------------------------
  life.think = () => {
    scheduleTick();
    const p = playerPos();
    for (const a of life.agents.values()) {
      if (a.emote && sim.tick > a.emoteUntil) a.emote = null;
      if (a.lookAt && sim.tick > a.lookUntil) a.lookAt = null;
      // Owners notice their lost things lying nearby and take them back.
      for (const it of life.items.values()) {
        if (it.holder || it.owner !== a.id || a.mode === "hidden" || a.mode === "walk") continue;
        const pos = itemPos(it);
        if (pos && Math.hypot(pos[0] - a.x, pos[2] - a.z) < 1.6 && it.kind !== "envelope") {
          takeItem(it, a.id);
          a.holding = it.id;
          say(a.id, "foundMine");
          if (it.id === "keys") chainD();
        }
      }
      void p;
    }
  };

  life.step = (dt) => {
    life.bus = busAt(sim.hour());
    for (const a of life.agents.values()) stepAgent(a, dt);
    stepDuck(dt);
  };

  // Kinematic bodies for everyone who's out and about.
  life.movers = () => {
    const out = [];
    for (const a of life.agents.values()) {
      if (a.mode === "hidden") continue;
      out.push({ id: `agent-${a.id}`, center: [a.x, a.y + AGENT_HALF[1], a.z], half: AGENT_HALF });
    }
    return out;
  };

  // House lights: residents home and awake → downstairs on; asleep → dark (upstairs briefly).
  life.houseLights = () => {
    const out = {};
    const homes = { A: "gloomy", B: "courier-zip", C: "exact", D: "barista-milo", E: "painter-lin" };
    const hour = sim.hour();
    for (const [h, who] of Object.entries(homes)) {
      if (life.houseOverride[h]) {
        out[h] = { down: life.houseOverride[h].down, up: life.houseOverride[h].up };
        continue;
      }
      const a = agent(who);
      const inside = a.goal && typeof a.plan[a.entry]?.place === "string" && a.plan[a.entry].place.startsWith(`house${h}`);
      const asleep = a.goal?.activity === "sleep";
      out[h] = { down: inside && !asleep && a.mode !== "walk" ? 1 : inside && !asleep ? 0.6 : 0, up: asleep && hour < 23.9 ? 1 : 0 };
      if (h === "B" && !life.flags.D && hour > 19) out[h] = { down: 0, up: 0 };
    }
    return out;
  };

  life.snapshot = () => {
    const agents = [];
    for (const a of life.agents.values()) {
      agents.push({
        id: a.id,
        x: a.x,
        y: a.y,
        z: a.z,
        yaw: a.yaw,
        mode: sim.tick < a.stumbleUntil ? "stumble" : a.mode,
        walk: a.walkDist,
        activity: a.goal?.activity || null,
        emote: a.emote,
        look: a.lookAt === "player",
        holding: a.holding ? life.items.get(a.holding)?.kind || null : null,
        grudge: sim.tick < a.grudgeUntil,
      });
    }
    const items = [];
    for (const it of life.items.values()) {
      items.push({ id: it.id, kind: it.kind, holder: it.holder, marker: it.marker });
    }
    const events = life.events;
    life.events = [];
    return {
      agents,
      items,
      events,
      duck: { x: life.duck.x, z: life.duck.z, yaw: life.duck.yaw, onLand: Boolean(life.duck.onLand), mode: life.duck.mode },
      bus: life.bus,
      board: { ...life.board },
      flags: { ...life.flags },
      cafeOpen: sim.hour() >= 6.85 && sim.hour() < life.cafeClose,
      houses: life.houseLights(),
      player: {
        hand: life.player.hand ? { id: life.player.hand, kind: life.items.get(life.player.hand)?.kind } : null,
        pockets: life.player.pockets.map((id) => (id ? { id, kind: life.items.get(id)?.kind } : null)),
        topics: [...life.player.topics],
        coins: life.player.coins,
      },
    };
  };

  return life;
}
