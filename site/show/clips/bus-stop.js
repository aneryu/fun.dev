// Casting scene: someone waits at a bus stop, the bus comes, slows as if to stop, and drives on.
// Every candidate plays it their own way; what they do about the bus is who they are.

import { add, clamp, normalize, scale, sub, track } from "../math.js";
import { drawFigure, facing, makeFigure, solvePose } from "../figure.js";
import { perform } from "../act.js";
import { CAST, drawCharacter, getCharacter, outfit } from "../cast.js";

const DURATION = 14;
const CURB_Z = 1.2;
const LANE_Z = 2.9;
const SPOT = [0.2, 0.55]; // where people wait
const FACE = [6, 4.5]; // they stand turned toward where the bus comes from
const SIGN = [1.0, 0.85];
const BENCH = { x: 2.35, z: -0.85, w: 0.42, d: 1.4, h: 0.42 }; // end-on to us, so sitters are in profile
const BUS = { length: 7.4, height: 2.5, width: 2.3, clearance: 0.38 };

// The bus slows as it nears the stop, then pulls away.
const BUS_KEYS = [
  { t: 6.0, v: [17] }, { t: 7.2, v: [7.2] }, { t: 7.6, v: [4.9] }, { t: 8.0, v: [1.2] }, { t: 8.4, v: [-5] }, { t: 8.95, v: [-17] },
];
const busX = (t) => track(BUS_KEYS, clamp(t, 6, 8.95))[0];
const bus = (t) => [busX(t), 1.6, LANE_Z];

const RIGHT = [9, 1.5, LANE_Z];
const LEFT = [-9, 1.5, LANE_Z];
const SKY = [3.5, 7, 5];
const WRIST = [SPOT[0] + 0.45, 1.0, SPOT[1] + 0.35];
const GROUND = [1.1, 0, 1.0];
const SIGN_BOARD = [SIGN[0], 1.3, SIGN[1]];

// ---- performances ----------------------------------------------------------------------------------
// Each: where they start (x), and their cues. The bus is on the same clock for everyone.

