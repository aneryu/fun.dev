// Active ragdoll for a stick figure (docs/town-life-design.md §0.2): 11 Jolt bodies joined by
// motorised swing-twist constraints that chase an animation pose, plus a balance controller.
//
//   strength 1   the motors and a pelvis "support" hold the animated pose — looks like animation,
//                but pushes really move the body;
//   stagger      pushed off balance: the animation root steps under the falling pelvis;
//   fall         past saving: support lets go, the body braces (hands out, chin in) and lands;
//   down → getUp lies still a moment, sits up, stands (support ramps back in).
//
// Pure logic over the physics adapter's raw Jolt objects; deterministic.

import { LAYER_RAGDOLL } from "../physics-jolt.js";

const PARTS = [
  // name, parent, mass, radius
  ["pelvis", -1, 12, 0.11],
  ["torso", 0, 20, 0.1],
  ["head", 1, 5, 0],
  ["upperArmL", 1, 2.4, 0.045],
  ["forearmL", 3, 1.7, 0.04],
  ["upperArmR", 1, 2.4, 0.045],
  ["forearmR", 5, 1.7, 0.04],
  ["thighL", 0, 8, 0.06],
  ["shinL", 7, 4.5, 0.05],
  ["thighR", 0, 8, 0.06],
  ["shinR", 9, 4.5, 0.05],
];
const P = Object.fromEntries(PARTS.map((p, i) => [p[0], i]));

// Tuning (body-lab sweeps these): support spring/damping, uprightness torques, motor stiffness.
export const TUNE = {
  supportKp: 900,
  supportKd: 90,
  pelvisKr: 260,
  pelvisKw: 12, // higher explicit damping goes unstable at 60 Hz (lab sweep)
  torsoKr: 320,
  torsoKw: 14,
  motorHz: 8, // 6 Hz sways, 12 Hz settles slower; 8 recovers a 70 N·s shove in ~1.4 s
  motorDamping: 1.0,
  linDamping: 0.1,
  angDamping: 0.6,
};

// Joint limits (radians): [normal half cone, plane half cone, twist min, twist max], motor torque.
const JOINT = {
  torso: [0.6, 0.45, -0.35, 0.35, 900],
  head: [0.6, 0.6, -0.6, 0.6, 120],
  upperArmL: [1.7, 1.7, -0.8, 0.8, 140],
  upperArmR: [1.7, 1.7, -0.8, 0.8, 140],
  forearmL: [1.4, 0.15, -0.2, 0.2, 80],
  forearmR: [1.4, 0.15, -0.2, 0.2, 80],
  thighL: [1.5, 0.6, -0.4, 0.4, 700],
  thighR: [1.5, 0.6, -0.4, 0.4, 700],
  shinL: [1.5, 0.12, -0.15, 0.15, 500],
  shinR: [1.5, 0.12, -0.15, 0.15, 500],
};

// ---- tiny vector / quaternion helpers ------------------------------------------------------------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

// Rotation (quat [x,y,z,w]) whose local Y points along `y`, with local X as close to `xRef` as possible.
function frameQuat(y, xRef) {
  const Y = norm(y);
  let X = sub(xRef, mul(Y, dot(xRef, Y)));
  if (len(X) < 1e-4) X = Math.abs(Y[0]) < 0.9 ? cross([1, 0, 0], Y) : cross([0, 0, 1], Y);
  X = norm(X);
  const Z = cross(X, Y);
  const m00 = X[0], m01 = Y[0], m02 = Z[0];
  const m10 = X[1], m11 = Y[1], m12 = Z[1];
  const m20 = X[2], m21 = Y[2], m22 = Z[2];
  const tr = m00 + m11 + m22;
  let q;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, 0.25 * s];
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    q = [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    q = [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s];
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    q = [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
  }
  return q;
}
const qConj = (q) => [-q[0], -q[1], -q[2], q[3]];
const qMul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qRotate = (q, v) => {
  const u = [q[0], q[1], q[2]];
  const t = mul(cross(u, v), 2);
  return add(add(v, mul(t, q[3])), cross(u, t));
};
// Rotation error from a to b as an axis * angle vector (shortest way).
function qErrorVec(a, b) {
  let d = qMul(b, qConj(a));
  if (d[3] < 0) d = d.map((x) => -x);
  const s = Math.hypot(d[0], d[1], d[2]);
  if (s < 1e-6) return [0, 0, 0];
  const angle = 2 * Math.atan2(s, d[3]);
  return [(d[0] / s) * angle, (d[1] / s) * angle, (d[2] / s) * angle];
}

