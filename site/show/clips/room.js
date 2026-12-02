// Look test: someone walks into a room, sits down, and looks up at the window. Ten seconds, the
// same every time, so the only thing that differs between two renders is the look.

import { add, addScaled, lerp, mix, ramp, scale, track } from "../math.js";
import { drawFigure, facing, makeFigure, makePath, shoulderOf, solvePose, swing, walkPose } from "../figure.js";

const UP = [0, 1, 0];
const BACK_Z = -2.2;
const DOOR = { x0: -2.6, x1: -1.55, h: 2.05 };
const WINDOW = { x0: 1.45, x1: 2.85, y0: 1.15, y1: 2.3 };
const SEAT = [0.25, 0.42, -1.0]; // centre of the chair seat's top; the chair faces +x
const SEAT_HALF = 0.21;
const BACK_H = 0.4; // backrest height above the seat
const SUN = [-0.42, 0.8]; // floor offset (x, z) per metre of height: where window light lands

const fig = makeFigure(1);
const path = makePath([[-2.08, -5.0], [-2.08, -2.2], [-1.55, -0.75], [-0.45, -0.15], [0.5, -0.3], [0.67, -1.0]]);

const WALK = { t0: 0.2, t1: 5.0, slow: 0.9 };
const CHAIR_YAW = Math.PI / 2;

function walked(t) {
  const span = WALK.t1 - WALK.t0;
  const cruise = span - WALK.slow;
  const v = path.length / (cruise + WALK.slow / 2);
  const u = Math.min(Math.max(t - WALK.t0, 0), span);
  if (u <= cruise) return { s: v * u, energy: 1 };
  const tau = u - cruise;
  return { s: v * cruise + v * (tau - (tau * tau) / (2 * WALK.slow)), energy: 1 - tau / WALK.slow };
}

function turnToward(from, to, k) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return from + d * k;
}

const ARRIVED = walkPose(fig, path, path.length, 0);

function figurePose(t) {
  if (t <= WALK.t1) {
    const { s, energy } = walked(t);
    return walkPose(fig, path, s, energy);
  }
  const { forward, right } = facing(CHAIR_YAW);
  const seatFoot = (side) => [SEAT[0] + 0.5, 0, SEAT[2] + right[2] * side * 0.09];
  const restFoot = (side) => [SEAT[0] + 0.74 + side * 0.04, 0, SEAT[2] + right[2] * side * 0.1];

  // Turn with two small steps, lower onto the seat, then slide forward, lean back and look up.
  const lowering = ramp(t, 5.5, 6.0) * (1 - ramp(t, 6.05, 6.65));
  const relax = ramp(t, 7.3, 8.3);
  const pose = {
    yaw: turnToward(ARRIVED.yaw, CHAIR_YAW, ramp(t, 5.0, 5.9)),
    lean: 0.5 * lowering - 0.06 * ramp(t, 6.1, 6.7) - 0.27 * relax,
    headTilt: -0.25 * lowering + 0.62 * ramp(t, 7.5, 8.6) + 0.03 * Math.sin(t * 1.4) * relax,
    kneeLift: 1.2 * ramp(t, 5.6, 6.4),
  };
  const across = ramp(t, 5.4, 6.3);
  const down = ramp(t, 5.6, 6.5);
  const settle = -0.012 * Math.sin(Math.PI * Math.min(Math.max((t - 6.42) / 0.4, 0), 1));
  pose.pelvis = [
    lerp(ARRIVED.pelvis[0], SEAT[0] + 0.02, across) + 0.07 * relax,
    lerp(ARRIVED.pelvis[1], SEAT[1] + 0.03, down) + settle,
    lerp(ARRIVED.pelvis[2], SEAT[2], across),
  ];
  const slide = ramp(t, 7.3, 8.2);
  pose.footL = mix(swing(ARRIVED.footL, seatFoot(-1), (t - 5.05) / 0.42, 0.07), restFoot(-1), slide);
  pose.footR = mix(swing(ARRIVED.footR, seatFoot(1), (t - 5.47) / 0.42, 0.07), restFoot(1), slide);

  const now = facing(pose.yaw);
  const shoulder = shoulderOf(fig, pose);
  const hang = (side) => add(add(shoulder, scale(UP, -fig.arm * 0.97)), add(scale(now.right, side * 0.06), scale(now.forward, 0.02)));
  const lap = (side) => add(add(pose.pelvis, scale(forward, 0.3)), add(scale(UP, 0.05), scale(right, side * 0.07)));
  const toLap = ramp(t, 5.9, 6.7);
  pose.handL = mix(hang(-1), lap(-1), toLap);
  pose.handR = mix(hang(1), lap(1), toLap);
  // Face: looks at the seat while sitting down, then up toward the window, and smiles a little.
  pose.gaze = [forward[0] + 0.25 * (pose.headTilt > 0 ? 1 : 0), Math.sin(pose.headTilt) * 1.3, forward[2] - 0.35 * relax];
  pose.face = { smile: 0.6 * relax, open: 0, eyes: 1 };
  return pose;
}

