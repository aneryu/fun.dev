// Accurate, recognizable minimalist 3D prop & architectural component library.
// Every prop uses true structural proportions (real cylindrical wheels, swan-neck lamps,
// slatted benches, ribbed parasols, shutters, articulated desk lamps, tripod telescopes)
// rendered cleanly on warm paper with crisp hand-drawn ink lines and focused colour accents.

import { PALETTE, tint } from "./palette.js";
import { scheduleLevel } from "./clock.js";

function rotXZ(x, z, yaw) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [x * c + z * s, -x * s + z * c];
}

// 1. Accurate Route 7 Yellow Bus: cylindrical tires, side mirrors, folding door, roof AC, wipers
export function drawYellowBus(d, bx, bz) {
  const paper = d.look.paper;
  const ink = d.look.ink;
  const busFill = PALETTE.yellow;
  const glassFill = tint(PALETTE.blue, 0.36, paper);
  const darkTrim = tint(ink, 0.78, paper);

  // Main chassis body (y: 0.52 -> 2.86)
  d.box({ at: [bx, 0.52, bz], size: [8.2, 2.34, 2.32], fill: busFill }, { width: 0.95 });
  // Roof AC pod & rear vent
  d.box({ at: [bx - 0.5, 2.86, bz], size: [2.1, 0.22, 1.4], fill: paper }, { width: 0.75 });
  d.box({ at: [bx + 2.2, 2.86, bz], size: [0.9, 0.12, 1.0], fill: paper }, { width: 0.65 });
  // Crisp waist trim stripe on both sides
  d.line([bx - 4.1, 1.38, bz - 1.18], [bx + 4.1, 1.38, bz - 1.18], { width: 0.75 });
  d.line([bx - 4.1, 1.38, bz + 1.18], [bx + 4.1, 1.38, bz + 1.18], { width: 0.75 });

  // North-side passenger windows (facing bus stop) + South-side full row of windows (360° accurate!)
  for (const wx of [-2.85, -1.3, 0.25]) {
    d.quad([bx + wx - 0.62, 1.54, bz - 1.18], [bx + wx + 0.62, 1.54, bz - 1.18], [bx + wx + 0.62, 2.46, bz - 1.18], [bx + wx - 0.62, 2.46, bz - 1.18], glassFill);
    d.outline([[bx + wx - 0.62, 1.54, bz - 1.18], [bx + wx + 0.62, 1.54, bz - 1.18], [bx + wx + 0.62, 2.46, bz - 1.18], [bx + wx - 0.62, 2.46, bz - 1.18]], { width: 0.65 });
  }
  for (const wx of [-2.85, -1.3, 0.25, 1.85, 3.15]) {
    const hw = wx > 2.5 ? 0.5 : 0.62;
    d.quad([bx + wx - hw, 1.54, bz + 1.18], [bx + wx + hw, 1.54, bz + 1.18], [bx + wx + hw, 2.46, bz + 1.18], [bx + wx - hw, 2.46, bz + 1.18], glassFill);
    d.outline([[bx + wx - hw, 1.54, bz + 1.18], [bx + wx + hw, 1.54, bz + 1.18], [bx + wx + hw, 2.46, bz + 1.18], [bx + wx - hw, 2.46, bz + 1.18]], { width: 0.65 });
  }
  // Twin-leaf folding passenger door at x = bx + 2.25
  const dx = bx + 2.25;
  d.quad([dx - 0.6, 0.62, bz - 1.18], [dx + 0.6, 0.62, bz - 1.18], [dx + 0.6, 2.48, bz - 1.18], [dx - 0.6, 2.48, bz - 1.18], paper);
  d.outline([[dx - 0.6, 0.62, bz - 1.18], [dx + 0.6, 0.62, bz - 1.18], [dx + 0.6, 2.48, bz - 1.18], [dx - 0.6, 2.48, bz - 1.18]], { width: 0.75 });
  d.line([dx, 0.62, bz - 1.19], [dx, 2.48, bz - 1.19], { width: 0.65 });
  for (const ox of [-0.28, 0.28]) {
    d.quad([dx + ox - 0.2, 1.48, bz - 1.19], [dx + ox + 0.2, 1.48, bz - 1.19], [dx + ox + 0.2, 2.36, bz - 1.19], [dx + ox - 0.2, 2.36, bz - 1.19], glassFill);
    d.outline([[dx + ox - 0.2, 1.48, bz - 1.19], [dx + ox + 0.2, 1.48, bz - 1.19], [dx + ox + 0.2, 2.36, bz - 1.19], [dx + ox - 0.2, 2.36, bz - 1.19]], { width: 0.5 });
  }

  // Front face: windshield, wipers, destination header, headlights, grille & bumper
  const fx = bx + 4.13;
  d.quad([fx, 1.45, bz - 0.98], [fx, 1.45, bz + 0.98], [fx, 2.38, bz + 0.98], [fx, 2.38, bz - 0.98], glassFill);
  d.outline([[fx, 1.45, bz - 0.98], [fx, 1.45, bz + 0.98], [fx, 2.38, bz + 0.98], [fx, 2.38, bz - 0.98]], { width: 0.75 });
  // Windshield wipers
  d.line([fx + 0.02, 1.48, bz - 0.45], [fx + 0.02, 1.88, bz - 0.15], { width: 0.5 });
  d.line([fx + 0.02, 1.48, bz + 0.35], [fx + 0.02, 1.88, bz + 0.65], { width: 0.5 });
  // Destination display box
  d.quad([fx + 0.01, 2.48, bz - 0.62], [fx + 0.01, 2.48, bz + 0.62], [fx + 0.01, 2.74, bz + 0.62], [fx + 0.01, 2.74, bz - 0.62], PALETTE.blue);
  d.outline([[fx + 0.01, 2.48, bz - 0.62], [fx + 0.01, 2.48, bz + 0.62], [fx + 0.01, 2.74, bz + 0.62], [fx + 0.01, 2.74, bz - 0.62]], { width: 0.6 });
  // Front grille bars & bumper
  for (const gy of [0.88, 1.0, 1.12]) d.line([fx + 0.01, gy, bz - 0.42], [fx + 0.01, gy, bz + 0.42], { width: 0.5 });
  d.box({ at: [bx + 4.18, 0.56, bz], size: [0.16, 0.2, 2.28], fill: paper }, { width: 0.7 });
  d.box({ at: [bx - 4.18, 0.56, bz], size: [0.16, 0.2, 2.28], fill: paper }, { width: 0.7 });
  // Headlights & rear taillights
  for (const hz of [-0.78, 0.78]) {
    const beams = d.env ? Math.max(d.env.lamps, 0) : 0;
    d.tube([bx + 4.08, 1.02, bz + hz], 0.13, [bx + 4.16, 1.02, bz + hz], 0.13, { fill: d.glow ? d.glow([1, 0.97, 0.86], beams) : paper }, { width: 0.6 });
    d.box({ at: [bx - 4.13, 1.02, bz + hz], size: [0.06, 0.22, 0.28], fill: d.glow ? d.glow([1, 0.3, 0.18], beams) : PALETTE.orange }, { width: 0.55 });
  }
  if (d.light && d.env && d.env.lamps > 0.01) {
    // Headlight pool on the road ahead + warm cabin light
    d.light([bx + 6.2, 0.9, bz], [1, 0.95, 0.82], 9, 1.4 * d.env.lamps);
    for (const hz of [-0.78, 0.78]) d.halo([bx + 4.2, 1.02, bz + hz], [1, 0.95, 0.85], 0.6, d.env.lamps);
    d.light([bx - 0.5, 2.2, bz], WINDOW_WARM, 5, 0.6 * d.env.lamps);
  }
  // Side-view mirrors on curved brackets
  for (const side of [-1, 1]) {
    const mz = bz + side * 1.38;
    d.stroke([[bx + 3.9, 2.2, bz + side * 1.16], [bx + 4.25, 2.22, mz], [bx + 4.25, 1.98, mz]], { width: 0.55 });
    d.box({ at: [bx + 4.25, 1.78, mz], size: [0.08, 0.32, 0.16], fill: darkTrim }, { width: 0.55 });
  }

  // Real cylindrical wheels (aligned along Z axis!) with white steel rims
  for (const wx of [-2.45, 2.45]) {
    for (const side of [-1, 1]) {
      const zIn = bz + side * 0.72;
      const zOut = bz + side * 1.12;
      d.tube([bx + wx, 0.42, zIn], 0.42, [bx + wx, 0.42, zOut], 0.42, { fill: darkTrim }, { width: 0.75 });
      d.tube([bx + wx, 0.42, zOut], 0.18, [bx + wx, 0.42, zOut + side * 0.03], 0.18, { fill: paper }, { width: 0.5 });
    }
  }
  d.groundHatch([bx, 0, bz + 0.2], 4.2, 1.35, 0);
}

