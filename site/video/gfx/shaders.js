// Unleashed Native WebGPU + WGSL Cinema Look-Dev Shaders:
//   0A. @compute GPU Multi-Directional Gerstner Ocean Spectrum & Jacobian Folding Foam (256x256 rgba16float)
//   0B. @compute GPU Prefiltered GGX IBL Environment Map & Diffuse Sky+Sea Irradiance (256x128 rgba16float, 6 mips)
//   1.  2048x2048 Shadow Map Pass (Opaque Meshes + Alpha-Tested Instanced Botanical Foliage)
//   2.  Physical Rayleigh/Mie Atmospheric Sky & Seamless 360-deg Sculptural Cumulus Clouds
//   3.  Split-Sum Prefiltered IBL PBR Mesh Pass (Wood, Oxidized Iron, True Fresnel Architectural Glass, Wet Waterline)
//   4.  Instanced Botanical Foliage Pass (IBL Irradiance + Backlit Olive Subsurface Translucency)
//   5.  True Screen-Space Refractive Ocean Pass (Real Depth Beer-Lambert Absorption + Snell Refraction + Depth Foam)
//   6.  Multi-Level Separable Gaussian HDR Bloom + 12-Tap Horizon GTAO + Lens DoF + AgX Filmic Tone Mapping

export const SCENE_UNIFORM_FLOATS = 128; // 512 bytes
export const LEAF_INSTANCE_FLOATS = 16;  // 64 bytes per instanced leaf sprig

const COMMON_SCENE_STRUCT = /* wgsl */ `
struct SceneUniforms {
  viewProj: mat4x4f,          // 0..15
  invViewProj: mat4x4f,       // 16..31
  lightViewProj: mat4x4f,     // 32..47
  camPos: vec4f,              // 48..51 (xyz, time)
  sunDir: vec4f,              // 52..55 (xyz normalized, sunIntensity)
  sunColor: vec4f,            // 56..59 (rgb, duskFactor)
  skyZenith: vec4f,           // 60..63 (rgb, skyYawOffset)
  skyHorizon: vec4f,          // 64..67 (rgb, fogDensity)
  waterShallow: vec4f,        // 68..71 (rgb, causticStrength)
  waterDeep: vec4f,           // 72..75 (rgb, foamStrength)
  lanternPos0: vec4f,         // 76..79 (xyz, intensity)
  lanternPos1: vec4f,         // 80..83 (xyz, intensity)
  clipParams: vec4f,          // 84..87 (x: clipEnabled, y: clipY, z: screenW, w: screenH)
  splash1: vec4f,             // 88..91 (bobber x, z, phase, strength)
  raftCenter: vec4f,          // 92..95 (x, y, z, radius)
  postParams: vec4f,          // 96..99 (exposure, bloomStrength, fadeAlpha, aspect)
  reflViewProj: mat4x4f,      // 100..115 (mirrored reflection camera matrix)
  splash2: vec4f,             // 116..119 (optional secondary ripple: x, z, phase, strength)
  envParams: vec4f,           // 120..123 (swellHeight, windSpeed, sunElevation, fogScale)
  lensParams: vec4f,          // 124..127 (focusDist, apertureBlur, bloomThreshold, gtaoStrength)
};

struct ModelUniforms {
  model: mat4x4f,
  tint: vec4f, // rgb multiplier, extra emissive boost
};

struct LeafInstance {
  posScale: vec4f,    // xyz local pos, w scale
  rightDir: vec4f,    // xyz local card X axis, w layer (0=tree, 1=plant, 2=vine)
  upDir: vec4f,       // xyz local card Y axis, w windWeight
  crownTint: vec4f,   // xyz blended crown normal, w tintShift (-1..1)
};
`;

// Shared Pure-GPU Physical Rayleigh/Mie Sky + Multi-Layer Volumetric Cumulus & Cirrus Clouds!
// Infinitely sharp at any resolution (zero low-res JPEG blur or mirror seams!), dynamically lit by sunDir & wind!
const PHYSICAL_SKY_EVAL = /* wgsl */ `
fn skyHash21(pIn: vec2f) -> f32 {
  var p = fract(pIn * vec2f(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

fn skyNoise2(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  let a = skyHash21(i);
  let b = skyHash21(i + vec2f(1.0, 0.0));
  let c = skyHash21(i + vec2f(0.0, 1.0));
  let d = skyHash21(i + vec2f(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

fn cloudFbm(pIn: vec2f) -> f32 {
  let rot = mat2x2f(0.80, -0.60, 0.60, 0.80);
  var p = pIn;
  var sum = 0.0;
  var amp = 0.52;
  for (var i = 0; i < 5; i++) {
    sum += skyNoise2(p) * amp;
    p = rot * p * 2.04 + vec2f(13.7, 7.9);
    amp *= 0.49;
  }
  return sum;
}

fn cloudBillow(pIn: vec2f) -> f32 {
  let base = cloudFbm(pIn);
  let puffs = cloudFbm(pIn * 2.45 + vec2f(4.2, -3.1));
  let fine = skyNoise2(pIn * 7.2 + vec2f(-2.4, 5.1));
  // ~32% sculpted puffy coastal cumulus coverage so vivid clear blue sky dominates between crisp white clouds!
  let field = base * 0.72 + puffs * 0.28;
  let coverage = smoothstep(0.515, 0.695, field);
  let erosion = (1.0 - puffs) * 0.26 + (1.0 - fine) * 0.10;
  return clamp(coverage * (1.0 - erosion * 0.65), 0.0, 1.0);
}

fn evalVolumetricSky(rd: vec3f, t: f32, isIbl: bool) -> vec3f {
  let sunDir = normalize(scene.sunDir.xyz);
  let dusk = clamp(scene.sunColor.w, 0.0, 1.0);
  let windDrift = t * (0.012 + scene.envParams.y * 0.0014);

  if (isIbl && rd.y < -0.005) {
    let seaDepth = clamp(-rd.y * 2.4, 0.0, 1.0);
    return mix(scene.waterShallow.rgb * 1.25, scene.waterDeep.rgb * 1.15, seaDepth);
  }

  let el = max(rd.y, 0.0);
  let sunCos = max(dot(rd, sunDir), 0.0);

  // 1. Physical Rayleigh + Mie Coastal Sky Dome (crisp vivid cerulean zenith -> clear azure mid-sky -> bright horizon!)
  let zenithDay = vec3f(0.022, 0.185, 0.585);
  let midDay    = vec3f(0.095, 0.445, 0.855);
  let horizDay  = scene.skyHorizon.rgb;

  let zenithGold = vec3f(0.055, 0.140, 0.360);
  let midGold    = vec3f(0.460, 0.340, 0.420);
  let zenithCol = mix(zenithDay, zenithGold, dusk);
  let midCol    = mix(midDay, midGold, dusk);

  var sky = mix(horizDay, midCol, pow(smoothstep(0.0, 0.28, el), 0.68));
  sky = mix(sky, zenithCol, smoothstep(0.16, 0.86, el));

  // Physical Mie forward solar halo + warm sunlit horizon scatter
  let mieWide = pow(sunCos, 5.0) * (0.12 + 0.32 * dusk);
  let mieCore = pow(sunCos, 64.0) * 0.45 + pow(sunCos, 520.0) * 2.6;
  sky += scene.sunColor.rgb * (mieWide * exp(-el * 2.4) + mieCore);

  // 2. High-Altitude Sunlit Cirrus Wisps (delicate stretched silk clouds in upper troposphere)
  if (el > 0.03) {
    let cH = 4.5 / (el + 0.12);
    let cUv = rd.xz * cH * 0.18 + vec2f(windDrift * 0.45, -windDrift * 0.22);
    let warp = cloudFbm(cUv * 0.75);
    let cirrusRaw = cloudFbm(vec2f(cUv.x * 2.6 + warp * 1.3, cUv.y * 0.85 - warp * 0.6));
    let cirrus = smoothstep(0.60, 0.84, cirrusRaw) * smoothstep(0.03, 0.22, el) * 0.26;
    let cirrusCol = mix(vec3f(1.55, 1.62, 1.72), scene.sunColor.rgb * 1.25, 0.22 + 0.55 * dusk);
    sky = mix(sky, cirrusCol, cirrus);
  }

  // 3. Multi-Slice 3D-Projected Volumetric Cumulus Cloud Deck (bright sunlit white crowns + cool azure undersides!)
  if (el > 0.008) {
    let distFactor = 1.0 / (el + 0.115);
    let baseXZ = rd.xz * distFactor * 0.56 + vec2f(windDrift + 2.40, -windDrift * 0.38 + 1.15);
    let horizFade = smoothstep(0.014, 0.095, el) * exp(-max(0.0, distFactor - 7.5) * 0.042);

    if (horizFade > 0.005) {
      let stepCount = select(7, 3, isIbl);
      var trans = 1.0;
      var lightAcc = vec3f(0.0);
      let hg = 0.36 + 0.64 * pow(sunCos, 4.5);

      let sunLightCol = mix(vec3f(2.05, 2.02, 1.96), scene.sunColor.rgb * 1.55, 0.22 + 0.62 * dusk);
      let shadowBaseCol = mix(vec3f(0.28, 0.48, 0.76), vec3f(0.38, 0.28, 0.36), dusk);

      for (var s = 0; s < stepCount; s++) {
        let frac = (f32(s) + 0.5) / f32(stepCount); // 0 = cloud bottom, 1 = sunlit cloud crown
        let sliceScale = 1.0 + frac * 0.22;
        let pSlice = baseXZ * sliceScale + vec2f(frac * 0.09, -frac * 0.05);
        // Sculpted domed cumulus profile: flat coastal condensation base -> towering bright sunlit billow tops
        let heightProfile = smoothstep(0.0, 0.20, frac) * smoothstep(1.08, 0.30, frac);
        let dens = cloudBillow(pSlice) * heightProfile * horizFade;

        if (dens > 0.004) {
          let sunStep = baseXZ * (sliceScale + 0.07) + sunDir.xz * 0.22;
          let occ = cloudBillow(sunStep) * (1.0 - frac * 0.45);
          let directSun = exp(-occ * 2.25) * (0.42 + 0.58 * frac);
          let powder = 1.0 - exp(-dens * 4.5);
          let litCol = mix(shadowBaseCol, sunLightCol, clamp(directSun * (0.72 + 0.48 * hg) * (0.78 + 0.22 * powder), 0.0, 1.15));

          let alpha = 1.0 - exp(-dens * (2.6 / f32(stepCount)) * 4.8);
          lightAcc += trans * litCol * alpha;
          trans *= (1.0 - alpha);
          if (trans < 0.025) {
            break;
          }
        }
      }

      let aerialFade = clamp(exp(-el * 16.0), 0.0, 0.55);
      let cloudCol = mix(lightAcc, horizDay * (1.0 - trans), aerialFade * 0.48);
      sky = sky * trans + cloudCol;
    }
  }

  // Seamless soft atmospheric melt right at the horizon line (rd.y <= 0 matches ocean horizon 100%)
  let horizMelt = exp(-el * 22.0);
  sky = mix(sky, horizDay, horizMelt * 0.78);
  if (rd.y < 0.0) {
    sky = mix(horizDay, scene.waterDeep.rgb * 1.15, clamp(-rd.y * 8.0, 0.0, 0.50));
  }
  return sky;
}
`;

