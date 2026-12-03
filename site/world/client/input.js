// Keyboard, mouse and touch → movement intent, look, and named actions. Desktop and phones feed
// the same actions; the action bar (actions-bar.js) is the clickable/tappable face of them.
//
// Touch: every finger is tracked on its own. A finger landing on the left ~45 % of the screen
// becomes a floating joystick centred where it landed (push past the rim to run); any other
// finger looks around; a short tap interacts with whatever is in focus.

const JOY_MAX = 56;
const JOY_DEAD = 0.12;

export function createInput({ canvas, joystickEl, joystickKnobEl, jumpBtn, isTouch, view, canPlay, onAction, onMove = () => {} }) {
  const keys = new Set();
  const touch = { forward: 0, right: 0, jump: false, sprint: false };
  const touches = new Map();
  let joyId = null;
  let mouseDrag = null;

  // ---- keyboard ---------------------------------------------------------------------------------
  const KEY_ACTIONS = {
    KeyE: "interact",
    KeyQ: "drop",
    KeyG: "give",
    KeyR: "push",
    KeyV: "shout",
    Digit1: "pocket1",
    Digit2: "pocket2",
    Digit3: "pocket3",
    KeyB: "doodle",
    KeyC: "collar",
    KeyH: "harmonica",
  };
  let lockedAt = 0;
  document.addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement === canvas) lockedAt = performance.now();
  });
  window.addEventListener("keydown", (e) => {
    if (e.code === "Escape") {
      onAction("escape");
      return;
    }
    if (e.code === "Enter") {
      onAction("enter");
      return;
    }
    if (!canPlay()) {
      // E also moves a conversation on / closes it (same key that opened it).
      if (e.code === "KeyE" && !e.repeat) onAction("enter");
      // 1–9 pick a conversation option.
      if (/^Digit[1-9]$/.test(e.code) && !e.repeat) onAction(`option${e.code.slice(5)}`);
      return;
    }
    if (e.code === "KeyF") {
      if (!e.repeat) onAction("throwStart");
      return;
    }
    const act = KEY_ACTIONS[e.code];
    if (act) {
      e.preventDefault();
      if (!e.repeat) onAction(act);
      return;
    }
    if (!keys.has(e.code)) {
      keys.add(e.code);
      onMove();
    }
  });
  window.addEventListener("keyup", (e) => {
    if (keys.delete(e.code)) onMove();
    if (e.code === "KeyF") onAction("throwEnd");
  });
  window.addEventListener("blur", () => keys.clear());

  // ---- mouse ------------------------------------------------------------------------------------
  canvas.addEventListener("pointerdown", (e) => {
    if (!canPlay()) return;
    if (e.pointerType === "mouse") {
      if (document.pointerLockElement === canvas) {
        // GTA-style: left button attacks (tap shove / hold-release kick), right button blocks.
        if (e.button === 0) onAction("attackStart");
        if (e.button === 2) onAction("blockStart");
        return;
      }
      mouseDrag = [e.clientX, e.clientY];
      if (!isTouch) canvas.requestPointerLock?.()?.catch?.(() => {});
      return;
    }
    e.preventDefault();
    try {
      canvas.setPointerCapture?.(e.pointerId);
    } catch {
      // synthetic or already-released pointer
    }
    const left = e.clientX < window.innerWidth * 0.45;
    if (left && joyId === null) {
      joyId = e.pointerId;
      touches.set(e.pointerId, { kind: "joy", x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
      joystickEl.style.left = `${e.clientX - joystickEl.offsetWidth / 2}px`;
      joystickEl.style.top = `${e.clientY - joystickEl.offsetHeight / 2}px`;
      joystickEl.classList.add("held");
      setJoystick(0, 0);
    } else {
      touches.set(e.pointerId, { kind: "look", x: e.clientX, y: e.clientY, t0: performance.now(), moved: 0 });
    }
  });

  window.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") {
      if (!canPlay()) return;
      if (document.pointerLockElement === canvas) {
        // Browsers sometimes report one huge jump right after the pointer locks: ignore it.
        if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300 || performance.now() - lockedAt < 60) return;
        view.look(e.movementX * 0.0022, e.movementY * 0.0022);
      } else if (mouseDrag) {
        view.look((e.clientX - mouseDrag[0]) * 0.0045, (e.clientY - mouseDrag[1]) * 0.0045);
        mouseDrag = [e.clientX, e.clientY];
      }
      return;
    }
    const t = touches.get(e.pointerId);
    if (!t) return;
    if (t.kind === "joy") {
      setJoystick(e.clientX - t.startX, e.clientY - t.startY);
    } else if (canPlay()) {
      const dx = e.clientX - t.x;
      const dy = e.clientY - t.y;
      t.moved += Math.abs(dx) + Math.abs(dy);
      // A full-width swipe turns about 160°, whatever the phone size.
      const k = 2.8 / Math.max(320, window.innerWidth);
      view.look(dx * k, dy * k * 0.8);
    }
    t.x = e.clientX;
    t.y = e.clientY;
  });

  function endPointer(e, cancelled) {
    if (e.pointerType === "mouse") {
      mouseDrag = null;
      if (document.pointerLockElement === canvas) {
        if (e.button === 0) onAction("attackEnd");
        if (e.button === 2) onAction("blockEnd");
      }
      return;
    }
    const t = touches.get(e.pointerId);
    if (!t) return;
    touches.delete(e.pointerId);
    if (t.kind === "joy") releaseJoystick();
    else if (!cancelled && t.moved < 12 && performance.now() - t.t0 < 300) onAction("interact");
  }
  window.addEventListener("pointerup", (e) => endPointer(e, false));
  window.addEventListener("pointercancel", (e) => endPointer(e, true));
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  // Stop iOS pinch / double-tap zoom from hijacking the game view.
  document.addEventListener("gesturestart", (e) => e.preventDefault());

  // ---- joystick ---------------------------------------------------------------------------------
  function setJoystick(dx, dy) {
    const len = Math.hypot(dx, dy);
    const k = len > JOY_MAX ? JOY_MAX / len : 1;
    joystickKnobEl.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    const mag = Math.min(1, len / JOY_MAX);
    const eff = mag < JOY_DEAD ? 0 : (mag - JOY_DEAD) / (1 - JOY_DEAD);
    touch.right = len > 1e-3 ? (dx / len) * eff : 0;
    touch.forward = len > 1e-3 ? (-dy / len) * eff : 0;
    touch.sprint = len > JOY_MAX * 1.15;
    joystickEl.classList.toggle("running", touch.sprint);
    onMove();
  }
  function releaseJoystick() {
    joyId = null;
    touch.forward = 0;
    touch.right = 0;
    touch.sprint = false;
    joystickKnobEl.style.transform = "";
    joystickEl.classList.remove("held", "running");
    joystickEl.style.left = "";
    joystickEl.style.top = "";
    onMove();
  }

  jumpBtn.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    e.preventDefault();
    touch.jump = true;
    onMove();
  });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) {
    jumpBtn.addEventListener(ev, () => {
      touch.jump = false;
      onMove();
    });
  }

  return {
    // Movement intent this frame.
    move() {
      if (!canPlay()) return { forward: 0, right: 0, jump: false, sprint: false };
      const k = (code) => keys.has(code);
      return {
        forward: (k("KeyW") || k("ArrowUp") ? 1 : 0) - (k("KeyS") || k("ArrowDown") ? 1 : 0) + touch.forward,
        right: (k("KeyD") || k("ArrowRight") ? 1 : 0) - (k("KeyA") || k("ArrowLeft") ? 1 : 0) + touch.right,
        jump: k("Space") || touch.jump,
        sprint: k("ShiftLeft") || k("ShiftRight") || touch.sprint,
      };
    },
  };
}
