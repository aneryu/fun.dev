// "Shadow": the worn-out one trudges to work; his shadow would rather not, and holds on to a lamp
// post. He hauls it along until he drops. Then the shadow gets up, takes the briefcase and goes to
// work, dragging him behind it as its shadow.

import { add, addScaled, clamp, mix, normalize, ramp, scale, sub } from "../math.js";
import { blendJoints, layFigure, mapJoints } from "../figure.js";
import { drawBriefcase, drawJoints, enlist } from "../cast.js";
import { shot } from "../camera.js";

const DURATION = 19;
const Z = 0.5; // the line he walks along
const KERB_Z = 1.2;
const LAMP = [-2.2, 0, -0.6];
const TREE = [3.9, 0, -1.7];
const CAST = [-0.55, -0.35]; // where a shadow falls on the ground, per metre of height
const SHADE = [0.36, 0.35, 0.31];

const T = { grab: 2.9, strain: 4.2, turn: 6.5, refuse: 7.5, release: 8.3, drag: 8.8, stop: 11.4, drop: 11.5, fall: 11.9, down: 12.6, peel: 13.0, up: 13.9, pick: 15.2, take: 15.8, go: 16.1 };

// ---- the man ---------------------------------------------------------------------------------------

const man = enlist("gloomy", [
  { t: 0, do: "arm", side: "L", pose: "carry", dur: 0.01 },
  { t: 0, do: "look", at: [3, 0, 1], dur: 0.01 },
  { t: 0, do: "walk", to: [-0.35, Z], speed: 0.85 },
  // Something is holding him back.
  { t: T.strain - 0.2, do: "body", lean: 0.3, dur: 0.6 },
  { t: T.strain, do: "walk", to: [0.3, Z], speed: 0.3 },
  { t: T.strain + 0.3, do: "face", smile: -0.8, eyes: 1 },
  // He turns round to see what.
  { t: T.turn, do: "body", lean: 0, dur: 0.5 }, { t: T.turn, do: "turn", toward: [-4, Z], dur: 0.45 },
  { t: T.turn + 0.1, do: "look", at: [-1.4, 0, -0.2] },
  { t: T.turn + 0.5, do: "arm", side: "R", pose: "hip" },
  { t: T.refuse - 0.3, do: "arm", side: "R", pose: "out" }, { t: T.refuse - 0.3, do: "face", open: 0.4 },
  // The shadow lets go all at once.
  { t: T.release + 0.05, do: "hop", height: 0.1 }, { t: T.release, do: "face", eyes: 1.5, open: 0.6 },
  { t: T.release + 0.3, do: "arm", side: "R", pose: "swing" }, { t: T.release + 0.3, do: "turn", toward: [6, Z], dur: 0.4 },
  { t: T.drag - 0.2, do: "face", eyes: 0.5, open: 0, smile: -0.9 }, { t: T.drag - 0.2, do: "look", at: [5, 0, 1] },
  { t: T.drag, do: "body", lean: 0.36, dur: 0.6 }, { t: T.drag, do: "walk", to: [1.95, Z], speed: 0.68 },
  // Enough.
  { t: T.stop, do: "body", lean: 0, dur: 0.5 }, { t: T.drop, do: "arm", side: "L", pose: "swing" },
  { t: T.stop + 0.1, do: "look", at: [3, 6, 2] }, { t: T.stop + 0.3, do: "face", eyes: 0, smile: -0.4 },
], { start: [-3.6, Z], duration: DURATION });

// ---- the shadow, once it is up ------------------------------------------------------------------------

const END = man.performance.rootAt(DURATION);
const CASE = (() => {
  const hand = man.joints(T.drop).handL;
  return [hand[0], 0, hand[2]];
})();

const shade = enlist("gloomy", [
  { t: T.up + 0.1, do: "arm", pose: "sky" }, { t: T.up + 0.1, do: "body", lean: -0.14 },
  { t: T.up + 0.8, do: "arm", pose: "swing" }, { t: T.up + 0.8, do: "body", lean: 0 },
  { t: T.up + 0.9, do: "look", at: [END[0] - 1.2, 0, Z] },
  { t: T.pick - 0.3, do: "look", at: CASE },
  { t: T.pick, do: "body", crouch: 0.42, lean: 0.25, dur: 0.4 }, { t: T.pick, do: "arm", side: "L", pose: { world: [CASE[0], 0.28, CASE[2]], reach: 1 } },
  { t: T.take, do: "body", crouch: 0, lean: 0, dur: 0.35 }, { t: T.take, do: "arm", side: "L", pose: "carry" }, { t: T.take, do: "look", at: null },
  { t: T.go, do: "walk", to: [9, Z] },
], {
  start: [END[0], END[2]], duration: DURATION,
  // Everything the man is not: upright and springy.
  rhythm: { tempo: 1.25, snap: 0.7, overshoot: 0.2, walkSpeed: 1.55, accel: 0.25, stride: 1, lift: 1.3, bounce: 1.4, armSwing: 1.2, habit: "still" },
  posture: { lean: -0.02, crouch: 0 },
});

