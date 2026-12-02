// "Ice cream": tit for tat. Two friends, an ice cream each. Yellow flings an arm out and knocks
// Blue's scoop to the ground. Blue looks at it, looks at him, and flicks Yellow's off in return.
// From there each pays the other back a little harder, until someone walks past with a bigger
// one and they go after it together. No words anywhere; every beat is something you can see.

import { add, clamp, mix, ramp, sub } from "../math.js";
import { headFrame } from "../figure.js";
import { duo, enlist } from "../cast.js";
import { fitCamera } from "../camera.js";

const DURATION = 13.0;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const YELLOW = hex("#FFD43B");
const BLUE = hex("#4BA3C7");
const WAFER = hex("#E3B36A");
const PEACH = hex("#F6A65A"); // Yellow's scoop: ends up on Blue's shirt
const MINT = [0.72, 0.87, 0.93]; // Blue's scoop: ends up on Yellow's hair
const WALL_Z = -1.15;

const who = duo("same");
const Y0 = [-0.42, 0];
const B0 = [0.42, 0];
// Where the two scoops end up on the ground.
const SPLAT_Y = [-0.78, 0, 0.42];
const SPLAT_B = [0.78, 0, 0.42];

// The beats, in seconds.
const T = {
  fling: 0.55, hit: 0.72, landB: 1.2, // Yellow's arm knocks Blue's scoop off
  flick: 2.55, off: 3.1, landY: 3.6, // Blue flicks Yellow's scoop off, on purpose
  crown: 4.45, // Yellow jams his empty cone on Blue's head
  beak: 6.0, // Blue screws his onto Yellow's face
  smear: 7.95, // Yellow smears his scoop on Blue's chest
  plop: 9.35, // Blue plops his on Yellow's head
  passer: 10.0, truce: 11.55, sneak: 11.95,
};

const actors = {};
const head = (id, lift = 0) => (t) => add(actors[id].spot(t), [0, lift, 0]);
// Holding a cone up in front of the chin.
const CONE = { at: [0.12, 0.08, 0.52], pole: [0.5, -1, 0] };
const coneHand = (id, t) => actors[id].joints(t)[id === "yellow" ? "handL" : "handR"];
const scoopOn = (hand) => add(hand, [0, 0.17, 0]);

