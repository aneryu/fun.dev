// "How to hang a picture": the pilot of the how-to series. Three steps on screen, ticked off one
// by one whatever happens. Yellow skips a step (measures, then forgets to mark the spot). Blue
// does his part grudgingly and then drops it (holds the ladder with one hand, lets go the moment
// nobody is looking) and bosses from below instead. Either alone would do no harm; together they
// end with Blue hung on the wall and Yellow wearing the frame. Both are busy in every step.
//
// The piece is cut into four shots; each has its own little performance for the two of them.

import { add, clamp, mix, ramp, sub, track } from "../math.js";
import { mapJoints } from "../figure.js";
import { drawJoints, duo, enlist } from "../cast.js";
import { fitCamera, shake } from "../camera.js";
import { flash, howtoOverlay } from "../captions.js";

const DURATION = 15.7;
const CUTS = [5.6, 8.6, 12.2]; // the last cut falls on the instant they collide
const IMPACT = 12.18;
const WALL = -1.0;
const PLATFORM = 0.82; // how high the top of the stepladder is
const LADDER = [0, 0, -0.56];
const PIVOT = [LADDER[0] + 0.24, 0, LADDER[2]]; // the foot it tips over on
const TABLE = [-1.95, 0, -0.7];
const PENCIL = [TABLE[0] - 0.12, 0.66, TABLE[2] + 0.08];
const HAMMER = [TABLE[0] + 0.14, 0.66, TABLE[2]];
const BLUE_WALL = [1.2, -0.42]; // beside Yellow at the wall, holding the picture up
const BLUE_SPOT = [0.86, -0.4]; // by the ladder
const RAIL = [PIVOT[0] - 0.05, 0.72, LADDER[2] + 0.06]; // where a hand goes to steady it
const PICTURE = { w: 0.52, h: 0.42 };
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const BROWN = hex("#7A5A36");
const TINT = [1, 0.97, 0.84];

const SCRIPT = {
  title: { zh: "挂一幅画", en: "hang a picture" },
  titleUntil: 1.6,
  steps: [
    { at: 1.6, tick: 5.15, text: { zh: "量好位置，做记号", en: "Measure. Mark the spot." } },
    { at: 5.6, tick: 8.1, text: { zh: "请同伴扶稳梯子", en: "Have a friend hold the ladder." } },
    { at: 8.6, tick: 12.55, text: { zh: "钉钉子", en: "Drive the nail." } },
  ],
  done: 13.3,
};

// Turn about a point, in the plane facing the camera (clockwise is toward +x).
const turn = (pivot, angle) => (p) => {
  const dx = p[0] - pivot[0];
  const dy = p[1] - pivot[1];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [pivot[0] + dx * c + dy * s, pivot[1] - dx * s + dy * c, p[2]];
};
const lift = (h) => (p) => [p[0], p[1] + h, p[2]];

// How far the ladder has tipped, and how far Yellow is leaning out along it (shot 3, local time).
function tilt(u) {
  if (u < 3.3) {
    const wobble = u > 2.7 ? 0.035 * Math.sin((u - 2.7) * 17) : 0;
    return track([{ t: 0, v: [0] }, { t: 1.5, v: [0] }, { t: 2.0, v: [0.045] }, { t: 2.8, v: [0.11] }, { t: 3.3, v: [0.14] }], u)[0] + wobble;
  }
  return Math.min(0.14 + 1.25 * ((u - 3.3) / 0.85) ** 2, 1.42);
}
const reach = (u) => track([{ t: 0, v: [0] }, { t: 1.1, v: [0.02] }, { t: 1.5, v: [0.14] }, { t: 2.2, v: [0.2] }, { t: 2.8, v: [0.4] }, { t: 3.3, v: [0.44] }], Math.min(u, 3.3))[0];

// ---- the cast, per build ----------------------------------------------------------------------------------

