// Fullscreen Minimal WebGPU Cinema Studio Controller (/studio)
// 99% pure edge-to-edge live WebGPU canvas with collapsible 4-layer Director Drawer
// (Scene / Camera / Shot / Script) + smooth damped mouse Free Orbit & zoom!

import { detectLocale } from "./locale.js";
import { STUDIO_I18N, formatStudioText } from "./studio-i18n.js";
import { getVideoById } from "./videos/index.js";
import { formatTimecode } from "./video/protocol.js";
import { WebGPUVideoRuntime } from "./video/runtime.js";

const urlParams = new URLSearchParams(window.location.search);
const isRenderMode = urlParams.get("render") === "1";

const dom = {
  canvas: document.querySelector("#video-canvas"),
  overlay: document.querySelector("#stage-overlay"),
  overlayTitle: document.querySelector("#overlay-title"),
  overlayBody: document.querySelector("#overlay-body"),
  drawerToggle: document.querySelector("#drawer-toggle"),
  drawer: document.querySelector("#director-drawer"),
  drawerClose: document.querySelector("#drawer-close"),
  videoTitle: document.querySelector("#video-title"),
  backendBadge: document.querySelector("#backend-badge"),
  langBtn: document.querySelector("#lang-btn"),
  timeline: document.querySelector("#timeline-slider"),
  timecode: document.querySelector("#timecode-readout"),
  activeShotTag: document.querySelector("#active-shot-tag"),
  playBtn: document.querySelector("#play-btn"),
  restartBtn: document.querySelector("#restart-btn"),
  soundBtn: document.querySelector("#sound-btn"),
  savePngBtn: document.querySelector("#save-png-btn"),
  filmTabs: [...document.querySelectorAll(".film-tab")],
  tabPanels: [...document.querySelectorAll(".tab-panel")],
  envSun: document.querySelector("#env-sun"),
  envSunVal: document.querySelector("#env-sun-val"),
  envSwell: document.querySelector("#env-swell"),
  envSwellVal: document.querySelector("#env-swell-val"),
  envWind: document.querySelector("#env-wind"),
  envWindVal: document.querySelector("#env-wind-val"),
  envFog: document.querySelector("#env-fog"),
  envFogVal: document.querySelector("#env-fog-val"),
  envLantern: document.querySelector("#env-lantern"),
  envLanternVal: document.querySelector("#env-lantern-val"),
  envResetBtn: document.querySelector("#env-reset-btn"),
  modelInspectorList: document.querySelector("#model-inspector-list"),
  modelResetBtn: document.querySelector("#model-reset-btn"),
  cameraList: document.querySelector("#camera-list"),
  lensPresetList: document.querySelector("#lens-preset-list"),
  lensFocal: document.querySelector("#lens-focal"),
  lensFocalVal: document.querySelector("#lens-focal-val"),
  lensFocus: document.querySelector("#lens-focus"),
  lensFocusVal: document.querySelector("#lens-focus-val"),
  lensAperture: document.querySelector("#lens-aperture"),
  lensApertureVal: document.querySelector("#lens-aperture-val"),
  lensExposure: document.querySelector("#lens-exposure"),
  lensExposureVal: document.querySelector("#lens-exposure-val"),
  lensGtao: document.querySelector("#lens-gtao"),
  lensGtaoVal: document.querySelector("#lens-gtao-val"),
  lensResetBtn: document.querySelector("#lens-reset-btn"),
  scriptList: document.querySelector("#script-list"),
  statusText: document.querySelector("#status-text"),
};

let locale = detectLocale();
let activeVideo = getVideoById(urlParams.get("video"));
let config = null;
let playing = !isRenderMode && !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
let soundEnabled = false;
let currentTimeSec = 0;
let currentFrame = 0;
let rafId = 0;
let lastRafMs = 0;
let renderInFlight = false;
let lastStatus = { key: "", params: {}, isError: false };
let audioCtx = null;
let audioSourceNode = null;
let audioBuffer = null;

