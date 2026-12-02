// Interactive 360° 3D Asset Turntable Inspector (/assets)
// Showcases Paper Town's architectural props, vehicles, and street/indoor items
// using the exact same WorldWebGPURenderer / WebGL2LineRenderer as /world.

import { Drawing, makeCamera } from "../show/draw.js";
import { clamp } from "../show/math.js";
import { detectLocale } from "../locale.js";
import { PALETTE, WORLD_LOOK, tint } from "./palette.js";
import { WorldWebGPURenderer } from "./gfx-webgpu.js";
import { WebGL2LineRenderer } from "./gfx-webgl2.js";
import {
  drawBusSign,
  drawCafeSet,
  drawDeskLamp,
  drawMug,
  drawNaturalTree,
  drawPostbox,
  drawPottedPlant,
  drawSlattedBench,
  drawSwanLamp,
  drawTelescope,
  drawTownhouse,
  drawYellowBus,
} from "./props.js";

const CATEGORIES = [
  { id: "all", label: { zh: "全部", en: "All" } },
  { id: "arch", label: { zh: "建筑与车辆", en: "Buildings & Bus" } },
  { id: "street", label: { zh: "街头小品", en: "Street Props" } },
  { id: "indoor", label: { zh: "室内道具", en: "Indoor" } },
];

const UI_COPY = {
  zh: {
    pageTitle: "3D 资产库",
    navHome: "首页",
    navCharacters: "纸片居民",
    navWorld: "进入小镇 →",
    langBtn: "EN",
    spinOn: "自动旋转：开",
    spinOff: "自动旋转：关",
    resetView: "重置视角",
  },
  en: {
    pageTitle: "3D Assets",
    navHome: "Home",
    navCharacters: "Characters",
    navWorld: "Enter World →",
    langBtn: "中",
    spinOn: "Auto-Spin: On",
    spinOff: "Auto-Spin: Off",
    resetView: "Reset View",
  },
};

