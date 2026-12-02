// The action bar: everything you can do right now, given what you're looking at and holding.
// Desktop shows key caps; on phones the same entries are the buttons you tap (hold for throw).

import { itemName } from "../items-view.js";

// -> [{ id, key, label, hold? }] in display order.
export function availableActions({ focus, hand, seated, copy, lang, keepsakes = [] }) {
  const a = copy.actions;
  const out = [];
  if (seated) out.push({ id: "stand", key: "Space", label: a.stand });
  if (focus) {
    if (focus.kind === "agent") {
      out.push({ id: "interact", key: "E", label: `${a.talk} · ${focus.name}` });
      if (hand) out.push({ id: "give", key: "G", label: a.give(itemName(hand.kind, lang)) });
      out.push({ id: "push", key: "R", label: a.push });
    } else if (focus.kind === "seat") {
      if (!seated) out.push({ id: "interact", key: "E", label: focus.label[lang] || focus.label.zh });
    } else {
      out.push({ id: "interact", key: "E", label: focus.label[lang] || focus.label.zh });
    }
  }
  if (hand && !seated) {
    out.push({ id: "drop", key: "Q", label: a.drop });
    out.push({ id: "throw", key: "F", label: a.throw, hold: true });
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
          btn.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            e.stopPropagation();
            btn.classList.add("charging");
            onAction("throwStart");
          });
          for (const ev of ["pointerup", "pointercancel", "pointerleave"]) {
            btn.addEventListener(ev, () => {
              if (!btn.classList.contains("charging")) return;
              btn.classList.remove("charging");
              onAction("throwEnd");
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
