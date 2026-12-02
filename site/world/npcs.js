// Living parametric stick-figure citizens powered by site/show/character.js, cast.js, and figure.js.
// Includes classic named residents, role-based Paper Town citizens, whimsical easter-egg residents,
// and up to 5 user-created custom citizens saved via /assets Character Lab.

import { add, addScaled, normalize, scale, sub } from "../show/math.js";
import { facing, makeFigure, makePath, shoulderOf, solvePose, walkPose } from "../show/figure.js";
import { drawJoints, outfit } from "../show/cast.js";
import {
  CLASSIC_RECIPES,
  buildCharacter,
  getRole,
  normalizeRecipe,
  randomizeRecipe,
} from "../show/character.js";
import { EYE_HEIGHT } from "./client/view.js";

const UP = [0, 1, 0];
export const CUSTOM_CITIZENS_KEY = "fundev-custom-citizens";
export const MAX_CUSTOM_CITIZENS = 5;

// ---- Expressive Stand / Sit / Walk Poses driven by character.rhythm & posture -------------------

export function standPose(fig, char, x, y, z, yaw, t, wave = 0) {
  const { forward, right } = facing(yaw);
  const habit = char.rhythm?.habit || "sway";
  const tempo = char.rhythm?.tempo ?? 1.0;
  const phase = t * tempo + x * 0.7 + z * 0.3;

  let bob = Math.sin(phase * 2.1) * 0.014;
  let swayX = 0;
  let lean = (char.posture?.lean ?? 0) + Math.sin(phase * 1.1) * 0.02;
  let headTilt = Math.sin(phase * 0.9) * 0.05;
  let headYawOffset = 0;
  let footRLift = 0;

  if (habit === "bounce") {
    bob = Math.abs(Math.sin(phase * 3.1)) * 0.042;
    headTilt = Math.sin(phase * 3.1) * 0.06;
  } else if (habit === "sway") {
    swayX = Math.sin(phase * 1.4) * 0.045;
    headTilt = Math.sin(phase * 1.4) * 0.07;
  } else if (habit === "tap") {
    footRLift = Math.max(0, Math.sin(phase * 5.2)) * 0.055;
    bob = Math.sin(phase * 2.6) * 0.01;
  } else if (habit === "sigh") {
    const sigh = Math.sin(phase * 0.85);
    bob = -0.018 + sigh * 0.018;
    lean += 0.04 - sigh * 0.03;
    headTilt = -0.14 + sigh * 0.05;
  } else if (habit === "rock") {
    swayX = Math.sin(phase * 1.8) * 0.06;
    lean -= 0.03 + Math.cos(phase * 1.8) * 0.04;
    headTilt = 0.08 + Math.sin(phase * 1.8) * 0.08;
  } else if (habit === "fidget") {
    headYawOffset = Math.sin(phase * 2.3) * 0.42;
    bob = Math.sin(phase * 3.8) * 0.012;
  } else if (habit === "still") {
    bob = Math.sin(phase * 1.5) * 0.008;
    headTilt = Math.sin(phase * 0.6) * 0.025;
  }

  const px = x + right[0] * swayX;
  const pz = z + right[2] * swayX;
  const pose = {
    pelvis: [px, y + fig.leg * 0.955 + bob, pz],
    yaw,
    lean,
    headTilt,
    footL: [x - right[0] * 0.11, y, z - right[2] * 0.11],
    footR: [x + right[0] * 0.11, y + footRLift, z + right[2] * 0.11],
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

  if (Math.abs(headYawOffset) > 0.01) {
    const gf = facing(yaw + headYawOffset).forward;
    pose.gaze = normalize([gf[0], Math.sin(headTilt), gf[2]]);
  }

  const sh = shoulderOf(fig, pose);
  const armLen = fig.arm * 0.94;
  pose.handL = add(add(sh, scale(UP, -armLen)), add(scale(right, -0.14), scale(forward, 0.04)));
  pose.handR = add(add(sh, scale(UP, -armLen)), add(scale(right, 0.14), scale(forward, 0.04)));

  if (habit === "armsCrossed") {
    // Clean detective/observer pose: left hand raised forward-outward inspecting, right hand relaxed at hip
    pose.handL = add(sh, add(scale(UP, -fig.arm * 0.36), add(scale(right, -0.24), scale(forward, 0.28))));
    pose.handR = add(sh, add(scale(UP, -fig.arm * 0.68), add(scale(right, 0.22), scale(forward, 0.02))));
    pose.poleL = normalize(add(scale(right, -0.7), scale(UP, -0.6)));
    pose.poleR = normalize(add(scale(right, 0.8), scale(forward, -0.4)));
  } else if (habit === "rock") {
    // Gentle expressive sway with left hand slightly forward-outward (great for holding palette/props)
    const g = Math.sin(phase * 1.6) * 0.06;
    pose.handL = add(sh, add(scale(UP, -fig.arm * 0.56 + g), add(scale(right, -0.24), scale(forward, 0.22))));
    pose.handR = add(sh, add(scale(UP, -fig.arm * 0.78 - g), add(scale(right, 0.22), scale(forward, 0.1))));
    pose.poleL = normalize(add(scale(right, -0.6), scale(forward, -0.4)));
  } else if (habit === "fidget") {
    pose.handL = add(sh, add(scale(UP, -fig.arm * 0.78), add(scale(right, -0.17), scale(forward, 0.1))));
    pose.handR = add(sh, add(scale(UP, -fig.arm * 0.78), add(scale(right, 0.17), scale(forward, 0.1))));
  }

  if (wave > 0) {
    const w = Math.sin(t * 6.5) * 0.18 * wave;
    pose.handR = add(sh, add(scale(UP, 0.34), add(scale(right, 0.28 + w), scale(forward, 0.22))));
  }
  return pose;
}

export function sitPose(fig, char, x, y, z, yaw, t) {
  const { forward, right } = facing(yaw);
  const seatH = 0.44;
  const pose = {
    pelvis: [x, y + seatH + 0.06, z],
    yaw,
    lean: (char.posture?.lean ?? 0.08) + Math.sin(t * 1.2) * 0.03,
    headTilt: -0.08 + Math.sin(t * 0.8) * 0.04,
    kneeLift: 0.9,
    footL: add([x, y, z], add(scale(forward, 0.48), scale(right, -0.11))),
    footR: add([x, y, z], add(scale(forward, 0.48), scale(right, 0.11))),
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
  pose.handL = add(pose.pelvis, add(scale(forward, 0.28), add(scale(UP, 0.06), scale(right, -0.12))));
  pose.handR = add(pose.pelvis, add(scale(forward, 0.28), add(scale(UP, 0.06), scale(right, 0.12))));
  return pose;
}

// ---- Strolling Paths -----------------------------------------------------------------------------

// Strolling loop around Central Plaza (generous clearance from sculpture & planters)
const SUNNY_PATH = makePath([
  [4.2, -7.5],
  [8.5, -12.4],
  [13.4, -12.4],
  [13.2, -5.5],
  [8.0, -5.2],
  [4.2, -7.5],
]);

// Gentle pacing loop on the Overlook Terrace (clear of pergola posts & viewfinder)
const DRAMA_PATH = makePath([
  [-1.8, -21.8],
  [2.0, -21.8],
  [2.0, -24.8],
  [-1.8, -24.8],
  [-1.8, -21.8],
]);

function makeNpc(def) {
  const recipe = normalizeRecipe(def.recipe);
  const character = buildCharacter(recipe);
  const wear = outfit(character, "mixed");
  const fig = makeFigure(wear.build);
  return { ...def, recipe, character, fig, body: wear.body };
}

// ---- Built-in 12 Paper Town Citizens (6 Classics + 3 Daily Roles + 3 Whimsy Easter Eggs) --------

export const BASE_NPCS = [
  makeNpc({
    id: "cool",
    role: "student",
    recipe: CLASSIC_RECIPES.cool,
    basePos: [2.6, 0, 1.0],
    yaw: 0.25,
    mode: "stand",
    dialogue: {
      speaker: { zh: "淡定（蓝发耳机）", en: "Unbothered (Headphones)" },
      lines: [
        {
          zh: "「哦，你也出来了。7 路小黄巴每 30 秒准时路过，不过我其实没打算上车，就是喜欢听它刹车。」",
          en: "\"Oh, you came out too. Route 7 passes every 30 seconds. I'm not getting on — I just like the rhythm.\"",
        },
        {
          zh: "「你去过北边高台了吗？站在那边看太阳挂在山坡上，整个小镇像一张摊开的建筑手绘稿。」",
          en: "\"Have you climbed the north terrace yet? From up there the whole town looks like an architectural illustration.\"",
        },
      ],
    },
  }),
  makeNpc({
    id: "exact",
    role: "commuter",
    recipe: CLASSIC_RECIPES.exact,
    basePos: [7.25, 0, 1.15],
    yaw: -0.35,
    mode: "stand",
    dialogue: {
      speaker: { zh: "较真（眼镜）", en: "By the book (Glasses)" },
      lines: [
        {
          zh: "「根据站牌时刻表，上一班小黄巴在 0.3 秒前就应该进站了。哪怕这是画在纸上的世界，守时也是底线。」",
          en: "\"According to the timetable, the bus was due 0.3 seconds ago. Even in a paper world, punctuality matters.\"",
        },
        {
          zh: "「顺便说一句，广场布告栏那支 2B 铅笔确实是我丢的——听说有位侦探正在查这案子？」",
          en: "\"By the way, yes — that 2B pencil on the noticeboard is mine. I heard a detective is investigating it?\"",
        },
      ],
    },
  }),
  makeNpc({
    id: "sunny",
    role: "citizen",
    recipe: CLASSIC_RECIPES.sunny,
    path: SUNNY_PATH,
    speed: 1.55,
    y: 0,
    mode: "walk",
    dialogue: {
      speaker: { zh: "乐天（橙色马尾）", en: "Sunny (Ponytail)" },
      lines: [
        {
          zh: "「嗨！你去拨动广场中间那个风向雕塑了吗？凑近按 E 就能让它转得飞快！」",
          en: "\"Hey! Have you spun the wind sculpture in the middle of the plaza? Walk up and press E to give it a push!\"",
        },
        {
          zh: "「北边有条长长的斜坡可以爬上观景高台，上面除了戏精，今天还来了位宇航员！」",
          en: "\"There's a ramp north of here up to the Overlook Terrace — Dramatic is up there, and today an Astronaut too!\"",
        },
      ],
    },
  }),
  makeNpc({
    id: "gloomy",
    role: "commuter",
    recipe: CLASSIC_RECIPES.gloomy,
    basePos: [-13.85, 0, -11.5],
    yaw: -Math.PI / 2,
    mode: "sit",
    dialogue: {
      speaker: { zh: "丧（拎公文包）", en: "Worn out (Briefcase)" },
      lines: [
        {
          zh: "「我已经盯着池塘里那只黄色小鸭转了四十七圈了。它既不打卡也不写周报，真让人羡慕。」",
          en: "\"I've watched that yellow duck circle the pond 47 times. No meetings, no timesheets. Living the dream.\"",
        },
        {
          zh: "「旁边南面那条长椅空着，想发呆的话可以坐下来一起看。」",
          en: "\"The bench on the south side of the pond is free if you want to sit and stare at nothing too.\"",
        },
      ],
    },
  }),
  makeNpc({
    id: "drama",
    role: "painter",
    recipe: CLASSIC_RECIPES.drama,
    path: DRAMA_PATH,
    speed: 1.15,
    y: 3.2,
    mode: "walk",
    dialogue: {
      speaker: { zh: "戏精（金色卷发与长围巾）", en: "Dramatic (Scarf)" },
      lines: [
        {
          zh: "「啊——你终于登上了这座纸面剧场的最高处！看下面：每一条墨线都在呼吸，每一块色块都是我们的布景！」",
          en: "\"Ah — at last you ascend to the highest stage in Paper Town! Behold the ink lines breathing below us!\"",
        },
        {
          zh: "「去 /characters 纸片居民页试试捏人实验室吧，你可以把任何身份的新角色直接派进这座小镇！」",
          en: "\"Try the Character Lab at /characters — you can send brand-new characters of any profession right into town!\"",
        },
      ],
    },
  }),
  makeNpc({
    id: "timid",
    role: "citizen",
    recipe: CLASSIC_RECIPES.timid,
    basePos: [-10.8, 0, -2.5],
    yaw: 0.7,
    mode: "stand",
    dialogue: {
      speaker: { zh: "胆小（毛线帽）", en: "Timid (Bobble Hat)" },
      lines: [
        {
          zh: "「哇！你突然推门出来吓了我一跳……不过没关系，西边小公园里很安静，池塘也很蓝。」",
          en: "\"Oh! You startled me coming out of the door... It's nice and quiet in Sketch Park to the west.\"",
        },
      ],
    },
  }),
  // ---- New Everyday Role Citizens ----
  makeNpc({
    id: "barista-milo",
    role: "barista",
    recipe: {
      ...randomizeRecipe("barista-milo", { role: "barista", keepRoleTemplate: true }),
      name: { zh: "米洛", en: "Milo" },
    },
    basePos: [14.2, 0, -9.2],
    yaw: 1.45,
    mode: "stand",
    dialogue: {
      speaker: { zh: "米洛 · 咖啡师", en: "Milo · Barista" },
      lines: getRole("barista").dialogue,
    },
  }),
  makeNpc({
    id: "courier-zip",
    role: "courier",
    recipe: {
      ...randomizeRecipe("courier-zip", { role: "courier", keepRoleTemplate: true }),
      name: { zh: "阿快", en: "Zip" },
    },
    basePos: [-0.8, 0, 1.25],
    yaw: -0.9,
    mode: "stand",
    dialogue: {
      speaker: { zh: "阿快 · 邮差", en: "Zip · Mail Carrier" },
      lines: getRole("courier").dialogue,
    },
  }),
  makeNpc({
    id: "painter-lin",
    role: "painter",
    recipe: {
      ...randomizeRecipe("painter-lin", { role: "painter", keepRoleTemplate: true }),
      name: { zh: "小林", en: "Lin" },
    },
    basePos: [-16.2, 0, -4.6],
    yaw: -2.4,
    mode: "stand",
    dialogue: {
      speaker: { zh: "小林 · 街头画家", en: "Lin · Street Painter" },
      lines: getRole("painter").dialogue,
    },
  }),
  // ---- Cross-Genre Whimsy Easter-Egg Residents ----
  makeNpc({
    id: "detective-holmes",
    role: "detective",
    recipe: {
      ...randomizeRecipe("detective-holmes", { role: "detective", keepRoleTemplate: true }),
      name: { zh: "墨洛克", en: "Inklock" },
    },
    basePos: [6.3, 0, -4.4],
    yaw: -1.35,
    mode: "stand",
    dialogue: {
      speaker: { zh: "墨洛克 · 侦探", en: "Inklock · Detective" },
      lines: getRole("detective").dialogue,
    },
  }),
  makeNpc({
    id: "wizard-mira",
    role: "wizard",
    recipe: {
      ...randomizeRecipe("wizard-mira", { role: "wizard", keepRoleTemplate: true }),
      name: { zh: "纸页巫师", en: "Mira" },
    },
    basePos: [-18.0, 0, -15.6],
    yaw: 0.1,
    mode: "stand",
    dialogue: {
      speaker: { zh: "纸页巫师 · 魔法师", en: "Mira · Wizard" },
      lines: getRole("wizard").dialogue,
    },
  }),
  makeNpc({
    id: "astro-nova",
    role: "astronaut",
    recipe: {
      ...randomizeRecipe("astro-nova", { role: "astronaut", keepRoleTemplate: true }),
      name: { zh: "诺瓦", en: "Nova" },
    },
    basePos: [5.4, 3.2, -21.8],
    yaw: -0.8,
    mode: "stand",
    dialogue: {
      speaker: { zh: "诺瓦 · 宇航员", en: "Nova · Astronaut" },
      lines: getRole("astronaut").dialogue,
    },
  }),
  // Patrol Gu: keeps the peace; only comes out when someone makes trouble (sim/life/trouble.js).
  makeNpc({
    id: "patrol",
    role: "courier",
    recipe: {
      ...randomizeRecipe("patrol-gu", { role: "courier", keepRoleTemplate: true }),
      name: { zh: "巡逻员老顾", en: "Patrol Gu" },
    },
    basePos: [33, 0, 6.5],
    yaw: -Math.PI / 2,
    mode: "stand",
    simOnly: true,
    dialogue: {
      speaker: { zh: "老顾 · 巡逻员", en: "Gu · Town Patrol" },
      lines: [{ zh: "「小镇安安静静的最好。」", en: "\"A quiet town is a good town.\"" }],
    },
  }),
  // Route 7's driver: lives on the bus (the simulation shows him at the door while it stops).
  makeNpc({
    id: "driver-song",
    role: "commuter",
    recipe: {
      ...randomizeRecipe("driver-song", { role: "commuter", keepRoleTemplate: true }),
      name: { zh: "宋师傅", en: "Mr. Song" },
    },
    basePos: [7.75, 0, 3.2],
    yaw: Math.PI,
    mode: "stand",
    simOnly: true,
    dialogue: {
      speaker: { zh: "宋师傅 · 7 路司机", en: "Mr. Song · Route 7 Driver" },
      lines: [{ zh: "「7 路，每小时 20 分进站，34 分发车。」", en: "\"Route 7: in at :20, out at :34, every hour.\"" }],
    },
  }),
];

// ---- Custom Citizens sent from /assets Character Lab (localStorage, up to 5 slots) --------------

const CUSTOM_SPOTS = {
  plaza: [
    { pos: [8.6, 0, -3.2], yaw: 0.4 },
    { pos: [14.2, 0, -3.4], yaw: -0.5 },
    { pos: [17.5, 0, -8.2], yaw: -1.4 },
    { pos: [7.5, 0, -13.6], yaw: 0.3 },
    { pos: [13.8, 0, -14.0], yaw: -0.2 },
  ],
  street: [
    { pos: [-4.2, 0, 1.1], yaw: 0.3 },
    { pos: [10.5, 0, 1.1], yaw: -0.4 },
    { pos: [-11.5, 0, 1.1], yaw: 0.2 },
    { pos: [15.5, 0, 1.1], yaw: -0.2 },
    { pos: [-15.5, 0, 1.1], yaw: 0.5 },
  ],
  park: [
    { pos: [-22.2, 0, -8.2], yaw: 1.2 },
    { pos: [-12.2, 0, -8.0], yaw: -1.4 },
    { pos: [-22.2, 0, -11.5], yaw: 1.5 },
    { pos: [-15.5, 0, -16.0], yaw: 0.4 },
    { pos: [-20.5, 0, -5.0], yaw: 0.7 },
  ],
  terrace: [
    { pos: [5.4, 3.2, -25.2], yaw: -0.5 },
    { pos: [-5.2, 3.2, -21.5], yaw: 0.2 },
    { pos: [2.8, 3.2, -25.6], yaw: 0.0 },
    { pos: [6.8, 3.2, -23.5], yaw: -1.1 },
    { pos: [-1.2, 3.2, -25.8], yaw: 0.1 },
  ],
};

export function loadCustomCitizens() {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_CITIZENS_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, MAX_CUSTOM_CITIZENS).map((item, idx) => ({
      id: String(item.id || `custom-${idx + 1}`),
      recipe: normalizeRecipe(item.recipe || item),
    }));
  } catch {
    return [];
  }
}

