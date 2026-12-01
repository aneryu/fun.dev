// 6-Cascade Tessendorf FFT Ocean Simulation + LEAN Slope Moments + Persistent Bubble-Lace Foam
// Adapted from noniv/web-ocean (MIT License, https://github.com/noniv/web-ocean) for native WebGPU /studio.
//
// Produces per-frame mipmapped GPU textures:
//   - dispTex  (256x256x6 rgba16float, 9 mips): horizontal/vertical displacement (Dx, Dy, Dz) + jxz
//   - derivTex (256x256x6 rgba16float, 9 mips): wave slopes (sx, sz) + Jacobian diagonal (jxx, jzz)
//   - momTex   (256x256x6 rgba16float, 9 mips): LEAN second moments (sx^2, sz^2, sx*sz) for zero-alias glitter!
//   - foamTex  (512x512   rgba8unorm, 10 mips): multi-scale Swiss-cheese bubble lace & wind-streak foam detail
//   - foamW    (512x512x2 rgba16float, 10 mips): camera/origin-centered toroidal advected whitecap foam clipmaps

export const FFT_N = 256;
export const FFT_LOGN = 8;
export const FFT_CASCADES = 6;
export const FFT_CASC_L = [1103.0, 211.3, 39.7, 7.43, 1.393, 0.2617];
export const FOAM_CLIP_RES = 512;
export const FOAM_LEVEL_SIZE = [128.0, 640.0];

const NOISE_WGSL = /* wgsl */ `
fn pcgHash(v: u32) -> u32 {
  let s = v * 747796405u + 2891336453u;
  let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}
fn hashGrad(i: vec2i) -> vec2f {
  let h = pcgHash(u32(i.x) * 1664525u + pcgHash(u32(i.y) + 1013904223u));
  let a = f32(h) * (6.28318530718 / 4294967296.0);
  return vec2f(cos(a), sin(a));
}
fn pnoise(p: vec2f, period: i32) -> f32 {
  let i = vec2i(floor(p));
  let f = p - floor(p);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let i00 = (i % period + period) % period;
  let i10 = ((i + vec2i(1, 0)) % period + period) % period;
  let i01 = ((i + vec2i(0, 1)) % period + period) % period;
  let i11 = ((i + vec2i(1, 1)) % period + period) % period;
  let a = dot(hashGrad(i00), f);
  let b = dot(hashGrad(i10), f - vec2f(1.0, 0.0));
  let c = dot(hashGrad(i01), f - vec2f(0.0, 1.0));
  let d = dot(hashGrad(i11), f - vec2f(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
fn pfbm(p: vec2f, period: i32, oct: i32) -> f32 {
  var s = 0.0; var a = 0.5; var q = p; var per = period;
  for (var o = 0; o < oct; o++) {
    s += a * pnoise(q, per);
    q *= 2.0; per *= 2; a *= 0.5;
  }
  return s;
}
`;

const SIM_STRUCT = /* wgsl */ `
const N: u32 = ${FFT_N}u;
const LOGN: u32 = ${FFT_LOGN}u;
const PI: f32 = 3.14159265358979;
const GRAV: f32 = 9.81;
const SURF: f32 = 7.4e-5;

struct Sim {
  L:          array<vec4f, 2>,
  kMin:       array<vec4f, 2>,
  kMax:       array<vec4f, 2>,
  foamDecay:  array<vec4f, 2>,
  foamThresh: array<vec4f, 2>,
  wind:       vec4f,  // U10 m/s, direction rad, fetch m, gamma
  swell:      vec4f,  // Hs m, direction rad, peak omega, spreading exponent
  misc:       vec4f,  // choppiness, short wave cut (m), loop period s, seed
  timeP:      vec4f,  // time (looped), dt, foam gain, spectrum gain
};
@group(0) @binding(0) var<uniform> S: Sim;

fn waveVec(x: u32, y: u32, L: f32) -> vec2f {
  let nx = select(i32(x), i32(x) - i32(N), x >= N / 2u);
  let ny = select(i32(y), i32(y) - i32(N), y >= N / 2u);
  return vec2f(f32(nx), f32(ny)) * (2.0 * PI / L);
}
fn omegaOf(k: f32) -> f32 { return sqrt(GRAV * k + SURF * k * k * k); }
fn dOmegaOf(k: f32) -> f32 { return (GRAV + 3.0 * SURF * k * k) / (2.0 * omegaOf(k)); }
fn cmul(a: vec2f, b: vec2f) -> vec2f { return vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
fn mulI(a: vec2f) -> vec2f { return vec2f(-a.y, a.x); }
`;

