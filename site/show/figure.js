// The stick figure: a handful of joints solved from a pose (pelvis, facing, lean, where the feet
// and hands are), drawn as five strokes and a ball.

import { add, addScaled, clamp, cross, distance, dot, lerp, mix, normalize, scale, sub } from "./math.js";

const UP = [0, 1, 0];

// `build` is a size, or { size, legs, torso, arms, head } multipliers for a particular body.
export function makeFigure(build = 1) {
  const b = typeof build === "number" ? { size: build } : build;
  const size = b.size ?? 1;
  const legs = size * (b.legs ?? 1);
  const arms = size * (b.arms ?? 1);
  return {
    thigh: 0.43 * legs,
    shin: 0.43 * legs,
    torso: 0.55 * size * (b.torso ?? 1),
    upperArm: 0.3 * arms,
    forearm: 0.3 * arms,
    headR: 0.135 * size * (b.head ?? 1),
    // A body with volume gets a neck: the block stops short of the head and the arms hang from its top.
    neck: (b.shoulders ? 0.07 : 0) * size,
    shoulderDrop: (b.shoulders ? 0.095 : 0.05) * size,
    hand: 0.042 * size,
    eyeScale: b.eyes ?? 1, // how large the eyes and brows are drawn
    sit: (b.sit ?? 0) * size, // how far the hip joint stays above a seat (a body with volume sits on its own thickness)
    shoulderW: (b.shoulders ?? 0) * size, // half the width between the shoulders (0: a line body)
    hipW: (b.hips ?? 0) * size,
    foot: 0.15 * size,
    stance: 0.1 * size, // half the distance between the feet
    get leg() { return this.thigh + this.shin; },
    get arm() { return this.upperArm + this.forearm; },
  };
}

// Facing direction and the figure's own right-hand side for a yaw (0 faces +z).
export function facing(yaw) {
  const forward = [Math.sin(yaw), 0, Math.cos(yaw)];
  return { forward, right: [-forward[2], 0, forward[0]] };
}

// Two-bone IK: the middle joint for a limb from `root` reaching toward `target`, bending toward `pole`.
export function ik2(root, target, l1, l2, pole) {
  const d = sub(target, root);
  const raw = Math.hypot(d[0], d[1], d[2]);
  const dist = clamp(raw, Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4);
  const dir = raw > 1e-6 ? scale(d, 1 / raw) : [0, -1, 0];
  const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const height = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  let bend = sub(pole, scale(dir, dot(pole, dir)));
  bend = Math.hypot(bend[0], bend[1], bend[2]) < 1e-5 ? normalize(cross(dir, [0.3, 0.1, 1])) : normalize(bend);
  return {
    mid: add(addScaled(root, dir, along), scale(bend, height)),
    end: addScaled(root, dir, dist),
  };
}

// Torso direction for a forward lean (radians; negative leans back).
function torsoDir(forward, lean) {
  return add(scale(UP, Math.cos(lean)), scale(forward, Math.sin(lean)));
}

export function shoulderOf(fig, pose) {
  const { forward } = facing(pose.yaw);
  return addScaled(pose.pelvis, torsoDir(forward, pose.lean || 0), fig.torso - fig.shoulderDrop);
}

// pose: { pelvis, yaw, lean, headTilt, footL, footR, handL, handR, kneeLift }, and optionally
// head (its centre, when the acting has already placed it), poleL / poleR (where elbows point),
// footYawL/R and footPitchL/R (which way each foot points), gaze (where the face looks) and face
// ({ smile, open, eyes }). footL / footR are the ankles; toes are worked out here.
export function solvePose(fig, pose) {
  const { forward, right } = facing(pose.yaw);
  const lean = pose.lean || 0;
  const spine = torsoDir(forward, lean);
  const chest = addScaled(pose.pelvis, spine, fig.torso);
  const shoulder = addScaled(pose.pelvis, spine, fig.torso - fig.shoulderDrop);
  const head = pose.head || addScaled(chest, torsoDir(forward, lean - (pose.headTilt || 0)), fig.headR);

  const kneePole = add(forward, scale(UP, pose.kneeLift || 0));
  // With a body that has width, limbs start at its sides.
  const hipL = addScaled(pose.pelvis, right, -fig.hipW);
  const hipR = addScaled(pose.pelvis, right, fig.hipW);
  const shoulderL = addScaled(shoulder, right, -fig.shoulderW);
  const shoulderR = addScaled(shoulder, right, fig.shoulderW);
  const legL = ik2(hipL, pose.footL, fig.thigh, fig.shin, addScaled(kneePole, right, -0.12));
  const legR = ik2(hipR, pose.footR, fig.thigh, fig.shin, addScaled(kneePole, right, 0.12));
  const back = scale(forward, -1);
  const armL = ik2(shoulderL, pose.handL, fig.upperArm, fig.forearm, pose.poleL || addScaled(back, right, -0.35));
  const armR = ik2(shoulderR, pose.handR, fig.upperArm, fig.forearm, pose.poleR || addScaled(back, right, 0.35));

  const toe = (ankle, yaw, pitch = 0) => {
    const f = facing(yaw ?? pose.yaw).forward;
    const flat = fig.foot * Math.cos(pitch);
    return [ankle[0] + f[0] * flat, Math.max(0, ankle[1] + fig.foot * Math.sin(pitch)), ankle[2] + f[2] * flat];
  };

  return {
    pelvis: pose.pelvis, chest, shoulder, head, shoulderL, shoulderR, hipL, hipR, spine, right, forward,
    kneeL: legL.mid, footL: legL.end, kneeR: legR.mid, footR: legR.end,
    toeL: toe(legL.end, pose.footYawL, pose.footPitchL), toeR: toe(legR.end, pose.footYawR, pose.footPitchR),
    elbowL: armL.mid, handL: armL.end, elbowR: armR.mid, handR: armR.end,
    gaze: pose.gaze || normalize(add(forward, scale(UP, Math.sin(pose.headTilt || 0)))),
    face: pose.face,
    fold: pose.fold || 0,
  };
}

