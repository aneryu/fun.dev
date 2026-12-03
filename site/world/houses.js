// Enterable row houses on the south side of Main Street. Each is a real shell — walls with
// thickness, a doorway and a shop window cut through the facade, a ground-floor room under a
// ceiling — furnished for the resident who lives there (docs/town-day-script.md §6.5).
// Upstairs is not enterable; its windows still light up at night.

import { PALETTE, tint } from "./palette.js";
import { WINDOW_WARM } from "./props.js";
import { scheduleLevel } from "./clock.js";

export const HOUSE_FRONT_Z = 13.6;
const WALL = 0.2;
const FLOOR_Y = 0.28;
const CEIL_Y = 3.0;
const DOOR_HALF = 0.55;
const DOOR_TOP = 2.08;

export const ROW_HOUSES = [
  { id: "A", label: { zh: "丧的家", en: "Worn out's place" }, resident: "gloomy", x: -16.2, w: 7.2, h: 4.8, d: 5.2, gable: 1.4, roof: PALETTE.blue, door: PALETTE.orange, awning: PALETTE.blue, shutter: tint(PALETTE.blue, 0.72) },
  { id: "B", label: { zh: "阿快家", en: "Zip's place" }, resident: "courier-zip", x: -7.6, w: 6.4, h: 6.0, d: 5.0, gable: 0, roof: PALETTE.terracotta, door: PALETTE.blue, awning: PALETTE.orange, shutter: tint(PALETTE.yellow, 0.78) },
  { id: "C", label: { zh: "较真家", en: "By the book's place" }, resident: "exact", x: 0.4, w: 6.8, h: 4.5, d: 5.2, gable: 1.3, roof: PALETTE.terracotta, door: PALETTE.yellow, awning: PALETTE.yellow, shutter: tint(PALETTE.terracotta, 0.72) },
  { id: "D", label: { zh: "米洛家", en: "Milo's place" }, resident: "barista-milo", x: 9.0, w: 7.4, h: 5.5, d: 5.2, gable: 0, roof: PALETTE.blue, door: PALETTE.orange, awning: PALETTE.orange, shutter: tint(PALETTE.blue, 0.72) },
  { id: "E", label: { zh: "小林家", en: "Lin's place" }, resident: "painter-lin", x: 17.8, w: 6.6, h: 4.9, d: 5.0, gable: 1.35, roof: PALETTE.yellow, door: PALETTE.blue, awning: PALETTE.blue, shutter: tint(PALETTE.softGreen, 0.85) },
];

export function houseGeometry(b) {
  const fz = HOUSE_FRONT_Z;
  const xL = b.x - b.w / 2;
  const xR = b.x + b.w / 2;
  const zB = fz + b.d;
  return {
    fz,
    xL,
    xR,
    zB,
    doorX: b.x - b.w * 0.22,
    shopX: b.x + b.w * 0.16,
    inner: { x0: xL + WALL, x1: xR - WALL, z0: fz + WALL, z1: zB - WALL },
  };
}

export function houseAt(x, z) {
  for (const b of ROW_HOUSES) {
    const g = houseGeometry(b);
    if (x > g.inner.x0 && x < g.inner.x1 && z > g.inner.z0 && z < g.inner.z1) return b;
  }
  return null;
}

// ---- collision --------------------------------------------------------------------------------

export function houseColliders(b) {
  const g = houseGeometry(b);
  const cols = [
    // Foundation plinth you step up onto (the room floor is its top)
    { x0: g.xL - 0.04, x1: g.xR + 0.04, z0: g.fz - 0.04, z1: g.zB + 0.04, yMax: FLOOR_Y },
    // Front wall either side of the doorway (the shop window is glazed: not a way in)
    { x0: g.xL, x1: g.doorX - DOOR_HALF, z0: g.fz, z1: g.fz + WALL, yMax: b.h },
    { x0: g.doorX + DOOR_HALF, x1: g.xR, z0: g.fz, z1: g.fz + WALL, yMax: b.h },
    { x0: g.doorX - DOOR_HALF, x1: g.doorX + DOOR_HALF, z0: g.fz, z1: g.fz + WALL, yMin: DOOR_TOP, yMax: b.h },
    // Side and back walls
    { x0: g.xL, x1: g.xL + WALL, z0: g.fz, z1: g.zB, yMax: b.h },
    { x0: g.xR - WALL, x1: g.xR, z0: g.fz, z1: g.zB, yMax: b.h },
    { x0: g.xL, x1: g.xR, z0: g.zB - WALL, z1: g.zB, yMax: b.h },
  ];
  for (const f of furniture(b, g)) cols.push({ x0: f.x0, x1: f.x1, z0: f.z0, z1: f.z1, yMin: FLOOR_Y, yMax: FLOOR_Y + f.h });
  return cols;
}

