// P3 play: the bed (turn the page), keepsakes and what they unlock (bus loops, doodles, the
// harmonica), water balloons (fill at the park tap, splash, some people throw back).

import { BUS, KEEPSAKES, REACH, WATER_TAP } from "../town.js";
import { BUS_DOOR } from "./agents.js";

const BED = { at: [-7.9, -9.25], use: [-7.9, -8.3] };
const FIGHTERS = new Set(["sunny", "cool", "drama", "painter-lin"]);

export function installPlay(L, keepsakes = []) {
  const { sim } = L;
  L.keepsakes = new Set(keepsakes);
  L.graffiti = []; // [{ x, y, z, nx, nz, seed }]
  L.pageTurnRequested = false;
  L.player.wetUntil = 0;
  L.player.riding = null;

  // Remembered across days: the postcard keeps the blue-envelope story in your head.
  if (L.keepsakes.has("postcard")) L.player.topics.add("blue-letter");

  L.award = (id) => {
    if (L.keepsakes.has(id)) return;
    L.keepsakes.add(id);
    const k = KEEPSAKES[id];
    L.events.push({ type: "keepsake", id });
    if (k?.from) L.say(k.from, `keepsake:${id}`, { range: 12 });
  };

  // ---- bed -------------------------------------------------------------------------------------
  L.sleepInBed = () => {
    const p = L.playerPos();
    if (Math.hypot(p.x - BED.use[0], p.z - BED.use[1]) > 1.6) return L.fail("tooFar");
    L.pageTurnRequested = true;
  };

  // ---- the bus pass: ride a loop (an hour) ------------------------------------------------------
  L.rideBus = () => {
    if (!L.keepsakes.has("pass")) return L.fail("noPass");
    if (!L.bus.stopped) return L.fail("noBus");
    const p = L.playerPos();
    if (Math.hypot(p.x - BUS_DOOR[0], p.z - BUS_DOOR[1]) > 2.2) return L.fail("tooFar");
    L.player.riding = { run: L.bus.run };
    L.player.seated = null;
    L.physics.teleportPlayer(36, 0.05, BUS.z); // aboard: off the map with the bus
    L.say("driver-song", "songAboard", { range: 12 });
  };
  L.rideTick = () => {
    const r = L.player.riding;
    if (!r) return;
    if (L.bus.stopped && L.bus.run !== r.run) {
      L.player.riding = null;
      L.physics.teleportPlayer(BUS_DOOR[0], 0.05, BUS_DOOR[1] - 0.6);
      L.events.push({ type: "rideOver" });
    }
  };

  // ---- the brush: doodle on the wall in front of you ---------------------------------------------
  L.doodle = (yaw) => {
    if (!L.keepsakes.has("brush")) return L.fail("noBrush");
    const p = L.playerPos();
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    // March forward until we hit a wall cell, within arm's reach.
    for (let d = 0.3; d <= REACH + 0.3; d += 0.05) {
      if (L.walls(p.x, p.z, p.x + fx * d, p.z + fz * d) > 0) {
        const at = d - 0.08;
        L.graffiti.push({ x: p.x + fx * at, y: p.y + 1.3, z: p.z + fz * at, nx: -fx, nz: -fz, seed: L.graffiti.length + 1 });
        if (L.graffiti.length > 24) L.graffiti.shift();
        const lin = L.agent("painter-lin");
        const linSaw = L.canSee(lin, p.x, p.z, { range: 12 });
        if (linSaw) L.say("painter-lin", "linLovesDoodle");
        else L.offence("doodle", p.x, p.z, 1);
        return;
      }
    }
    L.fail("noWall");
  };

  // ---- the harmonica ----------------------------------------------------------------------------
  L.playHarmonica = () => {
    if (!L.keepsakes.has("harmonica")) return L.fail("noHarmonica");
    const p = L.playerPos();
    L.events.push({ type: "sound", name: "harmonica", at: [p.x, p.z] });
    const late = L.hour() >= 22;
    for (const a of L.agents.values()) {
      if (a.mode === "hidden" || !L.canHear(p.x, p.z, a.x, a.z, 12)) continue;
      if (a.goal?.activity === "sleep") {
        L.say(a.id, "wokenUp");
        continue;
      }
      a.lookAt = "player";
      a.lookUntil = sim.tick + 300;
      L.emote(a.id, "♪", 240);
    }
    if (late) L.offence("noise", p.x, p.z, 1, { noise: 14 });
    // The duck likes it too: it swims to the nearest bank.
    if (Math.hypot(L.duck.x - p.x, L.duck.z - p.z) < 14 && L.duck.mode === "swim") L.duck.listenUntil = L.hour() + 0.1;
  };

  // ---- water balloons -----------------------------------------------------------------------------
  L.fillBalloon = () => {
    const p = L.playerPos();
    if (Math.hypot(p.x - WATER_TAP.at[0], p.z - WATER_TAP.at[1]) > REACH + 0.3) return L.fail("tooFar");
    if (L.player.hand) return L.fail("handsFull");
    L.spawnItem(L.newItemId("waterBalloon"), "waterBalloon", { holder: "player" });
  };

  // Balloons burst when they hit someone or land; fighters throw one back at you.
  L.balloonTick = () => {
    for (const it of [...L.items.values()]) {
      if (it.kind !== "waterBalloon" || it.holder !== null) continue;
      const pos = L.physics.bodyPosition(it.id);
      const vel = L.physics.bodyVelocity(it.id);
      if (!pos) continue;
      const speed = Math.hypot(vel[0], vel[1], vel[2]);
      const p = L.playerPos();
      // Thrown at you?
      if (it.thrownBy && it.thrownBy !== "player" && Math.hypot(pos[0] - p.x, pos[2] - p.z) < 0.45 && pos[1] > p.y && pos[1] < p.y + 1.9) {
        L.player.wetUntil = L.hour() + 0.5;
        L.events.push({ type: "soaked" });
        burst(it, pos);
        continue;
      }
      // It squashes on whatever it hits (a soft body): squashed flat enough, it pops.
      const ext = L.physics.softExtents?.(it.id);
      if (it.flew && ext && ext[4] < Math.max(ext[3], ext[5]) * 0.8) {
        burst(it, pos);
        continue;
      }
      if (pos[1] < 0.25 && speed < 1.5 && it.flew) burst(it, pos);
      if (speed > 3) it.flew = true;
    }
  };
  function burst(it, pos) {
    L.events.push({ type: "splash", at: [pos[0], pos[1], pos[2]] });
    L.flying.delete(it.id);
    L.consume(it);
  }
  L.burstBalloon = burst;

  L.retaliate = (a) => {
    if (!FIGHTERS.has(a.id) || sim.tick < (a.nextThrow || 0)) return false;
    a.nextThrow = sim.tick + 240;
    const p = L.playerPos();
    const dx = p.x - a.x;
    const dz = p.z - a.z;
    const d = Math.hypot(dx, dz) || 1;
    const speed = Math.min(11, 4 + d * 0.9);
    const t = d / speed;
    const vy = (p.y + 1.2 - (a.y + 1.5)) / t + 0.5 * 9.8 * t; // ballistic arc onto your chest
    const b = L.spawnItem(L.newItemId("waterBalloon"), "waterBalloon", {
      at: [a.x + (dx / d) * 0.5, a.y + 1.5, a.z + (dz / d) * 0.5],
      vel: [(dx / d) * speed, vy, (dz / d) * speed],
    });
    b.thrownBy = a.id;
    L.say(a.id, "throwBack");
    return true;
  };

  L.playSnapshot = () => ({
    keepsakes: [...L.keepsakes],
    graffiti: L.graffiti,
    wet: L.hour() < L.player.wetUntil,
    riding: Boolean(L.player.riding),
  });
}