// The head's own axes from where it looks: f (facing), u (up), s (its right-hand side).
export function headFrame(center, gaze, radius) {
  const f = normalize([gaze[0], gaze[1] * 0.6, gaze[2]]);
  let s = cross(f, UP);
  s = Math.hypot(s[0], s[1], s[2]) < 1e-4 ? [1, 0, 0] : normalize(s);
  return { c: center, r: radius, f, u: cross(s, f), s };
}

// Where the eyes and mouth sit, as sideways / upward offsets from straight ahead.
export const FACE = { eyeX: 0.5, eyeY: 0.12, mouthY: -0.4 };

// Two eyes and a mouth on the side of the head that is looking. face: smile (-1 frown .. 1 grin),
// open (0 shut .. 1 wide open mouth), eyes (0 closed, 0.5 half-lidded, 1 open, up to 1.7 wide),
// brow (-1 cross .. 0 none .. 1 raised).
function drawFace(d, fig, joints, o) {
  if (joints.face && joints.face.hide) return;
  const { c, r, f, u, s } = headFrame(joints.head, joints.gaze, fig.headR);
  const face = { smile: 0, open: 0, eyes: 1, brow: 0, ...joints.face };
  const on = (x, y) => addScaled(c, normalize(add(add(f, scale(s, x)), scale(u, y))), r);
  const pen = { width: o.width * 0.5, wobble: 0 };
  // Only what is on the side of the head turned toward us gets drawn; a feature right on the
  // edge would stick out past the outline.
  const view = normalize(sub(c, d.camera.eye));
  const facingUs = (p) => -dot(sub(p, c), view) / r;
  const visible = (pts) => pts.filter((p) => facingUs(p) > 0.12);

  for (const side of [-1, 1]) {
    const x = side * FACE.eyeX;
    if (facingUs(on(x, FACE.eyeY)) < 0.22) continue;
    const winkShut = face.eyeStyle === "wink" && side === 1;
    const happyArc = face.eyeStyle === "happy";
    if (!winkShut && !happyArc && face.eyes >= 0.8) {
      d.ball(on(x, FACE.eyeY), r * 0.085 * fig.eyeScale * Math.min(face.eyes, 1.7), { fill: d.look.ink }, { width: 0.3, wobble: 0 });
    } else {
      // Half-lidded is a dash; shut/happy/wink curves up cleanly.
      const lift = (happyArc || winkShut || face.eyes < 0.2) ? 0.09 * Math.max(0.4, face.smile) : 0;
      d.stroke([on(x - 0.13, FACE.eyeY), on(x, FACE.eyeY + lift), on(x + 0.13, FACE.eyeY)], pen);
    }
  }

  // Optional rosy blush cheeks
  if (face.blush) {
    const blushColor = Array.isArray(face.blush) ? face.blush : [0.9, 0.55, 0.42];
    for (const side of [-1, 1]) {
      const p = on(side * (FACE.eyeX + 0.16), FACE.eyeY - 0.28);
      if (facingUs(p) > 0.18) d.disc(addScaled(c, sub(p, c), 1.01), r * 0.12, blushColor);
    }
  }

  // Optional mustache / beard
  if (face.facialHair === "mustache") {
    const mPts = [
      on(-0.34, FACE.mouthY + 0.13),
      on(-0.14, FACE.mouthY + 0.19),
      on(0, FACE.mouthY + 0.14),
      on(0.14, FACE.mouthY + 0.19),
      on(0.34, FACE.mouthY + 0.13),
    ];
    if (visible(mPts).length > 2) d.stroke(visible(mPts), { ...pen, width: pen.width * 1.9 });
  } else if (face.facialHair === "beard") {
    const bPts = [
      on(-0.48, FACE.mouthY + 0.08),
      on(-0.32, FACE.mouthY - 0.24),
      on(0, FACE.mouthY - 0.34),
      on(0.32, FACE.mouthY - 0.24),
      on(0.48, FACE.mouthY + 0.08),
    ];
    if (visible(bPts).length > 2) {
      d.stroke(visible(bPts), { ...pen, width: pen.width * 2.4 });
    }
  }

  // Brows: slanting down toward the nose when cross (brow < 0), lifted when startled (brow > 0).
  if (Math.abs(face.brow) > 0.15) {
    for (const side of [-1, 1]) {
      const x = side * FACE.eyeX;
      const inner = on(x - side * 0.17, FACE.eyeY + 0.2 + 0.13 * face.brow);
      const outer = on(x + side * 0.17, FACE.eyeY + 0.2 + (face.brow > 0 ? 0.13 * face.brow : -0.02 * face.brow));
      if (facingUs(inner) > 0.12 && facingUs(outer) > 0.12) d.stroke([inner, outer], { ...pen, width: pen.width * 1.15 });
    }
  }

  const half = 0.3 * (1 - 0.3 * face.open);
  if (face.open > 0.15) {
    const ring = [];
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      ring.push(on(Math.cos(a) * half * 0.7, FACE.mouthY - 0.02 + Math.sin(a) * face.open * 0.19));
    }
    if (ring.every((p) => facingUs(p) > 0.12)) {
      d.poly(ring.slice(0, 14).map((p) => addScaled(c, sub(p, c), 1.01)), d.look.ink);
      d.stroke(ring, { ...pen, width: pen.width * 0.6 });
    }
  } else {
    const line = [];
    for (let i = 0; i <= 6; i++) {
      const x = i / 3 - 1;
      line.push(on(x * half, FACE.mouthY + face.smile * 0.12 * (x * x - 0.45)));
    }
    if (visible(line).length > 1) d.stroke(visible(line), pen);
  }
}