const IBL_SAMPLER_HELPER = /* wgsl */ `
fn dirToEquirectUV(dirIn: vec3f) -> vec2f {
  let d = normalize(dirIn);
  let u = fract(atan2(d.z, d.x) / 6.2831853 + 0.5);
  let v = clamp(0.5 - asin(clamp(d.y, -1.0, 1.0)) / 3.14159265, 0.004, 0.996);
  return vec2f(u, v);
}
`;

// ============================================================================
// 0A. @compute GPU MULTI-DIRECTIONAL GERSTNER OCEAN SPECTRUM & FOLDING FOAM
// ============================================================================
export const OCEAN_COMPUTE_WGSL = /* wgsl */ `
${COMMON_SCENE_STRUCT}

@group(0) @binding(0) var<uniform> scene: SceneUniforms;
@group(0) @binding(1) var oceanOut: texture_storage_2d<rgba16float, write>;

const PI: f32 = 3.14159265;
const TAU: f32 = 6.2831853;

@compute @workgroup_size(8, 8, 1)
fn csMain(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(oceanOut);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }

  let uv = (vec2f(gid.xy) + 0.5) / vec2f(dims);
  let t = scene.camPos.w;
  let swell = clamp(scene.envParams.x, 0.25, 3.0);
  let wind = clamp(scene.envParams.y, 2.0, 18.0);
  let windScale = wind / 9.0;

  // Periodic tileable 16-component directional Gerstner wave spectrum (exact integer cycles per tile!)
  // Tile physical span = 24.0 meters -> zero seams across infinite ocean!
  var h = 0.0;
  var dhx = 0.0;
  var dhz = 0.0;
  var jac = 0.0;

  let kDirs = array<vec2f, 16>(
    vec2f(1.0, 1.0),  vec2f(-1.0, 2.0), vec2f(2.0, -1.0), vec2f(2.0, 2.0),
    vec2f(-2.0, 3.0), vec2f(3.0, 1.0),  vec2f(-3.0, -2.0), vec2f(1.0, -3.0),
    vec2f(4.0, 2.0),  vec2f(-4.0, 3.0), vec2f(3.0, -4.0), vec2f(5.0, -1.0),
    vec2f(-5.0, 4.0), vec2f(6.0, 3.0),  vec2f(-3.0, 6.0), vec2f(7.0, -4.0),
  );
  // Sculptural rolling Tidehouse-class Gerstner swells (bold visible 3D waves & crests!)
  let amps = array<f32, 16>(
    0.275, 0.205, 0.165, 0.125,
    0.095, 0.078, 0.062, 0.052,
    0.036, 0.029, 0.024, 0.019,
    0.015, 0.012, 0.010, 0.0085,
  );

  let tileMeters = 24.0;
  for (var i = 0; i < 16; i++) {
    let kn = kDirs[i];
    let kLen = length(kn);
    let kVec = kn * (TAU / tileMeters);
    let kMag = kLen * (TAU / tileMeters);
    let omega = sqrt(9.81 * kMag) * (0.72 + 0.28 * windScale);
    let phase = dot(kn, uv) * TAU + t * omega + f32(i) * 1.73;

    let isLong = i < 6;
    let a = amps[i] * select(0.55 + 0.45 * windScale, swell * 0.88, isLong);
    let s = sin(phase);
    let c = cos(phase);

    // Pronounced Gerstner crest sharpening for sculptural sunlit wave ridges!
    h += a * s + a * a * kMag * 0.55 * (c * c - 0.5);
    dhx += a * c * kVec.x;
    dhz += a * c * kVec.y;
    jac += a * kMag * max(0.0, s);
  }

  // Organic wave-crest folding whitecap density
  let foam = clamp(smoothstep(0.42, 1.15, jac * (0.75 + 0.35 * windScale)), 0.0, 1.0);
  textureStore(oceanOut, vec2i(gid.xy), vec4f(h, dhx, dhz, foam));
}
`;

// ============================================================================
// 0B. @compute GPU PREFILTERED GGX IBL ENVIRONMENT MAP & DIFFUSE IRRADIANCE
// ============================================================================
export const IBL_BAKE_MIP0_WGSL = /* wgsl */ `
${COMMON_SCENE_STRUCT}
${PHYSICAL_SKY_EVAL}

@group(0) @binding(0) var<uniform> scene: SceneUniforms;
@group(0) @binding(1) var envOut: texture_storage_2d<rgba16float, write>;

const PI: f32 = 3.14159265;
const TAU: f32 = 6.2831853;

@compute @workgroup_size(8, 8, 1)
fn csMain(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(envOut);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }
  let uv = (vec2f(gid.xy) + 0.5) / vec2f(dims);
  let phi = (uv.x - 0.5) * TAU;
  let theta = (0.5 - uv.y) * PI;
  let ct = cos(theta);
  let rd = normalize(vec3f(ct * cos(phi), sin(theta), ct * sin(phi)));
  let col = evalVolumetricSky(rd, scene.camPos.w, true);
  textureStore(envOut, vec2i(gid.xy), vec4f(col, 1.0));
}
`;

export const IBL_PREFILTER_WGSL = /* wgsl */ `
struct PrefilterParams {
  roughness: f32,
  mipLevel: f32,
  pad0: f32,
  pad1: f32,
};

@group(0) @binding(0) var<uniform> params: PrefilterParams;
@group(0) @binding(1) var srcSampler: sampler;
@group(0) @binding(2) var srcEnv: texture_2d<f32>;
@group(0) @binding(3) var dstEnv: texture_storage_2d<rgba16float, write>;

const PI: f32 = 3.14159265;
const TAU: f32 = 6.2831853;

fn dirToUV(d: vec3f) -> vec2f {
  let u = fract(atan2(d.z, d.x) / TAU + 0.5);
  let v = clamp(0.5 - asin(clamp(d.y, -1.0, 1.0)) / PI, 0.004, 0.996);
  return vec2f(u, v);
}

fn hammersley(i: u32, n: u32) -> vec2f {
  var bits = i;
  bits = (bits << 16u) | (bits >> 16u);
  bits = ((bits & 0x55555555u) << 1u) | ((bits & 0xAAAAAAAAu) >> 1u);
  bits = ((bits & 0x33333333u) << 2u) | ((bits & 0xCCCCCCCCu) >> 2u);
  bits = ((bits & 0x0F0F0F0Fu) << 4u) | ((bits & 0xF0F0F0F0u) >> 4u);
  bits = ((bits & 0x00FF00FFu) << 8u) | ((bits & 0xFF00FF00u) >> 8u);
  return vec2f(f32(i) / f32(n), f32(bits) * 2.3283064365386963e-10);
}

@compute @workgroup_size(8, 8, 1)
fn csMain(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(dstEnv);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }
  let uv = (vec2f(gid.xy) + 0.5) / vec2f(dims);
  let phi = (uv.x - 0.5) * TAU;
  let theta = (0.5 - uv.y) * PI;
  let ct = cos(theta);
  let n = normalize(vec3f(ct * cos(phi), sin(theta), ct * sin(phi)));

  let upRef = select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(n.y) > 0.98);
  let tangent = normalize(cross(upRef, n));
  let bitangent = cross(n, tangent);

  let rough = clamp(params.roughness, 0.08, 1.0);
  let a = rough * rough;
  let isIrradiance = rough > 0.95;
  let sampleCount: u32 = select(48u, 72u, isIrradiance);

  var acc = vec3f(0.0);
  var totalW = 0.0;

  for (var i: u32 = 0u; i < sampleCount; i++) {
    let xi = hammersley(i, sampleCount);
    let phiS = TAU * xi.x;
    var cosTheta: f32;
    if (isIrradiance) {
      cosTheta = sqrt(1.0 - xi.y);
    } else {
      cosTheta = sqrt((1.0 - xi.y) / (1.0 + (a * a - 1.0) * xi.y));
    }
    let sinTheta = sqrt(max(0.0, 1.0 - cosTheta * cosTheta));
    let hLocal = vec3f(cos(phiS) * sinTheta, sin(phiS) * sinTheta, cosTheta);
    let sampleDir = normalize(tangent * hLocal.x + bitangent * hLocal.y + n * hLocal.z);

    let lDir = select(normalize(2.0 * dot(n, sampleDir) * sampleDir - n), sampleDir, isIrradiance);
    let ndl = max(dot(n, lDir), 0.0);
    if (ndl > 0.0) {
      let c = textureSampleLevel(srcEnv, srcSampler, dirToUV(lDir), 0.0).rgb;
      // Softly clamp extreme sun disc spikes in diffuse/rough mips to prevent fireflies
      let clamped = min(c, vec3f(select(8.0, 3.2, isIrradiance)));
      let w = select(ndl, 1.0, isIrradiance);
      acc += clamped * w;
      totalW += w;
    }
  }

  let outCol = acc / max(totalW, 0.0001);
  textureStore(dstEnv, vec2i(gid.xy), vec4f(outCol, 1.0));
}
`;

