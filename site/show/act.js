// Acting. A performance is a list of cues ("walk there", "look at that", "put this arm so") for
// one character; this module turns it into a pose for any moment. Three things happen on their own:
// feet step to follow wherever the body is taken, arms swing against the legs unless a cue holds
// them, and every move is timed and eased by the character's rhythm, so the same cue plays
// differently on different people.
//
// Cues, each { t, do, ... }:
//   walk   to:[x,z] via?:[[x,z]] speed? keepFacing?   go there (keepFacing: without turning)
//   turn   to:yaw | toward:[x,z]  dur?                face a direction
//   body   lean? crouch? kneel? dur?                  lean forward (rad), sink (m), kneel (0..1)
//   sit    seat:[x,y,z] yaw                           sit down there;  stand: get up again
//   hop    height? dur?                               a small jump on the spot
//   look   at:[x,y,z] | (t)=>[x,y,z] | null  dur?     turn the head (null: straight ahead)
//   arm    side:"L"|"R"|"both"  pose:name|object dur? hold an arm pose ("swing" gives it back)
//   habit  on:0..1                                    the character's idle habit, while waiting
//   face   smile? open? eyes? brow? dur?                    expression (see figure.js); blinking is automatic

import { TAU, add, addScaled, clamp, distance, hash, lerp, mix, normalize, saturate, scale, smoothstep, sub } from "./math.js";
import { facing, makePath, swing } from "./figure.js";

const UP = [0, 1, 0];

// Arm poses. `at` is where the hand goes, as [outward, up, forward] in arm lengths from the
// shoulder; `pelvis` / `head` place it relative to those instead (metres / head radii).
// `pole` is where the elbow points, same axes. `wave` adds a back-and-forth.
export const ARM_POSES = {
  hang: { at: [0.19, -0.95, 0.03] },
  pocket: { pelvis: [0.11, 0.02, 0.06], pole: [0.4, 0, -1] },
  hip: { pelvis: [0.13, 0.1, 0.0], pole: [1, 0, -0.5] },
  up: { at: [0.75, 0.65, 0.08], pole: [1, -0.3, 0] },
  wave: { at: [0.74, 0.58, 0.1], pole: [1, -0.6, 0], wave: { amp: [0.2, 0.06, 0], freq: 2.6 } },
  bigWave: { at: [0.8, 0.58, 0.08], pole: [1, -0.5, 0], wave: { amp: [0.2, 0.1, 0], freq: 2.1 } },
  hail: { at: [0.38, 0.12, 0.9], pole: [0.3, -1, 0], wave: { amp: [0, 0.07, 0], freq: 2.2 } },
  halfUp: { at: [0.28, -0.1, 0.5], pole: [0.2, -1, -0.3] },
  watch: { at: [-0.12, -0.42, 0.55], pole: [1, -0.2, 0] },
  out: { at: [0.72, -0.5, 0.25], pole: [0.2, -1, -0.5] },
  reach: { at: [0.18, 0.2, 0.95], pole: [0.2, -1, 0] },
  sky: { at: [0.71, 0.69, -0.05], pole: [1, -0.3, 0] },
  chest: { at: [-0.08, -0.2, 0.42], pole: [0.8, -0.6, -0.2] },
  onHead: { head: [0.98, 0.62, 0.1], pole: [1, 0.2, -0.2] },
  scratch: { head: [0.5, 1.08, -0.15], pole: [1, 0.3, -0.3], wave: { amp: [0.05, 0, 0.05], freq: 3.2 } },
  brow: { head: [0.8, 0.5, 1.0], pole: [1, 0.1, 0] },
  lap: { pelvis: [0.08, 0.06, 0.3] },
  knees: { pelvis: [0.1, 0.12, 0.36] },
  run: { at: [0.12, -0.5, 0.3], pole: [0.2, 0, -1] },
  carry: { at: [0.34, -0.9, 0.04] },
  cross: { at: [-0.3, -0.34, 0.36], pole: [0.8, -0.7, 0.1] }, // arms folded
  span: { at: [0.92, 0.12, 0.3], pole: [0.2, -1, 0] }, // arms wide, measuring
  down: { at: [0.3, -0.75, 0.5], pole: [0.4, 0, -1] }, // pointing at something low in front
  chase: { at: [0.45, 0.28, 0.82], pole: [0.3, -1, 0], wave: { amp: [0, 0.16, 0], freq: 2.4 } },
};