export const LAMP_WARM = [1.0, 0.78, 0.46];
export const WINDOW_WARM = [1.0, 0.82, 0.52];

// 2. Graceful Swan-Neck Streetlamp (stepped cast-iron base, tapered post, curved neck, bell shade)
export function drawSwanLamp(d, x, z, dirZ = 1) {
  const paper = d.look.paper;
  const lx = x;
  const lz = z + dirZ * 0.96;
  if (d.part !== "static") {
    const on = d.env ? d.env.lamps : 0;
    d.ball([lx, 3.88, lz], 0.1, { fill: d.glow ? d.glow([1.0, 0.86, 0.5], on) : PALETTE.yellow }, { width: 0.5 });
    if (d.light) {
      d.light([lx, 3.7, lz], LAMP_WARM, 11, 1.6 * on);
      d.halo([lx, 3.86, lz], LAMP_WARM, 1, on);
    }
  }
  if (d.part === "dynamic") return;
  const baseFill = tint(d.look.ink, 0.18, paper);
  // Stepped pedestal base
  d.tube([x, 0, z], 0.18, [x, 0.28, z], 0.15, { fill: baseFill }, { width: 0.75 });
  d.tube([x, 0.28, z], 0.12, [x, 0.72, z], 0.08, { fill: baseFill }, { width: 0.7 });
  // Tapered main post
  d.tube([x, 0.72, z], 0.055, [x, 4.15, z], 0.038, { fill: baseFill }, { width: 0.75 });
  // Smooth curved swan-neck arm
  const neck = [];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI;
    const ny = 4.15 + Math.sin(a) * 0.48;
    const nz = z + dirZ * (0.48 - Math.cos(a) * 0.48);
    neck.push([x, ny, nz]);
  }
  d.stroke(neck, { width: 0.8 });
  // Bell-shaped lampshade (the bulb lives in the dynamic layer above)
  d.tube([lx, 4.18, lz], 0.06, [lx, 3.92, lz], 0.24, { fill: PALETTE.blue, caps: [true, false] }, { width: 0.75 });
}