// A limb with its joint slightly rounded, the way a pen turns a corner.
function limb(a, m, b, radius) {
  const r = Math.min(radius, distance(a, m) * 0.4, distance(m, b) * 0.4);
  const pre = addScaled(m, normalize(sub(a, m)), r);
  const post = addScaled(m, normalize(sub(b, m)), r);
  const pts = [a, pre];
  for (let i = 1; i < 4; i++) {
    const u = i / 4;
    pts.push(mix(mix(pre, m, u), mix(m, post, u), u));
  }
  pts.push(post, b);
  return pts;
}

// Hair is a block of colour with volume: a shell a little larger than the head, covering it from
// the crown down to a hairline. hair: { color, size (shell radius in head radii), tilt (how far the
// crown leans back, radians), line(phi) -> how far down the hair reaches (radians from the crown)
// at each side angle phi (0 front, +-PI back) }.
export function hairShell(head, hair) {
  const { c, r, f, u, s } = head;
  const axis = normalize(add(scale(u, Math.cos(hair.tilt || 0)), scale(f, -Math.sin(hair.tilt || 0))));
  const e1 = normalize(sub(f, scale(axis, dot(f, axis))));
  const e2 = cross(e1, axis); // toward the head's right-hand side
  const R = r * (hair.size || 1.1);
  return {
    axis, e1, e2, R,
    // Point on the shell: theta from the crown, phi round it, optionally pushed out.
    at(theta, phi, push = 1) {
      const ring = Math.sin(theta);
      return add(c, scale(add(scale(axis, Math.cos(theta)), add(scale(e1, ring * Math.cos(phi)), scale(e2, ring * Math.sin(phi)))), R * push));
    },
    covers(dir) {
      const theta = Math.acos(clamp(dot(dir, axis), -1, 1));
      return theta <= hair.line(Math.atan2(dot(dir, e2), dot(dir, e1)));
    },
  };
}