const companies = new Map();
function company(shape = "same") {
  if (companies.has(shape)) return companies.get(shape);
  const who = duo(shape);
  const c = { shots: [] };
  companies.set(shape, c);
  const onLadder = (cues) => enlist(who.yellow, cues, { start: [LADDER[0], LADDER[2]], yaw: Math.PI, duration: 6 });
  // On the ladder Yellow is solved standing on the ground, then lifted; things he points at are
  // given where they really are and brought down to match.
  const low = (p) => [p[0], p[1] - PLATFORM, p[2]];
  const yellowHead = (shot, extra = () => (p) => p) => (u) => extra(u)(lift(PLATFORM)(c.shots[shot].yellow.spot(u)));
  const blueHead = (shot) => (u) => c.shots[shot].blue.spot(u);

  // Shot 1: Blue holds the picture up to the wall while Yellow measures. Yellow nods, goes for
  // the pencil, and comes back with the hammer instead. Blue puts the picture down and sees it all.
  const upAt = (dx) => [BLUE_WALL[0] + dx, 1.62, WALL + 0.12];
  c.shots.push({
    yellow: enlist(who.yellow, [
      { t: -1, do: "look", at: [0.1, 1.5, WALL], dur: 0.01 },
      { t: 1.7, do: "arm", pose: "span", dur: 0.3 }, { t: 1.7, do: "face", smile: 0.3, brow: 0.5 },
      { t: 2.3, do: "look", at: upAt(0), dur: 0.15 },
      { t: 2.5, do: "body", lean: 0.1, dur: 0.15 }, { t: 2.7, do: "body", lean: 0, dur: 0.15 }, { t: 2.7, do: "face", smile: 0.9 },
      { t: 2.9, do: "arm", pose: "swing" }, { t: 2.9, do: "look", at: PENCIL },
      { t: 3.0, do: "walk", to: [TABLE[0] + 0.62, -0.5] },
      { t: 3.75, do: "arm", side: "L", pose: { world: PENCIL, reach: 0.9 }, dur: 0.25 },
      { t: 4.0, do: "look", at: HAMMER, dur: 0.12 }, { t: 4.0, do: "face", eyes: 1.6, smile: 1, brow: 1 },
      { t: 4.12, do: "arm", side: "L", pose: { world: HAMMER, reach: 0.97 }, dur: 0.2 },
      { t: 4.45, do: "arm", side: "L", pose: "up" }, { t: 4.5, do: "turn", toward: [BLUE_WALL[0], 2], dur: 0.3 },
      { t: 4.55, do: "look", at: (t) => c.shots[0].blue.spot(t) }, { t: 4.9, do: "hop", height: 0.08 },
    ], { start: [0.1, -0.6], yaw: Math.PI, duration: CUTS[0] + 0.1 }),
    blue: enlist(who.blue, [
      // Picture held at his chest, then up against the wall, with a sigh.
      { t: -1, do: "arm", pose: "chest", dur: 0.01 }, { t: -1, do: "look", at: (t) => c.shots[0].yellow.spot(t), dur: 0.01 },
      { t: 1.75, do: "arm", side: "R", pose: { world: upAt(PICTURE.w / 2), reach: 0.96 }, dur: 0.5 }, { t: 1.75, do: "arm", side: "L", pose: { world: upAt(-PICTURE.w / 2), reach: 0.96 }, dur: 0.5 },
      { t: 1.8, do: "look", at: upAt(0) }, { t: 2.3, do: "look", at: (t) => c.shots[0].yellow.spot(t) }, { t: 2.3, do: "face", eyes: 0.5 },
      // Down it goes, against the wall.
      { t: 2.95, do: "arm", pose: "down", dur: 0.45 }, { t: 2.95, do: "body", crouch: 0.3, lean: 0.25, dur: 0.45 }, { t: 2.95, do: "look", at: [BLUE_WALL[0], 0.2, WALL] },
      { t: 3.55, do: "body", crouch: 0, lean: 0, dur: 0.35 }, { t: 3.6, do: "arm", pose: "swing", dur: 0.2 },
      { t: 3.8, do: "turn", to: 0.35, dur: 0.4 }, { t: 3.85, do: "look", at: (t) => c.shots[0].yellow.spot(t) }, { t: 4.1, do: "arm", pose: "cross" },
      { t: 4.7, do: "look", at: PENCIL, dur: 0.25 }, { t: 5.0, do: "face", eyes: 0.5 }, { t: 5.2, do: "look", at: [4, 1.4, 3], dur: 0.3 },
    ], { start: BLUE_WALL, yaw: Math.PI, duration: CUTS[0] + 0.1 }),
    release: 3.5, // when Blue lets go of the picture
  });

  // Shot 2: Yellow is up the ladder. Blue is holding it: one hand, looking elsewhere. The moment
  // Yellow turns to the wall, he lets go and folds his arms.
  c.shots.push({
    yellow: onLadder([
      { t: -1, do: "arm", side: "L", pose: "hang", dur: 0.01 },
      { t: 0.15, do: "look", at: (u) => low(blueHead(1)(u)), dur: 0.2 },
      { t: 0.45, do: "arm", side: "R", pose: "up" }, { t: 0.45, do: "face", smile: 1 },
      { t: 1.15, do: "arm", side: "R", pose: "swing" }, { t: 1.15, do: "look", at: low([0.1, 1.95, WALL]) }, { t: 1.3, do: "face", smile: 0.6, brow: 0.3 },
    ]),
    blue: enlist(who.blue, [
      { t: -1, do: "arm", side: "R", pose: { world: RAIL, reach: 0.95 }, dur: 0.01 }, { t: -1, do: "arm", side: "L", pose: "hip", dur: 0.01 },
      { t: -1, do: "look", at: [4, 1.2, 3], dur: 0.01 }, { t: -1, do: "face", eyes: 0.5 },
      { t: 0.5, do: "look", at: yellowHead(1), dur: 0.2 }, { t: 0.9, do: "look", at: [4, 1.2, 3], dur: 0.25 },
      // Is he looking? He is not.
      { t: 1.45, do: "look", at: yellowHead(1), dur: 0.15 },
      { t: 1.8, do: "arm", pose: "cross", dur: 0.3 }, { t: 1.8, do: "turn", to: 1.0, dur: 0.45 }, { t: 1.9, do: "look", at: [5, 1.3, 2.5], dur: 0.25 },
    ], { start: BLUE_SPOT, yaw: 0.1, duration: 4 }),
  });

  // Shot 3: where was the spot? Blue knows better: further right. Further. Too far.
  const going = (u) => turn(PIVOT, tilt(u));
  const thatWay = { at: [0.2, 0.28, 0.92], pole: [0.3, -1, 0], wave: { amp: [0, 0.05, 0.06], freq: 3 } };
  c.shots.push({
    yellow: onLadder([
      { t: -1, do: "arm", side: "L", pose: "up", dur: 0.01 }, { t: -1, do: "face", smile: 0, brow: 0.5 },
      { t: -1, do: "arm", side: "R", pose: { world: (u) => low([0.18 + 2.4 * reach(u), 1.95, WALL + 0.2]), reach: 0.92 }, dur: 0.01 },
      { t: 0, do: "look", at: (u) => low([0.2 + 2.6 * reach(u), 1.95, WALL]), dur: 0.2 },
      { t: 0.75, do: "look", at: (u) => low(blueHead(2)(u)), dur: 0.15 }, { t: 1.2, do: "look", at: (u) => low([0.2 + 2.6 * reach(u), 1.95, WALL]), dur: 0.15 },
      { t: 2.1, do: "face", eyes: 1.3 },
      { t: 3.3, do: "arm", pose: "out", dur: 0.12 }, { t: 3.3, do: "face", open: 1, eyes: 1.7, brow: 1 }, { t: 3.3, do: "look", at: null },
    ]),
    blue: enlist(who.blue, [
      { t: -1, do: "arm", pose: "cross", dur: 0.01 }, { t: -1, do: "look", at: [5, 1.3, 2.5], dur: 0.01 }, { t: -1, do: "face", eyes: 0.5 },
      { t: 0.6, do: "look", at: yellowHead(2, going), dur: 0.15 }, { t: 0.6, do: "face", eyes: 1 },
      // No, not there. Over there.
      { t: 0.85, do: "arm", side: "R", pose: thatWay, dur: 0.25 }, { t: 0.85, do: "face", open: 0.5 },
      { t: 1.6, do: "arm", side: "R", pose: "cross", dur: 0.3 }, { t: 1.6, do: "face", open: 0, eyes: 0.5 },
      { t: 2.0, do: "arm", side: "R", pose: thatWay, dur: 0.2 }, { t: 2.0, do: "face", open: 0.7, eyes: 1, brow: -1 }, { t: 2.0, do: "body", lean: 0.12, dur: 0.2 },
      { t: 3.0, do: "face", eyes: 1.5, open: 0.3, brow: 0.7 }, { t: 3.0, do: "arm", side: "R", pose: "halfUp", dur: 0.2 }, { t: 3.0, do: "body", lean: 0, dur: 0.2 },
      { t: 3.4, do: "arm", pose: "out", dur: 0.12 }, { t: 3.4, do: "face", open: 1, eyes: 1.7, brow: 1 }, { t: 3.4, do: "body", lean: -0.2, dur: 0.15 },
    ], { start: BLUE_SPOT, yaw: 1.0, duration: 5.5 }),
  });

  // Shot 4: the result. Blue hangs on the wall where the picture should be; Yellow wears the frame.
  c.shots.push({
    yellow: enlist(who.yellow, [
      { t: -3, do: "sit", seat: [0.05, -0.02, -0.2], yaw: 0.3, lean: -0.05 }, { t: -3, do: "arm", pose: "lap", dur: 0.01 },
      { t: -1, do: "face", eyes: 0, open: 0.25, smile: 0, brow: 0.4 },
      { t: 1.0, do: "face", eyes: 1.1, open: 0 }, { t: 1.0, do: "look", at: (u) => add(c.shots[3].blue.spot(u), [0, 0.42, 0]) },
      { t: 1.5, do: "face", smile: 1, brow: 0.3 }, { t: 1.5, do: "arm", side: "R", pose: "up" },
    ], { start: [0.05, -0.2], yaw: 0.3, duration: 5 }),
    blue: enlist(who.blue, [
      { t: -1, do: "arm", pose: "cross", dur: 0.01 }, { t: -1, do: "face", eyes: 0.5, smile: -1, brow: -1 },
      { t: 1.8, do: "look", at: [0.1, -0.3, 0.2], dur: 0.4 },
    ], { start: [1.32, WALL + 0.16], yaw: 0, duration: 5 }),
    // Blue as he actually is: off the ground, swinging a little from the nail.
    hung(u) {
      const blue = c.shots[3].blue;
      const raised = mapJoints(blue.joints(u), lift(0.42));
      const hook = add(raised.chest, [0, 0.2, 0]);
      const hanging = mapJoints(raised, turn(hook, 0.13 * Math.exp(-u * 1.5) * Math.cos(u * 7.5)));
      for (const side of ["L", "R"]) hanging[`toe${side}`] = add(hanging[`foot${side}`], [0, -blue.fig.foot * 0.75, blue.fig.foot * 0.6]);
      return hanging;
    },
  });
  return c;
}