actors.yellow = enlist(who.yellow, [
  { t: -1, do: "arm", side: "L", pose: CONE, dur: 0.01 }, { t: -1, do: "look", at: [-0.2, 1.46, 0.35], dur: 0.01 }, { t: -1, do: "face", smile: 0.9, eyes: 1 },
  // Oh, look at that! Both arms out, one of them into Blue's ice cream.
  { t: 0.3, do: "look", at: [-4, 2.6, 2], dur: 0.12 }, { t: 0.3, do: "face", eyes: 1.6, open: 0.7, brow: 1 },
  { t: 0.5, do: "arm", side: "R", pose: { world: [-4, 2.4, 1.5], reach: 0.97 }, dur: 0.16 },
  { t: T.fling, do: "arm", side: "L", pose: { world: [0.3, 1.52, 0.3], reach: 1 }, dur: 0.17 },
  { t: T.fling, do: "body", lean: -0.08, dur: 0.15 },
  // ...oh.
  { t: 0.95, do: "look", at: SPLAT_B, dur: 0.2 }, { t: 0.95, do: "arm", side: "L", pose: CONE, dur: 0.3 }, { t: 0.95, do: "arm", side: "R", pose: "swing" },
  { t: 0.95, do: "face", open: 0.3, eyes: 1.4, brow: 0.8, smile: 0 }, { t: 0.95, do: "body", lean: 0, dur: 0.3 },
  { t: 1.5, do: "look", at: head("blue") }, { t: 1.6, do: "face", smile: 0.6, open: 0, eyes: 1.1, brow: 0.9 }, { t: 1.65, do: "arm", side: "R", pose: "scratch" },
  // What is he doing with my... hey!
  { t: 2.5, do: "arm", side: "R", pose: "swing" }, { t: 2.65, do: "look", at: [-0.1, 1.55, 0.35], dur: 0.15 }, { t: 2.7, do: "face", smile: 0.2, brow: 0.5 },
  { t: T.off, do: "face", eyes: 1.7, open: 0.9, brow: 1, smile: 0 }, { t: T.off + 0.1, do: "look", at: SPLAT_Y, dur: 0.2 },
  { t: 3.75, do: "look", at: head("blue"), dur: 0.15 }, { t: 3.8, do: "face", open: 0.2, eyes: 1.2, brow: -0.7, smile: -0.5 },
  // Right. Have a hat.
  { t: 4.0, do: "walk", to: [-0.26, 0.05], speed: 1.6, keepFacing: true },
  { t: 4.25, do: "arm", side: "L", pose: { world: (t) => add(actors.blue.joints(t).head, [0, 0.32, 0]), reach: 1 }, dur: 0.2 }, { t: 4.3, do: "hop", height: 0.1 },
  { t: 4.3, do: "body", lean: 0.14, dur: 0.15 }, { t: 4.6, do: "body", lean: 0, dur: 0.3 }, { t: 4.65, do: "arm", side: "L", pose: "swing", dur: 0.3 },
  { t: 4.6, do: "face", smile: 1, open: 0.5, brow: 0.4, eyes: 1 },
  // ...he is doing something to my face.
  { t: 5.5, do: "face", smile: 0.3, open: 0, eyes: 1.4, brow: 0.7 }, { t: 5.5, do: "look", at: [0.05, 1.6, 0.4], dur: 0.15 },
  { t: T.beak, do: "face", eyes: 1.7, brow: 1 }, { t: T.beak + 0.1, do: "look", at: null },
  // Fine. Scoop mine up off the ground and wipe it on him.
  { t: 6.7, do: "face", eyes: 1, brow: -0.6, smile: -0.3 }, { t: 6.75, do: "turn", to: -0.5, dur: 0.3 }, { t: 6.8, do: "look", at: SPLAT_Y },
  { t: 6.8, do: "walk", to: [-0.5, 0.2], speed: 1.8, keepFacing: true },
  { t: 6.95, do: "body", crouch: 0.5, lean: 0.35, dur: 0.3 }, { t: 6.95, do: "arm", side: "L", pose: { world: add(SPLAT_Y, [0, 0.06, 0]), reach: 1 }, dur: 0.3 },
  { t: 7.4, do: "body", crouch: 0, lean: 0, dur: 0.25 }, { t: 7.4, do: "arm", side: "L", pose: "halfUp", dur: 0.25 },
  { t: 7.45, do: "turn", to: 1.15, dur: 0.3 }, { t: 7.45, do: "look", at: head("blue") }, { t: 7.5, do: "walk", to: [-0.3, 0.12], speed: 2, keepFacing: true },
  { t: 7.75, do: "arm", side: "L", pose: { world: (t) => add(actors.blue.joints(t).chest, [-0.08, -0.2, 0.1]), reach: 1 }, dur: 0.18 }, { t: 7.75, do: "body", lean: 0.12, dur: 0.15 },
  { t: 8.1, do: "arm", side: "L", pose: "swing", dur: 0.3 }, { t: 8.1, do: "body", lean: 0, dur: 0.3 }, { t: 8.05, do: "face", smile: 1, open: 0.4, brow: 0.3 },
  { t: 8.3, do: "turn", to: 0.6, dur: 0.4 }, { t: 8.3, do: "walk", to: [-0.42, 0.05], speed: 1.2, keepFacing: true },
  // He has gone to get his.
  { t: 8.6, do: "face", smile: 0.2, open: 0, eyes: 1.3, brow: 0.6 }, { t: 9.1, do: "look", at: head("blue", 0.2), dur: 0.15 },
  { t: T.plop, do: "face", eyes: 0, brow: 0.8 }, { t: T.plop, do: "body", crouch: 0.08, dur: 0.12 }, { t: T.plop + 0.3, do: "body", crouch: 0, dur: 0.3 },
  { t: 9.8, do: "face", eyes: 1, brow: -0.8, smile: -0.6 }, { t: 9.8, do: "look", at: head("blue") },
  // Somebody with a much better ice cream.
  { t: T.passer + 0.5, do: "look", at: (t) => actors.sunny.joints(t).handR, dur: 0.15 }, { t: T.passer + 0.55, do: "face", eyes: 1.6, brow: 1, smile: 0, open: 0.4 },
  { t: T.truce, do: "look", at: head("blue"), dur: 0.15 }, { t: T.truce + 0.05, do: "face", smile: 0.8, open: 0, eyes: 1, brow: 0.6 },
  { t: T.truce + 0.2, do: "body", lean: 0.1, dur: 0.12 }, { t: T.truce + 0.35, do: "body", lean: 0, dur: 0.12 },
  { t: T.sneak + 0.12, do: "look", at: (t) => actors.sunny.spot(t) }, { t: T.sneak + 0.12, do: "body", crouch: 0.12, lean: 0.1, dur: 0.2 }, { t: T.sneak + 0.12, do: "arm", pose: "chest" },
  { t: T.sneak + 0.15, do: "walk", to: [3.4, -0.3], via: [[0.2, -0.3]], speed: 2.0 },
], { start: Y0, yaw: 0.35, duration: DURATION, rhythm: { accel: 0.15 } });

