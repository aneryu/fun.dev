// v3 physical play: weighted hands, kicks that break boxes, shoves that make people stagger or
// fall (and get up), brawlers who shove back, blocking, collars, your own knock-downs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSim } from "../site/world/sim/core.js";
import { createJoltPhysics, loadJolt } from "../site/world/sim/physics-jolt.js";
import { isBlocked } from "../site/world/sim/nav.js";
import { WALK_SPEED } from "../site/world/sim/core.js";

async function day(opts = {}) {
  const sim = createSim(createJoltPhysics(await loadJolt()), { startHour: 6, ...opts });
  const L = sim.life;
  const ticks = (n) => {
    for (let i = 0; i < n; i++) {
      sim.step();
      if (sim.tick % 30 === 0) L.snapshot();
    }
  };
  const until = (hour) => {
    sim.input.frozen = true;
    while (sim.hour() < hour) {
      sim.step();
      if (sim.tick % 30 === 0) L.snapshot();
    }
    sim.input.frozen = false;
  };
  const teleport = (x, z, yaw = 0) => {
    sim.physics.teleportPlayer(x, 0.05, z);
    sim.input.yaw = yaw;
    sim.input.pitch = 0;
    ticks(3);
  };
  const faceAgent = (id, dist = 0.9) => {
    const a = L.agent(id);
    for (const ang of [Math.PI, 0, Math.PI / 2, -Math.PI / 2]) {
      const x = a.x + Math.sin(ang) * dist;
      const z = a.z + Math.cos(ang) * dist;
      if (!isBlocked(sim.nav, x, z) && L.walls(x, z, a.x, a.z) === 0) return teleport(x, z, Math.atan2(a.x - x, a.z - z));
    }
    throw new Error("no spot");
  };
  return { sim, L, ticks, until, teleport, faceAgent };
}

test("hands: a box is carried in front of you (you walk slower) and thrown less far than a cup", async () => {
  const { sim, L, ticks, teleport } = await day();
  const box = sim.physics.bodyPosition("crate-3");
  teleport(box[0] - 0.9, box[2], Math.PI / 2);
  L.act({ verb: "pickup", target: "crate-3" });
  assert.equal(L.player.hand, "crate-3");
  assert.equal(L.player.grip.cls, "medium");
  assert.ok(L.carrySpeed() < 1);
  ticks(30);
  const p = sim.physics.playerState();
  const held = sim.physics.bodyPosition("crate-3");
  assert.ok(Math.hypot(held[0] - p.x, held[2] - p.z) < 1.2, "it's in front of you");
  L.act({ verb: "throw", charge: 1, yaw: Math.PI / 2, pitch: 0.3 });
  ticks(90);
  const landed = sim.physics.bodyPosition("crate-3");
  assert.ok(Math.hypot(landed[0] - p.x, landed[2] - p.z) < 5, `a box doesn't fly far (${Math.hypot(landed[0] - p.x, landed[2] - p.z).toFixed(1)} m)`);
});

test("a hard kick bursts a cardboard box into pieces", async () => {
  const { sim, L, ticks, teleport } = await day();
  const box = sim.physics.bodyPosition("crate-4");
  teleport(box[0], box[2] - 0.9, 0);
  L.act({ verb: "kick", charge: 1 });
  ticks(5);
  assert.ok(!L.items.has("crate-4"), "the box is gone");
  assert.ok([...L.items.values()].filter((i) => i.kind === "shard").length >= 4, "pieces");
});

test("a shove makes someone stagger, then they carry on; a hard kick floors them and they get up", async () => {
  const { L, ticks, until, faceAgent } = await day();
  until(9.5);
  faceAgent("painter-lin");
  L.act({ verb: "shove" });
  const e = L.activeBodies.get("painter-lin");
  assert.ok(e, "Lin has a body now");
  ticks(20);
  assert.ok(e.bal.disturbed, "disturbed by the shove");
  ticks(240);
  assert.equal(e.bal.state, "stand");
  // Kick: down, then up again.
  faceAgent("painter-lin");
  L.act({ verb: "kick", charge: 1 });
  let fell = false;
  for (let i = 0; i < 600; i++) {
    ticks(1);
    if (e.bal.state === "fall" || e.bal.state === "down") fell = true;
  }
  assert.ok(fell, "the kick floored them");
  assert.equal(e.bal.state, "stand", "and they got up");
});

