// "The seat": one free seat on the bus. The timid one is about to sit when the hasty one barges
// in, shoves him aside and takes it. The bus brakes: the hasty one, holding on to nothing, flies
// to the front. The timid one sits down. The bus pulls away: the hasty one slides all the way back.
// Eleven seconds, and it opens on the offence.

import { add, clamp, mix } from "../math.js";
import { enlist } from "../cast.js";
import { shake, shot } from "../camera.js";
import { BUS, busColliders, drawBus, drawOutside, drawStrap, seatAt } from "../sets/bus.js";

const DURATION = 11.5;
const AISLE = BUS.aisleZ;
const SEATS = [-3.6, -2.75, 0.9, 3.45];
const SEAT_X = 0.9; // the free one
const T = { shove: 0.95, sit: 1.1, smug: 2.1, brake: 3.2, hit: 4.05, stopped: 4.5, look: 4.9, take: 5.5, pull: 7.4, back: 9.0 };

// How far the street has gone past the windows: cruising, braking to a stop, pulling away again.
function travelled(t) {
  const v = 7.5;
  const slow = T.stopped - T.brake;
  const tau = clamp(t - T.brake, 0, slow);
  const pull = Math.max(0, t - T.pull);
  return v * Math.min(t, T.brake) + v * (tau - (tau * tau) / (2 * slow)) + Math.min(2.4 * pull * pull, 2.4 + v * Math.max(0, pull - 1));
}

const actors = {};
const head = (id) => (t) => actors[id].joints(t).head;
const straps = [];

// ---- the two this is about -----------------------------------------------------------------------------

const FRONT = [BUS.span[1] - 0.5, 0.6];
const REAR = [BUS.span[0] + 0.5, 0.6];

const hastyCues = [
  // In at a run, straight for the seat, through whoever is in the way.
  { t: 0, do: "walk", to: [SEAT_X - 0.1, -0.12], speed: 4.4 },
  { t: 0, do: "face", smile: -0.6, eyes: 1.2 }, { t: 0, do: "look", at: [SEAT_X, 0.5, -0.6] },
  { t: T.shove - 0.25, do: "arm", side: "R", pose: "reach", dur: 0.15 },
  { t: T.sit, do: "sit", seat: seatAt(SEAT_X), yaw: 0, lean: -0.12 }, { t: T.sit, do: "arm", side: "R", pose: "swing" },
  // Pleased with himself.
  { t: T.smug, do: "arm", pose: { head: [1.25, 0.15, -0.75], pole: [1, 0.2, -0.2] } }, { t: T.smug, do: "face", smile: 1, eyes: 0 }, { t: T.smug, do: "look", at: null },
  // The brakes. Nothing to hold on to.
  { t: T.brake + 0.05, do: "stand" }, { t: T.brake + 0.05, do: "arm", pose: "out", dur: 0.15 }, { t: T.brake + 0.05, do: "face", open: 1, eyes: 1.7, smile: 0 },
  { t: T.brake + 0.1, do: "walk", to: FRONT, via: [[SEAT_X + 0.9, 0.55]], speed: 5.2, keepFacing: true },
  { t: T.brake + 0.3, do: "turn", to: Math.PI / 2, dur: 0.25 }, { t: T.brake + 0.3, do: "body", lean: 0.45, dur: 0.2 },
  { t: T.hit, do: "body", lean: 0.04, dur: 0.08 }, { t: T.hit, do: "arm", pose: "sky", dur: 0.08 }, { t: T.hit, do: "face", eyes: 0, open: 0.3 },
  // Pulling away: peeled off the front and carried the length of the bus, backward.
  { t: T.pull + 0.1, do: "arm", pose: "reach", dur: 0.2 }, { t: T.pull + 0.1, do: "face", eyes: 1.7, open: 1 }, { t: T.pull + 0.1, do: "body", lean: 0.3, dur: 0.2 },
  { t: T.pull + 0.15, do: "walk", to: REAR, speed: 5.2, keepFacing: true },
  { t: T.back, do: "body", lean: -0.05, dur: 0.08 }, { t: T.back, do: "arm", pose: "out", dur: 0.1 }, { t: T.back, do: "face", eyes: 0, open: 0.3 },
  { t: T.back + 0.7, do: "body", crouch: 0.4, dur: 0.8 }, { t: T.back + 0.7, do: "arm", pose: "swing", dur: 0.7 },
];

