// In-world HUD for town life: speech bubbles and head symbols that follow residents, the coin
// badge, and the hand + 3 pockets bar. Minimal on purpose (docs/town-life-design.md §12).

import { itemName } from "./items-view.js";
import { NPC_BY_ID } from "./npcs.js";

const BUBBLE_MS = 5200;
const BUBBLE_RANGE = 16; // m: beyond hearing you still see "…"
const EMOTE_RANGE = 28;

export function createHud({ bubblesEl, coinEl, handLabelEl, pocketsEl, toastEl, troubleEl, onPocket }) {
  const bubbles = new Map(); // agentId -> { el, text, until }
  const emotes = new Map(); // agentId -> el
  let lastCoins = null;
  let pocketKey = "";

  function project(viewProj, p, width, height) {
    const m = viewProj;
    const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
    const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    if (w < 0.1) return null;
    return [((x / w) * 0.5 + 0.5) * width, (0.5 - (y / w) * 0.5) * height, w];
  }

  function bubbleEl(id) {
    let b = bubbles.get(id);
    if (!b) {
      const el = document.createElement("div");
      el.className = "bubble";
      el.hidden = true;
      bubblesEl.appendChild(el);
      b = { el, text: "", until: 0 };
      bubbles.set(id, b);
    }
    return b;
  }

  let toastTimer = 0;
  let troubleKey = "";
  return {
    // Trouble: 1–3 whistles while it lasts, shaking while Gu is chasing you.
    trouble(level, chased, label) {
      if (!troubleEl) return;
      const k = `${level}:${chased}:${label}`;
      if (k === troubleKey) return;
      const prev = Number(troubleKey.split(":")[0]) || 0;
      troubleKey = k;
      troubleEl.hidden = level === 0;
      // The diamonds say how bad; the words say what it means (the first time it goes up, the
      // explanation also shows as a toast).
      troubleEl.textContent = `${"◆".repeat(level)} ${label}`;
      if (level > prev) this.toast(label, 3500);
      troubleEl.title = label;
      troubleEl.setAttribute("aria-label", label);
      troubleEl.classList.toggle("chased", chased);
    },
    // A short line at the bottom when an action can't be done (and why).
    toast(text, ms = 1800) {
      if (!toastEl) return;
      toastEl.textContent = text;
      toastEl.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toastEl.hidden = true;
      }, ms);
    },

    // events: from snapshots (bubble / reply / emote ...)
    push(events, lang, now) {
      for (const e of events) {
        if (e.type !== "bubble") continue;
        const b = bubbleEl(e.agent);
        // You can see someone talking further away than you can make out the words.
        b.zh = e.audible === false ? "……" : e.zh;
        b.en = e.audible === false ? "…" : e.en;
        b.text = lang === "en" ? b.en : b.zh;
        b.until = now + BUBBLE_MS;
        b.el.textContent = b.text;
      }
    },

    update({ agents, camera, width, height, lang, now, player, coins, hand, pockets }) {
      const vp = camera.viewProj;
      const byId = new Map(agents.map((a) => [a.id, a]));
      for (const [id, b] of bubbles) {
        const a = byId.get(id);
        const npc = NPC_BY_ID.get(id);
        const alive = now < b.until && a && a.mode !== "hidden";
        if (!alive) {
          b.el.hidden = true;
          continue;
        }
        const dist = Math.hypot(a.x - player.x, a.z - player.z);
        const head = [a.x, a.y + (npc ? npc.fig.leg + npc.fig.torso + npc.fig.headR * 2.6 : 2.0) + (a.mode === "sit" ? -0.45 : 0), a.z];
        const p = dist < BUBBLE_RANGE ? project(vp, head, width, height) : null;
        if (!p || p[0] < -80 || p[0] > width + 80 || p[1] < -40 || p[1] > height + 40) {
          b.el.hidden = true;
          continue;
        }
        const t = lang === "en" ? b.en : b.zh;
        if (t && b.el.textContent !== t) b.el.textContent = t;
        b.el.hidden = false;
        b.el.style.transform = `translate(${Math.round(p[0])}px, ${Math.round(p[1])}px) translate(-50%, -100%)`;
        b.el.style.opacity = String(Math.min(1, (b.until - now) / 600));
      }
      for (const a of agents) {
        let el = emotes.get(a.id);
        const show = a.emote && a.mode !== "hidden" && !(bubbles.get(a.id) && now < bubbles.get(a.id).until);
        if (!show) {
          if (el) el.hidden = true;
          continue;
        }
        const dist = Math.hypot(a.x - player.x, a.z - player.z);
        const npc = NPC_BY_ID.get(a.id);
        const head = [a.x, a.y + (npc ? npc.fig.leg + npc.fig.torso + npc.fig.headR * 2.6 : 2.0) + (a.mode === "sit" ? -0.45 : 0), a.z];
        const p = dist < EMOTE_RANGE ? project(vp, head, width, height) : null;
        if (!el) {
          el = document.createElement("div");
          el.className = "emote";
          bubblesEl.appendChild(el);
          emotes.set(a.id, el);
        }
        if (!p) {
          el.hidden = true;
          continue;
        }
        el.hidden = false;
        if (el.textContent !== a.emote) el.textContent = a.emote;
        const scale = Math.max(0.55, Math.min(1.2, 8 / p[2]));
        el.style.transform = `translate(${Math.round(p[0])}px, ${Math.round(p[1])}px) translate(-50%, -100%) scale(${scale.toFixed(2)})`;
      }

      // Coins: only once you have some; bump when they change.
      if (coins !== lastCoins) {
        coinEl.hidden = coins === undefined || coins === null;
        coinEl.textContent = `● ${coins}`;
        if (lastCoins !== null && coins > lastCoins) {
          coinEl.classList.remove("bump");
          void coinEl.offsetWidth;
          coinEl.classList.add("bump");
        }
        lastCoins = coins;
      }

      // Hand + pockets
      handLabelEl.hidden = !hand;
      if (hand) {
        const t = (lang === "en" ? "In hand: " : "手上：") + itemName(hand.kind, lang);
        if (handLabelEl.textContent !== t) handLabelEl.textContent = t;
      }
      const key = JSON.stringify([lang, pockets.map((p) => p?.kind || "")]);
      if (key !== pocketKey) {
        pocketKey = key;
        pocketsEl.textContent = "";
        pockets.forEach((p, i) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "pocket";
          btn.textContent = p ? itemName(p.kind, lang) : "·";
          btn.title = lang === "en" ? `Pocket ${i + 1} (key ${i + 1}): swap with hand` : `口袋 ${i + 1}（按 ${i + 1}）：和手上的交换`;
          btn.setAttribute("aria-label", btn.title);
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            onPocket(i);
          });
          pocketsEl.appendChild(btn);
        });
      }
      pocketsEl.hidden = !hand && pockets.every((p) => !p);
    },
  };
}
