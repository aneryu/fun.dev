// Fullscreen live 3D panoramic cover for the fun.dev homepage.
// Gently glides across Paper Town while keeping the upper-left warm paper sky clean for typography.

import { Drawing, makeCamera } from "./show/draw.js";
import { detectLocale } from "./locale.js";
import { WORLD_LOOK } from "./world/palette.js";
import { WorldWebGPURenderer } from "./world/gfx-webgpu.js";
import { WebGL2LineRenderer } from "./world/gfx-webgl2.js";
import { drawWorld } from "./world/zones/index.js";
import { drawNpcs } from "./world/npcs.js";
import { advanceSculpture } from "./world/zones/plaza.js";

const COPY = {
  zh: {
    sub: "一个可以走进来的手绘 3D 世界。",
    enter: "进入世界 →",
    characters: "纸片居民 ↗",
    assets: "3D 资产库 ↗",
    langBtn: "EN",
  },
  en: {
    sub: "Just for fun — an open hand-drawn 3D world you can walk into.",
    enter: "Enter World →",
    characters: "Characters ↗",
    assets: "3D Assets ↗",
    langBtn: "中",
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
            render(w, h, frame) {
              renderer.render(context.getCurrentTexture().createView(), w, h, frame);
            },
          };
        }
      }
    } catch (err) {
      console.warn("WebGPU init failed, using WebGL2:", err);
    }
  }
  const gl = new WebGL2LineRenderer(canvas);
  return {
    backend: "WebGL2",
    render(w, h, frame) { gl.render(w, h, frame); },
  };
}

async function bootHome() {
  const canvas = document.getElementById("home-stage");
  const langBtn = document.getElementById("lang-btn");
  let lang = localStorage.getItem("fundev-lang") || detectLocale();
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  function applyCopy() {
    const c = COPY[lang] || COPY.zh;
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
    for (const el of document.querySelectorAll("[data-i18n]")) {
      const k = el.dataset.i18n;
      if (c[k]) el.textContent = c[k];
    }
  }

  langBtn?.addEventListener("click", () => {
    lang = lang === "zh" ? "en" : "zh";
    try { localStorage.setItem("fundev-lang", lang); } catch {}
    applyCopy();
  });
  applyCopy();

  const renderer = await initRenderer(canvas);
  const state = { homeDoorOpen: true, homeDoorAnim: 1, sculptureAngle: 0, sculptureBoost: 0 };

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

  window.__HOME__ = { backend: renderer.backend };

  let lastTs = performance.now();
  // Start at t=11s so the Route 7 Yellow Bus is right in view along Main Street on load!
  let t = 11.0;

  function tick(ts) {
    const dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;
    if (!reducedMotion) t += dt;

    // Serene panoramic overlook camera: upper-left sky stays pure warm paper for typography,
    // while Main Street, Central Plaza, the Yellow Bus, and townhouses fill the lower two-thirds.
    const drift = reducedMotion ? 0 : Math.sin(t * 0.14) * 2.2;
    const eye = [0.6 + drift, 5.4, -18.2];
    const target = [2.4 + drift * 0.35, 2.75, 4.5];
    const aspect = canvas.width / Math.max(1, canvas.height);
    const cam = makeCamera({ eye, target, fov: 46, aspect });

    const d = new Drawing(WORLD_LOOK, cam, t);
    advanceSculpture(state, 1 / 60);
    drawWorld(d, t, state, null);
    drawNpcs(d, t, null, null);
    renderer.render(canvas.width, canvas.height, d.frame());
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

bootHome().catch(console.error);
