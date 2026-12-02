// Dedicated 360° Parametric Character Lab & Citizen Roster (/characters)
// Powered by site/show/character.js, site/world/npcs.js, and WebGPU / WebGL2 renderer.

import { Drawing, makeCamera } from "../show/draw.js";
import { clamp } from "../show/math.js";
import { drawJoints, outfit } from "../show/cast.js";
import { makeFigure, makePath, solvePose, walkPose } from "../show/figure.js";
import {
  CHAR_PALETTE,
  OPTIONS,
  ROLES,
  applyRoleTemplate,
  buildCharacter,
  decodeRecipe,
  encodeRecipe,
  getRole,
  normalizeRecipe,
  randomizeRecipe,
} from "../show/character.js";
import {
  BASE_NPCS,
  MAX_CUSTOM_CITIZENS,
  addCustomCitizen,
  loadCustomCitizens,
  removeCustomCitizen,
  sitPose,
  standPose,
} from "./npcs.js";
import { detectLocale } from "../locale.js";
import { PALETTE, WORLD_LOOK, tint } from "./palette.js";
import { WorldWebGPURenderer } from "./gfx-webgpu.js";
import { WebGL2LineRenderer } from "./gfx-webgl2.js";

const FILTERS = [
  { id: "all", label: { zh: "全部", en: "All" } },
  { id: "daily", label: { zh: "日常职业", en: "Everyday" } },
  { id: "whimsy", label: { zh: "跨次元", en: "Whimsy" } },
];

const POSE_MODES = [
  { id: "stand", zh: "站立", en: "Stand" },
  { id: "walk", zh: "行走", en: "Walk" },
  { id: "sit", zh: "坐姿", en: "Sit" },
  { id: "wave", zh: "挥手", en: "Wave" },
];

