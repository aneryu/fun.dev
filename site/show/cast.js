// The cast. A character is a body (proportions), a posture, a rhythm (how they move: see act.js),
// and one small feature that makes the silhouette theirs. Nothing else tells them apart, so the
// rhythm is the personality.

import { TAU, add, addScaled, lerp, mix, normalize, scale, smoothstep, sub } from "./math.js";
import { FACE, drawFigure, facing, hairShell, makeFigure, solvePose } from "./figure.js";
import { perform } from "./act.js";

const UP = [0, 1, 0];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const YELLOW = hex("#FFD43B");
const ORANGE = hex("#F28C28");
const BLUE = hex("#4BA3C7");

// ---- hair and accessories ------------------------------------------------------------------------
// Hair is a block of colour (see hairShell in figure.js) plus, for some, extra shapes on top.
// Extras get (d, h): h has the head { c, r, f, u, s }, its hair shell, the solved joints, the body
// frame, past(dt) -> an earlier pose (for things that trail), and wind.

const INK = hex("#211F17");
const BROWN = hex("#7A5A36");
const GREY = hex("#B9B5A8");
const WHITE = [1, 1, 1];
const deg = (x) => (x * Math.PI) / 180;

// How far down the hair comes at the front, the sides and the back (degrees from the crown).
function hairline(front, side, back, fringe = null) {
  return (phi) => {
    const a = Math.abs(phi);
    const k = a < Math.PI / 2 ? lerp(front, side, smoothstep(0.3, Math.PI / 2, a)) : lerp(side, back, smoothstep(Math.PI / 2, Math.PI, a));
    return deg(k + (fringe ? fringe(phi) : 0));
  };
}

// A coloured line with an ink edge: ink drawn first, colour on top.
function ribbon(d, pts, width, color) {
  d.stroke(pts, { width: width + 0.55, taper: 0.4, wobble: 0.4 });
  d.stroke(pts, { width: width - 0.25, color, taper: 0.4, wobble: 0.4 });
}

// Points hanging from an anchor that lag behind it, like hair or cloth.
function trail(h, anchorOf, rest, count, lag, drag = 1) {
  const now = anchorOf(h.pose);
  const pts = [now];
  for (let k = 1; k <= count; k++) {
    const then = anchorOf(h.past(k * lag));
    // Pulled back toward where the anchor was, but only so far: cloth has a length.
    let pull = scale(sub(then, now), drag);
    const far = Math.hypot(pull[0], pull[1], pull[2]);
    const limit = 0.045 * k;
    if (far > limit) pull = scale(pull, limit / far);
    const pulled = add(now, pull);
    pts.push(add(add(pulled, scale(rest, k)), scale(h.wind, k * k * 0.012)));
  }
  return pts;
}

// A tuft: a cone of hair standing out from the shell.
function tuft(d, h, theta, phi, length, color, lean = [0, 0, 0]) {
  const base = h.shell.at(deg(theta), deg(phi), 0.96);
  const out = normalize(add(normalize(sub(base, h.head.c)), lean));
  d.tube(base, h.head.r * 0.42, addScaled(base, out, length), 0.004, { fill: color, caps: [false, false], rings: [false, false] }, { width: 0.75 });
}

function spikes(d, h) {
  const back = scale(h.head.f, -0.45);
  for (const [theta, phi, len] of [[6, 0, 0.13], [34, 55, 0.12], [34, -55, 0.12], [40, 150, 0.12], [40, -150, 0.12], [62, 180, 0.11]]) {
    tuft(d, h, theta, phi, len, INK, back);
  }
}

function sprout(d, h) {
  const { f } = h.head;
  const lag = sub(h.past(0.12).head, h.pose.head);
  const root = h.shell.at(0, 0);
  const mid = add(h.shell.at(0, 0, 1.18), scale(lag, 0.6));
  const tip = add(add(h.shell.at(0, 0, 1.1), scale(f, 0.12)), scale(lag, 1.4));
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const k = i / 8;
    pts.push(mix(mix(root, mid, k), mix(mid, tip, k), k));
  }
  d.stroke(pts, { taper: 1.2, width: 0.9 });
}

function headphones(d, h) {
  const { c, u, s } = h.head;
  const R = h.shell.R * 1.04;
  const band = [];
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI;
    band.push(add(c, add(scale(s, Math.cos(a) * R), scale(u, Math.sin(a) * R))));
  }
  d.stroke(band, { width: 1.0 });
  for (const side of [-1, 1]) d.ball(addScaled(c, s, side * R * 0.98), h.head.r * 0.4, { fill: ORANGE }, { width: 0.8 });
}