// A light switch just inside each front door; outside, the open doorway says you can go in.
export function houseInteractables(b) {
  const g = houseGeometry(b);
  return [
    {
      id: `door-${b.id}`,
      kind: "act",
      pos: [g.doorX, 1.1, g.fz],
      radius: 2.8,
      size: 0.55,
      reach: 2.0, // sim/life/actions.js enterHouse()
      notFrom: { x0: g.xL, x1: g.xR, z0: g.fz, z1: g.zB }, // (not once you're in)
      label: { zh: `进屋看看（${b.label.zh}）`, en: `Go in (${b.label.en})` },
      onInteract(ctx) {
        ctx.act?.({ verb: "enterHouse", target: b.id });
      },
    },
    {
      id: `switch-${b.id}`,
      kind: "act",
      pos: [g.doorX + DOOR_HALF + 0.35, 1.3, g.fz + WALL + 0.05],
      radius: 2.2,
      from: g.inner, // from inside the room (not through the wall)
      reach: 1.65, // sim/life/actions.js toggleLight(): REACH + 0.4
      label: { zh: "按一下电灯开关", en: "Flip the light switch" },
      onInteract(ctx) {
        ctx.act?.({ verb: "toggleLight", target: b.id });
      },
    },
  ];
}

export function houseFloors(b) {
  const g = houseGeometry(b);
  return [{ x0: g.xL, x1: g.xR, z0: g.fz, z1: g.zB, y: FLOOR_Y }];
}

// Furniture footprints (also used for drawing), per resident.
function furniture(b, g) {
  const { inner } = g;
  const back = inner.z1;
  const midX = (inner.x0 + inner.x1) / 2;
  switch (b.resident) {
    case "gloomy":
      return [
        { kind: "table", x0: midX - 0.7, x1: midX + 0.7, z0: back - 2.2, z1: back - 1.4, h: 0.74 },
        { kind: "fridge", x0: inner.x1 - 0.75, x1: inner.x1 - 0.05, z0: back - 0.75, z1: back - 0.05, h: 1.8 },
        { kind: "sofa", x0: inner.x0 + 0.1, x1: inner.x0 + 0.95, z0: back - 2.6, z1: back - 0.6, h: 0.8 },
      ];
    case "courier-zip":
      return [
        { kind: "cubbies", x0: inner.x0 + 0.4, x1: inner.x1 - 0.4, z0: back - 0.45, z1: back - 0.05, h: 2.2 },
        { kind: "shoes", x0: inner.x0 + 0.05, x1: inner.x0 + 0.45, z0: inner.z0 + 0.3, z1: inner.z0 + 1.3, h: 0.9 },
        { kind: "table", x0: midX - 0.55, x1: midX + 0.55, z0: back - 2.1, z1: back - 1.4, h: 0.74 },
      ];
    case "exact":
      return [
        { kind: "desk", x0: midX - 0.9, x1: midX + 0.9, z0: back - 0.75, z1: back - 0.05, h: 0.76 },
        { kind: "boxes", x0: inner.x1 - 0.7, x1: inner.x1 - 0.1, z0: inner.z0 + 0.4, z1: inner.z0 + 1.0, h: 0.9 },
      ];
    case "barista-milo":
      return [
        { kind: "counter", x0: inner.x0 + 0.4, x1: inner.x0 + 2.6, z0: back - 0.7, z1: back - 0.05, h: 0.95 },
        { kind: "shelf", x0: inner.x1 - 0.45, x1: inner.x1 - 0.05, z0: back - 2.4, z1: back - 0.4, h: 2.0 },
        { kind: "table", x0: midX - 0.45, x1: midX + 0.45, z0: back - 2.4, z1: back - 1.6, h: 0.74 },
      ];
    case "painter-lin":
      return [
        { kind: "easel", x0: midX + 0.4, x1: midX + 1.2, z0: back - 2.0, z1: back - 1.4, h: 1.7 },
        { kind: "paints", x0: inner.x0 + 0.2, x1: inner.x0 + 1.4, z0: back - 0.7, z1: back - 0.1, h: 0.8 },
        { kind: "canvases", x0: inner.x1 - 0.5, x1: inner.x1 - 0.1, z0: back - 1.6, z1: back - 0.2, h: 1.1 },
      ];
    default:
      return [];
  }
}