export function saveCustomCitizens(list) {
  if (typeof localStorage === "undefined") return;
  try {
    const clean = (list || []).slice(0, MAX_CUSTOM_CITIZENS).map((item, idx) => ({
      id: String(item.id || `custom-${idx + 1}`),
      recipe: normalizeRecipe(item.recipe || item),
    }));
    localStorage.setItem(CUSTOM_CITIZENS_KEY, JSON.stringify(clean));
  } catch {
    // ignore quota errors
  }
}

export function addCustomCitizen(recipe) {
  const list = loadCustomCitizens();
  const clean = normalizeRecipe(recipe);
  const entry = { id: `custom-${Date.now().toString(36)}`, recipe: clean };
  const next = [entry, ...list].slice(0, MAX_CUSTOM_CITIZENS);
  saveCustomCitizens(next);
  return next;
}

export function removeCustomCitizen(id) {
  const next = loadCustomCitizens().filter((c) => c.id !== id);
  saveCustomCitizens(next);
  return next;
}

function buildCustomNpcs() {
  const saved = loadCustomCitizens();
  const usedPerZone = { plaza: 0, street: 0, park: 0, terrace: 0 };
  return saved.map((entry) => {
    const role = getRole(entry.recipe.role);
    const zone = CUSTOM_SPOTS[role.zone] ? role.zone : "plaza";
    const idx = usedPerZone[zone]++ % CUSTOM_SPOTS[zone].length;
    const spot = CUSTOM_SPOTS[zone][idx];
    const displayNameZh = entry.recipe.name.zh || role.name.zh;
    const displayNameEn = entry.recipe.name.en || role.name.en;
    return makeNpc({
      id: entry.id,
      custom: true,
      role: role.id,
      recipe: entry.recipe,
      basePos: spot.pos,
      yaw: spot.yaw,
      mode: "stand",
      dialogue: {
        speaker: { zh: `${displayNameZh} · ${role.name.zh}`, en: `${displayNameEn} · ${role.name.en}` },
        lines: role.dialogue,
      },
    });
  });
}

