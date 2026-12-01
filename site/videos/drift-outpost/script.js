// LAYER 4 — SCRIPT ("脚本"): Composable Multi-Shot Film Timeline
// Connects Scene atmosphere + Camera Rigs + Optical Lens Shots along a deterministic timeline,
// while letting the /studio Director Panel inspect, jump to any shot, or override any layer live!

import { clamp, lerp } from "../../video/gfx/math.js";
import { DEFAULT_SCENE_ENV } from "./scene.js";
import { evaluateFreeOrbitCamera, getCameraRigById } from "./cameras.js";
import { resolveLensState } from "./shots.js";

export const SCRIPT_DURATION = 28; // seconds

export const FILM_SCRIPT = [
  {
    id: "shot-01-establishing",
    title: { en: "01 · Afternoon Sanctuary", zh: "01 · 晚午晴海全景" },
    note: { en: "Wide 35mm sweep across sunlit corrugated arch, airy olive canopy & turquoise swells.", zh: "35mm 全景缓推，呈现海蓝拱屋、通透橄榄树冠与松石海浪。" },
    startSec: 0.0,
    endSec: 8.5,
    cameraId: "establishing",
    lensId: "cinema35",
    envStart: { sunElevation: 0.44, swellHeight: 1.25, windSpeed: 9.0, fogScale: 0.85, lanternGlow: 0.58 },
    envEnd:   { sunElevation: 0.44, swellHeight: 1.30, windSpeed: 9.2, fogScale: 0.88, lanternGlow: 0.65 },
  },
  {
    id: "shot-02-water",
    title: { en: "02 · Low Sea & Pier Props", zh: "02 · 低角海面与草帽" },
    note: { en: "28mm skim past the straw sun hat, propped bamboo rod, caustic shallows & lacy foam.", zh: "28mm 低角贴海，掠过木箱草帽、斜靠竹竿、海面焦散与浪花。" },
    startSec: 8.5,
    endSec: 15.5,
    cameraId: "water_low",
    lensId: "wide28",
    envStart: { sunElevation: 0.39, swellHeight: 1.28, windSpeed: 9.0, fogScale: 0.88, lanternGlow: 0.68 },
    envEnd:   { sunElevation: 0.39, swellHeight: 1.22, windSpeed: 8.8, fogScale: 0.90, lanternGlow: 0.72 },
  },
  {
    id: "shot-03-craft",
    title: { en: "03 · Bookshelf Window & Vines", zh: "03 · 书架窗与垂藤特写" },
    note: { en: "55mm close-up through the hollow timber-mullioned window into the 3-tier interior bookshelf.", zh: "55mm 近景特写，透过镂空木窗格望见室内三层书架与窗台盆栽。" },
    startSec: 15.5,
    endSec: 22.0,
    cameraId: "window_craft",
    lensId: "detail55",
    envStart: { sunElevation: 0.33, swellHeight: 1.15, windSpeed: 8.0, fogScale: 0.92, lanternGlow: 0.88 },
    envEnd:   { sunElevation: 0.33, swellHeight: 1.10, windSpeed: 7.8, fogScale: 0.96, lanternGlow: 1.02 },
  },
  {
    id: "shot-04-golden",
    title: { en: "04 · Golden-Hour Drift", zh: "04 · 黄金斜阳回拉" },
    note: { en: "Slow coastal pull-back as late sunlight warms the sail awning and awakens interior lamps.", zh: "黄金斜阳缓拉远景，暖阳浸染帆布顶棚并唤醒室内马灯。" },
    startSec: 22.0,
    endSec: 28.0,
    cameraId: "aerial",
    lensId: "cinema35",
    envStart: { sunElevation: 0.18, swellHeight: 1.18, windSpeed: 8.4, fogScale: 1.00, lanternGlow: 1.20 },
    envEnd:   { sunElevation: 0.18, swellHeight: 1.25, windSpeed: 8.8, fogScale: 1.08, lanternGlow: 1.42 },
  },
];

function lerpEnv(a, b, u) {
  return {
    sunElevation: lerp(a.sunElevation, b.sunElevation, u),
    swellHeight: lerp(a.swellHeight, b.swellHeight, u),
    windSpeed: lerp(a.windSpeed, b.windSpeed, u),
    fogScale: lerp(a.fogScale, b.fogScale, u),
    lanternGlow: lerp(a.lanternGlow, b.lanternGlow, u),
  };
}

export function findActiveShot(timeSec) {
  const t = ((timeSec % SCRIPT_DURATION) + SCRIPT_DURATION) % SCRIPT_DURATION;
  for (let i = 0; i < FILM_SCRIPT.length; i++) {
    const shot = FILM_SCRIPT[i];
    if (t >= shot.startSec && t < shot.endSec) {
      const u = clamp((t - shot.startSec) / Math.max(0.001, shot.endSec - shot.startSec), 0, 1);
      return { shot, index: i, u, localTime: t - shot.startSec };
    }
  }
  const last = FILM_SCRIPT[FILM_SCRIPT.length - 1];
  return { shot: last, index: FILM_SCRIPT.length - 1, u: 1, localTime: last.endSec - last.startSec };
}

/**
 * Evaluate the complete 4-layer film state `(env, camera, lens, activeShot)` for time `t`,
 * seamlessly merging live overrides from the /studio Director Drawer!
 */
export function evaluateDirectorFrame(t, raftMatrix, director = null) {
  const { shot, index, u } = findActiveShot(t);

  // 1. Scene environment (script interpolation + live Director Scene overrides)
  const scriptEnv = lerpEnv(shot.envStart, shot.envEnd, u);
  const envOverrides = director?.envOverrides || null;
  const env = envOverrides
    ? {
        sunElevation: envOverrides.sunElevation ?? scriptEnv.sunElevation,
        swellHeight: envOverrides.swellHeight ?? scriptEnv.swellHeight,
        windSpeed: envOverrides.windSpeed ?? scriptEnv.windSpeed,
        fogScale: envOverrides.fogScale ?? scriptEnv.fogScale,
        lanternGlow: envOverrides.lanternGlow ?? scriptEnv.lanternGlow,
      }
    : { ...DEFAULT_SCENE_ENV, ...scriptEnv };

  // 2. Camera rig (script automatic | named rig | interactive mouse Free Orbit)
  const camMode = director?.cameraMode || "script";
  let camera;
  let defaultLensId = shot.lensId;
  if (camMode === "orbit") {
    camera = evaluateFreeOrbitCamera(director.orbit);
    defaultLensId = "cinema35";
  } else if (camMode !== "script") {
    const rig = getCameraRigById(camMode);
    // Gentle breathing motion when locked to a specific camera rig for Look-Dev inspection
    const breathU = 0.5 + 0.25 * Math.sin(t * 0.28);
    camera = rig.evalRig(breathU, t, raftMatrix);
    defaultLensId = rig.defaultLens;
  } else {
    const rig = getCameraRigById(shot.cameraId);
    camera = rig.evalRig(u, t, raftMatrix);
  }

  // 3. Lens optics (shot preset + live Director Shot overrides)
  const lens = resolveLensState(director?.lensPresetId || defaultLensId, director?.lensOverrides || null);

  return {
    shot,
    shotIndex: index,
    shotProgress: u,
    env,
    camera,
    lens,
  };
}