// Live 4-Layer Director State
const directorState = {
  cameraMode: urlParams.get("cam") || "script",
  activeModelId: null,
  orbit: { yaw: 0.30, pitch: 0.19, radius: 13.2, target: [-0.25, 2.05, 0.25] },
  orbitGoal: { yaw: 0.30, pitch: 0.19, radius: 13.2, target: [-0.25, 2.05, 0.25] },
  envOverrides: null,
  lensPresetId: null,
  lensOverrides: null,
};

let runtime = new WebGPUVideoRuntime(dom.canvas, {
  onError(message) {
    setStatus("errorPrefix", { message }, true);
  },
});

function t(key, params) {
  return formatStudioText(locale, key, params);
}

function localized(val) {
  if (typeof val === "string") return val;
  if (val && typeof val === "object") return val[locale] || val.en || val.zh || "";
  return "";
}

function setStatus(key, params = {}, isError = false) {
  lastStatus = { key, params, isError };
  dom.statusText.textContent = key ? t(key, params) : "";
  dom.statusText.classList.toggle("is-error", isError);
}

function computeViewportResolution() {
  if (isRenderMode) {
    const w = Number(urlParams.get("width")) || activeVideo.width;
    const h = Number(urlParams.get("height")) || activeVideo.height;
    return { width: w, height: h };
  }
  // Full native Retina resolution (exact integer 1x or 2x DPR, up to 3200px) + 4x Hardware MSAA + FXAA!
  // Eliminates all 2x upscaled jaggies on macOS Retina displays while running smoothly on Apple Silicon WebGPU!
  const rawDpr = window.devicePixelRatio || 1;
  const intDpr = rawDpr >= 1.5 ? 2 : 1;
  const maxDim = Math.max(window.innerWidth, window.innerHeight);
  const effDpr = maxDim * intDpr <= 3200 ? intDpr : 1;
  const w = Math.round(window.innerWidth * effDpr);
  const h = Math.round(window.innerHeight * effDpr);
  return { width: Math.max(320, w), height: Math.max(240, h) };
}

function applyLocale() {
  document.documentElement.lang = locale;
  document.title = t("pageTitle");
  for (const el of document.querySelectorAll("[data-i18n]")) {
    const key = el.getAttribute("data-i18n");
    if (key) el.textContent = t(key);
  }
  for (const el of document.querySelectorAll("[data-i18n-aria]")) {
    const key = el.getAttribute("data-i18n-aria");
    if (key) el.setAttribute("aria-label", t(key));
  }
  dom.videoTitle.textContent = localized(activeVideo.title);
  dom.playBtn.textContent = playing ? t("pause") : t("play");
  dom.soundBtn.textContent = soundEnabled ? t("soundOn") : t("soundOff");
  buildDirectorLists();
  if (lastStatus.key) setStatus(lastStatus.key, lastStatus.params, lastStatus.isError);
}

function setDrawerOpen(open) {
  dom.drawer.hidden = !open;
  dom.drawerToggle.setAttribute("aria-expanded", String(open));
}

function selectFilmTab(tabName) {
  for (const btn of dom.filmTabs) {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", String(active));
  }
  for (const panel of dom.tabPanels) {
    panel.hidden = panel.dataset.panel !== tabName;
  }
}

function focusModelById(modelId, instant = false) {
  const models = activeVideo.filmMeta?.models || [];
  const found = models.find((m) => m.id === modelId);
  if (!found || !found.focusOrbit) return false;
  const fo = found.focusOrbit;
  directorState.cameraMode = "orbit";
  directorState.activeModelId = found.id;
  directorState.orbitGoal = {
    yaw: fo.yaw,
    pitch: fo.pitch,
    radius: fo.radius,
    target: [...fo.target],
  };
  if (instant) {
    directorState.orbit = {
      yaw: fo.yaw,
      pitch: fo.pitch,
      radius: fo.radius,
      target: [...fo.target],
    };
  }
  updateActiveChoiceButtons();
  return true;
}