function ponytail(d, h) {
  const root = (pose) => add(pose.head, sub(h.shell.at(deg(58), Math.PI, 1.02), h.head.c));
  const pts = trail(h, root, add(scale(h.head.f, -0.05), [0, -0.075, 0]), 3, 0.05, 0.6);
  const radii = [0.05, 0.062, 0.05, 0.012];
  for (let i = 0; i < 3; i++) {
    d.tube(pts[i], radii[i], pts[i + 1], radii[i + 1], { fill: ORANGE, caps: [false, false], rings: [false, false] }, { width: 0.8 });
  }
  d.ball(pts[0], 0.045, { fill: BLUE }, { width: 0.7 });
}

function strands(d, h) {
  // Two limp locks falling over the forehead.
  for (const [phi, drop] of [[-16, 0.4], [14, 0.32]]) {
    const from = h.shell.at(deg(34), deg(phi), 1.0);
    const to = add(h.shell.at(deg(34 + 60 * drop), deg(phi * 1.5), 0.97), [0, -0.01, 0]);
    d.stroke([from, mix(from, to, 0.5), to], { width: 0.8, taper: 1.5 });
  }
}

// A briefcase hanging from a hand (or standing on the ground when the hand comes down that far).
export function drawBriefcase(d, hand, yaw, color = ORANGE) {
  const f = facing(yaw).forward;
  const base = Math.max(hand[1] - 0.29, 0);
  d.box({ at: [hand[0], base, hand[2]], size: [0.34, 0.23, 0.08], yaw: yaw - Math.PI / 2, fill: color }, { width: 0.8 });
  d.stroke([[hand[0] - f[0] * 0.06, base + 0.23, hand[2] - f[2] * 0.06], [hand[0], base + 0.29, hand[2]], [hand[0] + f[0] * 0.06, base + 0.23, hand[2] + f[2] * 0.06]], { width: 0.7 });
}

function briefcase(d, h) {
  drawBriefcase(d, h.joints.handL, h.pose.yaw);
}

function curls(d, h) {
  for (const [theta, phi, size] of [[96, 118, 0.46], [96, -118, 0.46], [112, 160, 0.44], [112, -160, 0.44], [70, 180, 0.5], [118, 180, 0.4]]) {
    d.ball(h.shell.at(deg(theta), deg(phi), 1.0), h.head.r * size, { fill: YELLOW }, { width: 0.8 });
  }
}

function scarf(d, h) {
  const neck = h.joints.chest;
  const wrap = [];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * TAU;
    wrap.push(add(add(neck, [0, -0.015, 0]), add(scale(h.forward, Math.cos(a) * 0.045), scale(h.right, Math.sin(a) * 0.045))));
  }
  const back = (pose) => add(pose.chest, add(scale(h.forward, -0.045), [0, -0.02, 0]));
  ribbon(d, trail(h, back, add(scale(h.forward, -0.018), [0, -0.075, 0]), 6, 0.07, 2.4), 2.3, BLUE);
  ribbon(d, wrap, 2.1, BLUE);
}

function glasses(d, h) {
  const { c, r, f, u, s } = h.head;
  // Round lenses in front of the eyes, joined by a bridge.
  const centre = (side) => addScaled(c, normalize(add(add(f, scale(s, side * FACE.eyeX)), scale(u, FACE.eyeY))), r * 1.04);
  for (const side of [-1, 1]) {
    const out = normalize(sub(centre(side), c));
    const across = normalize(sub(s, scale(out, s[0] * out[0] + s[1] * out[1] + s[2] * out[2])));
    const upward = [out[1] * across[2] - out[2] * across[1], out[2] * across[0] - out[0] * across[2], out[0] * across[1] - out[1] * across[0]];
    d.stroke(d.ringPoints(centre(side), r * 0.3, across, upward, 14), { width: 0.6, wobble: 0.2 });
  }
  d.line(addScaled(centre(-1), s, r * 0.22), addScaled(centre(1), s, -r * 0.22), { width: 0.6 });
}

function partAndGlasses(d, h) {
  d.stroke([h.shell.at(deg(4), deg(70), 1.01), h.shell.at(deg(30), deg(48), 1.01), h.shell.at(deg(54), deg(36), 1.01)], { width: 0.6 });
  glasses(d, h);
}

