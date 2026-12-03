// What the player can do, each checked against the reality rules: within arm's reach, facing
// it, nothing in between (R-手够得着); trades at the counter with the keeper there (R-交易在柜台);
// conversations make people stop and face you (R-会理人). A refused action reports why.

import { CAFE_COUNTER, FACING_COS, ITEM_KINDS, PLACES, REACH, SHOUT_RANGE, TALK_REACH } from "../town.js";
import { LINES } from "../lines.js";
import { ROW_HOUSES, houseGeometry } from "../../houses.js";

export function installActions(L) {
  const { sim } = L;

  const fail = (reason) => {
    L.events.push({ type: "fail", reason });
    return false;
  };
  L.fail = fail;

  // Horizontal reach + facing + no wall between you and (x, z).
  const reachable = (x, z, r = REACH) => {
    const p = L.playerPos();
    const dx = x - p.x;
    const dz = z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > r) return fail("tooFar");
    if (d > 0.45) {
      const yaw = sim.input.yaw;
      if ((dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d < FACING_COS) return fail("notFacing");
    }
    if (L.walls(p.x, p.z, x, z) > 0) return fail("blocked");
    return true;
  };
  L.reachable = reachable;

  const awake = (a) => a.goal?.activity !== "sleep";
  const handsFree = () => !L.player.hand || fail("handsFull");

  function reply(agentId, key) {
    L.say(agentId, key);
    L.events.push({ type: "reply", agent: agentId, key, zh: LINES[key]?.zh, en: LINES[key]?.en });
  }
  L.reply = reply;

  function talkable(a) {
    if (!a || a.mode === "hidden") return fail("gone");
    if (!reachable(a.x, a.z, TALK_REACH)) return false;
    if (!awake(a)) {
      L.emote(a.id, "💤", 120);
      return fail("asleep");
    }
    if (sim.tick < a.grudgeUntil) {
      reply(a.id, sim.tick < (a.hardGrudgeUntil || 0) ? "flooredGrudge" : "grudge");
      return false;
    }
    return true;
  }

  // ---- hands ------------------------------------------------------------------------------------
  function pickup(itemId) {
    const item = L.items.get(itemId);
    if (!item || !handsFree()) return;
    if (item.holder === "board") {
      if (!reachable(3.9, -3.95, REACH + 0.5)) return;
      L.giveTo(item, "player");
      L.board.keyNotice = false;
      return;
    }
    if (item.holder !== null) return fail("notFree");
    const p = L.itemPos(item);
    if (!p || !reachable(p[0], p[2])) return;
    L.grip(item);
  }

  function release(speed, yaw, pitch) {
    const itemId = L.player.hand;
    if (!itemId) return fail("emptyHands");
    const item = L.items.get(itemId);
    const g = L.player.grip;
    // Heavier things don't fly far: a throw's speed falls with weight.
    const mass = g?.mass ?? 1;
    const s = speed > 0 ? Math.min(speed, 14 / Math.sqrt(Math.max(0.3, mass))) : 0;
    const fx = Math.sin(yaw) * Math.cos(pitch);
    const fy = Math.sin(pitch);
    const fz = Math.cos(yaw) * Math.cos(pitch);
    L.ungrip(s > 0 ? [fx * s, fy * s + 2.0, fz * s] : null);
    if (s > 4) L.flying.set(itemId, { until: sim.tick + 120, hit: new Set() });
    item.thrownBy = s > 0 ? "player" : null;
  }

  function stow(slot) {
    const pl = L.player;
    const hand = pl.hand;
    if (hand && !ITEM_KINDS[L.items.get(hand).kind].pocket) return fail("tooBig");
    const cur = pl.pockets[slot];
    // Into the pocket: out of the world. Out of the pocket: into your grip.
    if (hand) {
      const it = L.items.get(hand);
      L.physics.removeDynamic(hand);
      L.player.grip = null;
      it.holder = "pocket";
    }
    pl.pockets[slot] = hand;
    pl.hand = null;
    if (cur) L.grip(L.items.get(cur));
  }

  // ---- people -----------------------------------------------------------------------------------
  function talk(agentId) {
    const a = L.agent(agentId);
    if (!talkable(a)) return;
    L.engage(a);
    const hour = L.hour();
    // Saw you make trouble in the last couple of minutes: that comes first.
    if (sim.tick - (a.sawOffenceAt ?? -1e9) < 60 * 120) return reply(a.id, a.id === "timid" ? "sawYouTimid" : "sawYou");
    const key = `talk:${a.id}:${hour < 12 ? "am" : hour < 18 ? "pm" : "night"}`;
    reply(a.id, LINES[key] ? key : `talk:${a.id}`);
  }

  // A bit more chat: their next line (two each, per day), then they've said their piece.
  function chat(agentId) {
    const a = L.agent(agentId);
    if (!talkable(a)) return;
    L.engage(a);
    a.chatted = (a.chatted || 0) + 1;
    const key = `chat:${a.id}:${a.chatted}`;
    reply(a.id, LINES[key] ? key : "chatDone");
  }

  // Hand something over: what's in your hand, or (from a conversation) anything in your pockets.
  // Conversation distance is close enough to hand it across.
  function give(agentId, itemId = null) {
    const a = L.agent(agentId);
    const id = itemId || L.player.hand;
    const item = id ? L.items.get(id) : null;
    const mine = item && (item.holder === "player" || (item.holder === "pocket" && L.player.pockets.includes(id)));
    if (!mine) return fail("emptyHands");
    if (!a || !reachable(a.x, a.z, TALK_REACH + 0.2)) return;
    if (!awake(a)) return fail("asleep");
    if (sim.tick < a.grudgeUntil) return reply(a.id, sim.tick < (a.hardGrudgeUntil || 0) ? "flooredGrudge" : "grudge");
    L.engage(a);
    L.receive(a, item); // story + generic reactions (social.js)
  }

  function sayTopic(agentId, topic) {
    const a = L.agent(agentId);
    if (!L.player.topics.has(topic)) return;
    if (!talkable(a)) return;
    L.engage(a);
    L.hearTopic(a, topic);
  }

  function push(agentId) {
    const a = L.agent(agentId);
    if (!a || a.mode === "hidden" || !reachable(a.x, a.z, REACH + 0.15)) return;
    const p = L.playerPos();
    const d = Math.hypot(a.x - p.x, a.z - p.z) || 1;
    // A two-handed shove into their chest: their body takes it (stagger, maybe a fall).
    const ok = L.bodyImpulse(a, [((a.x - p.x) / d) * 95, 8, ((a.z - p.z) / d) * 95], "torso");
    if (!ok) a.stumble = { vx: ((a.x - p.x) / d) * 2.6, vz: ((a.z - p.z) / d) * 2.6, until: sim.tick + 30, ticks: 30 };
    if (a.mode === "sit") a.mode = "stand";
    L.disengage(a);
    L.onShoved(a);
  }

  function shout() {
    const p = L.playerPos();
    L.events.push({ type: "sound", name: "shout", at: [p.x, p.z] });
    L.onShout(p, SHOUT_RANGE);
    if (L.hour() >= 22) L.offence("noise", p.x, p.z, 1, { noise: SHOUT_RANGE });
  }

  // ---- places -----------------------------------------------------------------------------------
  function atCounter() {
    const p = L.playerPos();
    // From any side of the counter (Milo leans over): just be within arm's reach of it.
    void p;
    if (!reachable(CAFE_COUNTER.at[0], CAFE_COUNTER.at[1], 1.9)) return false;
    const milo = L.agent("barista-milo");
    const minding = milo.goal?.activity === "work" && !milo.errand && Math.hypot(milo.x - PLACES.cafeCounter.at[0], milo.z - PLACES.cafeCounter.at[1]) < 0.8;
    if (!minding) return fail("nobodyAtCounter");
    if (L.trouble.level >= 3) {
      reply(milo.id, "miloWontServe");
      return false;
    }
    return milo;
  }

  function buyCoffee() {
    if (!handsFree()) return;
    const milo = atCounter();
    if (!milo) return;
    if (L.player.coins < 3) return reply(milo.id, "miloNoCoins");
    L.player.coins -= 3;
    L.spawnItem(L.newItemId("coffee"), "coffee", { holder: "player" });
    reply(milo.id, "miloSells");
  }

  function takeCroissant() {
    if (!handsFree()) return;
    const milo = atCounter();
    if (!milo) return;
    L.spawnItem(L.newItemId("croissant"), "croissant", { holder: "player" });
    reply(milo.id, "miloCroissant");
  }

  function spinSculpture() {
    const p = L.playerPos();
    if (Math.hypot(p.x - 11.5, p.z + 8.5) > 2.8) return fail("tooFar");
    sim.state.sculptureBoost = (sim.state.sculptureBoost || 0) + 4.5;
    const pencil = L.items.get("pencil");
    if (pencil && pencil.holder === "sculpture") {
      // Out of the vane slot, off the plinth's north edge onto the paving (not onto the plinth).
      L.dropItem(pencil, [11.0, 1.6, -6.95], [-0.3, 0.8, 1.4]);
      pencil.marker = "?"; // tiny on the paving: a "?" over it, like the envelope
      L.events.push({ type: "notice", key: "somethingFell" });
      const holmes = L.agent("detective-holmes");
      if (L.canSee(holmes, 11.0, -7.6)) L.say("detective-holmes", "holmesPencil");
    }
  }

  function readBoard() {
    if (!reachable(4.5, -4.0, 2.4)) return;
    if (L.board.keyNotice) L.player.topics.add("key-on-board");
  }

  function toggleLight(houseId) {
    const b = ROW_HOUSES.find((h) => h.id === houseId);
    if (!b) return;
    const g = houseGeometry(b);
    if (L.playerPos().z < g.inner.z0) return fail("tooFar"); // the switch is inside
    if (!reachable(g.doorX + 0.9, g.fz + 0.25, REACH + 0.4)) return;
    L.setLight(houseId, !L.houses[houseId]?.light, true);
  }

  // Through an open doorway into a row house (the prompt outside; you could also just walk in).
  function enterHouse(houseId) {
    const b = ROW_HOUSES.find((h) => h.id === houseId);
    if (!b) return;
    const g = houseGeometry(b);
    const p = L.playerPos();
    if (Math.hypot(p.x - g.doorX, p.z - g.fz) > 2.1) return fail("tooFar");
    L.physics.teleportPlayer(g.doorX, 0.33, g.fz + 1.0);
  }

  // Your front door (the only door in town that closes).
  function door() {
    if (!reachable(-6.0, -2.0, REACH + 0.6)) return;
    if (sim.state.homeDoorLocked) return fail("locked");
    sim.state.homeDoorOpen = !sim.state.homeDoorOpen;
  }

  // Seats: sit (you're placed on it, movement off) and stand back up beside it.
  function sit(seatId) {
    const seat = sim.seats.find((s) => s.id === seatId);
    if (!seat || L.player.seated) return;
    if (!reachable(seat.seat.x, seat.seat.z, 2.2)) return;
    for (const a of L.agents.values()) {
      if (a.mode === "sit" && Math.hypot(a.x - seat.seat.x, a.z - seat.seat.z) < 0.5) return fail("seatTaken");
    }
    L.player.seated = { id: seatId, seat: seat.seat };
    L.physics.teleportPlayer(seat.seat.x, seat.seat.y + 0.05, seat.seat.z);
  }
  function stand() {
    const s = L.player.seated;
    if (!s) return;
    L.player.seated = null;
    const [x, y, z] = s.seat.standPos;
    L.physics.teleportPlayer(x, y + 0.05, z);
  }

  L.standUp = stand;

  L.act = (msg) => {
    switch (msg.verb) {
      case "pickup": return pickup(msg.target);
      case "drop": return release(0, msg.yaw, msg.pitch);
      case "throw":
        // Holding someone by the collar: throw them instead.
        if (L.throwCollared()) return;
        if (!L.player.hand) return; // (the collar slipped while you wound up: nothing to say)
        return release(Math.min(11, 3 + msg.charge * 8), msg.yaw, msg.pitch);
      case "chat": return chat(msg.target);
      case "shove": return L.shove();
      case "kick": return L.kick(msg.charge || 0);
      case "block": return L.setBlock(msg.on);
      case "collar": return L.grabCollar();
      case "stow": return stow(msg.slot);
      case "talk": return talk(msg.target);
      case "endTalk": {
        const a = L.agent(L.player.talkingTo);
        if (a) L.disengage(a);
        L.player.talkingTo = null;
        return;
      }
      case "give": return give(msg.target, msg.item || null);
      case "say": return sayTopic(msg.target, msg.topic);
      case "push": return L.shove();
      case "shout": return shout();
      case "buyCoffee": return buyCoffee();
      case "croissant": return takeCroissant();
      case "spin": return spinSculpture();
      case "readBoard": return readBoard();
      case "toggleLight": return toggleLight(msg.target);
      case "enterHouse": return enterHouse(msg.target);
      case "door": return door();
      case "sit": return sit(msg.target);
      case "stand": return stand();
      case "sleep": return L.sleepInBed();
      case "rideBus": return L.rideBus();
      case "bike": return L.mountBike(msg.target);
      case "cart": return L.grabCart(msg.target);
      case "doodle": return L.doodle(msg.yaw);
      case "harmonica": return L.playHarmonica();
      case "fillBalloon": return L.fillBalloon();
      default:
    }
  };
}
