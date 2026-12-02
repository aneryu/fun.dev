// Assemble one frame: the dynamic layer (zones' moving parts, residents, props, the item in
// your hand) on top of the cached static chunks, lit for the town hour.

import { makeCamera } from "../../show/draw.js";
import { WorldDrawing } from "../lighting.js";
import { WORLD_LOOK } from "../palette.js";
import { drawWorld } from "../zones/index.js";
import { drawAgents } from "../npcs.js";
import { drawCrate } from "../props.js";
import { drawItem, yawOfQuat } from "../items-view.js";
import { PALETTE, tint } from "../palette.js";

const CRATE_SIZES = { "crate-1": [0.7, 0.7, 0.7], "crate-2": [0.6, 0.6, 0.6], "crate-3": [0.6, 0.6, 0.6], "crate-4": [0.5, 0.5, 0.5] };

export function buildFrame({ view, aspect, env, time, state, life, bodyMap, renderer, staticLayer, talkingTo, splashes = [] }) {
  const cam = makeCamera(view.camera(aspect, 62));
  const d = new WorldDrawing(WORLD_LOOK, cam, time, env, { realShadows: renderer.realShadows, shadowSize: renderer.shadowSize });
  d.part = "dynamic";
  d.houseLights = life?.houses;
  d.drawItem = (kind, pos, yaw) => drawItem(d, kind, pos, yaw);
  drawWorld(d, time, state, view);
  if (life) {
    drawAgents(d, life.agents, time, view, talkingTo, (kind, hand, yaw) => drawItem(d, kind, hand, yaw));
    drawProps(d, bodyMap, life, view);
    drawPlay(d, life, splashes);
  }
  const frame = d.frame();
  frame.static = { version: staticLayer.version, ...staticLayer.select(cam) };
  return { frame, cam };
}

// Loose bodies (crates, dropped/thrown items), keys pinned on the board, and the one in your
// hand (first-person, lower right).
function drawProps(d, bodyMap, life, view) {
  for (const [id, b] of bodyMap) {
    if (CRATE_SIZES[id]) drawCrate(d, [b[0], b[1], b[2]], [b[3], b[4], b[5], b[6]], CRATE_SIZES[id]);
  }
  for (const it of life.items) {
    if (it.holder === null) {
      const b = bodyMap.get(it.id);
      if (b) drawItem(d, it.kind, [b[0], b[1], b[2]], yawOfQuat(b[3], b[4], b[5], b[6]));
      continue;
    }
    if (it.holder === "board" && it.kind === "keys") {
      drawItem(d, "keys", [3.9, 1.12, -3.96], 0, 1.4);
      continue;
    }
  }
  const hand = life.player.hand;
  if (hand && !view.seated) {
    const cam = d.camera;
    const p = cam.eye.map((v, i) => v + cam.forward[i] * 0.55 + cam.right[i] * 0.26 - cam.up[i] * 0.24);
    drawItem(d, hand.kind, p, view.yaw + 0.4, 1.2);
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
