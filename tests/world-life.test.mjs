// Town life: the baseline Tuesday plays out on its own, and each cause-and-effect chain (A–D in
// docs/town-day-script.md) can be completed by a scripted player, with its consequence showing
// up later the same day.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSim } from "../site/world/sim/core.js";
import { createJoltPhysics, loadJolt } from "../site/world/sim/physics-jolt.js";
import { isBlocked } from "../site/world/sim/nav.js";
import { CAFE_COUNTER, PLACES } from "../site/world/sim/town.js";
import { collectWorldGeometry } from "../site/world/zones/index.js";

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
  // Like a real player: stand ~0.9 m from the target on a free side, facing it.
  const face = (x, z) => {
    const p = sim.physics.playerState();
    sim.input.yaw = Math.atan2(x - p.x, z - p.z);
  };
  const approach = (x, z, dist = 0.9) => {
    for (const ang of [0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4]) {
      const px = x + Math.sin(ang) * dist;
      const pz = z + Math.cos(ang) * dist;
      if (sim.life.walls(px, pz, x, z) === 0 && !isBlocked(sim.nav, px, pz)) {
        teleport(px, pz);
        face(x, z);
        return;
      }
    }
    throw new Error(`no free spot next to ${x}, ${z}`);
  };
  const nextTo = (id) => {
    const a = agent(id);
    approach(a.x, a.z);
  };
  const toItem = (id) => {
    const p = sim.life.itemPos(sim.life.items.get(id));
    try {
      approach(p[0], p[2], 0.7);
    } catch {
      approach(p[0], p[2], 1.05); // on a table: stand at its edge
    }
  };
  return { sim, until, teleport, agent, nextTo, approach, toItem, face, heard, life: sim.life };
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
  const { until, life, agent, toItem, nextTo } = await newDay();
  until(7.08);
  toItem("coffee");
  life.act({ verb: "pickup", target: "coffee" });
  assert.equal(life.player.hand, "coffee");
  until(7.4);
  assert.notEqual(agent("driver-song").mode, "hidden", "Mr. Song is at the bus door");
  nextTo("driver-song");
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
  const { until, life, agent, nextTo, toItem } = await newDay();
  until(10.4);
  const env = life.items.get("envelope");
  assert.equal(env.holder, null, "envelope lies under the lamp");
  toItem("envelope");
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
  const { until, teleport, face, life, nextTo } = await newDay();
  until(9.3);
  teleport(CAFE_COUNTER.serve[0], CAFE_COUNTER.serve[1]);
  face(CAFE_COUNTER.at[0], CAFE_COUNTER.at[1]);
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
  const { until, life, nextTo, toItem } = await newDay();
  until(13.5);
  const keys = life.items.get("keys");
  assert.equal(keys.holder, null, "keys under the café chair");
  toItem("keys");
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
  nextTo("painter-lin");
  life.act({ verb: "push", target: "painter-lin" });
  until(9.55);
  nextTo("painter-lin");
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
  teleport(16.6, -12.6); // by the café, within earshot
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

// ---- reality rules (docs/world-modules.md §3.5) ----------------------------------------------------

test("R-手够得着: no picking things up from 2 m away, facing away, or through a wall", async () => {
  const { until, teleport, face, life } = await newDay();
  until(7.08);
  const p = life.itemPos(life.items.get("coffee"));
  teleport(p[0] - 2.0, p[2]);
  face(p[0], p[2]);
  life.act({ verb: "pickup", target: "coffee" });
  assert.equal(life.player.hand, null, "2 m is too far");
  teleport(p[0] - 0.8, p[2]);
  face(p[0] - 5, p[2]);
  life.act({ verb: "pickup", target: "coffee" });
  assert.equal(life.player.hand, null, "facing away");
  face(p[0], p[2]);
  life.act({ verb: "pickup", target: "coffee" });
  assert.equal(life.player.hand, "coffee");
});

test("R-交易在柜台: Milo only sells at the counter, while she's minding it", async () => {
  const { until, teleport, face, life } = await newDay();
  until(9.3);
  teleport(14.0, -7.2); // next to Milo, but not at the counter
  face(14.3, -9.2);
  life.act({ verb: "croissant" });
  assert.equal(life.player.hand, null);
  teleport(CAFE_COUNTER.serve[0], CAFE_COUNTER.serve[1]);
  face(CAFE_COUNTER.at[0], CAFE_COUNTER.at[1]);
  life.act({ verb: "croissant" });
  assert.ok(life.player.hand);
});

