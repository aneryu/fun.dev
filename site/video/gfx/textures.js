// Shared texture & procedural map generator for both WebGPU and WebGL2 backends:
//   - Loads bespoke textures (corrugated-metal.jpg, sail-canvas.jpg, and clouds.jpg for WebGL2 fallback)
//   - Synthesizes clean band-limited coastal weathered wood, crate, terracotta, solar & foliage maps
//   - Generates 10-level trilinear mipmaps + 3x3 Gaussian pre-filtered Sobel normal maps
//   - Precomputes a directional ocean wave spectrum map for WebGL2 fallback

import { createRng } from "./math.js";

export const MAT_SIZE = 512;
export const MAT_LAYERS = 9;
export const LEAF_SIZE = 512;
export const WAVE_SIZE = 256;

async function loadImageCanvas(url, width, height) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load texture ${url}: HTTP ${res.status}`);
  const blob = await res.blob();

  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d");

  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(blob);
      ctx.drawImage(bmp, 0, 0, width, height);
      bmp.close();
      return c;
    } catch {
      // Fall through to HTMLImageElement decode (older Android WebViews)
    }
  }

  const objUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Image decode failed for ${url}`));
      el.src = objUrl;
    });
    ctx.drawImage(img, 0, 0, width, height);
  } finally {
    URL.revokeObjectURL(objUrl);
  }
  return c;
}

function computeSobelNormalMap(rgba, width, height, strength = 2.6) {
  const rawLum = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const r = rgba[i * 4] / 255;
    const g = rgba[i * 4 + 1] / 255;
    const b = rgba[i * 4 + 2] / 255;
    rawLum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }

  // 3x3 Gaussian pre-filter suppresses high-frequency JPEG compression noise before Sobel,
  // preventing sub-pixel normal-map specular crawling & sparkling during camera motion!
  const lum = new Float32Array(width * height);
  const sampleRaw = (x, y) => {
    const wx = ((x % width) + width) % width;
    const wy = ((y % height) + height) % height;
    return rawLum[wy * width + wx];
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const s =
        sampleRaw(x - 1, y - 1) + 2 * sampleRaw(x, y - 1) + sampleRaw(x + 1, y - 1) +
        2 * sampleRaw(x - 1, y) + 4 * sampleRaw(x, y) + 2 * sampleRaw(x + 1, y) +
        sampleRaw(x - 1, y + 1) + 2 * sampleRaw(x, y + 1) + sampleRaw(x + 1, y + 1);
      lum[y * width + x] = s / 16;
    }
  }

  const out = new Uint8Array(width * height * 4);
  const sample = (x, y) => {
    const wx = ((x % width) + width) % width;
    const wy = ((y % height) + height) % height;
    return lum[wy * width + wx];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * width + x) * 4;
      out[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  return out;
}