// 3. Accurate Slatted Wooden Bench with Cast-Iron Legs & Armrests
export function drawSlattedBench(d, x, y, z, yaw = 0, len = 2.4) {
  const seatFill = PALETTE.orange;
  const pt = (lx, ly, lz) => {
    const [rx, rz] = rotXZ(lx, lz, yaw);
    return [x + rx, y + ly, z + rz];
  };
  // 3 separate horizontal seat slats
  for (const sz of [-0.18, 0.0, 0.18]) {
    d.box({ at: pt(0, 0.42, sz), size: [len, 0.045, 0.13], yaw, fill: seatFill }, { width: 0.65 });
  }
  // 2 horizontal backrest slats angled slightly back
  for (const [by, bz] of [[0.64, -0.26], [0.84, -0.3]]) {
    d.box({ at: pt(0, by, bz), size: [len, 0.14, 0.045], yaw, fill: seatFill }, { width: 0.65 });
  }
  // Side leg frames + armrests
  const half = len * 0.42;
  for (const sx of [-half, half]) {
    d.line(pt(sx, 0, 0.24), pt(sx, 0.42, 0.22), { width: 0.85 });
    d.line(pt(sx, 0, -0.24), pt(sx, 0.92, -0.31), { width: 0.85 });
    d.line(pt(sx, 0.18, -0.22), pt(sx, 0.18, 0.22), { width: 0.6 });
    // Armrest loop
    d.stroke([pt(sx, 0.44, 0.24), pt(sx, 0.62, 0.24), pt(sx, 0.62, -0.26)], { width: 0.75 });
  }
}

