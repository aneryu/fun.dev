// Assemble one frame: the dynamic layer (zones' moving parts, residents, props, the item in
// your hand) on top of the cached static chunks, lit for the town hour.

import { WorldDrawing } from "../lighting.js";
import { WORLD_LOOK } from "../palette.js";
import { drawWorld } from "../zones/index.js";
import { drawAgents } from "../npcs.js";
import { drawCrate } from "../props.js";
import { drawItem, yawOfQuat } from "../items-view.js";
import { PALETTE, tint } from "../palette.js";

import { ITEM_KINDS } from "../sim/town.js";
// Things that tumble are drawn as oriented boxes (cardboard boxes and their pieces).
const BOXY = new Set(["crate", "bigCrate", "shard"]);

export function buildFrame({ view, aspect, env, time, state, life, bodyMap, renderer, staticLayer, talkingTo, splashes = [], focus = null, pins = [], hands = null, now = 0, charge = 0, blocking = false }) {
  const cam = view.fullCamera(aspect, 62);
  const d = new WorldDrawing(WORLD_LOOK, cam, time, env, { realShadows: renderer.realShadows, shadowSize: renderer.shadowSize });
  d.part = "dynamic";
  d.houseLights = life?.houses;
  d.drawItem = (kind, pos, yaw) => drawItem(d, kind, pos, yaw);
  drawWorld(d, time, state, view);
  if (life) {
    drawAgents(d, life.agents, time, view, talkingTo, (kind, hand, yaw) => drawItem(d, kind, hand, yaw));
    drawProps(d, bodyMap, life, view);
    drawPlay(d, life, splashes);
    drawSheets(d, life.soft);
    for (const v of life.vehicles || []) (v.kind === "bike" ? drawBike : drawCart)(d, v);
  }
  // The current lead's people / things: an orange pin high over them, visible across town.
  for (const t of pins) {
    const [kind, id] = t.split(":");
    let at = null;
    if (kind === "agent") {
      const a = life?.agents.find((x) => x.id === id && x.mode !== "hidden");
      if (a) at = [a.x, a.y + 2.35, a.z];
    } else if (kind === "item") {
      const it = life?.items.find((x) => x.id === id && x.holder === null);
      const b = it && bodyMap.get(id);
      if (b) at = [b[0], b[1] + 1.1, b[2]];
    } else if (kind === "vehicle") {
      const v = life?.vehicles?.find((x) => x.id === id);
      if (v && life.player.bike !== id) at = [v.pos[0], v.pos[1] + 1.4, v.pos[2]];
    }
    if (!at) continue;
    const bob = view.reducedMotion ? 0 : Math.sin(time * 3) * 0.05;
    const tip = [at[0], at[1] + bob, at[2]];
    const r = cam.right;
    d.stroke([[tip[0] - r[0] * 0.14, tip[1] + 0.26, tip[2] - r[2] * 0.14], tip, [tip[0] + r[0] * 0.14, tip[1] + 0.26, tip[2] + r[2] * 0.14]], { width: 2.4, color: PALETTE.orange, wobble: 0 });
    d.ball([tip[0], tip[1] + 0.38, tip[2]], 0.07, { fill: PALETTE.orange }, { width: 0.6 });
  }
  // What E would act on: a thin orange ring round it (zone fixtures like doors and boards
  // and people are obvious; this is for things you can pick up or ride).
  if (focus && (focus.kind === "item" || focus.vehicleId)) {
    // Never bigger than a modest circle on screen (a bike right in front of you would fill it).
    const far = Math.hypot(focus.pos[0] - cam.eye[0], focus.pos[1] - cam.eye[1], focus.pos[2] - cam.eye[2]);
    const r = Math.min((focus.size ?? 0.3) * 0.95 + 0.06, far * 0.1);
    d.stroke(d.ringPoints(focus.pos, r, cam.right, cam.up, 32), { width: 1.1, color: PALETTE.orange, wobble: 0.4 });
  }
  // Winding up a throw: where it will go (same numbers as sim/life/actions.js release()).
  if (charge > 0 && life?.player.hand) {
    const held = life.player.hand;
    const at = bodyMap.get(held.id);
    const def = ITEM_KINDS[held.kind];
    if (at && def) {
      const sp = Math.min(3 + Math.min(1, charge) * 8, 14 / Math.sqrt(Math.max(0.3, def.mass ?? 1)));
      const f = view.forward();
      const v = [f[0] * sp, f[1] * sp + 2.0, f[2] * sp];
      const g = 9.81 * (def.tags?.includes("light") ? 0.35 : 1);
      const pts = [];
      for (let t = 0; t < 2.2; t += 0.06) {
        const q = [at[0] + v[0] * t, at[1] + v[1] * t - 0.5 * g * t * t, at[2] + v[2] * t];
        if (q[1] < 0) break;
        pts.push(q);
      }
      // Dashes, so it reads as a guide rather than a thing.
      for (let i = 2; i + 1 < pts.length; i += 2) d.stroke([pts[i], pts[i + 1]], { width: 0.9, color: PALETTE.orange, wobble: 0 });
    }
  }
  // Your hands (and the thing in them), last so they sit in front.
  if (hands && life) {
    const held = life.player.hand;
    const heldBody = held ? bodyMap.get(held.id) : null;
    const big = held && held.cls !== "light";
    // Hands go to where the held thing really is (it's a physics body in your grip) — or to
    // the handlebars / the cart's handle.
    const vehicle = (life.vehicles || []).find((v) => v.id === (life.player.bike || life.player.cart));
    const grip = vehicle ? { kind: vehicle.kind, big: true, spread: vehicle.kind === "bike" ? 0.24 : 0.28, at: vehicle.kind === "bike" ? bikePoint(vehicle, [0, 0.5, 0.42]) : bikePoint(vehicle, [0, 0.85, -0.72]) } : null;
    hands.draw(d, cam, { now, holding: grip || (held ? { kind: held.kind, big, at: heldBody ? [heldBody[0], heldBody[1], heldBody[2]] : null } : null), seated: Boolean(view.seated), charge, blocking, down: life.player.body?.state === "down" });
  }
  const frame = d.frame();
  frame.static = { version: staticLayer.version, ...staticLayer.select(cam) };
  return { frame, cam };
}