actors.blue = enlist(who.blue, [
  { t: -1, do: "arm", side: "R", pose: CONE, dur: 0.01 }, { t: -1, do: "look", at: [0.2, 1.46, 0.35], dur: 0.01 },
  // For once, content.
  { t: -1, do: "face", smile: 0.5, eyes: 0, brow: 0 },
  { t: T.hit, do: "face", eyes: 1.5, brow: 0.6, smile: 0 }, { t: T.hit, do: "body", lean: -0.06, dur: 0.1 },
  // The slow burn: the scoop on the ground, the empty cone, him.
  { t: 0.85, do: "look", at: (t) => scoopB(t), dur: 0.1 }, { t: 1.25, do: "body", lean: 0, dur: 0.3 }, { t: 1.3, do: "face", eyes: 1, brow: 0 },
  { t: 1.55, do: "look", at: [0.22, 1.36, 0.35], dur: 0.2 },
  { t: 1.95, do: "look", at: head("yellow"), dur: 0.3 }, { t: 2.0, do: "face", eyes: 0.5, brow: -1, smile: -0.8 },
  // Very well.
  { t: T.flick, do: "arm", side: "R", pose: { world: (t) => add(scoopOn(coneHand("yellow", Math.min(t, T.off))), [0.1, 0.0, 0]), reach: 1 }, dur: 0.5 },
  { t: T.off, do: "arm", side: "R", pose: { world: [-0.5, 1.62, 0.34], reach: 1 }, dur: 0.1 },
  { t: T.off + 0.3, do: "arm", side: "R", pose: CONE, dur: 0.35 }, { t: T.off + 0.25, do: "face", smile: 0.4, eyes: 0.5, brow: -0.6 },
  // A hat?
  { t: T.crown, do: "body", crouch: 0.07, dur: 0.1 }, { t: T.crown, do: "face", eyes: 1.6, brow: 0.9, smile: 0 }, { t: T.crown + 0.3, do: "body", crouch: 0, dur: 0.3 },
  { t: 4.8, do: "look", at: [0.42, 2.5, 0.7], dur: 0.25 },
  { t: 5.15, do: "look", at: head("yellow"), dur: 0.2 }, { t: 5.2, do: "face", eyes: 0.5, brow: -1, smile: -1 },
  // Then you can have a nose.
  { t: 5.45, do: "arm", side: "R", pose: { world: (t) => beakBase(t), reach: 1 }, dur: 0.5 }, { t: 5.45, do: "body", lean: 0.1, dur: 0.4 },
  { t: T.beak + 0.25, do: "arm", side: "R", pose: "swing", dur: 0.35 }, { t: T.beak + 0.25, do: "body", lean: 0, dur: 0.3 }, { t: T.beak + 0.2, do: "face", smile: 0.5, brow: -0.5 },
  { t: 6.9, do: "look", at: (t) => actors.yellow.spot(t), dur: 0.2 }, { t: 6.9, do: "face", smile: 0, brow: -0.3, eyes: 0.8 },
  // On my shirt.
  { t: T.smear, do: "face", eyes: 1.6, brow: 0.8, open: 0.3 }, { t: T.smear, do: "body", lean: -0.1, dur: 0.1 }, { t: T.smear + 0.25, do: "body", lean: 0, dur: 0.3 },
  { t: 8.15, do: "look", at: [0.42, 0.9, 0.5], dur: 0.2 },
  { t: 8.4, do: "face", eyes: 0.5, brow: -1, smile: -1, open: 0 }, { t: 8.4, do: "turn", to: 0.6, dur: 0.25 }, { t: 8.4, do: "look", at: SPLAT_B },
  { t: 8.42, do: "walk", to: [0.5, 0.2], speed: 1.8, keepFacing: true },
  { t: 8.5, do: "body", crouch: 0.5, lean: 0.35, dur: 0.28 }, { t: 8.5, do: "arm", side: "R", pose: { world: add(SPLAT_B, [0, 0.06, 0]), reach: 1 }, dur: 0.28 },
  { t: 8.9, do: "body", crouch: 0, lean: 0, dur: 0.22 }, { t: 8.9, do: "arm", side: "R", pose: "halfUp", dur: 0.22 },
  { t: 8.92, do: "turn", to: -1.15, dur: 0.28 }, { t: 8.92, do: "look", at: head("yellow") }, { t: 8.95, do: "walk", to: [0.36, 0.12], speed: 2, keepFacing: true },
  { t: 9.15, do: "arm", side: "R", pose: { world: (t) => add(actors.yellow.joints(t).head, [0.06, 0.24, 0]), reach: 1 }, dur: 0.2 },
  { t: 9.55, do: "arm", side: "R", pose: "swing", dur: 0.3 }, { t: 9.55, do: "face", smile: 0.5, brow: -0.6 }, { t: 9.7, do: "turn", to: -0.6, dur: 0.4 }, { t: 9.7, do: "walk", to: [0.46, 0.05], speed: 1.2, keepFacing: true },
  { t: T.passer + 0.75, do: "look", at: (t) => actors.sunny.joints(t).handR, dur: 0.2 }, { t: T.passer + 0.8, do: "face", eyes: 1.5, brow: 0.9, smile: 0, open: 0.3 },
  { t: T.truce + 0.1, do: "look", at: head("yellow"), dur: 0.2 }, { t: T.truce + 0.3, do: "face", smile: 0.3, open: 0, eyes: 0.8, brow: -0.3 },
  { t: T.truce + 0.35, do: "body", lean: 0.08, dur: 0.12 }, { t: T.truce + 0.5, do: "body", lean: 0, dur: 0.12 },
  { t: T.sneak + 0.3, do: "look", at: (t) => actors.sunny.spot(t) }, { t: T.sneak + 0.3, do: "body", crouch: 0.12, lean: 0.1, dur: 0.2 }, { t: T.sneak + 0.3, do: "arm", pose: "chest" },
  { t: T.sneak + 0.3, do: "walk", to: [3.9, 0.3], speed: 2.0 },
], { start: B0, yaw: -0.35, duration: DURATION, rhythm: { accel: 0.15 } });