export const NPCS = [...BASE_NPCS, ...buildCustomNpcs()];
export const NPC_BY_ID = new Map(NPCS.map((n) => [n.id, n]));

// Pose for a resident driven by the simulation snapshot (see sim/life.js).
export function agentPose(npc, a, t, player) {
  let pose;
  if (a.mode === "walk") {
    // A straight path through the current position along the heading; `walk` is the distance
    // travelled, so footfalls stay planted while the body moves.
    const fx = Math.sin(a.yaw);
    const fz = Math.cos(a.yaw);
    const s = a.walk;
    const ox = a.x - fx * s;
    const oz = a.z - fz * s;
    const path = { length: s + 50, at: (u) => [ox + fx * u, a.y, oz + fz * u], yaw: () => a.yaw };
    pose = walkPose(npc.fig, path, s, Math.max(0.3, npc.character.rhythm?.armSwing ?? 1), { stride: 0.54 * (npc.character.rhythm?.stride ?? 1) });
    pose.face = { smile: npc.character.face?.smile ?? 0, open: 0, eyes: npc.character.face?.eyes ?? 1, eyeStyle: npc.character.face?.eyeStyle, brow: npc.character.face?.brow ?? 0 };
  } else if (a.mode === "sit") {
    pose = sitPose(npc.fig, npc.character, a.x, a.y, a.z, a.yaw, t);
  } else {
    pose = standPose(npc.fig, npc.character, a.x, a.y, a.z, a.yaw, t, a.activity === "work" ? 0 : 0);
    if (a.mode === "stumble") {
      pose.lean = (pose.lean || 0) - 0.35 + Math.sin(t * 18) * 0.08;
      pose.headTilt = 0.3;
    }
  }
  if (a.activity === "sleep") pose.headTilt = 0.5;
  if (a.grudge && pose.face) pose.face = { ...pose.face, brow: -0.8, smile: -0.4 };
  if (player) {
    const headPos = [pose.pelvis[0], pose.pelvis[1] + npc.fig.torso + npc.fig.headR, pose.pelvis[2]];
    const toPlayer = sub([player.x, player.y + EYE_HEIGHT, player.z], headPos);
    const d = Math.hypot(toPlayer[0], toPlayer[1], toPlayer[2]);
    if ((d < 5.5 || a.look) && d > 0.2) pose.gaze = normalize(toPlayer);
  }
  return pose;
}