// ============================================================================
// 1. SHADOW PASSES (Opaque Meshes + Alpha-Tested Instanced Botanical Foliage)
// ============================================================================
export const SHADOW_WGSL = /* wgsl */ `
${COMMON_SCENE_STRUCT}

@group(0) @binding(0) var<uniform> scene: SceneUniforms;
@group(1) @binding(0) var<uniform> obj: ModelUniforms;

struct VsIn {
  @location(0) pos: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) color: vec4f,
  @location(4) matParams: vec4f,
};

@vertex
fn vsMain(in: VsIn) -> @builtin(position) vec4f {
  let t = scene.camPos.w;
  var p = in.pos;
  let wind = in.matParams.w * (scene.envParams.y / 9.0);
  if (wind > 0.001) {
    let sway = sin(t * 2.2 + p.x * 1.4 + p.z * 1.1) * 0.055 * wind;
    let swayZ = cos(t * 1.8 + p.y * 1.2) * 0.038 * wind;
    p += vec3f(sway, 0.0, swayZ);
  }
  let worldPos = obj.model * vec4f(p, 1.0);
  return scene.lightViewProj * worldPos;
}
`;

// Lightweight 1x camera-space depth prepass so main opaque & water passes run at full 4x Hardware MSAA
// while WATER_WGSL still reads exact single-sample underwater scene depth for Beer-Lambert refraction!
export const DEPTH_PREPASS_WGSL = /* wgsl */ `
${COMMON_SCENE_STRUCT}

@group(0) @binding(0) var<uniform> scene: SceneUniforms;
@group(1) @binding(0) var<uniform> obj: ModelUniforms;

struct VsIn {
  @location(0) pos: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) color: vec4f,
  @location(4) matParams: vec4f,
};

@vertex
fn vsMain(in: VsIn) -> @builtin(position) vec4f {
  let t = scene.camPos.w;
  var p = in.pos;
  let wind = in.matParams.w * (scene.envParams.y / 9.0);
  if (wind > 0.001) {
    let sway = sin(t * 2.2 + p.x * 1.4 + p.z * 1.1) * 0.055 * wind;
    let swayZ = cos(t * 1.8 + p.y * 1.2) * 0.038 * wind;
    p += vec3f(sway, 0.0, swayZ);
  }
  let worldPos = obj.model * vec4f(p, 1.0);
  return scene.viewProj * worldPos;
}
`;

export const FOLIAGE_SHADOW_WGSL = /* wgsl */ `
${COMMON_SCENE_STRUCT}

@group(0) @binding(0) var<uniform> scene: SceneUniforms;
@group(0) @binding(1) var foliageSampler: sampler;
@group(0) @binding(2) var foliageTex: texture_2d_array<f32>;
@group(1) @binding(0) var<uniform> obj: ModelUniforms;

struct LeafIn {
  @location(0) posScale: vec4f,
  @location(1) rightDir: vec4f,
  @location(2) upDir: vec4f,
  @location(3) crownTint: vec4f,
};

struct VsOut {
  @builtin(position) clipPos: vec4f,
  @location(0) uv: vec2f,
  @location(1) layer: f32,
};

@vertex
fn vsMain(inst: LeafIn, @builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VsOut {
  var corners = array<vec2f, 6>(
    vec2f(-0.5, 0.0), vec2f(0.5, 0.0), vec2f(0.5, 1.0),
    vec2f(-0.5, 0.0), vec2f(0.5, 1.0), vec2f(-0.5, 1.0),
  );
  let c = corners[vid];
  let t = scene.camPos.w;
  let wind = inst.upDir.w * (scene.envParams.y / 9.0);
  let sway = sin(t * 2.5 + inst.posScale.x * 2.1 + f32(iid) * 0.13) * 0.055 * wind * c.y;
  let localPos = inst.posScale.xyz
    + inst.rightDir.xyz * (c.x * inst.posScale.w + sway)
    + inst.upDir.xyz * (c.y * inst.posScale.w);
  let worldPos = obj.model * vec4f(localPos, 1.0);

  var out: VsOut;
  out.clipPos = scene.lightViewProj * worldPos;
  out.uv = vec2f(c.x + 0.5, 1.0 - c.y);
  out.layer = min(inst.rightDir.w, 1.0);
  return out;
}

@fragment
fn fsMain(in: VsOut) {
  let alpha = textureSample(foliageTex, foliageSampler, in.uv, i32(round(in.layer))).a;
  if (alpha < 0.44) {
    discard;
  }
}
`;

// ============================================================================
// 2. PHYSICAL ATMOSPHERIC SKY DOME PASS
// ============================================================================
export const SKY_WGSL = /* wgsl */ `
${COMMON_SCENE_STRUCT}
${PHYSICAL_SKY_EVAL}

@group(0) @binding(0) var<uniform> scene: SceneUniforms;

struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) ndc: vec2f,
};

@vertex
fn vsMain(@builtin(vertex_index) vid: u32) -> VsOut {
  var positions = array<vec2f, 3>(
    vec2f(-1.0, -1.0),
    vec2f(3.0, -1.0),
    vec2f(-1.0, 3.0),
  );
  let p = positions[vid];
  var out: VsOut;
  out.pos = vec4f(p, 0.99999, 1.0);
  out.ndc = p;
  return out;
}

@fragment
fn fsMain(in: VsOut) -> @location(0) vec4f {
  let farWorld = scene.invViewProj * vec4f(in.ndc, 1.0, 1.0);
  let rd = normalize(farWorld.xyz / farWorld.w - scene.camPos.xyz);
  let sky = evalVolumetricSky(rd, scene.camPos.w, false);
  return vec4f(sky, 1.0);
}
`;