function bobble(d, h) {
  d.ball(h.shell.at(0, 0, 1.12), h.head.r * 0.3, { fill: YELLOW }, { width: 0.8 });
  // A fold along the brim, and a bit of fringe showing under it.
  const fold = [];
  for (let j = 0; j <= 40; j++) {
    const phi = (j / 40) * TAU - Math.PI;
    const p = h.shell.at(deg(62), phi, 1.005);
    if ((p[0] - h.head.c[0]) * h.view[0] + (p[1] - h.head.c[1]) * h.view[1] + (p[2] - h.head.c[2]) * h.view[2] < 0) fold.push(p);
    else if (fold.length > 1) { d.stroke(fold.splice(0), { width: 0.6 }); } else fold.length = 0;
  }
  if (fold.length > 1) d.stroke(fold, { width: 0.6 });
}

// ---- candidates ----------------------------------------------------------------------------------

export const CAST = [
  {
    id: "hasty",
    name: { zh: "急性子", en: "Hasty" },
    note: { zh: "黑色刺猬头，又高又瘦，身体前倾，动作快而且收得急；等的时候会跺脚、看表、来回走。", en: "Tall, thin, leaning in; fast and abrupt; taps a foot, checks the time, paces." },
    build: { size: 1.06, legs: 1.1, torso: 0.94, head: 0.95 },
    face: { smile: -0.35 },
    body: { color: ORANGE, rings: [[0.075, 0.055], [0.07, 0.05], [0.095, 0.06]], bottom: { color: INK, legs: "short" } },
    posture: { lean: 0.1 },
    rhythm: { tempo: 1.45, snap: 0.9, overshoot: 0.12, walkSpeed: 1.95, accel: 0.2, stride: 1.05, bounce: 0.5, armSwing: 1.3, habit: "tap" },
    hair: { color: INK, size: 1.08, tilt: deg(20), line: hairline(60, 78, 96, (phi) => 5 * Math.sin(phi * 7) * Math.exp(-phi * phi)) },
    extras: spikes,
  },
  {
    id: "slow",
    name: { zh: "慢半拍", en: "Slowpoke" },
    note: { zh: "蘑菇头加一根呆毛，个子小、头大，一切都慢一拍；别人已经反应完了，他才刚注意到。", en: "Small, big-headed, always a beat late; notices things after they are over." },
    build: { size: 0.9, legs: 0.85, torso: 1.05, head: 1.2 },
    face: { smile: 0.15 },
    body: { color: YELLOW, rings: [[0.12, 0.1], [0.135, 0.115], [0.1, 0.075]], hem: 0.04, bottom: { color: BROWN, legs: "short" } },
    posture: { lean: 0.02 },
    rhythm: { tempo: 0.6, snap: 0, overshoot: 0, walkSpeed: 0.8, accel: 0.7, stride: 0.85, lift: 0.7, bounce: 0.2, armSwing: 0.6, habit: "sway" },
    hair: { color: BROWN, size: 1.12, tilt: deg(5), line: hairline(57, 98, 104) },
    extras: sprout,
  },
  {
    id: "cool",
    name: { zh: "淡定", en: "Unbothered" },
    note: { zh: "蓝头发、戴耳机，手插兜，能不动就不动；发生什么都只转一下头。", en: "Headphones, hands in pockets, moves as little as possible; turns the head and nothing else." },
    build: { size: 1.0 },
    face: { eyes: 0.5 },
    body: { color: GREY, rings: [[0.105, 0.07], [0.105, 0.07], [0.115, 0.075]], hem: 0.08, bottom: { color: INK, legs: "long" } },
    posture: { lean: -0.03 },
    rhythm: { tempo: 0.8, snap: 0.2, overshoot: 0, walkSpeed: 1.1, accel: 0.45, lift: 0.7, bounce: 0.1, armSwing: 0, habit: "still" },
    hair: { color: BLUE, size: 1.1, tilt: deg(28), line: hairline(62, 76, 94) },
    extras: headphones,
  },
  {
    id: "sunny",
    name: { zh: "乐天", en: "Sunny" },
    note: { zh: "橙色马尾，走路带弹跳，动作幅度大还会过头；什么事都当好事。", en: "Ponytail, a bounce in every step, big moves that overshoot; takes everything as good news." },
    build: { size: 0.95, legs: 1.02, head: 1.08 },
    face: { smile: 0.9 },
    body: { color: BLUE, rings: [[0.115, 0.085], [0.075, 0.058], [0.092, 0.062]], hem: 0.17, flare: 0.35 },
    posture: { lean: 0.03 },
    rhythm: { tempo: 1.2, snap: 0.7, overshoot: 0.3, walkSpeed: 1.5, accel: 0.25, lift: 1.6, bounce: 1.8, armSwing: 1.2, habit: "bounce" },
    hair: { color: ORANGE, size: 1.1, tilt: deg(15), line: hairline(56, 86, 100, (phi) => 6 * Math.cos(phi * 5) * Math.exp(-phi * phi * 1.5)) },
    extras: ponytail,
  },
  {
    id: "gloomy",
    name: { zh: "丧", en: "Worn out" },
    note: { zh: "头发稀疏、拎着公文包，驼背，拖着脚走；手抬到一半就放弃了。", en: "Thinning hair, briefcase, slouched, shuffling; gives up halfway through raising a hand." },
    build: { size: 1.0, torso: 1.05 },
    face: { smile: -0.6, eyes: 0.5 },
    body: { color: WHITE, rings: [[0.09, 0.065], [0.095, 0.07], [0.1, 0.065]], tie: ORANGE, bottom: { color: GREY, legs: "long" } },
    posture: { lean: 0.3, crouch: 0.04 },
    rhythm: { tempo: 0.65, snap: 0.1, overshoot: 0, walkSpeed: 0.72, accel: 0.6, stride: 0.7, lift: 0.35, bounce: 0, armSwing: 0.25, habit: "sigh" },
    hair: { color: INK, size: 1.05, tilt: deg(10), line: hairline(36, 64, 88) },
    extras: strands,
    carry: briefcase,
  },
  {
    id: "drama",
    name: { zh: "戏精", en: "Dramatic" },
    note: { zh: "一头金色卷发、长围巾，手长脚长，每个动作都像在舞台上；小事也要演成大戏。", en: "Long scarf, long limbs, every move made for the back row; turns anything into a scene." },
    build: { size: 1.1, arms: 1.12, legs: 1.05, head: 0.97 },
    face: { smile: 0.3 },
    body: { color: INK, rings: [[0.1, 0.07], [0.085, 0.06], [0.11, 0.068]], hem: 0.24, flare: 0.25 },
    posture: { lean: -0.06 },
    rhythm: { tempo: 1.1, snap: 0.8, overshoot: 0.35, walkSpeed: 1.4, stride: 1.2, lift: 1.2, bounce: 0.6, armSwing: 1.2, habit: "rock" },
    hair: { color: YELLOW, size: 1.16, tilt: deg(18), line: hairline(58, 104, 118, (phi) => 14 * Math.exp(-((phi - 0.5) ** 2) / 0.12)) },
    extras: (d, h) => { curls(d, h); scarf(d, h); },
  },
  {
    id: "exact",
    name: { zh: "较真", en: "By the book" },
    note: { zh: "偏分头、戴眼镜，站得笔直，动作干脆、不多不少；信时刻表胜过信眼前的事实。", en: "Glasses, bolt upright, crisp moves with nothing extra; trusts the timetable over the evidence." },
    build: { size: 1.0, torso: 1.02 },
    face: { smile: -0.1 },
    body: { color: BLUE, rings: [[0.082, 0.058], [0.08, 0.056], [0.098, 0.062]], bottom: { color: BROWN, legs: "long" } },
    posture: { lean: -0.02 },
    rhythm: { tempo: 1.0, snap: 1, overshoot: 0, walkSpeed: 1.3, accel: 0.15, stride: 0.9, lift: 0.8, bounce: 0, armSwing: 0.9, habit: "tap" },
    hair: { color: BROWN, size: 1.07, tilt: deg(12), line: hairline(60, 80, 96, (phi) => 9 * Math.sin(phi) * Math.exp(-phi * phi * 0.6)) },
    extras: partAndGlasses,
  },
  {
    id: "timid",
    name: { zh: "胆小", en: "Timid" },
    note: { zh: "毛线帽，个子最小，小碎步，老是左看右看；一有动静就躲。", en: "Bobble hat, the smallest, quick little steps, forever glancing around; hides at any noise." },
    build: { size: 0.86, head: 1.12, legs: 0.92 },
    face: { smile: -0.2, eyes: 1.3 },
    body: { color: YELLOW, rings: [[0.13, 0.095], [0.125, 0.09], [0.12, 0.085]], hem: 0.1, bottom: { color: BLUE, legs: "long" } },
    posture: { lean: 0.12, crouch: 0.03 },
    rhythm: { tempo: 1.35, snap: 0.6, overshoot: 0.1, walkSpeed: 1.35, accel: 0.2, stride: 0.6, lift: 0.6, bounce: 0.2, armSwing: 0.4, habit: "fidget" },
    hair: { color: BLUE, size: 1.07, tilt: deg(8), line: hairline(70, 74, 78) },
    extras: bobble,
  },
];