const SIM_INIT_WGSL = SIM_STRUCT + NOISE_WGSL + /* wgsl */ `
@group(0) @binding(1) var<storage, read_write> h0: array<vec4f>;

fn rand01(s: u32) -> f32 { return (f32(pcgHash(s) >> 8u) + 0.5) / 16777216.0; }
fn gauss2(seed: u32) -> vec2f {
  let u1 = rand01(seed * 2u + 17u);
  let u2 = rand01(seed * 2u + 18u + pcgHash(seed));
  let r = sqrt(-2.0 * log(u1));
  let a = 2.0 * PI * u2;
  return r * vec2f(cos(a), sin(a));
}
fn wrapAngle(a: f32) -> f32 {
  var x = a;
  x = x - 2.0 * PI * floor((x + PI) / (2.0 * PI));
  return x;
}
fn jonswap(w: f32, wp: f32, alpha: f32, gamma: f32) -> f32 {
  let sigma = select(0.09, 0.07, w <= wp);
  let d = (w - wp) / (sigma * wp);
  let r = exp(-0.5 * d * d);
  let q = wp / w;
  let q2 = q * q;
  return alpha * GRAV * GRAV / (w * w * w * w * w) * exp(-1.25 * q2 * q2) * pow(gamma, r);
}
fn donelanBanner(theta: f32, w: f32, wp: f32) -> f32 {
  let ratio = w / wp;
  var beta: f32;
  if (ratio < 0.95) {
    beta = 2.61 * pow(ratio, 1.3);
  } else if (ratio < 1.6) {
    beta = 2.28 * pow(ratio, -1.3);
  } else {
    let eps = -0.4 + 0.8393 * exp(-0.567 * log(ratio * ratio));
    beta = pow(10.0, eps);
  }
  let sh = 1.0 / cosh(clamp(beta * theta, -20.0, 20.0));
  return beta / (2.0 * tanh(beta * PI)) * sh * sh;
}
fn cosSpread(theta: f32, s: f32) -> f32 {
  let q = sqrt(s + 0.25) / (2.0 * sqrt(PI));
  return q * pow(abs(cos(theta * 0.5)), 2.0 * s);
}

fn spectrum(k: vec2f) -> f32 {
  let kl = length(k);
  let w = omegaOf(kl);
  let theta = atan2(k.y, k.x);
  let U = S.wind.x;
  let F = S.wind.z;
  var Sw = 0.0;
  if (U > 0.1) {
    let alpha = 0.076 * pow(U * U / (F * GRAV), 0.22);
    let wp = 22.0 * pow(GRAV * GRAV / (U * F), 1.0 / 3.0);
    Sw = jonswap(w, wp, alpha, S.wind.w) * donelanBanner(wrapAngle(theta - S.wind.y), w, wp);
  }
  if (S.swell.x > 0.001) {
    let ws = S.swell.z;
    let gs = 6.0;
    let hs4 = S.swell.x * 0.25;
    let alphaS = hs4 * hs4 * 5.0 * ws * ws * ws * ws / (GRAV * GRAV) * (1.0 - 0.287 * log(gs));
    Sw += jonswap(w, ws, alphaS, gs) * cosSpread(wrapAngle(theta - S.swell.y), S.swell.w);
  }
  let sc = S.misc.y;
  Sw *= exp(-kl * kl * sc * sc);
  return Sw * dOmegaOf(kl) / kl * S.timeP.w;
}

fn amplitude(k: vec2f, c: u32) -> f32 {
  let kl = length(k);
  if (kl < 1e-5 || kl < S.kMin[c >> 2u][c & 3u] || kl >= S.kMax[c >> 2u][c & 3u]) { return 0.0; }
  let dk = 2.0 * PI / S.L[c >> 2u][c & 3u];
  let g = select(1.0, select(0.85, 0.6, c == 5u), c >= 4u);
  return sqrt(max(spectrum(k), 0.0)) * dk * 0.5 * g;
}

@compute @workgroup_size(16, 16, 1)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let c = id.z;
  let L = S.L[c >> 2u][c & 3u];
  let k = waveVec(id.x, id.y, L);
  let mx = (N - id.x) % N;
  let my = (N - id.y) % N;
  let seed = u32(S.misc.w) * 7919u + c * 1000003u;
  let a = gauss2(seed + (id.y * N + id.x)) * amplitude(k, c);
  let b = gauss2(seed + (my * N + mx)) * amplitude(-k, c);
  h0[(c * N + id.y) * N + id.x] = vec4f(a, b.x, -b.y);
}
`;