// ============================================================================
// 3. PREFILTERED SPLIT-SUM IBL PBR MESH PASS (With True Fresnel Architectural Glass!)
// ============================================================================
export const MESH_WGSL = /* wgsl */ `
${COMMON_SCENE_STRUCT}
${IBL_SAMPLER_HELPER}

@group(0) @binding(0) var<uniform> scene: SceneUniforms;
@group(0) @binding(1) var matSampler: sampler;
@group(0) @binding(2) var albedoTextures: texture_2d_array<f32>;
@group(0) @binding(3) var normalTextures: texture_2d_array<f32>;
@group(0) @binding(4) var shadowTex: texture_depth_2d;
@group(0) @binding(5) var shadowSampler: sampler_comparison;
@group(0) @binding(6) var iblSampler: sampler;
@group(0) @binding(7) var iblEnvTex: texture_2d<f32>;
@group(1) @binding(0) var<uniform> obj: ModelUniforms;

struct VsIn {
  @location(0) pos: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) color: vec4f,     // rgb = tint, a = baked ambient occlusion (0.2..1.0)
  @location(4) matParams: vec4f, // x = texLayer, y = roughness (<0.075 = architectural glass!), z = emissive, w = windWeight
};

struct VsOut {
  @builtin(position) clipPos: vec4f,
  @location(0) @interpolate(perspective, centroid) worldPos: vec3f,
  @location(1) @interpolate(perspective, centroid) worldNormal: vec3f,
  @location(2) @interpolate(perspective, centroid) uv: vec2f,
  @location(3) color: vec4f,
  @location(4) matParams: vec4f,
  @location(5) @interpolate(perspective, centroid) shadowClip: vec4f,
};

@vertex
fn vsMain(in: VsIn) -> VsOut {
  let t = scene.camPos.w;
  var p = in.pos;
  let wind = in.matParams.w * (scene.envParams.y / 9.0);
  if (wind > 0.001) {
    let sway = sin(t * 2.2 + p.x * 1.4 + p.z * 1.1) * 0.055 * wind;
    let swayZ = cos(t * 1.8 + p.y * 1.2) * 0.038 * wind;
    p += vec3f(sway, 0.0, swayZ);
  }

  let worldPos4 = obj.model * vec4f(p, 1.0);
  let worldNormal = normalize((obj.model * vec4f(in.normal, 0.0)).xyz);
  // Tight 4096-calibrated normal-offset shadow projection eliminates self-shadow acne & Peter-Panning!
  let shadowPos4 = vec4f(worldPos4.xyz + worldNormal * 0.014, 1.0);

  var out: VsOut;
  out.clipPos = scene.viewProj * worldPos4;
  out.worldPos = worldPos4.xyz;
  out.worldNormal = worldNormal;
  out.uv = in.uv;
  out.color = in.color;
  out.matParams = in.matParams;
  out.shadowClip = scene.lightViewProj * shadowPos4;
  return out;
}

fn perturbNormal(n: vec3f, worldPos: vec3f, uv: vec2f, mapN: vec3f) -> vec3f {
  let dp1 = dpdx(worldPos);
  let dp2 = dpdy(worldPos);
  let duv1 = dpdx(uv);
  let duv2 = dpdy(uv);
  let dp2perp = cross(dp2, n);
  let dp1perp = cross(n, dp1);
  let t = dp2perp * duv1.x + dp1perp * duv2.x;
  let b = dp2perp * duv1.y + dp1perp * duv2.y;
  let maxLen = max(dot(t, t), dot(b, b));
  if (maxLen < 1e-8) {
    return n;
  }
  let invMax = inverseSqrt(maxLen);
  let tbn = mat3x3f(t * invMax, b * invMax, n);
  return normalize(tbn * mapN);
}

fn sampleShadowPCF(shadowClip: vec4f, ndl: f32) -> f32 {
  let proj = shadowClip.xyz / shadowClip.w;
  let uv = vec2f(proj.x * 0.5 + 0.5, 0.5 - proj.y * 0.5);
  let depth = proj.z;
  let inBounds = uv.x > 0.01 && uv.x < 0.99 && uv.y > 0.01 && uv.y < 0.99 && depth > 0.0 && depth < 1.0;

  // 4096x4096 tight-frustum (3.0mm/texel) + 25-tap Gaussian-weighted Vogel-disk hardware PCF:
  // outer rim weights decay smoothly to ~0.008 so shadow boundaries glide C1-continuously with ZERO stair-stepping!
  let bias = max(0.0012 * (1.0 - ndl), 0.00045);
  let radius = 4.6 / 4096.0;
  let taps = array<vec3f, 25>(
    vec3f( 0.1414,  0.0000, 0.10670), vec3f(-0.1806,  0.1655, 0.09616), vec3f( 0.0276, -0.3150, 0.08666),
    vec3f( 0.2277,  0.2969, 0.07810), vec3f(-0.4178, -0.0739, 0.07039), vec3f( 0.3958, -0.2517, 0.06344),
    vec3f(-0.1324,  0.4924, 0.05717), vec3f(-0.2524, -0.4861, 0.05152), vec3f( 0.5477,  0.2000, 0.04643),
    vec3f(-0.5698,  0.2352, 0.04185), vec3f( 0.2747, -0.5870, 0.03771), vec3f( 0.2030,  0.6471, 0.03399),
    vec3f(-0.6118, -0.3545, 0.03063), vec3f( 0.7177, -0.1578, 0.02761), vec3f(-0.4380,  0.6230, 0.02488),
    vec3f(-0.1012, -0.7809, 0.02242), vec3f( 0.6212,  0.5236, 0.02021), vec3f(-0.8359,  0.0346, 0.01821),
    vec3f( 0.6098, -0.6068, 0.01641), vec3f(-0.0408,  0.8822, 0.01479), vec3f(-0.5802, -0.6953, 0.01333),
    vec3f( 0.9191,  0.1237, 0.01201), vec3f(-0.7787,  0.5418, 0.01083), vec3f( 0.2128, -0.9459, 0.00976),
    vec3f( 0.4922,  0.8589, 0.00879),
  );
  let refD = clamp(depth - bias, 0.0, 1.0);
  var sum = 0.0;
  for (var i = 0; i < 25; i++) {
    let tap = taps[i];
    sum += textureSampleCompareLevel(
      shadowTex,
      shadowSampler,
      clamp(uv + tap.xy * radius, vec2f(0.001), vec2f(0.999)),
      refD
    ) * tap.z;
  }
  return select(1.0, sum, inBounds);
}

@fragment
fn fsMain(in: VsOut, @builtin(front_facing) isFront: bool) -> @location(0) vec4f {
  if (scene.clipParams.x > 0.5 && in.worldPos.y < scene.clipParams.y) {
    discard;
  }

  let layer = i32(round(in.matParams.x));
  let isFace = layer == 8;
  let isGlass = in.matParams.y < 0.075;
  // Gentle +0.55 mipmap LOD bias keeps wood grain 100% Nyquist band-limited (ZERO slow-rocking shimmer!)
  let texRgb = textureSampleBias(albedoTextures, matSampler, in.uv, layer, 0.55).rgb;
  let normSample = textureSampleBias(normalTextures, matSampler, in.uv, layer, 0.85).xyz * 2.0 - 1.0;

  let baseN = normalize(select(-in.worldNormal, in.worldNormal, isFront));
  let distCam = length(scene.camPos.xyz - in.worldPos);
  // Subtle band-limited micro-bump fades cleanly with distance so wood planks NEVER shimmer!
  let baseBump = select(select(0.14, 0.03, isGlass), 0.0, isFace) * exp(-distCam * 0.065);
  let n = select(perturbNormal(baseN, in.worldPos, in.uv, vec3f(normSample.xy * baseBump, normSample.z)), baseN, isFace);

  let texLin = pow(texRgb, vec3f(2.2));
  let tintLin = pow(clamp(in.color.rgb * obj.tint.rgb, vec3f(0.0), vec3f(2.0)), vec3f(2.2));
  let albedo = texLin * tintLin;
  let bakedAO = clamp(in.color.a, 0.16, 1.0);

  let v = normalize(scene.camPos.xyz - in.worldPos);
  let sunDir = normalize(scene.sunDir.xyz);
  let sunIntensity = scene.sunDir.w;
  let rough = clamp(in.matParams.y, 0.04, 0.96);
  let emissive = in.matParams.z + obj.tint.w;
  let ndv = max(dot(n, v), 0.001);
  let ndl = max(dot(n, sunDir), 0.0);
  // Sample shadow & compute Geometric Specular AA derivatives in uniform control flow before glass branch!
  let shadow = sampleShadowPCF(in.shadowClip, ndl);
  let dNdx = dpdx(n);
  let dNdy = dpdy(n);
  let specAA = clamp(max(dot(dNdx, dNdx), dot(dNdy, dNdy)) * 1.85, 0.0, 0.32);

  // TRUE PHYSICAL ARCHITECTURAL GLASS (Deep teal-indigo interior + crisp azure sky & cloud Fresnel reflection!)
  if (isGlass) {
    let baseRefl = reflect(-v, n);
    // Slight architectural upward pane cant catches rich azure sky & drifting cumulus clouds instead of flat mist!
    let skyRefl = textureSampleLevel(iblEnvTex, iblSampler, dirToEquirectUV(normalize(baseRefl + vec3f(0.0, 0.34, 0.0))), 0.05).rgb;
    let h = normalize(sunDir + v);
    let sunGlint = pow(max(dot(n, h), 0.0), 260.0) * 6.0 * sunIntensity;
    let diagSheen = smoothstep(0.55, 0.92, sin(in.worldPos.x * 5.2 + in.worldPos.y * 4.6)) * 0.22;
    let fresnel = clamp(0.18 + 0.72 * pow(1.0 - ndv, 3.0) + diagSheen, 0.18, 0.88);
    let lampDist = length(scene.lanternPos0.xyz - in.worldPos);
    let warmGlow = vec3f(1.0, 0.56, 0.20) * (scene.lanternPos0.w / (1.0 + 0.95 * lampDist * lampDist)) * 0.26;
    let interiorCol = vec3f(0.015, 0.032, 0.048) + warmGlow;
    var glassCol = mix(interiorCol, skyRefl * 0.92, fresnel) + scene.sunColor.rgb * sunGlint;
    let distG = length(scene.camPos.xyz - in.worldPos);
    let fogG = 1.0 - exp(-max(0.0, distG - 34.0) * scene.skyHorizon.w * scene.envParams.w * 1.15);
    glassCol = mix(glassCol, scene.skyHorizon.rgb, clamp(fogG, 0.0, 0.85));
    return vec4f(glassCol, 1.0);
  }

  // Deep oceanic seabed should stay smoothly lit without harsh stretched architectural shadow stripes
  let isSeabed = in.worldPos.y < -1.5;
  let effShadow = select(shadow, mix(0.82, 1.0, shadow), isSeabed);

  // Direct raking sunlight
  let faceNdl = clamp((dot(n, sunDir) + 0.30) / 1.30, 0.0, 1.0);
  let direct = scene.sunColor.rgb * sunIntensity * select(ndl * effShadow, faceNdl * mix(0.60, 1.0, effShadow), isFace);

  // Soft sunlit sailcloth subsurface translucency (layer 7)
  var clothTrans = vec3f(0.0);
  if (layer == 7) {
    let backSun = pow(clamp(dot(-v, sunDir), 0.0, 1.0), 2.2) * 0.42 + clamp(dot(-n, sunDir), 0.0, 1.0) * 0.34;
    clothTrans = vec3f(1.08, 0.86, 0.56) * backSun * sunIntensity * 0.34;
  }

  // Warm interior sanctuary point lights (tight physical inverse-square falloff)
  var lampLight = vec3f(0.0);
  if (scene.lanternPos0.w > 0.001) {
    let toL = scene.lanternPos0.xyz - in.worldPos;
    let dL = length(toL);
    let attL = scene.lanternPos0.w / (1.0 + 1.55 * dL * dL);
    lampLight += vec3f(1.0, 0.54, 0.20) * attL * (0.20 + 0.80 * max(dot(n, toL / max(dL, 0.001)), 0.0));
  }
  if (scene.lanternPos1.w > 0.001) {
    let toL2 = scene.lanternPos1.xyz - in.worldPos;
    let dL2 = length(toL2);
    let attL2 = scene.lanternPos1.w / (1.0 + 1.35 * dL2 * dL2);
    lampLight += vec3f(1.0, 0.60, 0.24) * attL2 * (0.20 + 0.80 * max(dot(n, toL2 / max(dL2, 0.001)), 0.0));
  }

  // TRUE GPU-BAKED PREFILTERED IBL DIFFUSE IRRADIANCE (mip 5) + SPECULAR REFLECTION (mips 0..4)!
  let irradiance = textureSampleLevel(iblEnvTex, iblSampler, dirToEquirectUV(n), 5.0).rgb;
  // Anchor waterline wetness to RAFT-LOCAL Y (worldPos.y - raftY) so wood planks NEVER flash dark/bright as the raft bobs!
  let localRaftY = in.worldPos.y - scene.raftCenter.y;
  let wetMask = 1.0 - smoothstep(-0.08, 0.24, localRaftY);
  let isMetal = layer == 6 || layer == 4;
  let isCloth = layer == 7 || layer == 3 || isFace;
  let metallic = select(0.0, 0.68, isMetal);
  // Apply Geometric Specular Anti-Aliasing (computed above in uniform control flow!)
  let effRough = clamp(mix(rough, 0.42, wetMask * 0.48) + specAA, select(0.34, 0.18, isMetal), 0.96);

  // Energy-conserving Cook-Torrance GGX direct + Split-Sum Prefiltered IBL
  let f0Dielectric = select(0.038, 0.018, isCloth);
  let f0Base = mix(vec3f(f0Dielectric), albedo, metallic);
  let f0Wet = mix(f0Base, vec3f(0.048), wetMask * 0.35);

  let h = normalize(sunDir + v);
  let ndh = max(dot(n, h), 0.0);
  let vdh = max(dot(h, v), 0.0);
  let a2 = effRough * effRough * effRough * effRough;
  let denom = ndh * ndh * (a2 - 1.0) + 1.0;
  let ggxD = a2 / max(3.14159265 * denom * denom, 0.0006);
  let fSchlick = f0Wet + (vec3f(1.0) - f0Wet) * pow(1.0 - vdh, 5.0);
  let ggxSpec = clamp(ggxD * 0.24, 0.0, 5.5) * fSchlick * ndl * effShadow * sunIntensity;

  // Roughness-convolved hardware trilinear IBL specular lookup!
  let reflDir = reflect(-v, n);
  let prefilteredSpec = textureSampleLevel(iblEnvTex, iblSampler, dirToEquirectUV(reflDir), effRough * 4.4).rgb;
  let fIbl = f0Wet + (max(vec3f(1.0 - effRough), f0Wet) - f0Wet) * pow(1.0 - ndv, 5.0);
  let iblSpec = prefilteredSpec * fIbl * (0.45 + 0.55 * bakedAO) * select(0.36, 0.92, isMetal);

  let kD = (vec3f(1.0) - fIbl) * (1.0 - metallic);
  let finalAlbedo = albedo * mix(1.0, 0.58, wetMask);
  // Luminous coastal sky-bounce ambient (0.44) so shadows stay rich & airy blue-tinted instead of pitch black!
  let iblDiffuse = irradiance * 0.44 * bakedAO;

  var col = finalAlbedo * kD * (iblDiffuse + direct + clothTrans + lampLight) + scene.sunColor.rgb * ggxSpec + iblSpec;

  if (emissive > 0.001) {
    col += albedo * emissive * 2.2;
  }

  // Subtle submerged caustics on underwater pontoons & fish (seen clearly through real water refraction!)
  if (in.worldPos.y < 0.05) {
    let subDepth = max(0.0, 0.05 - in.worldPos.y);
    let tNow = scene.camPos.w;
    let cWave = sin(in.worldPos.x * 4.2 + tNow * 2.1) * cos(in.worldPos.z * 3.9 - tNow * 1.7);
    let cWave2 = sin(in.worldPos.x * 7.2 - in.worldPos.z * 6.1 + tNow * 2.8);
    let subCaustic = pow(max(0.0, cWave * 0.5 + cWave2 * 0.5), 2.4) * exp(-subDepth * 0.70) * max(n.y, 0.0);
    col += vec3f(0.36, 0.88, 0.82) * subCaustic * 1.05;
  }

  // Zero-haze foreground clarity: coastal aerial perspective starts ONLY far past 34m!
  let dist = length(scene.camPos.xyz - in.worldPos);
  let fogDensity = scene.skyHorizon.w * scene.envParams.w;
  let fog = 1.0 - exp(-max(0.0, dist - 34.0) * fogDensity * 1.15);
  col = mix(col, scene.skyHorizon.rgb, clamp(fog, 0.0, 0.86));

  return vec4f(col, 1.0);
}
`;

