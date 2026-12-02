// Open-world first-person controller, collision/elevation solver, and interaction focus system.
// Pure math & state — zero DOM dependencies so it can be unit-tested in Node.

import { clamp } from "../show/math.js";

export const PLAYER_RADIUS = 0.36;
export const EYE_HEIGHT = 1.58;
export const SIT_EYE_HEIGHT = 1.12;
export const WALK_SPEED = 4.2;
export const SPRINT_SPEED = 6.6;
export const JUMP_SPEED = 5.4;
export const GRAVITY = 15.0;
export const WORLD_LIMIT = 34;

export function createPlayer(start = { x: -6.0, y: 0, z: -5.4, yaw: 0.15, pitch: -0.04 }) {
  return {
    x: start.x,
    y: start.y ?? 0,
    z: start.z,
    vy: 0,
    yaw: start.yaw ?? 0,
    pitch: start.pitch ?? 0,
    grounded: true,
    bobPhase: 0,
    bobAmount: 0,
    sitting: null, // { id, x, y, z, yaw, standPos: [x, y, z], label }
  };
}

// Forward horizontal vector matching yaw (yaw=0 looks along +Z).
export function forwardXZ(yaw) {
  return [Math.sin(yaw), Math.cos(yaw)];
}

export function lookVector(yaw, pitch) {
  const cp = Math.cos(pitch);
  return [Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp];
}

// Highest walkable floor elevation under (x, z) that the player can step onto.
export function sampleFloorHeight(x, z, currentY, floors) {
  let best = 0;
  const maxStep = 0.65;
  for (const f of floors) {
    if (x < f.x0 - 0.15 || x > f.x1 + 0.15 || z < f.z0 - 0.15 || z > f.z1 + 0.15) continue;
    const h = typeof f.yAt === "function" ? f.yAt(x, z) : f.y;
    if (h <= currentY + maxStep && h > best) best = h;
  }
  return best;
}

// Resolve circle-vs-AABB collisions in XZ for obstacles that block the player's current elevation.
export function resolveCollisions(x, z, y, colliders, radius = PLAYER_RADIUS) {
  let px = clamp(x, -WORLD_LIMIT, WORLD_LIMIT);
  let pz = clamp(z, -WORLD_LIMIT, WORLD_LIMIT);
  for (let pass = 0; pass < 2; pass++) {
    for (const c of colliders) {
      const yMin = c.yMin ?? 0;
      const yMax = c.yMax ?? 10;
      if (y + 1.65 <= yMin || y >= yMax - 0.25) continue;
      const cx = clamp(px, c.x0, c.x1);
      const cz = clamp(pz, c.z0, c.z1);
      const dx = px - cx;
      const dz = pz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        px = cx + (dx / d) * radius;
        pz = cz + (dz / d) * radius;
      } else {
        // Inside AABB: push out along shortest axis.
        const dl = Math.abs(px - c.x0);
        const dr = Math.abs(c.x1 - px);
        const db = Math.abs(pz - c.z0);
        const df = Math.abs(c.z1 - pz);
        const m = Math.min(dl, dr, db, df);
        if (m === dl) px = c.x0 - radius;
        else if (m === dr) px = c.x1 + radius;
        else if (m === db) pz = c.z0 - radius;
        else pz = c.z1 + radius;
      }
    }
  }
  return [px, pz];
}

export function stepPlayer(player, input, dt, { colliders = [], floors = [], reducedMotion = false } = {}) {
  const stepDt = Math.min(dt, 0.05);

  // Stand up automatically if player tries to move or jump while seated.
  if (player.sitting) {
    const wantsMove = Math.abs(input.forward) > 0.1 || Math.abs(input.right) > 0.1 || input.jump;
    if (wantsMove) {
      const [sx, sy, sz] = player.sitting.standPos;
      player.x = sx;
      player.y = sy;
      player.z = sz;
      player.sitting = null;
    } else {
      player.bobAmount = 0;
      return;
    }
  }

  const speed = input.sprint ? SPRINT_SPEED : WALK_SPEED;
  const [fx, fz] = forwardXZ(player.yaw);
  // Right vector in a right-handed Y-up frame where forward = (sin yaw, 0, cos yaw):
  // cross(forward, UP) = (-cos yaw, 0, sin yaw)
  const rx = -fz;
  const rz = fx;

  let mx = fx * input.forward + rx * input.right;
  let mz = fz * input.forward + rz * input.right;
  const mag = Math.hypot(mx, mz);
  if (mag > 1e-4) {
    const k = Math.min(1, mag) / mag;
    mx *= k * speed;
    mz *= k * speed;
  }

  const [nx, nz] = resolveCollisions(player.x + mx * stepDt, player.z + mz * stepDt, player.y, colliders);
  const moved = Math.hypot(nx - player.x, nz - player.z);
  player.x = nx;
  player.z = nz;

  const floorY = sampleFloorHeight(player.x, player.z, player.y, floors);
  if (player.grounded && input.jump) {
    player.vy = JUMP_SPEED;
    player.grounded = false;
  }
  player.vy -= GRAVITY * stepDt;
  player.y += player.vy * stepDt;

  if (player.y <= floorY) {
    player.y = floorY;
    player.vy = 0;
    player.grounded = true;
  } else if (player.grounded && player.y - floorY < 0.35 && player.vy <= 0) {
    player.y = floorY;
    player.vy = 0;
  } else {
    player.grounded = false;
  }

  if (!reducedMotion && player.grounded && moved > 0.002) {
    player.bobPhase += stepDt * (input.sprint ? 11.5 : 8.5);
    player.bobAmount = Math.min(1, player.bobAmount + stepDt * 6);
  } else {
    player.bobAmount = Math.max(0, player.bobAmount - stepDt * 8);
  }
}

export function cameraFromPlayer(player, aspect, fov = 62) {
  const baseH = player.sitting ? SIT_EYE_HEIGHT : EYE_HEIGHT;
  const bob = player.sitting ? 0 : Math.sin(player.bobPhase) * 0.035 * player.bobAmount;
  const eye = [player.x, player.y + baseH + bob, player.z];
  const dir = lookVector(player.yaw, player.pitch);
  const target = [eye[0] + dir[0], eye[1] + dir[1], eye[2] + dir[2]];
  return { eye, target, fov, aspect };
}

// Pick the best interactable object in front of the player's gaze.
export function findFocusedInteractable(player, interactables, minDot = 0.62) {
  const eyeY = player.y + (player.sitting ? SIT_EYE_HEIGHT : EYE_HEIGHT);
  const dir = lookVector(player.yaw, player.pitch);
  let best = null;
  let bestScore = Infinity;

  for (const item of interactables) {
    const dx = item.pos[0] - player.x;
    const dy = item.pos[1] - eyeY;
    const dz = item.pos[2] - player.z;
    const dist = Math.hypot(dx, dy, dz);
    const maxDist = item.radius ?? 3.4;
    if (dist > maxDist || dist < 0.05) continue;
    const dot = (dx * dir[0] + dy * dir[1] + dz * dir[2]) / dist;
    if (dot < minDot) continue;
    const score = dist * (1.35 - dot);
    if (score < bestScore) {
      bestScore = score;
      best = { item, dist };
    }
  }
  return best ? best.item : null;
}
