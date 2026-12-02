// Balance controller for an active ragdoll (Euphoria-style, simplified):
//  - capture point (pelvis position + velocity * sqrt(height / g)) says where the body must put
//    a foot to stop falling;
//  - close to the feet: just sway back (the pelvis support absorbs it);
//  - further: stagger — step the nearer-to-falling foot to the capture point, then the other;
//  - too far / too tilted: fall — support lets go, hands go out, chin tucks; lie a moment, then
//    sit up and stand (support ramps back in under a rising crouch pose).
//
// The animation side is a handful of pose builders (stand, step, brace, crouch) solved with the
// figure IK, so the physical body always chases a believable human pose.

import { solvePose } from "../../../show/figure.js";

const G = 15;
const STEP_TIME = 0.24; // s per step
const STEP_START = 0.16; // m capture-point offset that triggers a step
const FALL_OFFSET = 0.95; // m: can't step that far
const FALL_TILT = 0.95; // rad torso tilt
const DOWN_TIME = 0.9; // s lying still before getting up
const GETUP_TIME = 2.2; // s: push up / sit up → kneel / crouch → stand

const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const smooth = (t) => t * t * (3 - 2 * t);

// Joint sets mix positions and directions; only positions move with the ground.
const DIRECTIONS = new Set(["spine", "right", "forward"]);
// Each leg stands on the ground under its own foot (slopes); the rest rides on the pelvis's.
const LEG = { footL: "footL", kneeL: "footL", footR: "footR", kneeR: "footR" };
function lift(J, g, groundAt) {
  if (!groundAt) return J;
  const out = {};
  for (const k in J) {
    const v = J[k];
    if (DIRECTIONS.has(k) || !Array.isArray(v)) out[k] = v;
    else if (LEG[k]) {
      const f = J[LEG[k]];
      const gf = groundAt(f[0], f[2]);
      out[k] = [v[0], v[1] + (k.startsWith("knee") ? (gf + g) / 2 : gf), v[2]];
    } else out[k] = [v[0], v[1] + g, v[2]];
  }
  return out;
}