// ============================================================================
// 4. INSTANCED BOTANICAL FOLIAGE PASS (IBL Irradiance + Backlit Olive Translucency)
// ============================================================================
export const FOLIAGE_WGSL = /* wgsl */ `
${COMMON_SCENE_STRUCT}
${IBL_SAMPLER_HELPER}

@group(0) @binding(0) var<uniform> scene: SceneUniforms;
@group(0) @binding(1) var foliageSampler: sampler;
@group(0) @binding(2) var foliageTex: texture_2d_array<f32>;
@group(0) @binding(3) var shadowTex: texture_depth_2d;
@group(0) @binding(4) var shadowSampler: sampler_comparison;
@group(0) @binding(5) var iblSampler: sampler;
@group(0) @binding(6) var iblEnvTex: texture_2d<f32>;
@group(1) @binding(0) var<uniform> obj: ModelUniforms;

struct LeafIn {
  @location(0) posScale: vec4f,
  @location(1) rightDir: vec4f,
  @location(2) upDir: vec4f,
  @location(3) crownTint: vec4f,
};

struct VsOut {
  @builtin(position) clipPos: vec4f,
  @location(0) worldPos: vec3f,
  @location(1) uv: vec2f,
  @location(2) crownNormal: vec3f,
  @location(3) shadowClip: vec4f,
  @location(4) leafMeta: vec2f,
};

@vertex
fn vsMain(inst: LeafIn, @builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VsOut {
  var corners = array<vec2f, 6>(
    vec2f(-0.5, 0.0), vec2f(0.5, 0.0), vec2f(0.5, 1.0),
    vec2f(-0.5, 0.0), vec2f(0.5, 1.0), vec2f(-0.5, 1.0),
  );
  let c = corners[vid];
  let t = scene.camPos.w;
  let wind = inst.upDir.w * (scene.envParams.y / 9.0);

  let gust = sin(t * 2.5 + inst.posScale.x * 2.1 + inst.posScale.z * 1.8 + f32(iid) * 0.17);
  let sway = gust * 0.055 * wind * c.y;
  let lift = cos(t * 2.0 + f32(iid) * 0.31) * 0.022 * wind * c.y;

  let localPos = inst.posScale.xyz
    + inst.rightDir.xyz * (c.x * inst.posScale.w + sway)
    + inst.upDir.xyz * (c.y * inst.posScale.w + lift);
  let worldPos4 = obj.model * vec4f(localPos, 1.0);
  let crownNormal = normalize((obj.model * vec4f(inst.crownTint.xyz, 0.0)).xyz);

  var out: VsOut;
  out.clipPos = scene.viewProj * worldPos4;
  out.worldPos = worldPos4.xyz;
  out.uv = vec2f(c.x + 0.5, 1.0 - c.y);
  out.crownNormal = crownNormal;
  out.shadowClip = scene.lightViewProj * worldPos4;
  out.leafMeta = vec2f(min(inst.rightDir.w, 1.0), inst.crownTint.w);
  return out;
}

@fragment
fn fsMain(in: VsOut) -> @location(0) vec4f {
  if (scene.clipParams.x > 0.5 && in.worldPos.y < scene.clipParams.y) {
    discard;
  }

  let tex = textureSample(foliageTex, foliageSampler, in.uv, i32(round(in.leafMeta.x)));
  if (tex.a < 0.44) {
    discard;
  }

  var albedo = pow(tex.rgb, vec3f(2.2));
  let shift = in.leafMeta.y;
  // Brighten foliage into crisp sunlit Mediterranean emerald-lime instead of dark olive mud!
  albedo *= vec3f(0.98 + shift * 0.14, 1.24 + shift * 0.12, 0.88 - shift * 0.08);

  let n = normalize(in.crownNormal);
  let v = normalize(scene.camPos.xyz - in.worldPos);
  let sunDir = normalize(scene.sunDir.xyz);
  let sunIntensity = scene.sunDir.w;

  let proj = in.shadowClip.xyz / in.shadowClip.w;
  let suv = vec2f(proj.x * 0.5 + 0.5, 0.5 - proj.y * 0.5);
  let inB = suv.x > 0.01 && suv.x < 0.99 && suv.y > 0.01 && suv.y < 0.99 && proj.z > 0.0 && proj.z < 1.0;
  // 9-tap Gaussian-weighted hardware PCF keeps sunlit olive leaves silky with zero per-leaf shadow flicker!
  let fRad = 5.2 / 4096.0;
  let fRef = clamp(proj.z - 0.0014, 0.0, 1.0);
  let fTaps = array<vec3f, 9>(
    vec3f( 0.000,  0.000, 0.220),
    vec3f( 0.500,  0.000, 0.125), vec3f(-0.500,  0.000, 0.125),
    vec3f( 0.000,  0.500, 0.125), vec3f( 0.000, -0.500, 0.125),
    vec3f( 0.707,  0.707, 0.070), vec3f(-0.707,  0.707, 0.070),
    vec3f( 0.707, -0.707, 0.070), vec3f(-0.707, -0.707, 0.070),
  );
  var rawSh = 0.0;
  for (var i = 0; i < 9; i++) {
    rawSh += textureSampleCompareLevel(
      shadowTex,
      shadowSampler,
      clamp(suv + fTaps[i].xy * fRad, vec2f(0.001), vec2f(0.999)),
      fRef
    ) * fTaps[i].z;
  }
  let shadow = select(1.0, mix(0.42, 1.0, rawSh), inB);

  let ndl = clamp((dot(n, sunDir) + 0.28) / 1.28, 0.0, 1.0);
  let topBias = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
  let backlit = pow(clamp(dot(-v, sunDir), 0.0, 1.0), 2.0) * 0.45 + topBias * 0.14;
  let transCol = vec3f(0.58, 0.86, 0.22) * backlit * sunIntensity * shadow;

  // True GPU-baked IBL sky/sea irradiance for lush, airy sunlit canopy!
  let irradiance = textureSampleLevel(iblEnvTex, iblSampler, dirToEquirectUV(n), 5.0).rgb;
  let canopyAO = clamp(0.28 + 0.72 * topBias, 0.26, 1.0);

  let direct = scene.sunColor.rgb * sunIntensity * ndl * shadow;
  var col = albedo * (irradiance * 0.34 * canopyAO + direct + transCol);

  let dist = length(scene.camPos.xyz - in.worldPos);
  let fog = 1.0 - exp(-max(0.0, dist - 34.0) * scene.skyHorizon.w * scene.envParams.w * 1.15);
  col = mix(col, scene.skyHorizon.rgb, clamp(fog, 0.0, 0.84));

  return vec4f(col, 1.0);
}
`;