const timidCues = [
  // One step from the seat.
  { t: -1, do: "arm", pose: "chest", dur: 0.01 }, { t: -1, do: "look", at: [SEAT_X, 0.5, -0.6], dur: 0.01 }, { t: -1, do: "face", smile: 0.5, eyes: 1.1 },
  { t: 0, do: "walk", to: [SEAT_X + 0.25, -0.1], speed: 0.9 },
  // Shoved.
  { t: T.shove, do: "walk", to: [SEAT_X + 0.95, 0.15], speed: 2.6, keepFacing: true }, { t: T.shove, do: "body", lean: -0.22, dur: 0.15 },
  { t: T.shove, do: "arm", pose: "out", dur: 0.15 }, { t: T.shove, do: "face", eyes: 1.7, open: 0.7, smile: 0 },
  { t: T.shove + 0.6, do: "body", lean: 0, dur: 0.4 }, { t: T.shove + 0.6, do: "arm", pose: "chest" }, { t: T.shove + 0.7, do: "look", at: head("hasty") },
  { t: T.shove + 0.9, do: "face", eyes: 1.2, open: 0, smile: -0.8 },
  // The brakes throw him a step, and something goes past very fast.
  { t: T.brake + 0.1, do: "walk", to: [SEAT_X + 1.3, 0.15], speed: 2.2, keepFacing: true }, { t: T.brake + 0.1, do: "body", lean: -0.2, dur: 0.2 },
  { t: T.brake + 0.15, do: "face", eyes: 1.7, open: 0.8 },
  { t: T.stopped, do: "body", lean: 0, dur: 0.4 }, { t: T.look, do: "face", open: 0, eyes: 1.4, smile: 0 },
  // The seat is free again.
  { t: T.take - 0.3, do: "look", at: [SEAT_X, 0.5, -0.6] }, { t: T.take - 0.1, do: "face", smile: 0.6, eyes: 1.1 },
  { t: T.take, do: "walk", to: [SEAT_X + 0.02, -0.12] },
  { t: T.take + 0.55, do: "sit", seat: seatAt(SEAT_X), yaw: 0, lean: -0.05 }, { t: T.take + 0.9, do: "arm", pose: "lap" },
  { t: T.take + 1.5, do: "look", at: null }, { t: T.take + 1.5, do: "face", smile: 1, eyes: 1 },
  { t: T.pull + 0.4, do: "look", at: head("hasty"), dur: 0.15 }, { t: T.back + 0.4, do: "look", at: null },
  { t: T.back + 0.6, do: "face", smile: 1, eyes: 0 }, { t: T.back + 0.6, do: "habit" },
];

// ---- everyone else ---------------------------------------------------------------------------------------

function bystander(x, extra = []) {
  const k = straps.length;
  const lurch = T.brake + 0.06 + 0.04 * k;
  return [
    { t: -1, do: "habit" },
    { t: T.shove + 0.2 + 0.1 * k, do: "look", at: head("hasty") }, { t: T.shove + 0.5, do: "face", smile: -0.5 },
    // Brakes: thrown forward, hanging on.
    { t: lurch, do: "habit", on: 0 }, { t: lurch, do: "body", lean: 0.45, dur: 0.22 }, { t: lurch, do: "walk", to: [x + 0.45, AISLE], speed: 2.4, keepFacing: true },
    { t: lurch, do: "arm", side: "L", pose: "reach", dur: 0.2 }, { t: lurch, do: "face", open: 0.8, eyes: 1.5, smile: 0 },
    { t: T.stopped, do: "body", lean: -0.12, dur: 0.3 }, { t: T.stopped + 0.35, do: "body", lean: 0, dur: 0.4 },
    { t: T.stopped + 0.25, do: "walk", to: [x, AISLE], speed: 0.9, keepFacing: true },
    { t: T.stopped + 0.3, do: "arm", side: "L", pose: "swing" }, { t: T.look, do: "look", at: head("hasty") }, { t: T.look, do: "face", open: 0, eyes: 1.2, smile: 0.5 },
    { t: T.take + 0.4, do: "look", at: head("timid") }, { t: T.take + 0.6, do: "face", smile: 0.8 },
    // Pulling away: a lean back, and heads follow him down the aisle.
    { t: T.pull + 0.05, do: "body", lean: -0.16, dur: 0.3 }, { t: T.pull + 0.9, do: "body", lean: 0, dur: 0.5 },
    { t: T.pull + 0.3, do: "look", at: head("hasty"), dur: 0.15 }, { t: T.pull + 0.3, do: "face", eyes: 1.5, open: 0.5 },
    { t: T.back + 0.5, do: "look", at: null }, { t: T.back + 0.5, do: "face", open: 0, eyes: 1, smile: 0.7 }, { t: T.back + 0.6, do: "habit" },
    ...extra,
  ];
}