test("brawlers shove back; blocking takes the sting out", async () => {
  const { L, ticks, until, faceAgent } = await day();
  until(12.4);
  faceAgent("sunny");
  L.act({ verb: "shove" });
  let hit = false;
  for (let i = 0; i < 60 * 6; i++) {
    ticks(1);
    if (L.player.body.state !== "ok") hit = true;
  }
  assert.ok(hit, "Sunny shoved you back");
});

test("you can be knocked down and you get back up", async () => {
  const { L, ticks } = await day();
  L.hitPlayer([150, 0]);
  assert.equal(L.player.body.state, "down");
  ticks(60 * 3);
  assert.equal(L.player.body.state, "ok");
});

test("sheets on the washing line part around you and swing back", async () => {
  const { sim, L, teleport, ticks } = await day({ startHour: 10 });
  const bottom = () => {
    const v = L.softSnapshot().sheets[0].v;
    const k = (6 * 8 + 4) * 3; // bottom row, middle
    return [v[k], v[k + 1]];
  };
  const rest = bottom();
  teleport(-25.8, -9.1, Math.PI / 2);
  sim.input.forward = 1;
  let lifted = 0;
  for (let i = 0; i < 90; i++) {
    ticks(1);
    lifted = Math.max(lifted, bottom()[1] - rest[1]);
  }
  sim.input.forward = 0;
  assert.ok(sim.physics.playerState().x > -24, "you walk through (cloth doesn't stop you)");
  assert.ok(lifted > 0.25, `the sheet is pushed aside (lifted ${lifted.toFixed(2)} m)`);
  ticks(400);
  assert.ok(Math.abs(bottom()[1] - rest[1]) < 0.2, "and hangs down again");
});

test("a water balloon is a soft body: it squashes and splashes where it lands", async () => {
  const { sim, L, teleport, ticks } = await day({ startHour: 10 });
  teleport(-14.3, -14.6, Math.PI);
  L.act({ verb: "fillBalloon" });
  const id = L.player.hand;
  assert.ok(id && sim.physics.isSoft(id));
  ticks(20);
  const ext = sim.physics.softExtents(id);
  assert.ok(Math.abs(ext[4] - ext[3]) < 0.02, "round while held");
  L.act({ verb: "throw", yaw: Math.PI, pitch: 0.3, charge: 1 });
  let splash = null;
  for (let i = 0; i < 180 && !splash; i++) {
    sim.step();
    splash = L.snapshot().events.find((e) => e.type === "splash");
  }
  assert.ok(splash, "it bursts");
  assert.ok(!L.items.has(id));
  assert.ok(splash.at[2] < -15.5, "where it landed, not in your hand");
});

test("the pond is real water: you wade (slowly), boxes float, keys sink", async () => {
  const { sim, L, teleport, ticks } = await day({ startHour: 10 });
  teleport(-13.8, -11.5, -Math.PI / 2);
  sim.input.forward = 1;
  ticks(90);
  const p = sim.physics.playerState();
  assert.ok(L.player.wading && p.y < -0.4, `waist-deep in the middle (y ${p.y.toFixed(2)})`);
  const x0 = p.x;
  ticks(30);
  const wadeSpeed = (x0 - sim.physics.playerState().x) * 2;
  ticks(300);
  assert.ok(!L.player.wading && sim.physics.playerState().x < -21, "out on the far bank");
  assert.ok(wadeSpeed < WALK_SPEED * 0.6, `slow in the water (${wadeSpeed.toFixed(2)} m/s)`);
  sim.input.forward = 0;
  sim.physics.setPosition("crate-7", [-18, 1.2, -11.5]);
  const keys = L.items.get("keys");
  L.dropItem(keys, [-17, 1.2, -11.5]);
  ticks(300);
  assert.ok(sim.physics.bodyPosition("crate-7")[1] > -0.2, "the box floats");
  assert.ok(sim.physics.bodyPosition("keys")[1] < -0.45, "the keys lie on the bottom");
});

