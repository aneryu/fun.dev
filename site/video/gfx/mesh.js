// Procedural 3D MeshBuilder producing GPU-ready interleaved vertex & uint32 index buffers.
// Vertex layout (64 bytes = 16 floats):
//   0..2  pos (vec3f)
//   3..5  normal (vec3f)
//   6..7  uv (vec2f)
//   8..11 color (vec4f: rgb tint, alpha/unused)
//   12..15 matParams (vec4f: x=texLayer, y=roughness, z=emissive, w=windWeight)

import { transformDir, transformPoint, v3Add, v3Cross, v3Normalize, v3Scale, v3Sub } from "./math.js";

export const VERTEX_FLOATS = 16;
export const VERTEX_STRIDE = VERTEX_FLOATS * 4;

export const TEX_LAGOON_PAINT = 0;
export const TEX_SALTWOOD = 1;
export const TEX_CRATE_WOOD = 2;
export const TEX_TERRACOTTA = 3;
export const TEX_SOLAR_METAL = 4;
export const TEX_DARK_BARK = 5;
export const TEX_CORRUGATED = 6;
export const TEX_SAIL_CANVAS = 7;
export const TEX_CHAR_FACE = 8;

export class MeshBuilder {
  constructor() {
    this.verts = [];
    this.indices = [];
  }

  get vertexCount() {
    return this.verts.length / VERTEX_FLOATS;
  }

  pushVertex(pos, normal, uv, color, mat) {
    const idx = this.vertexCount;
    this.verts.push(
      pos[0], pos[1], pos[2],
      normal[0], normal[1], normal[2],
      uv[0], uv[1],
      color[0], color[1], color[2], color[3] ?? 1,
      mat.texLayer ?? TEX_SALTWOOD,
      mat.roughness ?? 0.72,
      mat.emissive ?? 0,
      mat.wind ?? 0
    );
    return idx;
  }

