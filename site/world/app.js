// Main runtime for the fun.dev minimalist hand-drawn 3D open world.
// Uses site/show/gfx.js (WebGPU) when available and seamlessly falls back to
// site/world/gfx-webgl2.js (WebGL2) on browsers without WebGPU.

import { Drawing, makeCamera } from "../show/draw.js";
import { clamp } from "../show/math.js";
import { detectLocale } from "../locale.js";
import { WORLD_LOOK } from "./palette.js";
import { WorldWebGPURenderer } from "./gfx-webgpu.js";
import { WebGL2LineRenderer } from "./gfx-webgl2.js";
import { cameraFromPlayer, createPlayer, findFocusedInteractable, stepPlayer } from "./engine.js";
import { collectWorldGeometry, drawWorld, zoneAt } from "./zones/index.js";
import { drawNpcs, npcColliders, npcInteractables } from "./npcs.js";

const UI_COPY = {
  zh: {
    title: "fun.dev",
    subtitle: "一个用极简线条、平涂色块与火柴人搭出来的 3D 开放世界。推开屋门走出去，看看街上的小黄巴、广场的风向标、池塘里的小鸭，还有正在过自己日子的居民们。",
    enter: "进入世界",
    resume: "继续漫步",
    keyMove: "WASD / 方向键：移动",
    keyLook: "鼠标移动 / 拖拽：环顾",
    keyInteract: "E / 点击：交互 / 坐下",
    keyJump: "Space / Shift：跳跃 / 快走",
    hint: "WASD 移动 · 鼠标环顾 · E 交互 · Space 跳跃 · Esc 释放鼠标",
    sitHint: "已坐下 · 按 WASD 或 Space 起身",
    next: "继续",
    close: "关闭",
    help: "?",
    langLabel: "EN",
    assets: "资产库",
    jump: "跳跃",
    act: "交互",
  },
  en: {
    title: "fun.dev",
    subtitle: "An open 3D world drawn with clean ink lines, flat colour blocks, and living stick-figure citizens. Push open your door to explore Main Street, the yellow bus, Central Plaza, Sketch Park, and the Overlook Terrace.",
    enter: "Enter World",
    resume: "Resume",
    keyMove: "WASD / Arrows: Move",
    keyLook: "Mouse / Drag: Look",
    keyInteract: "E / Click: Interact / Sit",
    keyJump: "Space / Shift: Jump / Brisk",
    hint: "WASD Move · Mouse Look · E Interact · Space Jump · Esc Unlock",
    sitHint: "Seated · Press WASD or Space to stand",
    next: "Next",
    close: "Close",
    help: "?",
    langLabel: "中",
    assets: "Assets",
    jump: "Jump",
    act: "Act",
  },
};

async function initRenderer(canvas) {
  if (typeof navigator !== "undefined" && navigator.gpu) {
    try {
      const adapter = await navigator.gpu.requestAdapter();
      if (adapter) {
        const device = await adapter.requestDevice();
        const context = canvas.getContext("webgpu");
        if (context) {
          const format = navigator.gpu.getPreferredCanvasFormat();
          context.configure({ device, format, alphaMode: "opaque" });
          const renderer = new WorldWebGPURenderer(device, format, 4);
          return {
            backend: "WebGPU",
            render(width, height, frame) {
              const view = context.getCurrentTexture().createView();
              renderer.render(view, width, height, frame);
            },
          };
        }
      }
    } catch (err) {
      console.warn("WebGPU init failed, falling back to WebGL2:", err);
    }
  }
  const glRenderer = new WebGL2LineRenderer(canvas);
  return {
    backend: "WebGL2",
    render(width, height, frame) {
      glRenderer.render(width, height, frame);
    },
  };
}

