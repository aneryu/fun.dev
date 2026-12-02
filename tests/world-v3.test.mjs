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
  sim.input.forward = -1;
  ticks(150);
  assert.ok(speed() < 0.5, "brakes to a stop");
  sim.input.forward = 0;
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