// ---- the two leads of the "how to" series ----------------------------------------------------------
// Told apart by colour first: the yellow one never thinks before doing, the blue one would rather
// not. `shape` picks how different their builds are: "same", "tall-short" or "thin-round".
const DEEP = hex("#064F67");
export function duo(shape = "tall-short") {
  const builds = {
    // The same height and build, with heads and eyes large enough to act with.
    same: [{ size: 1, head: 1.24, eyes: 1.45 }, { size: 1, head: 1.24, eyes: 1.45 }, [[0.09, 0.064], [0.085, 0.06], [0.104, 0.068]], [[0.09, 0.064], [0.085, 0.06], [0.104, 0.068]]],
    "tall-short": [{ size: 1.12, legs: 1.06, head: 0.92 }, { size: 0.9, legs: 0.9, head: 1.14 }, [[0.078, 0.056], [0.072, 0.052], [0.094, 0.06]], [[0.1, 0.075], [0.1, 0.075], [0.105, 0.072]]],
    "thin-round": [{ size: 1.08, legs: 1.08, head: 0.92 }, { size: 0.94, legs: 0.86, head: 1.1 }, [[0.07, 0.052], [0.064, 0.048], [0.088, 0.056]], [[0.135, 0.11], [0.15, 0.125], [0.11, 0.085]]],
  }[shape];
  return {
    yellow: {
      id: "yellow", name: { zh: "黄", en: "Yellow" },
      build: builds[0],
      body: { color: YELLOW, rings: builds[2], bottom: { color: ORANGE, legs: "long" } },
      face: { smile: 0.7, eyes: 1.1, brow: 0.3 },
      // A quiff that sticks up, in his own orange.
      hair: { color: ORANGE, size: 1.07, tilt: deg(16), line: hairline(44, 62, 84) },
      extras: (d, h) => tuft(d, h, 22, 0, 0.11, ORANGE, [h.head.f[0] * 0.5, 0.2, h.head.f[2] * 0.5]),
      posture: { lean: 0.04 },
      rhythm: { tempo: 1.25, snap: 0.7, overshoot: 0.25, walkSpeed: 1.5, accel: 0.25, lift: 1.3, bounce: 1.2, armSwing: 1.2, habit: "bounce" },
    },
    blue: {
      id: "blue", name: { zh: "蓝", en: "Blue" },
      build: builds[1],
      body: { color: BLUE, rings: builds[3], bottom: { color: DEEP, legs: "long" } },
      face: { smile: -0.7, eyes: 0.8, brow: -1 },
      // Combed flat, in his own dark blue.
      hair: { color: DEEP, size: 1.06, tilt: deg(8), line: hairline(54, 86, 100, (phi) => 7 * Math.sin(phi) * Math.exp(-phi * phi * 0.6)) },
      posture: { lean: -0.03 },
      rhythm: { tempo: 0.8, snap: 0.3, overshoot: 0, walkSpeed: 1.0, accel: 0.45, lift: 0.7, bounce: 0.1, armSwing: 0.5, habit: "still" },
    },
  };
}