  addQuad(p0, p1, p2, p3, normal, uv0, uv1, uv2, uv3, color, mat) {
    const base = this.vertexCount;
    this.pushVertex(p0, normal, uv0, color, mat);
    this.pushVertex(p1, normal, uv1, color, mat);
    this.pushVertex(p2, normal, uv2, color, mat);
    this.pushVertex(p3, normal, uv3, color, mat);
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /**
   * Add an oriented box with world-scaled UVs so wood planks never stretch awkwardly.
   */
  addBox(size, matrix, color = [1, 1, 1, 1], mat = {}) {
    const [sx, sy, sz] = size;
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const uvScale = mat.uvScale ?? 0.5;

    const faces = [
      {
        n: [0, 0, 1],
        p: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]],
        u: sx * uvScale,
        v: sy * uvScale,
      },
      {
        n: [0, 0, -1],
        p: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]],
        u: sx * uvScale,
        v: sy * uvScale,
      },
      {
        n: [1, 0, 0],
        p: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]],
        u: sz * uvScale,
        v: sy * uvScale,
      },
      {
        n: [-1, 0, 0],
        p: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]],
        u: sz * uvScale,
        v: sy * uvScale,
      },
      {
        n: [0, 1, 0],
        p: [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]],
        u: sx * uvScale,
        v: sz * uvScale,
      },
      {
        n: [0, -1, 0],
        p: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]],
        u: sx * uvScale,
        v: sz * uvScale,
      },
    ];

    for (const f of faces) {
      const n = matrix ? transformDir(matrix, f.n) : f.n;
      const pts = matrix ? f.p.map((pt) => transformPoint(matrix, pt)) : f.p;
      this.addQuad(
        pts[0], pts[1], pts[2], pts[3],
        n,
        [0, 0], [f.u, 0], [f.u, f.v], [0, f.v],
        color,
        mat
      );
    }
  }

  /**
   * Add a tapered cylinder / cone along local Y axis from -height/2 to +height/2.
   */
  addCylinder(rBottom, rTop, height, segments, matrix, color = [1, 1, 1, 1], mat = {}) {
    const hy = height * 0.5;
    const base = this.vertexCount;
    const slope = (rBottom - rTop) / Math.max(height, 1e-4);

    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const ang = u * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const localN = v3Normalize([ca, slope, sa]);
      const n = matrix ? transformDir(matrix, localN) : localN;

      const pBot = matrix ? transformPoint(matrix, [ca * rBottom, -hy, sa * rBottom]) : [ca * rBottom, -hy, sa * rBottom];
      const pTop = matrix ? transformPoint(matrix, [ca * rTop, hy, sa * rTop]) : [ca * rTop, hy, sa * rTop];

      this.pushVertex(pBot, n, [u * 2, 0], color, mat);
      this.pushVertex(pTop, n, [u * 2, height * 0.5], color, mat);
    }

    for (let i = 0; i < segments; i++) {
      const a = base + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      this.indices.push(a, b, d, a, d, c);
    }

    // Top & bottom caps
    const addCap = (y, radius, upDir) => {
      if (radius <= 1e-4) return;
      const n = matrix ? transformDir(matrix, [0, upDir, 0]) : [0, upDir, 0];
      const center = matrix ? transformPoint(matrix, [0, y, 0]) : [0, y, 0];
      const cIdx = this.pushVertex(center, n, [0.5, 0.5], color, mat);
      const ringStart = this.vertexCount;
      for (let i = 0; i <= segments; i++) {
        const ang = (i / segments) * Math.PI * 2;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const pt = matrix ? transformPoint(matrix, [ca * radius, y, sa * radius]) : [ca * radius, y, sa * radius];
        this.pushVertex(pt, n, [0.5 + ca * 0.5, 0.5 + sa * 0.5], color, mat);
      }
      for (let i = 0; i < segments; i++) {
        if (upDir > 0) this.indices.push(cIdx, ringStart + i + 1, ringStart + i);
        else this.indices.push(cIdx, ringStart + i, ringStart + i + 1);
      }
    };

    if (!mat.openEnded) {
      addCap(hy, rTop, 1);
      addCap(-hy, rBottom, -1);
    }
  }

  /**
   * Add a smooth ellipsoid / sphere.
   */
  addEllipsoid(rx, ry, rz, segU, segV, matrix, color = [1, 1, 1, 1], mat = {}) {
    const base = this.vertexCount;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const phi = v * Math.PI;
      const sp = Math.sin(phi);
      const cp = Math.cos(phi);
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const theta = u * Math.PI * 2;
        const ct = Math.cos(theta);
        const st = Math.sin(theta);

        const lx = rx * sp * ct;
        const ly = ry * cp;
        const lz = rz * sp * st;
        const ln = v3Normalize([sp * ct / Math.max(rx, 1e-4), cp / Math.max(ry, 1e-4), sp * st / Math.max(rz, 1e-4)]);

        const p = matrix ? transformPoint(matrix, [lx, ly, lz]) : [lx, ly, lz];
        const n = matrix ? transformDir(matrix, ln) : ln;
        this.pushVertex(p, n, [u * 2, v * 2], color, mat);
      }
    }

    const row = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = base + iv * row + iu;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        this.indices.push(a, b, d, a, d, c);
      }
    }
  }

  /**
   * Add a 3D curved tube along an array of `{ pos, radius }` points (great for tree trunks,
   * branches, fishing rods, ropes, string light cables, and scarf!).
   */
  addTube(points, radialSegs = 8, color = [1, 1, 1, 1], mat = {}) {
    if (points.length < 2) return;
    const base = this.vertexCount;
    let prevRight = null;

    for (let i = 0; i < points.length; i++) {
      const curr = points[i].pos;
      const r = points[i].radius;
      const prev = points[Math.max(0, i - 1)].pos;
      const next = points[Math.min(points.length - 1, i + 1)].pos;
      const tangent = v3Normalize(v3Sub(next, prev));

      let right;
      if (!prevRight) {
        const up = Math.abs(tangent[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
        right = v3Normalize(v3Cross(up, tangent));
      } else {
        // Parallel transport frame to prevent twisting
        const dot = prevRight[0] * tangent[0] + prevRight[1] * tangent[1] + prevRight[2] * tangent[2];
        right = v3Normalize(v3Sub(prevRight, v3Scale(tangent, dot)));
      }
      prevRight = right;
      const bitangent = v3Normalize(v3Cross(tangent, right));
      const vCoord = i / (points.length - 1);

      for (let j = 0; j <= radialSegs; j++) {
        const uCoord = j / radialSegs;
        const ang = uCoord * Math.PI * 2;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const normal = v3Normalize(v3Add(v3Scale(right, ca), v3Scale(bitangent, sa)));
        const pos = v3Add(curr, v3Scale(normal, r));
        const localMat = typeof mat.windFn === "function" ? { ...mat, wind: mat.windFn(vCoord, pos) } : mat;
        this.pushVertex(pos, normal, [uCoord * 2, vCoord * 3], color, localMat);
      }
    }

    const row = radialSegs + 1;
    for (let i = 0; i < points.length - 1; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = base + i * row + j;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        this.indices.push(a, b, d, a, d, c);
      }
    }
  }

  /**
   * Add a soft Ghibli foliage puff cluster (faceted organic sphere with outward-biased normals
   * and vertical light gradient baked into vertex color).
   */
  addFoliagePuff(center, rx, ry, rz, crownCenter, baseColor, rng, mat = {}) {
    const segU = 9;
    const segV = 6;
    const base = this.vertexCount;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const phi = v * Math.PI;
      const sp = Math.sin(phi);
      const cp = Math.cos(phi);
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const theta = u * Math.PI * 2;
        const ct = Math.cos(theta);
        const st = Math.sin(theta);

        // Gentle organic lumpiness without jagged spikes
        const wobble = 1 + 0.14 * Math.sin(theta * 3 + phi * 2 + center[0] * 4) + 0.08 * Math.cos(theta * 5 - center[2] * 3);
        const lx = rx * sp * ct * wobble;
        const ly = ry * cp * wobble;
        const lz = rz * sp * st * wobble;
        const p = [center[0] + lx, center[1] + ly, center[2] + lz];

        // Blend local normal with crown-outward normal for painterly Ghibli canopy shading!
        const localN = v3Normalize([sp * ct, cp, sp * st]);
        const crownN = v3Normalize(v3Sub(p, crownCenter));
        const n = v3Normalize(v3Add(v3Scale(localN, 0.35), v3Scale(crownN, 0.65)));

        const heightBias = Math.max(0, Math.min(1, (p[1] - (crownCenter[1] - 1.0)) / 2.2));
        const jitter = (rng() - 0.5) * 0.08;
        const c = [
          Math.min(1, Math.max(0, baseColor[0] * (0.72 + 0.42 * heightBias) + jitter)),
          Math.min(1, Math.max(0, baseColor[1] * (0.75 + 0.36 * heightBias) + jitter)),
          Math.min(1, Math.max(0, baseColor[2] * (0.78 + 0.28 * heightBias) + jitter)),
          1,
        ];

        this.pushVertex(p, n, [u * 2, v * 2], c, {
          texLayer: TEX_FOLIAGE,
          roughness: 0.82,
          emissive: 0,
          wind: mat.wind ?? 0.85,
        });
      }
    }

    const row = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = base + iv * row + iu;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        this.indices.push(a, b, d, a, d, c);
      }
    }
  }

  /**
   * Add a smooth curved billowing cloth / canvas surface between 4 corner points with
   * natural catenary sag + wind pillowing (great for sail awnings, windmill sails, and tarps!).
   */
  addBillowingCloth(p00, p10, p11, p01, segU, segV, sagY, pillowDir, color = [1, 1, 1, 1], mat = {}) {
    const base = this.vertexCount;
    const pts = [];
    const grid = (u, v) => {
      const top = [
        p00[0] + (p10[0] - p00[0]) * u,
        p00[1] + (p10[1] - p00[1]) * u,
        p00[2] + (p10[2] - p00[2]) * u,
      ];
      const bot = [
        p01[0] + (p11[0] - p01[0]) * u,
        p01[1] + (p11[1] - p01[1]) * u,
        p01[2] + (p11[2] - p01[2]) * u,
      ];
      const p = [
        top[0] + (bot[0] - top[0]) * v,
        top[1] + (bot[1] - top[1]) * v,
        top[2] + (bot[2] - top[2]) * v,
      ];
      const edgeFade = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
      const waveRipple = Math.sin(u * Math.PI * 3.0) * 0.03 * edgeFade;
      p[0] += pillowDir[0] * (edgeFade + waveRipple);
      p[1] += pillowDir[1] * (edgeFade + waveRipple) - sagY * edgeFade;
      p[2] += pillowDir[2] * (edgeFade + waveRipple);
      return p;
    };

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        pts.push(grid(u, v));
      }
    }

    const row = segU + 1;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const pL = pts[iv * row + Math.max(0, iu - 1)];
        const pR = pts[iv * row + Math.min(segU, iu + 1)];
        const pD = pts[Math.max(0, iv - 1) * row + iu];
        const pU = pts[Math.min(segV, iv + 1) * row + iu];
        const n = v3Normalize(v3Cross(v3Sub(pR, pL), v3Sub(pU, pD)));
        const edgePin = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
        const localMat = { ...mat, wind: (mat.wind ?? 0.65) * edgePin };
        this.pushVertex(pts[iv * row + iu], n, [u * (mat.uvU ?? 1.5), v * (mat.uvV ?? 1.5)], color, localMat);
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = base + iv * row + iu;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        this.indices.push(a, b, d, a, d, c);
      }
    }
  }

  /**
   * Add a curved flat-cambered ribbon strip along `{ pos, width, normal }` control points.
   * Produces glossy layered Pixar/Ghibli hair locks, cloth banners, and fluttering scarves
   * with a crisp 3-vertex cross-section camber (ZERO bulky cylinder tubes!).
   */
  addFlatRibbon(points, color = [1, 1, 1, 1], mat = {}) {
    if (points.length < 2) return;
    const base = this.vertexCount;
    for (let i = 0; i < points.length; i++) {
      const curr = points[i];
      const prev = points[Math.max(0, i - 1)].pos;
      const next = points[Math.min(points.length - 1, i + 1)].pos;
      const tangent = v3Normalize(v3Sub(next, prev));
      const outN = v3Normalize(curr.normal || [0, 0, 1]);
      const side = v3Normalize(v3Cross(outN, tangent));
      const trueN = v3Normalize(v3Cross(tangent, side));
      const hw = curr.width * 0.5;
      const camber = curr.camber ?? curr.width * 0.16;
      const vCoord = i / (points.length - 1);
      const localMat = typeof mat.windFn === "function" ? { ...mat, wind: mat.windFn(vCoord, curr.pos) } : mat;

      const pL = v3Add(curr.pos, v3Scale(side, -hw));
      const pM = v3Add(curr.pos, v3Scale(trueN, camber));
      const pR = v3Add(curr.pos, v3Scale(side, hw));

      const nL = v3Normalize(v3Add(v3Scale(trueN, 0.82), v3Scale(side, -0.57)));
      const nR = v3Normalize(v3Add(v3Scale(trueN, 0.82), v3Scale(side, 0.57)));

      const edgeAO = Math.max(0.45, (color[3] ?? 1) * 0.84);
      const midCol = [color[0], color[1], color[2], color[3] ?? 1];
      const edgeCol = [color[0], color[1], color[2], edgeAO];

      this.pushVertex(pL, nL, [0.0, vCoord], edgeCol, localMat);
      this.pushVertex(pM, trueN, [0.5, vCoord], midCol, localMat);
      this.pushVertex(pR, nR, [1.0, vCoord], edgeCol, localMat);
    }

    for (let i = 0; i < points.length - 1; i++) {
      const r0 = base + i * 3;
      const r1 = r0 + 3;
      // Winding verified: side = cross(outN, tangent), trueN = cross(tangent, side) -> (r0, r1, r1+1) has normal +trueN!
      this.indices.push(r0, r1, r1 + 1, r0, r1 + 1, r0 + 1);
      this.indices.push(r0 + 1, r1 + 1, r1 + 2, r0 + 1, r1 + 2, r0 + 2);
    }
  }

  /**
   * Add a smooth revolved Lathe surface around the local Y axis from a profile array `[{ r, y }]`.
   * Supports optional `waveFn(angle, r, y)` for organic undulations (e.g. woven straw hat brim!).
   */
  addLathe(profile, segments, matrix, color = [1, 1, 1, 1], mat = {}, { waveFn = null, uvVScale = 1.0 } = {}) {
    if (!profile || profile.length < 2) return;
    const rings = profile.length;
    const base = this.vertexCount;

    // Precompute profile arc-length V coordinates and analytic profile normals
    const vCoords = [0];
    for (let j = 1; j < rings; j++) {
      const dr = profile[j].r - profile[j - 1].r;
      const dy = profile[j].y - profile[j - 1].y;
      vCoords.push(vCoords[j - 1] + Math.hypot(dr, dy));
    }

    for (let j = 0; j < rings; j++) {
      const prev = profile[Math.max(0, j - 1)];
      const next = profile[Math.min(rings - 1, j + 1)];
      const tr = next.r - prev.r;
      const ty = next.y - prev.y;
      // Outward 2D profile normal = (ty, -tr)
      const nLen = Math.hypot(ty, tr) || 1;
      const nr = ty / nLen;
      const ny = -tr / nLen;
      const pr = profile[j].r;
      const py = profile[j].y;
      const vCoord = vCoords[j] * uvVScale;

      for (let i = 0; i <= segments; i++) {
        const u = i / segments;
        const ang = u * Math.PI * 2;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const dyWave = waveFn ? waveFn(ang, pr, py) : 0;
        const localP = [ca * pr, py + dyWave, sa * pr];
        const localN = v3Normalize([ca * nr, ny, sa * nr]);
        const p = matrix ? transformPoint(matrix, localP) : localP;
        const n = matrix ? transformDir(matrix, localN) : localN;
        this.pushVertex(p, n, [u * 2.0, vCoord], color, mat);
      }
    }

    const row = segments + 1;
    for (let j = 0; j < rings - 1; j++) {
      for (let i = 0; i < segments; i++) {
        const a = base + j * row + i;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        this.indices.push(a, c, d, a, d, b);
      }
    }
  }

  /**
   * Add a chamfered / beveled box so timber planks, crates, window frames, and books
   * catch crisp warm raking sunlight edge highlights instead of harsh 90-degree cubes!
   */
  addBeveledBox(size, bevel, matrix, color = [1, 1, 1, 1], mat = {}) {
    const [sx, sy, sz] = size;
    const b = Math.min(bevel, sx * 0.22, sy * 0.22, sz * 0.22);
    if (b <= 0.0005) {
      this.addBox(size, matrix, color, mat);
      return;
    }
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const ix = hx - b;
    const iy = hy - b;
    const iz = hz - b;
    const uvS = mat.uvScale ?? 0.5;

    const emitQuad = (pts, localN, uSpan, vSpan, shade = 1.0) => {
      const n = matrix ? transformDir(matrix, localN) : localN;
      const wp = matrix ? pts.map((p) => transformPoint(matrix, p)) : pts;
      const c = shade === 1.0 ? color : [color[0], color[1], color[2], Math.max(0.25, (color[3] ?? 1) * shade)];
      this.addQuad(wp[0], wp[1], wp[2], wp[3], n, [0, 0], [uSpan * uvS, 0], [uSpan * uvS, vSpan * uvS], [0, vSpan * uvS], c, mat);
    };

    // 6 main inset faces
    emitQuad([[-ix, -iy, hz], [ix, -iy, hz], [ix, iy, hz], [-ix, iy, hz]], [0, 0, 1], ix * 2, iy * 2);
    emitQuad([[ix, -iy, -hz], [-ix, -iy, -hz], [-ix, iy, -hz], [ix, iy, -hz]], [0, 0, -1], ix * 2, iy * 2);
    emitQuad([[hx, -iy, iz], [hx, -iy, -iz], [hx, iy, -iz], [hx, iy, iz]], [1, 0, 0], iz * 2, iy * 2);
    emitQuad([[-hx, -iy, -iz], [-hx, -iy, iz], [-hx, iy, iz], [-hx, iy, -iz]], [-1, 0, 0], iz * 2, iy * 2);
    emitQuad([[-ix, hy, iz], [ix, hy, iz], [ix, hy, -iz], [-ix, hy, -iz]], [0, 1, 0], ix * 2, iz * 2);
    emitQuad([[-ix, -hy, -iz], [ix, -hy, -iz], [ix, -hy, iz], [-ix, -hy, iz]], [0, -1, 0], ix * 2, iz * 2);

    // 12 chamfered edge strips
    const d = 0.7071;
    // Top 4 bevels
    emitQuad([[-ix, iy, hz], [ix, iy, hz], [ix, hy, iz], [-ix, hy, iz]], [0, d, d], ix * 2, b * 1.4, 0.96);
    emitQuad([[ix, iy, -hz], [-ix, iy, -hz], [-ix, hy, -iz], [ix, hy, -iz]], [0, d, -d], ix * 2, b * 1.4, 0.96);
    emitQuad([[hx, iy, iz], [hx, iy, -iz], [ix, hy, -iz], [ix, hy, iz]], [d, d, 0], iz * 2, b * 1.4, 0.96);
    emitQuad([[-hx, iy, -iz], [-hx, iy, iz], [-ix, hy, iz], [-ix, hy, -iz]], [-d, d, 0], iz * 2, b * 1.4, 0.96);
    // Bottom 4 bevels
    emitQuad([[-ix, -hy, iz], [ix, -hy, iz], [ix, -iy, hz], [-ix, -iy, hz]], [0, -d, d], ix * 2, b * 1.4, 0.88);
    emitQuad([[ix, -hy, -iz], [-ix, -hy, -iz], [-ix, -iy, -hz], [ix, -iy, -hz]], [0, -d, -d], ix * 2, b * 1.4, 0.88);
    emitQuad([[ix, -hy, iz], [ix, -hy, -iz], [hx, -iy, -iz], [hx, -iy, iz]], [d, -d, 0], iz * 2, b * 1.4, 0.88);
    emitQuad([[-ix, -hy, -iz], [-ix, -hy, iz], [-hx, -iy, iz], [-hx, -iy, -iz]], [-d, -d, 0], iz * 2, b * 1.4, 0.88);
    // Vertical 4 bevels
    emitQuad([[ix, -iy, hz], [hx, -iy, iz], [hx, iy, iz], [ix, iy, hz]], [d, 0, d], b * 1.4, iy * 2, 0.94);
    emitQuad([[hx, -iy, -iz], [ix, -iy, -hz], [ix, iy, -hz], [hx, iy, -iz]], [d, 0, -d], b * 1.4, iy * 2, 0.94);
    emitQuad([[-ix, -iy, -hz], [-hx, -iy, -iz], [-hx, iy, -iz], [-ix, iy, -hz]], [-d, 0, -d], b * 1.4, iy * 2, 0.94);
    emitQuad([[-hx, -iy, iz], [-ix, -iy, hz], [-ix, iy, hz], [-hx, iy, iz]], [-d, 0, d], b * 1.4, iy * 2, 0.94);
  }

  /**
   * Add a curved corrugated barrel-vault / Quonset arch shell along local Z from -len/2 to +len/2.
   */
  addArchShell(radiusX, radiusY, length, thickness, arcSegs, matrix, color = [1, 1, 1, 1], mat = {}) {
    const hz = length * 0.5;
    const base = this.vertexCount;
    for (let i = 0; i <= arcSegs; i++) {
      const u = i / arcSegs;
      const ang = u * Math.PI; // 0 (right) -> PI (left)
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const rxO = radiusX + thickness * 0.5;
      const ryO = radiusY + thickness * 0.5;
      const ln = v3Normalize([ca / rxO, sa / ryO, 0]);
      const n = matrix ? transformDir(matrix, ln) : ln;

      const pFront = matrix ? transformPoint(matrix, [ca * rxO, sa * ryO, hz]) : [ca * rxO, sa * ryO, hz];
      const pBack = matrix ? transformPoint(matrix, [ca * rxO, sa * ryO, -hz]) : [ca * rxO, sa * ryO, -hz];
      this.pushVertex(pFront, n, [u * 2.2, 0], color, mat);
      this.pushVertex(pBack, n, [u * 2.2, length * 0.45], color, mat);
    }
    for (let i = 0; i < arcSegs; i++) {
      const a = base + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      this.indices.push(a, b, d, a, d, c);
    }
  }

  upload(device, label = "mesh") {
    const vertexData = new Float32Array(this.verts);
    const indexData = new Uint32Array(this.indices);

    const vertexBuffer = device.createBuffer({
      label: `${label}-vb`,
      size: Math.max(64, vertexData.byteLength),
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    if (vertexData.byteLength > 0) {
      device.queue.writeBuffer(vertexBuffer, 0, vertexData);
    }

    const indexBuffer = device.createBuffer({
      label: `${label}-ib`,
      size: Math.max(16, indexData.byteLength),
      usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
    });
    if (indexData.byteLength > 0) {
      device.queue.writeBuffer(indexBuffer, 0, indexData);
    }

    return {
      vertexBuffer,
      indexBuffer,
      indexCount: indexData.length,
      destroy() {
        vertexBuffer.destroy();
        indexBuffer.destroy();
      },
    };
  }
}