// Someone going by with three scoops, not a care in the world.
actors.sunny = enlist("sunny", [
  { t: -1, do: "arm", side: "R", pose: CONE, dur: 0.01 }, { t: -1, do: "face", smile: 1, eyes: 0 },
  { t: T.passer, do: "walk", to: [4.6, 0.95], speed: 2.3 },
], { start: [-2.6, 0.95], yaw: Math.PI / 2, duration: DURATION });

// ---- ice cream -----------------------------------------------------------------------------------------

// A scoop knocked off: an arc from where it was to where it lands.
const arc = (from, to, t, t0, t1, height) => {
  const u = clamp((t - t0) / (t1 - t0), 0, 1);
  const p = mix(from, to, u);
  return [p[0], p[1] + height * 4 * u * (1 - u), p[2]];
};
function scoopB(t) {
  if (t < T.hit) return scoopOn(coneHand("blue", t));
  return arc(scoopOn(coneHand("blue", T.hit)), SPLAT_B, t, T.hit, T.landB, 0.35);
}
function scoopY(t) {
  if (t < T.off) return scoopOn(coneHand("yellow", t));
  return arc(scoopOn(coneHand("yellow", T.off)), SPLAT_Y, t, T.off, T.landY, 0.3);
}
// Where a cone goes when it is worn as a nose.
function beakBase(t) {
  const j = actors.yellow.joints(Math.min(t, T.beak + 0.3));
  const f = headFrame(j.head, j.gaze, actors.yellow.fig.headR);
  return add(j.head, f.f.map((v) => v * actors.yellow.fig.headR * 1.25));
}

