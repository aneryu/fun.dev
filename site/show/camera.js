// Framing. A shot is described by what must be in the picture (a box in the world); the camera is
// then placed so that box fits the frame, whatever its shape. A tall frame comes in closer on a
// narrow box and backs off for a wide one, so each aspect gets its own composition from one script.

import { track } from "./math.js";

// box: [x0, x1, y0, y1] at depth z. Returns { eye, target, fov }.
export function fitCamera(ratio, box, { z = 0, fov = 22, margin = 1.12, side = 0.5, raise = 0.3 } = {}) {
  const [x0, x1, y0, y1] = box;
  const half = Math.tan((fov * Math.PI) / 360);
  const distance = margin * Math.max((x1 - x0) / 2 / (half * ratio), (y1 - y0) / 2 / half);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return { eye: [cx + side, cy + raise, z + distance], target: [cx, cy, z], fov };
}

// Keyframed boxes: [{ t, v: [x0, x1, y0, y1] }], smoothly interpolated.
export function shot(ratio, keys, t, options) {
  return fitCamera(ratio, track(keys, t), options);
}

// A brief shake: a few damped wobbles starting at `at`.
export function shake(camera, t, at, strength = 0.05, length = 0.6) {
  const u = (t - at) / length;
  if (u <= 0 || u >= 1) return camera;
  const k = strength * (1 - u) ** 2;
  const dx = k * Math.sin(u * 46);
  const dy = k * Math.cos(u * 53);
  return { ...camera, eye: [camera.eye[0] + dx, camera.eye[1] + dy, camera.eye[2]], target: [camera.target[0] + dx, camera.target[1] + dy, camera.target[2]] };
}