export const ASSET_CATALOG = [
  {
    id: "bus",
    cat: "arch",
    name: { zh: "7 路小黄巴", en: "Route 7 Yellow Bus" },
    desc: { zh: "横向真圆柱轮胎、白色轮毂、双后视镜、折叠乘客门、雨刮器与车顶空调舱。", en: "Cylindrical tires, steel rims, side mirrors, folding passenger door, wipers, and roof AC." },
    dist: 11.5,
    targetY: 1.45,
    gridR: 5.0,
    draw(d) { drawYellowBus(d, 0, 0); },
  },
  {
    id: "townhouse",
    cat: "arch",
    name: { zh: "联排街屋", en: "Townhouse Facade" },
    desc: { zh: "暖白墙面配石色勒脚、挑出坡屋顶、窗侧百叶窗、条纹遮阳篷与带门把手木门。", en: "Warm-ivory walls, stone plinth, projecting gable eaves, shutters, striped awning, and paneled door." },
    dist: 12.5,
    targetY: 2.8,
    gridR: 5.5,
    draw(d) {
      drawTownhouse(d, {
        x: 0, w: 6.8, h: 4.6, d: 5.0, gable: 1.3,
        roof: PALETTE.terracotta, door: PALETTE.yellow, awning: PALETTE.orange, shutter: tint(PALETTE.blue, 0.75),
      }, -2.5);
    },
  },
  {
    id: "tree",
    cat: "arch",
    name: { zh: "层叠乔木", en: "Layered Tree" },
    desc: { zh: "收细树干与根部扩张、三向分叉枝干及干净层叠树冠。", en: "Tapered trunk with root flare, 3-way forked branches, and clean tiered foliage." },
    dist: 7.2,
    targetY: 2.1,
    gridR: 2.4,
    draw(d) { drawNaturalTree(d, 0, 0, 4.4, 1.3, PALETTE.softGreen); },
  },
  {
    id: "postbox",
    cat: "street",
    name: { zh: "圆顶陶土邮筒", en: "Terracotta Postbox" },
    desc: { zh: "石座圆柱筒身、圆顶帽檐、投信口与白色收信时刻牌。", en: "Cylindrical street postbox with domed cap, mail slot, and schedule plate." },
    dist: 2.6,
    targetY: 0.72,
    gridR: 1.0,
    draw(d) { drawPostbox(d, 0, 0); },
  },
  {
    id: "lamp",
    cat: "street",
    name: { zh: "鹅颈路灯", en: "Swan-Neck Streetlamp" },
    desc: { zh: "阶梯铸铁灯座、收细灯柱、平滑弯臂与蓝色钟形灯罩。", en: "Stepped pedestal base, tapered column, curved swan-neck arm, and bell shade." },
    dist: 6.4,
    targetY: 2.25,
    gridR: 1.8,
    draw(d) { drawSwanLamp(d, 0, 0, 1); },
  },
  {
    id: "bench",
    cat: "street",
    name: { zh: "木条扶手长椅", en: "Slatted Park Bench" },
    desc: { zh: "3 根座面木条、2 根靠背木条与铁艺弯腿扶手。", en: "Three horizontal seat slats, twin backrest slats, and curved iron armrests." },
    dist: 3.8,
    targetY: 0.52,
    gridR: 1.8,
    draw(d) { drawSlattedBench(d, 0, 0, 0, 0, 2.4); },
  },
  {
    id: "cafe",
    cat: "street",
    name: { zh: "露天咖啡座", en: "Bistro Cafe Set" },
    desc: { zh: "八角伞骨双色遮阳伞、圆底咖啡桌、杯碟与两把木条靠背椅。", en: "Ribbed octagonal parasol, pedestal bistro table, cup & saucer, and slatted chairs." },
    dist: 5.0,
    targetY: 1.25,
    gridR: 2.2,
    draw(d) { drawCafeSet(d, 0, 0, PALETTE.yellow); },
  },
  {
    id: "bus-sign",
    cat: "street",
    name: { zh: "公交站牌", en: "Bus Stop Sign" },
    desc: { zh: "带 7 路小巴士图示的蓝底圆角牌与平视时刻表橱窗。", en: "Cobalt bus-stop header plate with mini bus icon and eye-level timetable frame." },
    dist: 4.0,
    targetY: 1.35,
    gridR: 1.2,
    draw(d) { drawBusSign(d, 0, 0); },
  },
  {
    id: "telescope",
    cat: "street",
    name: { zh: "三脚架望远镜", en: "Tripod Telescope" },
    desc: { zh: "观景高台用的三脚架双节望远镜，配黄铜遮光罩与目镜。", en: "Observation telescope on a 3-legged tripod with brass lens hood and eyepiece." },
    dist: 2.5,
    targetY: 0.78,
    gridR: 1.0,
    draw(d) { drawTelescope(d, 0, 0, 0); },
  },
  {
    id: "desk-lamp",
    cat: "indoor",
    name: { zh: "铰链台灯", en: "Articulated Desk Lamp" },
    desc: { zh: "配重圆座、双折金属臂、肘部关节与明黄锥形灯罩。", en: "Weighted base, articulated two-segment arm, elbow joint, and yellow cone shade." },
    dist: 1.4,
    targetY: 0.3,
    gridR: 0.55,
    draw(d) { drawDeskLamp(d, 0, 0, 0); },
  },
  {
    id: "mug",
    cat: "indoor",
    name: { zh: "带把手马克杯", en: "Ceramic Mug & Saucer" },
    desc: { zh: "纸白杯碟配朱橙色马克杯与弧形 C 字把手。", en: "Paper-white saucer paired with an orange ceramic mug and curved C-handle." },
    dist: 0.75,
    targetY: 0.08,
    gridR: 0.35,
    draw(d) { drawMug(d, 0, 0, 0, PALETTE.orange); },
  },
  {
    id: "plant",
    cat: "indoor",
    name: { zh: "陶盆绿植", en: "Terracotta Potted Plant" },
    desc: { zh: "翻边陶土花盆与五片舒展的扇形手绘叶片。", en: "Flared terracotta pot with five fanned botanical leaf blades." },
    dist: 1.85,
    targetY: 0.42,
    gridR: 0.75,
    draw(d) { drawPottedPlant(d, 0, 0, 0, 1.0); },
  },
];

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

function drawTurntable(d, r) {
  const step = Math.max(0.25, Math.round((r / 3) * 4) / 4);
  const extent = Math.ceil(r / step) * step;
  const ring = d.ringPoints([0, 0.004, 0], r, [1, 0, 0], [0, 0, 1], 36);
  d.poly(ring, tint(PALETTE.tone, 0.35, d.look.paper));
  d.stroke([...ring, ring[0]], { width: 0.65, alpha: 0.55 });
  for (let x = -extent; x <= extent + 1e-4; x += step) {
    const h = Math.sqrt(Math.max(0, r * r - x * x));
    if (h > 0.05) {
      d.line([x, 0.006, -h], [x, 0.006, h], { width: 0.35, alpha: 0.22 });
      d.line([-h, 0.006, x], [h, 0.006, x], { width: 0.35, alpha: 0.22 });
    }
  }
}