function drawHead(d, fig, joints, hair, o) {
  const head = headFrame(joints.head, joints.gaze, fig.headR);
  const { c, r } = head;
  const view = normalize(sub(c, d.camera.eye));
  let right = cross(view, UP);
  right = Math.hypot(right[0], right[1], right[2]) < 1e-4 ? [1, 0, 0] : normalize(right);
  const up = cross(right, view);
  // d.figureDetail (0..1, default 1) lets far-away figures use fewer segments.
  const detail = d.figureDetail ?? 1;
  const N = Math.max(12, Math.round(48 * detail));
  const rim = (i) => add(scale(right, Math.cos((i / N) * Math.PI * 2)), scale(up, Math.sin((i / N) * Math.PI * 2)));
  const disc = [];
  for (let i = 0; i < N; i++) disc.push(addScaled(c, rim(i), r));
  d.poly(disc, d.look.paper);
  const pen = { ...o, wobble: d.look.figureWobble * 0.6 };
  if (!hair) {
    d.stroke([...disc, disc[0]], pen);
    return head;
  }

  const shell = hairShell(head, hair);
  const lat = Math.max(2, Math.round(6 * detail));
  const lon = Math.max(10, Math.round(32 * detail));
  for (let j = 0; j < lon; j++) {
    const p0 = (j / lon) * Math.PI * 2 - Math.PI;
    const p1 = ((j + 1) / lon) * Math.PI * 2 - Math.PI;
    for (let i = 0; i < lat; i++) {
      d.quad(shell.at((i / lat) * hair.line(p0), p0), shell.at((i / lat) * hair.line(p1), p1),
        shell.at(((i + 1) / lat) * hair.line(p1), p1), shell.at(((i + 1) / lat) * hair.line(p0), p0), hair.color);
    }
  }

  // Outline: the head where it is bare, the hair where it is covered, with a little step between.
  const covered = [];
  for (let i = 0; i < N; i++) covered.push(shell.covers(rim(i)));
  if (covered.every((v) => v) || covered.every((v) => !v)) {
    const radius = covered[0] ? shell.R : r;
    const loop = [];
    for (let i = 0; i <= N; i++) loop.push(addScaled(c, rim(i % N), radius));
    d.stroke(loop, pen);
  } else {
    let start = 0;
    while (covered[start] === covered[(start + N - 1) % N]) start++;
    let run = [];
    for (let k = 0; k <= N; k++) {
      const i = (start + k) % N;
      const prev = (i + N - 1) % N;
      if (k > 0 && (k === N || covered[i] !== covered[prev])) {
        // Close the run at the boundary direction, stepping between the two radii.
        const edge = normalize(add(rim(prev), rim(i)));
        run.push(addScaled(c, edge, covered[prev] ? shell.R : r));
        d.stroke(run, pen);
        run = [addScaled(c, edge, covered[prev] ? shell.R : r), addScaled(c, edge, covered[prev] ? r : shell.R)];
        if (k === N) { d.stroke(run, pen); break; }
      }
      run.push(addScaled(c, rim(i), covered[i] ? shell.R : r));
    }
  }
  // The hairline, where it faces us.
  let line = [];
  for (let j = 0; j <= 64; j++) {
    const phi = (j / 64) * Math.PI * 2 - Math.PI;
    const p = shell.at(hair.line(phi), phi);
    if (dot(sub(p, c), view) < 0.02 * r) line.push(p);
    else { if (line.length > 1) d.stroke(line, { ...pen, width: pen.width * 0.75 }); line = []; }
  }
  if (line.length > 1) d.stroke(line, { ...pen, width: pen.width * 0.75 });
  return head;
}