export function getCharacter(id) {
  return CAST.find((c) => c.id === id) || CAST[0];
}

// What a character's body is made of. "line": the spine is a single stroke. "slim": everyone gets
// the same narrow block in their own colour. "shaped": each has their own build and clothes.
// "shorts" / "long" / "mixed": the same plus trousers in a second colour (short for everyone, long
// for everyone, or each their own); whoever wears a dress or a long coat keeps bare line legs.
const SLIM = [[0.085, 0.06], [0.08, 0.058], [0.1, 0.065]];
export function outfit(character, mode = "line") {
  if (mode === "line" || !character.body) return { build: character.build, body: null };
  const size = character.build.size ?? 1;
  const base = mode === "slim" ? { color: character.body.color, rings: SLIM, tie: character.body.tie } : { ...character.body };
  if (mode === "slim" || mode === "shaped" || !base.bottom) delete base.bottom;
  else base.bottom = { ...base.bottom, rise: 0.06, length: 0.04, legs: mode === "mixed" ? base.bottom.legs : mode === "long" ? "long" : "short" };
  // Individual builds are drawn a little broader than the shared slim one, so they read as shapes.
  const broad = mode === "slim" ? 1 : 1.18;
  const rings = base.rings.map(([w, dpt]) => [w * size * broad, dpt * size * broad]);
  return {
    // The block is shorter than the line it replaces: a body with width reads as longer.
    build: { ...character.build, sit: base.rings[0][1] * broad * 0.85, torso: (character.build.torso ?? 1) * 0.86, shoulders: base.rings[2][0] * broad * 0.82, hips: base.rings[0][0] * broad * 0.5 },
    body: { ...base, rings, hem: (base.hem || 0.03) * size, bottom: base.bottom && { ...base.bottom, length: base.bottom.length * size, rise: base.bottom.rise * size } },
  };
}