export async function bootWorld() {
  const canvas = document.getElementById("stage");
  const overlayEl = document.getElementById("overlay");
  const enterBtn = document.getElementById("enter-btn");
  const titleEl = document.getElementById("card-title");
  const subtitleEl = document.getElementById("card-subtitle");
  const keysEl = document.getElementById("keys-grid");
  const statusEl = document.getElementById("backend-status");
  const zoneEl = document.getElementById("zone-badge");
  const assetsLinkEl = document.getElementById("assets-link");
  const langBtn = document.getElementById("lang-btn");
  const helpBtn = document.getElementById("help-btn");
  const reticleEl = document.getElementById("reticle");
  const promptEl = document.getElementById("prompt");
  const promptTextEl = document.getElementById("prompt-text");
  const hintStripEl = document.getElementById("hint-strip");
  const dialogueEl = document.getElementById("dialogue");
  const dialogueSpeakerEl = document.getElementById("dialogue-speaker");
  const dialogueStepEl = document.getElementById("dialogue-step");
  const dialogueTextEl = document.getElementById("dialogue-text");
  const dialogueNextBtn = document.getElementById("dialogue-next");
  const touchControlsEl = document.getElementById("touch-controls");
  const joystickEl = document.getElementById("joystick");
  const joystickKnobEl = document.getElementById("joystick-knob");
  const touchActBtn = document.getElementById("touch-act");
  const touchJumpBtn = document.getElementById("touch-jump");

  let lang = localStorage.getItem("fundev-lang") || detectLocale();
  let started = false;
  let reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  const isTouch = window.matchMedia?.("(pointer: coarse)")?.matches || "ontouchstart" in window;

  const renderer = await initRenderer(canvas);
  const player = createPlayer();
  const state = {
    homeDoorOpen: true,
    homeDoorAnim: 1,
    sculptureAngle: 0,
    sculptureBoost: 0,
  };

  let activeDialogue = null; // { speaker, lines, index, npcId? }
  let focusedItem = null;
  const keys = new Set();
  const touchMove = { forward: 0, right: 0, jump: false };

  function syncText() {
    const c = UI_COPY[lang] || UI_COPY.zh;
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
    titleEl.textContent = c.title;
    subtitleEl.textContent = c.subtitle;
    enterBtn.textContent = started ? c.resume : c.enter;
    keysEl.innerHTML = `<div>${c.keyMove}</div><div>${c.keyLook}</div><div>${c.keyInteract}</div><div>${c.keyJump}</div>`;
    statusEl.textContent = renderer.backend;
    langBtn.textContent = c.langLabel;
    if (assetsLinkEl) assetsLinkEl.textContent = c.assets;
    helpBtn.textContent = c.help;
    touchActBtn.textContent = c.act;
    touchJumpBtn.textContent = c.jump;
    if (activeDialogue) renderDialogue();
  }

  function openDialogue(item) {
    activeDialogue = {
      speaker: item.dialogue.speaker,
      lines: item.dialogue.lines,
      index: 0,
      npcId: item.npcId || null,
    };
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock?.();
    }
    renderDialogue();
  }

  function renderDialogue() {
    if (!activeDialogue) {
      dialogueEl.hidden = true;
      return;
    }
    const c = UI_COPY[lang] || UI_COPY.zh;
    const line = activeDialogue.lines[activeDialogue.index];
    dialogueSpeakerEl.textContent = activeDialogue.speaker[lang] || activeDialogue.speaker.zh;
    dialogueStepEl.textContent = `${activeDialogue.index + 1} / ${activeDialogue.lines.length}`;
    dialogueTextEl.textContent = line[lang] || line.zh;
    const isLast = activeDialogue.index >= activeDialogue.lines.length - 1;
    dialogueNextBtn.textContent = isLast ? c.close : c.next;
    dialogueEl.hidden = false;
  }

  function advanceDialogue() {
    if (!activeDialogue) return;
    if (activeDialogue.index < activeDialogue.lines.length - 1) {
      activeDialogue.index += 1;
      renderDialogue();
    } else {
      activeDialogue = null;
      dialogueEl.hidden = true;
    }
  }

  function triggerInteract() {
    if (activeDialogue) {
      advanceDialogue();
      return;
    }
    if (!focusedItem) return;
    if (focusedItem.kind === "seat" && focusedItem.seat) {
      player.sitting = { id: focusedItem.id, ...focusedItem.seat };
      player.x = focusedItem.seat.x;
      player.y = focusedItem.seat.y;
      player.z = focusedItem.seat.z;
      player.yaw = focusedItem.seat.yaw;
      player.pitch = -0.05;
      return;
    }
    if (typeof focusedItem.onInteract === "function") {
      focusedItem.onInteract({ state, player });
    }
    if (focusedItem.dialogue) {
      openDialogue(focusedItem);
    }
  }

  // UI listeners
  enterBtn.addEventListener("click", () => {
    started = true;
    overlayEl.hidden = true;
    if (!isTouch) {
      canvas.requestPointerLock?.();
    } else {
      touchControlsEl.classList.add("active");
    }
    syncText();
  });

  helpBtn.addEventListener("click", () => {
    overlayEl.hidden = !overlayEl.hidden;
    if (!overlayEl.hidden && document.pointerLockElement === canvas) {
      document.exitPointerLock?.();
    }
  });

  langBtn.addEventListener("click", () => {
    lang = lang === "zh" ? "en" : "zh";
    try { localStorage.setItem("fundev-lang", lang); } catch {}
    syncText();
  });

  promptEl.addEventListener("click", triggerInteract);
  dialogueNextBtn.addEventListener("click", advanceDialogue);

  // Keyboard controls
  window.addEventListener("keydown", (e) => {
    if (e.code === "Escape") {
      if (activeDialogue) {
        activeDialogue = null;
        dialogueEl.hidden = true;
      }
      return;
    }
    if (e.code === "KeyE" || (e.code === "Enter" && activeDialogue)) {
      if (started && overlayEl.hidden) {
        e.preventDefault();
        triggerInteract();
      }
      return;
    }
    keys.add(e.code);
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  // Mouse look (Pointer Lock + drag fallback)
  let dragging = false;
  let lastPointer = null;

  canvas.addEventListener("pointerdown", (e) => {
    if (!started || !overlayEl.hidden || activeDialogue) return;
    if (e.pointerType === "mouse") {
      if (document.pointerLockElement === canvas) {
        triggerInteract();
        return;
      }
      dragging = true;
      lastPointer = [e.clientX, e.clientY];
      if (!isTouch) canvas.requestPointerLock?.();
    } else {
      dragging = true;
      lastPointer = [e.clientX, e.clientY];
    }
  });

  window.addEventListener("pointermove", (e) => {
    if (!started || !overlayEl.hidden || activeDialogue) return;
    if (document.pointerLockElement === canvas) {
      player.yaw -= e.movementX * 0.0022;
      player.pitch = clamp(player.pitch - e.movementY * 0.0022, -1.25, 1.25);
    } else if (dragging && lastPointer) {
      const dx = e.clientX - lastPointer[0];
      const dy = e.clientY - lastPointer[1];
      lastPointer = [e.clientX, e.clientY];
      player.yaw -= dx * 0.0045;
      player.pitch = clamp(player.pitch - dy * 0.0045, -1.25, 1.25);
    }
  });

  window.addEventListener("pointerup", () => {
    dragging = false;
    lastPointer = null;
  });

  // Touch virtual joystick
  let joyId = null;
  let joyCenter = [0, 0];
  joystickEl.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    joyId = e.pointerId;
    const rect = joystickEl.getBoundingClientRect();
    joyCenter = [rect.left + rect.width / 2, rect.top + rect.height / 2];
    joystickEl.setPointerCapture?.(e.pointerId);
  });
  joystickEl.addEventListener("pointermove", (e) => {
    if (e.pointerId !== joyId) return;
    const maxR = 40;
    const dx = clamp(e.clientX - joyCenter[0], -maxR, maxR);
    const dy = clamp(e.clientY - joyCenter[1], -maxR, maxR);
    joystickKnobEl.style.transform = `translate(${dx}px, ${dy}px)`;
    touchMove.right = dx / maxR;
    touchMove.forward = -dy / maxR;
  });
  const resetJoy = (e) => {
    if (e.pointerId !== joyId) return;
    joyId = null;
    joystickKnobEl.style.transform = "";
    touchMove.forward = 0;
    touchMove.right = 0;
  };
  joystickEl.addEventListener("pointerup", resetJoy);
  joystickEl.addEventListener("pointercancel", resetJoy);

  touchActBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    triggerInteract();
  });
  touchJumpBtn.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    touchMove.jump = true;
  });
  touchJumpBtn.addEventListener("pointerup", () => {
    touchMove.jump = false;
  });

  // Resize canvas cleanly to DPR
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }
  window.addEventListener("resize", resize);
  resize();
  syncText();

  // Expose lightweight debug/verification hook for automated checks
  window.__WORLD__ = {
    get state() { return state; },
    get player() { return player; },
    get backend() { return renderer.backend; },
    enter() {
      started = true;
      overlayEl.hidden = true;
      syncText();
    },
  };

  let lastTs = performance.now();
  let worldTime = 0;

  function tick(ts) {
    const dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;
    worldTime += reducedMotion ? dt * 0.25 : dt;

    const { colliders, floors, interactables } = collectWorldGeometry(state, worldTime);
    const allColliders = [...colliders, ...npcColliders(worldTime, activeDialogue?.npcId)];
    const allInteractables = [...interactables, ...npcInteractables(worldTime, player, activeDialogue?.npcId)];

    if (started && overlayEl.hidden && !activeDialogue) {
      const forward =
        (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) -
        (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) +
        touchMove.forward;
      const right =
        (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) -
        (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0) +
        touchMove.right;
      const jump = keys.has("Space") || touchMove.jump;
      const sprint = keys.has("ShiftLeft") || keys.has("ShiftRight");
      stepPlayer(player, { forward, right, jump, sprint }, dt, { colliders: allColliders, floors, reducedMotion });
    }

    // Update zone badge & interaction focus
    const curZone = zoneAt(player.x, player.z);
    zoneEl.textContent = curZone.name[lang] || curZone.name.zh;
    const c = UI_COPY[lang] || UI_COPY.zh;
    hintStripEl.textContent = player.sitting ? c.sitHint : c.hint;

    focusedItem = started && overlayEl.hidden && !activeDialogue ? findFocusedInteractable(player, allInteractables) : null;
    reticleEl.classList.toggle("focused", Boolean(focusedItem));
    if (focusedItem) {
      promptTextEl.textContent = focusedItem.label[lang] || focusedItem.label.zh;
      promptEl.hidden = false;
    } else {
      promptEl.hidden = true;
    }

    // Build Drawing frame using site/show/draw.js + site/show/looks.js
    const aspect = canvas.width / Math.max(1, canvas.height);
    const cam = makeCamera(cameraFromPlayer(player, aspect, 62));
    const drawing = new Drawing(WORLD_LOOK, cam, worldTime);
    drawWorld(drawing, worldTime, state, player);
    drawNpcs(drawing, worldTime, player, activeDialogue?.npcId);

    renderer.render(canvas.width, canvas.height, drawing.frame());
    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
}

bootWorld().catch((err) => {
  console.error(err);
  const el = document.getElementById("backend-status");
  if (el) el.textContent = `Renderer error: ${err.message}`;
});