// A body with volume: a block of colour lofted along the spine through oval sections.
// body: { color, rings: [[halfWidth, halfDepth] at the hips, the waist, the chest], hem (how far
// below the hips it hangs), bottom: { color, length } (shorts or a skirt below the waist, in a
// second colour: `rise` is how far above the hips its waistband sits, `legs` is "short" or "long"
// for trouser legs, drawn separately) }. Its outline is the two edges seen from the camera, the hem
// and the waist.
function drawTorso(d, fig, joints, body, o) {
  const { spine, right } = joints;
  const front = cross(spine, right);
  // Long clothes ride up when the body folds (sitting, kneeling, squatting).
  const hang = body.bottom ? body.bottom.length || 0.04 : body.hem || 0.03;
  const hemLength = lerp(hang, Math.min(hang, 0.05), joints.fold);
  const base = addScaled(joints.pelvis, spine, -hemLength);
  const top = addScaled(joints.chest, spine, -fig.neck);
  const length = distance(base, top);
  const hemShare = hemLength / length;
  const section = (t) => {
    // Hips at the hem's top, waist halfway up, chest near the top, rounding in at the shoulders.
    const [hip, waist, chest] = body.rings;
    const k = clamp((t - hemShare) / (1 - hemShare), 0, 1);
    const part = k < 0.5 ? [hip, waist, k * 2] : [waist, chest, k * 2 - 1];
    const e = part[2] * part[2] * (3 - 2 * part[2]);
    const round = t > 0.86 ? Math.sqrt(1 - 0.45 * ((t - 0.86) / 0.14) ** 2) : 1;
    const flare = t < hemShare ? 1 + (body.flare || 0) * (1 - t / hemShare) : 1;
    return [lerp(part[0][0], part[1][0], e) * round * flare, lerp(part[0][1], part[1][1], e) * round * flare];
  };
  const point = (t, a) => {
    const [w, dpt] = section(t);
    return add(mix(base, top, t), add(scale(right, Math.cos(a) * w), scale(front, Math.sin(a) * dpt)));
  };
  const detail = d.figureDetail ?? 1;
  const rings = Math.max(5, Math.round(12 * detail));
  const around = Math.max(8, Math.round(18 * detail));
  // With a bottom, the first rings cover it exactly, so the colours meet at the waist.
  const below = body.bottom ? 3 : 0;
  const waistShare = body.bottom ? (hemLength + (body.bottom.rise || 0)) / length : 0;
  const tOf = (i) => (i <= below && below ? (i / below) * waistShare : waistShare + ((i - below) / (rings - below)) * (1 - waistShare));
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < around; j++) {
      const a0 = (j / around) * Math.PI * 2;
      const a1 = ((j + 1) / around) * Math.PI * 2;
      d.quad(point(tOf(i), a0), point(tOf(i), a1), point(tOf(i + 1), a1), point(tOf(i + 1), a0), i < below ? body.bottom.color : body.color);
    }
  }
  const cap = (t) => { const pts = []; for (let j = 0; j < around; j++) pts.push(point(t, (j / around) * Math.PI * 2)); return pts; };
  d.poly(cap(0), body.bottom ? body.bottom.color : body.color);
  d.poly(cap(1), body.color);

  // The two edges: on each oval, the points farthest out as seen from the camera.
  const view = normalize(sub(mix(base, top, 0.5), d.camera.eye));
  let across = cross(spine, view);
  across = Math.hypot(across[0], across[1], across[2]) < 1e-4 ? right : normalize(across);
  const ax = dot(across, right);
  const ay = dot(across, front);
  const pen = { ...o, width: o.width * 0.85 };
  for (const side of [-1, 1]) {
    const edge = [];
    for (let i = 0; i <= rings; i++) {
      const t = tOf(i);
      const [w, dpt] = section(t);
      const n = Math.hypot(w * ax, dpt * ay) || 1;
      edge.push(add(mix(base, top, t), add(scale(right, (side * w * w * ax) / n), scale(front, (side * dpt * dpt * ay) / n))));
    }
    d.stroke(edge, pen);
  }
  // Trousers carry on down the legs, so there is no hem line across them.
  if (!(body.bottom && body.bottom.legs)) {
    const hem = cap(0);
    d.stroke([...hem, hem[0]], pen);
  }
  const collar = cap(1);
  d.stroke([...collar, collar[0]], { ...pen, width: pen.width * 0.8 });
  if (body.bottom) {
    const waist = cap(waistShare);
    d.stroke([...waist, waist[0]], { ...pen, width: pen.width * 0.7 });
  }
  d.stroke([top, joints.chest], o); // neck
  return { point, front };
}

// Continuous lofted tube along a 3D polyline: shared rings (zero z-fighting discs),
// clean silhouette strokes on both sides, optional start/end caps and cuff ring.
function loftLimb(d, path, r0, r1, color, o, { capStart = false, capEnd = true, ringEnd = true } = {}) {
  const pen = { ...o, width: o.width * 0.85 };
  const n = path.length;
  if (n < 2) return;
  const sides = Math.max(6, Math.round(14 * (d.figureDetail ?? 1)));
  const view = normalize(sub(path[Math.floor(n / 2)], d.camera.eye));

  // Build consistent tangent + side frame at every path station
  const rings = [];
  const leftEdge = [];
  const rightEdge = [];
  for (let i = 0; i < n; i++) {
    const prev = path[Math.max(0, i - 1)];
    const next = path[Math.min(n - 1, i + 1)];
    const axis = normalize(sub(next, prev));
    let u = cross(axis, view);
    u = Math.hypot(u[0], u[1], u[2]) < 1e-4 ? normalize(cross(axis, [1, 0, 0])) : normalize(u);
    const v = cross(axis, u);
    const r = lerp(r0, r1, i / (n - 1));
    const pts = [];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      pts.push(add(path[i], add(scale(u, Math.cos(a) * r), scale(v, Math.sin(a) * r))));
    }
    rings.push(pts);
    leftEdge.push(addScaled(path[i], u, -r));
    rightEdge.push(addScaled(path[i], u, r));
  }

  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < sides; j++) {
      const j1 = (j + 1) % sides;
      d.quad(rings[i][j], rings[i][j1], rings[i + 1][j1], rings[i + 1][j], color);
    }
  }
  if (capStart) d.poly(rings[0], color);
  if (capEnd) d.poly(rings[n - 1], color);

  d.stroke(leftEdge, pen);
  d.stroke(rightEdge, pen);
  if (ringEnd) d.stroke([...rings[n - 1], rings[n - 1][0]], pen);
}