// ---- drawing ------------------------------------------------------------------------------------

// Facade wall with rectangular holes: tessellated into strips (both faces) plus reveals.
function wallWithHoles(d, { x0, x1, y0, y1, zOut, zIn }, holes, fill) {
  const xs = [...new Set([x0, x1, ...holes.flatMap((h) => [h.x0, h.x1])])].sort((a, b) => a - b);
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i];
    const c = xs[i + 1];
    const mid = (a + c) / 2;
    const cuts = holes.filter((h) => mid > h.x0 && mid < h.x1).sort((p, q) => p.y0 - q.y0);
    let y = y0;
    for (const h of [...cuts, { y0: y1, y1: y1 }]) {
      if (h.y0 > y + 1e-4) {
        d.quad([a, y, zOut], [c, y, zOut], [c, h.y0, zOut], [a, h.y0, zOut], fill);
        d.quad([c, y, zIn], [a, y, zIn], [a, h.y0, zIn], [c, h.y0, zIn], fill);
      }
      y = Math.max(y, h.y1);
    }
  }
  for (const h of holes) {
    // Jambs, head and sill reveals through the wall thickness
    d.quad([h.x0, h.y0, zOut], [h.x0, h.y0, zIn], [h.x0, h.y1, zIn], [h.x0, h.y1, zOut], fill);
    d.quad([h.x1, h.y0, zIn], [h.x1, h.y0, zOut], [h.x1, h.y1, zOut], [h.x1, h.y1, zIn], fill);
    d.quad([h.x0, h.y1, zOut], [h.x1, h.y1, zOut], [h.x1, h.y1, zIn], [h.x0, h.y1, zIn], fill);
    if (h.y0 > y0 + 1e-3) d.quad([h.x0, h.y0, zIn], [h.x1, h.y0, zIn], [h.x1, h.y0, zOut], [h.x0, h.y0, zOut], fill);
    for (const z of [zOut, zIn]) d.outline([[h.x0, h.y0, z], [h.x1, h.y0, z], [h.x1, h.y1, z], [h.x0, h.y1, z]], { width: 0.7 });
  }
}

// How lit a house is: { down, up } in 0..1. The simulation reports who is home and awake;
// without it (homepage, assets) a deterministic evening schedule stands in.
function houseLight(d, b) {
  const env = d.env;
  if (!env) return { down: 0, up: 0 };
  const sim = d.houseLights?.[b.id];
  if (sim) return { down: sim.down * env.lamps, up: sim.up * env.lamps };
  return {
    down: scheduleLevel(`house${b.x}:down`, env.hour, 18.6, 21.6, 1.4) * env.lamps,
    up: scheduleLevel(`house${b.x}:up`, env.hour, 19.4, 23.0, 1.6) * env.lamps,
  };
}