function drawCone(d, tip, top) {
  d.tube(tip, 0.004, top, 0.062, { fill: WAFER, caps: [false, true], rings: [false, true] }, { width: 0.7 });
}
function drawScoop(d, at, color) {
  d.ball(at, 0.088, { fill: color }, { width: 0.8 });
}
function drawSplat(d, at, color, k) {
  d.groundEllipse(at, 0.17 * k, 0.085 * k, 0.2, color, 0.006);
  d.ball(add(at, [0.01, 0.025, 0]), 0.05 * k, { fill: color }, { width: 0.6 });
}

function drawStreet(d) {
  const look = d.look;
  // Ground, a low wall and sky behind: somewhere to be.
  d.quad([-30, 0.0005, WALL_Z], [30, 0.0005, WALL_Z], [30, 0.0005, 40], [-30, 0.0005, 40], look.tone);
  const wall = [1, 0.955, 0.8];
  d.quad([-30, 0, WALL_Z], [30, 0, WALL_Z], [30, 1.25, WALL_Z], [-30, 1.25, WALL_Z], wall);
  d.quad([-30, 1.25, WALL_Z], [30, 1.25, WALL_Z], [30, 12, WALL_Z], [-30, 12, WALL_Z], [0.86, 0.93, 0.96]);
  d.line([-6, 1.25, WALL_Z], [6, 1.25, WALL_Z], { taper: 1 });
  d.line([-6, 0, WALL_Z], [6, 0, WALL_Z], { taper: 1, width: 0.8 });
}

// Close enough that the two of them fill the frame and their faces can be read.
const BOXES = { portrait: [-0.9, 0.9, -0.25, 1.95], landscape: [-1.9, 1.9, -0.1, 2.15] };

