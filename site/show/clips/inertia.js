// "Inertia": a bus brakes hard. Everyone lurches forward except the slow one, who stands as if
// nothing happened. The bus stops, people straighten up and stare at him. Three seconds later the
// braking reaches him, and he goes down the aisle on his own.

import { add, clamp, mix } from "../math.js";
import { enlist } from "../cast.js";
import { shake, shot } from "../camera.js";

const DURATION = 13;
const WALL_Z = -1.0;
const AISLE_Z = 0.1;
const SPAN = [-4.3, 4.3]; // the two ends of the cabin
const RAIL_Z = AISLE_Z + 0.34; // the handrail runs beside the riders, so a raised arm clears the head
const T = { brake: 3.4, stopped: 4.7, stare: 6.1, late: 7.7, crash: 9.2 };
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const tint = (c, k) => c.map((v) => 1 + (v - 1) * k);
const YELLOW = hex("#FFD43B");
const ORANGE = hex("#F28C28");
const BLUE = hex("#4BA3C7");

// How far the street has gone past the windows: steady, then braking to a stop.
function travelled(t) {
  const v = 7.5;
  const slow = T.stopped - T.brake;
  if (t <= T.brake) return v * t;
  const tau = Math.min(t - T.brake, slow);
  return v * T.brake + v * (tau - (tau * tau) / (2 * slow));
}

// ---- passengers ------------------------------------------------------------------------------------

// Standing in the aisle, back of the bus on the left; everyone faces forward (+x).
const PLACES = [["slow", -2.75], ["drama", -1.85], ["exact", -1.0], ["sunny", -0.15], ["hasty", 0.7], ["timid", 1.55]];
const riders = [];
const headOf = (id) => (t) => riders.find((r) => r.id === id).actor.joints(t).head;
const strapOf = (x, reach) => [x + 0.16, reach, RAIL_Z];

for (const [id, x] of PLACES) {
  const cues = [{ t: 0, do: "habit" }];
  const rider = { id, x, strap: null, actor: null };
  riders.push(rider);
  rider.cues = cues;
}

function direct(rider, strapY) {
  const { id, x, cues } = rider;
  const strap = strapOf(x, strapY);
  const hold = { world: strap, reach: 1, pole: [0.6, -1, 0] };
  cues.push({ t: -1, do: "arm", side: "R", pose: hold, dur: 0.01 });

  if (id === "slow") {
    // Looks out of the window through all of it. Then, late, goes.
    cues.push(
      { t: -1, do: "look", at: [x + 1.5, 1.5, -6], dur: 0.01 }, { t: -1, do: "face", smile: 0.4 },
      { t: T.late - 0.5, do: "face", eyes: 1.5, smile: 0 }, { t: T.late - 0.2, do: "look", at: null },
      { t: T.late, do: "habit", on: 0 }, { t: T.late, do: "arm", side: "R", pose: "reach", dur: 0.2 }, { t: T.late, do: "arm", side: "L", pose: "out", dur: 0.2 },
      { t: T.late, do: "body", lean: 0.5, dur: 0.25 }, { t: T.late, do: "face", open: 1, eyes: 1.6 },
      { t: T.late + 0.05, do: "walk", to: [SPAN[1] - 0.5, 0.6], via: [[x + 0.6, 0.6]], speed: 4.8, keepFacing: true },
      // Flat against the front of the bus, then down it.
      { t: T.crash, do: "body", lean: 0.05, dur: 0.1 }, { t: T.crash, do: "arm", pose: "sky", dur: 0.1 }, { t: T.crash, do: "face", eyes: 0, open: 0.3 },
      { t: T.crash + 0.9, do: "body", crouch: 0.42, dur: 0.9 }, { t: T.crash + 0.9, do: "arm", pose: "swing", dur: 0.8 },
    );
    return;
  }

  const lurch = T.brake + 0.06 + 0.035 * riders.indexOf(rider);
  const shove = id === "timid" ? 0.3 : 0.5;
  cues.push(
    // The brakes: thrown forward, hanging on by one arm.
    { t: lurch, do: "habit", on: 0 }, { t: lurch, do: "body", lean: 0.5, dur: 0.22 },
    { t: lurch, do: "walk", to: [x + shove, AISLE_Z], speed: 2.4, keepFacing: true },
    { t: lurch, do: "arm", side: "L", pose: "reach", dur: 0.2 }, { t: lurch, do: "face", open: 0.9, eyes: 1.5 },
    // Stopped: rock back, find their feet, go back to their places.
    { t: T.stopped, do: "body", lean: -0.14, dur: 0.3 }, { t: T.stopped + 0.4, do: "body", lean: 0, dur: 0.4 },
    { t: T.stopped + 0.3, do: "walk", to: [x, AISLE_Z], speed: 0.8, keepFacing: true },
    { t: T.stopped + 0.4, do: "arm", side: "L", pose: "swing" }, { t: T.stopped + 0.4, do: "face", open: 0, eyes: 1 },
    // And then they notice him.
    { t: T.stare + 0.12 * riders.indexOf(rider), do: "look", at: headOf("slow") },
    { t: T.stare + 0.3, do: "face", eyes: 1.3, smile: -0.2 },
    { t: T.stare + 1.0 + 0.1 * riders.indexOf(rider), do: "look", at: null }, { t: T.stare + 1.1, do: "face", eyes: 1 },
    { t: T.stare + 1.2, do: "habit" },
    // He comes through: heads follow, the nervous ones jump.
    { t: T.late + 0.15, do: "look", at: headOf("slow"), dur: 0.15 }, { t: T.late + 0.2, do: "face", open: 0.8, eyes: 1.6 },
    { t: T.late + 0.2, do: "body", lean: -0.18, dur: 0.2 },
    { t: T.crash + 0.5, do: "face", open: 0, eyes: 1.3, smile: -0.4 }, { t: T.crash + 0.9, do: "body", lean: 0, dur: 0.5 },
  );
  if (id === "exact") cues.push({ t: T.stare + 0.4, do: "arm", side: "L", pose: "brow" }, { t: T.stare + 1.0, do: "arm", side: "L", pose: "swing" });
  if (id === "hasty" || id === "timid") cues.push({ t: T.late + 0.2 + (x + 2.75) / 4.6, do: "hop", height: 0.14 });
  if (id === "drama") cues.push({ t: T.crash + 0.6, do: "arm", side: "L", pose: "chest" });
  if (id === "sunny") cues.push({ t: T.crash + 1.4, do: "face", smile: 0.8, open: 0.5, eyes: 1 });
}