const DEFAULT_RHYTHM = {
  tempo: 1, // how fast moves are made
  snap: 0.4, // 0: eases in and out, 1: darts and settles
  overshoot: 0.08, // how far a move swings past its mark
  walkSpeed: 1.25,
  accel: 0.4, // seconds to get going and to stop
  stride: 1, // step length
  lift: 1, // how high the feet come off the ground
  bounce: 0.3, // spring in the step
  armSwing: 1,
  habit: "still",
};

function wrapAngle(a) {
  let d = a % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

// A channel is a stack of timed keys; each blends in over whatever was underneath it.
class Channel {
  constructor(base, blend) {
    this.keys = [{ t: -Infinity, dur: 0, value: base }];
    this.blend = blend;
  }
  set(t, dur, value) {
    this.keys.push({ t, dur: Math.max(dur, 1e-3), value });
    this.keys.sort((a, b) => a.t - b.t);
  }
  at(t, ease, resolve = (v) => v) {
    let i = this.keys.length - 1;
    while (i > 0 && this.keys[i].t > t) i--;
    return this.eval(i, t, ease, resolve);
  }
  eval(i, t, ease, resolve) {
    const key = this.keys[i];
    const value = resolve(typeof key.value === "function" ? key.value(t) : key.value, key);
    if (i === 0) return value;
    const u = (t - key.t) / key.dur;
    if (u >= 1) return value;
    return this.blend(this.eval(i - 1, t, ease, resolve), value, ease(u));
  }
}

export function perform(fig, character, cues, { start = [0, 0], yaw = 0, duration = 12 } = {}) {
  const rhythm = { ...DEFAULT_RHYTHM, ...character.rhythm };
  const posture = { lean: 0, crouch: 0, ...character.posture };
  const tempo = rhythm.tempo;
  const stance = fig.stance;

  const ease = (u) => {
    const k = saturate(u);
    const smooth = k * k * (3 - 2 * k);
    const out = 1 - (1 - smooth) ** 2.4; // leaves quickly, settles softly
    return lerp(smooth, out, rhythm.snap) + rhythm.overshoot * Math.sin(Math.PI * k) * (1 - k) * 1.8;
  };
  const gentle = (u) => smoothstep(0, 1, u);

  // ---- where the body is ---------------------------------------------------------------------
  const segments = [];
  const yawCh = new Channel(yaw, (a, b, w) => a + wrapAngle(b - a) * w);
  const rootAt = (t) => {
    let pos = [start[0], 0, start[1]];
    for (const seg of segments) {
      if (seg.t0 > t) break;
      pos = seg.path.at(seg.travelled(Math.min(t, seg.t1) - seg.t0));
    }
    return pos;
  };
  const sorted = cues.slice().sort((a, b) => a.t - b.t);
  for (const cue of sorted) {
    if (cue.do === "walk") {
      const from = rootAt(cue.t);
      const last = segments[segments.length - 1];
      if (last && last.t1 > cue.t) last.t1 = cue.t;
      const path = makePath([[from[0], from[2]], ...(cue.via || []), cue.to]);
      const v = cue.speed || rhythm.walkSpeed;
      let ramp = rhythm.accel;
      if (path.length / v < ramp) ramp = path.length / v;
      const total = path.length / v + ramp;
      const travelled = (tau) => {
        if (tau <= 0) return 0;
        if (tau >= total) return path.length;
        if (tau < ramp) return (v * tau * tau) / (2 * ramp);
        if (tau > total - ramp) return path.length - (v * (total - tau) ** 2) / (2 * ramp);
        return v * (tau - ramp / 2);
      };
      const seg = { t0: cue.t, t1: cue.t + total, path, travelled };
      segments.push(seg);
      if (!cue.keepFacing) yawCh.set(cue.t, 0.35 / tempo, (t) => path.yaw(travelled(Math.min(t, seg.t1) - seg.t0)));
      cue.end = seg.t1;
    } else if (cue.do === "turn") {
      const here = rootAt(cue.t);
      const to = cue.toward ? Math.atan2(cue.toward[0] - here[0], cue.toward[1] - here[2]) : cue.to;
      yawCh.set(cue.t, (cue.dur || 0.5) / tempo, to);
    } else if (cue.do === "sit") {
      yawCh.set(cue.t, 0.6 / tempo, cue.yaw);
    }
  }
  const yawAt = (t) => yawCh.at(t, gentle);

  // ---- everything else, as channels ------------------------------------------------------------
  const num = (base) => new Channel(base, lerp);
  const mood = { smile: 0, open: 0, eyes: 1, brow: 0, ...character.face };
  const face = { smile: num(mood.smile), open: num(mood.open), eyes: num(mood.eyes), brow: num(mood.brow) };
  const body = { lean: num(posture.lean), crouch: num(posture.crouch), kneel: num(0), seat: num(0), habit: num(0) };
  let seatPos = null;
  const lookCh = new Channel(null, mix);
  // Arms blend by swinging round the shoulder, not by sliding the hand in a straight line (which
  // would drag it through the body).
  let pivot = [0, 0, 0];
  let sweep = [0, 0, 1]; // the direction an arm passes through when it has to go the long way round
  const blendArm = (a, b, w) => {
    const va = sub(a.hand, pivot);
    const vb = sub(b.hand, pivot);
    const la = Math.hypot(va[0], va[1], va[2]);
    const lb = Math.hypot(vb[0], vb[1], vb[2]);
    const na = scale(va, 1 / Math.max(la, 1e-6));
    const nb = scale(vb, 1 / Math.max(lb, 1e-6));
    const cos = clamp(na[0] * nb[0] + na[1] * nb[1] + na[2] * nb[2], -1, 1);
    const angle = Math.acos(cos);
    const slerp = (p, q, k) => {
      const c = clamp(p[0] * q[0] + p[1] * q[1] + p[2] * q[2], -1, 1);
      const a = Math.acos(c);
      if (a < 1e-3) return p;
      return add(scale(p, Math.sin((1 - k) * a) / Math.sin(a)), scale(q, Math.sin(k * a) / Math.sin(a)));
    };
    let dir;
    if (angle < 1e-3) dir = na;
    else if (angle > 2.5) {
      // Nearly opposite (hanging down to raised up): go round by way of forward-and-outward,
      // the way an arm actually lifts, in two halves.
      const via = normalize(sub(sweep, scale(na, sweep[0] * na[0] + sweep[1] * na[1] + sweep[2] * na[2])));
      dir = w < 0.5 ? slerp(na, via, w * 2) : slerp(via, nb, w * 2 - 1);
    } else dir = slerp(na, nb, w);
    return { hand: addScaled(pivot, dir, lerp(la, lb, w)), pole: mix(a.pole, b.pole, w) };
  };
  const arms = { L: new Channel("swing", blendArm), R: new Channel("swing", blendArm) };
  const hops = [];
  const placed = []; // footsteps asked for by cues (sitting down), and when stepping is suspended
  const locks = [];
  for (const cue of sorted) {
    const dur = (base) => (cue.dur ?? base) / tempo;
    if (cue.do === "body") {
      if (cue.lean !== undefined) body.lean.set(cue.t, dur(0.5), posture.lean + cue.lean);
      if (cue.crouch !== undefined) body.crouch.set(cue.t, dur(0.5), posture.crouch + cue.crouch);
      if (cue.kneel !== undefined) body.kneel.set(cue.t, dur(0.55), cue.kneel);
    } else if (cue.do === "sit") {
      seatPos = cue.seat;
      const { forward, right } = facing(cue.yaw);
      const spot = (side) => add(add([cue.seat[0], 0, cue.seat[2]], scale(forward, 0.42)), scale(right, side * 0.09));
      placed.push({ foot: 0, t0: cue.t + 0.05, t1: cue.t + 0.05 + 0.4 / tempo, to: spot(-1), yaw: cue.yaw });
      placed.push({ foot: 1, t0: cue.t + 0.1 + 0.4 / tempo, t1: cue.t + 0.1 + 0.8 / tempo, to: spot(1), yaw: cue.yaw });
      locks.push({ t0: cue.t, t1: Infinity });
      body.seat.set(cue.t + 0.45 / tempo, 0.9 / tempo, 1);
      body.lean.set(cue.t + 0.4 / tempo, 0.45 / tempo, posture.lean + 0.45);
      body.lean.set(cue.t + 0.95 / tempo, 0.5 / tempo, posture.lean + (cue.lean ?? -0.05));
    } else if (cue.do === "stand") {
      body.seat.set(cue.t, dur(0.7), 0);
      body.kneel.set(cue.t, dur(0.6), 0);
      body.crouch.set(cue.t, dur(0.6), posture.crouch);
      for (const lock of locks) if (lock.t1 > cue.t) lock.t1 = cue.t;
    } else if (cue.do === "hop") {
      hops.push({ t: cue.t, dur: (cue.dur || 0.42) / Math.sqrt(tempo), height: cue.height || 0.16 });
    } else if (cue.do === "look") {
      lookCh.set(cue.t, dur(0.3), cue.at || null);
    } else if (cue.do === "arm") {
      for (const side of cue.side === "both" || !cue.side ? ["L", "R"] : [cue.side]) arms[side].set(cue.t, dur(0.42), cue.pose);
    } else if (cue.do === "face") {
      for (const part of ["smile", "open", "eyes", "brow"]) if (cue[part] !== undefined) face[part].set(cue.t, dur(0.25), cue[part]);
    } else if (cue.do === "habit") {
      body.habit.set(cue.t, dur(0.6), cue.on ?? 1);
    }
  }
  const airAt = (t) => {
    let y = 0;
    for (const hop of hops) {
      const u = (t - hop.t) / hop.dur;
      if (u > 0 && u < 1) y += hop.height * 4 * u * (1 - u);
    }
    return y;
  };

  // ---- footsteps: simulated once, then looked up -------------------------------------------------
  const steps = [[], []];
  {
    const dt = 1 / 90;
    const home = (t, side) => addScaled(rootAt(t), facing(yawAt(t)).right, side * stance);
    const feet = [home(0, -1), home(0, 1)];
    const feetYaw = [yawAt(0), yawAt(0)];
    let busyUntil = -1;
    let lastFoot = 1;
    const queue = placed.slice().sort((a, b) => a.t0 - b.t0);
    for (let t = 0; t < duration; t += dt) {
      while (queue.length && queue[0].t0 <= t) {
        const p = queue.shift();
        steps[p.foot].push({ t0: p.t0, t1: p.t1, from: feet[p.foot], to: p.to, height: 0.07, fromYaw: feetYaw[p.foot], toYaw: p.yaw });
        feet[p.foot] = p.to;
        feetYaw[p.foot] = p.yaw;
        busyUntil = Math.max(busyUntil, p.t1);
      }
      if (t < busyUntil || locks.some((l) => t >= l.t0 && t < l.t1)) continue;
      const a = rootAt(t - dt);
      const b = rootAt(t + dt);
      // Steps start once the body moves, but are sized for the pace of the next half second, so
      // the first step of a run is already a running step.
      const now = distance(a, b) / (2 * dt);
      const moving = now > 0.12;
      const speed = Math.max(now, distance(rootAt(t), rootAt(t + 0.5)) / 0.5);
      const stepLen = Math.min((0.34 + 0.2 * speed) * (fig.leg / 0.86) * rhythm.stride, fig.leg * 0.95);
      const nominal = moving ? clamp(stepLen / Math.max(speed, 0.6), 0.15, 0.5) : 0.26 / tempo;
      // A step lasts until the body has travelled half a step past the foot it is standing on:
      // a full step at a steady walk, a half step when setting off from rest.
      const stepTimeFor = (foot) => {
        if (!moving) return nominal;
        const stand = feet[1 - foot];
        for (let tau = 0.1; tau < nominal; tau += 0.02) {
          const p = rootAt(t + tau);
          if (Math.hypot(p[0] - stand[0], p[2] - stand[2]) - stance > stepLen / 2) return tau;
        }
        return nominal;
      };
      const times = [stepTimeFor(0), stepTimeFor(1)];
      const want = [-1, 1].map((side, foot) => {
        if (!moving) return home(t, side);
        // Land where the body will be halfway through this foot's time on the ground.
        const mid = rootAt(t + times[foot] + nominal * 0.5);
        return addScaled(mid, facing(yawAt(t + times[foot])).right, side * stance);
      });
      const err = [distance(feet[0], want[0]), distance(feet[1], want[1])];
      const threshold = moving ? 0.18 : 0.06;
      let foot = err[0] > err[1] ? 0 : 1;
      if (moving && err[1 - lastFoot] > threshold) foot = 1 - lastFoot;
      if (err[foot] <= threshold) continue;
      const height = (0.05 + 0.1 * Math.min(1, err[foot] / 0.6)) * rhythm.lift;
      const toYaw = yawAt(t + times[foot]);
      steps[foot].push({ t0: t, t1: t + times[foot], from: feet[foot], to: want[foot], height, fromYaw: feetYaw[foot], toYaw });
      feet[foot] = want[foot];
      feetYaw[foot] = toYaw;
      lastFoot = foot;
      busyUntil = t + times[foot];
    }
  }
  const initialFeet = [-1, 1].map((side) => addScaled(rootAt(0), facing(yawAt(0)).right, side * stance));
  const footAt = (index, t) => {
    const list = steps[index];
    let i = list.length - 1;
    while (i >= 0 && list[i].t0 > t) i--;
    if (i < 0) return { pos: initialFeet[index].slice(), swing: 0, yaw: yawAt(0) };
    const s = list[i];
    if (t >= s.t1) return { pos: s.to.slice(), swing: 0, yaw: s.toYaw };
    const u = (t - s.t0) / (s.t1 - s.t0);
    return { pos: swing(s.from, s.to, u, s.height), swing: Math.sin(Math.PI * u), yaw: s.fromYaw + wrapAngle(s.toYaw - s.fromYaw) * u };
  };

  // ---- the pose -----------------------------------------------------------------------------
  function resolveArm(spec, side, ctx, t) {
    const sign = side === "L" ? -1 : 1;
    const pose = typeof spec === "string" ? ARM_POSES[spec] : spec;
    const local = (v, origin, unit) =>
      add(origin, add(add(scale(ctx.right, sign * v[0] * unit), scale(ctx.spine, v[1] * unit)), scale(ctx.forward, v[2] * unit)));
    const shoulder = addScaled(ctx.shoulder, ctx.right, sign * fig.shoulderW);
    let hand;
    if (pose.world) {
      const target = typeof pose.world === "function" ? pose.world(t) : pose.world;
      // Reach toward it; if it is within reach, touch it exactly (and not go through it).
      hand = addScaled(shoulder, normalize(sub(target, shoulder)), Math.min(fig.arm * (pose.reach || 0.97), distance(target, shoulder)));
    } else if (pose.pelvis) hand = add(local(pose.pelvis, ctx.pelvis, 1), scale(ctx.right, sign * fig.hipW));
    else if (pose.head) hand = local(pose.head, ctx.head, fig.headR);
    else hand = local(pose.at, shoulder, fig.arm);
    if (pose.wave) {
      const phase = Math.sin(TAU * pose.wave.freq * tempo * t);
      hand = add(hand, local(scale(pose.wave.amp, phase), [0, 0, 0], fig.arm));
    }
    const p = pose.pole || [0.35, 0, -1];
    const pole = add(add(scale(ctx.right, sign * p[0]), scale(UP, p[1])), scale(ctx.forward, p[2]));
    return { hand, pole };
  }
  function pose(t) {
    const yawNow = yawAt(t);
    const { forward, right } = facing(yawNow);
    const root = rootAt(t);
    const before = rootAt(t - 1 / 60);
    const speed = distance(root, before) * 60;
    const habit = body.habit.at(t, gentle);
    const kneel = body.kneel.at(t, ease);
    const seat = body.seat.at(t, gentle);
    const air = airAt(t);
    const L = footAt(0, t);
    const R = footAt(1, t);

    // Idle habits: small, repeating, and only while the character is waiting.
    let sway = 0;
    let dip = 0;
    let lookDrift = 0;
    let leanDrift = 0;
    if (habit > 0.01) {
      const h = rhythm.habit;
      if (h === "tap") R.pos[1] += habit * 0.035 * Math.max(0, Math.sin(TAU * 3.2 * t));
      else if (h === "bounce") dip = -habit * 0.02 * (0.5 - 0.5 * Math.cos(TAU * 1.5 * t));
      else if (h === "sway") { sway = habit * 0.03 * Math.sin(TAU * 0.22 * t); lookDrift = habit * 0.35 * Math.sin(TAU * 0.13 * t + 1); }
      else if (h === "fidget") lookDrift = habit * 0.9 * Math.sign(Math.sin(TAU * 0.55 * t)) * smoothstep(0, 0.35, Math.abs(Math.sin(TAU * 0.55 * t)));
      else if (h === "sigh") { dip = -habit * 0.018 * (0.5 - 0.5 * Math.cos(TAU * 0.28 * t)); leanDrift = habit * 0.05 * (0.5 - 0.5 * Math.cos(TAU * 0.28 * t)); }
      else if (h === "rock") leanDrift = habit * 0.07 * Math.sin(TAU * 0.6 * t);
    }

    // Pelvis: as tall as the legs allow, less whatever the body is doing.
    let lean = body.lean.at(t, ease) + leanDrift + 0.045 * Math.min(speed, 4.5) * (speed > 2.6 ? 1.6 : 1);
    const crouch = body.crouch.at(t, ease);
    const stride = Math.max(L.swing, R.swing);
    let height = fig.leg * 0.955 - crouch + dip + rhythm.bounce * 0.035 * stride * Math.min(1, speed);
    height = lerp(height, fig.shin * 0.97, kneel);
    let px = root[0] + right[0] * sway;
    let pz = root[2] + right[2] * sway;
    if (kneel < 0.5 && seat < 0.5) {
      for (const foot of [L, R]) {
        const d = Math.hypot(foot.pos[0] - px, foot.pos[2] - pz);
        // A planted leg reaches a little past its length (the heel lifts); a foot in the air
        // does not hold the body down at all.
        const reach = fig.leg * (1.03 + foot.swing * 0.6);
        height = Math.min(height, foot.pos[1] + Math.sqrt(Math.max((fig.leg * 0.72) ** 2, reach * reach - d * d)));
      }
    }
    let pelvis = [px, height + air, pz];
    if (seat > 0 && seatPos) pelvis = mix(pelvis, [seatPos[0], seatPos[1] + 0.03 + fig.sit, seatPos[2]], seat);

    // Feet: planted where the stepping left them; tucked back when kneeling; lifted in a hop.
    let footL = L.pos;
    let footR = R.pos;
    if (kneel > 0) {
      const tuck = (side) => add(addScaled([pelvis[0], 0, pelvis[2]], forward, -fig.shin * 0.93), scale(right, side * stance));
      footL = mix(footL, tuck(-1), kneel);
      footR = mix(footR, tuck(1), kneel);
    }
    footL = [footL[0], footL[1] + air, footL[2]];
    footR = [footR[0], footR[1] + air, footR[2]];
    const kneeLift = lerp(lerp(clamp(crouch * 3, 0, 1.2), -1.25, kneel), 1.2, seat);

    const spine = add(scale(UP, Math.cos(lean)), scale(forward, Math.sin(lean)));
    const chest = addScaled(pelvis, spine, fig.torso);
    const shoulder = addScaled(pelvis, spine, fig.torso - fig.shoulderDrop);

    // Head: turns toward what it looks at.
    const ahead = add(chest, add(scale(forward, 3), scale(UP, -0.1)));
    let gaze = normalize(sub(lookCh.at(t, ease, (v) => v || ahead), chest));
    if (lookDrift) {
      const c = Math.cos(lookDrift);
      const s = Math.sin(lookDrift);
      gaze = [gaze[0] * c + gaze[2] * s, gaze[1], -gaze[0] * s + gaze[2] * c];
    }
    const head = addScaled(chest, normalize(add(scale(spine, 1), [gaze[0] * 0.45, -gaze[1] * 0.35, gaze[2] * 0.45])), fig.headR);

    const ctx = { forward, right, spine, pelvis, chest, shoulder, head };
    const swingArm = (side) => {
      const sign = side === "L" ? -1 : 1;
      const foot = side === "L" ? footL : footR;
      const ahead2 = clamp((foot[0] - pelvis[0]) * forward[0] + (foot[2] - pelvis[2]) * forward[2], -0.6, 0.6);
      const running = smoothstep(2.4, 3.4, speed);
      const amount = clamp(-ahead2 * 0.85 * rhythm.armSwing, -0.5, 0.5);
      const base = mix(ARM_POSES.hang.at, ARM_POSES.run.at, running);
      const at = [base[0], base[1] + Math.abs(amount) * 0.18, base[2] + amount];
      const hand = add(addScaled(shoulder, right, sign * fig.shoulderW), add(add(scale(right, sign * at[0] * fig.arm), scale(spine, at[1] * fig.arm)), scale(forward, at[2] * fig.arm)));
      return { hand, pole: add(scale(forward, -1), scale(right, sign * 0.35)) };
    };
    const armFor = (side) => {
      pivot = addScaled(shoulder, right, (side === "L" ? -1 : 1) * fig.shoulderW);
      sweep = add(scale(forward, 0.8), scale(right, (side === "L" ? -1 : 1) * 0.6));
      return arms[side].at(t, ease, (spec) => (spec === "swing" ? swingArm(side) : resolveArm(spec, side, ctx, t)));
    };
    const armL = armFor("L");
    const armR = armFor("R");

    // A blink now and then, on each character's own clock.
    const period = 2.4 + 2.2 * hash(character.id ? character.id.length * 7 + character.id.charCodeAt(0) : 1, 5);
    const blinking = ((t + period * 0.37) % period) < 0.11;
    const expression = {
      smile: face.smile.at(t, gentle),
      open: face.open.at(t, ease),
      eyes: blinking ? 0 : face.eyes.at(t, ease),
      brow: face.brow.at(t, gentle),
    };
    // Toes hang down while a foot is in the air, and point back once kneeling.
    const footYaw = (foot) => foot.yaw + Math.PI * kneel;
    const footPitch = (foot) => -0.45 * foot.swing - (air > 0 ? 0.5 : 0) * Math.min(1, air * 8);

    return {
      fold: Math.max(seat, kneel, clamp(crouch * 2.5, 0, 1)), // how folded up the body is (clothes hang shorter)
      footYawL: footYaw(L), footYawR: footYaw(R), footPitchL: footPitch(L), footPitchR: footPitch(R), face: expression,
      pelvis, yaw: yawNow, lean, kneeLift, footL, footR,
      handL: armL.hand, handR: armR.hand, poleL: armL.pole, poleR: armR.pole,
      head, chest, gaze, speed,
    };
  }

  return { pose, steps, rootAt, yawAt, rhythm };
}