function buildMipChain(baseBytes, baseSize, { isNormal = false, isFoliage = false } = {}) {
  const levels = [{ size: baseSize, bytes: baseBytes }];
  let curSize = baseSize;
  let cur = baseBytes;

  while (curSize > 1) {
    const nextSize = Math.max(1, curSize >> 1);
    const next = new Uint8Array(nextSize * nextSize * 4);
    for (let y = 0; y < nextSize; y++) {
      for (let x = 0; x < nextSize; x++) {
        const sx = x * 2;
        const sy = y * 2;
        const i00 = (sy * curSize + sx) * 4;
        const i10 = (sy * curSize + Math.min(curSize - 1, sx + 1)) * 4;
        const i01 = (Math.min(curSize - 1, sy + 1) * curSize + sx) * 4;
        const i11 = (Math.min(curSize - 1, sy + 1) * curSize + Math.min(curSize - 1, sx + 1)) * 4;
        const o = (y * nextSize + x) * 4;

        if (isNormal) {
          let nx = ((cur[i00] + cur[i10] + cur[i01] + cur[i11]) / 1020) * 2 - 1;
          let ny = ((cur[i00 + 1] + cur[i10 + 1] + cur[i01 + 1] + cur[i11 + 1]) / 1020) * 2 - 1;
          let nz = ((cur[i00 + 2] + cur[i10 + 2] + cur[i01 + 2] + cur[i11 + 2]) / 1020) * 2 - 1;
          const len = Math.hypot(nx, ny, nz) || 1;
          next[o] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
          next[o + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
          next[o + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
          next[o + 3] = 255;
        } else if (isFoliage) {
          // Alpha-weighted color average so transparent borders never bleed black halos into leaves!
          const a0 = cur[i00 + 3], a1 = cur[i10 + 3], a2 = cur[i01 + 3], a3 = cur[i11 + 3];
          const aSum = a0 + a1 + a2 + a3;
          if (aSum > 0) {
            next[o] = Math.round((cur[i00] * a0 + cur[i10] * a1 + cur[i01] * a2 + cur[i11] * a3) / aSum);
            next[o + 1] = Math.round((cur[i00 + 1] * a0 + cur[i10 + 1] * a1 + cur[i01 + 1] * a2 + cur[i11 + 1] * a3) / aSum);
            next[o + 2] = Math.round((cur[i00 + 2] * a0 + cur[i10 + 2] * a1 + cur[i01 + 2] * a2 + cur[i11 + 2] * a3) / aSum);
          }
          next[o + 3] = Math.min(255, Math.round((aSum / 4) * 1.12));
        } else {
          next[o] = (cur[i00] + cur[i10] + cur[i01] + cur[i11] + 2) >> 2;
          next[o + 1] = (cur[i00 + 1] + cur[i10 + 1] + cur[i01 + 1] + cur[i11 + 1] + 2) >> 2;
          next[o + 2] = (cur[i00 + 2] + cur[i10 + 2] + cur[i01 + 2] + cur[i11 + 2] + 2) >> 2;
          next[o + 3] = (cur[i00 + 3] + cur[i10 + 3] + cur[i01 + 3] + cur[i11 + 3] + 2) >> 2;
        }
      }
    }
    levels.push({ size: nextSize, bytes: next });
    cur = next;
    curSize = nextSize;
  }
  return levels;
}

/**
 * Photorealistic weathered coastal timber grade:
 * softens cartoon ink seams in source images, adds subtle sun-bleached driftwood grain,
 * and grounds saturation so wood harmonizes naturally with physical sky & ocean photography.
 */
function gradeWeatheredSurface(bytes, width, height, { desat = 0.24, liftFloor = 24, warmDrift = [208, 196, 178], grainMix = 0.08, seed = 101 }) {
  const rng = createRng(seed);
  // Precompute soft fine horizontal/vertical wood fiber variation
  const rowFiber = new Float32Array(height);
  for (let y = 0; y < height; y++) {
    rowFiber[y] = (Math.sin(y * 0.21 + seed) * 0.5 + Math.sin(y * 0.67) * 0.3 + (rng() - 0.5) * 0.4);
  }
  for (let y = 0; y < height; y++) {
    const f = rowFiber[y];
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      let r = bytes[i];
      let g = bytes[i + 1];
      let b = bytes[i + 2];

      // Lift harsh black cartoon ink seams softly toward weathered shadow wood
      r = Math.max(r, liftFloor + (r * 0.65));
      g = Math.max(g, liftFloor + (g * 0.65));
      b = Math.max(b, liftFloor + (b * 0.65));

      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      r = r * (1 - desat) + (luma * 0.62 + warmDrift[0] * 0.38) * desat;
      g = g * (1 - desat) + (luma * 0.62 + warmDrift[1] * 0.38) * desat;
      b = b * (1 - desat) + (luma * 0.62 + warmDrift[2] * 0.38) * desat;

      const micro = (f + Math.sin(x * 0.09 + y * 0.03) * 0.4) * 255 * grainMix;
      bytes[i] = Math.max(0, Math.min(255, Math.round(r + micro)));
      bytes[i + 1] = Math.max(0, Math.min(255, Math.round(g + micro * 0.96)));
      bytes[i + 2] = Math.max(0, Math.min(255, Math.round(b + micro * 0.90)));
    }
  }
}

/**
 * Synthesize band-limited, seam-free photorealistic coastal wood textures!
 * Because our 3D architecture ALREADY builds real individual 3D planks with real 3D gaps,
 * baking 6-10 fake 1px black plank grooves + nail dots inside the texture causes severe
 * sub-pixel moire crawling when the raft gently rocks. Clean continuous wood grain is 100% stable!
 */
function paintCleanWoodGrain(ctx, { baseColor, grainDark, grainLight, paintPeel = null, vertical = false, seed = 101 }) {
  const rng = createRng(seed);
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, MAT_SIZE, MAT_SIZE);

  // Broad soft sun-bleaching & salt-weathering tonal clouds (low-frequency, zero aliasing!)
  for (let i = 0; i < 42; i++) {
    const x = rng() * MAT_SIZE;
    const y = rng() * MAT_SIZE;
    const rx = (vertical ? 18 + rng() * 38 : 70 + rng() * 140);
    const ry = (vertical ? 70 + rng() * 140 : 18 + rng() * 38);
    const grad = ctx.createRadialGradient(x, y, 4, x, y, Math.max(rx, ry));
    const col = rng() > 0.48 ? grainLight : grainDark;
    grad.addColorStop(0, col);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Smooth, band-limited organic wood fibers (min width 3.5-8px so they NEVER alias at 1x or 2x!)
  const strokes = 95;
  ctx.lineCap = "round";
  for (let i = 0; i < strokes; i++) {
    const t = (i + rng() * 0.7) / strokes;
    const mainPos = t * MAT_SIZE;
    const amp = 3 + rng() * 9;
    const freq = (1 + Math.floor(rng() * 2)) * (Math.PI * 2 / MAT_SIZE);
    const phase = rng() * Math.PI * 2;
    ctx.strokeStyle = rng() > 0.45 ? grainDark : grainLight;
    ctx.lineWidth = 3.5 + rng() * 6.5;
    ctx.beginPath();
    for (let s = 0; s <= 32; s++) {
      const along = (s / 32) * MAT_SIZE;
      const offset = Math.sin(along * freq + phase) * amp;
      const px = vertical ? mainPos + offset : along;
      const py = vertical ? along : mainPos + offset;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Optional soft weathered paint-wear patches (broad organic salt-peel, zero 1px sharp edges!)
  if (paintPeel) {
    for (let i = 0; i < 18; i++) {
      const x = rng() * MAT_SIZE;
      const y = rng() * MAT_SIZE;
      const w = vertical ? 14 + rng() * 28 : 48 + rng() * 95;
      const h = vertical ? 48 + rng() * 95 : 14 + rng() * 28;
      const g = ctx.createRadialGradient(x, y, 3, x, y, Math.max(w, h) * 0.55);
      g.addColorStop(0, paintPeel);
      g.addColorStop(0.65, paintPeel);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - w, y - h, w * 2, h * 2);
    }
  }
}

function paintCrateWood(ctx) {
  paintCleanWoodGrain(ctx, {
    baseColor: "#c8a474",
    grainDark: "rgba(112, 76, 42, 0.16)",
    grainLight: "rgba(232, 206, 168, 0.18)",
    vertical: false,
    seed: 303,
  });
}

function paintTerracottaFabric(ctx) {
  const rng = createRng(505);
  ctx.fillStyle = "#e0d4c2";
  ctx.fillRect(0, 0, MAT_SIZE, MAT_SIZE);
  for (let i = 0; i < MAT_SIZE; i += 4) {
    ctx.fillStyle = `rgba(110, 86, 62, ${0.03 + rng() * 0.03})`;
    ctx.fillRect(i, 0, 1, MAT_SIZE);
    ctx.fillStyle = `rgba(255, 250, 240, ${0.03 + rng() * 0.03})`;
    ctx.fillRect(0, i, MAT_SIZE, 1);
  }
  for (let i = 0; i < 480; i++) {
    ctx.fillStyle = rng() > 0.5 ? "rgba(255,250,242,0.04)" : "rgba(95,72,52,0.035)";
    ctx.beginPath();
    ctx.arc(rng() * MAT_SIZE, rng() * MAT_SIZE, 1.5 + rng() * 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintSolarPanel(ctx) {
  const rng = createRng(606);
  ctx.fillStyle = "#162d47";
  ctx.fillRect(0, 0, MAT_SIZE, MAT_SIZE);
  const cols = 6;
  const rows = 8;
  const cw = MAT_SIZE / cols;
  const rh = MAT_SIZE / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = `hsl(${213 + (rng() - 0.5) * 6}, 54%, ${18 + (rng() - 0.5) * 5}%)`;
      ctx.fillRect(c * cw + 3, r * rh + 3, cw - 6, rh - 6);
    }
  }
  ctx.strokeStyle = "rgba(205, 230, 250, 0.72)";
  ctx.lineWidth = 3;
  for (let c = 0; c <= cols; c++) {
    ctx.beginPath();
    ctx.moveTo(c * cw, 0);
    ctx.lineTo(c * cw, MAT_SIZE);
    ctx.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * rh);
    ctx.lineTo(MAT_SIZE, r * rh);
    ctx.stroke();
  }
}

function paintDarkTimberBark(ctx) {
  paintCleanWoodGrain(ctx, {
    baseColor: "#634c3b",
    grainDark: "rgba(42, 28, 18, 0.24)",
    grainLight: "rgba(136, 110, 88, 0.16)",
    vertical: true,
    seed: 909,
  });
}

/**
 * Hand-painted Pixar Luca / Studio Ghibli stylized coastal angler face texture (512x512).
 * UV convention: u=0.5, v=0.5 is exact front center (+Z); u=0/1 wraps behind skull under hair.
 */
function paintCharacterFace(ctx) {
  const S = MAT_SIZE;
  // Base warm sun-tanned Mediterranean skin tone with gentle painterly shading
  const bg = ctx.createLinearGradient(0, 0, 0, S);
  bg.addColorStop(0.0, "#d8a07a");
  bg.addColorStop(0.45, "#edb892");
  bg.addColorStop(0.75, "#e5ab84");
  bg.addColorStop(1.0, "#c88d68");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  // Subtle warm painterly cheek blush (left & right cheeks around u=0.415 / 0.585, v=0.575)
  for (const cx of [S * 0.405, S * 0.595]) {
    const blush = ctx.createRadialGradient(cx, S * 0.575, 4, cx, S * 0.575, S * 0.068);
    blush.addColorStop(0.0, "rgba(218, 102, 78, 0.36)");
    blush.addColorStop(0.55, "rgba(218, 108, 82, 0.14)");
    blush.addColorStop(1.0, "rgba(218, 108, 82, 0.0)");
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.arc(cx, S * 0.575, S * 0.068, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sun-kissed coastal freckles scattered lightly across cheeks & nose bridge
  ctx.fillStyle = "rgba(148, 86, 54, 0.34)";
  const frecklePts = [
    [0.42, 0.555, 2.0], [0.435, 0.568, 1.7], [0.405, 0.572, 1.8], [0.45, 0.558, 1.5],
    [0.58, 0.555, 2.0], [0.565, 0.568, 1.7], [0.595, 0.572, 1.8], [0.55, 0.558, 1.5],
    [0.488, 0.552, 1.5], [0.512, 0.554, 1.5], [0.500, 0.545, 1.4],
  ];
  for (const [fx, fy, fr] of frecklePts) {
    ctx.beginPath();
    ctx.arc(fx * S, fy * S, fr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft brow shadow & expressive Pixar/Ghibli eyes!
  for (const side of [-1, 1]) {
    const ex = S * (0.5 + side * 0.062);
    const ey = S * 0.495;

    // Warm arched dark espresso eyebrow
    ctx.strokeStyle = "#3a2419";
    ctx.lineWidth = 6.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(ex - side * 19, ey - 28);
    ctx.quadraticCurveTo(ex, ey - 37, ex + side * 20, ey - 25);
    ctx.stroke();

    // Soft sclera (warm ivory-white, never harsh pure #fff!)
    ctx.fillStyle = "#f7f1e6";
    ctx.beginPath();
    ctx.ellipse(ex, ey, 16.5, 18.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rich chestnut-espresso iris with warm sunlit lower rim
    const irisGrad = ctx.createLinearGradient(ex, ey - 15, ex, ey + 15);
    irisGrad.addColorStop(0.0, "#1d120c");
    irisGrad.addColorStop(0.55, "#422717");
    irisGrad.addColorStop(1.0, "#7c4c28");
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(ex - side * 1.2, ey + 1.0, 12.2, 14.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Deep glossy pupil
    ctx.fillStyle = "#120a07";
    ctx.beginPath();
    ctx.ellipse(ex - side * 1.2, ey + 0.5, 6.2, 7.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp dual Disney/Pixar white specular catchlights!
    ctx.fillStyle = "#fffdf6";
    ctx.beginPath();
    ctx.arc(ex - side * 1.2 + 4.4, ey - 5.2, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex - side * 1.2 - 4.2, ey + 5.8, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Expressive dark upper eyelash arc
    ctx.strokeStyle = "#1f130d";
    ctx.lineWidth = 4.8;
    ctx.beginPath();
    ctx.arc(ex, ey + 2, 17.2, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  }

  // Gentle nose tip warm highlight + soft under-nose tint
  ctx.fillStyle = "rgba(176, 102, 72, 0.28)";
  ctx.beginPath();
  ctx.ellipse(S * 0.5, S * 0.568, 8.5, 4.0, 0, 0, Math.PI * 2);
  ctx.fill();

  // Peaceful gentle coastal smile
  ctx.strokeStyle = "#8a4a36";
  ctx.lineWidth = 3.8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(S * 0.468, S * 0.635);
  ctx.quadraticCurveTo(S * 0.500, S * 0.654, S * 0.532, S * 0.635);
  ctx.stroke();
}

function drawLeafShape(ctx, x, y, len, wid, angle, fillGradColors, veinColor) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const grad = ctx.createLinearGradient(0, 0, len, 0);
  grad.addColorStop(0, fillGradColors[0]);
  grad.addColorStop(0.55, fillGradColors[1]);
  grad.addColorStop(1, fillGradColors[2]);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.28, -wid, len * 0.76, -wid * 0.78, len, 0);
  ctx.bezierCurveTo(len * 0.76, wid * 0.78, len * 0.28, wid, 0, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "rgba(28, 52, 22, 0.45)";
  ctx.lineWidth = 2.0;
  ctx.stroke();

  ctx.strokeStyle = veinColor;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(len * 0.06, 0);
  ctx.lineTo(len * 0.86, 0);
  ctx.stroke();

  ctx.restore();
}

function paintTreeLeafSprig(ctx) {
  ctx.clearRect(0, 0, LEAF_SIZE, LEAF_SIZE);
  const rng = createRng(2025);

  ctx.strokeStyle = "#4b3826";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(256, 478);
  ctx.quadraticCurveTo(246, 320, 260, 120);
  ctx.stroke();

  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(252, 340);
  ctx.lineTo(148, 255);
  ctx.moveTo(254, 305);
  ctx.lineTo(366, 228);
  ctx.moveTo(256, 215);
  ctx.lineTo(165, 148);
  ctx.moveTo(258, 195);
  ctx.lineTo(348, 132);
  ctx.stroke();

  // Authentic Mediterranean olive / cypress sage palette (ZERO neon lime green!)
  const leafPalettes = [
    ["#1d311a", "#375227", "#617838"],
    ["#253c20", "#46622f", "#7a8d44"],
    ["#162716", "#2b4322", "#4e6632"],
    ["#2e4422", "#556f36", "#8c9c4e"],
  ];

  const specs = [
    [252, 420, 128, 52, -2.42],
    [258, 412, 125, 50, -0.68],
    [206, 326, 136, 54, -2.72],
    [154, 282, 124, 50, -2.28],
    [136, 255, 118, 48, -1.82],
    [304, 305, 138, 54, -0.42],
    [354, 258, 126, 50, -0.82],
    [372, 232, 118, 46, -1.24],
    [248, 336, 126, 52, -1.96],
    [262, 304, 128, 52, -1.16],
    [212, 212, 132, 52, -2.42],
    [164, 168, 122, 48, -1.92],
    [308, 198, 130, 50, -0.66],
    [352, 152, 120, 48, -1.18],
    [258, 196, 128, 52, -1.58],
    [258, 146, 118, 48, -1.32],
    [252, 142, 116, 48, -1.86],
    [260, 116, 108, 46, -1.56],
    [186, 240, 114, 46, -1.55],
    [328, 224, 114, 46, -1.58],
  ];

  for (let i = 0; i < specs.length; i++) {
    const [x, y, len, wid, ang] = specs[i];
    const pal = leafPalettes[Math.floor(rng() * leafPalettes.length)];
    drawLeafShape(ctx, x, y, len, wid, ang + (rng() - 0.5) * 0.14, pal, "rgba(195, 228, 118, 0.55)");
  }
}

function paintPlantFrondSprig(ctx) {
  ctx.clearRect(0, 0, LEAF_SIZE, LEAF_SIZE);
  const rng = createRng(3035);
  const palA = ["#1c3c26", "#355d37", "#5e8346"];
  const palB = ["#264724", "#446c33", "#749248"];

  const count = 11;
  for (let i = 0; i < count; i++) {
    const u = (i / (count - 1)) * 2 - 1;
    const ang = -Math.PI / 2 + u * 1.15;
    const len = 175 + (1 - Math.abs(u)) * 135 + (rng() - 0.5) * 28;
    const wid = 34 + (1 - Math.abs(u)) * 14;
    const pal = i % 2 === 0 ? palA : palB;
    drawLeafShape(ctx, 256 + u * 28, 468, len, wid, ang, pal, "rgba(210, 238, 148, 0.5)");
  }
}

function buildWaveSpectrumBytes() {
  const harmonics = [];
  for (let i = 0; i < 28; i++) {
    const kx = Math.round(1 + Math.cos(i * 2.39) * (2 + i * 0.42));
    const kz = Math.round(2 + Math.sin(i * 1.71) * (2 + i * 0.48));
    const kLen = Math.hypot(kx, kz) || 1;
    const amp = 1.0 / Math.pow(kLen, 1.35);
    const phase = i * 1.917 + 0.5;
    harmonics.push({ kx, kz, amp, phase });
  }

  const heights = new Float32Array(WAVE_SIZE * WAVE_SIZE);
  const dxArr = new Float32Array(WAVE_SIZE * WAVE_SIZE);
  const dzArr = new Float32Array(WAVE_SIZE * WAVE_SIZE);
  let maxH = 1e-5;
  let maxSlope = 1e-5;

  for (let y = 0; y < WAVE_SIZE; y++) {
    const v = (y / WAVE_SIZE) * Math.PI * 2;
    for (let x = 0; x < WAVE_SIZE; x++) {
      const u = (x / WAVE_SIZE) * Math.PI * 2;
      let h = 0;
      let gx = 0;
      let gz = 0;
      for (let i = 0; i < harmonics.length; i++) {
        const w = harmonics[i];
        const arg = w.kx * u + w.kz * v + w.phase;
        const s = Math.sin(arg);
        const c = Math.cos(arg);
        h += s * w.amp;
        gx += c * w.kx * w.amp;
        gz += c * w.kz * w.amp;
      }
      const idx = y * WAVE_SIZE + x;
      heights[idx] = h;
      dxArr[idx] = gx;
      dzArr[idx] = gz;
      if (Math.abs(h) > maxH) maxH = Math.abs(h);
      const sl = Math.max(Math.abs(gx), Math.abs(gz));
      if (sl > maxSlope) maxSlope = sl;
    }
  }

  const bytes = new Uint8Array(WAVE_SIZE * WAVE_SIZE * 4);
  for (let i = 0; i < WAVE_SIZE * WAVE_SIZE; i++) {
    const hn = heights[i] / maxH;
    const sx = dxArr[i] / maxSlope;
    const sz = dzArr[i] / maxSlope;
    const crest = Math.max(0, Math.min(1, (hn + 0.15) * 0.95));
    bytes[i * 4] = Math.round((hn * 0.5 + 0.5) * 255);
    bytes[i * 4 + 1] = Math.round((sx * 0.5 + 0.5) * 255);
    bytes[i * 4 + 2] = Math.round((sz * 0.5 + 0.5) * 255);
    bytes[i * 4 + 3] = Math.round(crest * 255);
  }
  return bytes;
}

/**
 * Load & synthesize all CPU-side pixel buffers once so both WebGPU and WebGL2 renderers
 * share 100% identical painterly textures, normal maps, alpha foliage sprites, and wave spectra.
 */
export async function buildLookDevTextureData() {
  const [cloudsCanvas, corrugatedCanvas, canvasClothCanvas] = await Promise.all([
    loadImageCanvas("/assets/textures/clouds.jpg", 1024, 512),
    loadImageCanvas("/assets/textures/corrugated-metal.jpg", MAT_SIZE, MAT_SIZE),
    loadImageCanvas("/assets/textures/sail-canvas.jpg", MAT_SIZE, MAT_SIZE),
  ]);

  const scratch = document.createElement("canvas");
  scratch.width = MAT_SIZE;
  scratch.height = MAT_SIZE;
  const sctx = scratch.getContext("2d");

  const normalStrengths = [0.85, 0.80, 0.85, 0.90, 1.35, 1.40, 1.65, 1.05, 0.20];
  const albedoLayers = [];
  const normalLayers = [];

  for (let layer = 0; layer < MAT_LAYERS; layer++) {
    sctx.clearRect(0, 0, MAT_SIZE, MAT_SIZE);
    if (layer === 0) {
      // Clean weathered seaside painted timber (zero baked fake 1px black seams -> 100% shimmer-free!)
      paintCleanWoodGrain(sctx, {
        baseColor: "#78b5b6",
        grainDark: "rgba(54, 102, 108, 0.20)",
        grainLight: "rgba(182, 218, 216, 0.22)",
        paintPeel: "rgba(178, 158, 128, 0.22)",
        vertical: true,
        seed: 101,
      });
    } else if (layer === 1) {
      // Clean sun-bleached coastal driftwood planks (zero baked black grooves or nail-dot aliasing!)
      paintCleanWoodGrain(sctx, {
        baseColor: "#cfc1ab",
        grainDark: "rgba(128, 110, 88, 0.18)",
        grainLight: "rgba(238, 232, 220, 0.22)",
        vertical: false,
        seed: 202,
      });
    } else if (layer === 2) paintCrateWood(sctx);
    else if (layer === 3) paintTerracottaFabric(sctx);
    else if (layer === 4) paintSolarPanel(sctx);
    else if (layer === 5) paintDarkTimberBark(sctx);
    else if (layer === 6) sctx.drawImage(corrugatedCanvas, 0, 0);
    else if (layer === 7) sctx.drawImage(canvasClothCanvas, 0, 0);
    else paintCharacterFace(sctx);

    const img = sctx.getImageData(0, 0, MAT_SIZE, MAT_SIZE);
    const albedoBytes = new Uint8Array(img.data.buffer.slice(0));
    if (layer === 6) {
      gradeWeatheredSurface(albedoBytes, MAT_SIZE, MAT_SIZE, { desat: 0.28, liftFloor: 36, warmDrift: [164, 174, 178], grainMix: 0.02, seed: 66 });
    }
    const normalBytes = computeSobelNormalMap(albedoBytes, MAT_SIZE, MAT_SIZE, normalStrengths[layer]);
    albedoLayers.push(albedoBytes);
    normalLayers.push(normalBytes);
  }

  const leafCanvas = document.createElement("canvas");
  leafCanvas.width = LEAF_SIZE;
  leafCanvas.height = LEAF_SIZE;
  const lctx = leafCanvas.getContext("2d");

  paintTreeLeafSprig(lctx);
  const foliageLayer0 = new Uint8Array(lctx.getImageData(0, 0, LEAF_SIZE, LEAF_SIZE).data.buffer.slice(0));
  paintPlantFrondSprig(lctx);
  const foliageLayer1 = new Uint8Array(lctx.getImageData(0, 0, LEAF_SIZE, LEAF_SIZE).data.buffer.slice(0));

  const cctx = cloudsCanvas.getContext("2d");
  const skyBytes = new Uint8Array(cctx.getImageData(0, 0, cloudsCanvas.width, cloudsCanvas.height).data.buffer.slice(0));
  const waveBytes = buildWaveSpectrumBytes();

  return {
    matSize: MAT_SIZE,
    matLayers: MAT_LAYERS,
    albedoLayers,
    normalLayers,
    leafSize: LEAF_SIZE,
    foliageLayers: [foliageLayer0, foliageLayer1],
    skyWidth: cloudsCanvas.width,
    skyHeight: cloudsCanvas.height,
    skyBytes,
    waveSize: WAVE_SIZE,
    waveBytes,
  };
}

export async function createLookDevTexturePack(device) {
  const data = await buildLookDevTextureData();
  const matMips = Math.floor(Math.log2(data.matSize)) + 1;
  const leafMips = Math.floor(Math.log2(data.leafSize)) + 1;

  const albedoTex = device.createTexture({
    label: "lookdev-albedo-array",
    size: [data.matSize, data.matSize, data.matLayers],
    mipLevelCount: matMips,
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });

  const normalTex = device.createTexture({
    label: "lookdev-normal-array",
    size: [data.matSize, data.matSize, data.matLayers],
    mipLevelCount: matMips,
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });

  // Upload complete trilinear mipmap chains so wood planks & normal maps NEVER shimmer or crawl!
  for (let layer = 0; layer < data.matLayers; layer++) {
    const aChain = buildMipChain(data.albedoLayers[layer], data.matSize, { isNormal: false });
    const nChain = buildMipChain(data.normalLayers[layer], data.matSize, { isNormal: true });
    for (let mip = 0; mip < matMips; mip++) {
      const s = aChain[mip].size;
      device.queue.writeTexture(
        { texture: albedoTex, mipLevel: mip, origin: [0, 0, layer] },
        aChain[mip].bytes,
        { bytesPerRow: s * 4, rowsPerImage: s },
        [s, s, 1]
      );
      device.queue.writeTexture(
        { texture: normalTex, mipLevel: mip, origin: [0, 0, layer] },
        nChain[mip].bytes,
        { bytesPerRow: s * 4, rowsPerImage: s },
        [s, s, 1]
      );
    }
  }

  const foliageTex = device.createTexture({
    label: "lookdev-foliage-array",
    size: [data.leafSize, data.leafSize, 2],
    mipLevelCount: leafMips,
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  for (let layer = 0; layer < 2; layer++) {
    const fChain = buildMipChain(data.foliageLayers[layer], data.leafSize, { isFoliage: true });
    for (let mip = 0; mip < leafMips; mip++) {
      const s = fChain[mip].size;
      device.queue.writeTexture(
        { texture: foliageTex, mipLevel: mip, origin: [0, 0, layer] },
        fChain[mip].bytes,
        { bytesPerRow: s * 4, rowsPerImage: s },
        [s, s, 1]
      );
    }
  }

  const skyTex = device.createTexture({
    label: "lookdev-sky-dome",
    size: [data.skyWidth, data.skyHeight, 1],
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  device.queue.writeTexture(
    { texture: skyTex },
    data.skyBytes,
    { bytesPerRow: data.skyWidth * 4, rowsPerImage: data.skyHeight },
    [data.skyWidth, data.skyHeight, 1]
  );

  const waveTex = device.createTexture({
    label: "ocean-28wave-spectrum",
    size: [data.waveSize, data.waveSize, 1],
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  device.queue.writeTexture(
    { texture: waveTex },
    data.waveBytes,
    { bytesPerRow: data.waveSize * 4, rowsPerImage: data.waveSize },
    [data.waveSize, data.waveSize, 1]
  );

  const matSampler = device.createSampler({
    addressModeU: "repeat",
    addressModeV: "repeat",
    magFilter: "linear",
    minFilter: "linear",
  });

  const foliageSampler = device.createSampler({
    addressModeU: "clamp-to-edge",
    addressModeV: "clamp-to-edge",
    magFilter: "linear",
    minFilter: "linear",
  });

  const skySampler = device.createSampler({
    addressModeU: "mirror-repeat",
    addressModeV: "clamp-to-edge",
    magFilter: "linear",
    minFilter: "linear",
  });

  const waveSampler = device.createSampler({
    addressModeU: "repeat",
    addressModeV: "repeat",
    magFilter: "linear",
    minFilter: "linear",
  });

  return {
    albedoTex,
    albedoView: albedoTex.createView({ dimension: "2d-array" }),
    normalTex,
    normalView: normalTex.createView({ dimension: "2d-array" }),
    foliageTex,
    foliageView: foliageTex.createView({ dimension: "2d-array" }),
    skyTex,
    skyView: skyTex.createView(),
    waveTex,
    waveView: waveTex.createView(),
    matSampler,
    foliageSampler,
    skySampler,
    waveSampler,
    destroy() {
      albedoTex.destroy();
      normalTex.destroy();
      foliageTex.destroy();
      skyTex.destroy();
      waveTex.destroy();
    },
  };
}