const SIM_EVOLVE_WGSL = SIM_STRUCT + /* wgsl */ `
@group(0) @binding(1) var<storage, read> h0: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> specA: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> specB: array<vec4f>;

@compute @workgroup_size(16, 16, 1)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let c = id.z;
  let idx = (c * N + id.y) * N + id.x;
  let k = waveVec(id.x, id.y, S.L[c >> 2u][c & 3u]);
  let kl = length(k);
  if (kl < 1e-5) {
    specA[idx] = vec4f(0.0);
    specB[idx] = vec4f(0.0);
    return;
  }
  let w0 = 2.0 * PI / S.misc.z;
  let w = floor(omegaOf(kl) / w0) * w0;
  let ph = w * S.timeP.x;
  let e = vec2f(cos(ph), sin(ph));
  let H0 = h0[idx];
  let h = cmul(H0.xy, vec2f(e.x, -e.y)) + cmul(H0.zw, e);
  let ih = mulI(h);
  let lam = S.misc.x;
  let ik = 1.0 / kl;
  let Dx = ih * (lam * k.x * ik);
  let Dz = ih * (lam * k.y * ik);
  let jxz = h * (-lam * k.x * k.y * ik);
  let sx = ih * k.x;
  let sz = ih * k.y;
  let jxx = h * (-lam * k.x * k.x * ik);
  let jzz = h * (-lam * k.y * k.y * ik);
  specA[idx] = vec4f(Dx + mulI(Dz), h + mulI(jxz));
  specB[idx] = vec4f(sx + mulI(sz), jxx + mulI(jzz));
}
`;

const FFT_CORE = /* wgsl */ `
const N: u32 = ${FFT_N}u;
const LOGN: u32 = ${FFT_LOGN}u;
const PI: f32 = 3.14159265358979;
var<workgroup> wa: array<vec4f, ${FFT_N}>;
var<workgroup> wb: array<vec4f, ${FFT_N}>;
fn cmul(a: vec2f, b: vec2f) -> vec2f { return vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
fn bitrev(i: u32) -> u32 { return reverseBits(i) >> (32u - LOGN); }
fn butterflies(t: u32) {
  for (var s = 0u; s < LOGN; s++) {
    let half = 1u << s;
    let pos = t & (half - 1u);
    let i0 = ((t >> s) << (s + 1u)) + pos;
    let i1 = i0 + half;
    let ang = PI * f32(pos) / f32(half);
    let w = vec2f(cos(ang), sin(ang));
    let a0 = wa[i0]; let a1 = wa[i1];
    let b0 = wb[i0]; let b1 = wb[i1];
    let ta = vec4f(cmul(a1.xy, w), cmul(a1.zw, w));
    let tb = vec4f(cmul(b1.xy, w), cmul(b1.zw, w));
    wa[i0] = a0 + ta; wa[i1] = a0 - ta;
    wb[i0] = b0 + tb; wb[i1] = b0 - tb;
    workgroupBarrier();
  }
}
`;

const FFT_ROWS_WGSL = FFT_CORE + /* wgsl */ `
@group(0) @binding(0) var<storage, read> inA: array<vec4f>;
@group(0) @binding(1) var<storage, read> inB: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> outA: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> outB: array<vec4f>;

@compute @workgroup_size(${FFT_N / 2})
fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) t: u32) {
  let base = (wg.z * N + wg.x) * N;
  let e0 = t;
  let e1 = t + N / 2u;
  wa[bitrev(e0)] = inA[base + e0];
  wa[bitrev(e1)] = inA[base + e1];
  wb[bitrev(e0)] = inB[base + e0];
  wb[bitrev(e1)] = inB[base + e1];
  workgroupBarrier();
  butterflies(t);
  outA[base + e0] = wa[e0];
  outA[base + e1] = wa[e1];
  outB[base + e0] = wb[e0];
  outB[base + e1] = wb[e1];
}
`;

const FFT_COLS_WGSL = FFT_CORE + /* wgsl */ `
@group(0) @binding(0) var<storage, read> inA: array<vec4f>;
@group(0) @binding(1) var<storage, read> inB: array<vec4f>;
@group(0) @binding(2) var dispOut: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(3) var derivOut: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(4) var momOut: texture_storage_2d_array<rgba16float, write>;

fn emit(x: u32, y: u32, c: u32, a: vec4f, b: vec4f) {
  let p = vec2u(x, y);
  textureStore(dispOut, p, c, vec4f(a.x, a.z, a.y, a.w));
  textureStore(derivOut, p, c, b);
  textureStore(momOut, p, c, vec4f(b.x * b.x, b.y * b.y, b.x * b.y, 0.0));
}

@compute @workgroup_size(${FFT_N / 2})
fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) t: u32) {
  let x = wg.x;
  let c = wg.z;
  let e0 = t;
  let e1 = t + N / 2u;
  let i0 = (c * N + e0) * N + x;
  let i1 = (c * N + e1) * N + x;
  wa[bitrev(e0)] = inA[i0];
  wa[bitrev(e1)] = inA[i1];
  wb[bitrev(e0)] = inB[i0];
  wb[bitrev(e1)] = inB[i1];
  workgroupBarrier();
  butterflies(t);
  emit(x, e0, c, wa[e0], wb[e0]);
  emit(x, e1, c, wa[e1], wb[e1]);
}
`;