const shotAt = (t) => (t < CUTS[0] ? 0 : t < CUTS[1] ? 1 : t < CUTS[2] ? 2 : 3);
const localTime = (t) => (t < CUTS[0] ? t : t - CUTS[shotAt(t) - 1]);

// ---- props -----------------------------------------------------------------------------------------------

function drawRoom(d) {
  const look = d.look;
  d.quad([-30, 0, WALL], [30, 0, WALL], [30, 12, WALL], [-30, 12, WALL], look.paper);
  d.line([-4.6, 0, WALL], [4.8, 0, WALL], { taper: 1 });
  // A little table with the pencil on it.
  d.tube(add(TABLE, [0, 0.62, 0]), 0.32, add(TABLE, [0, 0.65, 0]), 0.32, { fill: TINT });
  d.line(add(TABLE, [0, 0.02, 0]), add(TABLE, [0, 0.62, 0]));
  d.tube(TABLE, 0.18, add(TABLE, [0, 0.02, 0]), 0.18, { rings: [false, true] });
  d.stroke([add(PENCIL, [-0.09, 0, 0.03]), add(PENCIL, [0.09, 0, -0.03])], { width: 0.9, color: hex("#F28C28") });
  if (look.shadow === "blob") d.groundEllipse([TABLE[0] - 0.05, 0, TABLE[2] + 0.12], 0.4, 0.17, 0, look.tone);
}