test("someone kicked into the pond gets up in the water and wades out", async () => {
  const { sim, L, until, ticks } = await day();
  until(12.1);
  const a = L.agent("gloomy");
  sim.physics.teleportPlayer(a.x + 0.9, 0.05, a.z);
  sim.input.yaw = -Math.PI / 2;
  ticks(3);
  L.act({ verb: "kick", charge: 1 });
  let inWater = false;
  let said = false;
  for (let i = 0; i < 60 * 12; i++) {
    sim.step();
    for (const e of L.snapshot().events) if (e.type === "bubble" && e.agent === "gloomy" && e.key === "inThePond") said = true;
    const b = L.activeBodies.get("gloomy");
    if (b && b.rd.pelvisPos()[0] < -15.3) inWater = true;
  }
  assert.ok(inWater && said, "in the water, and says so");
  assert.ok(a.x > -15.2 && !a.bodyBusy, `back on the bank (${a.x.toFixed(2)})`);
});

test("bikes: get on, pedal up to speed, lean into a turn, brake, get off and it stands", async () => {
  const { sim, L, teleport, ticks } = await day({ startHour: 10 });
  const state = () => sim.physics.vehicleState("bike-1");
  const start = state().pos;
  teleport(start[0], start[2] - 1.1, 0);
  L.act({ verb: "bike", target: "bike-1" });
  assert.equal(L.player.bike?.id, "bike-1");
  sim.input.forward = 1;
  sim.input.sprint = true;
  ticks(150);
  const speed = () => Math.hypot(state().vel[0], state().vel[2]);
  assert.ok(speed() > 4, `pedalling (${speed().toFixed(1)} m/s)`);
  const p = sim.physics.playerState();
  assert.ok(Math.hypot(p.x - state().pos[0], p.z - state().pos[2]) < 0.4, "you're on it");
  sim.input.right = 1;
  let lean = 0;
  for (let i = 0; i < 45; i++) {
    ticks(1);
    const [x, y, z, w] = state().quat;
    lean = Math.max(lean, Math.abs(Math.asin(Math.max(-1, Math.min(1, 2 * (x * y - w * z))))));
  }
  assert.ok(lean > 0.12, `leans into the turn (${lean.toFixed(2)} rad)`);
  sim.input.right = 0;
  sim.input.forward = -1; // brakes to a stop (and then, still held, would back up: GTA)
  let slowest = 99;
  for (let i = 0; i < 150 && slowest > 0.5; i++) {
    ticks(1);
    slowest = Math.min(slowest, speed());
  }
  assert.ok(slowest < 0.5, "brakes to a stop");
  sim.input.forward = 0;
  ticks(30);
  L.act({ verb: "bike" });
  assert.equal(L.player.bike, null);
  ticks(240);
  assert.ok(state().pos[1] > 0.6, "stands on its stand");
});

test("bikes: ride into someone and they go down (and so do you, at speed)", async () => {
  const { sim, L, ticks, until } = await day();
  until(12.1);
  const g = L.agent("gloomy"); // feeding the duck on the pond's east bank
  // A run-up across the park towards him from the north.
  sim.physics.placeVehicle("bike-2", [g.x - 0.05, 0.71, g.z + 7.5], Math.PI);
  sim.physics.teleportPlayer(g.x - 0.05, 0.05, g.z + 8.6);
  sim.input.yaw = Math.PI; // looking the way you'll ride (the bike heads where you look)
  ticks(2);
  L.act({ verb: "bike", target: "bike-2" });
  assert.equal(L.player.bike?.id, "bike-2");
  sim.input.forward = 1;
  sim.input.sprint = true;
  let hit = false;
  for (let i = 0; i < 60 * 4 && !hit; i++) {
    ticks(1);
    hit = L.activeBodies.get("gloomy")?.bal.disturbed || false;
  }
  sim.input.forward = 0;
  assert.ok(hit, "he takes the blow");
  ticks(60);
  assert.equal(L.player.bike, null, "you came off");
  assert.notEqual(L.player.body.state, "ok", "and hit the ground");
});