// A trouser leg: colour wrapped smoothly round the leg along a path, with its two edges and a cuff.
function trouserLeg(d, path, r0, r1, color, o) {
  loftLimb(d, path, r0, r1, color, o, { capStart: false, capEnd: true, ringEnd: true });
}

function drawLeg(d, fig, hip, knee, foot, bottom, o) {
  if (!bottom || !bottom.legs) {
    d.stroke(limb(hip, knee, foot, 0.07), o);
    return;
  }
  const r = clamp(fig.hipW * 0.92, 0.044, 0.066);
  if (bottom.legs === "short") {
    const cuff = mix(hip, knee, 0.5);
    trouserLeg(d, [hip, cuff], r * 1.1, r * 1.05, bottom.color, o);
    d.stroke(limb(cuff, knee, foot, 0.07), o);
  } else {
    const cuff = mix(knee, foot, 0.88);
    trouserLeg(d, limb(hip, knee, cuff, 0.07), r, r * 0.72, bottom.color, o);
    d.stroke([cuff, foot], o);
  }
}

function trimToBall(from, ballCenter, radius) {
  const dir = sub(ballCenter, from);
  const len = Math.hypot(dir[0], dir[1], dir[2]);
  if (len <= radius + 1e-4) return from;
  return addScaled(from, dir, (len - radius) / len);
}

function drawArm(d, fig, shoulder, elbow, hand, body, o) {
  const sleeves = body && body.sleeves;
  const wrist = trimToBall(elbow, hand, fig.hand * 0.92);
  if (!sleeves || sleeves === "none") {
    d.stroke(limb(shoulder, elbow, wrist, 0.06), o);
    return;
  }
  // Sleek sleeve tube flowing smoothly from the shoulder without a harsh shoulder-circle seam
  const r = clamp(fig.hand * 0.72, 0.026, 0.038);
  const color = body.sleeveColor || body.color;
  const start = mix(shoulder, elbow, 0.04);
  if (sleeves === "short") {
    const cuff = mix(shoulder, elbow, 0.52);
    loftLimb(d, [start, cuff], r * 1.0, r * 0.88, color, o, { capStart: true, capEnd: true, ringEnd: true });
    d.stroke(limb(cuff, elbow, wrist, 0.06), o);
  } else {
    const cuff = mix(elbow, wrist, 0.84);
    loftLimb(d, limb(start, elbow, cuff, 0.06), r * 1.0, r * 0.76, color, o, { capStart: true, capEnd: true, ringEnd: true });
    d.stroke([cuff, wrist], o);
  }
}

function drawFoot(d, fig, ankle, toe, shoes, o) {
  if (!shoes || !shoes.style || shoes.style === "none") {
    d.stroke([ankle, toe], o);
    return;
  }
  const color = shoes.color || d.look.ink;
  const dx = toe[0] - ankle[0];
  const dz = toe[2] - ankle[2];
  const len = Math.hypot(dx, dz) || fig.foot;
  const yaw = Math.atan2(dx, dz);
  const dir = [dx / len, 0, dz / len];
  const pen = { ...o, width: o.width * 0.68 };
  // Stand every shoe cleanly ON TOP OF the ground plane (y = ankle[1] + 0.008) so it never sinks underground!
  const groundY = ankle[1] + 0.008;
  const shoeLen = Math.max(fig.foot * 1.15, len * 1.1);
  const mid = [
    ankle[0] + dir[0] * (shoeLen * 0.42),
    groundY,
    ankle[2] + dir[2] * (shoeLen * 0.42),
  ];

  if (shoes.style === "boots") {
    // Flat-bottomed boot sole + cuff shaft wide enough to wrap cleanly over trouser hems
    d.box({ at: mid, size: [0.086, 0.056, shoeLen], yaw, fill: color }, pen);
    d.box({ at: [ankle[0], groundY + 0.052, ankle[2]], size: [0.092, 0.095, 0.092], yaw, fill: color }, pen);
  } else if (shoes.style === "loafers") {
    d.box({ at: mid, size: [0.07, 0.044, shoeLen], yaw, fill: color }, pen);
  } else {
    // Sneakers: crisp white sole resting on floor + colour-block upper
    d.box({ at: mid, size: [0.078, 0.018, shoeLen * 1.03], yaw, fill: d.look.paper }, { ...pen, width: pen.width * 0.75 });
    d.box({ at: [mid[0], groundY + 0.018, mid[2]], size: [0.074, 0.04, shoeLen * 0.96], yaw, fill: color }, pen);
  }
}

