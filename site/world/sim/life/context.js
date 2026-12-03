// Shared state for town life plus the two things every module needs: speaking (with hearing
// rules) and head symbols. Modules receive this context and add their own functions to it.

import { LINES } from "../lines.js";
import { SPEECH_RANGE } from "../town.js";

export function createContext(sim, nav, physics) {
  const L = {
    sim,
    nav,
    physics,
    agents: new Map(),
    items: new Map(),
    flags: { A: false, B: false, C: false, D: false },
    events: [], // drained into each snapshot
    fired: new Set(), // once-per-day beats
    player: { hand: null, pockets: [null, null, null], topics: new Set(), coins: 3, /* enough for one coffee */ talkingTo: null, body: { state: "ok", t: 0, kick: [0, 0], knocks: 0, dazedUntil: 0 } },
    board: { painting: null, keyNotice: false },
    houses: {}, // id -> { light: boolean }
    bus: { x: -40, visible: false, stopped: false, run: null },
    busPlan: { 12: { departDelay: 60 }, 13: { cancel: true }, 14: { departDelay: 16 } },
    cafeClose: 19,
    nextId: 1,
  };

  L.agent = (id) => L.agents.get(id);
  L.hour = () => sim.hour();
  L.playerPos = () => physics.playerState();
  L.once = (key, fn) => {
    if (L.fired.has(key)) return false;
    L.fired.add(key);
    fn();
    return true;
  };

  L.emote = (agentId, sym, ticks = 180) => {
    const a = L.agent(agentId);
    if (!a) return;
    a.emote = sym;
    a.emoteUntil = sim.tick + ticks;
  };

  // A resident says a line. The player overhears it (and learns its topic) only if they can hear
  // it: within speaking range, halved per wall in between (perception.js).
  L.say = (agentId, key, { range = SPEECH_RANGE } = {}) => {
    if (!L.canHear) return;
    const line = LINES[key];
    if (!line) return;
    const a = L.agent(agentId);
    if (!a || a.mode === "hidden") return;
    const p = L.playerPos();
    const audible = L.canHear(a.x, a.z, p.x, p.z, range);
    L.events.push({ type: "bubble", agent: agentId, zh: line.zh, en: line.en, audible, key });
    if (audible && line.topic) L.player.topics.add(line.topic);
    if (line.emote) L.emote(agentId, line.emote);
  };

  return L;
}