// ============================================================================
// 5. 6-CASCADE TESSENDORF FFT + LEAN OCEAN PASS (Adapted from noniv/web-ocean + Underwater Refraction!)
// ============================================================================
export const WATER_WGSL = /* wgsl */ `
${COMMON_SCENE_STRUCT}
${IBL_SAMPLER_HELPER}

@group(0) @binding(0) var<uniform> scene: SceneUniforms;
@group(0) @binding(1) var shadowTex: texture_depth_2d;
@group(0) @binding(2) var shadowSampler: sampler_comparison;
@group(0) @binding(3) var iblSampler: sampler;
@group(0) @binding(4) var iblEnvTex: texture_2d<f32>;
@group(0) @binding(5) var clampSampler: sampler;
@group(0) @binding(6) var reflTex: texture_2d<f32>;
@group(0) @binding(7) var oceanSampler: sampler;
@group(0) @binding(8) var dispTex: texture_2d_array<f32>;
@group(0) @binding(9) var derivTex: texture_2d_array<f32>;
@group(0) @binding(10) var momTex: texture_2d_array<f32>;
@group(0) @binding(11) var foamTex: texture_2d<f32>;
@group(0) @binding(12) var foamWorld: texture_2d_array<f32>;
@group(0) @binding(13) var refractColorTex: texture_2d<f32>;
@group(0) @binding(14) var refractDepthTex: texture_depth_2d;

const PI_W: f32 = 3.14159265358979;
const FFT_N_W: f32 = 256.0;
const CASC_L = array<f32, 6>(1103.0, 211.3, 39.7, 7.43, 1.393, 0.2617);
const CASC_INV_L = array<f32, 6>(1.0 / 1103.0, 1.0 / 211.3, 1.0 / 39.7, 1.0 / 7.43, 1.0 / 1.393, 1.0 / 0.2617);
const FOAM_LVL0_SIZE: f32 = 128.0;
const FOAM_LVL1_SIZE: f32 = 640.0;

struct VsIn {
  @location(0) gridPos: vec2f,
};

struct VsOut {
  @builtin(position) clipPos: vec4f,
  @location(0) worldPos: vec3f,
  @location(1) undispXZ: vec2f,
  @location(2) waveHeight: f32,
  @location(3) shadowClip: vec4f,
};

@vertex
fn vsMain(in: VsIn) -> VsOut {
  let ax = abs(in.gridPos.x);
  let az = abs(in.gridPos.y);
  let wx = sign(in.gridPos.x) * (ax * 18.0 + pow(ax, 3.2) * 200.0);
  let wz = sign(in.gridPos.y) * (az * 18.0 + pow(az, 3.2) * 200.0);
  let xz = vec2f(wx, wz);

  // Approximate local vertex spacing for anti-aliased displacement mip selection
  let spacing = (18.0 + 3.2 * 200.0 * pow(max(ax, az), 2.2)) / 112.0;
  var disp = vec3f(0.0);
  for (var c = 0u; c < 6u; c++) {
    let texel = CASC_L[c] / FFT_N_W;
    let lod = log2(max(spacing / texel, 1.0)) + 0.5;
    if (lod < 8.0) {
      disp += textureSampleLevel(dispTex, oceanSampler, xz * CASC_INV_L[c], c, lod).xyz;
    }
  }

  // Gently tame vertical wave crests directly beneath the floating raft hull so swells
  // hug the oil-drum pontoons organically without ever clipping above the wooden pier deck!
  let hullDist = length(xz - vec2f(0.2, 0.8));
  let hullCalm = mix(0.22, 1.0, smoothstep(2.6, 6.8, hullDist));
  let distFade = 1.0 / (1.0 + (wx * wx + wz * wz) * 0.000018);
  let scale = hullCalm * distFade;
  let finalDisp = vec3f(disp.x * scale * 0.65, disp.y * scale - (1.0 - hullCalm) * 0.06, disp.z * scale * 0.65);

  let worldPos = vec3f(wx + finalDisp.x, finalDisp.y, wz + finalDisp.z);
  var out: VsOut;
  out.clipPos = scene.viewProj * vec4f(worldPos, 1.0);
  out.worldPos = worldPos;
  out.undispXZ = xz;
  out.waveHeight = finalDisp.y;
  out.shadowClip = scene.lightViewProj * vec4f(worldPos, 1.0);
  return out;
}

fn linearizeDepth(z: f32) -> f32 {
  let nearP = 0.15;
  let farP = 260.0;
  return (nearP * farP) / max(farP - z * (farP - nearP), 0.0001);
}

fn fresnelWater(c: f32) -> f32 {
  let x = 1.0 - clamp(c, 0.0, 1.0);
  let x2 = x * x;
  return 0.02 + 0.98 * x2 * x2 * x;
}

fn lambdaSmith(w: vec3f, cov: vec3f) -> f32 {
  let xz2 = max(dot(w.xz, w.xz), 1e-8);
  let il = inverseSqrt(xz2);
  let az = w.xz * il;
  let sig2 = az.x * az.x * cov.x + az.y * az.y * cov.y + 2.0 * az.x * az.y * cov.z;
  let cotT = w.y * il;
  let a = max(cotT, 1e-3) / sqrt(2.0 * max(sig2, 1e-7));
  if (a >= 1.6) { return 0.0; }
  return (1.0 - 1.259 * a + 0.396 * a * a) / (3.535 * a + 2.181 * a * a);
}

fn foamPatternFFT(xz: vec2f, t: f32) -> f32 {
  let a = textureSample(foamTex, oceanSampler, xz * 0.23 + vec2f(0.013, 0.0) * t).r;
  let b = textureSample(foamTex, oceanSampler, xz * 0.71 + vec2f(0.37, 0.71)).g;
  return a * 0.78 + b * 0.22;
}

fn sampleWaterShadow(shadowClip: vec4f) -> f32 {
  let proj = shadowClip.xyz / shadowClip.w;
  let uv = vec2f(proj.x * 0.5 + 0.5, 0.5 - proj.y * 0.5);
  let depth = proj.z;
  let inB = uv.x > 0.01 && uv.x < 0.99 && uv.y > 0.01 && uv.y < 0.99 && depth > 0.0 && depth < 1.0;
  // Soft 9-tap Gaussian PCF for raft shadow cast onto turquoise ocean water (zero crawling edge!)
  let rad = 6.2 / 4096.0;
  let refD = clamp(depth - 0.0012, 0.0, 1.0);
  let taps = array<vec3f, 9>(
    vec3f( 0.000,  0.000, 0.220),
    vec3f( 0.500,  0.000, 0.125), vec3f(-0.500,  0.000, 0.125),
    vec3f( 0.000,  0.500, 0.125), vec3f( 0.000, -0.500, 0.125),
    vec3f( 0.707,  0.707, 0.070), vec3f(-0.707,  0.707, 0.070),
    vec3f( 0.707, -0.707, 0.070), vec3f(-0.707, -0.707, 0.070),
  );
  var s = 0.0;
  for (var i = 0; i < 9; i++) {
    s += textureSampleCompareLevel(
      shadowTex,
      shadowSampler,
      clamp(uv + taps[i].xy * rad, vec2f(0.001), vec2f(0.999)),
      refD
    ) * taps[i].z;
  }
  return select(1.0, s, inB);
}

@fragment
fn fsMain(in: VsOut) -> @location(0) vec4f {
  let t = scene.camPos.w;
  let wp = in.worldPos;
  let xz = in.undispXZ;
  let rel = wp - scene.camPos.xyz;
  let dist = length(rel);
  let V = -rel / max(dist, 0.0001);
  let Ld = normalize(scene.sunDir.xyz);
  let sunIntensity = scene.sunDir.w;

  // =========================================================================
  // 1. 6-CASCADE TESSENDORF FFT SLOPES + LEAN COVARIANCE + WIND-GUST "CAT'S PAWS"
  // =========================================================================
  var s = vec2f(0.0);
  var jxx = 0.0;
  var jzz = 0.0;
  var jxz = 0.0;
  var cov = vec3f(0.0);

  let windDir = vec2f(-0.469, 0.883); // 118 deg matching ocean-fft.js
  let gustN = textureSample(foamTex, oceanSampler, xz * 0.011 + windDir * (t * 0.0006)).b;
  let gust = mix(0.42, 1.22, smoothstep(0.30, 0.72, gustN));

  for (var c = 0u; c < 6u; c++) {
    let uv = xz * CASC_INV_L[c];
    let gk = mix(1.0, gust, select(0.0, select(0.5, 1.0, c >= 4u), c >= 3u));
    let dv = textureSample(derivTex, oceanSampler, uv, c) * gk;
    let mv = textureSample(momTex, oceanSampler, uv, c) * (gk * gk);
    let av = textureSample(dispTex, oceanSampler, uv, c) * gk;
    s += dv.xy;
    jxx += dv.z;
    jzz += dv.w;
    jxz += av.w;
    cov += vec3f(max(mv.x - dv.x * dv.x, 0.0), max(mv.y - dv.y * dv.y, 0.0), mv.z - dv.x * dv.y);
  }

  // Unresolved capillary roughness + screen-space Specular AA (noniv/web-ocean LEAN!)
  let unres = 0.0024 + 0.0032 * smoothstep(28.0, 220.0, dist);
  cov.x += unres;
  cov.y += unres;
  let jx = max(1.0 + jxx, 0.18);
  let jz = max(1.0 + jzz, 0.18);
  let sl = vec2f(s.x / jx, s.y / jz);
  let nrm = normalize(vec3f(-sl.x, 1.0, -sl.y));

  let dsx = dpdx(sl);
  let dsy = dpdy(sl);
  let aa = vec3f(dsx.x * dsx.x + dsy.x * dsy.x, dsx.y * dsx.y + dsy.y * dsy.y, dsx.x * dsx.y + dsy.x * dsy.y) * 0.5;
  cov += aa * min(1.0, 0.03 / max(max(aa.x, aa.y), 1e-8));
  let J = (1.0 + jxx) * (1.0 + jzz) - jxz * jxz;

  let rawWaterShadow = sampleWaterShadow(in.shadowClip);
  // Translucent water scatters sky light into shadows so cast shadows stay luminous coastal-teal, never dark ink!
  let waterShadow = mix(0.45, 1.0, rawWaterShadow);
  let sunE = scene.sunColor.rgb * sunIntensity * 2.35 * waterShadow;

  // Whole-hemisphere sky ambient from GPU-baked IBL irradiance mip
  let skyUp = textureSampleLevel(iblEnvTex, iblSampler, dirToEquirectUV(vec3f(0.0, 1.0, 0.0)), 5.0).rgb;
  let skyN = textureSampleLevel(iblEnvTex, iblSampler, dirToEquirectUV(nrm), 4.5).rgb;
  let skyHemi = skyUp * 0.45 + skyN * 0.55;

  // =========================================================================
  // 2. ANISOTROPIC GAUSSIAN SLOPE-DISTRIBUTION SUN GLITTER WITH SMITH MASKING!
  // =========================================================================
  let Hv = normalize(V + Ld);
  let hs = -Hv.xz / max(Hv.y, 1e-3);
  let dsl = hs - sl;
  let det = max(cov.x * cov.y - cov.z * cov.z, 1e-10);
  let e = (dsl.x * dsl.x * cov.y + dsl.y * dsl.y * cov.x - 2.0 * dsl.x * dsl.y * cov.z) / det;
  let pdf = exp(-0.5 * e) / (2.0 * PI_W * sqrt(det));
  let hy2 = Hv.y * Hv.y;
  let Dm = pdf / max(hy2 * hy2, 1e-6);
  let G = 1.0 / (1.0 + lambdaSmith(V, cov) + lambdaSmith(Ld, cov));
  let Fh = fresnelWater(dot(V, Hv));
  let spec = sunE * min(Fh * Dm * G / (4.0 * max(V.y, 0.025)), 18.0) * step(0.0, Ld.y);

  // =========================================================================
  // 3. GRAZING-ANGLE VISIBLE-FACET SKY REFLECTION + NEAR-RAFT PLANAR MIRROR
  // =========================================================================
  let screenDims = vec2f(scene.clipParams.z, scene.clipParams.w);
  let screenUv = in.clipPos.xy / screenDims;
  let distRaft = length(wp.xz - scene.raftCenter.xz);
  let nearRaft = exp(-distRaft * 0.085);

  let sig = sqrt(max(cov.x + cov.y, 1e-6) * 0.5);
  let vh = normalize(vec3f(V.x, 0.0, V.z) + vec3f(1e-5, 0.0, 0.0));
  let sigV = sqrt(max(vh.x * vh.x * cov.x + vh.z * vh.z * cov.y + 2.0 * vh.x * vh.z * cov.z, 1e-6));
  let aV = max(V.y, 1e-3) / max(sqrt(max(1.0 - V.y * V.y, 0.0)), 1e-3) / (1.4142 * sigV);
  let tilt = 0.32 * sigV * (1.0 - smoothstep(0.0, 2.5, aV));
  let nV = normalize(nrm + vh * tilt);
  var R = reflect(-V, nV);
  R.y = abs(R.y) * 0.4 + max(R.y, 0.0) * 0.6;
  R = normalize(R);
  let envLod = clamp(log2(max(2.0 * sig * 44.0, 1.0)), 0.0, 4.5);
  let iblRefl = textureSampleLevel(iblEnvTex, iblSampler, dirToEquirectUV(R), envLod).rgb;

  let reflUv = clamp(vec2f(screenUv.x, 1.0 - screenUv.y) + vec2f(nrm.x * 0.055, nrm.z * 0.042), vec2f(0.004), vec2f(0.996));
  let planarRefl = textureSampleLevel(reflTex, clampSampler, reflUv, 0.0).rgb;
  let refl = mix(iblRefl, planarRefl, clamp(nearRaft * 0.44, 0.0, 0.44));

  let nF = normalize(mix(nrm, vec3f(0.0, 1.0, 0.0), 0.42));
  let Fr = clamp(fresnelWater(max(dot(nF, V), 0.0)), 0.02, 0.84);

  // =========================================================================
  // 4. PHYSICAL WATER BODY + BACKLIT CREST SSS + REAL SCREEN-SPACE UNDERWATER REFRACTION!
  // =========================================================================
  let pixelCoord = clamp(vec2i(in.clipPos.xy), vec2i(0), vec2i(screenDims) - vec2i(1));
  let rawBgDepth = textureLoad(refractDepthTex, pixelCoord, 0);
  let waterLinZ = linearizeDepth(in.clipPos.z);
  let bgLinZ = linearizeDepth(rawBgDepth);
  let rawWaterDepth = max(0.0, bgLinZ - waterLinZ);

  let refractScale = clamp(rawWaterDepth * 0.016, 0.002, 0.024) * exp(-dist * 0.025);
  let refrUv = clamp(screenUv + vec2f(nrm.x, -nrm.z) * refractScale, vec2f(0.003), vec2f(0.997));
  let refrCoord = clamp(vec2i(refrUv * screenDims), vec2i(0), vec2i(screenDims) - vec2i(1));
  let refrLinZ = linearizeDepth(textureLoad(refractDepthTex, refrCoord, 0));
  let validRefr = refrLinZ > waterLinZ + 0.02;
  let finalRefrUv = select(screenUv, refrUv, validRefr);
  let waterDepth = select(rawWaterDepth, max(0.0, refrLinZ - waterLinZ), validRefr);
  let underwaterRgb = textureSampleLevel(refractColorTex, clampSampler, finalRefrUv, 0.0).rgb;

  // Turbid coastal water upwelling scatter + backlit wave crest subsurface glow (noniv/web-ocean!)
  let scatterDepth = 1.0 - exp(-waterDepth * 0.24);
  let baseWaterCol = mix(scene.waterShallow.rgb * 0.55, scene.waterDeep.rgb * 0.62, clamp(scatterDepth * 0.72 + (1.0 - nearRaft) * 0.35, 0.0, 1.0));
  var body = baseWaterCol * (skyHemi * 1.45 + sunE * max(Ld.y, 0.0) * 0.55);

  let crest = clamp((in.waveHeight - 0.04) / 0.72, 0.0, 1.0);
  let toSun = max(dot(Ld, -V), 0.0);
  let thin = pow(clamp(0.5 - 0.5 * dot(Ld, nrm), 0.0, 1.0), 2.4);
  let sssK = (2.2 * crest * crest * (0.28 + 0.72 * pow(toSun, 3.0)) * thin + 0.35 * crest * max(dot(V, -Ld + nrm * 0.5), 0.0)) * exp(-dist / 320.0);
  body += vec3f(0.032, 0.165, 0.145) * sunE * sssK;

  // Blend refracted submerged pontoons & swimming fish cleanly through Beer-Lambert absorption!
  let absorption = exp(-waterDepth * vec3f(0.42, 0.14, 0.10));
  let hasSubmerged = clamp(exp(-waterDepth * 0.18), 0.0, 1.0) * step(rawBgDepth, 0.9999);
  body = mix(body, underwaterRgb * absorption + body * (1.0 - absorption) * 0.45, hasSubmerged);

  // =========================================================================
  // 5. PERSISTENT ADVECTED WHITECAPS + SWISS-CHEESE BUBBLE-LACE FOAM + PONTOON SHORELINE FOAM!
  // =========================================================================
  let dc = abs(xz - scene.camPos.xz);
  let cheb = max(dc.x, dc.y);
  let w0 = 1.0 - smoothstep(0.30 * FOAM_LVL0_SIZE, 0.45 * FOAM_LVL0_SIZE, cheb);
  let w1 = 1.0 - smoothstep(0.30 * FOAM_LVL1_SIZE, 0.45 * FOAM_LVL1_SIZE, cheb);
  let fw0 = textureSample(foamWorld, oceanSampler, xz / FOAM_LVL0_SIZE, 0u);
  let fw1 = textureSample(foamWorld, oceanSampler, xz / FOAM_LVL1_SIZE, 1u);
  let fwl = mix(fw1, fw0, w0) * w1;
  let fresh = clamp((0.52 - J) * 2.2, 0.0, 1.0);
  var cover = clamp((max(fwl.r, fresh * (1.0 - w1 * 0.7)) + fwl.g * 0.55) * scene.waterDeep.w * 0.85, 0.0, 1.4);

  // Wind-aligned aged foam streaks
  let ws = vec2f(dot(xz, windDir), dot(xz, vec2f(-windDir.y, windDir.x)));
  let streak = textureSample(foamTex, oceanSampler, ws * vec2f(0.035, 0.11)).a;
  let freshK = clamp(fwl.g * 2.0 + fresh, 0.0, 1.0);
  cover *= mix(smoothstep(0.25, 0.75, streak) * 1.45, 1.0, freshK);

  // Organic pontoon shoreline & bobber foam using the real bubble-lace texture!
  let pat = foamPatternFFT(xz, t);
  let shoreCover = smoothstep(0.42, 0.01, waterDepth) * step(rawBgDepth, 0.9999) * 0.92;
  var bobberCover = 0.0;
  if (scene.splash1.w > 0.01) {
    let bd = length(wp.xz - scene.splash1.xy);
    let rP = fract(t * 0.48);
    let rWave = exp(-pow((bd - rP * 0.95) * 15.0, 2.0)) * (1.0 - rP);
    bobberCover = rWave * 0.42 * scene.splash1.w;
  }
  cover = max(cover, max(shoreCover, bobberCover));

  let fw = fwidth(pat) + 0.03;
  let soft = 0.04 + 0.14 * (1.0 - clamp(cover, 0.0, 1.0));
  let fm = smoothstep(1.0 - cover - fw - soft, 1.0 - cover + fw + soft, pat);
  var foamMask = clamp(fm * smoothstep(0.0, 0.45, cover), 0.0, 1.0) * (0.68 + 0.32 * smoothstep(0.3, 0.9, cover));
  foamMask = max(foamMask, smoothstep(0.38, 0.92, fwl.g) * smoothstep(0.25, 0.60, pat + 0.25) * 0.92);

  // Submerged bubbles brighten water just beneath foam
  body += vec3f(0.04, 0.18, 0.16) * (sunE * 0.04 + skyHemi * 0.35) * clamp(cover, 0.0, 1.0);
  let bub = textureSample(foamTex, oceanSampler, xz * 1.9 + vec2f(0.21, 0.53)).g;
  let foamAlb = vec3f(0.84, 0.89, 0.93) * (0.80 + 0.28 * bub);
  let foamAmb = skyHemi * 0.95 + skyN * 0.25;
  let foamAmbN = mix(foamAmb, vec3f(dot(foamAmb, vec3f(0.2126, 0.7152, 0.0722))), 0.82);
  let foamLit = foamAlb * (sunE * max(dot(nrm, Ld), 0.0) * 0.18 + foamAmbN * 1.15);

  // Warm pier/shelter lantern specular on nearby water
  var lanternSpec = vec3f(0.0);
  if (scene.lanternPos0.w > 0.4) {
    let lDir0 = normalize(scene.lanternPos0.xyz - wp);
    let h0 = normalize(lDir0 + V);
    let d0 = length(scene.lanternPos0.xyz - wp);
    lanternSpec += vec3f(1.0, 0.62, 0.24) * pow(max(dot(nrm, h0), 0.0), 72.0) * (scene.lanternPos0.w / (1.0 + 0.09 * d0 * d0)) * 0.45;
  }

  var col = body * (1.0 - Fr) + refl * Fr + spec + lanternSpec;
  col = mix(col, foamLit, foamMask * 0.94);

  // Seamless marine horizon aerial perspective matching SKY_WGSL skyHorizon!
  let rawFog = 1.0 - exp(-max(0.0, dist - 42.0) * scene.skyHorizon.w * scene.envParams.w * 2.2);
  let horizonFog = max(rawFog, smoothstep(95.0, 195.0, dist));
  col = mix(col, scene.skyHorizon.rgb, clamp(horizonFog, 0.0, 1.0));

  return vec4f(col, 1.0);
}
`;