function buildDirectorLists() {
  const meta = activeVideo.filmMeta;
  if (!meta) return;

  // Scene Model Quick-Focus Inspector (8 modular asset groups)
  if (dom.modelInspectorList) {
    dom.modelInspectorList.innerHTML = "";
    for (const model of meta.models || []) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-btn" + (directorState.activeModelId === model.id ? " is-active" : "");
      btn.dataset.modelId = model.id;
      btn.textContent = localized(model.label);
      btn.addEventListener("click", () => {
        focusModelById(model.id, false);
        renderNow();
      });
      dom.modelInspectorList.appendChild(btn);
    }
  }

  // Camera Rig Buttons
  dom.cameraList.innerHTML = "";
  const camOptions = [
    { id: "script", label: { en: t("camAutoScript"), zh: t("camAutoScript") } },
    { id: "orbit", label: { en: t("camFreeOrbit"), zh: t("camFreeOrbit") } },
    ...meta.cameras,
  ];
  for (const cam of camOptions) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "choice-btn" + (directorState.cameraMode === cam.id ? " is-active" : "");
    btn.dataset.camId = cam.id;
    btn.textContent = localized(cam.label);
    btn.addEventListener("click", () => {
      directorState.cameraMode = cam.id;
      if (cam.id !== "orbit") directorState.activeModelId = null;
      updateActiveChoiceButtons();
      renderNow();
    });
    dom.cameraList.appendChild(btn);
  }

  // Lens Presets
  dom.lensPresetList.innerHTML = "";
  for (const lens of meta.lenses) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "choice-btn" + (directorState.lensPresetId === lens.id ? " is-active" : "");
    btn.dataset.lensId = lens.id;
    btn.textContent = localized(lens.label);
    btn.addEventListener("click", () => {
      directorState.lensPresetId = lens.id;
      directorState.lensOverrides = null;
      syncLensSliders(lens);
      updateActiveChoiceButtons();
      renderNow();
    });
    dom.lensPresetList.appendChild(btn);
  }

  // Script Shot Timeline List
  dom.scriptList.innerHTML = "";
  for (const shot of meta.script) {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "script-item";
    btn.dataset.shotId = shot.id;
    btn.innerHTML = `
      <span class="script-item-head">
        <span>${localized(shot.title)}</span>
        <span class="script-item-time">${shot.startSec.toFixed(0)}s–${shot.endSec.toFixed(0)}s</span>
      </span>
      <span class="script-item-note">${localized(shot.note)}</span>
    `;
    btn.addEventListener("click", () => {
      directorState.cameraMode = "script";
      directorState.activeModelId = null;
      currentTimeSec = shot.startSec + 0.1;
      currentFrame = Math.floor(currentTimeSec * (config?.fps || 30));
      updateActiveChoiceButtons();
      updateTimelineUI();
      renderNow();
    });
    li.appendChild(btn);
    dom.scriptList.appendChild(li);
  }
  updateActiveChoiceButtons();
}

function updateActiveChoiceButtons() {
  if (dom.modelInspectorList) {
    for (const btn of dom.modelInspectorList.querySelectorAll(".choice-btn")) {
      btn.classList.toggle("is-active", btn.dataset.modelId === directorState.activeModelId);
    }
  }
  for (const btn of dom.cameraList.querySelectorAll(".choice-btn")) {
    btn.classList.toggle("is-active", btn.dataset.camId === directorState.cameraMode);
  }
  for (const btn of dom.lensPresetList.querySelectorAll(".choice-btn")) {
    btn.classList.toggle("is-active", btn.dataset.lensId === directorState.lensPresetId);
  }
}