// 4. Accurate Townhouse Facade (clean paper walls + coloured roof/shutters/awnings/recessed door)
export function drawTownhouse(d, b, fz) {
  const paper = d.look.paper;
  const wallFill = tint(PALETTE.tone, 0.22, paper); // crisp warm-ivory paper wall
  const glassFill = tint(PALETTE.blue, 0.34, paper);
  // Night: ground floor and upstairs switch on/off on their own deterministic schedules.
  const env = d.env;
  const dark = env ? env.lamps : 0;
  const downLit = env ? scheduleLevel(`house${b.x}:down`, env.hour, 18.6, 21.6, 1.4) * dark : 0;
  const upLit = env ? scheduleLevel(`house${b.x}:up`, env.hour, 19.4, 23.0, 1.6) * dark : 0;
  const downGlass = d.glow ? d.glow(WINDOW_WARM, downLit) : glassFill;
  const upGlass = d.glow ? d.glow(WINDOW_WARM, upLit) : glassFill;
  const shopX = b.x + b.w * 0.16;
  if (d.part !== "static") {
    // Window glass lives in the dynamic layer so it can light up at night.
    if (d.light) {
      d.light([shopX, 1.4, fz - 0.9], WINDOW_WARM, 6, 0.9 * downLit);
      d.light([b.x, 3.6, fz - 0.8], WINDOW_WARM, 6, 0.7 * upLit);
    }
    d.quad([shopX - 1.05, 0.7, fz - 0.02], [shopX + 1.05, 0.7, fz - 0.02], [shopX + 1.05, 2.02, fz - 0.02], [shopX - 1.05, 2.02, fz - 0.02], downLit > 0 ? downGlass : glassFill);
    for (const wx of [-b.w * 0.24, b.w * 0.24]) {
      const cx = b.x + wx;
      d.quad([cx - 0.54, 3.08, fz - 0.03], [cx + 0.54, 3.08, fz - 0.03], [cx + 0.54, 4.18, fz - 0.03], [cx - 0.54, 4.18, fz - 0.03], upLit > 0 ? upGlass : glassFill);
    }
  }
  if (d.part === "dynamic") return;

  // Main architectural body + crisp 0.28m stone foundation plinth (勒脚收口)
  const plinthFill = tint(PALETTE.tone, 0.72, paper);
  d.box({ at: [b.x, 0, fz + b.d / 2], size: [b.w + 0.08, 0.28, b.d + 0.08], fill: plinthFill }, { width: 0.75 });
  d.box({ at: [b.x, 0.28, fz + b.d / 2], size: [b.w, b.h - 0.28, b.d], fill: wallFill }, { width: 0.9 });

  // Roof: projecting pitched gable with real overhanging eaves, OR stepped parapet cornice + chimney
  if (b.gable > 0) {
    const xL = b.x - b.w / 2 - 0.28;
    const xR = b.x + b.w / 2 + 0.28;
    const zF = fz - 0.26;
    const zB = fz + b.d + 0.26;
    const ridgeY = b.h + b.gable;
    d.tri([b.x - b.w / 2, b.h, fz], [b.x + b.w / 2, b.h, fz], [b.x, ridgeY, fz], wallFill);
    d.tri([b.x - b.w / 2, b.h, fz + b.d], [b.x + b.w / 2, b.h, fz + b.d], [b.x, ridgeY, fz + b.d], wallFill);
    d.quad([xL, b.h - 0.08, zF], [xL, b.h - 0.08, zB], [b.x, ridgeY, zB], [b.x, ridgeY, zF], b.roof);
    d.quad([xR, b.h - 0.08, zF], [b.x, ridgeY, zF], [b.x, ridgeY, zB], [xR, b.h - 0.08, zB], b.roof);
    // Complete closed outlines on both front/back gable rakes, ridge, and eaves
    d.stroke([[xL, b.h - 0.08, zF], [b.x, ridgeY, zF], [xR, b.h - 0.08, zF]], { width: 0.95 });
    d.stroke([[xL, b.h - 0.08, zB], [b.x, ridgeY, zB], [xR, b.h - 0.08, zB]], { width: 0.9 });
    d.line([b.x, ridgeY, zF], [b.x, ridgeY, zB], { width: 0.85 });
    d.line([xL, b.h - 0.08, zF], [xL, b.h - 0.08, zB], { width: 0.8 });
    d.line([xR, b.h - 0.08, zF], [xR, b.h - 0.08, zB], { width: 0.8 });
  } else {
    d.box({ at: [b.x, b.h, fz + b.d / 2], size: [b.w + 0.34, 0.24, b.d + 0.34], fill: b.roof }, { width: 0.85 });
    // Rooftop terracotta chimney with cap
    d.box({ at: [b.x + b.w * 0.26, b.h + 0.24, fz + 1.4], size: [0.62, 0.82, 0.62], fill: PALETTE.terracotta }, { width: 0.75 });
    d.box({ at: [b.x + b.w * 0.26, b.h + 1.06, fz + 1.4], size: [0.76, 0.1, 0.76], fill: paper }, { width: 0.65 });
  }

  // Ground-floor stone step + paneled coloured wooden door + brass knob + transom window
  const doorX = b.x - b.w * 0.22;
  d.box({ at: [doorX, 0, fz - 0.16], size: [1.26, 0.14, 0.32], fill: PALETTE.tone }, { width: 0.65 });
  d.quad([doorX - 0.48, 0.14, fz - 0.02], [doorX + 0.48, 0.14, fz - 0.02], [doorX + 0.48, 2.08, fz - 0.02], [doorX - 0.48, 2.08, fz - 0.02], b.door);
  d.outline([[doorX - 0.48, 0.14, fz - 0.02], [doorX + 0.48, 0.14, fz - 0.02], [doorX + 0.48, 2.08, fz - 0.02], [doorX - 0.48, 2.08, fz - 0.02]], { width: 0.75 });
  // Door window & recessed lower panel + doorknob
  d.quad([doorX - 0.32, 1.18, fz - 0.03], [doorX + 0.32, 1.18, fz - 0.03], [doorX + 0.32, 1.9, fz - 0.03], [doorX - 0.32, 1.9, fz - 0.03], glassFill);
  d.outline([[doorX - 0.32, 1.18, fz - 0.03], [doorX + 0.32, 1.18, fz - 0.03], [doorX + 0.32, 1.9, fz - 0.03], [doorX - 0.32, 1.9, fz - 0.03]], { width: 0.5 });
  d.outline([[doorX - 0.32, 0.32, fz - 0.03], [doorX + 0.32, 0.32, fz - 0.03], [doorX + 0.32, 0.98, fz - 0.03], [doorX - 0.32, 0.98, fz - 0.03]], { width: 0.45 });
  d.ball([doorX + 0.34, 1.04, fz - 0.06], 0.045, { fill: PALETTE.yellow }, { width: 0.5 });

  // Ground-floor mullioned shopfront display window + wooden sill
  d.outline([[shopX - 1.05, 0.7, fz - 0.02], [shopX + 1.05, 0.7, fz - 0.02], [shopX + 1.05, 2.02, fz - 0.02], [shopX - 1.05, 2.02, fz - 0.02]], { width: 0.72 });
  d.line([shopX, 0.7, fz - 0.03], [shopX, 2.02, fz - 0.03], { width: 0.55 });
  d.box({ at: [shopX, 0.62, fz - 0.08], size: [2.24, 0.1, 0.18], fill: paper }, { width: 0.6 });
  d.line([shopX - 0.82, 1.38, fz - 0.04], [shopX - 0.38, 1.82, fz - 0.04], { width: 0.4, color: paper });

  // Striped fabric awning with fully enclosed front valance & side cheeks
  const awL = b.x - b.w * 0.41;
  const awR = b.x + b.w * 0.41;
  const stripes = 6;
  for (let i = 0; i < stripes; i++) {
    const sx0 = awL + ((awR - awL) * i) / stripes;
    const sx1 = awL + ((awR - awL) * (i + 1)) / stripes;
    const sFill = i % 2 === 0 ? b.awning : paper;
    d.quad([sx0, 2.58, fz - 0.02], [sx1, 2.58, fz - 0.02], [sx1, 2.18, fz - 0.98], [sx0, 2.18, fz - 0.98], sFill);
    d.quad([sx0, 2.18, fz - 0.98], [sx1, 2.18, fz - 0.98], [sx1, 2.0, fz - 0.98], [sx0, 2.0, fz - 0.98], sFill);
  }
  // Closed top slope outline & closed front valance outline
  d.outline([[awL, 2.58, fz - 0.02], [awR, 2.58, fz - 0.02], [awR, 2.18, fz - 0.98], [awL, 2.18, fz - 0.98]], { width: 0.75 });
  d.outline([[awL, 2.18, fz - 0.98], [awR, 2.18, fz - 0.98], [awR, 2.0, fz - 0.98], [awL, 2.0, fz - 0.98]], { width: 0.72 });
  // Closed side fabric cheeks so awning looks solid from side angles
  for (const [ax, fill] of [[awL, b.awning], [awR, paper]]) {
    const c0 = [ax, 2.58, fz - 0.02];
    const c1 = [ax, 2.18, fz - 0.98];
    const c2 = [ax, 2.18, fz - 0.02];
    d.tri(c0, c1, c2, fill);
    d.outline([c0, c1, c2], { width: 0.65 });
  }

  // Upper windows with mullions, projecting sill & flanking coloured shutters
  for (const wx of [-b.w * 0.24, b.w * 0.24]) {
    const cx = b.x + wx;
    d.outline([[cx - 0.54, 3.08, fz - 0.03], [cx + 0.54, 3.08, fz - 0.03], [cx + 0.54, 4.18, fz - 0.03], [cx - 0.54, 4.18, fz - 0.03]], { width: 0.68 });
    d.line([cx, 3.08, fz - 0.04], [cx, 4.18, fz - 0.04], { width: 0.45 });
    d.line([cx - 0.54, 3.63, fz - 0.04], [cx + 0.54, 3.63, fz - 0.04], { width: 0.45 });
    d.box({ at: [cx, 2.99, fz - 0.09], size: [1.24, 0.1, 0.18], fill: paper }, { width: 0.55 });
    // Flanking coloured shutters
    for (const side of [-1, 1]) {
      const sh0 = cx + side * 0.56;
      const sh1 = cx + side * 0.88;
      const [l, r] = side < 0 ? [sh1, sh0] : [sh0, sh1];
      d.quad([l, 3.08, fz - 0.04], [r, 3.08, fz - 0.04], [r, 4.18, fz - 0.04], [l, 4.18, fz - 0.04], b.shutter);
      d.outline([[l, 3.08, fz - 0.04], [r, 3.08, fz - 0.04], [r, 4.18, fz - 0.04], [l, 4.18, fz - 0.04]], { width: 0.55 });
    }
  }
}

