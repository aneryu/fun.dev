import test from "node:test";
import assert from "node:assert/strict";
import { distance } from "../site/show/math.js";
import { ik2, makeFigure, makePath, solvePose, walkPose } from "../site/show/figure.js";
import { ASPECTS, CLIPS, buildFrame } from "../site/show/stage.js";
import { LOOKS } from "../site/show/looks.js";
import { FILL_STRIDE, SEG_STRIDE } from "../site/show/gfx.js";
import { auditFigure } from "../site/show/audit.js";

test("two-bone IK keeps both bone lengths and reaches a reachable target", () => {
  const root = [0, 1, 0];
  const target = [0.3, 0.4, 0.2];
  const { mid, end } = ik2(root, target, 0.43, 0.43, [0, 0, 1]);
  assert.ok(Math.abs(distance(root, mid) - 0.43) < 1e-6);
  assert.ok(Math.abs(distance(mid, end) - 0.43) < 1e-6);
  assert.ok(distance(end, target) < 1e-6);
});

test("two-bone IK stops at full stretch for a target out of reach", () => {
  const { mid, end } = ik2([0, 1, 0], [3, 1, 0], 0.4, 0.4, [0, 1, 0]);
  assert.ok(Math.abs(distance([0, 1, 0], end) - 0.8) < 1e-3);
  assert.ok(Math.abs(distance([0, 1, 0], mid) - 0.4) < 1e-6);
});

test("a walking foot stays planted through its stance and never sinks below the floor", () => {
  const fig = makeFigure();
  const path = makePath([[0, 0], [2, 0], [4, 1], [6, 1]]);
  let planted = 0;
  let previous = null;
  for (let s = 0.5; s < path.length - 0.5; s += 0.01) {
    const pose = walkPose(fig, path, s, 1);
    for (const foot of [pose.footL, pose.footR]) assert.ok(foot[1] >= -1e-9);
    if (previous && pose.footL[1] === 0 && previous[1] === 0 && distance(pose.footL, previous) < 1e-9) planted++;
    previous = pose.footL;
    const joints = solvePose(fig, pose);
    for (const p of Object.values(joints)) if (Array.isArray(p)) assert.ok(p.every(Number.isFinite));
    assert.ok(distance(joints.pelvis, joints.kneeL) <= fig.thigh + 1e-6);
  }
  assert.ok(planted > 100, `left foot held still for ${planted} samples`);
});

test("every clip builds finite frames in every look and aspect, and moves continuously", () => {
  for (const clip of CLIPS) {
    for (const look of LOOKS) {
      for (const aspect of Object.keys(ASPECTS)) {
        for (let t = 0; t < clip.duration; t += 0.37) {
          const frame = buildFrame(clip, look, aspect, t, { actor: clip.actors[Math.floor(t * 3) % clip.actors.length] });
          assert.ok(frame.segCount > 50 && frame.fillCount > 0);
          for (let i = 0; i < frame.segCount * SEG_STRIDE; i++) assert.ok(Number.isFinite(frame.segs[i]));
          for (let i = 0; i < frame.fillCount * FILL_STRIDE; i++) assert.ok(Number.isFinite(frame.fills[i]));
          assert.ok(frame.viewProj.every(Number.isFinite));
        }
      }
    }
  }
});

test("acting is continuous: no joint teleports between frames", () => {
  for (const clip of CLIPS) {
    for (const actor of clip.actors) {
      let previous = null;
      for (let f = 0; f < clip.duration * clip.fps; f++) {
        const t = f / clip.fps;
        const pose = clip.pose(t, { actor });
        // A cut is allowed to move people; nothing else is.
        const cut = (clip.cuts || []).some((c) => c > t - 1.5 / clip.fps && c <= t + 0.5 / clip.fps);
        if (previous && !cut) {
          // Fast gestures and running move a hand or foot up to about half a metre per frame.
          for (const name of ["pelvis", "footL", "footR", "handL", "handR"]) {
            assert.ok(distance(pose[name], previous[name]) < (name === "pelvis" ? 0.2 : 0.6), `${clip.id}/${actor}: ${name} jumps at frame ${f}`);
          }
        }
        previous = pose;
      }
    }
  }
});

test("looks have unique ids and bilingual names", () => {
  assert.equal(new Set(LOOKS.map((l) => l.id)).size, LOOKS.length);
  for (const look of LOOKS) assert.ok(look.name.zh && look.name.en && look.note.zh && look.note.en);
});

test("no figure passes through furniture, walls, vehicles or its own head", () => {
  const fullest = LOOKS.reduce((a, b) => (b.detail > a.detail ? b : a));
  for (const clip of CLIPS) {
    for (const actor of clip.actors) {
      const fig = clip.figure({ actor });
      const found = new Map();
      for (let f = 0; f < clip.duration * clip.fps; f++) {
        const t = f / clip.fps;
        const body = clip.outfit ? clip.outfit({ actor }) : null;
        for (const problem of auditFigure(fig, solvePose(fig, clip.pose(t, { actor })), clip.colliders(fullest, t), 0.008, body)) {
          const key = problem.replace(/ \(.*/, "");
          if (!found.has(key)) found.set(key, `${problem} at ${t.toFixed(2)}s`);
        }
      }
      assert.deepEqual([...found.values()], [], `${clip.id}/${actor} clips through things`);
    }
  }
});

test("feet stay where they are planted: no sliding while the other foot steps", () => {
  const busStop = CLIPS.find((c) => c.id === "bus-stop");
  for (const actor of busStop.actors) {
    let still = 0;
    let previous = null;
    for (let f = 0; f < busStop.duration * 60; f++) {
      const pose = busStop.pose(f / 60, { actor });
      if (previous) for (const foot of ["footL", "footR"]) {
        // Kneeling tucks the feet back along the ground on purpose.
        if (pose.kneeLift >= 0 && pose[foot][1] < 1e-6 && previous[foot][1] < 1e-6) {
          assert.ok(distance(pose[foot], previous[foot]) < 0.012, `${actor}: ${foot} slides at ${(f / 60).toFixed(2)}s`);
          still++;
        }
      }
      previous = pose;
    }
    assert.ok(still > 400);
  }
});

test("the clipping audit notices a limb inside a box and a head on a bar", () => {
  const fig = makeFigure();
  const pose = { pelvis: [0, 0.8, 0], yaw: 0, lean: 0, footL: [-0.07, 0, 0], footR: [0.07, 0, 0], handL: [-0.1, 0.8, 0], handR: [0.1, 0.8, 0] };
  const joints = solvePose(fig, pose);
  const box = { name: "crate", type: "box", center: [0, 0.4, 0], half: [0.3, 0.1, 0.3] };
  const bar = { name: "rail", type: "bar", a: [-1, joints.head[1], 0], b: [1, joints.head[1], 0], r: 0.01 };
  const far = { name: "far crate", type: "box", center: [3, 0.4, 0], half: [0.3, 0.1, 0.3] };
  assert.ok(auditFigure(fig, joints, [box]).some((p) => p.includes("shin") || p.includes("thigh")));
  assert.ok(auditFigure(fig, joints, [bar]).some((p) => p.startsWith("head")));
  assert.deepEqual(auditFigure(fig, joints, [far]), []);
});
