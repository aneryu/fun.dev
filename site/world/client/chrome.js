// Page chrome around the world: the start/help card, language toggle, full screen (+ landscape
// lock on phones), the "turn sideways" hint, and the zone / clock badges.

import { copyFor } from "./copy.js";
import { detectLocale } from "../../locale.js";

export function createChrome({ dom, isTouch, onLangChange, onResize }) {
  let lang = localStorage.getItem("fundev-lang") || detectLocale();
  const root = document.documentElement;
  const fsSupported = Boolean(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  const isFullscreen = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  const portraitQuery = window.matchMedia?.("(orientation: portrait)");
  let rotateDismissed = false;
  try {
    rotateDismissed = sessionStorage.getItem("fundev-rotate-ok") === "1";
  } catch {
    // ignore
  }
  let started = false;

  async function enterFullscreen() {
    try {
      if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: "hide" });
      else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen();
    } catch {
      return;
    }
    if (isTouch) {
      try {
        await screen.orientation?.lock?.("landscape"); // Android; iOS ignores it
      } catch {
        // not allowed here; the rotate hint covers it
      }
    }
  }
  function exitFullscreen() {
    try {
      screen.orientation?.unlock?.();
    } catch {
      // ignore
    }
    if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
    else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
  }

  function syncText(backend) {
    const c = copyFor(lang);
    document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
    dom.title.textContent = c.title;
    dom.subtitle.textContent = c.subtitle;
    dom.enterBtn.textContent = started ? c.resume : c.enter;
    dom.keys.innerHTML = "";
    for (const k of isTouch ? c.touchKeys : [c.keyMove, c.keyLook, c.keyInteract, c.keyJump, c.keyFight, c.keyRide]) {
      const div = document.createElement("div");
      div.textContent = k;
      dom.keys.appendChild(div);
    }
    if (backend) dom.status.textContent = backend;
    dom.langBtn.textContent = c.langLabel;
    if (dom.assetsLink) dom.assetsLink.textContent = c.assets;
    dom.helpBtn.textContent = c.help;
    dom.jumpBtn.textContent = c.jump;
    dom.hint.textContent = c.lifeHint;
    syncFullscreen();
    syncRotate();
  }

  function syncFullscreen() {
    const c = copyFor(lang);
    const on = isFullscreen();
    dom.fsBtn.hidden = !fsSupported;
    dom.fsBtn.textContent = on ? "✕" : "⛶";
    dom.fsBtn.title = on ? c.fsExit : c.fsEnter;
    dom.fsBtn.setAttribute("aria-label", dom.fsBtn.title);
    dom.fsBtn.setAttribute("aria-pressed", String(on));
    document.body.classList.toggle("is-fullscreen", on);
  }

  function syncRotate() {
    const c = copyFor(lang);
    dom.rotateText.textContent = c.rotate;
    dom.rotateOk.textContent = c.rotateOk;
    dom.rotateHint.hidden = !(isTouch && started && portraitQuery?.matches && !rotateDismissed);
  }

  dom.fsBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (isFullscreen()) exitFullscreen();
    else enterFullscreen();
  });
  const onFs = () => {
    syncFullscreen();
    onResize();
  };
  document.addEventListener("fullscreenchange", onFs);
  document.addEventListener("webkitfullscreenchange", onFs);
  dom.rotateOk.addEventListener("click", (e) => {
    e.stopPropagation();
    rotateDismissed = true;
    try {
      sessionStorage.setItem("fundev-rotate-ok", "1");
    } catch {
      // ignore
    }
    syncRotate();
  });
  portraitQuery?.addEventListener?.("change", () => {
    syncRotate();
    onResize();
  });
  dom.langBtn.addEventListener("click", () => {
    lang = lang === "zh" ? "en" : "zh";
    try {
      localStorage.setItem("fundev-lang", lang);
    } catch {
      // ignore
    }
    syncText();
    onLangChange(lang);
  });

  return {
    get lang() {
      return lang;
    },
    get started() {
      return started;
    },
    get paused() {
      return !dom.overlay.hidden;
    },
    syncText,
    // Leave the card and play. Phones go full screen (landscape where allowed).
    start() {
      started = true;
      dom.overlay.hidden = true;
      if (isTouch) {
        dom.touchControls.classList.add("active");
        if (fsSupported && !isFullscreen()) enterFullscreen();
      }
      syncText();
    },
    toggleCard() {
      dom.overlay.hidden = !dom.overlay.hidden;
      return !dom.overlay.hidden;
    },
    fatal(message) {
      dom.status.textContent = message;
      dom.enterBtn.disabled = true;
    },
    setStatus(text) {
      dom.status.textContent = text;
    },
    badges(zoneText, clockText) {
      if (dom.zone.textContent !== zoneText) dom.zone.textContent = zoneText;
      if (dom.clock.textContent !== clockText) dom.clock.textContent = clockText;
    },
  };
}