export function drawFigure(d, fig, joints, style = {}) {
  const look = d.look;
  const o = { width: look.figureWidth / look.width, wobble: look.figureWobble };
  let torso = null;
  if (style.body) torso = drawTorso(d, fig, joints, style.body, o);
  else d.stroke([joints.pelvis, joints.chest], o);
  const bottom = style.body && style.body.bottom;
  drawLeg(d, fig, joints.hipL, joints.kneeL, joints.footL, bottom, o);
  drawLeg(d, fig, joints.hipR, joints.kneeR, joints.footR, bottom, o);
  drawArm(d, fig, joints.shoulderL, joints.elbowL, joints.handL, style.body, o);
  drawArm(d, fig, joints.shoulderR, joints.elbowR, joints.handR, style.body, o);
  const shoes = style.body && style.body.shoes;
  drawFoot(d, fig, joints.footL, joints.toeL, shoes, o);
  drawFoot(d, fig, joints.footR, joints.toeR, shoes, o);
  for (const hand of [joints.handL, joints.handR]) d.ball(hand, fig.hand, {}, { ...o, width: o.width * 0.7 });
  const head = drawHead(d, fig, joints, style.hair, o);
  drawFace(d, fig, joints, o);
  head.torso = torso;
  return head;
}

// ---- walking -----------------------------------------------------------------------------------