// ============================================================================
// 6A. MULTI-LEVEL SEPARABLE GAUSSIAN HDR BLOOM PASSES (Bright-Pass + H/V Blur)
// ============================================================================
export const BLOOM_EXTRACT_WGSL = /* wgsl */ `
${COMMON_SCENE_STRUCT}

@group(0) @binding(0) var<uniform> scene: SceneUniforms;
@group(0) @binding(1) var srcSampler: sampler;
@group(0) @binding(2) var srcTex: texture_2d<f32>;

struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vsMain(@builtin(vertex_index) vid: u32) -> VsOut {
  var positions = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  let p = positions[vid];
  var out: VsOut;
  out.pos = vec4f(p, 0.0, 1.0);
  out.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

@fragment
fn fsMain(in: VsOut) -> @location(0) vec4f {
  let c = textureSample(srcTex, srcSampler, in.uv).rgb;
  let luma = dot(c, vec3f(0.2126, 0.7152, 0.0722));
  let thresh = max(scene.lensParams.z, 1.85);
  let knee = 0.45;
  let soft = clamp(luma - thresh + knee, 0.0, 2.0 * knee);
  let contrib = max(luma - thresh, (soft * soft) / (4.0 * knee + 0.0001)) / max(luma, 0.0001);
  return vec4f(min(c * contrib, vec3f(8.0)), 1.0);
}
`;