// Loose bodies (crates, dropped/thrown items) and keys pinned on the board.
function drawProps(d, bodyMap, life, view) {
  for (const it of life.items) {
    // Loose, or held in your (physical) hands: drawn where its body is.
    if (it.holder === null || (it.holder === "player" && bodyMap.has(it.id))) {
      const b = bodyMap.get(it.id);
      if (!b) continue;
      const squash = life.soft?.balls?.[it.id];
      if (squash) drawSquashBall(d, squash, view);
      else if (BOXY.has(it.kind)) drawCrate(d, [b[0], b[1], b[2]], [b[3], b[4], b[5], b[6]], ITEM_KINDS[it.kind].size);
      else drawItem(d, it.kind, [b[0], b[1], b[2]], yawOfQuat(b[3], b[4], b[5], b[6]));
      // Something lost lying about (envelope, pencil, keys): a small orange "!" pin above it and a
      // ring on the ground, so a 2 cm pencil can be found from across the plaza.
      if (it.marker && it.holder === null) {
        const top = [b[0], b[1] + 0.85, b[2]];
        d.stroke([top, [b[0], b[1] + 0.45, b[2]]], { width: 2.2, color: PALETTE.orange, wobble: 0 });
        d.ball([b[0], b[1] + 0.33, b[2]], 0.045, { fill: PALETTE.orange }, { width: 0.6 });
        d.stroke(d.ringPoints([b[0], b[1] + 0.01, b[2]], 0.28, [1, 0, 0], [0, 0, 1], 24), { width: 1, color: PALETTE.orange, wobble: 0 });
      }
      continue;
    }
    if (it.holder === "board" && it.kind === "keys") {
      drawItem(d, "keys", [3.9, 1.12, -3.96], 0, 1.4);
      continue;
    }
  }
  void view;
}