export default {
  id: "icecream",
  duration: DURATION,
  fps: 30,
  actors: ["yellow", "blue", "sunny"],

  camera(aspect, t, options, ratio) {
    const box = BOXES[aspect] || BOXES.landscape;
    // A slow drift after them when they leave.
    const follow = 0.7 * ramp(t, T.sneak + 0.3, DURATION);
    return fitCamera(ratio, [box[0] + follow, box[1] + follow, box[2], box[3]], { z: 0, side: 0.15, raise: 0.15, margin: 1.04 });
  },

  figure: ({ actor } = {}) => actors[actor].fig,
  outfit: ({ actor } = {}) => actors[actor].body,
  pose: (t, { actor } = {}) => actors[actor].pose(t),
  colliders: () => [{ name: "wall", type: "box", center: [0, 0.6, WALL_Z - 0.05], half: [30, 0.65, 0.05] }],

  draw(d, t) {
    drawStreet(d);
    const shadow = (j) => { if (d.look.shadow === "blob") d.groundEllipse([mix(j.footL, j.footR, 0.5)[0], 0, j.pelvis[2] + 0.1], 0.3, 0.11, 0, [0.84, 0.82, 0.76], 0.003); };

    const sj = actors.sunny.draw(d, t);
    shadow(sj);
    drawCone(d, add(sj.handR, [0, -0.07, 0]), add(sj.handR, [0, 0.08, 0]));
    drawScoop(d, add(sj.handR, [0, 0.13, 0]), MINT);
    drawScoop(d, add(sj.handR, [0.01, 0.23, 0]), PEACH);
    drawScoop(d, add(sj.handR, [-0.01, 0.33, 0]), YELLOW);

    const yj = actors.yellow.draw(d, t);
    const bj = actors.blue.draw(d, t);
    shadow(yj);
    shadow(bj);
    const yHead = headFrame(yj.head, yj.gaze, actors.yellow.fig.headR);
    const bHead = headFrame(bj.head, bj.gaze, actors.blue.fig.headR);

    // Yellow's cone: in his hand, then on Blue's head like a party hat.
    if (t < T.crown) drawCone(d, add(yj.handL, [0, -0.1, 0]), add(yj.handL, [0, 0.1, 0]));
    else {
      const base = add(bj.head, bHead.u.map((v) => v * actors.blue.fig.headR * 0.95));
      drawCone(d, add(base, bHead.u.map((v) => v * 0.22)), base);
    }
    // Blue's cone: in his hand, then on Yellow's face like a beak.
    if (t < T.beak) drawCone(d, add(bj.handR, [0, -0.1, 0]), add(bj.handR, [0, 0.1, 0]));
    else {
      const base = add(yj.head, yHead.f.map((v) => v * actors.yellow.fig.headR * 0.95));
      drawCone(d, add(base, yHead.f.map((v) => v * 0.22)), base);
    }

    // Blue's scoop: in the cone, through the air, on the ground, then on Yellow's head.
    if (t < T.landB) drawScoop(d, scoopB(t), MINT);
    else if (t < 8.7) drawSplat(d, SPLAT_B, MINT, 1);
    else if (t < T.plop) drawScoop(d, add(bj.handR, [0, 0.07, 0]), MINT);
    else {
      const top = add(yj.head, yHead.u.map((v) => v * actors.yellow.fig.headR * 0.98));
      d.ball(top, 0.085, { fill: MINT }, { width: 0.8 });
      d.ball(add(top, yHead.s.map((v) => v * 0.07).map((v, i) => v + [0, -0.07, 0.03][i])), 0.03, { fill: MINT }, { width: 0.6 });
    }
    // Yellow's scoop: the same journey, ending on Blue's shirt.
    if (t < T.landY) drawScoop(d, scoopY(t), PEACH);
    else if (t < 7.2) drawSplat(d, SPLAT_Y, PEACH, 1);
    else if (t < T.smear) drawScoop(d, add(yj.handL, [0, 0.07, 0]), PEACH);
    else {
      const at = add(add(bj.chest, bj.spine.map((v) => v * -0.2)), bj.forward.map((v) => v * 0.075));
      d.ball(at, 0.075, { fill: PEACH }, { width: 0.8 });
      d.ball(add(at, [0.02, -0.09, 0.005]), 0.028, { fill: PEACH }, { width: 0.6 });
    }
    // What is left on the ground after each was scooped up.
    if (t >= 7.2) d.groundEllipse(SPLAT_Y, 0.1, 0.05, 0.2, PEACH, 0.006);
    if (t >= 8.7) d.groundEllipse(SPLAT_B, 0.1, 0.05, 0.2, MINT, 0.006);
  },
};