function drawPicture(d, corners) {
  d.quad(...corners, TINT);
  d.outline(corners, { width: 1.1 });
  const at = (u, v) => mix(mix(corners[0], corners[1], u), mix(corners[3], corners[2], u), v);
  d.stroke([at(0.12, 0.25), at(0.36, 0.62), at(0.5, 0.4), at(0.7, 0.75), at(0.88, 0.25)], { width: 0.7, alpha: 0.6 });
}

// The picture where it waits, leaning against the wall.
const leaning = (x) => [[x - PICTURE.w / 2, 0, WALL + 0.2], [x + PICTURE.w / 2, 0, WALL + 0.2], [x + PICTURE.w / 2, PICTURE.h, WALL + 0.04], [x - PICTURE.w / 2, PICTURE.h, WALL + 0.04]];

function drawHammer(d, grip, head) {
  d.line(grip, head, { width: 0.9, color: BROWN });
  d.box({ at: [head[0], head[1] - 0.03, head[2]], size: [0.16, 0.07, 0.07], fill: [0.45, 0.44, 0.4] }, { width: 0.7 });
}

function drawLadder(d, map) {
  const [x, , z] = LADDER;
  const p = (dx, y, dz) => map([x + dx, y, z + dz]);
  const o = { width: 0.95 };
  for (const side of [-1, 1]) {
    d.line(p(side * 0.24, 0, 0.2), p(side * 0.17, PLATFORM, 0.02), o);
    d.line(p(side * 0.24, 0, -0.26), p(side * 0.17, PLATFORM, -0.05), o);
  }
  for (const y of [0.28, 0.56, 0.82]) {
    const k = y / PLATFORM;
    d.line(p(-(0.24 - 0.07 * k), y, 0.2 - 0.18 * k), p(0.24 - 0.07 * k, y, 0.2 - 0.18 * k), { width: 0.8 });
  }
  const top = [p(-0.2, PLATFORM, 0.1), p(0.2, PLATFORM, 0.1), p(0.2, PLATFORM, -0.12), p(-0.2, PLATFORM, -0.12)];
  d.quad(...top, BROWN);
  d.outline(top, { width: 0.8 });
}