const ACTS = {
  hasty: {
    from: -5.2,
    cues: [
      { t: 0, do: "walk", to: SPOT },
      { t: 2.9, do: "turn", toward: FACE, dur: 0.3 },
      { t: 3.0, do: "habit" },
      { t: 3.3, do: "arm", side: "L", pose: "watch" }, { t: 3.3, do: "look", at: WRIST },
      { t: 4.0, do: "arm", pose: "hip" }, { t: 4.0, do: "look", at: RIGHT },
      { t: 4.7, do: "walk", to: [-0.9, 0.6] },
      { t: 5.6, do: "walk", to: SPOT },
      { t: 6.4, do: "turn", toward: FACE, dur: 0.3 },
      { t: 6.9, do: "look", at: bus }, { t: 6.9, do: "arm", side: "R", pose: "hail" }, { t: 6.9, do: "body", lean: 0.12 },
      { t: 8.3, do: "habit", on: 0 }, { t: 8.3, do: "arm", side: "R", pose: "chase" }, { t: 8.3, do: "arm", side: "L", pose: "swing" }, { t: 8.3, do: "body", lean: 0 },
      { t: 8.3, do: "walk", to: [-2.1, 0.8], speed: 4.0 },
      { t: 9.35, do: "hop", height: 0.1 }, { t: 9.8, do: "hop", height: 0.1 }, { t: 9.3, do: "arm", pose: "out" },
      { t: 10.3, do: "turn", toward: FACE, dur: 0.4 }, { t: 10.3, do: "arm", pose: "hip" }, { t: 10.4, do: "look", at: RIGHT },
      { t: 11.2, do: "arm", side: "L", pose: "watch" }, { t: 11.2, do: "look", at: [-2.3, 1.0, 1.2] },
      { t: 11.6, do: "habit" },
    ],
  },
  slow: {
    from: -3.6,
    cues: [
      { t: 0, do: "walk", to: SPOT },
      { t: 5.5, do: "turn", toward: FACE, dur: 1.0 },
      { t: 5.6, do: "habit" },
      { t: 5.9, do: "look", at: SKY, dur: 0.5 },
      { t: 9.1, do: "look", at: RIGHT, dur: 0.5 },
      { t: 10.1, do: "look", at: LEFT, dur: 0.6 }, { t: 10.2, do: "turn", toward: [-6, 3], dur: 1.0 },
      { t: 10.9, do: "arm", side: "R", pose: "wave", dur: 0.5 },
      { t: 12.1, do: "arm", side: "R", pose: "scratch", dur: 0.5 }, { t: 12.2, do: "look", at: null, dur: 0.5 },
    ],
  },
  cool: {
    from: -4.6,
    cues: [
      { t: 0, do: "arm", pose: "pocket", dur: 0.01 },
      { t: 0, do: "walk", to: SPOT },
      { t: 4.7, do: "turn", toward: FACE, dur: 0.7 },
      { t: 6.9, do: "look", at: bus },
      { t: 9.3, do: "look", at: null },
      { t: 9.8, do: "walk", to: [BENCH.x - 0.5, -0.4], via: [[1.5, 0.1]] },
      { t: 11.4, do: "sit", seat: [BENCH.x - 0.04, BENCH.h, -0.4], yaw: -Math.PI / 2, lean: -0.1 },
      { t: 11.9, do: "arm", pose: "lap" },
    ],
  },
  sunny: {
    from: -5.6,
    cues: [
      { t: 0, do: "walk", to: SPOT },
      { t: 4.1, do: "turn", toward: FACE },
      { t: 4.2, do: "habit" },
      { t: 4.6, do: "look", at: [-3, 2.2, 3] }, { t: 5.5, do: "look", at: RIGHT },
      { t: 6.8, do: "hop", height: 0.14 }, { t: 6.8, do: "arm", pose: "bigWave" }, { t: 6.8, do: "look", at: bus },
      { t: 7.35, do: "hop", height: 0.12 },
      { t: 8.35, do: "turn", toward: [-8, 2.5] },
      { t: 9.4, do: "arm", side: "L", pose: "swing" }, { t: 9.4, do: "arm", side: "R", pose: "wave" },
      { t: 10.0, do: "arm", pose: "out" }, { t: 10.0, do: "look", at: null }, { t: 10.0, do: "habit", on: 0 },
      { t: 10.6, do: "arm", pose: "swing" }, { t: 10.6, do: "walk", to: [7, 0.75] },
      { t: 11.2, do: "hop", height: 0.1 }, { t: 11.85, do: "hop", height: 0.1 }, { t: 12.5, do: "hop", height: 0.1 },
    ],
  },
  gloomy: {
    from: -3.2,
    cues: [
      { t: 0, do: "look", at: GROUND, dur: 0.01 },
      { t: 0, do: "arm", side: "L", pose: "carry", dur: 0.01 },
      { t: 0, do: "walk", to: SPOT },
      { t: 5.4, do: "turn", toward: FACE, dur: 0.8 },
      { t: 5.6, do: "habit" },
      { t: 6.9, do: "look", at: bus, dur: 0.4 }, { t: 6.9, do: "arm", side: "R", pose: "halfUp", dur: 0.6 },
      { t: 8.4, do: "arm", side: "R", pose: "swing", dur: 0.7 }, { t: 8.5, do: "body", lean: 0.2, dur: 0.7 }, { t: 8.6, do: "look", at: GROUND, dur: 0.5 },
      { t: 9.7, do: "habit", on: 0 }, { t: 9.7, do: "body", crouch: 0.5, dur: 0.75 },
      { t: 10.4, do: "arm", side: "R", pose: "knees", dur: 0.5 },
    ],
  },
  drama: {
    from: -5.4,
    cues: [
      { t: 0, do: "walk", to: SPOT },
      { t: 4.0, do: "turn", toward: FACE, dur: 0.4 },
      { t: 4.3, do: "arm", side: "L", pose: "hip" }, { t: 4.3, do: "arm", side: "R", pose: "brow" }, { t: 4.3, do: "look", at: RIGHT },
      { t: 4.4, do: "habit" },
      { t: 6.6, do: "habit", on: 0 }, { t: 6.6, do: "walk", to: [0.3, 0.98], keepFacing: true },
      { t: 6.9, do: "arm", side: "R", pose: "hail" }, { t: 6.9, do: "arm", side: "L", pose: "out" }, { t: 6.9, do: "body", lean: 0.2 }, { t: 6.9, do: "look", at: bus },
      { t: 8.3, do: "turn", toward: [-8, 2.6], dur: 0.3 }, { t: 8.3, do: "arm", pose: "reach" }, { t: 8.3, do: "body", lean: 0.3 },
      { t: 9.1, do: "body", kneel: 1, lean: -0.12 }, { t: 9.1, do: "arm", pose: "sky" }, { t: 9.2, do: "look", at: [-2, 8, 3] },
      { t: 10.7, do: "arm", pose: "swing", dur: 0.6 }, { t: 10.7, do: "body", lean: 0.4, dur: 0.7 }, { t: 10.8, do: "look", at: [-0.6, 0, 1.2] },
    ],
  },
  exact: {
    from: -5.0,
    cues: [
      { t: 0, do: "walk", to: [0.5, 0.6] },
      { t: 4.1, do: "turn", toward: FACE, dur: 0.25 },
      { t: 4.5, do: "arm", side: "L", pose: "watch" }, { t: 4.5, do: "look", at: [0.95, 1.0, 0.95] },
      { t: 5.3, do: "arm", side: "L", pose: "swing" }, { t: 5.3, do: "look", at: RIGHT },
      { t: 6.1, do: "arm", side: "L", pose: "watch" }, { t: 6.1, do: "look", at: [0.95, 1.0, 0.95] },
      { t: 6.75, do: "arm", side: "L", pose: "swing" }, { t: 6.75, do: "look", at: bus },
      { t: 6.95, do: "arm", side: "R", pose: "up" },
      { t: 8.4, do: "arm", side: "R", pose: "swing", dur: 0.25 },
      { t: 8.9, do: "arm", side: "L", pose: "watch" }, { t: 8.9, do: "look", at: [0.95, 1.0, 0.95] },
      { t: 9.7, do: "arm", side: "L", pose: "swing" }, { t: 9.7, do: "arm", side: "R", pose: { world: SIGN_BOARD, reach: 0.7, pole: [0.2, -1, 0] } }, { t: 9.7, do: "look", at: SIGN_BOARD },
      { t: 10.6, do: "arm", pose: "hip" }, { t: 10.6, do: "look", at: LEFT },
      { t: 11.3, do: "habit" },
    ],
  },
  timid: {
    from: -5.2,
    cues: [
      { t: 0, do: "arm", pose: "chest", dur: 0.01 },
      { t: 0, do: "walk", to: [0.45, 0.2] },
      { t: 4.1, do: "turn", toward: FACE },
      { t: 4.2, do: "habit" },
      { t: 6.8, do: "habit", on: 0 }, { t: 6.8, do: "look", at: bus },
      { t: 6.85, do: "arm", side: "R", pose: "halfUp", dur: 0.25 }, { t: 7.15, do: "arm", side: "R", pose: "chest", dur: 0.2 }, { t: 7.4, do: "arm", side: "R", pose: "halfUp", dur: 0.2 },
      { t: 7.7, do: "hop", height: 0.22 }, { t: 7.7, do: "arm", pose: "onHead", dur: 0.2 },
      { t: 7.8, do: "walk", to: [1.04, 0.2], keepFacing: true, speed: 2.2 },
      { t: 8.1, do: "body", crouch: 0.3, lean: 0.2, dur: 0.3 },
      { t: 9.5, do: "look", at: LEFT },
      { t: 10.9, do: "arm", pose: "chest", dur: 0.6 }, { t: 10.9, do: "body", crouch: 0.2, lean: 0.12, dur: 0.9 },
    ],
  },
};