const SIM_MIPS_WGSL = /* wgsl */ `
@group(0) @binding(0) var srcA: texture_2d_array<f32>;
@group(0) @binding(1) var srcB: texture_2d_array<f32>;
@group(0) @binding(2) var srcC: texture_2d_array<f32>;
@group(0) @binding(3) var dstA: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(4) var dstB: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(5) var dstC: texture_storage_2d_array<rgba16float, write>;

fn box(t: texture_2d_array<f32>, p: vec2i, l: u32) -> vec4f {
  return 0.25 * (textureLoad(t, p, l, 0) + textureLoad(t, p + vec2i(1, 0), l, 0) +
                 textureLoad(t, p + vec2i(0, 1), l, 0) + textureLoad(t, p + vec2i(1, 1), l, 0));
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = textureDimensions(dstA);
  if (id.x >= size.x || id.y >= size.y) { return; }
  let p = vec2i(id.xy) * 2;
  textureStore(dstA, id.xy, id.z, box(srcA, p, id.z));
  textureStore(dstB, id.xy, id.z, box(srcB, p, id.z));
  textureStore(dstC, id.xy, id.z, box(srcC, p, id.z));
}
`;

const FOAM_TEX_WGSL = NOISE_WGSL + /* wgsl */ `
@group(0) @binding(0) var dst: texture_storage_2d<rgba8unorm, write>;
const SIZE: f32 = 512.0;

fn h2(i: vec2i, salt: u32) -> vec2f {
  let h = pcgHash((u32(i.x) * 73856093u) ^ pcgHash(u32(i.y) * 19349663u + salt));
  let h2v = pcgHash(h + 0x9e3779b9u);
  return vec2f(f32(h >> 8u), f32(h2v >> 8u)) / 16777216.0;
}
fn bubbles(uv: vec2f, period: i32, salt: u32, rmin: f32, rmax: f32) -> f32 {
  let w = vec2f(pfbm(uv * f32(period) * 0.5, period / 2, 3), pfbm(uv * f32(period) * 0.5 + 17.0, period / 2, 3));
  let p = uv * f32(period) + w * 0.9;
  let ip = vec2i(floor(p));
  let fp = p - floor(p);
  var v = 9.0;
  for (var j = -1; j <= 1; j++) {
    for (var i = -1; i <= 1; i++) {
      let o = vec2i(i, j);
      let cell = ((ip + o) % period + period) % period;
      let hh = h2(cell, salt);
      let r = vec2f(o) + hh * 0.9 + 0.05 - fp;
      let rad = mix(rmin, rmax, h2(cell, salt + 7u).x);
      v = min(v, length(r) / rad);
    }
  }
  return smoothstep(0.8, 1.25, v);
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / SIZE;
  let w1 = vec2f(pfbm(uv * 5.0, 5, 3), pfbm(uv * 5.0 + vec2f(3.7, 9.1), 5, 3));
  let m1 = smoothstep(-0.14, 0.06, pfbm(uv * 10.0 + w1 * 1.4, 10, 5));
  let w2 = vec2f(pfbm(uv * 12.0 + 1.3, 12, 2), pfbm(uv * 12.0 + 7.9, 12, 2));
  let m2 = smoothstep(-0.16, 0.04, pfbm(uv * 27.0 + w2 * 0.9, 27, 4));
  let b3 = bubbles(uv, 29, 37u, 0.06, 0.45);
  let b4 = bubbles(uv, 61, 53u, 0.05, 0.42);
  let dens = pfbm(uv * 4.0, 4, 5) * 0.5 + 0.5;
  let fineD = pfbm(uv * 16.0, 16, 3) * 0.5 + 0.5;
  let big = m1 * (0.55 + 0.45 * m2) * (0.75 + 0.25 * b3);
  let fine = 0.45 + 0.55 * b3 * (0.7 + 0.3 * b4);
  let streak = pfbm(uv * vec2f(4.0, 16.0), 4, 5) * 0.5 + 0.5;
  textureStore(dst, id.xy, vec4f(clamp(big * 0.6 + dens * 0.4, 0.0, 1.0), clamp(fine * 0.8 + fineD * 0.2, 0.0, 1.0), dens, streak));
}
`;

