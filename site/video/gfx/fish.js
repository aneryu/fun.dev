// Realistic 3D Marine Fish Ecology Module (WebGPU + Android WebGL2 compatible).
// Builds anatomically streamlined fusiform fish (pointed snout, dorsal fin, pectoral fins,
// forked V-tail caudal fin, iridescent countershading) and drives:
//   - Deep oceanic seabed backdrop disc (supports crystal-clear alpha-blended translucent water)
//   - 18 schooling silver-blue mackerel swimming beneath the clear water around the pier & raft
//   - 3 larger golden-silver Mediterranean sea bream cruising near the fishing bobber
//   - 1 shimmering silver fish leaping out of the water with sunlit water droplets & splash rings
//   - Fresh glistening wet fish heaped in the pier bucket + hanging on the wooden drying rack

import {
  TAU,
  createRng,
  lerp,
  mat4Multiply,
  mat4TRS,
  transformPoint,
  v3Cross,
  v3Normalize,
  v3Sub,
} from "./math.js";
import { MeshBuilder, TEX_CORRUGATED, TEX_TERRACOTTA } from "./mesh.js";

/**
 * Add an anatomically streamlined 3D fish (head at +Z, forked tail at -Z) into `builder`.
 */
export function addAnatomicalFish(builder, matrix, {
  length = 0.42,
  height = 0.11,
  width = 0.062,
  dorsalCol = [0.22, 0.36, 0.48],
  flankCol = [0.76, 0.84, 0.88],
  bellyCol = [0.94, 0.96, 0.96],
  finCol = [0.46, 0.56, 0.62],
  roughness = 0.16,
} = {}) {
  const mat = { texLayer: TEX_TERRACOTTA, roughness };
  const metalScaleMat = { texLayer: TEX_CORRUGATED, roughness: Math.max(0.10, roughness - 0.04) };

  // Streamlined fusiform profile along Z from nose (+0.5) to caudal peduncle (-0.5)
  const sections = [
    { z: 0.50, rx: 0.04, ry: 0.05 },
    { z: 0.42, rx: 0.38, ry: 0.44 },
    { z: 0.28, rx: 0.78, ry: 0.86 },
    { z: 0.10, rx: 1.00, ry: 1.00 },
    { z: -0.08, rx: 0.92, ry: 0.92 },
    { z: -0.26, rx: 0.62, ry: 0.64 },
    { z: -0.40, rx: 0.30, ry: 0.34 },
    { z: -0.50, rx: 0.14, ry: 0.18 },
  ];

  const radialSegs = 12;
  const baseIdx = builder.vertexCount;
  const pts = [];
  const cols = [];

  for (let ir = 0; ir < sections.length; ir++) {
    const s = sections[ir];
    const lz = s.z * length;
    const rx = Math.max(0.002, s.rx * width * 0.5);
    const ry = Math.max(0.002, s.ry * height * 0.5);
    for (let iu = 0; iu <= radialSegs; iu++) {
      const u = iu / radialSegs;
      const th = u * TAU;
      const ca = Math.cos(th);
      const sa = Math.sin(th); // +1 = dorsal top, -1 = ventral belly
      const p = transformPoint(matrix, [ca * rx, sa * ry, lz]);
      pts.push(p);

      // Authentic pelagic countershading: dark blue-silver back -> bright metallic flank -> pearl belly
      const tTop = clamp01(sa * 0.5 + 0.5);
      let c;
      if (tTop > 0.52) {
        const k = (tTop - 0.52) / 0.48;
        c = [lerp(flankCol[0], dorsalCol[0], k), lerp(flankCol[1], dorsalCol[1], k), lerp(flankCol[2], dorsalCol[2], k), 0.96];
      } else {
        const k = tTop / 0.52;
        c = [lerp(bellyCol[0], flankCol[0], k), lerp(bellyCol[1], flankCol[1], k), lerp(bellyCol[2], flankCol[2], k), 0.98];
      }
      cols.push(c);
    }
  }

  const row = radialSegs + 1;
  for (let ir = 0; ir < sections.length; ir++) {
    const v = ir / (sections.length - 1);
    for (let iu = 0; iu <= radialSegs; iu++) {
      const u = iu / radialSegs;
      const idx = ir * row + iu;
      const pL = pts[ir * row + ((iu - 1 + radialSegs) % radialSegs)];
      const pR = pts[ir * row + ((iu + 1) % radialSegs)];
      const pD = pts[Math.max(0, ir - 1) * row + iu];
      const pU = pts[Math.min(sections.length - 1, ir + 1) * row + iu];
      // Verified outward normal for +Z -> -Z loft with (cos, sin) cross section
      const n = v3Normalize(v3Cross(v3Sub(pU, pD), v3Sub(pR, pL)));
      builder.pushVertex(pts[idx], n, [u * 1.5, v * 1.5], cols[idx], metalScaleMat);
    }
  }

  for (let ir = 0; ir < sections.length - 1; ir++) {
    for (let iu = 0; iu < radialSegs; iu++) {
      const a = baseIdx + ir * row + iu;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      builder.indices.push(a, c, d, a, d, b);
    }
  }

  // Crisp forked V-tail caudal fin (upper & lower lobes)
  const addFinQuad = (p0, p1, p2, p3, col) => {
    const t0 = transformPoint(matrix, p0);
    const t1 = transformPoint(matrix, p1);
    const t2 = transformPoint(matrix, p2);
    const t3 = transformPoint(matrix, p3);
    const n = v3Normalize(v3Cross(v3Sub(t1, t0), v3Sub(t2, t0)));
    builder.addQuad(t0, t1, t2, t3, n, [0, 0], [1, 0], [1, 1], [0, 1], col, mat);
  };

  const fc = [...finCol, 0.90];
  // Upper & lower forked tail fin lobes
  addFinQuad(
    [0, height * 0.08, -length * 0.47],
    [0, height * 0.68, -length * 0.76],
    [0, height * 0.14, -length * 0.62],
    [0, 0, -length * 0.48],
    fc
  );
  addFinQuad(
    [0, 0, -length * 0.48],
    [0, -height * 0.14, -length * 0.62],
    [0, -height * 0.64, -length * 0.74],
    [0, -height * 0.08, -length * 0.47],
    fc
  );
  // Swept dorsal fin along top back
  addFinQuad(
    [0, height * 0.46, length * 0.12],
    [0, height * 0.88, -length * 0.06],
    [0, height * 0.72, -length * 0.20],
    [0, height * 0.34, -length * 0.22],
    fc
  );
  // Swept pectoral side fins
  for (const side of [-1, 1]) {
    addFinQuad(
      [side * width * 0.42, -height * 0.12, length * 0.22],
      [side * width * 1.45, -height * 0.34, length * 0.04],
      [side * width * 1.15, -height * 0.36, -length * 0.06],
      [side * width * 0.38, -height * 0.18, length * 0.08],
      fc
    );
    // Tiny glossy dark eye on each side of head
    builder.addEllipsoid(
      width * 0.13, height * 0.12, width * 0.13, 6, 5,
      mat4Multiply(matrix, mat4TRS([side * width * 0.32, height * 0.10, length * 0.33])),
      [0.08, 0.09, 0.10, 0.98],
      { texLayer: TEX_TERRACOTTA, roughness: 0.10 }
    );
  }
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

/**
 * Add gleaming wet freshly-caught fish heaped in the wooden pier bucket AND realistic
 * anatomical fish hanging on the wooden drying rack!
 */
export function addPierCatchFish(builder, bucketPos, rackPos) {
  // 4 wet shimmering silver mackerel nestled cleanly inside & peeking over the rim of the wooden fish bucket!
  const bucketSpecs = [
    { off: [-0.03, 0.09, 0.02], rot: [0.72, 0.45, 0.22], len: 0.30 },
    { off: [0.04, 0.10, -0.02], rot: [-0.65, 2.25, 0.18], len: 0.31 },
    { off: [0.01, 0.08, 0.04], rot: [0.55, -1.15, -0.28], len: 0.28 },
    { off: [-0.02, 0.11, -0.03], rot: [0.85, 1.35, -0.20], len: 0.32 },
  ];
  for (const s of bucketSpecs) {
    const m = mat4TRS([bucketPos[0] + s.off[0], bucketPos[1] + s.off[1], bucketPos[2] + s.off[2]], s.rot);
    addAnatomicalFish(builder, m, {
      length: s.len,
      height: s.len * 0.25,
      width: s.len * 0.14,
      dorsalCol: [0.18, 0.32, 0.44],
      flankCol: [0.82, 0.88, 0.92],
      bellyCol: [0.96, 0.97, 0.98],
      roughness: 0.10, // freshly wet mirror-glisten!
    });
  }

  // 4 anatomical sun-drying coastal fish hanging by their tails along the pier drying rack!
  const twineMat = { texLayer: TEX_TERRACOTTA, roughness: 0.88 };
  for (let i = 0; i < 4; i++) {
    const fz = rackPos[2] - 0.30 + i * 0.20;
    builder.addTube(
      [{ pos: [rackPos[0], rackPos[1], fz], radius: 0.0045 }, { pos: [rackPos[0], rackPos[1] - 0.14, fz], radius: 0.0045 }],
      4, [0.80, 0.72, 0.54, 0.92], twineMat
    );
    const fm = mat4TRS([rackPos[0], rackPos[1] - 0.34, fz], [-Math.PI / 2, 0.28 * (i - 1.5), 0]);
    addAnatomicalFish(builder, fm, {
      length: 0.34 + (i % 2) * 0.05,
      height: 0.095,
      width: 0.048,
      dorsalCol: [0.28, 0.38, 0.46],
      flankCol: [0.70, 0.76, 0.80],
      bellyCol: [0.88, 0.88, 0.85],
      roughness: 0.32,
    });
  }
}

/**
 * Build the deep-water optical seabed disc + reusable anatomical fish & splash droplet meshes,
 * and return a deterministic per-frame evaluator `evalFish(t, bobberWorldXZ)`.
 */
export function buildFishEcology(renderer) {
  const rng = createRng(7719);

  // 1. Deep oceanic seabed backdrop disc (y = -4.2) so alpha-blended crystal-clear water reveals
  //    real underwater fish & submerged pontoons without ever bleeding sky through the sea floor!
  const seabedB = new MeshBuilder();
  const rings = [0, 3.5, 8.0, 18.0, 48.0, 115.0];
  const segs = 28;
  const baseIdx = seabedB.vertexCount;
  const seabedMat = { texLayer: TEX_TERRACOTTA, roughness: 0.95 };
  for (let ir = 0; ir < rings.length; ir++) {
    const rad = rings[ir];
    const tR = clamp01(rad / 26.0);
    // Sunlit shallow emerald-teal water column directly under the outpost fading into deep abyssal sapphire!
    const col = [
      lerp(0.025, 0.004, tR),
      lerp(0.24, 0.048, tR),
      lerp(0.27, 0.115, tR),
      1.0,
    ];
    for (let iu = 0; iu <= segs; iu++) {
      const ang = (iu / segs) * TAU;
      seabedB.pushVertex(
        [Math.cos(ang) * rad, -5.2 - tR * 4.0, Math.sin(ang) * rad],
        [0, 1, 0],
        [iu / segs * 4, ir / rings.length * 4],
        col,
        seabedMat
      );
    }
  }
  const row = segs + 1;
  for (let ir = 0; ir < rings.length - 1; ir++) {
    for (let iu = 0; iu < segs; iu++) {
      const a = baseIdx + ir * row + iu;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      seabedB.indices.push(a, b, d, a, d, c);
    }
  }
  const seabedMesh = renderer.uploadMesh(seabedB, "ocean-seabed-backdrop");

  // 2. Species A: Sleek Silver-Blue Pelagic Mackerel / Sardine (schooling fish)
  const mackerelB = new MeshBuilder();
  addAnatomicalFish(mackerelB, mat4TRS([0, 0, 0]), {
    length: 0.44,
    height: 0.105,
    width: 0.056,
    dorsalCol: [0.14, 0.34, 0.50],
    flankCol: [0.80, 0.90, 0.95],
    bellyCol: [0.96, 0.98, 1.00],
    finCol: [0.42, 0.58, 0.68],
    roughness: 0.14,
  });
  const mackerelMesh = renderer.uploadMesh(mackerelB, "fish-mackerel");

  // 3. Species B: Larger Golden-Silver Mediterranean Sea Bream / Dorado (cruising near bobber & leaping!)
  const breamB = new MeshBuilder();
  addAnatomicalFish(breamB, mat4TRS([0, 0, 0]), {
    length: 0.66,
    height: 0.185,
    width: 0.088,
    dorsalCol: [0.18, 0.42, 0.44],
    flankCol: [0.84, 0.86, 0.78],
    bellyCol: [0.98, 0.96, 0.92],
    finCol: [0.76, 0.68, 0.42],
    roughness: 0.12,
  });
  const breamMesh = renderer.uploadMesh(breamB, "fish-sea-bream");

  // 4. Organic asymmetric sea-spray droplet arc trailing behind the leaping silver fish!
  const splashDropB = new MeshBuilder();
  const dropSpecs = [
    [-0.14, 0.06, 0.04, 0.011], [-0.08, 0.14, -0.05, 0.016], [0.02, 0.24, 0.06, 0.013],
    [0.10, 0.30, -0.04, 0.010], [0.18, 0.22, 0.07, 0.015], [-0.04, 0.09, 0.11, 0.012],
    [0.06, 0.16, -0.10, 0.009], [0.22, 0.34, 0.02, 0.011], [-0.12, 0.18, -0.02, 0.008],
    [0.14, 0.12, 0.09, 0.014], [0.28, 0.28, -0.03, 0.009], [0.00, 0.05, -0.07, 0.017],
  ];
  for (const [dx, dy, dz, dr] of dropSpecs) {
    splashDropB.addEllipsoid(dr, dr * 1.45, dr, 6, 5, mat4TRS([dx, dy, dz], [0.2, 0, -0.3]), [0.95, 0.98, 1.0, 0.94], {
      texLayer: TEX_TERRACOTTA,
      roughness: 0.08,
      emissive: 0.18,
    });
  }
  const splashDropMesh = renderer.uploadMesh(splashDropB, "fish-splash-droplets");

  // Deterministic parameters for 20 schooling mackerel swimming right in the sunlit open foreground lagoon!
  const schools = [];
  for (let i = 0; i < 20; i++) {
    const isSchoolA = i < 12;
    schools.push({
      cx: isSchoolA ? -0.35 + (rng() - 0.5) * 0.85 : 2.15 + (rng() - 0.5) * 0.75,
      cz: isSchoolA ? 5.65 + (rng() - 0.5) * 0.85 : 5.15 + (rng() - 0.5) * 0.85,
      rx: (isSchoolA ? 2.15 : 1.65) + (rng() - 0.5) * 0.55,
      rz: (isSchoolA ? 1.45 : 1.35) + (rng() - 0.5) * 0.45,
      depth: -(0.42 + rng() * 0.48),
      speed: (isSchoolA ? 0.56 : -0.50) * (0.88 + rng() * 0.24),
      phase: (i / (isSchoolA ? 12 : 8)) * TAU + (rng() - 0.5) * 0.45,
      scale: 0.95 + rng() * 0.42,
      wiggleFreq: 8.5 + rng() * 3.5,
    });
  }

  // 3 larger golden-silver Mediterranean sea bream cruising curiously right around the fishing bobber!
  const breams = [
    { offX: -0.25, offZ: 0.45, rx: 1.35, rz: 1.05, depth: -0.48, speed: 0.44, phase: 0.3, scale: 1.12 },
    { offX: 0.72, offZ: -0.25, rx: 1.60, rz: 1.15, depth: -0.58, speed: -0.38, phase: 2.2, scale: 1.18 },
    { offX: -1.05, offZ: -0.45, rx: 1.75, rz: 1.25, depth: -0.52, speed: 0.34, phase: 4.0, scale: 1.06 },
  ];

  return {
    /**
     * Evaluate all live swimming underwater fish + panic scatter + glowing bioluminescent shoals at time `t`.
     * opts: { panicScatter: 0..1, bioShoal: 0..1, enableAmbientLeap: bool }
     */
    evalFish(t, bobberWorldXZ, opts = {}) {
      const panicScatter = opts.panicScatter || 0;
      const bioShoal = opts.bioShoal || 0;
      const enableAmbientLeap = opts.enableAmbientLeap !== undefined ? opts.enableAmbientLeap : true;

      const draws = [
        { mesh: seabedMesh, matrix: mat4TRS([0, 0, 0]), tint: [1, 1, 1, 0], castShadow: false },
      ];

      // Bioluminescent tint shift when the night sea ignites around the whales & floating outpost!
      const fishTint = bioShoal > 0.01
        ? [lerp(1.0, 0.36, bioShoal), lerp(1.05, 1.12, bioShoal), lerp(1.08, 1.35, bioShoal), bioShoal * 1.35]
        : [1.0, 1.05, 1.08, 0];

      // 20 schooling mackerel: calm grazing -> terrified radial scatter -> swirling bioluminescent vortex!
      for (let i = 0; i < schools.length; i++) {
        const f = schools[i];
        const ang = t * f.speed * (1 + panicScatter * 1.6 + bioShoal * 0.65) + f.phase;
        let x;
        let z;
        let vx;
        let vz;

        if (bioShoal > 0.05) {
          // Grand luminous vortex ringing the warm raft outpost (clearly visible from aerial finale camera!)
          const ringR = lerp(2.2, 5.2 + (i % 5) * 1.85, bioShoal);
          const orbitAng = t * (i % 2 === 0 ? 0.42 : -0.35) + (i / schools.length) * TAU;
          x = Math.cos(orbitAng) * ringR;
          z = 0.6 + Math.sin(orbitAng) * ringR * 0.88;
          vx = -Math.sin(orbitAng) * ringR * (i % 2 === 0 ? 0.42 : -0.35);
          vz = Math.cos(orbitAng) * ringR * 0.88 * (i % 2 === 0 ? 0.42 : -0.35);
        } else {
          const baseX = f.cx + Math.cos(ang) * f.rx;
          const baseZ = f.cz + Math.sin(ang) * f.rz;
          const dx = baseX - bobberWorldXZ[0];
          const dz = baseZ - bobberWorldXZ[1];
          const dLen = Math.hypot(dx, dz) || 1;
          const bolt = panicScatter * panicScatter * 8.5;
          x = baseX + (dx / dLen) * bolt;
          z = baseZ + (dz / dLen) * bolt;
          vx = lerp(-Math.sin(ang) * f.rx * f.speed, (dx / dLen) * 6.0, panicScatter);
          vz = lerp(Math.cos(ang) * f.rz * f.speed, (dz / dLen) * 6.0, panicScatter);
        }

        const y = lerp(f.depth, -0.14 - (i % 3) * 0.08, bioShoal) + Math.sin(t * 1.8 + f.phase) * 0.04;
        const wiggle = Math.sin(t * f.wiggleFreq * (1 + panicScatter * 1.8) + f.phase * 2.0) * (0.16 + panicScatter * 0.14);
        const heading = Math.atan2(vx, vz) + wiggle;
        const bank = Math.sin(t * f.wiggleFreq + f.phase * 2.0) * 0.12;
        const sc = f.scale * lerp(1.0, 1.48, bioShoal);
        const m = mat4TRS([x, y, z], [0.04 * Math.cos(t * 2.0 + f.phase), heading, bank], [sc, sc, sc]);
        draws.push({ mesh: mackerelMesh, matrix: m, tint: fishTint, castShadow: false });
      }

      // 3 larger golden-silver Mediterranean sea bream circling right near the fishing bobber!
      for (let i = 0; i < breams.length; i++) {
        const b = breams[i];
        const ang = t * b.speed + b.phase;
        const baseX = bobberWorldXZ[0] + b.offX + Math.cos(ang) * b.rx;
        const baseZ = bobberWorldXZ[1] + b.offZ + Math.sin(ang) * b.rz;
        const dx = baseX - bobberWorldXZ[0];
        const dz = baseZ - bobberWorldXZ[1];
        const dLen = Math.hypot(dx, dz) || 1;
        const bolt = panicScatter * panicScatter * 9.5;
        const x = bioShoal > 0.05 ? Math.cos(t * 0.32 + i * 2.1) * (4.2 + i * 1.3) : baseX + (dx / dLen) * bolt;
        const z = bioShoal > 0.05 ? 1.2 + Math.sin(t * 0.32 + i * 2.1) * (3.6 + i * 1.1) : baseZ + (dz / dLen) * bolt;
        const y = b.depth + Math.sin(t * 1.4 + b.phase) * 0.05;
        const vx = bioShoal > 0.05 ? -Math.sin(t * 0.32 + i * 2.1) : lerp(-Math.sin(ang) * b.rx * b.speed, (dx / dLen) * 7.0, panicScatter);
        const vz = bioShoal > 0.05 ? Math.cos(t * 0.32 + i * 2.1) : lerp(Math.cos(ang) * b.rz * b.speed, (dz / dLen) * 7.0, panicScatter);
        const wiggle = Math.sin(t * 6.8 * (1 + panicScatter * 1.8) + b.phase) * 0.14;
        const heading = Math.atan2(vx, vz) + wiggle;
        const sc = b.scale * lerp(1.0, 1.35, bioShoal);
        const m = mat4TRS([x, y, z], [0.03, heading, wiggle * 0.6], [sc, sc, sc]);
        draws.push({ mesh: breamMesh, matrix: m, tint: fishTint, castShadow: false });
      }

      // Optional ambient silver fish leap (disabled during dark whale suspense/breach beats!)
      const leapCenterX = -0.82;
      const leapCenterZ = 4.95;
      let splash2 = [leapCenterX, leapCenterZ, 0, 0];

      if (enableAmbientLeap) {
        const leapPeriod = 3.333;
        const leapPhase = ((t + 0.35) % leapPeriod) / leapPeriod;
        const leapWindow = 0.38;
        if (leapPhase < leapWindow) {
          const u = leapPhase / leapWindow;
          const lx = leapCenterX - 0.55 + u * 1.15;
          const lz = leapCenterZ + Math.sin(u * Math.PI) * 0.22;
          const ly = -0.26 + Math.sin(u * Math.PI) * 1.12;
          const vy = Math.cos(u * Math.PI) * 1.12 * Math.PI;
          const pitch = -Math.atan2(vy, 1.15) * 0.72;
          const heading = Math.PI * 0.5 + 0.18;
          const twist = Math.sin(u * Math.PI * 3.0) * 0.22;
          const m = mat4TRS([lx, ly, lz], [pitch, heading, twist], [0.88, 0.88, 0.88]);
          draws.push({ mesh: breamMesh, matrix: m, tint: fishTint, castShadow: false });

          if (u < 0.78) {
            const dropY = 0.04 + Math.sin(Math.min(1, u * 1.35) * Math.PI) * 0.28;
            const dropScale = 0.85 + u * 0.55;
            draws.push({
              mesh: splashDropMesh,
              matrix: mat4TRS([lx - 0.26, dropY, lz], [0, 0.25, 0], [dropScale, dropScale, dropScale]),
              tint: [1, 1, 1, bioShoal * 0.6],
              castShadow: false,
            });
          }
          splash2 = [leapCenterX - 0.45, leapCenterZ, u * 0.9, 1.0];
        } else {
          const afterU = (leapPhase - leapWindow) / (1 - leapWindow);
          if (afterU < 0.65) {
            splash2 = [leapCenterX + 0.55, leapCenterZ, afterU * 1.4, (1 - afterU / 0.65) * 0.9];
          }
        }
      }

      return { draws, splash2, splashDropMesh };
    },

    destroy() {
      seabedMesh?.destroy();
      mackerelMesh?.destroy();
      breamMesh?.destroy();
      splashDropMesh?.destroy();
    },
  };
}
