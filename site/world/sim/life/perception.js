// Seeing and hearing (rules R-看得见 / R-听得见): line of sight is blocked by walls (tall solid
// scenery from the nav grid); sound loses half its range per wall.

import { wallsBetween } from "../nav.js";
import { SIGHT_COS, SIGHT_RANGE } from "../town.js";

export function installPerception(L) {
  L.walls = (ax, az, bx, bz) => wallsBetween(L.nav, ax, az, bx, bz);

  // Can `a` (an agent, or { x, z, yaw }) see the point (x, z)?
  L.canSee = (a, x, z, { range = SIGHT_RANGE, fov = SIGHT_COS } = {}) => {
    if (!a || a.mode === "hidden") return false;
    const dx = x - a.x;
    const dz = z - a.z;
    const d = Math.hypot(dx, dz);
    if (d > range) return false;
    if (d > 1.5) {
      const cos = (dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw)) / d;
      if (cos < fov) return false;
    }
    return L.walls(a.x, a.z, x, z) === 0;
  };

  // Is a sound made at (sx, sz) with `range` audible at (lx, lz)?
  L.canHear = (sx, sz, lx, lz, range) => {
    const d = Math.hypot(lx - sx, lz - sz);
    if (d > range) return false;
    const w = L.walls(sx, sz, lx, lz);
    return d <= range / 2 ** w;
  };

  L.canSeePlayer = (a, opts) => {
    const p = L.playerPos();
    return L.canSee(a, p.x, p.z, opts);
  };
}