export function drawRowHouse(d, b) {
  const paper = d.look.paper;
  const g = houseGeometry(b);
  const { fz, xL, xR, zB, doorX, shopX, inner } = g;
  const wallFill = tint(PALETTE.tone, 0.22, paper);
  const innerWall = tint(PALETTE.yellow, 0.1, paper);
  const glassFill = tint(PALETTE.blue, 0.34, paper);

  if (d.part !== "static") {
    const lit = houseLight(d, b);
    const downGlass = d.glow && lit.down > 0 ? d.glow(WINDOW_WARM, lit.down) : glassFill;
    const upGlass = d.glow && lit.up > 0 ? d.glow(WINDOW_WARM, lit.up) : glassFill;
    if (d.light) {
      d.light([(inner.x0 + inner.x1) / 2, CEIL_Y - 0.3, (inner.z0 + inner.z1) / 2], WINDOW_WARM, 7, 1.1 * lit.down);
      d.light([b.x, 3.6, fz - 0.8], WINDOW_WARM, 6, 0.7 * lit.up);
      // Pendant bulb in the room
      d.ball([(inner.x0 + inner.x1) / 2, CEIL_Y - 0.35, (inner.z0 + inner.z1) / 2], 0.08, { fill: d.glow([1, 0.86, 0.55], lit.down) }, { width: 0.4 });
    }
    // Shop window glass sits in the middle of the wall thickness
    const gz = fz + WALL / 2;
    d.quad([shopX - 1.05, 0.7, gz], [shopX + 1.05, 0.7, gz], [shopX + 1.05, 2.02, gz], [shopX - 1.05, 2.02, gz], downGlass);
    for (const wx of [-b.w * 0.24, b.w * 0.24]) {
      const cx = b.x + wx;
      d.quad([cx - 0.54, 3.08, fz - 0.03], [cx + 0.54, 3.08, fz - 0.03], [cx + 0.54, 4.18, fz - 0.03], [cx - 0.54, 4.18, fz - 0.03], upGlass);
    }
  }
  if (d.part === "dynamic") return;

  // Plinth, walls, floor and ceiling
  const plinthFill = tint(PALETTE.tone, 0.72, paper);
  d.box({ at: [b.x, 0, fz + b.d / 2], size: [b.w + 0.08, FLOOR_Y, b.d + 0.08], fill: plinthFill }, { width: 0.75 });
  wallWithHoles(
    d,
    { x0: xL, x1: xR, y0: FLOOR_Y, y1: b.h, zOut: fz, zIn: fz + WALL },
    [
      { x0: doorX - DOOR_HALF, x1: doorX + DOOR_HALF, y0: FLOOR_Y, y1: DOOR_TOP },
      { x0: shopX - 1.05, x1: shopX + 1.05, y0: 0.7, y1: 2.02 },
    ],
    wallFill,
  );
  d.outline([[xL, FLOOR_Y, fz], [xR, FLOOR_Y, fz], [xR, b.h, fz], [xL, b.h, fz]], { width: 0.9 });
  // Side + back walls (exterior faces paper-ivory, interior faces warmer)
  const sideWall = (x, outward) => {
    const xi = x - outward * WALL;
    d.quad([x, FLOOR_Y, fz], [x, FLOOR_Y, zB], [x, b.h, zB], [x, b.h, fz], wallFill);
    d.quad([xi, FLOOR_Y, fz + WALL], [xi, FLOOR_Y, zB - WALL], [xi, CEIL_Y, zB - WALL], [xi, CEIL_Y, fz + WALL], innerWall);
    d.outline([[x, FLOOR_Y, fz], [x, FLOOR_Y, zB], [x, b.h, zB], [x, b.h, fz]], { width: 0.9 });
  };
  sideWall(xL, -1);
  sideWall(xR, 1);
  d.quad([xR, FLOOR_Y, zB], [xL, FLOOR_Y, zB], [xL, b.h, zB], [xR, b.h, zB], wallFill);
  d.quad([inner.x0, FLOOR_Y, inner.z1], [inner.x1, FLOOR_Y, inner.z1], [inner.x1, CEIL_Y, inner.z1], [inner.x0, CEIL_Y, inner.z1], innerWall);
  d.outline([[xL, FLOOR_Y, zB], [xR, FLOOR_Y, zB], [xR, b.h, zB], [xL, b.h, zB]], { width: 0.85 });
  // Wall tops (seen from the terrace) and the room's floor / ceiling
  d.quad([xL, b.h, fz], [xR, b.h, fz], [xR, b.h, zB], [xL, b.h, zB], wallFill);
  const floorFill = tint(PALETTE.terracotta, 0.22, paper);
  d.quad([inner.x0, FLOOR_Y + 0.004, inner.z0], [inner.x1, FLOOR_Y + 0.004, inner.z0], [inner.x1, FLOOR_Y + 0.004, inner.z1], [inner.x0, FLOOR_Y + 0.004, inner.z1], floorFill);
  d.quad([inner.x0, CEIL_Y, inner.z1], [inner.x1, CEIL_Y, inner.z1], [inner.x1, CEIL_Y, inner.z0], [inner.x0, CEIL_Y, inner.z0], innerWall);
  // Interior skirting + ceiling lines so the room reads as a box
  d.outline([[inner.x0, FLOOR_Y + 0.01, inner.z0], [inner.x1, FLOOR_Y + 0.01, inner.z0], [inner.x1, FLOOR_Y + 0.01, inner.z1], [inner.x0, FLOOR_Y + 0.01, inner.z1]], { width: 0.6 });
  d.outline([[inner.x0, CEIL_Y - 0.01, inner.z0], [inner.x1, CEIL_Y - 0.01, inner.z0], [inner.x1, CEIL_Y - 0.01, inner.z1], [inner.x0, CEIL_Y - 0.01, inner.z1]], { width: 0.6 });
  for (const [x, z] of [[inner.x0, inner.z1], [inner.x1, inner.z1]]) d.line([x, FLOOR_Y, z], [x, CEIL_Y, z], { width: 0.6 });

  drawRoof(d, b, fz);
  drawFacadeTrim(d, b, g);
  for (const f of furniture(b, g)) drawFurniture(d, f, b);
  drawRoomDetails(d, b, g);
}