// A point in a vehicle's own frame (x right, y up, z forward) → world.
function bikePoint(v, [lx, ly, lz]) {
  const [qx, qy, qz, qw] = v.quat;
  // v' = v + w t + q × t, with t = 2 (q × v).
  const tx = 2 * (qy * lz - qz * ly);
  const ty = 2 * (qz * lx - qx * lz);
  const tz = 2 * (qx * ly - qy * lx);
  return [v.pos[0] + lx + qw * tx + (qy * tz - qz * ty), v.pos[1] + ly + qw * ty + (qz * tx - qx * tz), v.pos[2] + lz + qw * tz + (qx * ty - qy * tx)];
}
function bikeDir(v, l) {
  const o = bikePoint(v, [0, 0, 0]);
  const p = bikePoint(v, l);
  return [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
}

// A town bike: two spoked wheels, a diamond frame in its colour, saddle, handlebars that steer.
const WHEEL_R = 0.34;
function drawBike(d, v) {
  const col = PALETTE[v.color] || PALETTE.orange;
  const right = bikeDir(v, [1, 0, 0]);
  const up = bikeDir(v, [0, 1, 0]);
  const fwd = bikeDir(v, [0, 0, 1]);
  const hubF = bikePoint(v, [0, -0.37, 0.55]);
  const hubR = bikePoint(v, [0, -0.37, -0.55]);
  const steer = v.wheels[0]?.[0] || 0;
  v.wheels.forEach((w, i) => {
    const hub = i === 0 ? hubF : hubR;
    const a = i === 0 ? steer : 0;
    // The front wheel turns with the bars.
    const f2 = [fwd[0] * Math.cos(a) + right[0] * Math.sin(a), fwd[1] * Math.cos(a) + right[1] * Math.sin(a), fwd[2] * Math.cos(a) + right[2] * Math.sin(a)];
    d.stroke(d.ringPoints(hub, WHEEL_R, f2, up, 26), { width: 1.1 });
    d.stroke(d.ringPoints(hub, WHEEL_R - 0.04, f2, up, 26), { width: 0.35, alpha: 0.6 });
    const spin = w[1];
    for (let k = 0; k < 4; k++) {
      const t = spin + (k * Math.PI) / 4;
      const c = Math.cos(t) * (WHEEL_R - 0.03);
      const s = Math.sin(t) * (WHEEL_R - 0.03);
      d.line([hub[0] - f2[0] * c - up[0] * s, hub[1] - f2[1] * c - up[1] * s, hub[2] - f2[2] * c - up[2] * s], [hub[0] + f2[0] * c + up[0] * s, hub[1] + f2[1] * c + up[1] * s, hub[2] + f2[2] * c + up[2] * s], { width: 0.3, alpha: 0.7 });
    }
  });
  const seat = bikePoint(v, [0, 0.12, -0.2]);
  const crank = bikePoint(v, [0, -0.33, -0.05]);
  const head = bikePoint(v, [0, 0.12, 0.38]);
  const bars = bikePoint(v, [0, 0.5, 0.42]);
  const tube = (a, b, r = 0.022) => d.tube(a, r, b, r, { fill: col, rings: [false, false], caps: [false, false] }, { width: 0.55 });
  tube(hubR, seat);
  tube(hubR, crank);
  tube(crank, seat);
  tube(crank, head);
  tube(seat, head);
  tube(head, hubF, 0.018);
  tube(head, bars, 0.018);
  // Bars turn with the steering.
  const half = 0.27;
  const r2 = [right[0] * Math.cos(steer) - fwd[0] * Math.sin(steer), right[1] * Math.cos(steer) - fwd[1] * Math.sin(steer), right[2] * Math.cos(steer) - fwd[2] * Math.sin(steer)];
  d.line([bars[0] - r2[0] * half, bars[1] - r2[1] * half, bars[2] - r2[2] * half], [bars[0] + r2[0] * half, bars[1] + r2[1] * half, bars[2] + r2[2] * half], { width: 1.3 });
  d.box({ at: [seat[0], seat[1] + 0.03, seat[2]], size: [0.12, 0.05, 0.24], yaw: Math.atan2(fwd[0], fwd[2]), fill: PALETTE.ink }, { width: 0.4 });
}

// The handcart: a tray on two wheels with a handle at the back.
function drawCart(d, v) {
  const fill = tint(PALETTE.terracotta, 0.7, d.look.paper);
  const yaw = Math.atan2(bikeDir(v, [0, 0, 1])[0], bikeDir(v, [0, 0, 1])[2]);
  const P = (x, y, z) => bikePoint(v, [x, y, z]);
  d.box({ at: P(0, 0.32, 0), size: [0.8, 0.06, 1.2], yaw, fill }, { width: 0.6 });
  for (const sx of [-0.38, 0.38]) d.box({ at: P(sx, 0.47, 0), size: [0.04, 0.26, 1.2], yaw, fill }, { width: 0.5 });
  for (const sz of [-0.58, 0.58]) d.box({ at: P(0, 0.47, sz), size: [0.8, 0.26, 0.04], yaw, fill }, { width: 0.5 });
  const right = bikeDir(v, [1, 0, 0]);
  const up = bikeDir(v, [0, 1, 0]);
  for (const sx of [-0.44, 0.44]) d.stroke(d.ringPoints(P(sx, 0.16, 0.1), 0.16, bikeDir(v, [0, 0, 1]), up, 18), { width: 1.0 });
  void right;
  d.stroke([P(-0.3, 0.6, -0.6), P(-0.3, 0.85, -0.75), P(0.3, 0.85, -0.75), P(0.3, 0.6, -0.6)], { width: 1.1 });
}

// A soft water balloon: an outline ellipse facing you, as wide and as tall as its squash.
function drawSquashBall(d, [cx, cy, cz, ex, ey, ez], view) {
  void view;
  const eye = d.camera.eye;
  let fx = cx - eye[0];
  let fz = cz - eye[2];
  const fl = Math.hypot(fx, fz) || 1;
  fx /= fl;
  fz /= fl;
  const rh = Math.max(ex, ez);
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    pts.push([cx + -fz * Math.cos(a) * rh, cy + Math.sin(a) * ey, cz + fx * Math.cos(a) * rh]);
  }
  d.poly(pts.slice(0, 24), tint(PALETTE.blue, 0.7, d.look.paper));
  d.stroke(pts, { width: 0.5 });
  // A glint, so it reads as wet rubber.
  d.ball([cx - fz * rh * 0.35, cy + ey * 0.4, cz + fx * rh * 0.35], Math.min(rh, ey) * 0.18, { fill: d.look.paper }, { width: 0 });
}

