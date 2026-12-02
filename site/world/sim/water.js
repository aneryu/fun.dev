// The park pond is real water (docs/town-life-design.md §0.8): a shallow bowl you can wade into,
// knee-to-thigh deep in the middle, with gently sloping banks. Things float or sink by what they
// are made of; residents walk round it (it's a nav-only obstacle) unless someone puts them in.

export const POND = { x0: -21.0, x1: -15.0, z0: -14.0, z1: -9.0, depth: 0.6, shelf: 1.1, surface: -0.03 };

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export function inPond(x, z, margin = 0) {
  return x > POND.x0 - margin && x < POND.x1 + margin && z > POND.z0 - margin && z < POND.z1 + margin;
}

// Height of the pond floor (0 outside the pond).
export function pondFloor(x, z) {
  if (!inPond(x, z)) return 0;
  const edge = Math.min(x - POND.x0, POND.x1 - x, z - POND.z0, POND.z1 - z);
  return -POND.depth * smooth(edge / POND.shelf);
}

// The bowl as triangles (for the physics mesh): a grid over the pond rectangle.
export function pondTriangles(step = 0.25) {
  const nx = Math.round((POND.x1 - POND.x0) / step);
  const nz = Math.round((POND.z1 - POND.z0) / step);
  const P = (i, j) => {
    const x = POND.x0 + (i / nx) * (POND.x1 - POND.x0);
    const z = POND.z0 + (j / nz) * (POND.z1 - POND.z0);
    return [x, pondFloor(x, z), z];
  };
  const tris = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    // Wound so the normals point up.
    tris.push([P(i, j), P(i, j + 1), P(i + 1, j + 1)], [P(i, j), P(i + 1, j + 1), P(i + 1, j)]);
  }
  return tris;
}
