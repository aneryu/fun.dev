// Main runtime for the fun.dev minimalist hand-drawn 3D open world.
// Uses site/show/gfx.js (WebGPU) when available and seamlessly falls back to
// site/world/gfx-webgl2.js (WebGL2) on browsers without WebGPU.

import { makeCamera } from "../show/draw.js";
import { WorldDrawing } from "./lighting.js";
import { SECONDS_PER_HOUR, entryHour, formatHour, skyAt, wrapHour } from "./clock.js";
import { clamp } from "../show/math.js";
import { detectLocale } from "../locale.js";
import { WORLD_LOOK } from "./palette.js";
import { WorldWebGPURenderer } from "./gfx-webgpu.js";
import { WebGL2LineRenderer } from "./gfx-webgl2.js";
import { cameraFromPlayer, createPlayer, findFocusedInteractable, stepPlayer } from "./engine.js";
import { collectWorldGeometry, drawWorld, zoneAt } from "./zones/index.js";
import { StaticLayer } from "./static-layer.js";
import { startSim } from "./sim-client.js";
import { CRATES } from "./sim/core.js";
import { drawCrate } from "./props.js";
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
        device.lost?.then((info) => {
          if (info.reason !== "destroyed") console.error("WebGPU device lost:", info.message);
        });
        device.addEventListener?.("uncapturederror", (e) => console.error("WebGPU:", e.error?.message));
        // ?nocanvas (verification only): skip canvas presentation, render offscreen via capture().
        const noCanvas = new URLSearchParams(location.search).has("nocanvas");
        const context = noCanvas ? { configure() {}, getCurrentTexture: null } : canvas.getContext("webgpu");
        if (context) {
          const format = navigator.gpu.getPreferredCanvasFormat();
          context.configure({ device, format, alphaMode: "opaque" });
          const small = Math.min(window.screen?.width || 1920, window.screen?.height || 1080) < 700;
          const shadowSize = small ? 1024 : 2048;
          const renderer = new WorldWebGPURenderer(device, format, 4, { shadowSize });
          return {
            backend: "WebGPU",
            realShadows: true,
            shadowSize,
            adapter, // keep the adapter reachable: some Chrome builds lose the instance once it is collected
            render(width, height, frame) {
              if (noCanvas) return;
              const view = context.getCurrentTexture().createView();
              renderer.render(view, width, height, frame);
            },
            // Debug/verification: render a frame offscreen and read it back as a PNG data URL
            // (headless SwiftShader doesn't composite WebGPU canvases into screenshots).
            async capture(width, height, frame) {
              const tex = device.createTexture({
                size: [width, height],
                format,
                usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
              });
              renderer.render(tex.createView(), width, height, frame);
              const bytesPerRow = Math.ceil((width * 4) / 256) * 256;
              const buf = device.createBuffer({ size: bytesPerRow * height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
              const enc = device.createCommandEncoder();
              enc.copyTextureToBuffer({ texture: tex }, { buffer: buf, bytesPerRow }, [width, height]);
              device.queue.submit([enc.finish()]);
              await buf.mapAsync(GPUMapMode.READ);
              const src = new Uint8Array(buf.getMappedRange());
              const img = new ImageData(width, height);
              const bgra = format.startsWith("bgra");
              for (let y = 0; y < height; y++) {
                for (let x = 0; x < width; x++) {
                  const i = y * bytesPerRow + x * 4;
                  const o = (y * width + x) * 4;
                  img.data[o] = src[i + (bgra ? 2 : 0)];
                  img.data[o + 1] = src[i + 1];
                  img.data[o + 2] = src[i + (bgra ? 0 : 2)];
                  img.data[o + 3] = 255;
                }
              }
              buf.unmap();
              buf.destroy();
              tex.destroy();
              const c = document.createElement("canvas");
              c.width = width;
              c.height = height;
              c.getContext("2d").putImageData(img, 0, 0);
              return c.toDataURL("image/png");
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
    realShadows: false,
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

  // Static scenery: drawn once, cached per 25 m chunk, only culled per frame.
  const staticLayer = new StaticLayer(WORLD_LOOK, (d) => drawWorld(d, 0, state, null), { realShadows: renderer.realShadows });

  let activeDialogue = null; // { speaker, lines, index, npcId? }
  let focusedItem = null;
  const keys = new Set();
  const touchMove = { forward: 0, right: 0, jump: false, sprint: false };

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
      simClient?.teleport(player.x, player.y, player.z);
      player.yaw = focusedItem.seat.yaw;
      player.pitch = -0.05;
      return;
    }
    if (typeof focusedItem.onInteract === "function") {
      focusedItem.onInteract({ state, player });
      simClient?.setState({ homeDoorOpen: state.homeDoorOpen });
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
  let mouseDrag = null;

  // Touch: every finger is tracked on its own. A finger landing on the left ~45 % of the screen
  // becomes a floating joystick centred where it landed; any other finger looks around; a short
  // tap (little movement) interacts with whatever is in focus.
  const JOY_MAX = 56;
  const JOY_DEAD = 0.12;
  const touches = new Map(); // pointerId -> { kind: "joy" | "look", x, y, startX, startY, t0, moved }
  let joyId = null;

  function setJoystick(dx, dy) {
    const len = Math.hypot(dx, dy);
    const k = len > JOY_MAX ? JOY_MAX / len : 1;
    const kx = dx * k;
    const ky = dy * k;
    joystickKnobEl.style.transform = `translate(${kx}px, ${ky}px)`;
    const mag = Math.min(1, len / JOY_MAX);
    const eff = mag < JOY_DEAD ? 0 : (mag - JOY_DEAD) / (1 - JOY_DEAD);
    const nx = len > 1e-3 ? dx / len : 0;
    const ny = len > 1e-3 ? dy / len : 0;
    touchMove.right = nx * eff;
    touchMove.forward = -ny * eff;
    // Push the stick all the way out (and keep pulling) to run.
    touchMove.sprint = len > JOY_MAX * 1.15;
    joystickEl.classList.toggle("running", touchMove.sprint);
  }

  function releaseJoystick() {
    joyId = null;
    touchMove.forward = 0;
    touchMove.right = 0;
    touchMove.sprint = false;
    joystickKnobEl.style.transform = "";
    joystickEl.classList.remove("held", "running");
    joystickEl.style.left = "";
    joystickEl.style.top = "";
  }

  function lookScale() {
    // A full-width swipe turns about 160°, whatever the phone size.
    return 2.8 / Math.max(320, window.innerWidth);
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (!started || !overlayEl.hidden || activeDialogue) return;
    if (e.pointerType === "mouse") {
      if (document.pointerLockElement === canvas) {
        triggerInteract();
        return;
      }
      mouseDrag = [e.clientX, e.clientY];
      if (!isTouch) canvas.requestPointerLock?.();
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
      touches.set(e.pointerId, { kind: "look", x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, t0: performance.now(), moved: 0 });
    }
  });

  window.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") {
      if (!started || !overlayEl.hidden || activeDialogue) return;
      if (document.pointerLockElement === canvas) {
        player.yaw -= e.movementX * 0.0022;
        player.pitch = clamp(player.pitch - e.movementY * 0.0022, -1.25, 1.25);
      } else if (mouseDrag) {
        const dx = e.clientX - mouseDrag[0];
        const dy = e.clientY - mouseDrag[1];
        mouseDrag = [e.clientX, e.clientY];
        player.yaw -= dx * 0.0045;
        player.pitch = clamp(player.pitch - dy * 0.0045, -1.25, 1.25);
      }
      return;
    }
    const t = touches.get(e.pointerId);
    if (!t) return;
    if (t.kind === "joy") {
      setJoystick(e.clientX - t.startX, e.clientY - t.startY);
    } else if (!activeDialogue) {
      const dx = e.clientX - t.x;
      const dy = e.clientY - t.y;
      t.moved += Math.abs(dx) + Math.abs(dy);
      const k = lookScale();
      player.yaw -= dx * k;
      player.pitch = clamp(player.pitch - dy * k * 0.8, -1.1, 1.1);
    }
    t.x = e.clientX;
    t.y = e.clientY;
  });

  function endTouch(e, cancelled) {
    if (e.pointerType === "mouse") {
      mouseDrag = null;
      return;
    }
    const t = touches.get(e.pointerId);
    if (!t) return;
    touches.delete(e.pointerId);
    if (t.kind === "joy") {
      releaseJoystick();
    } else if (!cancelled && t.moved < 12 && performance.now() - t.t0 < 300) {
      triggerInteract(); // quick tap = interact with what's in focus
    }
  }
  window.addEventListener("pointerup", (e) => endTouch(e, false));
  window.addEventListener("pointercancel", (e) => endTouch(e, true));

  touchActBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    triggerInteract();
  });
  const jumpOff = () => {
    touchMove.jump = false;
  };
  touchJumpBtn.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    e.preventDefault();
    touchMove.jump = true;
  });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) touchJumpBtn.addEventListener(ev, jumpOff);
  // Stop iOS pinch / double-tap zoom from hijacking the game view.
  document.addEventListener("gesturestart", (e) => e.preventDefault());

  // Resize canvas cleanly to DPR
  // Adaptive resolution: phones start at ≤1.5× pixels and drop further if frames run slow.
  let renderScale = 1;
  let slowFrames = 0;
  let fastFrames = 0;
  function adaptResolution(dt) {
    if (dt > 1 / 38) slowFrames++;
    else if (dt < 1 / 55) fastFrames++;
    if (slowFrames > 45) {
      renderScale = Math.max(0.5, renderScale * 0.85);
      slowFrames = fastFrames = 0;
      resize();
    } else if (fastFrames > 240 && renderScale < 1) {
      renderScale = Math.min(1, renderScale / 0.9);
      slowFrames = fastFrames = 0;
      resize();
    }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 2) * renderScale;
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
    get staticStats() { return staticLayer.stats; },
    enter() {
      started = true;
      overlayEl.hidden = true;
      syncText();
    },
    get dialogueOpen() { return Boolean(activeDialogue); },
  };

  let lastTs = performance.now();
  let worldTime = 0;
  let lastFrame = null;

  // Town clock: ?time=18.5 pins the start hour, ?dev shows a scrubber; otherwise local time.
  const params = new URLSearchParams(location.search);
  const pinned = params.has("time") ? Number(params.get("time")) : NaN;
  let townHour = Number.isFinite(pinned) ? wrapHour(pinned) : entryHour();
  let clockPaused = params.has("pause");
  const clockEl = document.getElementById("clock-badge");
  const scrubEl = document.getElementById("time-scrub");
  if (scrubEl && params.has("dev")) {
    scrubEl.hidden = false;
    scrubEl.value = String(townHour);
    scrubEl.addEventListener("input", () => {
      townHour = Number(scrubEl.value);
      simClient?.setHour(townHour);
    });
  }
  // Simulation worker (Jolt physics + town clock). Falls back to the old in-page controller if
  // workers or WebAssembly are unavailable.
  let simClient = null;
  statusEl.textContent = lang === "en" ? "Waking the town…" : "正在唤醒小镇…";
  try {
    simClient = await startSim({ startHour: townHour, spawn: { x: player.x, y: player.y, z: player.z } });
    if (clockPaused) simClient.pauseClock(true);
  } catch (err) {
    console.warn("Simulation worker unavailable, using the in-page controller:", err?.message || err);
  }
  syncText();
  window.__WORLD__.sim = simClient ? "worker" : "inline";
  window.__WORLD__.teleport = (x, y, z, yaw, pitch) => {
    Object.assign(player, { x, y, z });
    if (yaw !== undefined) player.yaw = yaw;
    if (pitch !== undefined) player.pitch = pitch;
    simClient?.teleport(x, y, z);
  };
  window.__WORLD__.setHour = (h) => {
    townHour = wrapHour(h);
    simClient?.setHour(townHour);
  };
  window.__WORLD__.capture = () => (renderer.capture && lastFrame ? renderer.capture(canvas.width, canvas.height, lastFrame) : null);
  window.__WORLD__.pauseClock = (on = true) => {
    clockPaused = on;
    simClient?.pauseClock(on);
  };
  Object.defineProperty(window.__WORLD__, "hour", { get: () => townHour });

  function tick(ts) {
    const rawDt = (ts - lastTs) / 1000;
    const dt = Math.min(rawDt, 0.05);
    lastTs = ts;
    if (started && !document.hidden && rawDt < 0.5) adaptResolution(rawDt);
    const snap = simClient ? simClient.sample(performance.now() / 1000) : null;
    if (snap) {
      worldTime = snap.time;
      townHour = snap.hour;
    } else {
      worldTime += dt;
      if (!clockPaused) townHour = wrapHour(townHour + dt / SECONDS_PER_HOUR);
    }
    if (clockEl) clockEl.textContent = formatHour(townHour);
    if (scrubEl && !scrubEl.hidden && document.activeElement !== scrubEl) scrubEl.value = String(townHour);
    const env = skyAt(townHour);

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
      const sprint = keys.has("ShiftLeft") || keys.has("ShiftRight") || touchMove.sprint;
      if (simClient) {
        if (player.sitting && (Math.abs(forward) > 0.1 || Math.abs(right) > 0.1 || jump)) {
          const [sx, sy, sz] = player.sitting.standPos;
          player.sitting = null;
          simClient.teleport(sx, sy, sz);
        }
        simClient.input({ forward, right, jump, sprint, yaw: player.yaw, frozen: Boolean(player.sitting) });
      } else {
        stepPlayer(player, { forward, right, jump, sprint }, dt, { colliders: allColliders, floors, reducedMotion });
      }
    } else if (simClient) {
      simClient.input({ forward: 0, right: 0, jump: false, sprint: false, yaw: player.yaw, frozen: Boolean(player.sitting) });
    }
    if (snap && !player.sitting) {
      // The worker owns the body; the page keeps look direction and head bob.
      const moved = Math.hypot(snap.player.x - player.x, snap.player.z - player.z);
      player.x = snap.player.x;
      player.y = snap.player.y;
      player.z = snap.player.z;
      if (!reducedMotion && snap.player.grounded && moved > 0.002) {
        player.bobPhase += dt * (moved / Math.max(dt, 1e-3) > 5 ? 11.5 : 8.5);
        player.bobAmount = Math.min(1, player.bobAmount + dt * 6);
      } else {
        player.bobAmount = Math.max(0, player.bobAmount - dt * 8);
      }
    }

    // Update zone badge & interaction focus
    const curZone = zoneAt(player.x, player.z);
    zoneEl.textContent = curZone.name[lang] || curZone.name.zh;
    const c = UI_COPY[lang] || UI_COPY.zh;
    hintStripEl.textContent = player.sitting ? c.sitHint : c.hint;

    focusedItem = started && overlayEl.hidden && !activeDialogue ? findFocusedInteractable(player, allInteractables, isTouch ? 0.4 : 0.62) : null;
    reticleEl.classList.toggle("focused", Boolean(focusedItem));
    touchActBtn.classList.toggle("idle", !focusedItem);
    const focusLabel = focusedItem ? focusedItem.label[lang] || focusedItem.label.zh : "";
    if (isTouch) {
      // Phones: the big action button carries the prompt; no floating key-cap over the joystick.
      promptEl.hidden = true;
      const actText = focusLabel || c.act;
      if (touchActBtn.textContent !== actText) touchActBtn.textContent = actText;
    } else if (focusedItem) {
      promptTextEl.textContent = focusLabel;
      promptEl.hidden = false;
    } else {
      promptEl.hidden = true;
    }

    // Build Drawing frame using site/show/draw.js + site/show/looks.js
    const aspect = canvas.width / Math.max(1, canvas.height);
    const cam = makeCamera(cameraFromPlayer(player, aspect, 62));
    const drawing = new WorldDrawing(WORLD_LOOK, cam, worldTime, env, { realShadows: renderer.realShadows, shadowSize: renderer.shadowSize });
    drawing.part = "dynamic";
    drawWorld(drawing, worldTime, state, player);
    drawNpcs(drawing, worldTime, player, activeDialogue?.npcId);
    if (snap) {
      // Loose physics props, interpolated between the last two worker ticks.
      const a = snap.alpha;
      CRATES.forEach((crate, i) => {
        const o = i * 7;
        const p0 = snap.prevBodies;
        const p1 = snap.bodies;
        if (!p1 || p1.length < o + 7) return;
        const lerp = (k) => (p0 && p0.length >= o + 7 ? p0[o + k] + (p1[o + k] - p0[o + k]) * a : p1[o + k]);
        drawCrate(drawing, [lerp(0), lerp(1), lerp(2)], [lerp(3), lerp(4), lerp(5), lerp(6)], crate.size);
      });
    }

    lastFrame = drawing.frame();
    lastFrame.static = { version: staticLayer.version, ...staticLayer.select(cam) };
    renderer.render(canvas.width, canvas.height, lastFrame);
    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
}

bootWorld().catch((err) => {
  console.error(err);
  const el = document.getElementById("backend-status");
  if (el) el.textContent = `Renderer error: ${err.message}`;
});
