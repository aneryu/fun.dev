// Navigation grid for residents: 0.5 m cells over the town, blocked by ground-level scenery,
// with walkable tops (terrace deck, house floors, the ramp) carrying their height. A* with
// octile moves; paths are smoothed by skipping visible corners.

import { pondFloor } from "./water.js";

export const NAV_CELL = 0.5;
const X0 = -36;
const Z0 = -32;
const NX = 144;
const NZ = 112;
const AGENT_R = 0.22;

export function buildNav(colliders, floors) {
  const blocked = new Uint8Array(NX * NZ);
  // Occluders: tall solid things (walls, the terrace block) that stop sight and muffle sound.
  const wall = new Uint8Array(NX * NZ);
  const height = new Float32Array(NX * NZ);
  const floorAt = (x, z) => {
    let best = 0;
    for (const f of floors) {
      if (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1) continue;
      const h = typeof f.yAt === "function" ? f.yAt(x, z) : f.y;
      if (h > best) best = h;
    }
    return best;
  };
  for (let iz = 0; iz < NZ; iz++) {
    for (let ix = 0; ix < NX; ix++) {
      const x = X0 + (ix + 0.5) * NAV_CELL;
      const z = Z0 + (iz + 0.5) * NAV_CELL;
      const fy = floorAt(x, z);
      // In the pond, the floor is its bowl (only someone put in there stands on it).
      height[iz * NX + ix] = fy || pondFloor(x, z);
      for (const c of colliders) {
        if (c.id) continue;
        // Tall (head-high) and long (not a lamp post): walls, the terrace block, the board.
        const long = Math.max(c.x1 - c.x0, c.z1 - c.z0) >= 1.0;
        if (long && (c.yMax ?? 10) > 2.05 && (c.yMin ?? 0) <= 1.2 && x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1) {
          wall[iz * NX + ix] = 1;
          break;
        }
      }
      for (const c of colliders) {
        if (c.id) continue;
        const yMin = c.yMin ?? 0;
        const yMax = c.yMax ?? 10;
        // Obstacles that stand between this cell's floor and head height.
        if (yMax <= fy + 0.35 || yMin >= fy + 1.6) continue;
        if (x > c.x0 - AGENT_R && x < c.x1 + AGENT_R && z > c.z0 - AGENT_R && z < c.z1 + AGENT_R) {
          blocked[iz * NX + ix] = 1;
          break;
        }
      }
    }
  }
  return { blocked, height, wall };
}

// How many walls a straight line crosses (entering a wall cell counts once per wall).
export function wallsBetween(nav, ax, az, bx, bz) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / (NAV_CELL * 0.4));
  let walls = 0;
  let inWall = false;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const [ix, iz] = cellOf(ax + (bx - ax) * t, az + (bz - az) * t);
    const w = inside(ix, iz) && nav.wall[iz * NX + ix] === 1;
    if (w && !inWall) walls++;
    inWall = w;
  }
  return walls;
}

export function isBlocked(nav, x, z) {
  const [ix, iz] = cellOf(x, z);
  return !inside(ix, iz) || nav.blocked[iz * NX + ix] === 1;
}

const cellOf = (x, z) => [Math.floor((x - X0) / NAV_CELL), Math.floor((z - Z0) / NAV_CELL)];
const centre = (ix, iz) => [X0 + (ix + 0.5) * NAV_CELL, Z0 + (iz + 0.5) * NAV_CELL];
const inside = (ix, iz) => ix >= 0 && iz >= 0 && ix < NX && iz < NZ;

export function navHeight(nav, x, z) {
  const [ix, iz] = cellOf(x, z);
  return inside(ix, iz) ? nav.height[iz * NX + ix] : 0;
}

function nearestFree(nav, ix, iz) {
  if (inside(ix, iz) && !nav.blocked[iz * NX + ix]) return [ix, iz];
  for (let r = 1; r < 8; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const jx = ix + dx;
        const jz = iz + dz;
        if (inside(jx, jz) && !nav.blocked[jz * NX + jx]) return [jx, jz];
      }
    }
  }
  return null;
}