const stages = new Map();
function stageFor({ actor, body = "mixed" } = {}) {
  const character = getCharacter(actor);
  const key = `${character.id}:${body}`;
  if (!stages.has(key)) {
    const act = ACTS[character.id];
    const wear = outfit(character, body);
    const fig = makeFigure(wear.build);
    const performance = perform(fig, character, act.cues, { start: [act.from, 0.5], yaw: Math.PI / 2, duration: DURATION });
    stages.set(key, { character, fig, performance, body: wear.body });
  }
  return stages.get(key);
}

// ---- scene -----------------------------------------------------------------------------------------

function drawStreet(d) {
  const look = d.look;
  const colors = look.colors;
  const faint = { alpha: 0.4, width: 0.6 };

  // Road, and the kerb between it and the pavement.
  if (colors.road) d.quad([-40, 0.001, CURB_Z], [40, 0.001, CURB_Z], [40, 0.001, 40], [-40, 0.001, 40], colors.road);
  d.line([-9.5, 0, CURB_Z], [9.5, 0, CURB_Z], { taper: 1 });
  d.line([-7.5, 0, -1.5], [7.5, 0, -1.5], { taper: 1, ...faint });

  // Far away: a few buildings, drawn lightly.
  for (const [x, w, h] of [[-5.6, 2.2, 3.4], [-2.9, 1.6, 2.4], [2.2, 2.6, 3.0], [5.4, 1.8, 4.1]]) {
    const z = -7;
    d.stroke([[x - w / 2, 0, z], [x - w / 2, h, z], [x + w / 2, h, z], [x + w / 2, 0, z]], faint);
  }

  // Tree.
  const tree = [-3.5, 0, -2.0];
  d.line(tree, add(tree, [0, 1.7, 0]), { width: 1.1 });
  d.ball(add(tree, [0, 2.35, 0]), 0.8, { fill: colors.crown || look.paper });

  // Street lamp.
  const lamp = [3.6, 0, -1.1];
  d.stroke([lamp, add(lamp, [0, 3.2, 0]), add(lamp, [-0.5, 3.35, 0])], { width: 0.9 });
  d.tube(add(lamp, [-0.5, 3.35, 0]), 0.03, add(lamp, [-0.5, 3.22, 0]), 0.12, { fill: colors.shade || look.paper, caps: [true, false], rings: [false, true] }, { width: 0.8 });

  // Bench.
  d.box({ at: [BENCH.x, BENCH.h - 0.06, BENCH.z], size: [BENCH.w, 0.06, BENCH.d], fill: colors.bench || look.paper });
  for (const side of [-1, 1]) d.box({ at: [BENCH.x, 0, BENCH.z + side * (BENCH.d / 2 - 0.15)], size: [BENCH.w - 0.08, BENCH.h - 0.06, 0.06] }, { width: 0.8 });

  // Bus stop sign with its timetable.
  d.line([SIGN[0], 0, SIGN[1]], [SIGN[0], 2.05, SIGN[1]]);
  d.tube([SIGN[0], 2.28, SIGN[1] - 0.02], 0.24, [SIGN[0], 2.28, SIGN[1] + 0.02], 0.24, { fill: colors.sign || look.paper });
  d.box({ at: [SIGN[0], 1.1, SIGN[1] + 0.02], size: [0.3, 0.42, 0.03], fill: colors.board || look.paper }, { width: 0.8 });
  for (const y of [1.2, 1.28, 1.36, 1.44]) d.line([SIGN[0] - 0.1, y, SIGN[1] + 0.04], [SIGN[0] + 0.1, y, SIGN[1] + 0.04], faint);
}