// Straps hang as low as each rider can comfortably reach, so the small ones are not left dangling.
for (const rider of riders) {
  const probe = enlist(rider.id, [], { start: [rider.x, AISLE_Z], duration: 1 });
  const shoulder = probe.joints(0).shoulderR;
  rider.strap = strapOf(rider.x, Math.min(1.95, shoulder[1] + probe.fig.arm * 0.86));
  direct(rider, rider.strap[1]);
  rider.actor = enlist(rider.id, rider.cues, { start: [rider.x, AISLE_Z], duration: DURATION, rhythm: { habit: "sway" } });
}

// ---- the bus -----------------------------------------------------------------------------------------

const WINDOWS = [-3.2, -1.6, 0, 1.6, 3.2];
const WIN = { w: 1.15, y0: 1.0, y1: 1.9 };
const ROOF = 2.4;
const RAIL = 2.02;

function drawStreetOutside(d, t) {
  // Things going by, seen only through the windows.
  const go = travelled(t);
  const period = 22;
  const things = [[0, 2.2, 3.4, BLUE, 0.25], [3.6, 1.5, 2.3, ORANGE, 0.22], [6.4, 2.6, 4.2, YELLOW, 0.3], [10.2, 1.8, 2.9, BLUE, 0.2], [13.4, 2.4, 3.6, ORANGE, 0.18], [17.2, 2.0, 2.5, YELLOW, 0.3]];
  for (const [at, w, h, color, k] of things) {
    for (const lap of [-1, 0, 1]) {
      const x = ((at - go) % period + period) % period - period / 2 + lap * period;
      if (x < SPAN[0] - 3 || x > SPAN[1] + 3) continue;
      d.box({ at: [x, 0, WALL_Z - 2.2], size: [w, h, 0.4], fill: tint(color, k) }, { width: 0.7, alpha: 0.7 });
    }
  }
}

function drawBus(d) {
  const look = d.look;
  const wall = tint(YELLOW, 0.32);
  const z = WALL_Z;
  // Back wall with window openings.
  const panel = (x0, x1, y0, y1) => d.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], wall);
  panel(-30, 30, 0, WIN.y0);
  panel(-30, 30, WIN.y1, ROOF + 2);
  let edge = -30;
  for (const x of WINDOWS) {
    panel(edge, x - WIN.w / 2, WIN.y0, WIN.y1);
    edge = x + WIN.w / 2;
    d.outline([[x - WIN.w / 2, WIN.y0, z], [x + WIN.w / 2, WIN.y0, z], [x + WIN.w / 2, WIN.y1, z], [x - WIN.w / 2, WIN.y1, z]], { width: 0.8 });
  }
  panel(edge, 30, WIN.y0, WIN.y1);
  // Floor, roof and the ends of the cabin.
  d.quad([-30, 0.001, z], [30, 0.001, z], [30, 0.001, 14], [-30, 0.001, 14], look.tone);
  d.line([SPAN[0], 0, z], [SPAN[1], 0, z]);
  d.line([SPAN[0], ROOF, z], [SPAN[1], ROOF, z]);
  d.line([SPAN[0], 0, z], [SPAN[0], ROOF, z]);
  d.line([SPAN[1], 0, z], [SPAN[1], ROOF, z]);
  // Seats along the wall.
  for (const x of [-3.6, -2.75, -1.9, 2.6, 3.45]) {
    d.box({ at: [x, 0, z + 0.3], size: [0.62, 0.44, 0.5], fill: ORANGE }, { width: 0.8 });
    d.box({ at: [x, 0.44, z + 0.1], size: [0.62, 0.5, 0.1], fill: ORANGE }, { width: 0.8 });
  }
  // The handrail and its straps.
  d.line([SPAN[0], RAIL, RAIL_Z], [SPAN[1], RAIL, RAIL_Z], { width: 0.9 });
}