// ---- the body from joints ------------------------------------------------------------------------
// Bone endpoints for each part, from a solved figure pose (figure.js solvePose output).
function bones(J, fig) {
  const hipOff = Math.max(fig.hipW, 0.09);
  const shOff = Math.max(fig.shoulderW, 0.13);
  const right = J.right;
  const hipL = add(J.pelvis, mul(right, -hipOff));
  const hipR = add(J.pelvis, mul(right, hipOff));
  const neck = J.chest;
  const shL = add(J.shoulder, mul(right, -shOff));
  const shR = add(J.shoulder, mul(right, shOff));
  return {
    pelvis: [add(J.pelvis, [0, -0.06, 0]), add(J.pelvis, [0, 0.06, 0])],
    torso: [J.pelvis, neck],
    head: [neck, add(neck, mul(J.spine, fig.headR * 2))],
    upperArmL: [shL, J.elbowL],
    forearmL: [J.elbowL, J.handL],
    upperArmR: [shR, J.elbowR],
    forearmR: [J.elbowR, J.handR],
    thighL: [hipL, J.kneeL],
    shinL: [J.kneeL, J.footL],
    thighR: [hipR, J.kneeR],
    shinR: [J.kneeR, J.footR],
  };
}

// World rotation of each part for a joints set (local Y along the bone, X towards the figure's right).
function partRotations(J, B) {
  const r = {};
  for (const [name] of PARTS) {
    const [a, b] = B[name];
    r[name] = name === "pelvis" ? frameQuat([0, 1, 0], J.right) : frameQuat(sub(b, a), J.right);
  }
  // The pelvis turns with the hips: up = spine tilt, right = figure right.
  r.pelvis = frameQuat(J.spine, J.right);
  return r;
}