// Rebuild figure joints from a simulated body (sim/body/manager.js BODY_JOINT_KEYS order).
const BODY_KEYS = ["pelvis", "chest", "head", "shoulderL", "shoulderR", "elbowL", "elbowR", "handL", "handR", "hipL", "hipR", "kneeL", "kneeR", "footL", "footR", "spine", "right", "forward"];
export function jointsFromBody(fig, body, pose) {
  const J = {};
  BODY_KEYS.forEach((k, i) => {
    J[k] = [body.j[i * 3], body.j[i * 3 + 1], body.j[i * 3 + 2]];
  });
  J.shoulder = addScaled(J.pelvis, J.spine, fig.torso - fig.shoulderDrop);
  // Head: on top of the neck along the spine (the physics head is a ball on the chest).
  J.head = addScaled(J.chest, J.spine, fig.headR);
  const toe = (ankle) => [ankle[0] + J.forward[0] * fig.foot, Math.max(0, ankle[1]), ankle[2] + J.forward[2] * fig.foot];
  J.toeL = toe(J.footL);
  J.toeR = toe(J.footR);
  J.gaze = body.state === "stand" && pose.gaze ? pose.gaze : normalize(add(J.forward, scale(J.spine, 0.2)));
  J.face = body.state === "fall" || body.state === "down" ? { ...pose.face, eyes: 0.3, open: 0.5, smile: -0.5 } : pose.face;
  J.fold = 0;
  return J;
}