// ---- the shadow, lying down ---------------------------------------------------------------------------

const onGround = (p) => [p[0] + CAST[0] * p[1], 0.006, p[2] + CAST[1] * p[1]];

function shadowLying(t) {
  const fig = man.fig;
  const j = man.joints(Math.min(t, T.fall));
  const feet = mix(j.footL, j.footR, 0.5);
  const cast = mapJoints(j, onGround);
  if (t < T.grab) return cast;

  // Holding the lamp post: stretched taut between it and his feet.
  const toward = normalize(sub([LAMP[0], 0, LAMP[2]], [feet[0], 0, feet[2]]));
  const hold = [LAMP[0] - toward[0] * 0.05, 0, LAMP[2] - toward[2] * 0.05];
  const clinging = layFigure(fig, j.footL, j.footR, toward, {
    pelvis: addScaled(hold, toward, -(fig.arm * 0.95 + fig.torso - fig.shoulderDrop)),
    handL: add(hold, [0.03, 0, 0.03]), handR: add(hold, [-0.03, 0, -0.03]),
  });
  // Shaking its head: no.
  const no = ramp(t, T.refuse, T.refuse + 0.15) * (1 - ramp(t, T.release - 0.2, T.release));
  clinging.head = addScaled(clinging.head, [toward[2], 0, -toward[0]], no * 0.07 * Math.sin((t - T.refuse) * 22));
  if (t < T.release) return blendJoints(cast, clinging, ramp(t, T.grab, T.grab + 0.4));

  // Let go: dragged along behind him by the feet, arms trailing.
  const before = man.joints(Math.min(t, T.fall) - 0.3);
  const lag = sub(mix(before.footL, before.footR, 0.5), feet);
  const back = normalize([-1 + lag[0] * 2, 0, lag[2] * 2]);
  const side = [back[2], 0, -back[0]];
  const pelvis = addScaled(feet, back, fig.leg * 0.97);
  const crown = addScaled(pelvis, back, fig.torso + fig.headR * 2);
  const dragged = layFigure(fig, j.footL, j.footR, back, {
    handL: add(addScaled(crown, back, fig.arm * 0.55), scale(side, -0.14)),
    handR: add(addScaled(crown, back, fig.arm * 0.55), scale(side, 0.14)),
  });
  const k = clamp((t - T.release) / 0.45, 0, 1);
  return blendJoints(clinging, dragged, 1 - (1 - k) ** 3);
}

// ---- scene ---------------------------------------------------------------------------------------------

function drawStreet(d) {
  const look = d.look;
  const colors = look.colors;
  const faint = { alpha: 0.4, width: 0.6 };
  if (colors.road) d.quad([-40, 0.001, KERB_Z], [40, 0.001, KERB_Z], [40, 0.001, 40], [-40, 0.001, 40], colors.road);
  d.line([-9, 0, KERB_Z], [12, 0, KERB_Z], { taper: 1 });
  for (const [x, w, h] of [[-5.4, 2.2, 3.2], [-2.6, 1.6, 2.3], [1.6, 2.6, 3.0], [5.0, 1.8, 4.0], [8.2, 2.4, 2.6]]) {
    d.stroke([[x - w / 2, 0, -7], [x - w / 2, h, -7], [x + w / 2, h, -7], [x + w / 2, 0, -7]], faint);
  }
  // Lamp post and tree, each with the shadow it casts.
  const shadowOf = (base, height) => [base[0] + CAST[0] * height, 0.004, base[2] + CAST[1] * height];
  d.line([LAMP[0], 0.004, LAMP[2]], shadowOf(LAMP, 3.2), { color: SHADE, width: 1.1 });
  d.stroke([LAMP, add(LAMP, [0, 3.2, 0]), add(LAMP, [0.5, 3.35, 0])], { width: 0.9 });
  d.tube(add(LAMP, [0.5, 3.35, 0]), 0.03, add(LAMP, [0.5, 3.22, 0]), 0.12, { fill: colors.shade || look.paper, caps: [true, false], rings: [false, true] }, { width: 0.8 });
  d.line([TREE[0], 0.004, TREE[2]], shadowOf(TREE, 1.7), { color: SHADE, width: 1.3 });
  d.groundEllipse(shadowOf(TREE, 2.35), 0.85, 0.5, 0.5, SHADE);
  d.line(TREE, add(TREE, [0, 1.7, 0]), { width: 1.1 });
  d.ball(add(TREE, [0, 2.35, 0]), 0.8, { fill: colors.crown || look.paper });
}