// 5. Accurate Layered Tree (tapered trunk + 3-way forked branches + clean stepped conical/faceted canopy)
export function drawNaturalTree(d, x, z, h, r, crownColor) {
  const trunkFill = tint(PALETTE.terracotta, 0.25, d.look.paper);
  const hiCrown = tint(PALETTE.yellow, 0.25, crownColor);
  const splitY = h * 0.42;

  // Root flare + tapered trunk
  d.tube([x, 0, z], 0.22, [x, 0.35, z], 0.15, { fill: trunkFill }, { width: 0.8 });
  d.tube([x, 0.35, z], 0.15, [x, splitY, z], 0.11, { fill: trunkFill }, { width: 0.8 });
  // 3 forked structural branches
  d.tube([x, splitY - 0.05, z], 0.08, [x - r * 0.38, splitY + 0.72, z + 0.18], 0.04, { fill: trunkFill }, { width: 0.65 });
  d.tube([x, splitY - 0.05, z], 0.08, [x + r * 0.36, splitY + 0.78, z - 0.16], 0.04, { fill: trunkFill }, { width: 0.65 });
  d.tube([x, splitY, z], 0.07, [x, splitY + 0.9, z], 0.04, { fill: trunkFill }, { width: 0.6 });

  // Clean architectural tiered foliage drums (no intersecting sphere seams!)
  const y0 = splitY + 0.45;
  const y1 = y0 + (h - y0) * 0.48;
  const y2 = h;
  d.tube([x, y0, z], r * 1.05, [x, y1, z], r * 0.72, { fill: crownColor }, { width: 0.8 });
  d.tube([x, y1 - 0.12, z], r * 0.82, [x, y2, z], 0.12, { fill: hiCrown }, { width: 0.78 });
  d.groundHatch([x + 0.35, 0, z + 0.35], r * 0.95, r * 0.7, 0.2);
}