// drawHeld(kind, handPosition, yaw): draws whatever a resident carries, in their right hand.
export function drawAgents(d, agents, t, player, talkingTo = null, drawHeld = null) {
  const eye = d.camera.eye;
  const fwd = d.camera.forward;
  const baseDetail = d.figureDetail;
  for (const a of agents) {
    if (a.mode === "hidden") continue;
    const npc = NPC_BY_ID.get(a.id);
    if (!npc) continue;
    const dx = a.x - eye[0];
    const dz = a.z - eye[2];
    const dist = Math.hypot(dx, dz);
    if (dist > NPC_MAX_DIST) continue;
    if (dist > 2.5 && fwd && (dx * fwd[0] + dz * fwd[2]) / dist < -0.35) continue;
    d.figureDetail = (baseDetail ?? 1) * (dist < 15 ? 1 : dist <= NPC_FULL_DIST ? 0.6 : 0.35);
    const pose = agentPose(npc, a, t, player);
    if (talkingTo === a.id && pose.face) pose.face = { ...pose.face, open: 0.25 + Math.abs(Math.sin(t * 7)) * 0.25 };
    // With a physical body, draw exactly where the body parts are (face/gaze from the animation).
    const joints = a.body ? jointsFromBody(npc.fig, a.body, pose) : solvePose(npc.fig, pose);
    const enriched = { ...pose, head: joints.head, chest: joints.chest };
    drawJoints(d, npc.fig, npc.character, npc.body, joints, { pose: enriched, past: () => enriched, wind: [0.35, 0, 0.15] });
    if (drawHeld && a.holding && joints.handR) drawHeld(a.holding, [joints.handR[0], joints.handR[1] - 0.04, joints.handR[2]], a.yaw);
  }
  d.figureDetail = baseDetail;
}

