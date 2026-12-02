// Clipping audit: does any part of a stick figure pass through a solid thing? Clips describe
// their solids as simple colliders; tests run this on every frame so a figure never sinks into a
// chair or walks through a table.
//
// Colliders: { name, type: "box", center, half }  (axis-aligned)
//            { name, type: "bar", a, b, r }       (a rod: chair leg, rail, pole)

import { clamp, dot, mix, sub } from "./math.js";

function segmentDistance(p1, q1, p2, q2) {
  const d1 = sub(q1, p1);
  const d2 = sub(q2, p2);
  const r = sub(p1, p2);
  const a = dot(d1, d1);
  const e = dot(d2, d2);
  const f = dot(d2, r);
  let s = 0;
  let t = 0;
  if (a > 1e-12 && e > 1e-12) {
    const b = dot(d1, d2);
    const c = dot(d1, r);
    const denom = a * e - b * b;
    s = denom > 1e-12 ? clamp((b * f - c * e) / denom, 0, 1) : 0;
    t = (b * s + f) / e;
    if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
  } else if (a > 1e-12) {
    s = clamp(-dot(d1, r) / a, 0, 1);
  } else if (e > 1e-12) {
    t = clamp(f / e, 0, 1);
  }
  const c1 = mix(p1, q1, s);
  const c2 = mix(p2, q2, t);
  return Math.hypot(c1[0] - c2[0], c1[1] - c2[1], c1[2] - c2[2]);
}

function pointBoxDistance(p, box) {
  let outside = 0;
  let inside = Infinity;
  for (let i = 0; i < 3; i++) {
    const d = Math.abs(p[i] - box.center[i]) - box.half[i];
    if (d > 0) outside += d * d;
    inside = Math.min(inside, -d);
  }
  return outside > 0 ? Math.sqrt(outside) : -inside; // negative when inside
}

// Returns a list of problems such as "left shin in chair seat (12 mm)". Empty means clean.
// `body` is the figure's outfit (see cast.js), so the thickness of a torso and of trouser legs counts.
export function auditFigure(fig, joints, colliders, tolerance = 0.008, body = null) {
  const legR = body && body.bottom && body.bottom.legs ? clamp(fig.hipW * 0.95, 0.046, 0.07) : 0;
  const shinR = body && body.bottom && body.bottom.legs === "long" ? legR * 0.8 : 0;
  // The torso is checked as a rod as thick as the body is deep, from the hips to the base of the neck.
  const torsoR = body ? Math.min(...body.rings.map((r) => r[1])) * 0.9 : 0;
  const neckBase = body ? mix(joints.chest, joints.pelvis, fig.neck / Math.max(fig.torso, 1e-6)) : joints.chest;
  const limbs = [
    ["torso", joints.pelvis, neckBase, torsoR],
    ["left thigh", joints.hipL, joints.kneeL, legR], ["left shin", joints.kneeL, joints.footL, shinR],
    ["right thigh", joints.hipR, joints.kneeR, legR], ["right shin", joints.kneeR, joints.footR, shinR],
    ["left foot", joints.footL, joints.toeL, 0], ["right foot", joints.footR, joints.toeR, 0],
    ["left upper arm", joints.shoulderL, joints.elbowL, 0], ["left forearm", joints.elbowL, joints.handL, 0],
    ["right upper arm", joints.shoulderR, joints.elbowR, 0], ["right forearm", joints.elbowR, joints.handR, 0],
  ];
  const problems = [];
  const report = (part, solid, depth) => {
    if (depth > tolerance) problems.push(`${part} in ${solid.name} (${Math.round(depth * 1000)} mm)`);
  };
  // Its own arms must not pass through its head, nor its forearms through its body.
  for (const [name, a, b] of limbs.filter(([part]) => part.includes("arm"))) {
    const depth = fig.headR * 0.85 - segmentDistance(a, b, joints.head, joints.head);
    if (depth > tolerance) problems.push(`${name} in own head (${Math.round(depth * 1000)} mm)`);
  }
  if (body) {
    const [w, dpt] = body.rings[1];
    const front = [joints.spine[1] * joints.right[2] - joints.spine[2] * joints.right[1], joints.spine[2] * joints.right[0] - joints.spine[0] * joints.right[2], joints.spine[0] * joints.right[1] - joints.spine[1] * joints.right[0]];
    for (const [name, a, b] of limbs.filter(([part]) => part.includes("forearm"))) {
      let deepest = 0;
      for (let i = 0; i <= 8; i++) {
        const p = sub(mix(a, b, i / 8), joints.pelvis);
        const along = dot(p, joints.spine);
        if (along < 0.03 || along > fig.torso - fig.neck - 0.03) continue;
        // 1 on the surface of the body's oval, 0 on its axis.
        const q = Math.hypot(dot(p, joints.right) / w, dot(p, front) / dpt);
        deepest = Math.max(deepest, (0.55 - q) * dpt);
      }
      if (deepest > tolerance) problems.push(`${name} in own body (${Math.round(deepest * 1000)} mm)`);
    }
  }
  for (const solid of colliders) {
    if (solid.type === "box") {
      for (const [name, a, b, r] of limbs) {
        let deepest = 0;
        for (let i = 0; i <= 12; i++) deepest = Math.max(deepest, r - pointBoxDistance(mix(a, b, i / 12), solid));
        report(name, solid, deepest);
      }
      report("head", solid, fig.headR - pointBoxDistance(joints.head, solid));
    } else {
      for (const [name, a, b, r] of limbs) report(name, solid, r + solid.r - segmentDistance(a, b, solid.a, solid.b));
      report("head", solid, fig.headR + solid.r - segmentDistance(joints.head, joints.head, solid.a, solid.b));
    }
  }
  return problems;
}