// Smooth path on the ground through [x, z] points, parametrised by distance walked.
export function makePath(points, samplesPerSpan = 16) {
  const pts = [];
  const n = points.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(n - 1, i + 2)];
    for (let k = 0; k < samplesPerSpan; k++) {
      const u = k / samplesPerSpan;
      const u2 = u * u;
      const u3 = u2 * u;
      pts.push([0, 1].map((c) =>
        0.5 * (2 * p1[c] + (p2[c] - p0[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u2 +
          (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * u3)));
    }
  }
  pts.push(points[n - 1].slice());
  const arc = [0];
  for (let i = 1; i < pts.length; i++) arc.push(arc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = arc[arc.length - 1];

  function locate(s) {
    const q = clamp(s, 0, total);
    let lo = 0;
    let hi = arc.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (arc[mid] <= q) lo = mid; else hi = mid;
    }
    const span = arc[hi] - arc[lo];
    return { lo, hi, u: span > 0 ? (q - arc[lo]) / span : 0 };
  }

  return {
    length: total,
    at(s) {
      const { lo, hi, u } = locate(s);
      return [lerp(pts[lo][0], pts[hi][0], u), 0, lerp(pts[lo][1], pts[hi][1], u)];
    },
    // Heading as a yaw, averaged over a short stretch so the body turns smoothly.
    yaw(s) {
      const a = this.at(s - 0.25);
      const b = this.at(s + 0.25);
      return Math.atan2(b[0] - a[0], b[2] - a[2]);
    },
  };
}

// A foot's flight between two spots on the ground: u in 0..1, lifted by `height` in the middle.
export function swing(from, to, u, height) {
  const k = clamp(u, 0, 1);
  const e = k * k * (3 - 2 * k);
  const p = mix(from, to, e);
  p[1] += height * Math.sin(Math.PI * k);
  return p;
}

// Pose for a figure that has walked distance `s` along `path`. `energy` (0..1) scales the bounce
// and arm swing so the walk can settle into standing still.
export function walkPose(fig, path, s, energy = 1, { stride = 0.56 } = {}) {
  const cycle = stride * 2;
  const yaw = path.yaw(s);
  const { forward, right } = facing(yaw);
  const base = path.at(s);

  const footAt = (side, phase) => {
    const c = s / cycle + phase;
    const n = Math.floor(c);
    const f = c - n;
    const plant = (k) => {
      const q = clamp((k + 0.25 - phase) * cycle, 0, path.length);
      const { right: r } = facing(path.yaw(q));
      return addScaled(path.at(q), r, side * fig.stance);
    };
    if (f < 0.5) return plant(n);
    const from = plant(n);
    const to = plant(n + 1);
    return swing(from, to, (f - 0.5) / 0.5, 0.1 * Math.min(1, distance(from, to) / cycle));
  };

  const c = s / cycle;
  const bob = -Math.cos(c * Math.PI * 4);
  const pelvis = [base[0], fig.leg * 0.945 + 0.016 * bob * energy, base[2]];
  const lean = 0.07 * energy;
  const pose = { pelvis, yaw, lean, headTilt: 0, footL: footAt(-1, 0), footR: footAt(1, 0.5) };
  const shoulder = shoulderOf(fig, pose);
  const hand = (side, phase) => {
    const a = 0.55 * energy * Math.cos((c + phase) * Math.PI * 2) * -1;
    const reach = fig.arm * (0.97 - 0.07 * Math.max(0, Math.sin(a)) * energy);
    const dir = add(scale(UP, -Math.cos(a)), scale(forward, Math.sin(a) + 0.03));
    return add(addScaled(shoulder, normalize(dir), reach), scale(right, side * 0.06));
  };
  // Each arm swings against the leg on its own side.
  pose.handL = hand(-1, 0);
  pose.handR = hand(1, 0.5);
  return pose;
}

// Blend two poses channel by channel. `k` is one number or per-channel overrides { yaw, pelvis, ... }.
export function blendPose(a, b, k) {
  const w = (name) => (typeof k === "number" ? k : k[name] ?? k.all ?? 0);
  const out = {};
  for (const name of ["pelvis", "footL", "footR", "handL", "handR"]) out[name] = mix(a[name], b[name], w(name));
  for (const name of ["yaw", "lean", "headTilt", "kneeLift"]) out[name] = lerp(a[name] || 0, b[name] || 0, w(name));
  return out;
}

// ---- figures off their feet -------------------------------------------------------------------------

const JOINT_NAMES = [
  "pelvis", "chest", "shoulder", "head", "shoulderL", "shoulderR", "hipL", "hipR",
  "kneeL", "footL", "toeL", "kneeR", "footR", "toeR", "elbowL", "handL", "elbowR", "handR",
];

// The body's own axes, worked out again from where its joints ended up.
function reframe(joints) {
  const spine = normalize(sub(joints.chest, joints.pelvis));
  let right = sub(joints.hipR, joints.hipL);
  if (Math.hypot(right[0], right[1], right[2]) < 1e-5) right = sub(joints.handR, joints.handL);
  right = normalize(sub(right, scale(spine, dot(right, spine))));
  return { ...joints, spine, right, forward: cross(right, spine) };
}

// Blend two solved figures joint by joint: used to tip a standing figure flat, or peel a flat one up.
export function blendJoints(a, b, k) {
  const out = { ...b };
  for (const name of JOINT_NAMES) out[name] = mix(a[name], b[name], k);
  out.gaze = normalize(mix(a.gaze, b.gaze, k));
  out.face = k < 0.5 ? a.face : b.face;
  out.fold = lerp(a.fold || 0, b.fold || 0, k);
  return reframe(out);
}

// A figure lying on the ground: feet where given, body stretched out along `dir` (a unit vector on
// the ground, from the feet toward the head). Legs and arms are elastic here: they reach whatever
// they are told to. options: pelvis (else one leg-length from the feet), handL / handR (else by the
// sides), lift (height above the ground), gaze, face.
export function layFigure(fig, feetL, feetR, dir, options = {}) {
  const lift = options.lift ?? 0.006;
  const flat = (p) => [p[0], lift, p[2]];
  const side = [dir[2], 0, -dir[0]]; // the lying figure's right, when it lies on its back
  const feet = mix(feetL, feetR, 0.5);
  const pelvis = flat(options.pelvis || addScaled(feet, dir, fig.leg * 0.97));
  const chest = addScaled(pelvis, dir, fig.torso);
  const shoulder = addScaled(pelvis, dir, fig.torso - fig.shoulderDrop);
  const hipL = addScaled(pelvis, side, -fig.hipW);
  const hipR = addScaled(pelvis, side, fig.hipW);
  const shoulderL = addScaled(shoulder, side, -fig.shoulderW);
  const shoulderR = addScaled(shoulder, side, fig.shoulderW);
  const handL = flat(options.handL || add(addScaled(shoulderL, dir, -fig.arm * 0.9), scale(side, -0.13)));
  const handR = flat(options.handR || add(addScaled(shoulderR, dir, -fig.arm * 0.9), scale(side, 0.13)));
  const footL = flat(feetL);
  const footR = flat(feetR);
  return {
    pelvis, chest, shoulder, shoulderL, shoulderR, hipL, hipR,
    head: add(addScaled(chest, dir, fig.headR), [0, options.headLift ?? 0, 0]),
    kneeL: mix(hipL, footL, 0.5), kneeR: mix(hipR, footR, 0.5), footL, footR,
    toeL: add(footL, [0, options.toesUp ? fig.foot : 0, 0]), toeR: add(footR, [0, options.toesUp ? fig.foot : 0, 0]),
    elbowL: mix(shoulderL, handL, 0.5), elbowR: mix(shoulderR, handR, 0.5), handL, handR,
    spine: dir, right: side, forward: [0, 1, 0],
    gaze: options.gaze || [0, 1, 0], face: options.face, fold: 0,
  };
}

// Every joint of a solved figure passed through a function (for example a shadow cast on the ground).
export function mapJoints(joints, fn) {
  const out = { ...joints };
  for (const name of JOINT_NAMES) out[name] = fn(joints[name]);
  return reframe(out);
}