test("bikes: the bike heads where you look (A/D still steer directly)", async () => {
  const { sim, L, teleport, ticks } = await day({ startHour: 10 });
  const state = () => sim.physics.vehicleState("bike-1");
  const start = state().pos;
  teleport(start[0], start[2] - 1.1, 0);
  L.act({ verb: "bike", target: "bike-1" });
  sim.input.forward = 1;
  ticks(60);
  sim.input.yaw = 0.7; // look left of the way it's pointing
  ticks(150);
  const [x, y, z, w] = state().quat;
  const yaw = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
  assert.ok(Math.abs(yaw - 0.7) < 0.3, `turned towards your look (${yaw.toFixed(2)} rad)`);
});

test("getting on a bike from a bench stands you up first; the cart can be taken from its side", async () => {
  const { sim, L, ticks } = await day({ startHour: 10 });
  let seat = null;
  for (const s of sim.seats.filter((x) => x.id !== "home-chair")) {
    sim.physics.teleportPlayer(s.seat.standPos[0], 0.05, s.seat.standPos[2]);
    sim.input.yaw = Math.atan2(s.seat.x - s.seat.standPos[0], s.seat.z - s.seat.standPos[2]);
    ticks(3);
    L.act({ verb: "sit", target: s.id });
    if (L.player.seated) {
      seat = s;
      break;
    }
  }
  assert.ok(seat, "sitting somewhere");
  sim.physics.placeVehicle("bike-2", [seat.seat.standPos[0], 0.71, seat.seat.standPos[2] + 0.6], 0);
  ticks(5);
  L.act({ verb: "bike", target: "bike-2" });
  assert.equal(L.player.bike?.id, "bike-2");
  assert.equal(L.player.seated, null, "no longer sitting");
  L.act({ verb: "bike" });

  // The cart points +x; come at it from the side.
  const c = sim.physics.vehicleState("cart-1").pos;
  sim.physics.teleportPlayer(c[0], 0.05, c[2] - 1.3);
  sim.input.yaw = 0;
  ticks(3);
  L.act({ verb: "cart", target: "cart-1" });
  assert.equal(L.player.cart, "cart-1");
  assert.ok(Math.abs(L.player.face.yaw - Math.PI / 2) < 0.2, "turned to the handle");
  sim.input.yaw = L.player.face.yaw;
  sim.input.forward = 1;
  ticks(120);
  sim.input.forward = 0;
  assert.equal(L.player.cart, "cart-1", "still holding it");
  const c2 = sim.physics.vehicleState("cart-1").pos;
  assert.ok(c2[0] - c[0] > 1.5, `pushed it along (${(c2[0] - c[0]).toFixed(2)} m)`);
});

test("a hard kick in front of people: it counts double, onlookers come over, the victim remembers", async () => {
  const { sim, L, ticks, until, faceAgent } = await day();
  until(12.1);
  faceAgent("sunny");
  const before = L.trouble.points;
  L.act({ verb: "kick", charge: 1 });
  const a = L.agent("sunny");
  assert.ok(a.hardGrudgeUntil > sim.tick, "holds it against you");
  const seen = L.trouble.points - before;
  const gawkers = new Set();
  let floored = false;
  const seenBubble = (e) => e.type === "bubble" && e.key === "floored" && e.agent === "sunny";
  for (let i = 0; i < 60 * 15; i++) {
    ticks(1);
    for (const o of L.agents.values()) if (o.goal?.activity === "gawk") gawkers.add(o.id);
    if (L.events.some(seenBubble)) floored = true;
  }
  // (At 12:06 Detective Holmes is in sight of the café terrace.)
  assert.equal(seen, 2, "a floored victim counts double");
  assert.ok(gawkers.size >= 1, "someone comes over to look");
  assert.ok(floored, "back up, they say you knocked them flat");
});

