// P3: the page turns, keepsakes carry over and unlock things, trouble brings the patrol, water
// balloons start water fights.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSim } from "../site/world/sim/core.js";
import { createJoltPhysics, loadJolt } from "../site/world/sim/physics-jolt.js";
import { isBlocked } from "../site/world/sim/nav.js";
import { WATER_TAP } from "../site/world/sim/town.js";
import { BUS_DOOR } from "../site/world/sim/life/agents.js";

async function day(opts = {}) {
  const sim = createSim(createJoltPhysics(await loadJolt()), { startHour: 6, ...opts });
  sim.input.frozen = true;
  const events = [];
  const until = (hour) => {
    while (sim.hour() < hour && !sim.dayOver) {
      sim.step();
      if (sim.tick % 30 === 0) events.push(...sim.life.snapshot().events);
    }
  };
  const L = sim.life;
  const teleport = (x, z, yaw) => {
    sim.physics.teleportPlayer(x, 0.05, z);
    if (yaw !== undefined) sim.input.yaw = yaw;
    for (let i = 0; i < 3; i++) sim.step();
  };
  const nextTo = (id) => {
    const a = L.agent(id);
    for (const ang of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const x = a.x + Math.sin(ang) * 0.9;
      const z = a.z + Math.cos(ang) * 0.9;
      if (!isBlocked(sim.nav, x, z) && L.walls(x, z, a.x, a.z) === 0) return teleport(x, z, Math.atan2(a.x - x, a.z - z));
    }
    throw new Error(`no spot next to ${id}`);
  };
  return { sim, L, until, teleport, nextTo, events };
}

test("the page turns at midnight", async () => {
  const { sim, until } = await day();
  until(24);
  assert.equal(sim.dayOver, true);
});

test("going to bed turns the page early", async () => {
  const { sim, L, teleport } = await day();
  teleport(-7.9, -8.2, Math.PI);
  L.act({ verb: "sleep" });
  sim.step();
  assert.equal(sim.dayOver, true);
});

test("finishing a chain earns its keepsake; the postcard makes you remember the letter", async () => {
  const { L } = await day();
  L.chainB(L.agent("gloomy"));
  assert.ok(L.keepsakes.has("postcard"));
  assert.ok(L.snapshot().events.some((e) => e.type === "keepsake" && e.id === "postcard"));
  const next = await day({ keepsakes: ["postcard"] });
  assert.ok(next.L.player.topics.has("blue-letter"), "remembered on the next day");
});

test("trouble: seen shoves add up, bring Patrol Gu, and he catches you if you just stand there", async () => {
  const { sim, L, until, teleport } = await day();
  until(9.5);
  // Lin at her easel, nobody else around: one shove she sees = 1 point (she's the witness).
  const lin = L.agent("painter-lin");
  teleport(lin.x + 0.9, lin.z, -Math.PI / 2);
  L.act({ verb: "push", target: "painter-lin" });
  assert.equal(L.trouble.points, 1);
  for (let i = 0; i < 3; i++) {
    until(sim.hour() + 0.02);
    const a = L.agent("painter-lin");
    teleport(a.x + 0.9, a.z, -Math.PI / 2);
    L.act({ verb: "push", target: "painter-lin" });
  }
  until(sim.hour() + 0.02);
  assert.ok(L.trouble.level >= 2, `level ${L.trouble.level}`);
  const gu = L.agent("patrol");
  assert.notEqual(gu.mode, "hidden", "Gu is out");
  // Stand still on Main Street where he can see you: he arrives and takes you home.
  teleport(10, 7.5, Math.PI / 2);
  until(sim.hour() + 0.4);
  assert.equal(L.trouble.grounded, true, "caught");
  assert.equal(sim.state.homeDoorLocked, true);
  const p = sim.physics.playerState();
  assert.ok(p.x < -2 && p.x > -10 && p.z < -2 && p.z > -10, "at home");
  L.act({ verb: "door" });
  assert.equal(sim.state.homeDoorOpen, false, "the door stays locked");
  // Half a town-hour later it's unlocked again.
  until(sim.hour() + 0.55);
  assert.equal(sim.state.homeDoorLocked, false, "let out");
});

test("water balloons: fill at the tap, hit Sunny, she throws one back", async () => {
  const { sim, L, until, teleport, events } = await day();
  until(9.0);
  teleport(WATER_TAP.at[0] + 0.8, WATER_TAP.at[1], -Math.PI / 2);
  L.act({ verb: "fillBalloon" });
  assert.equal(L.items.get(L.player.hand)?.kind, "waterBalloon");
  const s = L.agent("sunny");
  // Stand 4 m from her and lob it.
  const x = s.x + 4;
  teleport(x, s.z, -Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const a = L.agent("sunny");
    sim.input.yaw = Math.atan2(a.x - sim.physics.playerState().x, a.z - sim.physics.playerState().z);
    if (L.player.hand) L.act({ verb: "throw", charge: 0.15, yaw: sim.input.yaw, pitch: 0.12 });
    until(sim.hour() + 0.02);
    if (events.some((e) => e.key === "throwBack" || e.key === "soaked")) break;
    teleport(x, s.z, -Math.PI / 2);
    L.act({ verb: "fillBalloon" });
  }
  assert.ok(events.some((e) => e.type === "splash"), "it burst");
});

test("the harmonica: people nearby stop and listen", async () => {
  const { L, until, nextTo } = await day({ keepsakes: ["harmonica"] });
  until(9.5);
  nextTo("painter-lin");
  L.act({ verb: "harmonica" });
  assert.equal(L.agent("painter-lin").lookAt, "player");
  assert.equal(L.agent("painter-lin").emote, "♪");
});

test("the bus pass: ride a loop, step off an hour later", async () => {
  const { sim, L, until, teleport } = await day({ keepsakes: ["pass"] });
  until(9.4);
  assert.ok(L.bus.stopped);
  teleport(BUS_DOOR[0], BUS_DOOR[1] - 0.8, 0);
  L.act({ verb: "rideBus" });
  assert.ok(L.player.riding);
  until(10.6);
  assert.equal(L.player.riding, null);
  const p = sim.physics.playerState();
  assert.ok(Math.hypot(p.x - BUS_DOOR[0], p.z - BUS_DOOR[1]) < 1.5, "back at the stop");
});