function standing(id, x, extra) {
  const probe = enlist(id, [], { start: [x, AISLE], duration: 1 });
  const strap = [x + 0.16, Math.min(1.95, probe.joints(0).shoulderR[1] + probe.fig.arm * 0.86), BUS.railZ];
  const cues = bystander(x, extra);
  cues.push({ t: -1, do: "arm", side: "R", pose: { world: strap, reach: 1, pole: [0.6, -1, 0] }, dur: 0.01 });
  straps.push({ id, x: strap[0] });
  actors[id] = enlist(id, cues, { start: [x, AISLE], duration: DURATION, rhythm: { habit: "sway" } });
}

standing("drama", -1.6);
standing("exact", -0.55, [{ t: T.back + 0.9, do: "arm", side: "L", pose: "up" }, { t: T.back + 0.9, do: "look", at: head("timid") }]);
standing("sunny", 2.6);

// Two who are sitting, and who take everything in their stride.
const seated = (id, x, cues) => {
  actors[id] = enlist(id, [
    { t: -3, do: "sit", seat: seatAt(x), yaw: 0, lean: -0.08 }, { t: -3, do: "arm", pose: "lap", dur: 0.01 },
    { t: T.brake + 0.1, do: "body", lean: 0.12, dur: 0.25 }, { t: T.stopped, do: "body", lean: 0, dur: 0.5 },
    ...cues,
  ], { start: [x, -0.2], yaw: 0, duration: DURATION });
};
seated("slow", -2.75, [{ t: -1, do: "look", at: [-1, 1.4, 5], dur: 0.01 }, { t: T.back + 0.2, do: "look", at: head("hasty"), dur: 0.6 }]);
seated("cool", 3.45, [{ t: T.hit + 0.5, do: "look", at: head("hasty"), dur: 0.5 }, { t: T.look + 0.6, do: "look", at: null, dur: 0.5 }]);

actors.hasty = enlist("hasty", hastyCues, { start: [-3.7, 0.5], duration: DURATION });
actors.timid = enlist("timid", timidCues, { start: [SEAT_X + 1.05, 0.05], yaw: -Math.PI / 2, duration: DURATION });

// ---- framing ---------------------------------------------------------------------------------------------

const BOXES = {
  landscape: [
    { t: 0, v: [-3.9, 3.6, -0.1, 2.45] }, { t: 3.0, v: [-2.6, 3.9, -0.1, 2.4] }, { t: 4.3, v: [-1.6, 4.6, -0.1, 2.4] },
    { t: 7.2, v: [-2.2, 4.6, -0.1, 2.4] }, { t: 9.2, v: [-4.6, 2.6, -0.1, 2.4] }, { t: 11.5, v: [-4.4, 2.8, -0.1, 2.4] },
  ],
  // A tall frame stays on the seat; what happens at the two ends of the bus is heard, not seen.
  portrait: [
    { t: 0, v: [-0.9, 2.3, -0.1, 2.4] }, { t: 3.2, v: [-0.5, 2.5, -0.1, 2.4] }, { t: 4.2, v: [0.3, 3.1, -0.1, 2.4] },
    { t: 5.6, v: [-0.3, 2.5, -0.1, 2.4] }, { t: 8.2, v: [-0.6, 2.2, -0.1, 2.4] }, { t: 9.3, v: [-0.9, 1.9, -0.1, 2.4] }, { t: 11.5, v: [-0.5, 2.3, -0.1, 2.4] },
  ],
};

export default {
  id: "seat",
  duration: DURATION,
  fps: 30,
  actors: Object.keys(actors),

  camera(aspect, t, options, ratio) {
    let camera = shot(ratio, BOXES[aspect] || BOXES.landscape, t, { z: AISLE, side: 0.2 });
    const rolling = 0.006 * (clamp((T.stopped - t) / (T.stopped - T.brake), 0, 1) + clamp((t - T.pull) / 1.2, 0, 1));
    const bump = [0, rolling * Math.sin(t * 31), 0];
    camera = { ...camera, eye: add(camera.eye, bump), target: add(camera.target, bump) };
    camera = shake(camera, t, T.brake, 0.06, 0.6);
    camera = shake(camera, t, T.hit, 0.12, 0.8);
    return shake(camera, t, T.back, 0.12, 0.8);
  },

  figure: ({ actor } = {}) => actors[actor].fig,
  outfit: ({ actor } = {}) => actors[actor].body,
  pose: (t, { actor } = {}) => actors[actor].pose(t),
  colliders: () => busColliders(SEATS),

  draw(d, t) {
    drawOutside(d, travelled(t));
    drawBus(d, SEATS);
    for (const strap of straps) drawStrap(d, strap.x, actors[strap.id].joints(t).handR);
    for (const actor of Object.values(actors)) {
      const joints = actor.draw(d, t);
      if (d.look.shadow === "blob") d.groundEllipse([mix(joints.footL, joints.footR, 0.5)[0], 0, joints.pelvis[2] + 0.08], 0.3, 0.11, 0, d.look.tone);
    }
  },
};
