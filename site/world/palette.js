// Single unified visual look for Paper Town:
// Refined hand-drawn pen strokes (gentle organic curve, corner overshoot, pressure taper,
// hatched shadows, ZERO boil/jitter) paired with warm paper (#FBF8EF) and flat colour blocks.

export const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export const tint = (color, amount, base = [0.984, 0.973, 0.937]) =>
  color.map((c, i) => base[i] + (c - base[i]) * amount);

export const PAPER = hex("#FBF8EF");

export const PALETTE = {
  paper: PAPER,
  yellow: hex("#FFD43B"),
  orange: hex("#F28C28"),
  blue: hex("#4BA3C7"),
  ink: hex("#2B2620"), // warm charcoal-sepia fountain pen ink
  tone: hex("#E9E4D6"),
  softGreen: hex("#A8C686"),
  terracotta: hex("#E58D5B"),
  skyBlue: hex("#DCECF2"),
};

export const WORLD_LOOK = {
  id: "paper-town",
  name: { zh: "手绘色块", en: "Hand-drawn colour blocks" },
  paper: PAPER,
  ink: PALETTE.ink,
  faint: PALETTE.ink,
  width: 2.5,
  figureWidth: 3.7,
  persp: 0.4,
  refDist: 10,
  segLen: 0.25,
  wobble: 0.0015, // ultra-subtle steady hand-drawn poise
  wobbleFreq: 2.0,
  boil: 0, // zero jitter/flicker
  boilFps: 0,
  figureWobble: 0.2,
  overshoot: 0, // clean sealed corners — no rough draft whiskers
  pressure: 0.08,
  taper: 0, // full-weight crisp corner joins
  detail: 2,
  shadow: "hatch",
  tone: PALETTE.tone,
  colors: {
    window: tint(PALETTE.blue, 0.42, PAPER),
    sun: PALETTE.yellow,
    seat: PALETTE.orange,
    mug: PALETTE.orange,
    shade: PALETTE.yellow,
    rug: tint(PALETTE.blue, 0.22, PAPER),
    door: tint(PALETTE.yellow, 0.34, PAPER),
    pot: PALETTE.terracotta,
    picture: tint(PALETTE.blue, 0.38, PAPER),
    table: tint(PALETTE.yellow, 0.28, PAPER),
    road: PALETTE.tone,
    plaza: tint(PALETTE.tone, 0.55, PAPER),
    bus: PALETTE.yellow,
    glass: tint(PALETTE.blue, 0.38, PAPER),
    sign: PALETTE.blue,
    bench: PALETTE.orange,
    crown: tint(PALETTE.softGreen, 0.78, PAPER),
    board: tint(PALETTE.yellow, 0.28, PAPER),
    water: tint(PALETTE.blue, 0.56, PAPER),
  },
};

export function surface(look, key, fallbackFlat = null) {
  if (fallbackFlat) return fallbackFlat;
  if (look.colors && look.colors[key]) return look.colors[key];
  return look.paper;
}

// Column-major 4x4 matrix inverse (used by sky ray reconstruction).
export function invertMat4(m) {
  const out = new Float32Array(16);
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];

  const b00 = a00 * a11 - a01 * a10;
  const b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11;
  const b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30;
  const b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31;
  const b11 = a22 * a33 - a23 * a32;

  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (Math.abs(det) < 1e-12) return out;
  det = 1 / det;

  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return out;
}
