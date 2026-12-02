// Assemble one frame: the dynamic layer (zones' moving parts, residents, props, the item in
// your hand) on top of the cached static chunks, lit for the town hour.

import { makeCamera } from "../../show/draw.js";
import { WorldDrawing } from "../lighting.js";
import { WORLD_LOOK } from "../palette.js";
import { drawWorld } from "../zones/index.js";
import { drawAgents } from "../npcs.js";
import { drawCrate } from "../props.js";
import { drawItem, yawOfQuat } from "../items-view.js";

const CRATE_SIZES = { "crate-1": [0.7, 0.7, 0.7], "crate-2": [0.6, 0.6, 0.6], "crate-3": [0.6, 0.6, 0.6], "crate-4": [0.5, 0.5, 0.5] };

export function buildFrame({ view, aspect, env, time, state, life, bodyMap, renderer, staticLayer, talkingTo }) {
  const cam = makeCamera(view.camera(aspect, 62));
  const d = new WorldDrawing(WORLD_LOOK, cam, time, env, { realShadows: renderer.realShadows, shadowSize: renderer.shadowSize });
  d.part = "dynamic";
  d.houseLights = life?.houses;
  d.drawItem = (kind, pos, yaw) => drawItem(d, kind, pos, yaw);
  drawWorld(d, time, state, view);
  if (life) {
    drawAgents(d, life.agents, time, view, talkingTo);
    drawProps(d, bodyMap, life, view);
  }
  const frame = d.frame();
  frame.static = { version: staticLayer.version, ...staticLayer.select(cam) };
  return { frame, cam };
}

// Loose bodies (crates, dropped/thrown items), items carried by residents, and the one in your
// hand (first-person, lower right).
function drawProps(d, bodyMap, life, view) {
  for (const [id, b] of bodyMap) {
    if (CRATE_SIZES[id]) drawCrate(d, [b[0], b[1], b[2]], [b[3], b[4], b[5], b[6]], CRATE_SIZES[id]);
  }
  const agents = new Map(life.agents.map((a) => [a.id, a]));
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
    const a = agents.get(it.holder);
    if (a && a.mode !== "hidden" && a.holding === it.kind) {
      const fx = Math.sin(a.yaw);
      const fz = Math.cos(a.yaw);
      const hy = a.mode === "sit" ? 0.75 : 0.95;
      drawItem(d, it.kind, [a.x + fx * 0.3 - fz * 0.2, a.y + hy, a.z + fz * 0.3 + fx * 0.2], a.yaw, 1);
    }
  }
  const hand = life.player.hand;
  if (hand && !view.seated) {
    const cam = d.camera;
    const p = cam.eye.map((v, i) => v + cam.forward[i] * 0.55 + cam.right[i] * 0.26 - cam.up[i] * 0.24);
    drawItem(d, hand.kind, p, view.yaw + 0.4, 1.2);
  }
}
