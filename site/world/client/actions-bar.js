// The action bar: everything you can do right now, given what you're looking at and holding.
// Desktop shows key caps; on phones the same entries are the buttons you tap (hold for throw).

import { itemName } from "../items-view.js";
import { REACH, TALK_REACH } from "../sim/town.js";

// -> [{ id, key, label, hold? }] in display order.
export function availableActions({ focus, hand, seated, copy, lang, keepsakes = [], collar = null, touch = false, bike = null, cart = null }) {
  const a = copy.actions;
  const out = [];
  // On a bike: pedal/steer with the usual movement keys; E gets off.
  if (bike) return [{ id: "getOff", key: "E", label: a.getOff }];
  // Pushing the cart: E lets go (and nothing else claims E meanwhile).
  if (cart) return [{ id: "letGo", key: "E", label: a.letGo }];
  if (seated) out.push({ id: "stand", key: "Space", label: a.stand });
  if (focus) {
    if (focus.kind === "agent") {
      // Someone on the floor isn't chatting.
      if (!focus.down) out.push({ id: "interact", key: "E", label: `${a.talk} · ${focus.name}` });
      // Only what reaches from here (sim/life/combat.js: collar REACH, shove +0.2, kick +0.35).
      const d = focus.dist ?? 0;
      if (hand && d <= TALK_REACH + 0.2) out.push({ id: "give", key: "G", label: a.give(itemName(hand.kind, lang)) });
      // (Phones keep one fixed shove/kick button below instead, so nothing jumps about.)
      if (!touch && d <= REACH + 0.2) out.push({ id: "shove", key: copy.keys.lmb, label: a.push });
      if (!touch && d <= REACH + 0.35) out.push({ id: "kick", key: copy.keys.lmbHold, label: a.kick, hold: "attack" });
      if (!hand && d <= REACH) out.push({ id: "collar", key: "C", label: a.collar });
    } else if (focus.kind === "seat") {
      if (!seated) out.push({ id: "interact", key: "E", label: focus.label[lang] || focus.label.zh });
    } else {
      out.push({ id: "interact", key: "E", label: focus.label[lang] || focus.label.zh });
    }
  }
  if (hand && !seated) {
    out.push({ id: "drop", key: "Q", label: a.drop });
    out.push({ id: "throw", key: "F", label: a.throw, hold: "throw" });
  }
  if (collar) {
    // You have someone by the collar: let go or throw (nothing else competes).
    return [
      { id: "collar", key: "C", label: a.letGoPerson },
      { id: "throwPerson", key: "F", label: a.throwPerson },
    ];
  }
  if (touch && !seated) {
    // Phones: a fight button that's always there (tap: shove, hold: kick), like a pad's attack button.
    out.push({ id: "strike", key: "", label: a.strike, hold: "strike" });
    out.push({ id: "block", key: copy.keys.rmb, label: a.block, hold: "block" });
  }
  // Keepsake abilities are always at hand once you have them.
  if (!seated && keepsakes.includes("brush")) out.push({ id: "doodle", key: "B", label: a.doodle });
  if (keepsakes.includes("harmonica")) out.push({ id: "harmonica", key: "H", label: a.harmonica });
  return out;
}

export function createActionBar({ el, isTouch, onAction }) {
  let key = "";
  return {
    render(actions) {
      const k = JSON.stringify(actions.map((x) => [x.id, x.label]));
      if (k === key) return;
      key = k;
      el.textContent = "";
      el.hidden = actions.length === 0;
      for (const act of actions) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `action${act.id === "interact" ? " primary" : ""}`;
        if (!isTouch) {
          const cap = document.createElement("span");
          cap.className = "action-key";
          cap.textContent = act.key;
          btn.appendChild(cap);
        }
        const label = document.createElement("span");
        label.textContent = act.label;
        btn.appendChild(label);
        if (act.hold) {
          // Hold-to-charge buttons: throw / kick (attack) / block.
          btn.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            e.stopPropagation();
            btn.classList.add("charging");
            onAction(act.hold === "strike" ? "attackStart" : `${act.hold}Start`);
          });
          for (const ev of ["pointerup", "pointercancel", "pointerleave"]) {
            btn.addEventListener(ev, () => {
              if (!btn.classList.contains("charging")) return;
              btn.classList.remove("charging");
              onAction(act.hold === "attack" ? "kickEnd" : act.hold === "strike" ? "attackEnd" : `${act.hold}End`);
            });
          }
        } else {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            onAction(act.id);
          });
        }
        el.appendChild(btn);
      }
    },
  };
}