const BOXES = {
  landscape: [
    { t: 0, v: [-4.8, 0.8, -0.1, 2.5] }, { t: 4, v: [-3.9, 1.9, -0.1, 2.5] }, { t: 8, v: [-3.6, 2.2, -0.1, 2.4] },
    { t: 11.5, v: [-1.6, 3.6, -0.1, 2.3] }, { t: 15.5, v: [-0.8, 4.4, -0.1, 2.3] }, { t: 19, v: [1.4, 6.6, -0.1, 2.3] },
  ],
  portrait: [
    { t: 0, v: [-4.3, -2.3, -0.1, 2.6] }, { t: 3, v: [-3.2, -0.7, -0.1, 2.5] }, { t: 6, v: [-2.9, 0.9, -0.1, 2.4] },
    { t: 9.5, v: [-1.3, 1.5, -0.1, 2.4] }, { t: 12.5, v: [-0.3, 2.6, -0.1, 2.3] }, { t: 15.5, v: [0.3, 3.0, -0.1, 2.3] }, { t: 19, v: [2.6, 5.4, -0.1, 2.3] },
  ],
};

export default {
  id: "shadow",
  duration: DURATION,
  fps: 30,
  actors: ["gloomy"],

  camera(aspect, t, options, ratio) {
    return shot(ratio, BOXES[aspect] || BOXES.landscape, t, { z: Z });
  },

  figure: () => man.fig,
  outfit: () => man.body,
  pose: (t) => man.pose(t),
  colliders: () => [
    { name: "lamp post", type: "bar", a: LAMP, b: add(LAMP, [0, 3.2, 0]), r: 0.03 },
    { name: "tree", type: "bar", a: TREE, b: add(TREE, [0, 1.7, 0]), r: 0.05 },
  ],

  draw(d, t) {
    drawStreet(d);
    const { fig, character, body } = man;

    // The man: on his feet, then tipping over backward like a plank, then lying where his shadow was.
    const standing = man.joints(Math.min(t, T.fall));
    const up = shade.joints(t);
    const draggedBy = t < T.go ? standing : up;
    const earlier = t < T.go ? standing : shade.joints(t - 0.3);
    const lag = sub(mix(earlier.footL, earlier.footR, 0.5), mix(draggedBy.footL, draggedBy.footR, 0.5));
    const behind = normalize([-1 + lag[0] * 2, 0, lag[2] * 2]);
    if (t < T.fall) {
      man.draw(d, t, { carry: t < T.drop });
    } else {
      const lying = layFigure(fig, draggedBy.footL, draggedBy.footR, behind, {
        lift: 0.07, headLift: fig.headR * 0.7, toesUp: true, gaze: [0, 0.55, 0.85], face: { eyes: 0, smile: -0.3, open: 0 },
      });
      const k = clamp((t - T.fall) / (T.down - T.fall), 0, 1);
      const bounce = t > T.down ? 0.04 * Math.max(0, Math.sin((t - T.down) * 16)) * Math.exp(-(t - T.down) * 6) : 0;
      const joints = blendJoints(standing, lying, k * k);
      if (bounce) for (const name of ["head", "chest", "pelvis"]) joints[name] = add(joints[name], [0, bounce, 0]);
      drawJoints(d, fig, character, body, joints, { carry: false, pose: man.pose(T.fall) });
    }

    // The shadow: cast, clinging, dragged, and finally up and about.
    const peel = ramp(t, T.peel, T.up);
    const shadowJoints = peel <= 0 ? shadowLying(t) : peel >= 1 ? up : blendJoints(shadowLying(t), up, peel);
    drawJoints(d, fig, character, body, shadowJoints, { silhouette: SHADE });

    // The briefcase: in his hand, dropped, then in the shadow's.
    if (t >= T.take) drawBriefcase(d, up.handL, shade.pose(t).yaw);
    else if (t >= T.drop) {
      const hand = man.joints(T.drop).handL;
      const fallen = Math.max(0, hand[1] - 0.29 - 6 * (t - T.drop) ** 2);
      drawBriefcase(d, [hand[0], fallen + 0.29, hand[2]], Math.PI / 2);
    }
  },
};