// ---- cameras -----------------------------------------------------------------------------------

const CAMERAS = {
  // Wide and frontal, drifting right and closing in on the chair and the window.
  landscape: [
    { t: 0, v: [-0.5, 1.5, 6.2, 0.3, 1.2, -1.2, 30] },
    { t: 5, v: [0.4, 1.5, 5.6, 0.6, 1.2, -1.2, 30] },
    { t: 10, v: [1.2, 1.45, 4.7, 1.0, 1.27, -1.2, 30] },
  ],
  // Starts on the doorway, then swings round behind the walker so the window ends up stacked
  // above the seated figure: a tall frame needs depth, not width.
  portrait: [
    { t: 0, v: [-1.2, 1.55, 6.5, -1.8, 1.15, -2.0, 38] },
    { t: 2.5, v: [-1.6, 1.55, 5.2, -1.3, 1.1, -1.0, 38] },
    { t: 5.2, v: [-2.3, 1.5, 3.2, 0.5, 1.1, -1.0, 38] },
    { t: 10, v: [-2.9, 1.5, 2.7, 1.2, 1.24, -1.65, 38] },
  ],
};

// ---- scene -------------------------------------------------------------------------------------

function drawRoom(d) {
  const look = d.look;
  const paper = look.paper;
  const colors = look.colors;

  // Back wall, with the doorway cut out: it hides whoever is still outside.
  const wall = (x0, x1, y0, y1) =>
    d.quad([x0, y0, BACK_Z], [x1, y0, BACK_Z], [x1, y1, BACK_Z], [x0, y1, BACK_Z], paper);
  wall(-30, DOOR.x0, 0, 12);
  wall(DOOR.x1, 30, 0, 12);
  wall(DOOR.x0, DOOR.x1, DOOR.h, 12);

  // Where the wall meets the floor, fading out to both sides.
  d.line([DOOR.x0, 0, BACK_Z], [-4.6, 0, BACK_Z], { taper: 1 });
  d.line([DOOR.x1, 0, BACK_Z], [4.7, 0, BACK_Z], { taper: 1 });

  // Doorway and the open door leaf.
  d.line([DOOR.x0, 0, BACK_Z], [DOOR.x0, DOOR.h, BACK_Z], { overshoot: true });
  d.line([DOOR.x1, 0, BACK_Z], [DOOR.x1, DOOR.h, BACK_Z], { overshoot: true });
  d.line([DOOR.x0, DOOR.h, BACK_Z], [DOOR.x1, DOOR.h, BACK_Z], { overshoot: true });
  const leafDir = [-0.42, 0, 0.91];
  const leafW = DOOR.x1 - DOOR.x0 - 0.04;
  const hinge = [DOOR.x0, 0, BACK_Z];
  const leaf = [hinge, addScaled(hinge, leafDir, leafW), add(addScaled(hinge, leafDir, leafW), [0, DOOR.h - 0.03, 0]), add(hinge, [0, DOOR.h - 0.03, 0])];
  d.quad(...leaf, colors.door || paper);
  d.outline(leaf);
  d.ball(add(addScaled(hinge, leafDir, leafW * 0.86), [0.07, 1.0, 0.03]), 0.035);

  // Window on the back wall.
  const { x0, x1, y0, y1 } = WINDOW;
  const z = BACK_Z;
  const xm = (x0 + x1) / 2;
  const ym = (y0 + y1) / 2;
  if (colors.window) {
    d.quad([x0, y0, z + 0.002], [x1, y0, z + 0.002], [x1, y1, z + 0.002], [x0, y1, z + 0.002], colors.window);
  }
  d.outline([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]);
  d.line([xm, y0, z], [xm, y1, z], { width: 0.8 });
  d.line([x0, ym, z], [x1, ym, z], { width: 0.8 });
  d.box({ at: [xm, y0 - 0.06, z + 0.06], size: [x1 - x0 + 0.2, 0.05, 0.12] });

  // Sunlight through the four panes onto the floor.
  if (colors.sun) {
    const land = (x, y) => [x + SUN[0] * y, 0.003, z + SUN[1] * y];
    const gap = 0.035;
    for (const [ax, bx] of [[x0, xm - gap], [xm + gap, x1]]) {
      for (const [ay, by] of [[y0, ym - gap], [ym + gap, y1]]) {
        d.quad(land(ax, ay), land(bx, ay), land(bx, by), land(ax, by), colors.sun);
      }
    }
  }
}