async function bootAssets() {
  const canvas = document.getElementById("asset-canvas");
  const filtersEl = document.getElementById("filters");
  const listEl = document.getElementById("asset-list");
  const titleEl = document.getElementById("asset-title");
  const descEl = document.getElementById("asset-desc");
  const metricsEl = document.getElementById("metrics");
  const spinBtn = document.getElementById("spin-btn");
  const resetBtn = document.getElementById("reset-btn");
  const langBtn = document.getElementById("lang-btn");

  let lang = localStorage.getItem("fundev-lang") || detectLocale();
  let activeCat = "all";
  let activeAsset = ASSET_CATALOG[0];
  let reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  let autoSpin = !reducedMotion;

  let yaw = 0.68;
  let pitch = 0.24;
  let zoom = 1.0;

  const renderer = await initRenderer(canvas);

  function selectAsset(asset) {
    activeAsset = asset;
    yaw = 0.68;
    pitch = 0.24;
    zoom = 1.0;
    syncInfo();
    renderList();
  }

  function syncInfo() {
    const c = UI_COPY[lang] || UI_COPY.zh;
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
    for (const el of document.querySelectorAll("[data-i18n]")) {
      const k = el.dataset.i18n;
      if (c[k]) el.textContent = c[k];
    }
    langBtn.textContent = c.langBtn;
    spinBtn.textContent = autoSpin ? c.spinOn : c.spinOff;
    spinBtn.classList.toggle("active", autoSpin);
    titleEl.textContent = activeAsset.name[lang] || activeAsset.name.zh;
    descEl.textContent = activeAsset.desc[lang] || activeAsset.desc.zh;
  }

  function renderFilters() {
    filtersEl.innerHTML = "";
    for (const cat of CATEGORIES) {
      const count = cat.id === "all" ? ASSET_CATALOG.length : ASSET_CATALOG.filter((a) => a.cat === cat.id).length;
      const b = document.createElement("button");
      b.type = "button";
      b.className = `filter-btn${cat.id === activeCat ? " active" : ""}`;
      b.textContent = `${cat.label[lang] || cat.label.zh} (${count})`;
      b.addEventListener("click", () => {
        activeCat = cat.id;
        renderFilters();
        renderList();
      });
      filtersEl.appendChild(b);
    }
  }

  function renderList() {
    listEl.innerHTML = "";
    const items = activeCat === "all" ? ASSET_CATALOG : ASSET_CATALOG.filter((a) => a.cat === activeCat);
    for (const item of items) {
      const catLabel = CATEGORIES.find((c) => c.id === item.cat)?.label[lang] || item.cat;
      const b = document.createElement("button");
      b.type = "button";
      b.className = `asset-item${item.id === activeAsset.id ? " active" : ""}`;
      b.setAttribute("role", "option");
      b.setAttribute("aria-selected", item.id === activeAsset.id ? "true" : "false");
      b.innerHTML = `<span class="asset-item-name">${item.name[lang] || item.name.zh}</span><span class="asset-item-tag">${catLabel}</span>`;
      b.addEventListener("click", () => selectAsset(item));
      listEl.appendChild(b);
    }
  }

  spinBtn.addEventListener("click", () => {
    autoSpin = !autoSpin;
    syncInfo();
  });
  resetBtn.addEventListener("click", () => {
    yaw = 0.68;
    pitch = 0.24;
    zoom = 1.0;
  });
  langBtn.addEventListener("click", () => {
    lang = lang === "zh" ? "en" : "zh";
    try { localStorage.setItem("fundev-lang", lang); } catch {}
    syncInfo();
    renderFilters();
    renderList();
  });

  let dragging = false;
  let lastPt = null;
  canvas.addEventListener("pointerdown", (e) => {
    dragging = true;
    lastPt = [e.clientX, e.clientY];
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragging || !lastPt) return;
    const dx = e.clientX - lastPt[0];
    const dy = e.clientY - lastPt[1];
    lastPt = [e.clientX, e.clientY];
    yaw -= dx * 0.008;
    pitch = clamp(pitch + dy * 0.006, 0.04, 1.25);
  });
  const endDrag = () => { dragging = false; lastPt = null; };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    zoom = clamp(zoom * (1 + e.deltaY * 0.0012), 0.45, 2.2);
  }, { passive: false });

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }
  window.addEventListener("resize", resize);
  resize();
  syncInfo();
  renderFilters();
  renderList();

  window.__ASSETS__ = {
    get backend() { return renderer.backend; },
    get count() { return ASSET_CATALOG.length; },
    selectById(id) {
      const found = ASSET_CATALOG.find((a) => a.id === id);
      if (found) selectAsset(found);
    },
  };

  let lastTs = performance.now();
  let t = 0;
  function tick(ts) {
    resize();
    const dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;
    t += dt;
    if (autoSpin && !dragging) yaw += dt * 0.35;

    const r = activeAsset.dist * zoom;
    const cp = Math.cos(pitch);
    const eye = [Math.sin(yaw) * cp * r, activeAsset.targetY + Math.sin(pitch) * r, Math.cos(yaw) * cp * r];
    const target = [0, activeAsset.targetY, 0];
    const aspect = canvas.width / Math.max(1, canvas.height);
    const cam = makeCamera({ eye, target, fov: 38, aspect });

    const d = new Drawing(WORLD_LOOK, cam, t);
    drawTurntable(d, activeAsset.gridR);
    activeAsset.draw(d, t);
    const frame = d.frame();
    renderer.render(canvas.width, canvas.height, frame);

    metricsEl.textContent = `${renderer.backend} · ${Math.round(frame.fillCount / 3)} tris · ${frame.segCount} ink segs`;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

bootAssets().catch((err) => {
  console.error(err);
  const m = document.getElementById("metrics");
  if (m) m.textContent = `Renderer error: ${err.message}`;
});