// groundAt(x, z): floor height under the body (the pond bowl dips below 0).
export function createBalance(rd, fig, { yaw = 0, x = 0, z = 0, groundAt = null } = {}) {
  const right = (y) => [Math.cos(y), 0, -Math.sin(y)];
  const fwd = (y) => [Math.sin(y), 0, Math.cos(y)];
  const r0 = right(yaw);
  const b = {
    state: "stand",
    t: 0,
    yaw,
    feet: {
      L: [x - r0[0] * fig.stance, 0, z - r0[2] * fig.stance],
      R: [x + r0[0] * fig.stance, 0, z + r0[2] * fig.stance],
    },
    step: null, // { foot: "L"|"R", from, to, t }
    strength: 1,
    falls: 0,
    lastPose: null,
  };

  // ---- pose builders -----------------------------------------------------------------------------
  function standJoints(feet, bend = 0, lean = 0, armsOut = 0, headTilt = 0) {
    const r = right(b.yaw);
    const f = fwd(b.yaw);
    const midFeet = lerp3(feet.L, feet.R, 0.5);
    const h = fig.leg * (0.965 - bend * 0.45);
    const pelvis = [midFeet[0], Math.max(midFeet[1], 0) + h, midFeet[2]];
    const sh = [pelvis[0], pelvis[1] + fig.torso - fig.shoulderDrop, pelvis[2]];
    // Hands: hang (armsOut 0) → reach forward-down to brace a fall (1).
    const hang = (side) => [sh[0] + r[0] * side * 0.16, sh[1] - fig.arm * 0.95, sh[2] + r[2] * side * 0.16];
    const brace = (side) => [sh[0] + r[0] * side * 0.22 + f[0] * fig.arm * 0.75, sh[1] - fig.arm * 0.45, sh[2] + r[2] * side * 0.22 + f[2] * fig.arm * 0.75];
    return solvePose(fig, {
      pelvis,
      yaw: b.yaw,
      lean,
      headTilt,
      footL: feet.L,
      footR: feet.R,
      handL: lerp3(hang(-1), brace(-1), armsOut),
      handR: lerp3(hang(1), brace(1), armsOut),
    });
  }

  // Getting up like a person (not a plank pivoting on its heels):
  //  face down: push up onto hands and knees → kneel on one knee → stand;
  //  face up:   sit up (hands behind) → crouch → stand.
  // k runs 0 → 1 over GETUP_TIME; `root` is where the hips are on the ground.
  function getUpJoints(k, prone, root0) {
    const f = fwd(b.yaw);
    const r = right(b.yaw);
    // The hips travel over the feet as you rise (forward when sitting up, back over the knees
    // when pushing up from face down) instead of the feet being dragged under the hips.
    const shift = prone ? -0.22 : fig.leg * 0.62;
    const phase = k < 0.35 ? 0 : smooth(Math.min(1, (k - 0.35) / 0.4));
    const root = [root0[0] + f[0] * shift * phase, 0, root0[2] + f[2] * shift * phase];
    const at = (along, side, y) => [root0[0] + f[0] * along + r[0] * side, y, root0[2] + f[2] * along + r[2] * side];
    const pose = (pelvisY, lean, feet, hands, headTilt = 0, kneeLift = 0) =>
      solvePose(fig, {
        pelvis: [root[0], pelvisY, root[2]],
        yaw: b.yaw,
        lean,
        headTilt,
        kneeLift,
        footL: feet[0],
        footR: feet[1],
        handL: hands[0],
        handR: hands[1],
      });
    const s = fig.stance;
    const L = fig.leg;
    const handY = L * 0.965 + fig.torso - fig.shoulderDrop - fig.arm * 0.95;
    const standAt = shift;
    const stand = pose(L * 0.965, 0, [at(standAt, -s, 0), at(standAt, s, 0)], [at(standAt, -0.18, handY), at(standAt, 0.18, handY)]);
    let a;
    let c;
    if (prone) {
      // hands and knees: shins on the ground behind, hands under the shoulders
      a = pose(L * 0.52, 1.25, [at(-L * 0.55, -s, 0.02), at(-L * 0.55, s, 0.02)], [at(fig.torso * 0.95, -0.2, 0), at(fig.torso * 0.95, 0.2, 0)], -0.3, 0.8);
      // one knee up: left foot planted forward, right shin still down; hand on the knee
      c = pose(L * 0.62, 0.45, [at(shift + 0.3, -s, 0), at(shift - L * 0.45, s, 0.02)], [at(shift + 0.32, -0.16, L * 0.5), at(shift + 0.05, 0.22, L * 0.45)], 0, 0.4);
    } else {
      // sitting up: feet out in front, hands behind on the ground
      a = pose(0.16, 0.15, [at(L * 0.75, -s, 0), at(L * 0.75, s, 0)], [at(-0.25, -0.24, 0), at(-0.25, 0.24, 0)], 0.2, 0.6);
      // crouch: feet pulled under, leaning forward, hands on knees
      c = pose(L * 0.5, 0.75, [at(shift + 0.1, -s, 0), at(shift + 0.1, s, 0)], [at(shift + 0.3, -0.18, L * 0.45), at(shift + 0.3, 0.18, L * 0.45)], 0.1, 0.9);
    }
    const blend = (A, B, t) => {
      const out = {};
      for (const key of Object.keys(A)) {
        const va = A[key];
        const vb = B[key];
        out[key] = Array.isArray(va) && va.length === 3 && typeof va[0] === "number" ? lerp3(va, vb, t) : t < 0.5 ? va : vb;
      }
      return out;
    };
    if (k < 0.35) return blend(a, a, 0);
    if (k < 0.65) return blend(a, c, smooth((k - 0.35) / 0.3));
    return blend(c, stand, smooth((k - 0.65) / 0.35));
  }

  // ---- per tick -----------------------------------------------------------------------------------
  // anim: joints the character's own animation wants this tick (walking, idling…). While standing,
  // the body simply chases it; a big enough disturbance hands control to the balance steps.
  // Something hit the body: physics from now until it has settled again.
  b.disturb = () => {
    b.disturbed = true;
    b.calm = 0;
    rd.setKinematic(false);
  };

  b.update = (dt, { desiredYaw = null, anim = null } = {}) => {
    b.t += dt;
    const p = rd.pelvisPos();
    const v = rd.pelvisVel();
    const tilt = Math.acos(Math.max(-1, Math.min(1, rd.torsoUp()[1])));
    const g = groundAt ? groundAt(p[0], p[2]) : 0;
    const h = Math.max(0.3, p[1] - g);
    const w = Math.sqrt(h / G);
    const cp = [p[0] + v[0] * w, 0, p[2] + v[2] * w];
    if (anim && b.state === "stand" && !b.disturbed) {
      b.feet = { L: anim.footL.slice(), R: anim.footR.slice() };
      b.yaw = Math.atan2(anim.forward[0], anim.forward[2]);
    }
    const support = lerp3(b.feet.L, b.feet.R, 0.5);
    const off = Math.hypot(cp[0] - support[0], cp[2] - support[2]);
    if (desiredYaw !== null && b.state === "stand") b.yaw = desiredYaw;

    // Animated and undisturbed: keyframe the body onto the animation (running people's capture
    // point is far ahead of their feet — that's walking, not falling).
    if (anim && b.state === "stand" && !b.disturbed) {
      rd.setKinematic(true);
      rd.moveTo(anim, dt);
      b.lastPose = anim;
      return anim;
    }
    rd.setKinematic(false);

    let J;
    let motor = 1;
    let strength = 1;
    switch (b.state) {
      case "stand":
      case "stagger": {
        // Just got up: wobbly but not falling straight back down (unless it's really bad).
        const grace = b.state === "stand" && b.t < (b.graceUntil ?? 0);
        if ((off > FALL_OFFSET || tilt > FALL_TILT) && !(grace && off < FALL_OFFSET * 1.6 && tilt < 1.3)) {
          b.state = "fall";
          b.t = 0;
          b.falls++;
          break;
        }
        if (!b.step && off > STEP_START) {
          // Step with the foot whose move gets the base under the capture point soonest.
          const dL = Math.hypot(cp[0] - b.feet.L[0], cp[2] - b.feet.L[2]);
          const dR = Math.hypot(cp[0] - b.feet.R[0], cp[2] - b.feet.R[2]);
          const foot = dL > dR ? "L" : "R";
          const other = foot === "L" ? b.feet.R : b.feet.L;
          // Land so that the two feet straddle the capture point (a stance-width apart).
          const r = right(b.yaw);
          const side = foot === "L" ? -1 : 1;
          let to = [cp[0] + r[0] * side * fig.stance, 0, cp[2] + r[2] * side * fig.stance];
          // A single step reaches at most ~0.6 m from the standing foot.
          const reach = Math.hypot(to[0] - other[0], to[2] - other[2]);
          if (reach > 0.62) to = lerp3(other, to, 0.62 / reach);
          b.step = { foot, from: b.feet[foot].slice(), to, t: 0 };
          b.state = "stagger";
        }
        if (b.step) {
          b.step.t += dt / STEP_TIME;
          const k = Math.min(1, b.step.t);
          const f = lerp3(b.step.from, b.step.to, smooth(k));
          f[1] = Math.sin(k * Math.PI) * 0.12;
          b.feet[b.step.foot] = f;
          if (k >= 1) {
            b.feet[b.step.foot][1] = 0;
            b.step = null;
          }
        } else if (b.state === "stagger" && off < 0.08 && rd.speed() < 0.35) {
          b.state = "stand";
          b.calm = 0;
        }
        // Back on their feet and calm for a moment: hand back to the animation.
        if (b.state === "stand" && b.disturbed) {
          b.calm = (b.calm || 0) + dt;
          if (b.calm > 0.4 && rd.speed() < 0.25) {
            b.disturbed = false;
            b.recovered = true; // the owner re-plans from where the body ended up
          }
        }
        // Arms flail out a little while staggering.
        J = standJoints(b.feet, b.state === "stagger" ? 0.12 : 0, 0, b.state === "stagger" ? Math.min(0.5, off) : 0);
        break;
      }
      case "fall": {
        // Let go: support fades fast, motors soften into a brace (hands out, chin tucked).
        strength = Math.max(0, 1 - b.t / 0.12);
        motor = 0.45;
        J = standJoints(b.feet, 0.35, 0.2, 1, 0.4);
        if (b.t > 0.6 && rd.speed() < 0.4 && p[1] - g < 0.55) {
          b.state = "down";
          b.t = 0;
        }
        break;
      }
      case "down": {
        strength = 0;
        motor = 0.15;
        J = b.lastPose || standJoints(b.feet, 0.5, 0.2, 1, 0.4);
        if (b.t > DOWN_TIME) {
          // Which way are we lying? The chest's facing tells face-down from face-up; the head's
          // direction from the hips gives the way to get up.
          const J = rd.joints();
          const head = [J.head[0] - J.pelvis[0], J.head[2] - J.pelvis[2]];
          const chestFacing = rd.chestFacing();
          b.prone = chestFacing[1] < 0;
          const toHead = Math.atan2(head[0], head[1]);
          b.yaw = b.prone ? toHead : toHead + Math.PI; // face up: you sit up facing your feet
          b.getUpRoot = [p[0], 0, p[2]];
          const r = right(b.yaw);
          b.feet = {
            L: [p[0] - r[0] * fig.stance, 0, p[2] - r[2] * fig.stance],
            R: [p[0] + r[0] * fig.stance, 0, p[2] + r[2] * fig.stance],
          };
          b.state = "getUp";
          b.t = 0;
        }
        break;
      }
      case "getUp": {
        const k = Math.min(1, b.t / GETUP_TIME);
        // Muscles first (the pose forms, ramping in so limbs don't snap), then the support lifts
        // the body into it.
        motor = 0.3 + 0.7 * smooth(Math.min(1, k / 0.25));
        strength = k < 0.3 ? 0.25 + k : 0.55 + 0.45 * smooth((k - 0.3) / 0.7);
        J = getUpJoints(k, b.prone, b.getUpRoot);
        if (k >= 1) {
          // Standing where the get-up put the feet (not where we lay).
          b.feet = { L: [J.footL[0], 0, J.footL[2]], R: [J.footR[0], 0, J.footR[2]] };
          b.state = "stand";
          b.t = 0;
          b.calm = 0;
          b.graceUntil = b.t + 0.8;
        }
        break;
      }
      default:
        break;
    }
    if (!J) J = standJoints(b.feet);
    b.lastPose = J;
    J = lift(J, g, groundAt);
    b.strength = strength;
    const RT = rd.drive(J, motor);
    rd.support(J, RT, strength, dt);
    return J;
  };

  return b;
}