function drawRoof(d, b, fz) {
  const paper = d.look.paper;
  const wallFill = tint(PALETTE.tone, 0.22, paper);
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
    d.stroke([[xL, b.h - 0.08, zF], [b.x, ridgeY, zF], [xR, b.h - 0.08, zF]], { width: 0.95 });
    d.stroke([[xL, b.h - 0.08, zB], [b.x, ridgeY, zB], [xR, b.h - 0.08, zB]], { width: 0.9 });
    d.line([b.x, ridgeY, zF], [b.x, ridgeY, zB], { width: 0.85 });
    d.line([xL, b.h - 0.08, zF], [xL, b.h - 0.08, zB], { width: 0.8 });
    d.line([xR, b.h - 0.08, zF], [xR, b.h - 0.08, zB], { width: 0.8 });
  } else {
    d.box({ at: [b.x, b.h, fz + b.d / 2], size: [b.w + 0.34, 0.24, b.d + 0.34], fill: b.roof }, { width: 0.85 });
    d.box({ at: [b.x + b.w * 0.26, b.h + 0.24, fz + 1.4], size: [0.62, 0.82, 0.62], fill: PALETTE.terracotta }, { width: 0.75 });
    d.box({ at: [b.x + b.w * 0.26, b.h + 1.06, fz + 1.4], size: [0.76, 0.1, 0.76], fill: paper }, { width: 0.65 });
  }
}

