// LAYER 3 — SHOTS & LENS ("镜头"): Physical 35mm Optical Lens Profiles & Post-Processing Parameters
// Maps real cinema focal lengths (mm) to vertical FOV, optical focus distance, aperture bokeh,
// AgX exposure, HDR bloom threshold, and Horizon GTAO contact-shadow strength.

import { clamp } from "../../video/gfx/math.js";

/**
 * Convert physical 35mm full-frame focal length (24mm sensor height) to vertical FOV in radians.
 */
export function focalLengthMmToFovRad(focalMm) {
  const mm = clamp(focalMm || 35, 18, 120);
  return 2 * Math.atan(24 / (2 * mm));
}

export const LENS_PRESETS = {
  wide28: {
    id: "wide28",
    label: { en: "28mm Coastal Wide", zh: "28mm 海岸广角" },
    focalMm: 28,
    focusDistance: 7.5,
    apertureBlur: 0.16,
    exposure: 1.02,
    bloomStrength: 0.08,
    bloomThreshold: 2.40,
    gtaoStrength: 0.78,
  },
  cinema35: {
    id: "cinema35",
    label: { en: "35mm Cinema Prime", zh: "35mm 电影定焦" },
    focalMm: 35,
    focusDistance: 13.0,
    apertureBlur: 0.14,
    exposure: 1.02,
    bloomStrength: 0.08,
    bloomThreshold: 2.45,
    gtaoStrength: 0.78,
  },
  standard50: {
    id: "standard50",
    label: { en: "50mm Standard", zh: "50mm 标准人眼" },
    focalMm: 50,
    focusDistance: 6.5,
    apertureBlur: 0.34,
    exposure: 1.03,
    bloomStrength: 0.09,
    bloomThreshold: 2.40,
    gtaoStrength: 0.82,
  },
  detail55: {
    id: "detail55",
    label: { en: "55mm Macro Detail", zh: "55mm 材质特写" },
    focalMm: 55,
    focusDistance: 5.0,
    apertureBlur: 0.44,
    exposure: 1.04,
    bloomStrength: 0.10,
    bloomThreshold: 2.35,
    gtaoStrength: 0.86,
  },
  tele85: {
    id: "tele85",
    label: { en: "85mm Portrait", zh: "85mm 长焦景深" },
    focalMm: 85,
    focusDistance: 11.5,
    apertureBlur: 0.62,
    exposure: 1.03,
    bloomStrength: 0.10,
    bloomThreshold: 2.35,
    gtaoStrength: 0.80,
  },
};

export const DEFAULT_LENS_STATE = { ...LENS_PRESETS.cinema35 };

export function resolveLensState(presetId, overrides = null) {
  const base = LENS_PRESETS[presetId] || DEFAULT_LENS_STATE;
  if (!overrides) return { ...base };
  return {
    ...base,
    focalMm: overrides.focalMm ?? base.focalMm,
    focusDistance: overrides.focusDistance ?? base.focusDistance,
    apertureBlur: overrides.apertureBlur ?? base.apertureBlur,
    exposure: overrides.exposure ?? base.exposure,
    bloomStrength: overrides.bloomStrength ?? base.bloomStrength,
    bloomThreshold: overrides.bloomThreshold ?? base.bloomThreshold,
    gtaoStrength: overrides.gtaoStrength ?? base.gtaoStrength,
  };
}