// Sheets on the park washing line: filled cells, outlined edges and a couple of fold lines.
function drawSheets(d, soft) {
  if (!soft?.sheets) return;
  for (const s of soft.sheets) {
    const { nx, ny, v } = s;
    const P = (i, j) => [v[(j * nx + i) * 3], v[(j * nx + i) * 3 + 1], v[(j * nx + i) * 3 + 2]];
    const fill = s.color === "paper" ? d.look.paper : tint(PALETTE[s.color], 0.55, d.look.paper);
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) d.quad(P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), fill);
    const edge = (fn, n) => Array.from({ length: n }, (_, k) => fn(k));
    d.stroke(edge((j) => P(0, j), ny), { width: 0.6 });
    d.stroke(edge((j) => P(nx - 1, j), ny), { width: 0.6 });
    d.stroke(edge((i) => P(i, ny - 1), nx), { width: 0.6 });
    for (const i of [2, 5]) d.stroke(edge((j) => P(i, j), ny - 2), { width: 0.35, alpha: 0.5 });
    // Pegs.
    for (const i of [0, nx - 1]) d.box({ at: P(i, 0), size: [0.03, 0.07, 0.02], fill: PALETTE.orange }, { width: 0.3 });
  }
}

// Doodles on walls, water splashes, and your keepsakes on the shelf at home.
const DOODLE_COLORS = [PALETTE.orange, PALETTE.blue, PALETTE.softGreen, PALETTE.yellow, PALETTE.terracotta];
function drawPlay(d, life, splashes) {
  for (const g of life.play.graffiti) {
    // A little loopy squiggle + a star, on the wall plane facing back at you.
    const rx = -g.nz;
    const rz = g.nx;
    const col = DOODLE_COLORS[g.seed % DOODLE_COLORS.length];
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const u = i / 14;
      const a = u * Math.PI * 4 + g.seed;
      const s = (u - 0.5) * 0.7;
      pts.push([g.x + rx * (s + Math.cos(a) * 0.08) + g.nx * 0.005, g.y + Math.sin(a) * 0.12, g.z + rz * (s + Math.cos(a) * 0.08) + g.nz * 0.005]);
    }
    d.stroke(pts, { width: 1.6, color: col });
    d.disc([g.x + rx * 0.45 + g.nx * 0.006, g.y + 0.18, g.z + rz * 0.45 + g.nz * 0.006], 0.06, col);
  }
  for (const s of splashes) {
    const [x, y, z] = s.at;
    if (s.ripple) {
      // Rings spreading on the water as you wade (the water surface is drawn at ~0.012).
      const k = Math.min(1, (performance.now() - s.born) / (s.until - s.born));
      for (const r0 of [0.25, 0.5]) d.stroke(d.ringPoints([x, 0.02, z], r0 + k * 0.9, [1, 0, 0], [0, 0, 1], 22), { width: 0.5, alpha: (1 - k) * 0.7 });
      continue;
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      d.line([x, Math.max(0.02, y - 0.1), z], [x + Math.cos(a) * 0.35, Math.max(0.02, y - 0.25), z + Math.sin(a) * 0.35], { width: 0.9, color: tint(PALETTE.blue, 0.8, d.look.paper) });
    }
  }
  // Shelf at home: one slot per keepsake (left → right in the order you earned them).
  life.play.keepsakes.forEach((k, i) => {
    const x = -9.15 + i * 0.42;
    const y = 1.22;
    const z = -2.38;
    if (k === "pass") d.box({ at: [x, y, z], size: [0.2, 0.13, 0.02], fill: PALETTE.yellow }, { width: 0.45 });
    else if (k === "postcard") d.box({ at: [x, y, z], size: [0.22, 0.15, 0.02], fill: tint(PALETTE.blue, 0.6, d.look.paper) }, { width: 0.45 });
    else if (k === "brush") d.tube([x - 0.1, y + 0.02, z], 0.012, [x + 0.1, y + 0.08, z], 0.02, { fill: PALETTE.terracotta }, { width: 0.45 });
    else if (k === "harmonica") d.box({ at: [x, y, z], size: [0.2, 0.05, 0.06], fill: tint(PALETTE.blue, 0.35, d.look.paper) }, { width: 0.45 });
  });
}
