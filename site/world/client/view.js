// The player's point of view on the page: look direction (owned here, sent to the simulation),
// position (owned by the simulation, copied in each frame), head bob and the camera.

import { clamp } from "../../show/math.js";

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
  return v;
}