const RGBA8_MIPS_WGSL = /* wgsl */ `
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var dst: texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = textureDimensions(dst);
  if (id.x >= size.x || id.y >= size.y) { return; }
  let p = vec2i(id.xy) * 2;
  let v = 0.25 * (textureLoad(src, p, 0) + textureLoad(src, p + vec2i(1, 0), 0) +
                  textureLoad(src, p + vec2i(0, 1), 0) + textureLoad(src, p + vec2i(1, 1), 0));
  textureStore(dst, id.xy, v);
}
`;

const FOAM_UPDATE_WGSL = /* wgsl */ `
const RES: i32 = ${FOAM_CLIP_RES};
struct FoamU {
  snap: array<vec4i, 2>,
  p0: vec4f,
  p1: vec4f,
  cascL: array<vec4f, 2>,
  cascInvL: array<vec4f, 2>,
  drift: vec4f,
};
@group(0) @binding(0) var<uniform> U: FoamU;
@group(0) @binding(1) var prevTex: texture_2d_array<f32>;
@group(0) @binding(2) var dst: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(3) var dispTex: texture_2d_array<f32>;
@group(0) @binding(4) var derivTex: texture_2d_array<f32>;
@group(0) @binding(5) var samp: sampler;
@group(0) @binding(6) var sampPrev: sampler;

fn wrapIdx(i: i32, lo: i32) -> i32 { return lo + (((i - lo) % RES) + RES) % RES; }

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let lvl = id.z;
  let sn = U.snap[lvl];
  let ts = select(U.p0.x, U.p0.y, lvl == 1u);
  let lo = sn.xy - vec2i(RES / 2);
  let g = vec2i(wrapIdx(i32(id.x), lo.x), wrapIdx(i32(id.y), lo.y));
  let plo = sn.zw - vec2i(RES / 2);
  let inPrev = all(g >= plo) && all(g < plo + vec2i(RES));
  let p = (vec2f(g) + 0.5) * ts;
  var jxx = 0.0; var jzz = 0.0; var jxz = 0.0;
  for (var c = 0u; c < ${FFT_CASCADES}u; c++) {
    let texel = U.cascL[c >> 2u][c & 3u] / ${FFT_N}.0;
    let lod = log2(max(ts / texel, 1.0));
    if (lod < 7.5) {
      let uv = p * U.cascInvL[c >> 2u][c & 3u];
      let d = textureSampleLevel(derivTex, samp, uv, c, lod);
      let a = textureSampleLevel(dispTex, samp, uv, c, lod);
      jxx += d.z; jzz += d.w; jxz += a.w;
    }
  }
  let J = (1.0 + jxx) * (1.0 + jzz) - jxz * jxz;
  var prev = vec4f(0.0);
  if (inPrev) {
    let back = (vec2f(id.xy) + 0.5 - U.drift.xy * U.p0.z / ts) / f32(RES);
    prev = textureSampleLevel(prevTex, sampPrev, back, lvl, 0.0);
  }
  let dt = U.p0.z;
  let inject = clamp((U.p1.x - J) * U.p1.y, 0.0, 1.0);
  var f = prev.r * exp(-dt * U.p0.w);
  f = max(f, inject);
  f = min(f + inject * dt * U.p1.z, 1.5);
  let fresh = max(prev.g * exp(-dt * 1.6), inject);
  textureStore(dst, id.xy, lvl, vec4f(f, fresh, J, 1.0));
}
`;

const ARRAY16_MIPS_WGSL = /* wgsl */ `
@group(0) @binding(0) var src: texture_2d_array<f32>;
@group(0) @binding(1) var dst: texture_storage_2d_array<rgba16float, write>;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = textureDimensions(dst);
  if (id.x >= size.x || id.y >= size.y) { return; }
  let p = vec2i(id.xy) * 2;
  let v = 0.25 * (textureLoad(src, p, id.z, 0) + textureLoad(src, p + vec2i(1, 0), id.z, 0) +
                  textureLoad(src, p + vec2i(0, 1), id.z, 0) + textureLoad(src, p + vec2i(1, 1), id.z, 0));
  textureStore(dst, id.xy, id.z, v);
}
`;

