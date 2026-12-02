// Town life: the baseline Tuesday plays out on its own, and each cause-and-effect chain (A–D in
// docs/town-day-script.md) can be completed by a scripted player, with its consequence showing
// up later the same day.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSim } from "../site/world/sim/core.js";
import { createJoltPhysics, loadJolt } from "../site/world/sim/physics-jolt.js";

// A fresh WebAssembly instance per day keeps each test's memory separate (and collectable).
async function newDay() {
  const sim = createSim(createJoltPhysics(await loadJolt()), { startHour: 6 });
  sim.input.frozen = true;
  const heard = [];
  const until = (hour) => {
    while (sim.hour() < hour) {
      sim.step();
      if (sim.tick % 30 === 0) for (const e of sim.life.snapshot().events) if (e.type === "bubble") heard.push(e);
    }
  };
  const teleport = (x, z) => {
    sim.physics.teleportPlayer(x, 0.05, z);
    for (let i = 0; i < 3; i++) sim.step();
  };
  const agent = (id) => sim.life.agents.get(id);
  const nextTo = (id) => {
    const a = agent(id);
    teleport(a.x + 1.0, a.z + 0.6);
  };
  return { sim, until, teleport, agent, nextTo, heard, life: sim.life };
}

test("baseline Tuesday: nobody helps, everything goes the usual way", async () => {
  const { until, life, heard, agent } = await newDay();
  until(22.6);
  assert.deepEqual(life.flags, { A: false, B: false, C: false, D: false });
  assert.equal(life.board.painting, "dot");
  assert.equal(life.board.keyNotice, true, "Exact posts the lost keys");
  assert.equal(agent("courier-zip").goal.activity, "sleep", "Zip sleeps at the bus stop");
  assert.equal(agent("courier-zip").mode, "sit");
  const said = heard.map((e) => e.zh).join("\n");
  for (const bit of ["宋师傅的美式好了", "我的帽子", "第 47 张", "钥匙呢", "又是你啊"]) assert.ok(said.includes(bit), `missing beat: ${bit}`);
});

test("chain A — the cold Americano: hand Mr. Song his coffee, dinner at the café tonight", async () => {
  const { until, teleport, life, agent } = await newDay();
  until(7.05);
  teleport(15.9, -5.0);
  life.act({ verb: "pickup", target: "coffee" });
  assert.equal(life.player.hand, "coffee");
  until(7.4);
  assert.notEqual(agent("driver-song").mode, "hidden", "Mr. Song is at the bus door");
  teleport(7.7, 2.3);
  life.act({ verb: "give", target: "driver-song" });
  assert.equal(life.flags.A, true);
  until(19.9);
  const song = agent("driver-song");
  assert.ok(Math.hypot(song.x - 15.4, song.z + 5.0) < 1.5, `Song dines at the café (at ${song.x.toFixed(1)}, ${song.z.toFixed(1)})`);
  assert.equal(life.snapshot().cafeOpen, true, "string lights stay on past 19:00");
  until(21.6);
  assert.equal(life.snapshot().cafeOpen, false);
});

test("chain B — the blue envelope: pick it up, hand it to the bench, he leaves for the sea", async () => {
  const { until, teleport, life, agent, nextTo } = await newDay();
  until(10.4);
  const env = life.items.get("envelope");
  assert.equal(env.holder, null, "envelope lies under the lamp");
  teleport(-7.4, 2.6);
  life.act({ verb: "pickup", target: "envelope" });
  assert.equal(life.player.hand, "envelope");
  until(10.8);
  nextTo("gloomy");
  life.act({ verb: "give", target: "gloomy" });
  assert.equal(life.flags.B, true);
  until(17.8);
  assert.equal(agent("gloomy").mode, "hidden", "gone on the 17:20 bus");
  until(20.5);
  assert.deepEqual(life.houseLights().A, { down: 0, up: 0 }, "house A stays dark tonight");
});

test("chain C — the duck's portrait: crumbs on Lin's bank, the duck poses, a big duck on the board", async () => {
  const { until, teleport, life, nextTo } = await newDay();
  until(9.3);
  teleport(14.9, -9.2);
  life.act({ verb: "croissant" });
  assert.ok(life.player.hand, "Milo hands over a croissant");
  nextTo("painter-lin");
  life.act({ verb: "give", target: "painter-lin" });
  until(11.0);
  assert.equal(life.flags.C, true, "the duck came ashore and posed");
  until(17.2);
  assert.equal(life.board.painting, "duck");
});

test("chain D — the keys: return them before evening, Zip's window lights up", async () => {
  const { until, teleport, life, nextTo } = await newDay();
  until(13.5);
  const keys = life.items.get("keys");
  assert.equal(keys.holder, null, "keys under the café chair");
  teleport(15.6, -12.0);
  life.act({ verb: "pickup", target: "keys" });
  assert.equal(life.player.hand, "keys");
  nextTo("courier-zip");
  life.act({ verb: "give", target: "courier-zip" });
  assert.equal(life.flags.D, true);
  until(20.2);
  assert.ok(life.houseLights().B.down > 0, "Zip is home with the lights on");
  assert.ok(life.player.coins >= 5);
});

test("systemic: a shout turns heads, a shove earns a grudge", async () => {
  const { until, life, nextTo, agent } = await newDay();
  until(9.5);
  nextTo("painter-lin");
  life.act({ verb: "shout" });
  assert.equal(agent("painter-lin").lookAt, "player");
  life.act({ verb: "push", target: "painter-lin" });
  life.act({ verb: "talk", target: "painter-lin" });
  const ev = life.snapshot().events.filter((e) => e.type === "bubble" && e.agent === "painter-lin").map((e) => e.zh);
  assert.ok(ev.includes("「哼。」"), `grudge reply, got ${ev.join(" / ")}`);
});

test("the same day replays identically with town life running", async () => {
  const run = async () => {
    const { until, sim } = await newDay();
    until(12.0);
    return JSON.stringify(sim.life.snapshot().agents.map((a) => [a.id, a.x.toFixed(4), a.z.toFixed(4), a.mode]));
  };
  assert.equal(await run(), await run());
});

test("topics: overhear the detective's 'suspicious glint', tell Zip, he fetches his own keys", async () => {
  const { until, teleport, life, nextTo, agent } = await newDay();
  until(13.2);
  teleport(17.0, -11.8); // by the café, within earshot
  until(13.4);
  assert.ok(life.player.topics.has("cafe-glint"), `topics heard: ${[...life.player.topics].join(", ")}`);
  until(13.6);
  nextTo("courier-zip");
  life.act({ verb: "say", target: "courier-zip", topic: "cafe-glint" });
  until(15.0);
  assert.equal(life.flags.D, true);
  assert.equal(life.items.get("keys").holder, "courier-zip");
  void agent;
});
