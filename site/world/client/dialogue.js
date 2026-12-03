// The dialogue panel. Two kinds:
//  - reading something (noticeboard, timetable): pages of fixed lines;
//  - talking to a resident: what they just said (from the simulation), plus what you can say
//    (today's topics) and do (give what's in your hand, shove). Walking away ends it.

import { NPC_BY_ID } from "../npcs.js";
import { TOPICS } from "../sim/lines.js";
import { itemName } from "../items-view.js";

export function createDialogue({ el, speakerEl, stepEl, textEl, optionsEl, nextBtn, act, getLife, getCopy, getLang, onClose = () => {} }) {
  let current = null; // { kind: "read", speaker, lines, index } | { kind: "talk", agentId, text, opened }

  function render() {
    if (!current) {
      el.hidden = true;
      optionsEl.textContent = "";
      return;
    }
    const c = getCopy();
    const lang = getLang();
    optionsEl.textContent = "";
    if (current.kind === "read") {
      const line = current.lines[current.index];
      speakerEl.textContent = current.speaker[lang] || current.speaker.zh;
      stepEl.textContent = current.lines.length > 1 ? `${current.index + 1} / ${current.lines.length}` : "";
      textEl.textContent = line[lang] || line.zh;
      nextBtn.textContent = `${current.index >= current.lines.length - 1 ? c.close : c.next}${keyHint()}`;
      // Extra button (e.g. the shelf's "clear"): needs a second click to confirm.
      if (current.extra) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "dialogue-option";
        btn.textContent = current.armed ? current.extra.confirm : current.extra.label;
        btn.addEventListener("click", () => {
          if (!current.armed) {
            current.armed = true;
            render();
            return;
          }
          current.extra.run();
          close();
        });
        optionsEl.appendChild(btn);
      }
      el.hidden = false;
      return;
    }
    const npc = NPC_BY_ID.get(current.agentId);
    speakerEl.textContent = npc?.dialogue?.speaker?.[lang] || npc?.character?.name?.[lang] || current.agentId;
    stepEl.textContent = "";
    textEl.textContent = current.text ? current.text[lang] || current.text.zh : "…";
    const option = (label, cls, fn) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `dialogue-option ${cls}`;
      // Numbered: 1–9 on the keyboard pick them.
      const n = optionsEl.children.length + 1;
      btn.textContent = n <= 9 ? `${n}. ${label}` : label;
      btn.addEventListener("click", fn);
      optionsEl.appendChild(btn);
    };
    const lp = getLife()?.player;
    if (!chatted.has(current.agentId)) option(c.chatMore, "", () => act({ verb: "chat", target: current.agentId }));
    // Anything you carry (hand or pockets) can be handed over from here.
    for (const it of [lp?.hand, ...(lp?.pockets || [])].filter(Boolean)) {
      option(c.actions.give(itemName(it.kind, lang)), "give", () => act({ verb: "give", target: current.agentId, item: it.id }));
    }
    for (const t of lp?.topics || []) {
      const label = TOPICS[t] ? TOPICS[t][lang] || TOPICS[t].zh : t;
      if (said.has(`${current.agentId}:${t}`)) continue; // told them already today
      const who = current.agentId;
      option(c.say + label, "", () => {
        said.add(`${who}:${t}`);
        act({ verb: "say", target: who, topic: t });
      });
    }
    nextBtn.textContent = `${c.bye}${keyHint()}`;
    el.hidden = false;
  }

  // `quiet`: closed with Esc (you wanted the mouse back) — otherwise play resumes (onClose).
  // People who've said all they have to say today (no more "chat a bit more").
  const chatted = new Set();
  const said = new Set(); // "agent:topic" told today

  // Desktop: the button also answers to E.
  const keyHint = () => (window.matchMedia?.("(pointer: coarse)")?.matches ? "" : " (E)");

  function close(quiet = false) {
    if (current?.kind === "talk") act({ verb: "endTalk" });
    const was = Boolean(current);
    current = null;
    render();
    if (was && quiet !== true) onClose();
  }

  nextBtn.addEventListener("click", () => api.advance());

  const api = {
    get open() {
      return Boolean(current);
    },
    get talkingTo() {
      return current?.kind === "talk" ? current.agentId : null;
    },
    read(speaker, lines, extra = null) {
      current = { kind: "read", speaker, lines, index: 0, extra, armed: false };
      render();
    },
    talk(agentId) {
      current = { kind: "talk", agentId, text: null, opened: false };
      act({ verb: "talk", target: agentId });
      render();
    },
    advance() {
      if (current?.kind === "read" && current.index < current.lines.length - 1) {
        current.index += 1;
        render();
      } else close();
    },
    close,
    newDay: () => {
      chatted.clear();
      said.clear();
    },
    // Keyboard: the n-th option (1-based).
    choose(n) {
      const btn = optionsEl.querySelectorAll("button")[n - 1];
      if (btn) btn.click();
    },
    rerender: render,
    // Simulation events: what the person you're talking to says lands here.
    onEvents(events) {
      if (current?.kind !== "talk") return;
      let changed = false;
      for (const e of events) {
        if (e.agent === current.agentId && (e.type === "reply" || e.type === "bubble")) {
          current.text = { zh: e.zh, en: e.en };
          if (e.key === "chatDone") chatted.add(current.agentId);
          changed = true;
        }
      }
      if (changed) render();
    },
    // The simulation ends conversations when you walk away (or they leave).
    sync(life) {
      if (current?.kind !== "talk" || !life) return;
      const engaged = life.player.talkingTo === current.agentId;
      if (engaged) current.opened = true;
      else if (current.opened) {
        current = null;
        render();
      }
    },
  };
  return api;
}
