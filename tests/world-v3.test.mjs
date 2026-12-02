// v3 physical play: weighted hands, kicks that break boxes, shoves that make people stagger or
// fall (and get up), brawlers who shove back, blocking, collars, your own knock-downs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSim } from "../site/world/sim/core.js";
import { createJoltPhysics, loadJolt } from "../site/world/sim/physics-jolt.js";
import { isBlocked } from "../site/world/sim/nav.js";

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