export function createRagdoll(physics, fig, joints) {
  const { Jolt, system, bodies } = physics.raw;
  const B = bones(joints, fig);
  const R = partRotations(joints, B);
  const ids = [];
  const constraints = new Array(PARTS.length).fill(null);
  const tmpV = new Jolt.Vec3(0, 0, 0);
  const tmpR = new Jolt.RVec3(0, 0, 0);
  const tmpQ = new Jolt.Quat(0, 0, 0, 1);
  const setQ = (q) => {
    tmpQ.Set(q[0], q[1], q[2], q[3]);
    return tmpQ;
  };

  // Bodies
  for (const [name, , mass, radius] of PARTS) {
    const [a, b] = B[name];
    const length = Math.max(0.04, len(sub(b, a)));
    let shape;
    if (name === "head") shape = new Jolt.SphereShape(fig.headR * 0.95, null);
    else if (name === "pelvis") {
      tmpV.Set(Math.max(fig.hipW, 0.09) + 0.05, 0.08, 0.09);
      shape = new Jolt.BoxShape(tmpV, 0.03, null);
    } else shape = new Jolt.CapsuleShape(Math.max(0.01, length / 2 - radius), radius, null);
    const c = name === "head" ? add(a, mul(joints.spine, fig.headR)) : mid(a, b);
    tmpR.Set(c[0], c[1], c[2]);
    const cs = new Jolt.BodyCreationSettings(shape, tmpR, setQ(R[name]), Jolt.EMotionType_Dynamic, LAYER_RAGDOLL);
    cs.mOverrideMassProperties = Jolt.EOverrideMassProperties_CalculateInertia;
    cs.mMassPropertiesOverride.mMass = mass;
    cs.mFriction = 0.8;
    cs.mRestitution = 0.05;
    cs.mLinearDamping = TUNE.linDamping;
    cs.mAngularDamping = TUNE.angDamping;
    const body = bodies.CreateBody(cs);
    Jolt.destroy(cs);
    bodies.AddBody(body.GetID(), Jolt.EActivation_Activate);
    ids.push(body.GetID());
  }

  // Joints: swing-twist at the bone's start point, twist axis along the child bone.
  const anchorOf = (name) => B[name][0];
  // (Constraints are created through the body lock interface below.)
  createConstraints();

  function createConstraints() {
    const lock = system.GetBodyLockInterfaceNoLock();
    for (let i = 1; i < PARTS.length; i++) {
      const [name, parent] = PARTS[i];
      const [nCone, pCone, tMin, tMax, torque] = JOINT[name];
      const s = new Jolt.SwingTwistConstraintSettings();
      s.mSpace = Jolt.EConstraintSpace_WorldSpace;
      const anchor = anchorOf(name);
      s.mPosition1 = new Jolt.RVec3(anchor[0], anchor[1], anchor[2]);
      s.mPosition2 = new Jolt.RVec3(anchor[0], anchor[1], anchor[2]);
      const axis = norm(sub(B[name][1], B[name][0]));
      let plane = cross(axis, joints.right);
      if (len(plane) < 1e-3) plane = joints.forward;
      plane = norm(plane);
      s.mTwistAxis1 = new Jolt.Vec3(axis[0], axis[1], axis[2]);
      s.mTwistAxis2 = new Jolt.Vec3(axis[0], axis[1], axis[2]);
      s.mPlaneAxis1 = new Jolt.Vec3(plane[0], plane[1], plane[2]);
      s.mPlaneAxis2 = new Jolt.Vec3(plane[0], plane[1], plane[2]);
      s.mNormalHalfConeAngle = nCone;
      s.mPlaneHalfConeAngle = pCone;
      s.mTwistMinAngle = tMin;
      s.mTwistMaxAngle = tMax;
      const b1 = lock.TryGetBody(ids[parent]);
      const b2 = lock.TryGetBody(ids[i]);
      const con = Jolt.castObject(s.Create(b1, b2), Jolt.SwingTwistConstraint);
      Jolt.destroy(s);
      system.AddConstraint(con);
      for (const m of [con.GetSwingMotorSettings(), con.GetTwistMotorSettings()]) {
        m.mSpringSettings.mFrequency = TUNE.motorHz;
        m.mSpringSettings.mDamping = TUNE.motorDamping;
        m.mMinTorqueLimit = -torque;
        m.mMaxTorqueLimit = torque;
      }
      con.SetSwingMotorState(Jolt.EMotorState_Position);
      con.SetTwistMotorState(Jolt.EMotorState_Position);
      constraints[i] = { con, name, parent, torque };
    }
  }

  // ---- state ---------------------------------------------------------------------------------
  const rd = {
    ids,
    fig,
    state: "stand", // stand | stagger | fall | down | getUp
    strength: 1, // pelvis support + motor scale
    stateTime: 0,
    root: [joints.pelvis[0], 0, joints.pelvis[2]], // where the animation thinks we stand
    yaw: Math.atan2(joints.forward[0], joints.forward[2]),
    impulseThisTick: 0,
    downY: 0,
  };

  const bodyPos = (i) => {
    const p = bodies.GetPosition(ids[i]);
    return [p.GetX(), p.GetY(), p.GetZ()];
  };
  const bodyRot = (i) => {
    const q = bodies.GetRotation(ids[i]);
    return [q.GetX(), q.GetY(), q.GetZ(), q.GetW()];
  };
  const bodyVel = (i) => {
    const v = bodies.GetLinearVelocity(ids[i]);
    return [v.GetX(), v.GetY(), v.GetZ()];
  };
  const bodyAng = (i) => {
    const v = bodies.GetAngularVelocity(ids[i]);
    return [v.GetX(), v.GetY(), v.GetZ()];
  };
  rd.pelvisPos = () => bodyPos(P.pelvis);

  // Keyframed while nothing disturbs them: each part is moved (kinematically) to where the
  // animation puts it — solid to you and to props, but no tripping on curbs. A disturbance
  // makes the body dynamic and the balance controller takes over.
  rd.kinematic = false;
  rd.setKinematic = (on) => {
    if (rd.kinematic === on) return;
    rd.kinematic = on;
    const type = on ? Jolt.EMotionType_Kinematic : Jolt.EMotionType_Dynamic;
    for (const id of ids) bodies.SetMotionType(id, type, Jolt.EActivation_Activate);
  };
  rd.moveTo = (J, dt) => {
    const BT = bones(J, fig);
    const RT = partRotations(J, BT);
    PARTS.forEach(([name], i) => {
      const [a, b2] = BT[name];
      const c = name === "head" ? add(a, mul(J.spine, fig.headR)) : mid(a, b2);
      tmpR.Set(c[0], c[1], c[2]);
      bodies.MoveKinematic(ids[i], tmpR, setQ(RT[name]), dt);
    });
  };

  // Drive the motors towards a target joints set; scale motor torque by `k`.
  rd.drive = (J, k = 1) => {
    const BT = bones(J, fig);
    const RT = partRotations(J, BT);
    for (let i = 1; i < PARTS.length; i++) {
      const c = constraints[i];
      const rel = qMul(qConj(RT[PARTS[c.parent][0]]), RT[c.name]);
      c.con.SetTargetOrientationBS(setQ(rel));
      const t = c.torque * k;
      for (const m of [c.con.GetSwingMotorSettings(), c.con.GetTwistMotorSettings()]) {
        m.mMinTorqueLimit = -t;
        m.mMaxTorqueLimit = t;
      }
    }
    return RT;
  };

  // Support: spring the pelvis (and torso) towards the animated pelvis position/orientation.
  rd.support = (J, RT, k, dt) => {
    if (k <= 0.001) return;
    const p = bodyPos(P.pelvis);
    const v = bodyVel(P.pelvis);
    const target = J.pelvis;
    const totalMass = 70;
    const kp = TUNE.supportKp * k;
    const kd = TUNE.supportKd * k;
    // Horizontal: a soft spring towards the stance but firm braking (feet pushing against the
    // ground); vertical: carry the body weight plus a spring to the standing height.
    const brake = rd.brake ?? 1;
    const f = [
      (target[0] - p[0]) * kp * 0.35 - v[0] * kd * brake,
      (target[1] - p[1]) * kp + -v[1] * kd + totalMass * 15 * k,
      (target[2] - p[2]) * kp * 0.35 - v[2] * kd * brake,
    ];
    tmpV.Set(f[0], f[1], f[2]);
    bodies.AddForce(ids[P.pelvis], tmpV, Jolt.EActivation_Activate);
    for (const [part, kr, kw] of [["pelvis", TUNE.pelvisKr, TUNE.pelvisKw], ["torso", TUNE.torsoKr, TUNE.torsoKw]]) {
      const i = P[part];
      const e = qErrorVec(bodyRot(i), RT[part]);
      const w = bodyAng(i);
      tmpV.Set((e[0] * kr - w[0] * kw) * k, (e[1] * kr - w[1] * kw) * k, (e[2] * kr - w[2] * kw) * k);
      bodies.AddTorque(ids[i], tmpV, Jolt.EActivation_Activate);
    }
    void dt;
  };

  rd.push = (impulse, partName = "torso") => {
    tmpV.Set(impulse[0], impulse[1], impulse[2]);
    bodies.AddImpulse(ids[P[partName]], tmpV);
    rd.impulseThisTick += len(impulse);
  };

  // Read back the physical body as figure joints (what gets drawn).
  rd.joints = () => {
    const pos = PARTS.map((_, i) => bodyPos(i));
    const rot = PARTS.map((_, i) => bodyRot(i));
    const end = (i, sign) => {
      const [name, , , radius] = PARTS[i];
      void radius;
      const [a, b] = B[name];
      const half = len(sub(b, a)) / 2;
      return add(pos[i], mul(qRotate(rot[i], [0, 1, 0]), half * sign));
    };
    const spine = norm(qRotate(rot[P.torso], [0, 1, 0]));
    const right = norm(qRotate(rot[P.pelvis], [1, 0, 0]));
    const forward = norm(cross(right, [0, 1, 0]).map((x) => -x));
    const pelvis = end(P.torso, -1);
    const chest = end(P.torso, 1);
    return {
      pelvis,
      chest,
      shoulder: add(pelvis, mul(spine, fig.torso - fig.shoulderDrop)),
      head: pos[P.head],
      shoulderL: end(P.upperArmL, -1),
      shoulderR: end(P.upperArmR, -1),
      hipL: end(P.thighL, -1),
      hipR: end(P.thighR, -1),
      spine,
      right,
      forward: Math.abs(forward[0]) + Math.abs(forward[2]) > 1e-3 ? norm([forward[0], 0, forward[2]]) : [0, 0, 1],
      kneeL: end(P.thighL, 1),
      footL: end(P.shinL, 1),
      kneeR: end(P.thighR, 1),
      footR: end(P.shinR, 1),
      toeL: end(P.shinL, 1),
      toeR: end(P.shinR, 1),
      elbowL: end(P.upperArmL, 1),
      handL: end(P.forearmL, 1),
      elbowR: end(P.upperArmR, 1),
      handR: end(P.forearmR, 1),
      gaze: norm(add(qRotate(rot[P.head], [0, 0, 1]), [0, 0, 0])),
      face: null,
      fold: 0,
    };
  };

  rd.speed = () => len(bodyVel(P.pelvis));
  rd.pelvisVel = () => bodyVel(P.pelvis);
  // Which way the chest faces (body-local +Z of the torso: the figure's front).
  rd.chestFacing = () => norm(qRotate(bodyRot(P.torso), [0, 0, 1]));
  rd.torsoUp = () => norm(qRotate(bodyRot(P.torso), [0, 1, 0]));
  rd.remove = () => {
    for (const c of constraints) if (c) system.RemoveConstraint(c.con);
    for (const id of ids) {
      bodies.RemoveBody(id);
      bodies.DestroyBody(id);
    }
  };
  return rd;
}

export const RAGDOLL_PARTS = PARTS;
