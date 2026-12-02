// Route 7: timetable position (in :20, out :34, with per-run delays/cancellations from busPlan),
// and Mr. Song, who drives it — he steps out of the door at stops and gets back in before it
// leaves (R-上下车); at lunch (and, after chain A, at dinner) he walks to the café.

import { BUS } from "../town.js";
import { BUS_DOOR, DRIVER_SPOT } from "./agents.js";

export function installBus(L) {
  L.busAt = (hour) => {
    for (let run = BUS.firstHour; run <= BUS.lastHour; run++) {
      const plan = L.busPlan[run] || {};
      if (plan.cancel) continue;
      const stopAt = run + (BUS.arrive + (plan.arriveDelay || 0)) / 60;
      const leaveAt = run + (BUS.depart + (plan.departDelay || 0)) / 60;
      const inAt = stopAt - BUS.approach / 60;
      const outAt = leaveAt + BUS.approach / 60;
      if (hour < inAt || hour > outAt) continue;
      if (hour < stopAt) {
        const k = (hour - inAt) / (stopAt - inAt);
        const e = 1 - (1 - k) * (1 - k);
        return { x: -40 + (BUS.stopX + 40) * e, visible: true, stopped: false, run, leaveAt };
      }
      if (hour <= leaveAt) return { x: BUS.stopX, visible: true, stopped: true, run, leaveAt };
      const k = (hour - leaveAt) / (outAt - leaveAt);
      return { x: BUS.stopX + (42 - BUS.stopX) * k * k, visible: true, stopped: false, run, leaveAt };
    }
    return { x: -40, visible: false, stopped: false, run: null, leaveAt: 0 };
  };

  // Delay this run's departure (the driver isn't back yet).
  L.holdBus = (minutes) => {
    const run = L.bus.run;
    if (run === null) return;
    L.busPlan[run] = { ...(L.busPlan[run] || {}), departDelay: (L.busPlan[run]?.departDelay || 0) + minutes };
  };

  L.songTick = () => {
    const song = L.agent("driver-song");
    const bus = L.bus;
    const hour = L.hour();
    const lunch = bus.run === 12 && hour >= 12.36 && hour < 13.4;
    const dinner = L.flags.A && bus.run === 19 && hour >= 19.36 && hour < 20.5;
    const errand = song.goal?.activity === "fetch";
    if (song.talking || song.stumble) return;

    if (!bus.stopped) {
      if (!song.onBus) {
        // Departing: he's at the door (the bus waited for him), so he climbs in.
        song.onBus = true;
        song.mode = "hidden";
        song.path = null;
      }
      return;
    }
    if (song.onBus) {
      song.onBus = false;
      // Steps out of the door, then stands beside it.
      song.x = BUS_DOOR[0];
      song.z = BUS_DOOR[1] + 0.4;
      song.y = 0;
      song.yaw = Math.PI;
      L.goTo(song, { at: DRIVER_SPOT, yaw: Math.PI }, "drive", { place: "door" });
      if ((bus.run === 7 || bus.run === 8 || bus.run === 9) && !L.flags.A) L.once(`songYawn${bus.run}`, () => L.say("driver-song", "songYawn"));
      if (bus.run === 22) {
        const zip = L.agent("courier-zip");
        L.once("songLast", () => L.say("driver-song", zip.goal?.activity === "sleep" && zip.goal?.place === "stopBench" ? "songBlanket" : "songEmptyBench"));
      }
      return;
    }
    // Hold the bus while he's away from the door near departure time (errand, chat, lunch).
    const away = Math.hypot(song.x - DRIVER_SPOT[0], song.z - DRIVER_SPOT[1]) > 1.2;
    if (hour > bus.leaveAt - 0.03 && (away || errand) && !lunch && !dinner) L.holdBus(2);
    if (errand) return;
    if (lunch || dinner) {
      if (song.goal?.place !== "cafeNorth") L.goTo(song, "cafeNorth", "sit");
      return;
    }
    // Back to the door a minute before departure; hold the bus if he's still on his way.
    if (song.goal?.place !== "door") L.goTo(song, { at: DRIVER_SPOT, yaw: Math.PI }, "drive", { place: "door" });
    if (bus.run === 14 && !L.flags.A) {
      if (hour >= 14.33 && hour < 14.67) {
        L.once("songNap", () => L.say("driver-song", "songNap"));
        L.emote("driver-song", "💧", 30);
      }
      if (hour >= 14.67) {
        L.once("honk", () => {
          L.events.push({ type: "sound", name: "longHorn", at: [BUS.stopX, BUS.z] });
          L.say("cool", "coolBrake");
          L.startleDuck(0.2);
        });
      }
    }
  };
}
