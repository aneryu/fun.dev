// The player's point of view on the page: look direction (owned here, sent to the simulation),
// position (owned by the simulation, copied in each frame), head bob and the camera.

import { clamp, cross, lookAt, multiply, normalize, perspective } from "../../show/math.js";

export const EYE_HEIGHT = 1.58;
export const SIT_EYE_HEIGHT = 1.12;

export function createView(spawn = { x: -6.0, y: 0, z: -5.4, yaw: 0.15, pitch: -0.04 }) {
  const v = {
    x: spawn.x,
    y: spawn.y,
    z: spawn.z,
    yaw: spawn.yaw,
    pitch: spawn.pitch,
    bobPhase: 0,
    bobAmount: 0,
    seated: null, // { id, yaw } from the simulation
  };

  v.look = (dYaw, dPitch) => {
    v.yaw -= dYaw;
    v.pitch = clamp(v.pitch - dPitch, -1.25, 1.25);
  };

  // Copy the simulated body in; bob the head while walking on the ground.
  v.follow = (p, seated, dt, reducedMotion) => {
    const moved = Math.hypot(p.x - v.x, p.z - v.z);
    if (seated && !v.seated) {
      v.yaw = seated.yaw;
      v.pitch = -0.05;
    }
    v.seated = seated;
    v.x = p.x;
    v.y = p.y;
    v.z = p.z;
    if (!reducedMotion && !seated && p.grounded && moved > 0.002) {
      v.bobPhase += dt * (moved / Math.max(dt, 1e-3) > 5 ? 11.5 : 8.5);
      v.bobAmount = Math.min(1, v.bobAmount + dt * 6);
    } else {
      v.bobAmount = Math.max(0, v.bobAmount - dt * 8);
    }
  };

  v.forward = () => [Math.sin(v.yaw) * Math.cos(v.pitch), Math.sin(v.pitch), Math.cos(v.yaw) * Math.cos(v.pitch)];

  v.camera = (aspect, fov = 62) => {
    const baseH = v.seated ? SIT_EYE_HEIGHT : EYE_HEIGHT;
    const bob = v.seated ? 0 : Math.sin(v.bobPhase) * 0.035 * v.bobAmount;
    const eye = [v.x, v.y + baseH + bob, v.z];
    const f = v.forward();
    return { eye, target: [eye[0] + f[0], eye[1] + f[1], eye[2] + f[2]], fov, aspect };
  };

  v.eyeY = () => v.y + (v.seated ? SIT_EYE_HEIGHT : EYE_HEIGHT);

  // Your balance shows in the camera: a stagger lurches and rolls the view, being knocked down
  // drops it to the ground on its side, getting up brings it back; dazed, it sways.
  v.bodyFx = { state: "ok", t: 0, dazed: false, fromYaw: null };
  v.fullCamera = (aspect, fov = 62) => {
    const base = v.camera(aspect, fov);
    const fx = v.bodyFx;
    let drop = 0;
    let roll = 0;
    let pitch = 0;
    if (fx.state === "stagger") {
      const k = Math.max(0, 1 - fx.t / 0.5);
      roll = Math.sin(fx.t * 18) * 0.12 * k;
      drop = 0.08 * k;
    } else if (fx.state === "down") {
      const k = Math.min(1, fx.t / 0.35);
      const e = 1 - (1 - k) * (1 - k);
      drop = (base.eye[1] - v.y - 0.25) * e;
      roll = 1.25 * e;
      pitch = 0.35 * e;
    } else if (fx.state === "getUp") {
      const k = Math.min(1, fx.t / 0.9);
      const e = 1 - k * k;
      drop = (base.eye[1] - v.y - 0.25) * e;
      roll = 1.25 * e;
      pitch = 0.35 * e;
    }
    if (fx.dazed) roll += Math.sin(performance.now() / 300) * 0.08;
    const eye = [base.eye[0], base.eye[1] - drop, base.eye[2]];
    const f = normalize([base.target[0] - base.eye[0], base.target[1] - base.eye[1] + pitch, base.target[2] - base.eye[2]]);
    const target = [eye[0] + f[0], eye[1] + f[1], eye[2] + f[2]];
    const r0 = normalize(cross(f, [0, 1, 0]));
    const u0 = cross(r0, f);
    const up = normalize([u0[0] * Math.cos(roll) + r0[0] * Math.sin(roll), u0[1] * Math.cos(roll) + r0[1] * Math.sin(roll), u0[2] * Math.cos(roll) + r0[2] * Math.sin(roll)]);
    const right = normalize(cross(f, up));
    const viewProj = multiply(perspective((fov * Math.PI) / 180, aspect, 0.1, 200), lookAt(eye, target, up));
    return { eye, target, fov, aspect, forward: f, right, up, viewProj };
  };
  return v;
}