test("R-听得见: you don't learn what's said behind a wall", async () => {
  const { until, teleport, life } = await newDay();
  until(9.4);
  // Zip announces the blue envelope at the postbox at 09:30; stand inside house C, ~12 m away
  teleport(0.4, 15.5);
  until(9.6);
  assert.ok(!life.player.topics.has("blue-letter"));
  const b = await newDay();
  b.until(9.4);
  b.teleport(-1.2, 4.0); // on the street, 2.3 m away
  b.until(9.6);
  assert.ok(b.life.player.topics.has("blue-letter"));
});

test("R-有起因: Exact only finds the keys if they're by his café table", async () => {
  const { until, life, toItem, teleport } = await newDay();
  until(13.5);
  toItem("keys");
  life.act({ verb: "pickup", target: "keys" });
  teleport(-10, -6);
  life.act({ verb: "drop", yaw: 0, pitch: 0 }); // drop them far away in the park
  until(18.2);
  assert.equal(life.items.get("keys").holder, null, "nobody magically picked them up");
  assert.equal(life.board.keyNotice, false);
});

test("R-上下车: Exact boards the 08:20 at the stop and steps off the 17:20", async () => {
  const { until, agent } = await newDay();
  until(8.0);
  assert.notEqual(agent("exact").mode, "hidden", "waiting at the stop");
  until(8.6);
  const e = agent("exact");
  assert.equal(e.mode, "hidden");
  assert.equal(e.onBus, true);
  until(17.45);
  const back = agent("exact");
  assert.equal(back.onBus, false, "off the bus");
  assert.notEqual(back.mode, "hidden");
});

test("R-睡觉: residents sleep at home where you can see them", async () => {
  const { until, agent, life } = await newDay();
  until(23.7);
  const g = agent("gloomy");
  assert.equal(g.goal.activity, "sleep");
  assert.equal(g.mode, "sit");
  assert.equal(life.houseLights().A.down, 0, "lights out");
});

test("R-会理人: talking stops them; walking away ends the conversation", async () => {
  const { until, life, nextTo, agent, teleport } = await newDay();
  until(7.55);
  const z = agent("courier-zip");
  assert.equal(z.mode, "walk", "Zip is on his way to the postbox");
  nextTo("courier-zip");
  life.act({ verb: "talk", target: "courier-zip" });
  const x0 = z.x;
  until(7.6);
  assert.ok(Math.abs(z.x - x0) < 0.05, "he stopped to talk");
  teleport(z.x + 6, z.z + 6);
  until(7.65);
  assert.equal(z.talking, false);
});

test("R-社会常识: walk into Milo's home in the evening and she notices", async () => {
  const { until, teleport, heard } = await newDay();
  until(19.6);
  teleport(9.4, 14.6); // inside house D
  until(19.7);
  const said = heard.filter((e) => e.agent === "barista-milo").map((e) => e.key);
  assert.ok(said.includes("visitor:barista-milo"), `got ${said.join(", ")}`);
});

test("residents never end up inside scenery over a whole day", async () => {
  const { sim } = await newDay();
  const { colliders } = collectWorldGeometry({ homeDoorOpen: true }, 0);
  const solid = colliders.filter((c) => !c.id && (c.yMax ?? 10) > 0.4 && (c.yMin ?? 0) < 1.2);
  // Seats sit inside their benches by design; getting on/off one is fine.
  const seats = [...Object.values(PLACES).filter((p) => p.sit).map((p) => p.at), ...Object.values(PLACES).filter((p) => p.table).map((p) => p.table)];
  const nearSeat = (x, z) => seats.some((s) => Math.hypot(s[0] - x, s[1] - z) < 0.9);
  const inside = (x, z, y) => solid.some((c) => x > c.x0 + 0.05 && x < c.x1 - 0.05 && z > c.z0 + 0.05 && z < c.z1 - 0.05 && y + 0.3 < (c.yMax ?? 10) && y + 1.6 > (c.yMin ?? 0));
  const bad = new Set();
  while (sim.hour() < 23.9) {
    sim.step();
    if (sim.tick % 30) continue;
    sim.life.snapshot();
    for (const a of sim.life.agents.values()) {
      if (a.mode === "hidden" || a.mode === "sit" || nearSeat(a.x, a.z)) continue;
      if (inside(a.x, a.z, a.y)) bad.add(`${a.id}@${sim.hour().toFixed(2)} (${a.x.toFixed(1)}, ${a.z.toFixed(1)})`);
    }
  }
  assert.deepEqual([...bad].slice(0, 8), []);
});