// Chair parts, shared by the drawing and the clipping audit.
const CHAIR = (() => {
  const [x, y, z] = SEAT;
  const h = SEAT_HALF;
  const legs = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) legs.push([[x + sx * (h - 0.02), y - 0.04, z + sz * (h - 0.02)], [x + sx * (h + 0.01), 0, z + sz * (h + 0.01)]]);
  const backX = x - h + 0.01;
  const topX = backX - 0.06;
  const posts = [-1, 1].map((sz) => [[backX, y, z + sz * (h - 0.02)], [topX, y + BACK_H, z + sz * (h - 0.02)]]);
  const topRail = [[topX, y + BACK_H, z - h + 0.02], [topX, y + BACK_H, z + h - 0.02]];
  const midRail = [[backX - 0.035, y + BACK_H * 0.55, z - h + 0.02], [backX - 0.035, y + BACK_H * 0.55, z + h - 0.02]];
  return { legs, posts, topRail, midRail };
})();

function drawChair(d) {
  const [x, y, z] = SEAT;
  d.box({ at: [x, y - 0.04, z], size: [SEAT_HALF * 2, 0.04, SEAT_HALF * 2], fill: d.look.colors.seat || d.look.paper });
  for (const [a, b] of [...CHAIR.legs, ...CHAIR.posts]) d.line(a, b);
  d.line(...CHAIR.topRail, { overshoot: true });
  d.line(...CHAIR.midRail, { width: 0.8 });
}

function drawFurnishings(d) {
  const faint = { alpha: 0.5, width: 0.65 };
  const colors = d.look.colors;
  const paper = d.look.paper;

  // Rug.
  const rug = [[-0.75, 0.002, -1.75], [2.6, 0.002, -1.9], [2.72, 0.002, -0.2], [-0.65, 0.002, -0.05]];
  if (colors.rug) d.quad(...rug, colors.rug);
  d.outline(rug, { width: 0.8 });

  // Round side table with a mug, and a lamp hanging over it.
  const table = [-0.55, 0, -1.45];
  d.tube(add(table, [0, 0.52, 0]), 0.27, add(table, [0, 0.55, 0]), 0.27, { fill: colors.table || paper });
  d.line(add(table, [0, 0.02, 0]), add(table, [0, 0.52, 0]));
  d.tube(add(table, [0, 0, 0]), 0.16, add(table, [0, 0.02, 0]), 0.16, { rings: [false, true] });
  const mug = add(table, [0.08, 0.55, 0.05]);
  d.tube(mug, 0.045, add(mug, [0, 0.1, 0]), 0.05, { caps: [true, false], fill: colors.mug || paper }, { width: 0.8 });
  d.line([table[0], 3.6, table[2]], [table[0], 2.12, table[2]], { width: 0.8 });
  d.tube([table[0], 2.12, table[2]], 0.04, [table[0], 1.88, table[2]], 0.25, { caps: [true, false], rings: [false, true], fill: colors.shade || paper });

  // Plant in the corner by the window.
  const pot = [3.35, 0, -1.55];
  d.tube(pot, 0.16, add(pot, [0, 0.34, 0]), 0.21, { caps: [true, true], fill: colors.pot || paper });
  const stem = add(pot, [0, 0.34, 0]);
  const leaves = [[-0.45, 0.95, 0.05], [0.4, 1.05, -0.1], [-0.12, 1.3, 0.12], [0.2, 0.7, 0.3], [-0.32, 0.55, -0.2], [0.08, 1.15, -0.25]];
  for (const tip of leaves) {
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const u = i / 8;
      // Rises first, then bends out and droops a little at the tip.
      pts.push([stem[0] + tip[0] * u * u, stem[1] + tip[1] * (1.6 * u - 0.6 * u * u), stem[2] + tip[2] * u * u]);
    }
    d.stroke(pts, { taper: 2, width: 0.9 });
  }

  // Picture on the back wall.
  const z = BACK_Z;
  const frame = [[-0.2, 1.5, z + 0.002], [0.6, 1.5, z + 0.002], [0.6, 2.08, z + 0.002], [-0.2, 2.08, z + 0.002]];
  if (colors.picture) d.quad(frame[0], frame[1], frame[2], frame[3], colors.picture);
  d.outline(frame);
  d.stroke([[-0.12, 1.63, z], [0.08, 1.86, z], [0.2, 1.72, z], [0.38, 1.94, z], [0.53, 1.63, z]], faint);
}