// ---- Runtime Pose, Interaction, Collision & Drawing ---------------------------------------------

export function npcPoseAt(npc, t, player, activeTalkId = null) {
  let pose;
  if (npc.mode === "walk" && npc.path) {
    const paused = activeTalkId === npc.id;
    const dist = paused ? (npc._lastDist ?? 0) : (t * npc.speed) % npc.path.length;
    npc._lastDist = dist;
    const energy = paused ? 0 : Math.max(0.25, npc.character.rhythm?.armSwing ?? 1);
    pose = walkPose(npc.fig, npc.path, dist, energy, { stride: 0.54 * (npc.character.rhythm?.stride ?? 1) });
    if (npc.y) {
      pose.pelvis = [pose.pelvis[0], pose.pelvis[1] + npc.y, pose.pelvis[2]];
      pose.footL = [pose.footL[0], pose.footL[1] + npc.y, pose.footL[2]];
      pose.footR = [pose.footR[0], pose.footR[1] + npc.y, pose.footR[2]];
    }
    pose.face = {
      smile: npc.character.face?.smile ?? 0,
      open: 0,
      eyes: npc.character.face?.eyes ?? 1,
      eyeStyle: npc.character.face?.eyeStyle,
      brow: npc.character.face?.brow ?? 0,
      blush: npc.character.face?.blush,
      facialHair: npc.character.face?.facialHair,
    };
  } else if (npc.mode === "sit") {
    pose = sitPose(npc.fig, npc.character, npc.basePos[0], npc.basePos[1], npc.basePos[2], npc.yaw, t);
  } else {
    const wave = activeTalkId === npc.id ? 1 : 0;
    pose = standPose(npc.fig, npc.character, npc.basePos[0], npc.basePos[1], npc.basePos[2], npc.yaw, t, wave);
  }

  // Turn gaze smoothly toward player when within 5.5m
  if (player) {
    const headPos = [pose.pelvis[0], pose.pelvis[1] + npc.fig.torso + npc.fig.headR, pose.pelvis[2]];
    const playerEye = [player.x, player.y + EYE_HEIGHT, player.z];
    const toPlayer = sub(playerEye, headPos);
    const d = Math.hypot(toPlayer[0], toPlayer[1], toPlayer[2]);
    if (d < 5.5 && d > 0.2) {
      pose.gaze = normalize(toPlayer);
      if (activeTalkId === npc.id) {
        pose.face = { ...(pose.face || {}), open: 0.25 + Math.abs(Math.sin(t * 7)) * 0.25 };
      }
    }
  }
  return pose;
}