const UI_COPY = {
  zh: {
    pageTitle: "纸片居民 & 捏人实验室",
    navHome: "首页",
    navAssets: "3D 资产库",
    navWorld: "进入小镇 →",
    langBtn: "EN",
    spinOn: "自动旋转：开",
    spinOff: "自动旋转：关",
    resetView: "重置视角",
    labTitle: "参数调校",
    randAll: "🎲 随机",
    randLook: "🎭 同职业换脸",
    copyUrl: "🔗 分享链接",
    copyJson: "📋 复制配方",
    sendToTown: "✨ 放入小镇",
    copiedUrl: "已复制分享链接",
    copiedJson: "已复制配方 JSON",
    sentTown: "已放入小镇！去 /world 看看",
    removedTown: "已从小镇移除",
    gIdentity: "身份与姓名",
    gBuild: "体型与比例",
    gHairHat: "发型与帽饰",
    gFace: "五官与表情",
    gOutfit: "穿搭与鞋履",
    gGear: "配饰与手持物",
    gVibe: "姿态与性格",
    dailyRoles: "日常职业",
    whimsyRoles: "跨次元彩蛋",
    nameLbl: "名字",
    seedLbl: "随机种子（回车生成）",
    shapeLbl: "躯干廓形",
    sizeLbl: "身高",
    headLbl: "头身比",
    legsLbl: "腿长",
    armsLbl: "臂长",
    hairStyleLbl: "发型",
    hairColorLbl: "发色",
    hatStyleLbl: "帽饰 / 头盔",
    hatColorLbl: "帽子主色",
    hatAccentLbl: "帽子点缀",
    eyesLbl: "眼型",
    smileLbl: "微笑度",
    browLbl: "眉毛情绪",
    blushLbl: "腮红",
    facialHairLbl: "胡须",
    eyewearLbl: "眼镜 / 眼罩",
    topLbl: "上装 / 外套",
    sleevesLbl: "衣袖",
    bottomLbl: "下装",
    shoesLbl: "鞋履",
    topColorLbl: "上装颜色",
    bottomColorLbl: "下装颜色",
    accentColorLbl: "点缀 / 围巾 / 道具色",
    shoeColorLbl: "鞋子颜色",
    neckLbl: "颈饰 / 披风",
    backLbl: "背包",
    propLbl: "手持道具",
    habitLbl: "待机小动作",
    leanLbl: "前倾 / 驼背",
    tempoLbl: "动作节奏",
    bounceLbl: "弹跳活力",
    armSwingLbl: "摆臂幅度",
    savedHeader: "已放入小镇的自定义居民",
  },
  en: {
    pageTitle: "Citizens & Character Lab",
    navHome: "Home",
    navAssets: "3D Assets",
    navWorld: "Enter World →",
    langBtn: "中",
    spinOn: "Auto-Spin: On",
    spinOff: "Auto-Spin: Off",
    resetView: "Reset View",
    labTitle: "Parameters",
    randAll: "🎲 Random",
    randLook: "🎭 Reroll Look",
    copyUrl: "🔗 Share Link",
    copyJson: "📋 Copy JSON",
    sendToTown: "✨ Send to Town",
    copiedUrl: "Share link copied",
    copiedJson: "Recipe JSON copied",
    sentTown: "Added to Paper Town!",
    removedTown: "Removed from town",
    gIdentity: "Identity & Role",
    gBuild: "Body & Proportions",
    gHairHat: "Hair & Headwear",
    gFace: "Face & Expression",
    gOutfit: "Outfit & Shoes",
    gGear: "Gear & Held Props",
    gVibe: "Posture & Vibe",
    dailyRoles: "Everyday Roles",
    whimsyRoles: "Cross-Genre Whimsy",
    nameLbl: "Name",
    seedLbl: "Seed (Enter to roll)",
    shapeLbl: "Torso Shape",
    sizeLbl: "Height",
    headLbl: "Head Ratio",
    legsLbl: "Leg Length",
    armsLbl: "Arm Length",
    hairStyleLbl: "Hairstyle",
    hairColorLbl: "Hair Color",
    hatStyleLbl: "Hat / Helmet",
    hatColorLbl: "Hat Color",
    hatAccentLbl: "Hat Accent",
    eyesLbl: "Eyes",
    smileLbl: "Smile",
    browLbl: "Brow",
    blushLbl: "Rosy Cheeks",
    facialHairLbl: "Facial Hair",
    eyewearLbl: "Eyewear",
    topLbl: "Top / Outerwear",
    sleevesLbl: "Sleeves",
    bottomLbl: "Bottoms",
    shoesLbl: "Shoes",
    topColorLbl: "Top Color",
    bottomColorLbl: "Bottom Color",
    accentColorLbl: "Accent / Gear Color",
    shoeColorLbl: "Shoe Color",
    neckLbl: "Neckwear / Cape",
    backLbl: "Back Gear",
    propLbl: "Held Prop",
    habitLbl: "Idle Habit",
    leanLbl: "Posture Lean",
    tempoLbl: "Tempo",
    bounceLbl: "Bounce",
    armSwingLbl: "Arm Swing",
    savedHeader: "Custom Citizens in Town",
  },
};

const TREADMILL_PATH = makePath([[0, -40], [0, 40]]);

const PRESETS = BASE_NPCS.map((npc) => {
  const role = getRole(npc.role);
  return {
    id: npc.id,
    group: role.group,
    roleId: role.id,
    recipe: npc.recipe,
    name: npc.character.name,
    roleName: role.name,
  };
});

function compileRecipe(recipe) {
  const clean = normalizeRecipe(recipe);
  const char = buildCharacter(clean);
  const wear = outfit(char, "mixed");
  const fig = makeFigure(wear.build);
  return { recipe: clean, char, fig, body: wear.body };
}