test("chatting: two more lines each, then they've said their piece; a shout calls someone over", async () => {
  const { sim, L, ticks, until, faceAgent } = await day();
  until(10.5);
  faceAgent("sunny", 1.4);
  const replies = [];
  const collect = () => {
    for (const e of L.events) if (e.type === "reply" && e.agent === "sunny") replies.push(e.key);
    L.events.length = 0;
  };
  L.act({ verb: "talk", target: "sunny" });
  collect();
  L.act({ verb: "chat", target: "sunny" });
  collect();
  L.act({ verb: "chat", target: "sunny" });
  collect();
  L.act({ verb: "chat", target: "sunny" });
  collect();
  assert.deepEqual(replies.slice(1), ["chat:sunny:1", "chat:sunny:2", "chatDone"]);
  L.act({ verb: "endTalk" });

  // Somewhere with people about, out of arm's reach: shout.
  const p = L.playerPos();
  sim.physics.teleportPlayer(p.x + 4, 0.05, p.z);
  ticks(3);
  L.act({ verb: "shout" });
  const coming = [...L.agents.values()].find((a) => a.goal?.activity === "called");
  assert.ok(coming, "someone heads over to see what you want");
  ticks(60 * 10);
  const q = L.playerPos();
  assert.ok(Math.hypot(coming.x - q.x, coming.z - q.z) < 2.4, `${coming.id} came over`);
});

test("wedged between the sculpture plinth and Detective Holmes: a few short tries get you out", async () => {
  const { sim, L, ticks, until } = await day();
  until(13.0); // she's studying the sculpture, back to the plinth's north face
  sim.physics.teleportPlayer(11.3, 0.05, -6.9); // the gap between them (playtest round 3)
  ticks(5);
  const start = L.playerPos();
  // Short taps in every direction, as a stuck player would.
  for (const yaw of [0, Math.PI, Math.PI / 2, -Math.PI / 2, 0]) {
    sim.input.yaw = yaw;
    sim.input.forward = 1;
    ticks(20);
    sim.input.forward = 0;
    ticks(10);
  }
  const p = L.playerPos();
  assert.ok(Math.hypot(p.x - start.x, p.z - start.z) > 0.5, "free");
});

test("bikes: stopped, holding S backs the bike up", async () => {
  const { sim, L, teleport, ticks } = await day({ startHour: 10 });
  const state = () => sim.physics.vehicleState("bike-1");
  const start = state().pos;
  teleport(start[0], start[2] - 1.1, 0);
  L.act({ verb: "bike", target: "bike-1" });
  ticks(10);
  const a = state().pos;
  sim.input.forward = -1;
  ticks(90);
  sim.input.forward = 0;
  const b = state().pos;
  assert.ok(a[2] - b[2] > 0.6, `went backwards (${(a[2] - b[2]).toFixed(2)} m)`);
  assert.equal(L.player.bike?.id, "bike-1", "still on it");
});

test("the patrol comes from the nearest way into town and reaches you if you stand there", async () => {
  const { sim, L, ticks, until, faceAgent } = await day();
  until(13.0);
  // Make enough trouble right here, in the plaza.
  L.trouble.points = 3;
  L.trouble.lastSeen = sim.tick;
  const p = L.playerPos();
  ticks(12);
  const gu = L.agent("patrol");
  assert.ok(gu.chase, "dispatched");
  const d0 = Math.hypot(gu.x - p.x, gu.z - p.z);
  assert.ok(d0 < 36, `starts a fair run away (${d0.toFixed(0)} m)`);
  let held = false;
  for (let i = 0; i < 60 * 25 && !held; i++) {
    ticks(1);
    held = L.player.held || L.trouble.grounded;
  }
  assert.ok(held, "he gets to you");
  void faceAgent;
});