function drawShadows(d, joints) {
  const look = d.look;
  if (look.shadow === "none") return;
  const spots = [
    { c: [SEAT[0] - 0.06, 0, SEAT[2] + 0.14], rx: 0.4, rz: 0.2 },
    {
      c: [(joints.pelvis[0] + (joints.footL[0] + joints.footR[0]) / 2) / 2 - 0.07, 0, (joints.pelvis[2] + (joints.footL[2] + joints.footR[2]) / 2) / 2 + 0.12],
      rx: 0.34, rz: 0.15,
    },
  ];
  if (look.detail >= 1) {
    spots.push({ c: [-0.62, 0, -1.3], rx: 0.34, rz: 0.17 }, { c: [3.27, 0, -1.42], rx: 0.33, rz: 0.16 });
  }
  for (const s of spots) {
    if (look.shadow === "blob") d.groundEllipse(s.c, s.rx, s.rz, 0.12, look.tone);
    else d.groundHatch(s.c, s.rx, s.rz, 0.12, { angle: 0.75, spacing: 0.06 }, { alpha: 0.55, width: 0.55 });
  }
}

export default {
  id: "look-test",
  duration: 10,
  fps: 30,

  camera(aspect, t) {
    const [ex, ey, ez, tx, ty, tz, fov] = track(CAMERAS[aspect] || CAMERAS.landscape, t);
    return { eye: [ex, ey, ez], target: [tx, ty, tz], fov };
  },

  pose: figurePose,
  figure: () => fig,
  actors: [null],
  colliders,

  draw(d, t) {
    const joints = solvePose(fig, figurePose(t));
    // Fill order matters only for marks lying on the floor: light first, then shadows.
    drawRoom(d);
    drawShadows(d, joints);
    drawChair(d);
    if (d.look.detail >= 1) drawFurnishings(d);
    drawFigure(d, fig, joints);
  },
};

// Solid things the figure must never pass through (see ../audit.js).
export function colliders(look) {
  const bar = (name, [a, b], r = 0.012) => ({ name, type: "bar", a, b, r });
  const list = [
    { name: "chair seat", type: "box", center: [SEAT[0], SEAT[1] - 0.02, SEAT[2]], half: [SEAT_HALF, 0.02, SEAT_HALF] },
    ...CHAIR.legs.map((leg) => bar("chair leg", leg)),
    ...CHAIR.posts.map((post) => bar("chair back", post)),
    bar("chair back rail", CHAIR.topRail),
    bar("chair back rail", CHAIR.midRail),
    { name: "wall left of the door", type: "box", center: [(DOOR.x0 - 30) / 2, 3, BACK_Z - 0.05], half: [(DOOR.x0 + 30) / 2, 3, 0.05] },
    { name: "wall right of the door", type: "box", center: [(DOOR.x1 + 30) / 2, 3, BACK_Z - 0.05], half: [(30 - DOOR.x1) / 2, 3, 0.05] },
  ];
  if (look.detail >= 1) {
    list.push(
      { name: "side table", type: "box", center: [-0.55, 0.535, -1.45], half: [0.27, 0.015, 0.27] },
      bar("side table", [[-0.55, 0, -1.45], [-0.55, 0.52, -1.45]], 0.02),
      { name: "plant pot", type: "box", center: [3.35, 0.17, -1.55], half: [0.2, 0.17, 0.2] },
    );
  }
  return list;
}

export { fig, path };