function syncLensSliders(lens) {
  dom.lensFocal.value = String(lens.focalMm);
  dom.lensFocalVal.textContent = `${lens.focalMm} mm`;
  dom.lensFocus.value = String(lens.focusDistance);
  dom.lensFocusVal.textContent = `${Number(lens.focusDistance).toFixed(1)} m`;
  dom.lensAperture.value = String(lens.apertureBlur);
  dom.lensApertureVal.textContent = Number(lens.apertureBlur).toFixed(2);
  dom.lensExposure.value = String(lens.exposure);
  dom.lensExposureVal.textContent = Number(lens.exposure).toFixed(2);
  dom.lensGtao.value = String(lens.gtaoStrength);
  dom.lensGtaoVal.textContent = Number(lens.gtaoStrength).toFixed(2);
}

function updateTimelineUI() {
  if (!config) return;
  dom.timeline.max = String(Math.max(0, config.totalFrames - 1));
  dom.timeline.value = String(currentFrame);
  dom.timecode.textContent = `${formatTimecode(currentFrame, config.fps)} / ${formatTimecode(config.totalFrames, config.fps)}`;

  const shots = activeVideo.filmMeta?.script || [];
  let activeShot = shots[0];
  for (const s of shots) {
    if (currentTimeSec >= s.startSec && currentTimeSec < s.endSec) {
      activeShot = s;
      break;
    }
  }
  if (activeShot) {
    dom.activeShotTag.textContent = localized(activeShot.title);
    for (const el of dom.scriptList.querySelectorAll(".script-item")) {
      el.classList.toggle("is-active", el.dataset.shotId === activeShot.id);
    }
  }
}

function ensureAudioBuffer() {
  if (audioBuffer || typeof activeVideo.audio?.synthesize !== "function") return audioBuffer;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) audioCtx = new Ctor();
  const sr = activeVideo.audio.sampleRate || 44100;
  const pcm = activeVideo.audio.synthesize(config.duration, sr);
  const buf = audioCtx.createBuffer(2, pcm.left.length, sr);
  buf.copyToChannel(pcm.left, 0);
  buf.copyToChannel(pcm.right, 1);
  audioBuffer = buf;
  return buf;
}

function stopAudio() {
  if (audioSourceNode) {
    try { audioSourceNode.stop(); } catch {}
    audioSourceNode.disconnect();
    audioSourceNode = null;
  }
}

function syncAudioPlayback() {
  stopAudio();
  if (!soundEnabled || !playing || !config) return;
  const buf = ensureAudioBuffer();
  if (!buf || !audioCtx) return;
  if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  const src = audioCtx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  src.connect(audioCtx.destination);
  src.start(0, currentTimeSec % buf.duration);
  audioSourceNode = src;
}

function renderNow(waitGpu = false) {
  if (!config) return Promise.resolve();
  runtime.setDirectorState(directorState);
  return runtime.renderFrame(currentFrame, {
    present: true,
    waitGpu,
    timeOverride: currentTimeSec,
  });
}

function tick(nowMs) {
  if (!lastRafMs) lastRafMs = nowMs;
  const dt = Math.min(0.05, Math.max(0, (nowMs - lastRafMs) / 1000));
  lastRafMs = nowMs;

  // Smooth inertia damping for Free Orbit camera (including target focus glide between models!)
  const damp = 1 - Math.exp(-dt * 11.0);
  directorState.orbit.yaw += (directorState.orbitGoal.yaw - directorState.orbit.yaw) * damp;
  directorState.orbit.pitch += (directorState.orbitGoal.pitch - directorState.orbit.pitch) * damp;
  directorState.orbit.radius += (directorState.orbitGoal.radius - directorState.orbit.radius) * damp;
  if (directorState.orbitGoal.target) {
    for (let i = 0; i < 3; i++) {
      directorState.orbit.target[i] += (directorState.orbitGoal.target[i] - directorState.orbit.target[i]) * damp;
    }
  }

  if (playing && config) {
    currentTimeSec = (currentTimeSec + dt) % config.duration;
    currentFrame = Math.floor(currentTimeSec * config.fps) % config.totalFrames;
    updateTimelineUI();
  }

  if (!renderInFlight) {
    renderInFlight = true;
    renderNow(false).finally(() => {
      renderInFlight = false;
    });
  }
  rafId = requestAnimationFrame(tick);
}