function drawParametricCharacter(d, compiled, t, poseMode = "stand") {
  const { char, fig, body } = compiled;
  const poseAt = (time) => {
    if (poseMode === "walk") {
      const speed = char.rhythm?.walkSpeed ?? 1.25;
      const dist = 2 + ((time * speed) % 72);
      const energy = Math.max(0.25, char.rhythm?.armSwing ?? 0.9);
      const raw = walkPose(fig, TREADMILL_PATH, dist, energy, { stride: 0.54 * (char.rhythm?.stride ?? 1) });
      const dx = raw.pelvis[0];
      const dz = raw.pelvis[2];
      const recenter = (p) => [p[0] - dx, p[1], p[2] - dz];
      return {
        ...raw,
        pelvis: recenter(raw.pelvis),
        footL: recenter(raw.footL),
        footR: recenter(raw.footR),
        handL: recenter(raw.handL),
        handR: recenter(raw.handR),
        face: {
          smile: char.face?.smile ?? 0,
          open: 0,
          eyes: char.face?.eyes ?? 1,
          eyeStyle: char.face?.eyeStyle,
          brow: char.face?.brow ?? 0,
          blush: char.face?.blush,
          facialHair: char.face?.facialHair,
        },
      };
    }
    if (poseMode === "sit") {
      return sitPose(fig, char, 0, 0, 0, 0, time);
    }
    return standPose(fig, char, 0, 0, 0, 0, time, poseMode === "wave" ? 1 : 0);
  };

  const pose = poseAt(t);
  const joints = solvePose(fig, pose);
  const enriched = { ...pose, head: joints.head, chest: joints.chest };
  const past = (dt) => {
    const pp = poseAt(Math.max(0, t - dt));
    const pj = solvePose(fig, pp);
    return { ...pp, head: pj.head, chest: pj.chest };
  };
  drawJoints(d, fig, char, body, joints, { pose: enriched, past, wind: [0.3, 0, 0.1] });
}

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
  const step = 0.25;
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