function drawBus(d, t) {
  if (t < 6 || t > 8.95) return;
  const look = d.look;
  const colors = look.colors;
  const x = busX(t);
  const { length, height, width, clearance } = BUS;
  const near = LANE_Z + width / 2;
  d.box({ at: [x, clearance, LANE_Z], size: [length, height, width], fill: colors.bus || look.paper }, { width: 1.1 });
  // Windows along the side facing us, a door, and the windscreen at the front (it drives toward -x).
  const glass = colors.glass || look.paper;
  const pane = (x0, x1, y0, y1) => {
    const pts = [[x + x0, y0, near + 0.004], [x + x1, y0, near + 0.004], [x + x1, y1, near + 0.004], [x + x0, y1, near + 0.004]];
    d.quad(...pts, glass);
    d.outline(pts, { width: 0.8 });
  };
  for (let i = 0; i < 5; i++) pane(-2.3 + i * 1.15, -2.3 + i * 1.15 + 0.95, 1.55, 2.5);
  pane(-3.35, -2.6, 0.62, 2.5);
  const front = x - length / 2 - 0.004;
  const screen = [[front, 1.45, LANE_Z - 0.95], [front, 1.45, LANE_Z + 0.95], [front, 2.55, LANE_Z + 0.95], [front, 2.55, LANE_Z - 0.95]];
  d.quad(...screen, glass);
  d.outline(screen, { width: 0.8 });
  d.line([x - length / 2, 1.2, near + 0.004], [x + length / 2, 1.2, near + 0.004], { width: 0.8 });
  for (const wx of [-2.35, 2.2]) {
    d.tube([x + wx, 0.44, near - 0.3], 0.44, [x + wx, 0.44, near + 0.03], 0.44, { fill: look.ink });
    d.ball([x + wx, 0.44, near + 0.05], 0.2, { fill: look.paper }, { width: 0.7 });
  }
  if (look.shadow === "blob") d.groundEllipse([x, 0, LANE_Z + 0.5], length / 2 + 0.2, 1.1, 0, look.tone === colors.road ? scale(look.tone, 0.93) : look.tone, 0.003);
}