function drawFacadeTrim(d, b, g) {
  const paper = d.look.paper;
  const { fz, doorX, shopX } = g;
  // Stone step, and the door leaf standing open into the room (nobody locks doors here)
  d.box({ at: [doorX, 0, fz - 0.16], size: [1.26, 0.14, 0.32], fill: PALETTE.tone }, { width: 0.65 });
  const hingeX = doorX - DOOR_HALF + 0.02;
  const hz = fz + WALL;
  const leafEnd = [hingeX + 0.06, FLOOR_Y, hz + 0.92];
  d.quad([hingeX, FLOOR_Y + 0.02, hz], leafEnd, [leafEnd[0], DOOR_TOP - 0.04, leafEnd[2]], [hingeX, DOOR_TOP - 0.04, hz], b.door);
  d.outline([[hingeX, FLOOR_Y + 0.02, hz], leafEnd, [leafEnd[0], DOOR_TOP - 0.04, leafEnd[2]], [hingeX, DOOR_TOP - 0.04, hz]], { width: 0.75 });
  d.ball([hingeX + 0.06, 1.1, hz + 0.84], 0.045, { fill: PALETTE.yellow }, { width: 0.5 });
  // Shop window mullion + sill
  d.line([shopX, 0.7, fz + WALL / 2], [shopX, 2.02, fz + WALL / 2], { width: 0.55 });
  d.box({ at: [shopX, 0.62, fz - 0.08], size: [2.24, 0.1, 0.18], fill: paper }, { width: 0.6 });

  // Striped awning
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
  d.outline([[awL, 2.58, fz - 0.02], [awR, 2.58, fz - 0.02], [awR, 2.18, fz - 0.98], [awL, 2.18, fz - 0.98]], { width: 0.75 });
  d.outline([[awL, 2.18, fz - 0.98], [awR, 2.18, fz - 0.98], [awR, 2.0, fz - 0.98], [awL, 2.0, fz - 0.98]], { width: 0.72 });
  for (const [ax, fill] of [[awL, b.awning], [awR, paper]]) {
    const c0 = [ax, 2.58, fz - 0.02];
    const c1 = [ax, 2.18, fz - 0.98];
    const c2 = [ax, 2.18, fz - 0.02];
    d.tri(c0, c1, c2, fill);
    d.outline([c0, c1, c2], { width: 0.65 });
  }

  // Upper windows with sills and shutters
  for (const wx of [-b.w * 0.24, b.w * 0.24]) {
    const cx = b.x + wx;
    d.outline([[cx - 0.54, 3.08, fz - 0.03], [cx + 0.54, 3.08, fz - 0.03], [cx + 0.54, 4.18, fz - 0.03], [cx - 0.54, 4.18, fz - 0.03]], { width: 0.68 });
    d.line([cx, 3.08, fz - 0.04], [cx, 4.18, fz - 0.04], { width: 0.45 });
    d.line([cx - 0.54, 3.63, fz - 0.04], [cx + 0.54, 3.63, fz - 0.04], { width: 0.45 });
    d.box({ at: [cx, 2.99, fz - 0.09], size: [1.24, 0.1, 0.18], fill: paper }, { width: 0.55 });
    for (const side of [-1, 1]) {
      const sh0 = cx + side * 0.56;
      const sh1 = cx + side * 0.88;
      const [l, r] = side < 0 ? [sh1, sh0] : [sh0, sh1];
      d.quad([l, 3.08, fz - 0.04], [r, 3.08, fz - 0.04], [r, 4.18, fz - 0.04], [l, 4.18, fz - 0.04], b.shutter);
      d.outline([[l, 3.08, fz - 0.04], [r, 3.08, fz - 0.04], [r, 4.18, fz - 0.04], [l, 4.18, fz - 0.04]], { width: 0.55 });
    }
  }
  // Light switch inside, by the door
  d.box({ at: [g.doorX + DOOR_HALF + 0.35, 1.22, g.fz + WALL + 0.01], size: [0.1, 0.16, 0.02], fill: paper }, { width: 0.4 });
  // House letter plaque by the door
  d.box({ at: [doorX + 0.78, 1.7, fz - 0.03], size: [0.34, 0.34, 0.05], fill: PALETTE.yellow }, { width: 0.6 });
}