async function bootCharacters() {
  const canvas = document.getElementById("char-canvas");
  const filtersEl = document.getElementById("filters");
  const listEl = document.getElementById("preset-list");
  const titleEl = document.getElementById("char-title");
  const metricsEl = document.getElementById("metrics");
  const spinBtn = document.getElementById("spin-btn");
  const resetBtn = document.getElementById("reset-btn");
  const langBtn = document.getElementById("lang-btn");

  const labBodyEl = document.getElementById("lab-body");
  const labPosesEl = document.getElementById("lab-poses");
  const labToastEl = document.getElementById("lab-toast");
  const labSavedEl = document.getElementById("lab-saved");
  const labRandAllBtn = document.getElementById("lab-rand-all");
  const labRandLookBtn = document.getElementById("lab-rand-look");
  const labCopyUrlBtn = document.getElementById("lab-copy-url");
  const labCopyJsonBtn = document.getElementById("lab-copy-json");
  const labSendBtn = document.getElementById("lab-send-world");

  let lang = localStorage.getItem("fundev-lang") || detectLocale();
  let activeFilter = "all";
  let activePresetId = PRESETS[0].id;
  let poseMode = "stand";
  let reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  let autoSpin = !reducedMotion;

  const params = new URLSearchParams(location.search);
  let initialRecipe = PRESETS[0].recipe;
  if (params.get("char")) {
    const decoded = decodeRecipe(params.get("char"));
    if (decoded) {
      initialRecipe = decoded;
      activePresetId = null;
    }
  } else if (params.get("seed")) {
    initialRecipe = randomizeRecipe(params.get("seed"));
    activePresetId = null;
  }

  let labRecipe = normalizeRecipe(initialRecipe);
  let labCompiled = compileRecipe(labRecipe);
  let yaw = 0.42;
  let pitch = 0.16;
  let zoom = 1.0;
  let toastTimer = null;

  const renderer = await initRenderer(canvas);

  function showToast(msg) {
    if (!labToastEl) return;
    labToastEl.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { labToastEl.textContent = ""; }, 2200);
  }

  function setLabRecipe(nextRecipe, rerenderPanel = true, presetId = null) {
    labRecipe = normalizeRecipe(nextRecipe);
    labCompiled = compileRecipe(labRecipe);
    if (presetId !== undefined) activePresetId = presetId;
    syncInfo();
    renderList();
    if (rerenderPanel) renderLabPanel();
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

    const role = getRole(labRecipe.role);
    const displayName = labRecipe.name[lang] || labRecipe.name.zh;
    titleEl.textContent = `${displayName} · ${role.name[lang] || role.name.zh}`;
    const savedCount = loadCustomCitizens().length;
    labSendBtn.textContent = `${c.sendToTown} (${savedCount}/${MAX_CUSTOM_CITIZENS})`;
  }

  function renderFilters() {
    filtersEl.innerHTML = "";
    for (const f of FILTERS) {
      const count = f.id === "all" ? PRESETS.length : PRESETS.filter((p) => p.group === f.id).length;
      const b = document.createElement("button");
      b.type = "button";
      b.className = `filter-btn${f.id === activeFilter ? " active" : ""}`;
      b.textContent = `${f.label[lang] || f.label.zh} (${count})`;
      b.addEventListener("click", () => {
        activeFilter = f.id;
        renderFilters();
        renderList();
      });
      filtersEl.appendChild(b);
    }
  }

  function renderList() {
    listEl.innerHTML = "";
    const items = activeFilter === "all" ? PRESETS : PRESETS.filter((p) => p.group === activeFilter);
    for (const item of items) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `preset-item${item.id === activePresetId ? " active" : ""}`;
      b.setAttribute("role", "option");
      b.setAttribute("aria-selected", item.id === activePresetId ? "true" : "false");
      b.innerHTML = `<span class="preset-item-name">${item.name[lang] || item.name.zh}</span><span class="preset-item-tag">${item.roleName[lang] || item.roleName.zh}</span>`;
      b.addEventListener("click", () => {
        setLabRecipe(item.recipe, true, item.id);
      });
      listEl.appendChild(b);
    }
  }

  function renderLabPoses() {
    labPosesEl.innerHTML = "";
    for (const p of POSE_MODES) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `lab-pose-btn${p.id === poseMode ? " active" : ""}`;
      b.textContent = p[lang] || p.zh;
      b.addEventListener("click", () => {
        poseMode = p.id;
        renderLabPoses();
      });
      labPosesEl.appendChild(b);
    }
  }

  function renderSavedList() {
    const c = UI_COPY[lang] || UI_COPY.zh;
    const saved = loadCustomCitizens();
    labSavedEl.innerHTML = "";
    syncInfo();
    if (!saved.length) return;
    const header = document.createElement("div");
    header.className = "lab-role-sub";
    header.textContent = `${c.savedHeader} (${saved.length}/${MAX_CUSTOM_CITIZENS})`;
    labSavedEl.appendChild(header);

    for (const entry of saved) {
      const role = getRole(entry.recipe.role);
      const row = document.createElement("div");
      row.className = "lab-saved-item";
      const loadBtn = document.createElement("button");
      loadBtn.type = "button";
      loadBtn.className = "lab-saved-load";
      loadBtn.textContent = `${entry.recipe.name[lang] || entry.recipe.name.zh} · ${role.name[lang] || role.name.zh}`;
      loadBtn.addEventListener("click", () => {
        setLabRecipe(entry.recipe, true, null);
      });
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "lab-saved-del";
      delBtn.setAttribute("aria-label", "Remove");
      delBtn.textContent = "×";
      delBtn.addEventListener("click", () => {
        removeCustomCitizen(entry.id);
        renderSavedList();
        showToast(c.removedTown);
      });
      row.append(loadBtn, delBtn);
      labSavedEl.appendChild(row);
    }
  }

  const openGroups = new Set(["identity", "outfit"]);

  function makeGroup(id, title, buildContent) {
    const det = document.createElement("details");
    det.className = "lab-group";
    det.open = openGroups.has(id);
    det.addEventListener("toggle", () => {
      if (det.open) openGroups.add(id);
      else openGroups.delete(id);
    });
    const sum = document.createElement("summary");
    sum.textContent = title;
    const body = document.createElement("div");
    body.className = "lab-group-content";
    buildContent(body);
    det.append(sum, body);
    return det;
  }

  function makeSelect(label, options, value, onChange) {
    const wrap = document.createElement("label");
    wrap.className = "lab-field";
    const row = document.createElement("span");
    row.className = "lab-field-row";
    row.textContent = label;
    const sel = document.createElement("select");
    sel.className = "lab-select";
    for (const opt of options) {
      const o = document.createElement("option");
      o.value = opt.id;
      o.textContent = opt[lang] || opt.zh;
      if (opt.id === value) o.selected = true;
      sel.appendChild(o);
    }
    sel.addEventListener("change", () => onChange(sel.value));
    wrap.append(row, sel);
    return wrap;
  }

  function makeRange(label, min, max, step, value, onChange) {
    const wrap = document.createElement("label");
    wrap.className = "lab-field";
    const row = document.createElement("span");
    row.className = "lab-field-row";
    const valSpan = document.createElement("strong");
    valSpan.textContent = Number(value).toFixed(2);
    row.append(document.createTextNode(label), valSpan);
    const inp = document.createElement("input");
    inp.type = "range";
    inp.className = "lab-range";
    inp.min = String(min);
    inp.max = String(max);
    inp.step = String(step);
    inp.value = String(value);
    inp.addEventListener("input", () => {
      const v = Number(inp.value);
      valSpan.textContent = v.toFixed(2);
      onChange(v);
    });
    wrap.append(row, inp);
    return wrap;
  }

  function makeSwatches(label, value, onChange) {
    const wrap = document.createElement("div");
    wrap.className = "lab-field";
    const row = document.createElement("span");
    row.className = "lab-field-row";
    row.textContent = label;
    const grid = document.createElement("div");
    grid.className = "lab-swatches";
    for (const col of CHAR_PALETTE) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `lab-swatch${col.id === value ? " active" : ""}`;
      b.style.background = col.hex;
      b.title = col[lang] || col.zh;
      b.setAttribute("aria-label", col[lang] || col.zh);
      b.addEventListener("click", () => onChange(col.id));
      grid.appendChild(b);
    }
    wrap.append(row, grid);
    return wrap;
  }

  function renderLabPanel() {
    const c = UI_COPY[lang] || UI_COPY.zh;
    const r = labRecipe;
    labBodyEl.innerHTML = "";

    labBodyEl.appendChild(makeGroup("identity", c.gIdentity, (el) => {
      const nameWrap = document.createElement("label");
      nameWrap.className = "lab-field";
      const nr = document.createElement("span");
      nr.className = "lab-field-row";
      nr.textContent = c.nameLbl;
      const nameInp = document.createElement("input");
      nameInp.className = "lab-input";
      nameInp.type = "text";
      nameInp.maxLength = 18;
      nameInp.value = r.name[lang] || r.name.zh;
      nameInp.addEventListener("input", () => {
        const val = nameInp.value.trim() || getRole(r.role).name[lang];
        setLabRecipe({ ...labRecipe, name: { zh: val, en: val } }, false, null);
      });
      nameWrap.append(nr, nameInp);
      el.appendChild(nameWrap);

      const seedWrap = document.createElement("label");
      seedWrap.className = "lab-field";
      const sr = document.createElement("span");
      sr.className = "lab-field-row";
      sr.textContent = c.seedLbl;
      const seedInp = document.createElement("input");
      seedInp.className = "lab-input";
      seedInp.type = "text";
      seedInp.value = r.seed;
      seedInp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") setLabRecipe(randomizeRecipe(seedInp.value.trim() || "paper"), true, null);
      });
      seedWrap.append(sr, seedInp);
      el.appendChild(seedWrap);

      for (const [grp, title] of [["daily", c.dailyRoles], ["whimsy", c.whimsyRoles]]) {
        const sub = document.createElement("div");
        sub.className = "lab-role-sub";
        sub.textContent = title;
        const chips = document.createElement("div");
        chips.className = "lab-chips";
        for (const role of ROLES.filter((x) => x.group === grp)) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = `lab-chip${role.id === r.role ? " active" : ""}`;
          b.textContent = role.name[lang] || role.name.zh;
          b.addEventListener("click", () => {
            setLabRecipe(applyRoleTemplate(labRecipe, role.id, { keepName: false }), true, null);
          });
          chips.appendChild(b);
        }
        el.append(sub, chips);
      }
    }));

    labBodyEl.appendChild(makeGroup("build", c.gBuild, (el) => {
      const shapeField = document.createElement("div");
      shapeField.className = "lab-field";
      const sr = document.createElement("span");
      sr.className = "lab-field-row";
      sr.textContent = c.shapeLbl;
      const chips = document.createElement("div");
      chips.className = "lab-chips";
      for (const sh of OPTIONS.shapes) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `lab-chip${sh.id === r.build.shape ? " active" : ""}`;
        b.textContent = sh[lang] || sh.zh;
        b.addEventListener("click", () => setLabRecipe({ ...labRecipe, build: { ...labRecipe.build, shape: sh.id } }, true, null));
        chips.appendChild(b);
      }
      shapeField.append(sr, chips);
      el.appendChild(shapeField);
      el.appendChild(makeRange(c.sizeLbl, 0.82, 1.18, 0.02, r.build.size, (v) => setLabRecipe({ ...labRecipe, build: { ...labRecipe.build, size: v } }, false, null)));
      el.appendChild(makeRange(c.headLbl, 0.85, 1.25, 0.02, r.build.head, (v) => setLabRecipe({ ...labRecipe, build: { ...labRecipe.build, head: v } }, false, null)));
      el.appendChild(makeRange(c.legsLbl, 0.82, 1.18, 0.02, r.build.legs, (v) => setLabRecipe({ ...labRecipe, build: { ...labRecipe.build, legs: v } }, false, null)));
      el.appendChild(makeRange(c.armsLbl, 0.85, 1.18, 0.02, r.build.arms, (v) => setLabRecipe({ ...labRecipe, build: { ...labRecipe.build, arms: v } }, false, null)));
    }));

    labBodyEl.appendChild(makeGroup("hairHat", c.gHairHat, (el) => {
      el.appendChild(makeSelect(c.hairStyleLbl, OPTIONS.hairStyles, r.hair.style, (v) => setLabRecipe({ ...labRecipe, hair: { ...labRecipe.hair, style: v } }, true, null)));
      el.appendChild(makeSwatches(c.hairColorLbl, r.hair.color, (v) => setLabRecipe({ ...labRecipe, hair: { ...labRecipe.hair, color: v } }, true, null)));
      el.appendChild(makeSelect(c.hatStyleLbl, OPTIONS.hatStyles, r.hat.style, (v) => setLabRecipe({ ...labRecipe, hat: { ...labRecipe.hat, style: v } }, true, null)));
      el.appendChild(makeSwatches(c.hatColorLbl, r.hat.color, (v) => setLabRecipe({ ...labRecipe, hat: { ...labRecipe.hat, color: v } }, true, null)));
      el.appendChild(makeSwatches(c.hatAccentLbl, r.hat.accent, (v) => setLabRecipe({ ...labRecipe, hat: { ...labRecipe.hat, accent: v } }, true, null)));
    }));

    labBodyEl.appendChild(makeGroup("face", c.gFace, (el) => {
      el.appendChild(makeSelect(c.eyesLbl, OPTIONS.eyeStyles, r.face.eyes, (v) => setLabRecipe({ ...labRecipe, face: { ...labRecipe.face, eyes: v } }, true, null)));
      el.appendChild(makeRange(c.smileLbl, -0.9, 1.0, 0.05, r.face.smile, (v) => setLabRecipe({ ...labRecipe, face: { ...labRecipe.face, smile: v } }, false, null)));
      el.appendChild(makeRange(c.browLbl, -1.0, 1.0, 0.1, r.face.brow, (v) => setLabRecipe({ ...labRecipe, face: { ...labRecipe.face, brow: v } }, false, null)));
      const blushLbl = document.createElement("label");
      blushLbl.className = "lab-check";
      const blushChk = document.createElement("input");
      blushChk.type = "checkbox";
      blushChk.checked = Boolean(r.face.blush);
      blushChk.addEventListener("change", () => setLabRecipe({ ...labRecipe, face: { ...labRecipe.face, blush: blushChk.checked } }, false, null));
      blushLbl.append(blushChk, document.createTextNode(c.blushLbl));
      el.appendChild(blushLbl);
      el.appendChild(makeSelect(c.facialHairLbl, OPTIONS.facialHair, r.face.facialHair, (v) => setLabRecipe({ ...labRecipe, face: { ...labRecipe.face, facialHair: v } }, true, null)));
      el.appendChild(makeSelect(c.eyewearLbl, OPTIONS.eyewear, r.face.eyewear, (v) => setLabRecipe({ ...labRecipe, face: { ...labRecipe.face, eyewear: v } }, true, null)));
    }));

    labBodyEl.appendChild(makeGroup("outfit", c.gOutfit, (el) => {
      el.appendChild(makeSelect(c.topLbl, OPTIONS.tops, r.outfit.top, (v) => setLabRecipe({ ...labRecipe, outfit: { ...labRecipe.outfit, top: v } }, true, null)));
      el.appendChild(makeSelect(c.sleevesLbl, OPTIONS.sleeves, r.outfit.sleeves, (v) => setLabRecipe({ ...labRecipe, outfit: { ...labRecipe.outfit, sleeves: v } }, true, null)));
      el.appendChild(makeSelect(c.bottomLbl, OPTIONS.bottoms, r.outfit.bottom, (v) => setLabRecipe({ ...labRecipe, outfit: { ...labRecipe.outfit, bottom: v } }, true, null)));
      el.appendChild(makeSelect(c.shoesLbl, OPTIONS.shoes, r.outfit.shoes, (v) => setLabRecipe({ ...labRecipe, outfit: { ...labRecipe.outfit, shoes: v } }, true, null)));
      el.appendChild(makeSwatches(c.topColorLbl, r.outfit.topColor, (v) => setLabRecipe({ ...labRecipe, outfit: { ...labRecipe.outfit, topColor: v } }, true, null)));
      el.appendChild(makeSwatches(c.bottomColorLbl, r.outfit.bottomColor, (v) => setLabRecipe({ ...labRecipe, outfit: { ...labRecipe.outfit, bottomColor: v } }, true, null)));
      el.appendChild(makeSwatches(c.accentColorLbl, r.outfit.accentColor, (v) => setLabRecipe({ ...labRecipe, outfit: { ...labRecipe.outfit, accentColor: v } }, true, null)));
      el.appendChild(makeSwatches(c.shoeColorLbl, r.outfit.shoeColor, (v) => setLabRecipe({ ...labRecipe, outfit: { ...labRecipe.outfit, shoeColor: v } }, true, null)));
    }));

    labBodyEl.appendChild(makeGroup("gear", c.gGear, (el) => {
      el.appendChild(makeSelect(c.neckLbl, OPTIONS.necks, r.gear.neck, (v) => setLabRecipe({ ...labRecipe, gear: { ...labRecipe.gear, neck: v } }, true, null)));
      el.appendChild(makeSelect(c.backLbl, OPTIONS.backs, r.gear.back, (v) => setLabRecipe({ ...labRecipe, gear: { ...labRecipe.gear, back: v } }, true, null)));
      el.appendChild(makeSelect(c.propLbl, OPTIONS.props, r.gear.prop, (v) => setLabRecipe({ ...labRecipe, gear: { ...labRecipe.gear, prop: v } }, true, null)));
    }));

    labBodyEl.appendChild(makeGroup("vibe", c.gVibe, (el) => {
      el.appendChild(makeSelect(c.habitLbl, OPTIONS.habits, r.vibe.habit, (v) => setLabRecipe({ ...labRecipe, vibe: { ...labRecipe.vibe, habit: v } }, true, null)));
      el.appendChild(makeRange(c.leanLbl, -0.1, 0.3, 0.02, r.vibe.lean, (v) => setLabRecipe({ ...labRecipe, vibe: { ...labRecipe.vibe, lean: v } }, false, null)));
      el.appendChild(makeRange(c.tempoLbl, 0.6, 1.5, 0.05, r.vibe.tempo, (v) => setLabRecipe({ ...labRecipe, vibe: { ...labRecipe.vibe, tempo: v } }, false, null)));
      el.appendChild(makeRange(c.bounceLbl, 0.0, 1.8, 0.1, r.vibe.bounce, (v) => setLabRecipe({ ...labRecipe, vibe: { ...labRecipe.vibe, bounce: v } }, false, null)));
      el.appendChild(makeRange(c.armSwingLbl, 0.0, 1.4, 0.1, r.vibe.armSwing, (v) => setLabRecipe({ ...labRecipe, vibe: { ...labRecipe.vibe, armSwing: v } }, false, null)));
    }));
  }

  labRandAllBtn.addEventListener("click", () => {
    const seed = `paper-${Math.random().toString(36).slice(2, 7)}`;
    setLabRecipe(randomizeRecipe(seed), true, null);
  });

  labRandLookBtn.addEventListener("click", () => {
    const seed = `look-${Math.random().toString(36).slice(2, 7)}`;
    setLabRecipe(randomizeRecipe(seed, { role: labRecipe.role, keepRoleTemplate: true }), true, null);
  });

  labCopyUrlBtn.addEventListener("click", async () => {
    const c = UI_COPY[lang] || UI_COPY.zh;
    const encoded = encodeRecipe(labRecipe);
    const url = `${location.origin}/characters?char=${encoded}`;
    history.replaceState(null, "", `?char=${encoded}`);
    try { await navigator.clipboard.writeText(url); } catch {}
    showToast(c.copiedUrl);
  });

  labCopyJsonBtn.addEventListener("click", async () => {
    const c = UI_COPY[lang] || UI_COPY.zh;
    try { await navigator.clipboard.writeText(JSON.stringify(labRecipe, null, 2)); } catch {}
    showToast(c.copiedJson);
  });

  labSendBtn.addEventListener("click", () => {
    const c = UI_COPY[lang] || UI_COPY.zh;
    addCustomCitizen(labRecipe);
    renderSavedList();
    showToast(c.sentTown);
  });

  spinBtn.addEventListener("click", () => {
    autoSpin = !autoSpin;
    syncInfo();
  });
  resetBtn.addEventListener("click", () => {
    yaw = 0.42;
    pitch = 0.16;
    zoom = 1.0;
  });
  langBtn.addEventListener("click", () => {
    lang = lang === "zh" ? "en" : "zh";
    try { localStorage.setItem("fundev-lang", lang); } catch {}
    syncInfo();
    renderFilters();
    renderList();
    renderLabPoses();
    renderLabPanel();
    renderSavedList();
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
  renderLabPoses();
  renderLabPanel();
  renderSavedList();

  window.__CHARACTERS__ = {
    get backend() { return renderer.backend; },
    get count() { return PRESETS.length; },
    get recipe() { return labRecipe; },
    setRole(roleId) {
      setLabRecipe(applyRoleTemplate(labRecipe, roleId, { keepName: false }), true, null);
    },
    setPose(mode) {
      poseMode = mode;
      renderLabPoses();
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

    const r = 3.3 * zoom;
    const cp = Math.cos(pitch);
    const eye = [Math.sin(yaw) * cp * r, 0.96 + Math.sin(pitch) * r, Math.cos(yaw) * cp * r];
    const target = [0, 0.96, 0];
    const aspect = canvas.width / Math.max(1, canvas.height);
    const cam = makeCamera({ eye, target, fov: 38, aspect });

    const d = new Drawing(WORLD_LOOK, cam, t);
    drawTurntable(d, 1.2);
    drawParametricCharacter(d, labCompiled, t, poseMode);
    const frame = d.frame();
    renderer.render(canvas.width, canvas.height, frame);

    metricsEl.textContent = `${renderer.backend} · ${Math.round(frame.fillCount / 3)} tris · ${frame.segCount} ink segs`;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

bootCharacters().catch((err) => {
  console.error(err);
  const m = document.getElementById("metrics");
  if (m) m.textContent = `Renderer error: ${err.message}`;
});
