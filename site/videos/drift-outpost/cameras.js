// LAYER 2 — CAMERAS ("机位"): Named Cinema Camera Rigs & Smooth Free-Orbit Controller
// Evaluates world-space `(pos, target, showAngler)` cleanly from normalized shot progress `u` (0..1)
// and live `raftMatrix`, independent of optical lens parameters and script timing.

import { clamp, easeInOutCubic, lerp, transformPoint } from "../../video/gfx/math.js";

export const CAMERA_RIGS = [
  {
    id: "establishing",
    label: { en: "Hero Establishing", zh: "全岛全景轨" },
    defaultLens: "cinema35",
    evalRig(u, t) {
      const s = easeInOutCubic(u);
      const yaw = lerp(0.42, -0.18, s);
      const radius = lerp(15.6, 14.2, s);
      return {
        pos: [
          Math.sin(yaw) * radius + 0.15,
          lerp(3.45, 2.95, s) + Math.sin(t * 0.55) * 0.06,
          Math.cos(yaw) * radius + 0.60,
        ],
        target: [-0.25, lerp(2.58, 2.38, s), 0.25],
        showAngler: true,
      };
    },
  },
  {
    id: "water_low",
    label: { en: "Low Sea & Pier Props", zh: "低角水面与草帽" },
    defaultLens: "wide28",
    evalRig(u, t) {
      const s = easeInOutCubic(u);
      return {
        pos: [
          lerp(4.45, 2.95, s),
          lerp(1.52, 1.38, s) + Math.sin(t * 0.85) * 0.05,
          lerp(7.55, 6.65, s),
        ],
        target: [lerp(0.85, 0.25, s), lerp(1.05, 1.45, s), lerp(2.55, 1.15, s)],
        showAngler: false,
      };
    },
  },
  {
    id: "window_craft",
    label: { en: "Bookshelf Window & Vines", zh: "拱屋书架窗特写" },
    defaultLens: "detail55",
    evalRig(u, t) {
      const s = easeInOutCubic(u);
      return {
        pos: [
          lerp(0.85, -0.05, s),
          lerp(2.74, 2.66, s) + Math.sin(t * 0.6) * 0.03,
          lerp(4.65, 3.95, s),
        ],
        target: [lerp(-0.18, -0.25, s), lerp(2.54, 2.58, s), -0.08],
        showAngler: false,
      };
    },
  },
  {
    id: "deck_closeup",
    label: { en: "Deck & Garden", zh: "甲板绿植近景" },
    defaultLens: "standard50",
    evalRig(u, t) {
      const s = easeInOutCubic(u);
      return {
        pos: [
          lerp(5.40, 4.10, s),
          lerp(2.55, 2.25, s) + Math.sin(t * 0.7) * 0.04,
          lerp(4.65, 5.55, s),
        ],
        target: [lerp(0.85, 0.35, s), lerp(1.35, 1.55, s), lerp(0.45, 0.75, s)],
        showAngler: true,
      };
    },
  },
  {
    id: "pier_fp",
    label: { en: "Pier First-Person", zh: "栈桥第一人称" },
    defaultLens: "wide28",
    evalRig(u, t, raftMatrix) {
      const s = easeInOutCubic(u);
      const eye = transformPoint(raftMatrix, [1.46, 1.62, 3.55]);
      const look = transformPoint(raftMatrix, [lerp(-0.6, 0.5, s), lerp(0.55, 1.25, s), 9.2]);
      return {
        pos: eye,
        target: [look[0], look[1] + Math.sin(t * 0.5) * 0.05, look[2]],
        showAngler: false,
      };
    },
  },
  {
    id: "aerial",
    label: { en: "High Coastal Drift", zh: "高空全景回拉" },
    defaultLens: "cinema35",
    evalRig(u) {
      const s = easeInOutCubic(u);
      const yaw = lerp(-0.22, 0.32, s);
      const radius = lerp(13.5, 18.8, s);
      return {
        pos: [
          Math.sin(yaw) * radius + 0.10,
          lerp(3.85, 7.65, s),
          Math.cos(yaw) * radius + 0.45,
        ],
        target: [-0.20, lerp(2.15, 1.75, s), 0.15],
        showAngler: true,
      };
    },
  },
];

export function getCameraRigById(id) {
  return CAMERA_RIGS.find((c) => c.id === id) || CAMERA_RIGS[0];
}

export const DEFAULT_ORBIT_STATE = {
  yaw: 0.30,
  pitch: 0.19,
  radius: 13.2,
  target: [-0.25, 2.05, 0.25],
};

export function evaluateFreeOrbitCamera(orbit = DEFAULT_ORBIT_STATE) {
  const yaw = orbit.yaw ?? DEFAULT_ORBIT_STATE.yaw;
  const pitch = clamp(orbit.pitch ?? DEFAULT_ORBIT_STATE.pitch, 0.04, 1.28);
  const radius = clamp(orbit.radius ?? DEFAULT_ORBIT_STATE.radius, 3.8, 34.0);
  const tgt = orbit.target || DEFAULT_ORBIT_STATE.target;

  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const pos = [
    tgt[0] + Math.sin(yaw) * cp * radius,
    Math.max(0.55, tgt[1] + sp * radius),
    tgt[2] + Math.cos(yaw) * cp * radius,
  ];
  return { pos, target: tgt, showAngler: true };
}