function drawFurniture(d, f, b) {
  const paper = d.look.paper;
  const y = FLOOR_Y;
  const cx = (f.x0 + f.x1) / 2;
  const cz = (f.z0 + f.z1) / 2;
  const w = f.x1 - f.x0;
  const dep = f.z1 - f.z0;
  const wood = tint(PALETTE.terracotta, 0.45, paper);
  switch (f.kind) {
    case "table":
    case "desk": {
      d.box({ at: [cx, y + f.h - 0.05, cz], size: [w, 0.05, dep], fill: wood }, { width: 0.75 });
      for (const [lx, lz] of [[f.x0 + 0.05, f.z0 + 0.05], [f.x1 - 0.05, f.z0 + 0.05], [f.x0 + 0.05, f.z1 - 0.05], [f.x1 - 0.05, f.z1 - 0.05]]) {
        d.line([lx, y, lz], [lx, y + f.h - 0.05, lz], { width: 0.75 });
      }
      // Chair tucked in
      d.box({ at: [cx, y + 0.42, f.z0 - 0.35], size: [0.46, 0.05, 0.46], fill: PALETTE.orange }, { width: 0.6 });
      d.box({ at: [cx, y + 0.47, f.z0 - 0.58], size: [0.46, 0.42, 0.05], fill: PALETTE.orange }, { width: 0.6 });
      break;
    }
    case "fridge":
      d.box({ at: [cx, y, cz], size: [w, f.h, dep], fill: tint(PALETTE.blue, 0.12, paper) }, { width: 0.8 });
      d.line([f.x0 + 0.02, y + 1.15, f.z0 - 0.01], [f.x1 - 0.02, y + 1.15, f.z0 - 0.01], { width: 0.5 });
      d.box({ at: [cx, y + 1.35, f.z0 - 0.01], size: [0.24, 0.18, 0.01], fill: PALETTE.yellow }, { width: 0.4 }); // "周报 DDL" note
      break;
    case "sofa":
      d.box({ at: [cx, y, cz], size: [w, 0.42, dep], fill: tint(PALETTE.blue, 0.5, paper) }, { width: 0.75 });
      d.box({ at: [f.x0 + 0.12, y + 0.42, cz], size: [0.24, 0.4, dep], fill: tint(PALETTE.blue, 0.5, paper) }, { width: 0.7 });
      break;
    case "cubbies": {
      d.box({ at: [cx, y, cz], size: [w, f.h, dep], fill: wood }, { width: 0.8 });
      const cols = Math.max(3, Math.floor(w / 0.4));
      for (let i = 1; i < cols; i++) d.line([f.x0 + (w * i) / cols, y + 0.1, f.z0 - 0.01], [f.x0 + (w * i) / cols, y + f.h - 0.05, f.z0 - 0.01], { width: 0.45 });
      for (let r = 1; r < 5; r++) d.line([f.x0, y + (f.h * r) / 5, f.z0 - 0.01], [f.x1, y + (f.h * r) / 5, f.z0 - 0.01], { width: 0.45 });
      for (let i = 0; i < cols; i += 2) d.box({ at: [f.x0 + (w * (i + 0.5)) / cols, y + (f.h * 2.2) / 5, f.z0 - 0.02], size: [0.22, 0.12, 0.02], fill: PALETTE.blue }, { width: 0.35 });
      break;
    }
    case "shoes":
      d.box({ at: [cx, y, cz], size: [w, f.h, dep], fill: paper }, { width: 0.7 });
      d.box({ at: [cx, y + f.h, cz - 0.2], size: [0.22, 0.08, 0.3], fill: PALETTE.orange }, { width: 0.5 });
      break;
    case "boxes":
      for (let i = 0; i < 3; i++) d.box({ at: [cx, y + i * 0.3, cz], size: [0.5, 0.28, 0.5], fill: tint(PALETTE.yellow, 0.4, paper) }, { width: 0.6 });
      break;
    case "counter":
      d.box({ at: [cx, y, cz], size: [w, f.h, dep], fill: tint(PALETTE.orange, 0.45, paper) }, { width: 0.8 });
      d.tube([f.x0 + 0.4, y + f.h, cz], 0.1, [f.x0 + 0.4, y + f.h + 0.3, cz], 0.08, { fill: tint(PALETTE.ink, 0.4, paper) }, { width: 0.6 }); // grinder
      for (let i = 0; i < 3; i++) d.tube([f.x0 + 1.1 + i * 0.35, y + f.h, cz], 0.09, [f.x0 + 1.1 + i * 0.35, y + f.h + 0.24, cz], 0.09, { fill: tint(PALETTE.yellow, 0.3 + i * 0.15, paper) }, { width: 0.55 }); // bean jars
      break;
    case "shelf":
      d.box({ at: [cx, y, cz], size: [w, f.h, dep], fill: wood }, { width: 0.75 });
      for (let r = 1; r < 4; r++) d.line([f.x0 - 0.01, y + (f.h * r) / 4, f.z0], [f.x0 - 0.01, y + (f.h * r) / 4, f.z1], { width: 0.45 });
      break;
    case "easel":
      d.line([f.x0, y, cz + 0.2], [cx, y + f.h, cz], { width: 0.75 });
      d.line([f.x1, y, cz + 0.2], [cx, y + f.h, cz], { width: 0.75 });
      d.line([cx, y, cz - 0.3], [cx, y + f.h, cz], { width: 0.75 });
      d.box({ at: [cx, y + 0.85, cz + 0.06], size: [0.7, 0.62, 0.04], fill: paper }, { width: 0.65 });
      break;
    case "paints":
      d.box({ at: [cx, y, cz], size: [w, f.h, dep], fill: wood }, { width: 0.75 });
      for (let i = 0; i < 5; i++) d.tube([f.x0 + 0.15 + i * 0.22, y + f.h, cz], 0.04, [f.x0 + 0.15 + i * 0.22, y + f.h + 0.12, cz], 0.04, { fill: [PALETTE.yellow, PALETTE.orange, PALETTE.blue, PALETTE.softGreen, PALETTE.terracotta][i] }, { width: 0.4 });
      break;
    case "canvases":
      for (let i = 0; i < 4; i++) d.box({ at: [cx - 0.08 + i * 0.05, y, f.z0 + 0.2 + i * 0.3], size: [0.05, 0.9 - i * 0.08, 0.7], fill: paper }, { width: 0.55 });
      break;
    default:
      break;
  }
  void b;
}

