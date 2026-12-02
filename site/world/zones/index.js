// Extensible zone registry for the open world, plus sky/horizon atmosphere
// (distant paper hills, drifting ink-outlined clouds, and a warm sun disc).

import { PALETTE, tint } from "../palette.js";
import { homeZone } from "./home.js";
import { streetZone } from "./street.js";
import { plazaZone } from "./plaza.js";
import { parkZone } from "./park.js";
import { terraceZone } from "./terrace.js";

export const ZONES = [homeZone, streetZone, plazaZone, parkZone, terraceZone];

export function zoneAt(x, z) {
  for (const zone of ZONES) {
    const [x0, x1, z0, z1] = zone.bounds;
    if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return zone;
  }
  return { id: "edge", name: { zh: "纸面边缘", en: "Edge of Paper" } };
}

export function collectWorldGeometry(state, t) {
  const colliders = [];
  const floors = [];
  const interactables = [];
  for (const z of ZONES) {
    if (z.colliders) colliders.push(...z.colliders(state, t));
    if (z.floors) floors.push(...z.floors(state, t));
    if (z.interactables) interactables.push(...z.interactables(state, t));
  }
  return { colliders, floors, interactables };
}

function drawSkyAndHorizon(d, t) {
  const paper = d.look.paper;
  const hillFill = tint(PALETTE.tone, 0.42, paper);
  const farHillFill = tint(PALETTE.blue, 0.12, paper);
  const cloudFill = [1, 1, 1];

  // Quiet paper-edge boundary
  const R = 38;
  d.outline([[-R, 0.002, -R], [R, 0.002, -R], [R, 0.002, R], [-R, 0.002, R]], { width: 0.55, alpha: 0.22 });

  // Distant low architectural hills around the perimeter so the horizon feels scenic
  const ridges = [
    // South-east & south-west behind row houses
    { p0: [-48, 0, 38], peak: [-22, 9.5, 42], p1: [6, 0, 38], fill: farHillFill },
    { p0: [-6, 0, 40], peak: [22, 11.5, 44], p1: [52, 0, 40], fill: hillFill },
    // North behind Overlook Terrace
    { p0: [-46, 0, -40], peak: [-18, 10.0, -44], p1: [10, 0, -40], fill: farHillFill },
    { p0: [2, 0, -42], peak: [28, 12.0, -46], p1: [50, 0, -40], fill: hillFill },
    // West & East gentle hills
    { p0: [-44, 0, -34], peak: [-48, 8.5, -4], p1: [-44, 0, 28], fill: hillFill },
    { p0: [44, 0, -32], peak: [48, 9.0, 4], p1: [44, 0, 34], fill: farHillFill },
  ];
  for (const r of ridges) {
    d.tri(r.p0, r.peak, r.p1, r.fill);
    d.stroke([r.p0, r.peak, r.p1], { width: 0.6, alpha: 0.35, wobble: 1.4 });
  }

  // Warm Duck Yellow sun disc high in the south-east sky
  d.ball([26, 22, 34], 2.2, { fill: PALETTE.yellow }, { width: 0.7, alpha: 0.85 });
  void t;
}

export function drawWorld(d, t, state, player) {
  drawSkyAndHorizon(d, t);
  for (const z of ZONES) {
    z.draw(d, t, state, player);
  }
}