// 6. Accurate Bistro Cafe Set (pedestal table, cup & saucer, slatted chairs, ribbed parasol)
export function drawCafeSet(d, x, z, umbrellaColor = PALETTE.yellow) {
  const paper = d.look.paper;
  const seatFill = PALETTE.orange;

  // Pedestal bistro table with round base & top
  d.tube([x, 0, z], 0.28, [x, 0.06, z], 0.16, { fill: paper }, { width: 0.7 });
  d.line([x, 0.06, z], [x, 0.76, z], { width: 0.85 });
  d.tube([x, 0.74, z], 0.56, [x, 0.79, z], 0.56, { fill: paper }, { width: 0.8 });

  // Ceramic coffee cup & saucer on table
  drawMug(d, x - 0.22, 0.79, z + 0.18, seatFill);

  // Two bistro chairs with angled legs & slatted backs
  for (const [cx, dir] of [[x - 0.95, -1], [x + 0.95, 1]]) {
    d.box({ at: [cx, 0.43, z], size: [0.44, 0.05, 0.44], fill: seatFill }, { width: 0.7 });
    // Four angled legs
    for (const [ox, oz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
      d.line([cx + ox * 1.15, 0, z + oz * 1.15], [cx + ox, 0.43, z + oz], { width: 0.65 });
    }
    // Backrest uprights + 2 horizontal slats
    const bx = cx + dir * 0.2;
    d.line([bx, 0.43, z - 0.19], [bx + dir * 0.05, 0.92, z - 0.19], { width: 0.7 });
    d.line([bx, 0.43, z + 0.19], [bx + dir * 0.05, 0.92, z + 0.19], { width: 0.7 });
    d.box({ at: [bx + dir * 0.03, 0.64, z], size: [0.04, 0.1, 0.38], fill: seatFill }, { width: 0.55 });
    d.box({ at: [bx + dir * 0.04, 0.82, z], size: [0.04, 0.1, 0.38], fill: seatFill }, { width: 0.55 });
  }

  // Ribbed Octagonal Parasol with visible canopy ribs & finial
  d.line([x, 0.79, z], [x, 2.68, z], { width: 0.75 });
  const rimY = 2.26;
  const peakY = 2.66;
  const rad = 1.22;
  const sides = 8;
  const rimPts = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    rimPts.push([x + Math.cos(a) * rad, rimY, z + Math.sin(a) * rad]);
  }
  const peak = [x, peakY, z];
  for (let i = 0; i < sides; i++) {
    const a = rimPts[i];
    const b = rimPts[(i + 1) % sides];
    const fill = i % 2 === 0 ? umbrellaColor : paper;
    d.tri(peak, a, b, fill);
    d.line(peak, a, { width: 0.55 });
    d.line(a, b, { width: 0.72 });
  }
  d.ball([x, peakY + 0.06, z], 0.06, { fill: seatFill }, { width: 0.55 });
  d.groundHatch([x + 0.25, 0, z + 0.25], 1.15, 0.95, 0.2);
}