// Wall-mounted character details (no collision).
function drawRoomDetails(d, b, g) {
  const paper = d.look.paper;
  const { inner } = g;
  const backZ = inner.z1 - 0.01;
  const midX = (inner.x0 + inner.x1) / 2;
  if (b.resident === "exact") {
    // Timetable wall: a grid of minute sheets, and a clock that is never late
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 7; c++) {
        const x = midX - 1.4 + c * 0.4;
        const y = 1.35 + r * 0.34;
        d.quad([x, y, backZ], [x + 0.32, y, backZ], [x + 0.32, y + 0.26, backZ], [x, y + 0.26, backZ], paper);
        d.line([x + 0.04, y + 0.17, backZ - 0.005], [x + 0.26, y + 0.17, backZ - 0.005], { width: 0.3, alpha: 0.6 });
      }
    }
    d.disc([inner.x0 + 0.02, 2.3, (inner.z0 + inner.z1) / 2], 0.25, paper);
  } else if (b.resident === "painter-lin") {
    // 46 paintings of "pond + a yellow dot"
    let n = 0;
    for (let r = 0; r < 4 && n < 46; r++) {
      for (let c = 0; c < 12 && n < 46; c++, n++) {
        const z = inner.z0 + 0.3 + c * 0.36;
        if (z > inner.z1 - 0.3) break;
        const y = 1.2 + r * 0.38;
        const x = inner.x0 + 0.01;
        d.quad([x, y, z], [x, y, z + 0.3], [x, y + 0.3, z + 0.3], [x, y + 0.3, z], tint(PALETTE.blue, 0.35, paper));
        d.disc([x + 0.005, y + 0.16, z + 0.2], 0.02, PALETTE.yellow);
      }
    }
  } else if (b.resident === "barista-milo") {
    // Chalkboard: "宋师傅欠我 214 杯"
    d.quad([midX - 0.6, 1.5, backZ], [midX + 0.6, 1.5, backZ], [midX + 0.6, 2.3, backZ], [midX - 0.6, 2.3, backZ], tint(PALETTE.ink, 0.75, paper));
    for (let i = 0; i < 3; i++) d.line([midX - 0.45, 2.1 - i * 0.18, backZ - 0.005], [midX + 0.2 + i * 0.1, 2.1 - i * 0.18, backZ - 0.005], { width: 0.4, color: paper });
  } else if (b.resident === "courier-zip") {
    // Harmonica on the shop-window sill
    d.box({ at: [g.shopX + 0.5, 0.72, g.fz + WALL + 0.1], size: [0.2, 0.04, 0.05], fill: tint(PALETTE.blue, 0.4, paper) }, { width: 0.4 });
  } else if (b.resident === "gloomy") {
    // Briefcase hook by the door + a lonely lamp on the table
    d.line([g.doorX + 0.7, 1.7, inner.z0 + 0.01], [g.doorX + 0.7, 1.6, inner.z0 + 0.06], { width: 0.5 });
    d.box({ at: [g.doorX + 0.7, 1.15, inner.z0 + 0.08], size: [0.4, 0.3, 0.1], fill: tint(PALETTE.terracotta, 0.7, paper) }, { width: 0.55 });
  }
}