// =========================================================================
// POINTER DRAG FREE ORBIT & WHEEL ZOOM ON CANVAS
// =========================================================================
let dragging = false;
let lastPtrX = 0;
let lastPtrY = 0;

dom.canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  dragging = true;
  lastPtrX = e.clientX;
  lastPtrY = e.clientY;
  dom.canvas.classList.add("is-dragging");
  dom.canvas.setPointerCapture(e.pointerId);
});

dom.canvas.addEventListener("pointermove", (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastPtrX;
  const dy = e.clientY - lastPtrY;
  lastPtrX = e.clientX;
  lastPtrY = e.clientY;
  if (directorState.cameraMode !== "orbit") {
    directorState.cameraMode = "orbit";
    updateActiveChoiceButtons();
  }
  directorState.orbitGoal.yaw -= dx * 0.0055;
  directorState.orbitGoal.pitch = Math.max(0.05, Math.min(1.24, directorState.orbitGoal.pitch + dy * 0.0045));
});

const endDrag = () => {
  dragging = false;
  dom.canvas.classList.remove("is-dragging");
};
dom.canvas.addEventListener("pointerup", endDrag);
dom.canvas.addEventListener("pointercancel", endDrag);

dom.canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  if (directorState.cameraMode !== "orbit") {
    directorState.cameraMode = "orbit";
    updateActiveChoiceButtons();
  }
  directorState.orbitGoal.radius = Math.max(3.8, Math.min(32.0, directorState.orbitGoal.radius + e.deltaY * 0.012));
}, { passive: false });

// =========================================================================
// DIRECTOR DRAWER CONTROLS (SCENE / CAMERA / SHOT / SCRIPT)
// =========================================================================
dom.drawerToggle.addEventListener("click", () => setDrawerOpen(dom.drawer.hidden));
dom.drawerClose.addEventListener("click", () => setDrawerOpen(false));
dom.langBtn.addEventListener("click", () => {
  locale = locale === "en" ? "zh" : "en";
  applyLocale();
});

for (const tabBtn of dom.filmTabs) {
  tabBtn.addEventListener("click", () => selectFilmTab(tabBtn.dataset.tab));
}

dom.playBtn.addEventListener("click", () => {
  playing = !playing;
  dom.playBtn.textContent = playing ? t("pause") : t("play");
  syncAudioPlayback();
});

dom.restartBtn.addEventListener("click", () => {
  currentTimeSec = 0;
  currentFrame = 0;
  updateTimelineUI();
  syncAudioPlayback();
  renderNow();
});

dom.soundBtn.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  dom.soundBtn.textContent = soundEnabled ? t("soundOn") : t("soundOff");
  dom.soundBtn.setAttribute("aria-pressed", String(soundEnabled));
  syncAudioPlayback();
});

dom.timeline.addEventListener("input", () => {
  if (!config) return;
  currentFrame = Number(dom.timeline.value);
  currentTimeSec = currentFrame / config.fps;
  updateTimelineUI();
  syncAudioPlayback();
  renderNow();
});

dom.savePngBtn.addEventListener("click", async () => {
  await renderNow(true);
  dom.canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeVideo.id}-f${String(currentFrame).padStart(4, "0")}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setStatus("statusPngSaved", { frame: currentFrame });
  }, "image/png");
});