// ---- framing ---------------------------------------------------------------------------------------------

const BOXES = {
  landscape: [
    [{ t: 0, v: [-2.7, 2.3, -0.1, 2.6] }, { t: 5.6, v: [-2.9, 2.1, -0.1, 2.6] }],
    [{ t: 0, v: [-1.4, 2.5, -0.1, 3.25] }, { t: 3, v: [-1.3, 2.5, -0.1, 3.25] }],
    [{ t: 0, v: [-1.3, 2.5, -0.1, 3.25] }, { t: 4, v: [-1.0, 2.7, -0.1, 3.25] }],
    [{ t: 0, v: [-1.1, 2.5, -0.1, 2.8] }, { t: 3.5, v: [-0.9, 2.4, -0.1, 2.7] }],
  ],
  // Tall frames leave room at the top for the steps.
  portrait: [
    [{ t: 0, v: [-0.9, 1.9, -0.1, 3.3] }, { t: 2.6, v: [-0.9, 1.9, -0.1, 3.3] }, { t: 3.7, v: [-2.5, 0.5, -0.1, 3.3] }, { t: 5.6, v: [-2.3, 0.9, -0.1, 3.3] }],
    [{ t: 0, v: [-0.7, 1.9, -0.1, 3.7] }, { t: 3, v: [-0.6, 1.9, -0.1, 3.7] }],
    [{ t: 0, v: [-0.6, 1.9, -0.1, 3.7] }, { t: 4, v: [-0.4, 2.1, -0.1, 3.7] }],
    [{ t: 0, v: [-0.6, 2.0, -0.1, 3.3] }, { t: 3.5, v: [-0.5, 1.9, -0.1, 3.2] }],
  ],
};