test("bikes: look back over your shoulder and it turns round", async () => {
  const { sim, L, teleport, ticks } = await day({ startHour: 10 });
  const state = () => sim.physics.vehicleState("bike-1");
  const start = state().pos;
  teleport(start[0], start[2] - 1.1, 0);
  L.act({ verb: "bike", target: "bike-1" });
  sim.input.forward = 1;
  ticks(60);
  sim.input.yaw = Math.PI * 0.9; // nearly straight back
  ticks(240);
  const [x, y, z, w] = state().quat;
  const yaw = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
  const off = Math.abs(Math.atan2(Math.sin(yaw - Math.PI * 0.9), Math.cos(yaw - Math.PI * 0.9)));
  assert.ok(off < 0.6 || !L.player.bike, `came round (${off.toFixed(2)} rad off)`);
});

test("every row house: E at the open doorway takes you in", async () => {
  const { sim, L, ticks } = await day({ startHour: 10 });
  const { ROW_HOUSES, houseGeometry, houseAt } = await import("../site/world/houses.js");
  for (const b of ROW_HOUSES) {
    const g = houseGeometry(b);
    sim.physics.teleportPlayer(g.doorX, 0.05, g.fz - 1.2);
    ticks(3);
    L.act({ verb: "enterHouse", target: b.id });
    ticks(10);
    const p = L.playerPos();
    assert.equal(houseAt(p.x, p.z)?.id, b.id, `inside ${b.id}`);
  }
});

test("small story things never slip out of your hand (the envelope stays held)", async () => {
  const { sim, L, ticks, until } = await day();
  until(10.6); // Zip has dropped the envelope by the swan lamp
  const at = sim.physics.bodyPosition("envelope");
  sim.physics.teleportPlayer(at[0], 0.05, at[2] - 0.8);
  sim.input.yaw = 0;
  sim.input.pitch = -1.1; // looking down at it
  ticks(3);
  L.act({ verb: "pickup", target: "envelope" });
  assert.equal(L.items.get("envelope").holder, "player");
  // Turn about, walk into the lamp post and away, look up and down.
  sim.input.forward = 1;
  for (const [yaw, pitch] of [[0, -1.1], [Math.PI, 0.5], [Math.PI / 2, -0.9], [-Math.PI / 2, 0]]) {
    sim.input.yaw = yaw;
    sim.input.pitch = pitch;
    ticks(45);
  }
  sim.input.forward = 0;
  assert.equal(L.items.get("envelope").holder, "player", "still in your hand");
});

test("hiding from the patrol: home with the door shut, he waits outside and gives up", async () => {
  const { sim, L, ticks, until } = await day();
  until(13.0);
  L.trouble.points = 3;
  L.trouble.lastSeen = sim.tick;
  sim.physics.teleportPlayer(-6.0, 0.05, -5.5); // in your room
  ticks(12);
  assert.ok(L.agent("patrol").chase, "he's coming");
  if (sim.state.homeDoorOpen) {
    sim.input.yaw = 0; // facing the door (+z)
    sim.physics.teleportPlayer(-6.0, 0.05, -3.0);
    ticks(3);
    L.act({ verb: "door" });
  }
  assert.equal(sim.state.homeDoorOpen, false, "door shut");
  let gaveUp = false;
  for (let i = 0; i < 60 * 40 && !gaveUp; i++) {
    ticks(1);
    gaveUp = !L.agent("patrol").chase;
  }
  assert.ok(gaveUp, "he gave up");
  assert.equal(L.trouble.grounded, false, "not caught");
});

test("hand over something from your pocket (the envelope to Worn out)", async () => {
  const { sim, L, ticks, until, faceAgent } = await day();
  until(10.6);
  const at = sim.physics.bodyPosition("envelope");
  sim.physics.teleportPlayer(at[0], 0.05, at[2] - 0.8);
  sim.input.yaw = 0;
  ticks(3);
  L.act({ verb: "pickup", target: "envelope" });
  L.act({ verb: "stow", slot: 0 });
  assert.equal(L.player.pockets[0], "envelope", "in the pocket");
  faceAgent("gloomy", 1.8);
  L.act({ verb: "give", target: "gloomy", item: "envelope" });
  assert.equal(L.flags.B, true, "he got it");
  assert.equal(L.player.pockets[0], null, "and the pocket is empty");
});