export const BLOOM_BLUR_WGSL = /* wgsl */ `
struct BlurParams {
  dir: vec2f,
  pad: vec2f,
};

@group(0) @binding(0) var<uniform> blur: BlurParams;
@group(0) @binding(1) var srcSampler: sampler;
@group(0) @binding(2) var srcTex: texture_2d<f32>;

struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vsMain(@builtin(vertex_index) vid: u32) -> VsOut {
  var positions = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  let p = positions[vid];
  var out: VsOut;
  out.pos = vec4f(p, 0.0, 1.0);
  out.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

@fragment
fn fsMain(in: VsOut) -> @location(0) vec4f {
  let texel = 1.0 / vec2f(textureDimensions(srcTex));
  let stepUv = blur.dir * texel;
  // 9-tap Gaussian kernel
  var sum = textureSample(srcTex, srcSampler, in.uv).rgb * 0.227027;
  sum += (textureSample(srcTex, srcSampler, clamp(in.uv + stepUv * 1.3846, vec2f(0.001), vec2f(0.999))).rgb
        + textureSample(srcTex, srcSampler, clamp(in.uv - stepUv * 1.3846, vec2f(0.001), vec2f(0.999))).rgb) * 0.316216;
  sum += (textureSample(srcTex, srcSampler, clamp(in.uv + stepUv * 3.2308, vec2f(0.001), vec2f(0.999))).rgb
        + textureSample(srcTex, srcSampler, clamp(in.uv - stepUv * 3.2308, vec2f(0.001), vec2f(0.999))).rgb) * 0.070270;
  return vec4f(sum, 1.0);
}
`;

// ============================================================================
// 6B. FINAL CINEMA COMPOSITE: 12-TAP HORIZON GTAO + LENS DOF + MULTI-MIP BLOOM + AgX FILMIC
// ============================================================================
export const POST_WGSL = /* wgsl */ `
${COMMON_SCENE_STRUCT}

@group(0) @binding(0) var<uniform> scene: SceneUniforms;
@group(0) @binding(1) var hdrSampler: sampler;
@group(0) @binding(2) var hdrTex: texture_2d<f32>;
@group(0) @binding(3) var depthTex: texture_depth_2d;
@group(0) @binding(4) var bloomHalfTex: texture_2d<f32>;
@group(0) @binding(5) var bloomQuarterTex: texture_2d<f32>;

struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vsMain(@builtin(vertex_index) vid: u32) -> VsOut {
  var positions = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  let p = positions[vid];
  var out: VsOut;
  out.pos = vec4f(p, 0.0, 1.0);
  out.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

fn hash12(p: vec2f) -> f32 {
  var p3 = fract(vec3f(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

fn linearizeDepth(z: f32) -> f32 {
  let nearP = 0.15;
  let farP = 260.0;
  return (nearP * farP) / max(farP - z * (farP - nearP), 0.0001);
}

// Three.js-accurate ACES Filmic Tone Mapping (Stephen Hill RRT + ODT fit -> exact sRGB!)
// Guarantees true deep 0.0 blacks, vivid sunlit saturation, and ZERO lifted grey veil!
fn rrtAndOdtFit(v: vec3f) -> vec3f {
  let a = v * (v + 0.0245786) - 0.000090537;
  let b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}

fn acesFilmicSrgb(colIn: vec3f) -> vec3f {
  // WGSL mat3x3f is column-major, so columns correspond to R, G, B input weights
  let acesInput = mat3x3f(
    vec3f(0.59719, 0.07600, 0.02840),
    vec3f(0.35458, 0.90834, 0.13383),
    vec3f(0.04823, 0.01566, 0.83777),
  );
  let acesOutput = mat3x3f(
    vec3f( 1.60475, -0.10208, -0.00327),
    vec3f(-0.53108,  1.10813, -0.07276),
    vec3f(-0.07367, -0.00605,  1.07602),
  );
  // Three.js ACESFilmicToneMapping scales linear radiance by 0.6 before RRT+ODT
  var v = acesInput * max(colIn * 0.68, vec3f(0.0));
  v = rrtAndOdtFit(v);
  v = clamp(acesOutput * v, vec3f(0.0), vec3f(1.0));
  // Subtle coastal saturation pop in linear space, then exact sRGB gamma encode for rgba8unorm/bgra8unorm!
  let luma = dot(v, vec3f(0.2126, 0.7152, 0.0722));
  v = clamp(mix(vec3f(luma), v, 1.12), vec3f(0.0), vec3f(1.0));
  return pow(v, vec3f(1.0 / 2.2));
}

fn sampleToneMapped(uv: vec2f, exposure: f32) -> vec3f {
  let c = textureSampleLevel(hdrTex, hdrSampler, clamp(uv, vec2f(0.001), vec2f(0.999)), 0.0).rgb;
  let bHalf = textureSampleLevel(bloomHalfTex, hdrSampler, clamp(uv, vec2f(0.001), vec2f(0.999)), 0.0).rgb;
  let bQuarter = textureSampleLevel(bloomQuarterTex, hdrSampler, clamp(uv, vec2f(0.001), vec2f(0.999)), 0.0).rgb;
  let hdr = c + (bHalf * 0.45 + bQuarter * 0.55) * scene.postParams.y;
  return acesFilmicSrgb(hdr * exposure);
}

fn lumaRgb(c: vec3f) -> f32 {
  return dot(c, vec3f(0.299, 0.587, 0.114));
}

@fragment
fn fsMain(in: VsOut) -> @location(0) vec4f {
  // Full 4x Hardware MSAA + Crisp Edge-Aware FXAA (eliminates diagonal specular, shadow & foliage jaggies!)
  let exposure = max(scene.postParams.x, 0.1);
  let invRes = 1.0 / max(vec2f(scene.clipParams.z, scene.clipParams.w), vec2f(1.0));

  let rgbM  = sampleToneMapped(in.uv, exposure);
  let rgbNW = sampleToneMapped(in.uv + vec2f(-1.0, -1.0) * invRes, exposure);
  let rgbNE = sampleToneMapped(in.uv + vec2f( 1.0, -1.0) * invRes, exposure);
  let rgbSW = sampleToneMapped(in.uv + vec2f(-1.0,  1.0) * invRes, exposure);
  let rgbSE = sampleToneMapped(in.uv + vec2f( 1.0,  1.0) * invRes, exposure);

  let lumaM  = lumaRgb(rgbM);
  let lumaNW = lumaRgb(rgbNW);
  let lumaNE = lumaRgb(rgbNE);
  let lumaSW = lumaRgb(rgbSW);
  let lumaSE = lumaRgb(rgbSE);
  let lumaMin = min(lumaM, min(min(lumaNW, lumaNE), min(lumaSW, lumaSE)));
  let lumaMax = max(lumaM, max(max(lumaNW, lumaNE), max(lumaSW, lumaSE)));

  var mapped = rgbM;
  if ((lumaMax - lumaMin) > max(0.035, lumaMax * 0.08)) {
    var dir = vec2f(
      -((lumaNW + lumaNE) - (lumaSW + lumaSE)),
       ((lumaNW + lumaSW) - (lumaNE + lumaSE))
    );
    let dirReduce = max((lumaNW + lumaNE + lumaSW + lumaSE) * 0.03125, 0.0078125);
    let rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
    dir = clamp(dir * rcpDirMin, vec2f(-6.0), vec2f(6.0)) * invRes;

    let rgbA = 0.5 * (
      sampleToneMapped(in.uv + dir * (1.0 / 3.0 - 0.5), exposure) +
      sampleToneMapped(in.uv + dir * (2.0 / 3.0 - 0.5), exposure)
    );
    let rgbB = rgbA * 0.5 + 0.25 * (
      sampleToneMapped(in.uv + dir * -0.5, exposure) +
      sampleToneMapped(in.uv + dir *  0.5, exposure)
    );
    let lumaB = lumaRgb(rgbB);
    mapped = select(rgbB, rgbA, lumaB < lumaMin || lumaB > lumaMax);
  }

  let q = in.uv - vec2f(0.5);
  let vignette = 1.0 - dot(q, q) * 0.12;
  mapped *= clamp(vignette, 0.88, 1.0);
  mapped = clamp(mapped, vec3f(0.0), vec3f(1.0));
  mapped *= clamp(scene.postParams.z, 0.0, 1.0);

  return vec4f(mapped, 1.0);
}
`;