// Height steps between neighbouring cells must be walkable (ramp yes, deck edge no).
const stepOk = (nav, a, b) => Math.abs(nav.height[a] - nav.height[b]) < 0.45;

function lineClear(nav, a, b, avoid = null) {
  const [ax, az] = a;
  const [bx, bz] = b;
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / (NAV_CELL * 0.5));
  let prev = null;
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0;
    const [ix, iz] = cellOf(ax + (bx - ax) * t, az + (bz - az) * t);
    if (!inside(ix, iz)) return false;
    const k = iz * NX + ix;
    if (nav.blocked[k]) return false;
    if (avoid && avoid.some((o) => Math.hypot(ax + (bx - ax) * t - o.x, az + (bz - az) * t - o.z) < o.r)) return false;
    if (prev !== null && prev !== k && !stepOk(nav, prev, k)) return false;
    prev = k;
  }
  return true;
}

// Returns [[x, z], ...] from start to goal (inclusive), or null. `avoid`: temporary round
// obstacles ([{ x, z, r }]) such as a person standing in the way.
export function findPath(nav, from, to, avoid = null) {
  const avoided = (k) => {
    if (!avoid) return false;
    const [cx, cz] = centre(k % NX, Math.floor(k / NX));
    return avoid.some((o) => Math.hypot(cx - o.x, cz - o.z) < o.r);
  };
  const s = nearestFree(nav, ...cellOf(from[0], from[1]));
  const g = nearestFree(nav, ...cellOf(to[0], to[1]));
  if (!s || !g) return null;
  const start = s[1] * NX + s[0];
  const goal = g[1] * NX + g[0];
  const gScore = new Float32Array(NX * NZ).fill(Infinity);
  const came = new Int32Array(NX * NZ).fill(-1);
  const closed = new Uint8Array(NX * NZ);
  const heap = [];
  const push = (k, f) => {
    heap.push([f, k]);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  const hfn = (k) => {
    const dx = Math.abs((k % NX) - g[0]);
    const dz = Math.abs(Math.floor(k / NX) - g[1]);
    return (Math.max(dx, dz) + 0.414 * Math.min(dx, dz)) * NAV_CELL;
  };
  gScore[start] = 0;
  push(start, hfn(start));
  let iterations = 0;
  while (heap.length && iterations++ < 40000) {
    const [, k] = pop();
    if (k === goal) break;
    if (closed[k]) continue;
    closed[k] = 1;
    const kx = k % NX;
    const kz = Math.floor(k / NX);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const jx = kx + dx;
        const jz = kz + dz;
        if (!inside(jx, jz)) continue;
        const j = jz * NX + jx;
        if (nav.blocked[j] || closed[j] || !stepOk(nav, k, j) || avoided(j)) continue;
        if (dx && dz && (nav.blocked[kz * NX + jx] || nav.blocked[jz * NX + kx])) continue;
        const cost = gScore[k] + (dx && dz ? 1.414 : 1) * NAV_CELL;
        if (cost < gScore[j]) {
          gScore[j] = cost;
          came[j] = k;
          push(j, cost + hfn(j));
        }
      }
    }
  }
  if (came[goal] === -1 && goal !== start) return null;
  const cells = [];
  for (let k = goal; k !== -1; k = came[k]) {
    cells.push(centre(k % NX, Math.floor(k / NX)));
    if (k === start) break;
  }
  cells.reverse();
  // End exactly on the requested point only if it's walkable (seats are reached by the caller).
  const [tx, tz] = cellOf(to[0], to[1]);
  if (inside(tx, tz) && !nav.blocked[tz * NX + tx]) cells[cells.length - 1] = [to[0], to[1]];
  // String-pull: keep only corners we can't see past.
  const out = [[from[0], from[1]]];
  let i = 0;
  while (i < cells.length - 1) {
    let j = cells.length - 1;
    while (j > i + 1 && !lineClear(nav, out[out.length - 1], cells[j], avoid)) j--;
    out.push(cells[j]);
    i = j;
  }
  return out;
}