function drawShadows(d, joints) {
  const look = d.look;
  if (look.shadow === "none") return;
  const lifted = Math.min(joints.footL[1], joints.footR[1]);
  const k = clamp(1 - lifted * 2.5, 0.4, 1);
  const spots = [
    { c: [(joints.pelvis[0] + (joints.footL[0] + joints.footR[0]) / 2) / 2 - 0.06, 0, (joints.pelvis[2] + (joints.footL[2] + joints.footR[2]) / 2) / 2 + 0.1], rx: 0.34 * k, rz: 0.14 * k },
    { c: [BENCH.x - 0.05, 0, BENCH.z + 0.1], rx: BENCH.w / 2 + 0.12, rz: BENCH.d / 2 + 0.05 },
    { c: [-3.6, 0, -1.85], rx: 0.85, rz: 0.3 },
    { c: [SIGN[0] - 0.05, 0, SIGN[1] + 0.05], rx: 0.16, rz: 0.07 },
  ];
  for (const s of spots) {
    if (look.shadow === "blob") d.groundEllipse(s.c, s.rx, s.rz, 0.1, look.tone);
    else d.groundHatch(s.c, s.rx, s.rz, 0.1, { angle: 0.75, spacing: 0.06 }, { alpha: 0.55, width: 0.55 });
  }
}

// A gust as the bus goes by: hair and scarves get pulled along after it.
function wind(t) {
  const u = (t - 7.75) / 1.5;
  if (u <= 0 || u >= 1) return [0, 0, 0];
  return [-1.6 * Math.sin(Math.PI * u) ** 2, 0.15 * Math.sin(Math.PI * u), 0];
}

export default {
  id: "bus-stop",
  duration: DURATION,
  fps: 30,
  actors: CAST.map((c) => c.id),

  camera(aspect, t, options = {}) {
    if (aspect === "portrait") {
      // A tall frame cannot hold the whole street, so it stays with the actor.
      const { performance } = stageFor(options);
      let x = 0;
      for (let i = -4; i <= 4; i++) x += performance.rootAt(t + i * 0.15)[0] / 9;
      const cx = clamp(x, -2.2, 1.6) * 0.85 + 0.15;
      return { eye: [cx + 0.5, 1.55, 10.6], target: [cx, 1.2, 0.3], fov: 21 };
    }
    const [ex, ey, ez, tx, ty, tz, fov] = track([
      { t: 0, v: [0.7, 1.6, 10.6, -0.2, 1.2, 0.2, 20] },
      { t: 6.5, v: [0.3, 1.6, 10.4, -0.1, 1.2, 0.2, 20] },
      { t: 14, v: [-0.2, 1.55, 10.0, -0.3, 1.2, 0.2, 20] },
    ], t);
    return { eye: [ex, ey, ez], target: [tx, ty, tz], fov };
  },

  figure: (options) => stageFor(options).fig,
  outfit: (options) => stageFor(options).body,
  pose: (t, options) => stageFor(options).performance.pose(t),

  colliders(look, t) {
    const x = busX(t);
    const list = [
      { name: "bench", type: "box", center: [BENCH.x, BENCH.h / 2, BENCH.z], half: [BENCH.w / 2, BENCH.h / 2, BENCH.d / 2] },
      { name: "sign pole", type: "bar", a: [SIGN[0], 0, SIGN[1]], b: [SIGN[0], 2.05, SIGN[1]], r: 0.02 },
      { name: "timetable", type: "box", center: [SIGN[0], 1.31, SIGN[1] + 0.02], half: [0.15, 0.21, 0.015] },
      { name: "tree", type: "bar", a: [-3.5, 0, -2], b: [-3.5, 1.7, -2], r: 0.04 },
      { name: "street lamp", type: "bar", a: [3.6, 0, -1.1], b: [3.6, 3.2, -1.1], r: 0.03 },
    ];
    if (t >= 6 && t <= 8.95) {
      list.push({ name: "bus", type: "box", center: [x, BUS.clearance + BUS.height / 2, LANE_Z], half: [BUS.length / 2, BUS.height / 2, BUS.width / 2] });
    }
    return list;
  },

  draw(d, t, options = {}) {
    const { character, fig, performance, body } = stageFor(options);
    drawStreet(d);
    const joints = drawCharacter(d, fig, character, performance, t, { solvePose, drawFigure, facing }, wind(t), body);
    drawShadows(d, joints);
    drawBus(d, t);
  },
};
