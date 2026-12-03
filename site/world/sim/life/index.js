// Town life: composes the modules into one object the simulation core steps.
//   context     shared state, speaking (with hearing)        perception  sight & hearing
//   items       where every item is                           agents      bodies, schedules, bus riding
//   bus         Route 7 + Mr. Song                            duck        the pond duck
//   story       baseline beats + chains A–D                   social      reactions to you & to things
//   actions     the player's verbs, checked against the reality rules (docs/world-modules.md §3.5)

import { createContext } from "./context.js";
import { installPerception } from "./perception.js";
import { installItems } from "./items.js";
import { installAgents } from "./agents.js";
import { installBus } from "./bus.js";
import { installDuck } from "./duck.js";
import { installStory } from "./story.js";
import { installSocial } from "./social.js";
import { installActions } from "./actions.js";
import { installTrouble } from "./trouble.js";
import { installPlay } from "./play.js";
import { installBodies } from "../body/manager.js";
import { installPlayerBody } from "./player-body.js";
import { installHands } from "./hands.js";
import { installCombat } from "./combat.js";
import { installBreakables } from "./breakables.js";
import { installSoft } from "./soft.js";
import { installWater } from "./water.js";
import { installVehicles } from "./vehicles.js";

export function createLife(sim, nav, physics, { customs = [], keepsakes = [] } = {}) {
  const L = createContext(sim, nav, physics);
  L.customs = customs;
  L.flying = new Map();
  installPerception(L);
  installAgents(L);
  installItems(L);
  installBus(L);
  installDuck(L);
  installStory(L);
  installSocial(L);
  installActions(L);
  installTrouble(L);
  installPlay(L, keepsakes);
  installBodies(L);
  installPlayerBody(L);
  installHands(L);
  installCombat(L);
  installBreakables(L);
  installSoft(L);
  installWater(L);
  installVehicles(L);

  // 10 Hz: decisions.
  L.think = () => {
    L.vehiclesThink(); // where the parked bikes, carts and boxes are (residents walk round them)
    L.runSchedules();
    L.timedBeats();
    L.storyFeedDuck();
    L.agentsBusTick();
    L.songTick();
    L.socialThink();
    L.ownersReclaim();
    L.troubleThink();
    L.rideTick();
    L.bodiesThink();
    L.combatThink();
    for (const a of L.agents.values()) {
      if (a.goal?.activity === "sleep" && a.mode === "sit" && !a.emote) L.emote(a.id, "💤", 600);
      if (a.emote && sim.tick > a.emoteUntil) a.emote = null;
      if (a.lookAt && sim.tick > a.lookUntil) a.lookAt = null;
    }
  };

  // 60 Hz: motion.
  L.step = (dt) => {
    L.bus = L.busAt(L.hour());
    L.stepAgents(dt);
    L.bodiesStep(dt);
    L.playerBodyStep(dt);
    L.handsStep(dt);
    L.combatStep(dt);
    L.bumpStep();
    L.breakablesStep();
    L.stepDuck(dt);
    L.checkHits();
    L.balloonTick();
    L.softStep(dt);
    L.waterStep(dt);
    L.vehiclesStep(dt);
  };

  L.movers = () => L.agentMovers();

  L.snapshot = () => {
    const events = L.events;
    L.events = [];
    return {
      agents: [...L.agents.values()].map(L.agentSnapshot),
      items: [...L.items.values()].map((it) => ({ id: it.id, kind: it.kind, holder: it.holder, marker: it.marker })),
      events,
      duck: L.duckSnapshot(),
      bus: L.bus,
      board: { ...L.board },
      flags: { ...L.flags },
      cafeOpen: L.hour() >= 6.85 && L.hour() < L.cafeClose,
      world: { homeDoorOpen: sim.state.homeDoorOpen, sculptureAngle: sim.state.sculptureAngle },
      houses: L.houseLights(),
      trouble: L.troubleSnapshot(),
      play: L.playSnapshot(),
      vehicles: L.vehiclesSnapshot(),
      soft: {
        ...L.softSnapshot(),
        // Balloons' squash: centre + half-extents, for the ones that exist as bodies.
        balls: Object.fromEntries([...L.items.values()].filter((it) => physics.isSoft(it.id)).map((it) => [it.id, physics.softExtents(it.id).map((x) => Math.round(x * 1000) / 1000)])),
      },
      player: {
        hand: L.player.hand ? { id: L.player.hand, kind: L.items.get(L.player.hand)?.kind, cls: L.player.grip?.cls || "light" } : null,
        pockets: L.player.pockets.map((id) => (id ? { id, kind: L.items.get(id)?.kind } : null)),
        topics: [...L.player.topics],
        coins: L.player.coins,
        talkingTo: L.player.talkingTo,
        face: L.player.face || null,
        body: L.playerBodySnapshot(),
        blocking: L.player.blocking,
        wading: L.player.wading,
        bike: L.player.bike?.id || null,
        cart: L.player.cart,
        collar: L.player.collar?.id || null,
        seated: L.player.seated ? { id: L.player.seated.id, yaw: L.player.seated.seat.yaw } : null,
      },
    };
  };

  return L;
}