// Scene sliders
const bindEnvSlider = (el, outEl, key, fmt) => {
  el.addEventListener("input", () => {
    const v = Number(el.value);
    outEl.textContent = fmt(v);
    directorState.envOverrides = {
      ...(directorState.envOverrides || activeVideo.filmMeta.defaultEnv),
      [key]: v,
    };
    renderNow();
  });
};
bindEnvSlider(dom.envSun, dom.envSunVal, "sunElevation", (v) => v.toFixed(2));
bindEnvSlider(dom.envSwell, dom.envSwellVal, "swellHeight", (v) => `${v.toFixed(2)} m`);
bindEnvSlider(dom.envWind, dom.envWindVal, "windSpeed", (v) => `${v.toFixed(1)} m/s`);
bindEnvSlider(dom.envFog, dom.envFogVal, "fogScale", (v) => `${v.toFixed(2)}×`);
bindEnvSlider(dom.envLantern, dom.envLanternVal, "lanternGlow", (v) => v.toFixed(2));

dom.envResetBtn.addEventListener("click", () => {
  directorState.envOverrides = null;
  const d = activeVideo.filmMeta.defaultEnv;
  dom.envSun.value = String(d.sunElevation); dom.envSunVal.textContent = d.sunElevation.toFixed(2);
  dom.envSwell.value = String(d.swellHeight); dom.envSwellVal.textContent = `${d.swellHeight.toFixed(2)} m`;
  dom.envWind.value = String(d.windSpeed); dom.envWindVal.textContent = `${d.windSpeed.toFixed(1)} m/s`;
  dom.envFog.value = String(d.fogScale); dom.envFogVal.textContent = `${d.fogScale.toFixed(2)}×`;
  dom.envLantern.value = String(d.lanternGlow); dom.envLanternVal.textContent = d.lanternGlow.toFixed(2);
  renderNow();
});

dom.modelResetBtn?.addEventListener("click", () => {
  const def = activeVideo.filmMeta?.defaultOrbit;
  directorState.activeModelId = null;
  directorState.cameraMode = "script";
  if (def) {
    directorState.orbitGoal = {
      yaw: def.yaw,
      pitch: def.pitch,
      radius: def.radius,
      target: [...def.target],
    };
  }
  updateActiveChoiceButtons();
  renderNow();
});

// Lens sliders
const bindLensSlider = (el, outEl, key, fmt) => {
  el.addEventListener("input", () => {
    const v = Number(el.value);
    outEl.textContent = fmt(v);
    directorState.lensOverrides = { ...(directorState.lensOverrides || {}), [key]: v };
    renderNow();
  });
};
bindLensSlider(dom.lensFocal, dom.lensFocalVal, "focalMm", (v) => `${Math.round(v)} mm`);
bindLensSlider(dom.lensFocus, dom.lensFocusVal, "focusDistance", (v) => `${v.toFixed(1)} m`);
bindLensSlider(dom.lensAperture, dom.lensApertureVal, "apertureBlur", (v) => v.toFixed(2));
bindLensSlider(dom.lensExposure, dom.lensExposureVal, "exposure", (v) => v.toFixed(2));
bindLensSlider(dom.lensGtao, dom.lensGtaoVal, "gtaoStrength", (v) => v.toFixed(2));

dom.lensResetBtn.addEventListener("click", () => {
  directorState.lensPresetId = null;
  directorState.lensOverrides = null;
  updateActiveChoiceButtons();
  renderNow();
});

// Keyboard shortcuts
window.addEventListener("keydown", (e) => {
  if (e.target && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
  if (e.code === "Space") {
    e.preventDefault();
    dom.playBtn.click();
  } else if (e.key === "d" || e.key === "D" || e.key === "Escape") {
    setDrawerOpen(dom.drawer.hidden);
  } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
    e.preventDefault();
    playing = false;
    dom.playBtn.textContent = t("play");
    stopAudio();
    const step = (e.shiftKey ? 10 : 1) * (e.key === "ArrowRight" ? 1 : -1);
    currentFrame = ((currentFrame + step) % config.totalFrames + config.totalFrames) % config.totalFrames;
    currentTimeSec = currentFrame / config.fps;
    updateTimelineUI();
    renderNow();
  }
});