// Draws a character from solved joints: figure, hair, clothes, and whatever else they wear or carry.
// options: wind, past (dt -> an earlier pose, for things that trail), pose, carry (false: empty
// hands), silhouette (a colour: draw the whole figure as a flat shape of that colour, no face).
export function drawJoints(d, fig, character, body, joints, options = {}) {
  const look = d.look;
  const shade = options.silhouette;
  let hair = character.hair;
  if (shade) {
    d.look = { ...look, ink: shade, paper: shade };
    hair = hair && { ...hair, color: shade };
    body = body && {
      ...body,
      color: shade,
      sleeveColor: shade,
      tie: null,
      bottom: body.bottom && { ...body.bottom, color: shade },
      shoes: body.shoes && { ...body.shoes, color: shade },
    };
    joints = { ...joints, face: { hide: true } };
  }
  const head = drawFigure(d, fig, joints, { hair, body });
  d.look = look;
  if (shade) return head;
  if (body && body.tie && head.torso) {
    const tie = [];
    for (let i = 0; i <= 5; i++) tie.push(head.torso.point(0.97 - i * 0.07, Math.PI / 2));
    ribbon(d, tie, 1.5, body.tie);
  }
  const pose = options.pose || { head: joints.head, chest: joints.chest, yaw: 0 };
  const h = {
    head, shell: hair ? hairShell(head, hair) : null, pose, joints, forward: joints.forward, right: joints.right,
    wind: options.wind || [0, 0, 0], view: normalize(sub(head.c, d.camera.eye)),
    past: options.past || (() => pose),
  };
  if (character.extras) character.extras(d, h);
  if (character.carry && options.carry !== false) character.carry(d, h);
  return head;
}

// Draws a character in a pose from a performance.
export function drawCharacter(d, fig, character, performance, t, _unused, wind = [0, 0, 0], body = null, options = {}) {
  const pose = performance.pose(t);
  const joints = solvePose(fig, pose);
  drawJoints(d, fig, character, body, joints, { ...options, wind, pose, past: (dt) => performance.pose(t - dt) });
  return joints;
}

// An actor: a character dressed, built and given a performance. Clips keep a few of these.
// `rhythm` and `posture` override the character's own (for a double who moves differently).
export function enlist(id, cues, { start = [0, 0], yaw = Math.PI / 2, duration = 12, body = "mixed", rhythm = null, posture = null } = {}) {
  let character = typeof id === "string" ? getCharacter(id) : id;
  if (rhythm) character = { ...character, rhythm: { ...character.rhythm, ...rhythm } };
  if (posture) character = { ...character, posture };
  const wear = outfit(character, body);
  const fig = makeFigure(wear.build);
  const performance = perform(fig, character, cues, { start, yaw, duration });
  return {
    character, fig, performance, body: wear.body,
    pose: (t) => performance.pose(t),
    joints: (t) => solvePose(fig, performance.pose(t)),
    // Roughly where the head is, from where they stand alone. Two actors who look at each other
    // must aim at this: each one's exact head position depends on where they are looking.
    spot: (t) => { const r = performance.rootAt(t); return [r[0], fig.leg * 0.955 + fig.torso + fig.headR, r[2]]; },
    draw: (d, t, options = {}) => drawCharacter(d, fig, character, performance, t, null, options.wind, wear.body, options),
  };
}