// 7. Street Furniture: Detailed Bus Stop Sign, Postbox, and Tripod Observation Telescope
export function drawBusSign(d, x, z) {
  const paper = d.look.paper;
  d.tube([x, 0, z], 0.14, [x, 0.14, z], 0.1, { fill: paper }, { width: 0.7 });
  d.tube([x, 0.14, z], 0.045, [x, 2.6, z], 0.045, { fill: paper }, { width: 0.75 });
  // Timetable glass case at eye level
  d.box({ at: [x, 1.25, z], size: [0.42, 0.58, 0.08], fill: paper }, { width: 0.7 });
  for (const ly of [1.66, 1.54, 1.42]) d.line([x - 0.14, ly, z + 0.05], [x + 0.14, ly, z + 0.05], { width: 0.45 });
  // Blue circular/rounded-plate bus header sign
  d.box({ at: [x, 2.15, z], size: [0.56, 0.56, 0.07], fill: PALETTE.blue }, { width: 0.8 });
  // Mini white bus silhouette icon drawn on the sign!
  d.quad([x - 0.16, 2.34, z + 0.045], [x + 0.16, 2.34, z + 0.045], [x + 0.16, 2.54, z + 0.045], [x - 0.16, 2.54, z + 0.045], paper);
  d.outline([[x - 0.16, 2.34, z + 0.045], [x + 0.16, 2.34, z + 0.045], [x + 0.16, 2.54, z + 0.045], [x - 0.16, 2.54, z + 0.045]], { width: 0.45 });
}

export function drawPostbox(d, x, z) {
  const paper = d.look.paper;
  const col = PALETTE.terracotta;
  d.tube([x, 0, z], 0.24, [x, 0.16, z], 0.24, { fill: paper }, { width: 0.75 });
  d.tube([x, 0.16, z], 0.21, [x, 1.18, z], 0.21, { fill: col }, { width: 0.8 });
  // Domed cap rim
  d.tube([x, 1.18, z], 0.25, [x, 1.26, z], 0.23, { fill: col }, { width: 0.75 });
  d.tube([x, 1.26, z], 0.22, [x, 1.38, z], 0.08, { fill: col }, { width: 0.7 });
  // Mail slot + white schedule plate on front (-Z)
  d.box({ at: [x, 1.02, z - 0.21], size: [0.22, 0.06, 0.05], fill: d.look.ink }, { width: 0.5 });
  d.quad([x - 0.1, 0.68, z - 0.22], [x + 0.1, 0.68, z - 0.22], [x + 0.1, 0.9, z - 0.22], [x - 0.1, 0.9, z - 0.22], paper);
  d.outline([[x - 0.1, 0.68, z - 0.22], [x + 0.1, 0.68, z - 0.22], [x + 0.1, 0.9, z - 0.22], [x - 0.1, 0.9, z - 0.22]], { width: 0.45 });
  d.groundHatch([x + 0.15, 0, z + 0.15], 0.3, 0.22, 0.2);
}

export function drawTelescope(d, x, y, z) {
  const paper = d.look.paper;
  // 3 splayed tripod legs meeting at pivot collar (y + 1.05)
  const top = [x, y + 1.08, z];
  for (const [ox, oz] of [[0, 0.32], [-0.28, -0.22], [0.28, -0.22]]) {
    d.line([x + ox, y, z + oz], top, { width: 0.8 });
  }
  // Yoke cradle
  d.tube([x, y + 1.05, z], 0.07, [x, y + 1.22, z], 0.07, { fill: paper }, { width: 0.7 });
  // Main observation barrel aimed south (+Z) over Paper Town, slight downward pitch
  d.tube([x, y + 1.28, z - 0.28], 0.07, [x, y + 1.22, z + 0.36], 0.12, { fill: PALETTE.blue }, { width: 0.8 });
  // Brass lens hood & eyepiece
  d.tube([x, y + 1.22, z + 0.36], 0.13, [x, y + 1.2, z + 0.48], 0.14, { fill: PALETTE.yellow }, { width: 0.7 });
  d.tube([x, y + 1.29, z - 0.36], 0.045, [x, y + 1.28, z - 0.28], 0.055, { fill: d.look.ink }, { width: 0.6 });
}

// 8. Indoor Desk & Home Details: Articulated Desk Lamp, Mug with Handle, Stacked Books, Potted Plant
export function drawDeskLamp(d, x, y, z) {
  const paper = d.look.paper;
  d.tube([x, y, z], 0.12, [x, y + 0.04, z], 0.1, { fill: PALETTE.yellow }, { width: 0.7 });
  const elbow = [x + 0.12, y + 0.28, z - 0.08];
  const head = [x - 0.06, y + 0.52, z + 0.06];
  d.stroke([[x, y + 0.04, z], elbow, head], { width: 0.75 });
  d.ball(elbow, 0.03, { fill: paper }, { width: 0.5 });
  d.tube([head[0], head[1] + 0.06, head[2]], 0.05, [head[0] - 0.04, head[1] - 0.1, head[2] + 0.04], 0.15, { fill: PALETTE.yellow, caps: [true, false] }, { width: 0.75 });
}