function drawStrap(d, rider, t) {
  // A strap swings toward the hand that is pulling on it, and back when let go.
  const joints = rider.actor.joints(t);
  const top = [rider.strap[0], RAIL, RAIL_Z];
  const rest = rider.strap;
  const held = rider.id !== "slow" || t < T.late;
  let grip = held ? joints.handR : rest;
  if (!held) {
    const u = t - T.late;
    grip = [rest[0] + 0.25 * Math.exp(-u * 2.2) * Math.cos(u * 9), rest[1], rest[2]];
  }
  d.line(top, grip, { width: 0.7 });
  d.stroke(d.ringPoints(add(grip, [0, -0.045, 0]), 0.045, [1, 0, 0], [0, 1, 0], 12), { width: 0.6 });
}

const BOXES = {
  landscape: [
    { t: 0, v: [-3.9, 2.9, -0.1, 2.45] }, { t: 3.4, v: [-3.9, 2.9, -0.1, 2.45] }, { t: 4.4, v: [-3.5, 3.1, -0.1, 2.4] },
    { t: 7.4, v: [-3.9, 2.7, -0.1, 2.45] }, { t: 9.0, v: [-2.2, 4.6, -0.1, 2.4] }, { t: 13, v: [-2.4, 4.6, -0.1, 2.4] },
  ],
  portrait: [
    { t: 0, v: [-3.5, -1.3, -0.1, 2.4] }, { t: 3.4, v: [-3.5, -1.3, -0.1, 2.4] }, { t: 4.6, v: [-3.3, -0.9, -0.1, 2.4] },
    { t: 7.6, v: [-3.5, -1.3, -0.1, 2.4] }, { t: 8.3, v: [-0.6, 1.8, -0.1, 2.4] }, { t: 9.2, v: [2.4, 4.8, -0.1, 2.4] }, { t: 13, v: [2.0, 4.8, -0.1, 2.4] },
  ],
};

export default {
  id: "inertia",
  duration: DURATION,
  fps: 30,
  actors: riders.map((r) => r.id),

  camera(aspect, t, options, ratio) {
    let camera = shot(ratio, BOXES[aspect] || BOXES.landscape, t, { z: AISLE_Z, side: 0.2 });
    // The road under the wheels, the brakes biting, and whatever he ran into up front.
    const rolling = 0.006 * clamp((T.stopped - t) / (T.stopped - T.brake), 0, 1);
    camera = { ...camera, eye: add(camera.eye, [0, rolling * Math.sin(t * 31), 0]), target: add(camera.target, [0, rolling * Math.sin(t * 31), 0]) };
    camera = shake(camera, t, T.brake, 0.06, 0.7);
    return shake(camera, t, T.crash, 0.11, 0.9);
  },

  figure: ({ actor } = {}) => riders.find((r) => r.id === actor).actor.fig,
  outfit: ({ actor } = {}) => riders.find((r) => r.id === actor).actor.body,
  pose: (t, { actor } = {}) => riders.find((r) => r.id === actor).actor.pose(t),
  colliders: () => [
    { name: "bus wall", type: "box", center: [0, 1.2, WALL_Z - 0.05], half: [30, 1.6, 0.05] },
    { name: "front of the bus", type: "box", center: [SPAN[1] + 0.05, 1.2, 0], half: [0.05, 1.6, 3] },
  ],

  draw(d, t) {
    drawStreetOutside(d, t);
    drawBus(d);
    for (const rider of riders) {
      drawStrap(d, rider, t);
      const joints = rider.actor.draw(d, t);
      if (d.look.shadow === "blob" && joints.pelvis[0] < SPAN[1]) {
        d.groundEllipse([mix(joints.footL, joints.footR, 0.5)[0], 0, joints.pelvis[2] + 0.08], 0.3, 0.11, 0, d.look.tone);
      }
    }
  },
};