// Responsive full-viewport resize handler
let resizeTimer = 0;
window.addEventListener("resize", () => {
  if (isRenderMode || !config) return;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(async () => {
    const { width, height } = computeViewportResolution();
    await runtime.resizeViewport(width, height);
    config = { ...runtime.config };
    setStatus("statusReady", { backend: runtime.backend.toUpperCase(), width, height });
    renderNow();
  }, 60);
});

// Automation & Inspection Hook (keeps verify.mjs & Look-Dev inspection tools working seamlessly!)
window.__funVideoStudio = {
  get meta() {
    return config ? { id: activeVideo.id, ...config } : null;
  },
  get backend() {
    return runtime.backend;
  },
  async selectVideoById(id) {
    const found = getVideoById(id);
    if (found && found.id !== activeVideo.id) {
      activeVideo = found;
      const { width, height } = computeViewportResolution();
      config = await runtime.loadVideo(activeVideo, { width, height });
    }
    await renderNow(true);
    return { id: activeVideo.id, ...config };
  },
  setDirector(patch) {
    Object.assign(directorState, patch);
    updateActiveChoiceButtons();
    return renderNow(true);
  },
  async focusModel(modelId) {
    if (!focusModelById(modelId, true)) return false;
    await renderNow(true);
    return true;
  },
  async seekFrame(frameIndex) {
    playing = false;
    currentFrame = Math.max(0, Math.min((config?.totalFrames || 1) - 1, Math.round(frameIndex)));
    currentTimeSec = currentFrame / (config?.fps || 30);
    updateTimelineUI();
    await renderNow(true);
    return currentFrame;
  },
  async sampleFrameStats(frameIndex) {
    await this.seekFrame(frameIndex);
    const rgba = await runtime.readFrameRGBA();
    let rSum = 0, gSum = 0, bSum = 0, minLuma = 255, maxLuma = 0, samples = 0;
    for (let i = 0; i < rgba.length; i += 64) {
      const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      rSum += r; gSum += g; bSum += b;
      if (luma < minLuma) minLuma = luma;
      if (luma > maxLuma) maxLuma = luma;
      samples++;
    }
    return {
      frame: frameIndex,
      width: config.width,
      height: config.height,
      meanR: rSum / samples,
      meanG: gSum / samples,
      meanB: bSum / samples,
      contrast: maxLuma - minLuma,
    };
  },
};

// Boot Native WebGPU Fullscreen Cinema Studio!
async function boot() {
  applyLocale();
  const preferBackend = urlParams.get("backend") || null;
  const initRes = await runtime.init({ preferBackend });

  if (!initRes.ok) {
    dom.overlay.hidden = false;
    document.body.dataset.studioReady = "unsupported";
    return;
  }

  const { width, height } = computeViewportResolution();
  config = await runtime.loadVideo(activeVideo, { width, height });
  document.body.dataset.studioBackend = runtime.backend;
  dom.backendBadge.textContent = runtime.backend === "webgpu" ? "WebGPU" : "WebGL2";
  setStatus("statusReady", { backend: dom.backendBadge.textContent, width: config.width, height: config.height });

  if (urlParams.get("drawer") === "1") {
    setDrawerOpen(true);
  }
  const urlModel = urlParams.get("model");
  if (urlModel) {
    focusModelById(urlModel, true);
  }

  buildDirectorLists();
  updateTimelineUI();
  await renderNow(true);
  document.body.dataset.studioReady = "true";

  if (!isRenderMode) {
    rafId = requestAnimationFrame(tick);
  }
}

boot().catch((err) => {
  dom.overlay.hidden = false;
  dom.overlayTitle.textContent = "Studio initialization failed";
  dom.overlayBody.textContent = err?.message || String(err);
  document.body.dataset.studioReady = "error";
});