export async function createFFTOceanSystem(device, assertShaderCompiled) {
  const N = FFT_N;
  const C = FFT_CASCADES;
  const SIM_MIPS = Math.log2(N) + 1;
  const FOAM_SIZE = 512;
  const FOAM_MIPS = 10;
  const FOAMW_MIPS = Math.log2(FOAM_CLIP_RES) + 1;

  const mods = {
    init: device.createShaderModule({ label: "fft-sim-init", code: SIM_INIT_WGSL }),
    evolve: device.createShaderModule({ label: "fft-sim-evolve", code: SIM_EVOLVE_WGSL }),
    rows: device.createShaderModule({ label: "fft-rows", code: FFT_ROWS_WGSL }),
    cols: device.createShaderModule({ label: "fft-cols", code: FFT_COLS_WGSL }),
    simMips: device.createShaderModule({ label: "fft-sim-mips", code: SIM_MIPS_WGSL }),
    foamTex: device.createShaderModule({ label: "fft-foam-tex", code: FOAM_TEX_WGSL }),
    rgba8Mips: device.createShaderModule({ label: "fft-rgba8-mips", code: RGBA8_MIPS_WGSL }),
    foamUpd: device.createShaderModule({ label: "fft-foam-upd", code: FOAM_UPDATE_WGSL }),
    arr16Mips: device.createShaderModule({ label: "fft-arr16-mips", code: ARRAY16_MIPS_WGSL }),
  };

  await Promise.all(Object.entries(mods).map(([k, m]) => assertShaderCompiled(m, `fft-${k}`)));

  const mkPipe = (mod, label) => device.createComputePipeline({ label, layout: "auto", compute: { module: mod, entryPoint: "main" } });
  const initPipe = mkPipe(mods.init, "fft-init-pipe");
  const evolvePipe = mkPipe(mods.evolve, "fft-evolve-pipe");
  const rowsPipe = mkPipe(mods.rows, "fft-rows-pipe");
  const colsPipe = mkPipe(mods.cols, "fft-cols-pipe");
  const simMipPipe = mkPipe(mods.simMips, "fft-sim-mips-pipe");
  const foamGenPipe = mkPipe(mods.foamTex, "fft-foam-gen-pipe");
  const rgba8MipPipe = mkPipe(mods.rgba8Mips, "fft-rgba8-mip-pipe");
  const foamUpdPipe = mkPipe(mods.foamUpd, "fft-foam-upd-pipe");
  const arr16MipPipe = mkPipe(mods.arr16Mips, "fft-arr16-mip-pipe");

  const specBytes = N * N * C * 16;
  const mkBuf = (size, usage, label) => device.createBuffer({ size, usage, label });
  const simUBO = mkBuf(224, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, "fft-sim-ubo");
  const h0Buf = mkBuf(specBytes, GPUBufferUsage.STORAGE, "fft-h0");
  const specA = mkBuf(specBytes, GPUBufferUsage.STORAGE, "fft-spec-a");
  const specB = mkBuf(specBytes, GPUBufferUsage.STORAGE, "fft-spec-b");
  const tmpA = mkBuf(specBytes, GPUBufferUsage.STORAGE, "fft-tmp-a");
  const tmpB = mkBuf(specBytes, GPUBufferUsage.STORAGE, "fft-tmp-b");

  const mkSimTex = (label) => device.createTexture({
    label,
    size: [N, N, C],
    format: "rgba16float",
    mipLevelCount: SIM_MIPS,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
  });
  const dispTex = mkSimTex("fft-disp");
  const derivTex = mkSimTex("fft-deriv");
  const momTex = mkSimTex("fft-moments");
  const lvl = (t, m, dim = "2d-array") => t.createView({ dimension: dim, baseMipLevel: m, mipLevelCount: 1 });
  const fullArr = (t) => t.createView({ dimension: "2d-array" });

  const bg = (pipe, entries, label) => device.createBindGroup({
    label,
    layout: pipe.getBindGroupLayout(0),
    entries: entries.map((r, i) => ({ binding: i, resource: r })),
  });

  const bgInit = bg(initPipe, [{ buffer: simUBO }, { buffer: h0Buf }], "fft-bg-init");
  const bgEvolve = bg(evolvePipe, [{ buffer: simUBO }, { buffer: h0Buf }, { buffer: specA }, { buffer: specB }], "fft-bg-evolve");
  const bgRows = bg(rowsPipe, [{ buffer: specA }, { buffer: specB }, { buffer: tmpA }, { buffer: tmpB }], "fft-bg-rows");
  const bgCols = bg(colsPipe, [{ buffer: tmpA }, { buffer: tmpB }, lvl(dispTex, 0), lvl(derivTex, 0), lvl(momTex, 0)], "fft-bg-cols");
  const bgSimMips = [];
  for (let m = 1; m < SIM_MIPS; m++) {
    bgSimMips.push(bg(simMipPipe, [
      lvl(dispTex, m - 1), lvl(derivTex, m - 1), lvl(momTex, m - 1),
      lvl(dispTex, m), lvl(derivTex, m), lvl(momTex, m),
    ], `fft-bg-mip-${m}`));
  }

  // Generate tileable bubble-lace foam texture once at startup!
  const foamTex = device.createTexture({
    label: "fft-foam-detail",
    size: [FOAM_SIZE, FOAM_SIZE],
    format: "rgba8unorm",
    mipLevelCount: FOAM_MIPS,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
  });
  {
    const enc = device.createCommandEncoder({ label: "fft-bake-foam-tex" });
    const cp = enc.beginComputePass();
    cp.setPipeline(foamGenPipe);
    cp.setBindGroup(0, bg(foamGenPipe, [lvl(foamTex, 0, "2d")], "fft-bg-foam-gen"));
    cp.dispatchWorkgroups(FOAM_SIZE / 8, FOAM_SIZE / 8);
    cp.setPipeline(rgba8MipPipe);
    for (let m = 1; m < FOAM_MIPS; m++) {
      const s = FOAM_SIZE >> m;
      cp.setBindGroup(0, bg(rgba8MipPipe, [lvl(foamTex, m - 1, "2d"), lvl(foamTex, m, "2d")], `fft-bg-foam-mip-${m}`));
      cp.dispatchWorkgroups(Math.ceil(s / 8), Math.ceil(s / 8));
    }
    cp.end();
    device.queue.submit([enc.finish()]);
  }

  // Persistent advected world-space foam clipmaps (ping-pong)
  const foamW = [0, 1].map((i) => device.createTexture({
    label: `fft-foam-world-${i}`,
    size: [FOAM_CLIP_RES, FOAM_CLIP_RES, 2],
    format: "rgba16float",
    mipLevelCount: FOAMW_MIPS,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
  }));
  const foamUBO = mkBuf(144, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, "fft-foam-ubo");
  const foamUArr = new ArrayBuffer(144);
  const foamUI = new Int32Array(foamUArr);
  const foamUF = new Float32Array(foamUArr);
  const foamSnap = new Int32Array(4);
  const samplerSim = device.createSampler({
    magFilter: "linear",
    minFilter: "linear",
    mipmapFilter: "linear",
    addressModeU: "repeat",
    addressModeV: "repeat",
  });
  const bgFoamUpd = [0, 1].map((i) => bg(foamUpdPipe, [
    { buffer: foamUBO }, lvl(foamW[1 - i], 0), lvl(foamW[i], 0),
    fullArr(dispTex), fullArr(derivTex), samplerSim, samplerSim,
  ], `fft-bg-foam-upd-${i}`));
  const bgFoamMips = [0, 1].map((i) => {
    const out = [];
    for (let m = 1; m < FOAMW_MIPS; m++) out.push(bg(arr16MipPipe, [lvl(foamW[i], m - 1), lvl(foamW[i], m)], `fft-bg-fwmip-${i}-${m}`));
    return out;
  });

  const simF = new Float32Array(56);
  const LOOP = 600.0;
  const WIND_DIR = 118 * (Math.PI / 180);
  const SWELL_DIR = 94 * (Math.PI / 180);
  let lastSpecKey = "";
  let lastSimTime = -1;
  let foamFirst = true;
  let foamCur = 0;

  const dispFullView = fullArr(dispTex);
  const derivFullView = fullArr(derivTex);
  const momFullView = fullArr(momTex);
  const foamTexView = foamTex.createView();
  const foamWorldViews = [fullArr(foamW[0]), fullArr(foamW[1])];

  return {
    dispFullView,
    derivFullView,
    momFullView,
    foamTexView,
    foamWorldViews,

    getCurrentFoamIndex() {
      return foamCur;
    },

    encodeStep(encoder, { time, windSpeed, swellHeight, camX = 0, camZ = 0 }) {
      const U10 = Math.max(2.0, Math.min(20.0, windSpeed || 8.5));
      const swellHs = Math.max(0.15, Math.min(3.5, (swellHeight || 1.15) * 1.28));
      const choppy = 1.32;
      const specKey = `${U10.toFixed(1)}_${swellHs.toFixed(2)}`;
      const needInit = specKey !== lastSpecKey;

      const dt = lastSimTime >= 0 ? Math.max(0.004, Math.min(0.08, Math.abs(time - lastSimTime))) : 1 / 30;
      lastSimTime = time;

      for (let c = 0; c < C; c++) {
        const L = FFT_CASC_L[c];
        simF[c] = L;
        simF[8 + c] = c === 0 ? Math.PI / L : (2 * Math.PI * 6) / L;
        simF[16 + c] = c < C - 1 ? (2 * Math.PI * 6) / FFT_CASC_L[c + 1] : (Math.PI * N / L) * 0.98;
      }
      for (let c = 1; c < C; c++) simF[8 + c] = simF[16 + c - 1];
      simF[40] = U10;
      simF[41] = WIND_DIR;
      simF[42] = 90000; // 90km coastal fetch
      simF[43] = 3.3;
      const ks = (2 * Math.PI) / 96.0;
      simF[44] = swellHs;
      simF[45] = SWELL_DIR;
      simF[46] = Math.sqrt(9.81 * ks);
      simF[47] = 44.0;
      simF[48] = choppy;
      simF[49] = 0.0012;
      simF[50] = LOOP;
      simF[51] = 1.0;
      simF[52] = ((time % LOOP) + LOOP) % LOOP;
      simF[53] = dt;
      simF[54] = 2.2;
      simF[55] = 1.25;
      device.queue.writeBuffer(simUBO, 0, simF);

      // Update world-space foam clipmap uniforms
      for (let l = 0; l < 2; l++) {
        const ts = FOAM_LEVEL_SIZE[l] / FOAM_CLIP_RES;
        const cx = Math.floor(camX / ts);
        const cz = Math.floor(camZ / ts);
        foamUI[l * 4] = cx;
        foamUI[l * 4 + 1] = cz;
        foamUI[l * 4 + 2] = foamFirst ? cx + 100000 : foamSnap[l * 2];
        foamUI[l * 4 + 3] = foamFirst ? cz + 100000 : foamSnap[l * 2 + 1];
        foamSnap[l * 2] = cx;
        foamSnap[l * 2 + 1] = cz;
        foamUF[8 + l] = ts;
      }
      foamFirst = false;
      foamUF[10] = dt;
      foamUF[11] = 0.22; // decay 1/s
      foamUF[12] = 0.68; // J threshold
      foamUF[13] = 2.2;  // J gain
      foamUF[14] = 1.0;
      foamUF[15] = 0.0;
      for (let c = 0; c < C; c++) {
        foamUF[16 + c] = FFT_CASC_L[c];
        foamUF[24 + c] = 1 / FFT_CASC_L[c];
      }
      const drift = 0.03 * U10;
      foamUF[32] = Math.cos(WIND_DIR) * drift;
      foamUF[33] = Math.sin(WIND_DIR) * drift;
      device.queue.writeBuffer(foamUBO, 0, foamUArr);

      const cp = encoder.beginComputePass({ label: "fft-ocean-compute" });
      if (needInit) {
        lastSpecKey = specKey;
        cp.setPipeline(initPipe);
        cp.setBindGroup(0, bgInit);
        cp.dispatchWorkgroups(N / 16, N / 16, C);
      }
      cp.setPipeline(evolvePipe);
      cp.setBindGroup(0, bgEvolve);
      cp.dispatchWorkgroups(N / 16, N / 16, C);

      cp.setPipeline(rowsPipe);
      cp.setBindGroup(0, bgRows);
      cp.dispatchWorkgroups(N, 1, C);

      cp.setPipeline(colsPipe);
      cp.setBindGroup(0, bgCols);
      cp.dispatchWorkgroups(N, 1, C);

      cp.setPipeline(simMipPipe);
      for (let m = 1; m < SIM_MIPS; m++) {
        const s = N >> m;
        cp.setBindGroup(0, bgSimMips[m - 1]);
        cp.dispatchWorkgroups(Math.ceil(s / 8), Math.ceil(s / 8), C);
      }

      // Advected persistent whitecaps
      foamCur = 1 - foamCur;
      cp.setPipeline(foamUpdPipe);
      cp.setBindGroup(0, bgFoamUpd[foamCur]);
      cp.dispatchWorkgroups(FOAM_CLIP_RES / 8, FOAM_CLIP_RES / 8, 2);

      cp.setPipeline(arr16MipPipe);
      const fm = bgFoamMips[foamCur];
      for (let m = 1; m < FOAMW_MIPS; m++) {
        const s = Math.max(1, FOAM_CLIP_RES >> m);
        cp.setBindGroup(0, fm[m - 1]);
        cp.dispatchWorkgroups(Math.ceil(s / 8), Math.ceil(s / 8), 2);
      }
      cp.end();

      return foamCur;
    },

    destroy() {
      simUBO.destroy();
      h0Buf.destroy();
      specA.destroy();
      specB.destroy();
      tmpA.destroy();
      tmpB.destroy();
      dispTex.destroy();
      derivTex.destroy();
      momTex.destroy();
      foamTex.destroy();
      foamW[0].destroy();
      foamW[1].destroy();
      foamUBO.destroy();
    },
  };
}