export function drawMug(d, x, y, z, color = PALETTE.orange) {
  const paper = d.look.paper;
  d.tube([x, y, z], 0.085, [x, y + 0.015, z], 0.095, { fill: paper }, { width: 0.5 });
  d.tube([x, y + 0.015, z], 0.055, [x, y + 0.14, z], 0.058, { fill: color }, { width: 0.65 });
  // Curved C-shaped handle
  d.stroke([
    [x + 0.055, y + 0.12, z],
    [x + 0.1, y + 0.1, z],
    [x + 0.1, y + 0.05, z],
    [x + 0.055, y + 0.035, z],
  ], { width: 0.55 });
}

export function drawPottedPlant(d, x, y, z, s = 1) {
  // Terracotta pot with flared rim
  d.tube([x, y, z], 0.16 * s, [x, y + 0.3 * s, z], 0.21 * s, { fill: PALETTE.terracotta }, { width: 0.75 });
  d.tube([x, y + 0.3 * s, z], 0.23 * s, [x, y + 0.37 * s, z], 0.23 * s, { fill: PALETTE.terracotta }, { width: 0.7 });
  // Clean fanned leafy stems (accurate botanical silhouette!)
  const leaves = [
    [-0.18, 0.32, 0.08],
    [0.18, 0.34, -0.06],
    [0.02, 0.42, 0.16],
    [-0.08, 0.38, -0.16],
    [0.04, 0.48, 0.0],
  ];
  for (const [lx, ly, lz] of leaves) {
    const base = [x, y + 0.36 * s, z];
    const tip = [x + lx * s, y + (0.36 + ly) * s, z + lz * s];
    const midL = [x + lx * 0.5 * s - 0.06 * s, y + (0.36 + ly * 0.65) * s, z + lz * 0.5 * s + 0.04 * s];
    const midR = [x + lx * 0.5 * s + 0.06 * s, y + (0.36 + ly * 0.65) * s, z + lz * 0.5 * s - 0.04 * s];
    d.quad(base, midL, tip, midR, PALETTE.softGreen);
    d.outline([base, midL, tip, midR], { width: 0.55 });
  }
}

// 9. Loose wooden crate driven by the physics simulation: an oriented box from a quaternion,
// with plank lines on every face.
export function drawCrate(d, pos, quat, size) {
  let [qx, qy, qz, qw] = quat;
  const n = Math.hypot(qx, qy, qz, qw) || 1;
  qx /= n;
  qy /= n;
  qz /= n;
  qw /= n;
  const rot = (v) => {
    // v' = q v q*
    const [x, y, z] = v;
    const ix = qw * x + qy * z - qz * y;
    const iy = qw * y + qz * x - qx * z;
    const iz = qw * z + qx * y - qy * x;
    const iw = -qx * x - qy * y - qz * z;
    return [
      pos[0] + ix * qw + iw * -qx + iy * -qz - iz * -qy,
      pos[1] + iy * qw + iw * -qy + iz * -qx - ix * -qz,
      pos[2] + iz * qw + iw * -qz + ix * -qy - iy * -qx,
    ];
  };
  const [hx, hy, hz] = size.map((v) => v / 2);
  const c = (sx, sy, sz) => rot([sx * hx, sy * hy, sz * hz]);
  const wood = tint(PALETTE.terracotta, 0.55, d.look.paper);
  const faces = [
    [c(-1, -1, 1), c(1, -1, 1), c(1, 1, 1), c(-1, 1, 1)],
    [c(1, -1, -1), c(-1, -1, -1), c(-1, 1, -1), c(1, 1, -1)],
    [c(1, -1, 1), c(1, -1, -1), c(1, 1, -1), c(1, 1, 1)],
    [c(-1, -1, -1), c(-1, -1, 1), c(-1, 1, 1), c(-1, 1, -1)],
    [c(-1, 1, 1), c(1, 1, 1), c(1, 1, -1), c(-1, 1, -1)],
    [c(-1, -1, -1), c(1, -1, -1), c(1, -1, 1), c(-1, -1, 1)],
  ];
  for (const f of faces) {
    d.quad(f[0], f[1], f[2], f[3], wood);
    d.outline(f, { width: 0.7 });
    // Two plank seams across each face
    for (const k of [1 / 3, 2 / 3]) {
      const a = f[0].map((v, i) => v + (f[3][i] - v) * k);
      const b = f[1].map((v, i) => v + (f[2][i] - v) * k);
      d.line(a, b, { width: 0.4, alpha: 0.7 });
    }
  }
}