export default {
  id: "howto-picture",
  duration: DURATION,
  fps: 30,
  actors: ["yellow", "blue"],
  cuts: CUTS,

  camera(aspect, t, options, ratio) {
    const shot = shotAt(t);
    const camera = fitCamera(ratio, track((BOXES[aspect] || BOXES.landscape)[shot], localTime(t)), { z: -0.5, side: 0.35, raise: 0.2 });
    return shake(camera, t, IMPACT, 0.13, 0.7);
  },

  figure: ({ actor, duo: shape } = {}) => company(shape).shots[0][actor].fig,
  outfit: ({ actor, duo: shape } = {}) => company(shape).shots[0][actor].body,
  pose: (t, { actor, duo: shape } = {}) => company(shape).shots[shotAt(t)][actor].pose(localTime(t)),
  colliders: () => [{ name: "wall", type: "box", center: [0, 3, WALL - 0.05], half: [30, 3, 0.05] }],

  overlay(ctx, W, H, t, options = {}) {
    howtoOverlay(ctx, W, H, t, { ...SCRIPT, lang: options.lang });
    flash(ctx, W, H, t, IMPACT, 0.12);
  },

  draw(d, t, { duo: shape } = {}) {
    const shot = shotAt(t);
    const u = localTime(t);
    const { yellow, blue, hung } = company(shape).shots[shot];
    drawRoom(d);
    const shadow = (x, z, rx = 0.3) => { if (d.look.shadow === "blob") d.groundEllipse([x, 0, z], rx, rx * 0.38, 0, d.look.tone); };

    if (shot === 0) {
      // The ladder still folded against the wall, the picture waiting, the hammer on the table.
      for (const dx of [0, 0.34]) d.line([-1.25 + dx, 0, WALL + 0.34], [-1.25 + dx, 1.55, WALL + 0.03], { width: 0.95 });
      for (const y of [0.3, 0.6, 0.9, 1.2]) d.line([-1.25, y, WALL + 0.34 - 0.2 * y], [-0.91, y, WALL + 0.34 - 0.2 * y], { width: 0.8 });
      const yj = yellow.draw(d, u);
      const bj = blue.draw(d, u);
      if (u < company(shape).shots[0].release) {
        // In Blue's hands: hung between them, facing whatever he faces.
        const mid = mix(bj.handL, bj.handR, 0.5);
        const side = bj.right.map((v) => v * PICTURE.w / 2);
        const held = add(mid, bj.forward.map((v) => v * 0.05));
        drawPicture(d, [add(sub(held, side), [0, -PICTURE.h / 2, 0]), add(add(held, side), [0, -PICTURE.h / 2, 0]), add(add(held, side), [0, PICTURE.h / 2, 0]), add(sub(held, side), [0, PICTURE.h / 2, 0])]);
      } else drawPicture(d, leaning(BLUE_WALL[0]));
      if (u < 4.42) drawHammer(d, add(HAMMER, [-0.1, 0, 0.04]), add(HAMMER, [0.12, 0.03, -0.02]));
      else drawHammer(d, yj.handL, add(yj.handL, sub(yj.handL, yj.elbowL).map((v) => v * 1.1)));
      shadow(yj.pelvis[0], yj.pelvis[2] + 0.1);
      shadow(bj.pelvis[0], bj.pelvis[2] + 0.1);
      return;
    }

    if (shot === 1 || shot === 2) {
      const angle = shot === 2 ? tilt(u) : 0;
      const lean = shot === 2 ? reach(u) : 0;
      const tip = turn(PIVOT, angle);
      drawPicture(d, leaning(BLUE_WALL[0] + 0.45));
      drawLadder(d, tip);
      // Yellow: standing on top, leaning out from the feet, and going wherever the ladder goes.
      const feet = [LADDER[0], PLATFORM, LADDER[2]];
      const place = (p) => tip(turn(feet, lean)(lift(PLATFORM)(p)));
      const yj = mapJoints(yellow.joints(u), place);
      drawJoints(d, yellow.fig, yellow.character, yellow.body, yj, { pose: yellow.pose(u) });
      drawHammer(d, yj.handL, add(yj.handL, sub(yj.handL, yj.elbowL).map((v) => v * 1.1)));
      const bj = blue.draw(d, u);
      shadow(LADDER[0] + 0.02, LADDER[2] + 0.1, 0.42);
      shadow(bj.pelvis[0], bj.pelvis[2] + 0.1);
      return;
    }

    // The result.
    drawLadder(d, turn(PIVOT, Math.PI / 2 - 0.04));
    const bj = hung(u);
    drawJoints(d, blue.fig, blue.character, blue.body, bj, { pose: blue.pose(u) });
    // The nail: through the back of his shirt, which is pulled up to it like a tent.
    const nail = [bj.chest[0] - 0.02, bj.chest[1] + 0.2, WALL + 0.03];
    const pulled = [nail, add(bj.shoulderL, [0, -0.03, -0.04]), add(bj.shoulderR, [0, -0.03, -0.04])];
    d.tri(...pulled, blue.body.color);
    d.stroke([pulled[1], nail, pulled[2]], { width: 0.85 });
    d.ball(add(nail, [0, 0, 0.02]), 0.03, { fill: [0.45, 0.44, 0.4] }, { width: 0.6 });
    const yj = yellow.draw(d, u);
    // The frame, round his neck.
    const c = add(yj.chest, [0, 0.02, 0]);
    const r = yj.right;
    const up = [0.12, 0.95, 0.28];
    const corner = (a, b) => add(add(c, r.map((v) => v * a * 0.3)), up.map((v) => v * b * 0.24));
    const frame = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    d.outline(frame, { width: 1.5, color: BROWN });
    d.outline(frame, { width: 0.5 });
    drawHammer(d, [0.95, 0.03, 0.15], [1.2, 0.05, 0.05]);
    shadow(yj.pelvis[0] + 0.1, yj.pelvis[2] + 0.2, 0.42);
    shadow(bj.pelvis[0], WALL + 0.28, 0.24);
  },
};