// Level of detail: full figures within 15 m, medium to 40 m, simplified (fewer segments, no motion
// trails) out to 90 m, nothing beyond; figures behind the camera are skipped.
export const NPC_FULL_DIST = 40;
export const NPC_MAX_DIST = 90;

export function drawNpcs(d, t, player, activeTalkId = null, skip = null) {
  const eye = d.camera.eye;
  const fwd = d.camera.forward;
  const baseDetail = d.figureDetail;
  for (const npc of NPCS) {
    if (npc.simOnly || (skip && skip.has(npc.id))) continue;
    const pose = npcPoseAt(npc, t, player, activeTalkId);
    const dx = pose.pelvis[0] - eye[0];
    const dz = pose.pelvis[2] - eye[2];
    const dist = Math.hypot(dx, dz);
    if (dist > NPC_MAX_DIST) continue;
    if (dist > 2.5 && fwd && (dx * fwd[0] + dz * fwd[2]) / dist < -0.35) continue;
    const near = dist <= NPC_FULL_DIST;
    d.figureDetail = (baseDetail ?? 1) * (dist < 15 ? 1 : near ? 0.6 : 0.35);
    const joints = solvePose(npc.fig, pose);
    const enrichedPose = { ...pose, head: joints.head, chest: joints.chest };
    const past = near
      ? (dt) => {
          const pp = npcPoseAt(npc, Math.max(0, t - dt), null, activeTalkId);
          const pj = solvePose(npc.fig, pp);
          return { ...pp, head: pj.head, chest: pj.chest };
        }
      : () => enrichedPose;
    drawJoints(d, npc.fig, npc.character, npc.body, joints, { pose: enrichedPose, past, wind: [0.35, 0, 0.15] });
  }
  d.figureDetail = baseDetail;
}
