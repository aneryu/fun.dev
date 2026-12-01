// Zero-dependency WebGL2 (GLSL ES 3.00) Cinema Renderer Fallback for Android Chrome devices
// without WebGPU enabled. Implements the exact same visual pipeline:
//   - TEXTURE_2D_ARRAY albedo + Sobel normal maps
//   - 2,500+ alpha-tested instanced botanical leaf cards (vertexAttribDivisor + drawArraysInstanced)
//   - Directional shadow map (DEPTH_COMPONENT24 + PCF)
//   - Real-time planar mirror water reflection framebuffer
//   - 28-wave directional ocean spectrum + Voronoi caustics + ladder surf + ACES Filmic grading

import { VERTEX_STRIDE } from "./mesh.js";
import { buildLookDevTextureData } from "./textures.js";
import { LEAF_INSTANCE_FLOATS } from "./shaders.js";

function isMobileDevice() {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || "");
}

function compileShader(gl, type, source, label) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || "Unknown GLSL compile error";
    gl.deleteShader(sh);
    throw new Error(`WebGL2 shader error (${label}):\n${log}`);
  }
  return sh;
}

function linkProgram(gl, vsSrc, fsSrc, label) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc, `${label}-vs`);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc, `${label}-fs`);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) || "Unknown GLSL link error";
    gl.deleteProgram(prog);
    throw new Error(`WebGL2 link error (${label}):\n${log}`);
  }
  return prog;
}

const GLSL_SKY_HELPER = /* glsl */ `
vec3 sampleSkyEquirect(vec3 dirIn, sampler2D skyTex, float yawOffset) {
  vec3 d = normalize(dirIn);
  float phi = atan(d.z, d.x) + yawOffset;
  float u = phi / 3.14159265 + 1.0;
  float v = clamp(0.482 - asin(clamp(max(d.y, -0.02), -1.0, 1.0)) / 1.5707963 * 0.478, 0.004, 0.488);
  vec3 srgb = texture(skyTex, vec2(u, v)).rgb;
  return pow(srgb, vec3(2.2));
}
vec3 acesFilmic(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3(0.0), vec3(1.0));
}
vec3 gradeAndEncode(vec3 hdr, vec2 screenUv, float exposure, float fadeAlpha) {
  vec2 q = screenUv - vec2(0.5);
  float vig = clamp(1.0 - dot(q * vec2(0.88, 0.74), q * vec2(0.88, 0.74)) * 0.30, 0.72, 1.0);
  // Subtle natural afternoon volumetric sunbeams from upper-right sky/canopy
  vec2 uvTop = vec2(screenUv.x, 1.0 - screenUv.y);
  vec2 toPx = uvTop - vec2(0.88, 0.06);
  float rayAng = atan(toPx.y, -toPx.x);
  float rayDist = length(toPx);
  float shafts = pow(max(0.0, sin(rayAng * 9.0) * 0.5 + 0.5), 2.4) * 0.65
               + pow(max(0.0, sin(rayAng * 17.0 + 1.4) * 0.5 + 0.5), 3.0) * 0.35;
  float rayCone = smoothstep(0.05, 0.42, rayAng) * smoothstep(1.38, 0.72, rayAng) * exp(-rayDist * 1.65);
  vec3 godRays = vec3(1.05, 0.90, 0.66) * shafts * rayCone * 0.055;
  vec3 col = acesFilmic((hdr + godRays) * exposure * vig);
  vec3 scurve = col * col * (3.0 - 2.0 * col);
  col = mix(col, scurve, 0.18);
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float shW = pow(clamp(1.0 - luma, 0.0, 1.0), 2.2);
  float hiW = pow(clamp(luma, 0.0, 1.0), 2.0);
  col += vec3(-0.008, 0.002, 0.014) * shW;
  col += vec3(0.014, 0.008, -0.006) * hiW;
  col = clamp(mix(vec3(luma), col, 0.96), vec3(0.0), vec3(1.0));
  return pow(col, vec3(1.0 / 2.2)) * clamp(fadeAlpha, 0.0, 1.0);
}
`;

// Note: WebGPU clip Z is [0, 1] whereas WebGL2 clip Z is [-1, 1].
// Our mat4PerspectiveZO / mat4OrthoZO produce WebGPU [0,1] Z, so we remap gl_Position.z = z * 2.0 - w!
const GLSL_CLIP_FIX = /* glsl */ `
vec4 toGLClip(vec4 p) {
  return vec4(p.x, p.y, p.z * 2.0 - p.w, p.w);
}
`;

const SHADOW_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=4) in vec4 aMatParams;
uniform mat4 uLightViewProj;
uniform mat4 uModel;
uniform float uTime;
${GLSL_CLIP_FIX}
void main() {
  vec3 p = aPos;
  float wind = aMatParams.w;
  if (wind > 0.001) {
    p += vec3(sin(uTime * 2.2 + p.x * 1.4 + p.z * 1.1) * 0.06 * wind, 0.0, cos(uTime * 1.8 + p.y * 1.2) * 0.04 * wind);
  }
  gl_Position = toGLClip(uLightViewProj * (uModel * vec4(p, 1.0)));
}
`;

const SHADOW_FS = `#version 300 es
precision mediump float;
void main() {}
`;

const FOLIAGE_SHADOW_VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 iPosScale;
layout(location=1) in vec4 iRightDir;
layout(location=2) in vec4 iUpDir;
uniform mat4 uLightViewProj;
uniform mat4 uModel;
uniform float uTime;
out vec2 vUv;
out float vLayer;
${GLSL_CLIP_FIX}
void main() {
  vec2 corners[6] = vec2[6](
    vec2(-0.5, 0.0), vec2(0.5, 0.0), vec2(0.5, 1.0),
    vec2(-0.5, 0.0), vec2(0.5, 1.0), vec2(-0.5, 1.0)
  );
  vec2 c = corners[gl_VertexID];
  float wind = iUpDir.w;
  float flutter = sin(uTime * 2.8 + iPosScale.x * 2.7 + iPosScale.z * 2.3 + float(gl_InstanceID) * 0.13) * 0.055 * wind * c.y;
  vec3 localP = iPosScale.xyz + iRightDir.xyz * (c.x * iPosScale.w + flutter) + iUpDir.xyz * (c.y * iPosScale.w);
  gl_Position = toGLClip(uLightViewProj * (uModel * vec4(localP, 1.0)));
  vUv = vec2(c.x + 0.5, 1.0 - c.y);
  vLayer = iRightDir.w;
}
`;

const FOLIAGE_SHADOW_FS = `#version 300 es
precision mediump float;
precision highp sampler2DArray;
uniform sampler2DArray uFoliageTex;
in vec2 vUv;
in float vLayer;
void main() {
  float a = texture(uFoliageTex, vec3(vUv, floor(vLayer + 0.5))).a;
  if (a < 0.42) discard;
}
`;

const SKY_VS = `#version 300 es
precision highp float;
out vec2 vNdc;
void main() {
  vec2 pos[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
  vNdc = pos[gl_VertexID];
  gl_Position = vec4(vNdc, 0.9999, 1.0);
}
`;

const SKY_FS = `#version 300 es
precision highp float;
uniform mat4 uInvViewProj;
uniform vec4 uCamPos;
uniform vec4 uSunDir;
uniform vec4 uSunColor;
uniform vec4 uSkyZenith;
uniform vec4 uSkyHorizon;
uniform vec4 uPostParams;
uniform int uLinearOutput;
uniform sampler2D uSkyTex;
in vec2 vNdc;
out vec4 outColor;
${GLSL_SKY_HELPER}
float skyHash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float skyNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(skyHash21(i + vec2(0.0, 0.0)), skyHash21(i + vec2(1.0, 0.0)), u.x),
    mix(skyHash21(i + vec2(0.0, 1.0)), skyHash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float cloudFbm(vec2 pIn) {
  vec2 p = pIn;
  float sum = 0.0;
  float amp = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    sum += skyNoise(p) * amp;
    p = rot * p * 2.06 + vec2(13.7, 7.3);
    amp *= 0.50;
  }
  return sum;
}
float cloudDensity(float az, float el, float t) {
  float a = az - t * 0.0055;
  float sa = sin(a);
  float ca = cos(a);
  float nBig = cloudFbm(vec2(sa * 2.6 + ca * 1.8, el * 5.2 + ca * 1.2));
  float nFine = cloudFbm(vec2(sa * 6.8 - ca * 4.2 + 3.1, el * 13.5 + sa * 2.4 - 1.7));
  float hero = 0.0;
  hero = max(hero, 1.0 - length(vec2((a + 0.14) * 3.1, (el - 0.15) * 2.9)));
  hero = max(hero, 0.94 - length(vec2((a + 0.04) * 4.2, (el - 0.30) * 3.3)));
  hero = max(hero, 0.88 - length(vec2((a + 0.25) * 4.4, (el - 0.23) * 3.8)));
  hero = max(hero, 0.85 - length(vec2((a - 0.11) * 4.6, (el - 0.20) * 4.0)));
  hero = max(hero, 0.82 - length(vec2((a + 0.44) * 3.6, (el - 0.09) * 4.8)));
  hero = max(hero, 0.80 - length(vec2((a - 0.34) * 3.5, (el - 0.10) * 4.6)));
  float lowShelf = (0.34 - abs(el - 0.065) * 4.2) + (nBig - 0.48) * 0.62;
  float carvedHero = hero + (nBig - 0.46) * 0.56 + (nFine - 0.50) * 0.24;
  float combined = max(carvedHero, lowShelf * 0.82);
  return smoothstep(0.16, 0.56, combined) * smoothstep(0.010, 0.075, el);
}
void main() {
  vec4 farWorld = uInvViewProj * vec4(vNdc, 1.0, 1.0);
  vec3 rd = normalize(farWorld.xyz / farWorld.w - uCamPos.xyz);
  vec3 sunDir = normalize(uSunDir.xyz);
  float t = uCamPos.w;
  float dusk = clamp(uSunColor.w, 0.0, 1.0);
  float el = max(rd.y, 0.0);
  float az = atan(rd.x, -rd.z);

  vec3 zenithCol = uSkyZenith.rgb;
  vec3 horizCol = uSkyHorizon.rgb;
  vec3 midSkyCol = mix(horizCol, zenithCol, 0.50) * mix(vec3(1.0), vec3(0.92, 0.88, 1.08), dusk);
  vec3 sky = mix(horizCol, midSkyCol, smoothstep(0.0, 0.28, el));
  sky = mix(sky, zenithCol, smoothstep(0.22, 0.78, el));

  float cirrus = smoothstep(0.55, 0.84, cloudFbm(vec2(sin(az) * 4.2 + cos(az) * 2.4 - t * 0.008, el * 20.0 + cos(az) * 1.5))) * smoothstep(0.22, 0.42, el) * smoothstep(0.78, 0.44, el);
  vec3 cirrusCol = mix(vec3(1.02, 1.01, 0.98), vec3(1.18, 0.62, 0.36), smoothstep(0.15, 0.65, dusk)) * mix(1.0, 0.42, smoothstep(0.62, 1.0, dusk));
  sky = mix(sky, cirrusCol, cirrus * 0.28);

  if (dusk > 0.32 && el > 0.03) {
    float azStar = atan(rd.z, rd.x);
    float nightVis = smoothstep(0.32, 0.85, dusk) * smoothstep(0.03, 0.24, el);
    float mwCoord = el * 1.45 - sin(az) * 0.48 - 0.12;
    float mwBand = exp(-mwCoord * mwCoord * 14.0) * (0.45 + 0.55 * cloudFbm(vec2(sin(az) * 3.2 + cos(az) * 2.1, el * 6.5)));
    sky += vec3(0.045, 0.085, 0.185) * mwBand * nightVis * 0.85;

    vec2 starGrid = floor(vec2(azStar * 72.0, el * 72.0));
    float sHash = skyHash21(starGrid);
    if (sHash > 0.968) {
      vec2 sFrac = fract(vec2(azStar * 72.0, el * 72.0)) - vec2(0.5);
      float twinkle = 0.58 + 0.42 * sin(t * 3.4 + sHash * 52.0);
      float starGlow = smoothstep(0.20, 0.02, length(sFrac)) * nightVis;
      vec3 starTint = mix(vec3(0.84, 0.94, 1.0), vec3(1.0, 0.95, 0.84), fract(sHash * 19.3));
      sky += starTint * starGlow * twinkle * 1.65;
    }
    vec2 starGrid2 = floor(vec2(azStar * 145.0 + 13.0, el * 145.0 + 7.0));
    float sHash2 = skyHash21(starGrid2);
    if (sHash2 > 0.976) {
      vec2 sFrac2 = fract(vec2(azStar * 145.0 + 13.0, el * 145.0 + 7.0)) - vec2(0.5);
      float twinkle2 = 0.65 + 0.35 * sin(t * 4.2 + sHash2 * 67.0);
      float starGlow2 = smoothstep(0.22, 0.03, length(sFrac2)) * nightVis;
      sky += vec3(0.78, 0.88, 1.0) * starGlow2 * twinkle2 * 0.78;
    }
  }

  float dHere = cloudDensity(az, el, t);
  if (dHere > 0.005) {
    float dSun = cloudDensity(az + 0.044, el + 0.038, t);
    float dDeep = cloudDensity(az + 0.090, el + 0.080, t);
    float sunRim = clamp((dHere - dSun) * 2.1 + 0.44, 0.0, 1.0);
    float topLight = smoothstep(0.05, 0.38, el) * 0.52 + clamp(1.0 - dDeep * 0.76, 0.0, 1.0) * 0.48;
    float lit = clamp(sunRim * 0.62 + topLight * 0.48, 0.0, 1.0);
    vec3 cloudShadow = mix(mix(vec3(0.26, 0.34, 0.46), vec3(0.24, 0.20, 0.34), smoothstep(0.0, 0.55, dusk)), vec3(0.045, 0.068, 0.145), smoothstep(0.50, 1.0, dusk));
    vec3 cloudMid = mix(mix(vec3(0.86, 0.88, 0.90), vec3(0.95, 0.64, 0.46), smoothstep(0.0, 0.55, dusk)), vec3(0.14, 0.17, 0.29), smoothstep(0.50, 1.0, dusk));
    vec3 cloudSun = mix(mix(vec3(1.24, 1.20, 1.13), vec3(1.55, 0.92, 0.48), smoothstep(0.0, 0.55, dusk)), vec3(0.58, 0.34, 0.28), smoothstep(0.50, 1.0, dusk));
    vec3 cCol = mix(cloudShadow, cloudMid, smoothstep(0.20, 0.62, lit));
    cCol = mix(cCol, cloudSun, smoothstep(0.56, 0.96, lit));
    cCol = mix(horizCol * 0.96, cCol, smoothstep(0.015, 0.13, el));
    sky = mix(sky, cCol, dHere * 0.92);
  }

  float sunAlign = max(dot(rd, sunDir), 0.0);
  float horizWarm = exp(-abs(rd.y) * mix(8.0, 5.2, dusk)) * (0.14 + 0.42 * pow(sunAlign, 2.0));
  float sunDisc = pow(sunAlign, 22.0) * 0.30 + pow(sunAlign, 180.0) * mix(1.15, 0.35, smoothstep(0.65, 1.0, dusk));
  sky += uSunColor.rgb * (horizWarm + sunDisc);
  vec3 hdr = sky;
  if (uLinearOutput == 1) {
    outColor = vec4(pow(clamp(acesFilmic(hdr * uPostParams.x), vec3(0.0), vec3(1.0)), vec3(1.0 / 2.2)), 1.0);
  } else {
    outColor = vec4(gradeAndEncode(hdr, vNdc * 0.5 + 0.5, uPostParams.x, uPostParams.z), 1.0);
  }
}
`;

const MESH_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec2 aUv;
layout(location=3) in vec4 aColor;
layout(location=4) in vec4 aMatParams;
uniform mat4 uViewProj;
uniform mat4 uLightViewProj;
uniform mat4 uModel;
uniform float uTime;
out vec3 vWorldPos;
out vec3 vWorldNormal;
out vec2 vUv;
out vec4 vColor;
out vec4 vMatParams;
out vec4 vShadowClip;
${GLSL_CLIP_FIX}
void main() {
  vec3 p = aPos;
  float wind = aMatParams.w;
  if (wind > 0.001) {
    p += vec3(sin(uTime * 2.2 + p.x * 1.4 + p.z * 1.1) * 0.06 * wind, 0.0, cos(uTime * 1.8 + p.y * 1.2) * 0.04 * wind);
  }
  vec4 wp = uModel * vec4(p, 1.0);
  gl_Position = toGLClip(uViewProj * wp);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize((uModel * vec4(aNormal, 0.0)).xyz);
  vUv = aUv;
  vColor = aColor;
  vMatParams = aMatParams;
  vShadowClip = uLightViewProj * wp;
}
`;

const MESH_FS = `#version 300 es
precision highp float;
precision highp sampler2DArray;
precision highp sampler2DShadow;
uniform vec4 uCamPos;
uniform vec4 uSunDir;
uniform vec4 uSunColor;
uniform vec4 uSkyZenith;
uniform vec4 uSkyHorizon;
uniform vec4 uWaterShallow;
uniform vec4 uLanternPos0;
uniform vec4 uLanternPos1;
uniform vec4 uBioGlow2;
uniform vec4 uClipParams;
uniform vec4 uPostParams;
uniform vec4 uTint;
uniform float uShadowTexel;
uniform int uLinearOutput;
uniform sampler2DArray uAlbedoTex;
uniform sampler2DArray uNormalTex;
uniform sampler2DShadow uShadowTex;
uniform sampler2D uSkyTex;
in vec3 vWorldPos;
in vec3 vWorldNormal;
in vec2 vUv;
in vec4 vColor;
in vec4 vMatParams;
in vec4 vShadowClip;
out vec4 outColor;
${GLSL_SKY_HELPER}
vec3 perturbNormal(vec3 n, vec3 wp, vec2 uv, vec3 mapN) {
  vec3 dp1 = dFdx(wp);
  vec3 dp2 = dFdy(wp);
  vec2 duv1 = dFdx(uv);
  vec2 duv2 = dFdy(uv);
  vec3 dp2perp = cross(dp2, n);
  vec3 dp1perp = cross(n, dp1);
  vec3 t = dp2perp * duv1.x + dp1perp * duv2.x;
  vec3 b = dp2perp * duv1.y + dp1perp * duv2.y;
  float maxLen = max(dot(t, t), dot(b, b));
  if (maxLen < 1e-8) return n;
  float invMax = inversesqrt(maxLen);
  mat3 tbn = mat3(t * invMax, b * invMax, n);
  return normalize(tbn * mapN);
}
float sampleShadow(vec4 sc, float ndl) {
  vec3 proj = sc.xyz / sc.w;
  vec2 uv = proj.xy * 0.5 + 0.5;
  float depth = proj.z;
  if (uv.x <= 0.01 || uv.x >= 0.99 || uv.y <= 0.01 || uv.y >= 0.99 || depth <= 0.0 || depth >= 1.0) return 1.0;
  float bias = max(0.0020 * (1.0 - ndl), 0.0007);
  float sum = 0.0;
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      sum += texture(uShadowTex, vec3(clamp(uv + vec2(float(dx), float(dy)) * uShadowTexel * 1.4, vec2(0.001), vec2(0.999)), clamp(depth - bias, 0.0, 1.0)));
    }
  }
  return sum / 9.0;
}
void main() {
  if (uClipParams.x > 0.5 && vWorldPos.y < uClipParams.y) discard;
  float layer = floor(vMatParams.x + 0.5);
  bool isFace = layer > 7.5;
  vec3 texRgb = texture(uAlbedoTex, vec3(vUv, layer)).rgb;
  vec3 normSample = texture(uNormalTex, vec3(vUv, layer)).xyz * 2.0 - 1.0;
  vec3 baseN = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
  vec3 n = isFace ? baseN : perturbNormal(baseN, vWorldPos, vUv, vec3(normSample.xy * 0.62, normSample.z));

  vec3 albedo = pow(texRgb, vec3(2.2)) * pow(clamp(vColor.rgb * uTint.rgb, vec3(0.0), vec3(2.0)), vec3(2.2));
  float bakedAO = clamp(vColor.a, 0.15, 1.0);
  vec3 v = normalize(uCamPos.xyz - vWorldPos);
  vec3 sunDir = normalize(uSunDir.xyz);
  float sunIntensity = uSunDir.w;
  float rough = clamp(vMatParams.y, 0.08, 0.96);
  float emissive = vMatParams.z + uTint.w;

  float ndl = max(dot(n, sunDir), 0.0);
  float shadow = sampleShadow(vShadowClip, ndl);
  float faceNdl = clamp((dot(n, sunDir) + 0.34) / 1.34, 0.0, 1.0);
  vec3 direct = uSunColor.rgb * sunIntensity * (isFace ? faceNdl * mix(0.62, 1.0, shadow) : ndl * shadow);
  vec3 skinGlow = isFace ? vec3(0.24, 0.11, 0.07) * (1.0 - ndl) * 0.55 : vec3(0.0);
  vec3 clothTrans = vec3(0.0);
  if (layer > 6.5 && layer < 7.5) {
    float backSun = pow(clamp(dot(-v, sunDir), 0.0, 1.0), 2.0) * 0.45 + clamp(dot(-n, sunDir), 0.0, 1.0) * 0.35;
    clothTrans = vec3(1.10, 0.82, 0.46) * backSun * sunIntensity * 0.36;
  }
  vec3 lampLight = vec3(0.0);
  if (uLanternPos0.w > 0.001) {
    vec3 toL = uLanternPos0.xyz - vWorldPos;
    float dL = length(toL);
    float attL = uLanternPos0.w / (1.0 + 1.65 * dL * dL);
    lampLight += vec3(1.0, 0.46, 0.12) * attL * (0.18 + 0.82 * max(dot(n, toL / max(dL, 0.001)), 0.0));
  }
  if (uLanternPos1.w > 0.001) {
    vec3 toL2 = uLanternPos1.xyz - vWorldPos;
    float dL2 = length(toL2);
    float attL2 = uLanternPos1.w / (1.0 + 1.35 * dL2 * dL2);
    lampLight += vec3(1.0, 0.52, 0.16) * attL2 * (0.20 + 0.80 * max(dot(n, toL2 / max(dL2, 0.001)), 0.0));
  }
  float dusk = clamp(uSunColor.w, 0.0, 1.0);
  vec3 skyGradAmb = mix(uSkyHorizon.rgb, uSkyZenith.rgb, clamp(n.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 seaBounce = uWaterShallow.rgb * (0.20 * clamp(-n.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 ambient = (skyGradAmb * mix(0.28, 0.11, dusk) + seaBounce + vec3(0.024, 0.035, 0.056) * mix(1.0, 0.16, dusk) + skinGlow) * bakedAO;

  float wetMask = 1.0 - smoothstep(-0.04, 0.42, vWorldPos.y);
  bool isMetal = (layer > 5.5 && layer < 6.5) || (layer > 3.5 && layer < 4.5);
  bool isCloth = (layer > 6.5 && layer < 7.5) || (layer > 2.5 && layer < 3.5) || isFace;
  float effRough = clamp(mix(rough, 0.15, wetMask * 0.72), 0.09, 0.96);
  float a2 = effRough * effRough * effRough * effRough;
  vec3 h = normalize(sunDir + v);
  float ndh = max(dot(n, h), 0.0);
  float ndv = max(dot(n, v), 0.001);
  float denom = ndh * ndh * (a2 - 1.0) + 1.0;
  float ggxD = a2 / max(3.14159265 * denom * denom, 0.0005);
  float f0 = isMetal ? 0.32 : (isCloth ? 0.02 : 0.045);
  float f0Wet = mix(f0, 0.08, wetMask * 0.65);
  float fSchlick = f0Wet + (1.0 - f0Wet) * pow(1.0 - max(dot(h, v), 0.0), 5.0);
  float ggxSpec = clamp(ggxD * fSchlick * 0.28, 0.0, 6.0) * ndl * shadow * sunIntensity;

  float fresnel = pow(1.0 - ndv, 4.5);
  vec3 reflSky = sampleSkyEquirect(reflect(-v, n), uSkyTex, uSkyZenith.w);
  vec3 iblSpec = reflSky * (f0Wet + (1.0 - f0Wet) * fresnel) * (1.0 - effRough * 0.85) * (isMetal ? 1.15 : 0.55) * mix(1.0, 0.10, dusk);

  float rim = pow(1.0 - ndv, 3.6) * clamp(dot(n, sunDir) * 0.5 + 0.5, 0.0, 1.0) * shadow * (isFace ? 0.06 : 0.16);
  vec3 rimCol = uSunColor.rgb * rim * sunIntensity * 0.32;
  float globalBioMesh = clamp(uBioGlow2.x, 0.0, 2.0);
  float bioUnder = clamp(-n.y * 0.65 + 0.45, 0.0, 1.0) * (0.28 + 0.72 * pow(1.0 - ndv, 2.2)) * exp(-max(0.0, vWorldPos.y) * 0.14);
  vec3 bioRimCol = vec3(0.05, 0.84, 1.05) * bioUnder * globalBioMesh * 0.48;

  vec3 finalAlbedo = albedo * mix(1.0, 0.50, wetMask);
  vec3 col = finalAlbedo * (ambient + direct + clothTrans + lampLight) + uSunColor.rgb * ggxSpec + iblSpec + rimCol + bioRimCol;
  if (emissive > 0.001) col += albedo * emissive * 2.5;

  if (vWorldPos.y < 0.04) {
    float subDepth = max(0.0, 0.04 - vWorldPos.y);
    float tNow = uCamPos.w;
    float cWave = sin(vWorldPos.x * 4.5 + tNow * 2.4) * cos(vWorldPos.z * 4.2 - tNow * 1.9);
    float cWave2 = sin(vWorldPos.x * 7.8 - vWorldPos.z * 6.5 + tNow * 3.1);
    float subCaustic = pow(max(0.0, cWave * 0.5 + cWave2 * 0.5), 2.2) * exp(-subDepth * 0.65) * max(n.y, 0.0);
    col += vec3(0.32, 0.86, 0.80) * subCaustic * 1.15;
    vec3 absorb = exp(-subDepth * vec3(0.45, 0.12, 0.08));
    col = mix(vec3(0.008, 0.095, 0.145), col * absorb, clamp(exp(-subDepth * 0.24), 0.20, 1.0));
  }

  float dist = length(uCamPos.xyz - vWorldPos);
  float fog = 1.0 - exp(-dist * uSkyHorizon.w);
  col = mix(col, uSkyHorizon.rgb, clamp(fog, 0.0, 0.82));

  vec2 screenUv = gl_FragCoord.xy / uClipParams.zw;
  if (uLinearOutput == 1) {
    outColor = vec4(pow(clamp(acesFilmic(col * uPostParams.x), vec3(0.0), vec3(1.0)), vec3(1.0 / 2.2)), 1.0);
  } else {
    outColor = vec4(gradeAndEncode(col, screenUv, uPostParams.x, uPostParams.z), 1.0);
  }
}
`;

const FOLIAGE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 iPosScale;
layout(location=1) in vec4 iRightDir;
layout(location=2) in vec4 iUpDir;
layout(location=3) in vec4 iCrownTint;
uniform mat4 uViewProj;
uniform mat4 uLightViewProj;
uniform mat4 uModel;
uniform float uTime;
out vec3 vWorldPos;
out vec2 vUv;
out vec3 vCrownNormal;
out vec4 vShadowClip;
out vec2 vLeafMeta;
${GLSL_CLIP_FIX}
void main() {
  vec2 corners[6] = vec2[6](
    vec2(-0.5, 0.0), vec2(0.5, 0.0), vec2(0.5, 1.0),
    vec2(-0.5, 0.0), vec2(0.5, 1.0), vec2(-0.5, 1.0)
  );
  vec2 c = corners[gl_VertexID];
  float wind = iUpDir.w;
  float gust = sin(uTime * 2.6 + iPosScale.x * 2.2 + iPosScale.z * 1.9 + float(gl_InstanceID) * 0.17);
  float sway = gust * 0.065 * wind * c.y;
  float lift = cos(uTime * 2.1 + float(gl_InstanceID) * 0.31) * 0.025 * wind * c.y;
  vec3 localP = iPosScale.xyz + iRightDir.xyz * (c.x * iPosScale.w + sway) + iUpDir.xyz * (c.y * iPosScale.w + lift);
  vec4 wp = uModel * vec4(localP, 1.0);
  gl_Position = toGLClip(uViewProj * wp);
  vWorldPos = wp.xyz;
  vUv = vec2(c.x + 0.5, 1.0 - c.y);
  vCrownNormal = normalize((uModel * vec4(iCrownTint.xyz, 0.0)).xyz);
  vShadowClip = uLightViewProj * wp;
  vLeafMeta = vec2(iRightDir.w, iCrownTint.w);
}
`;

const FOLIAGE_FS = `#version 300 es
precision highp float;
precision highp sampler2DArray;
precision highp sampler2DShadow;
uniform vec4 uCamPos;
uniform vec4 uSunDir;
uniform vec4 uSunColor;
uniform vec4 uSkyZenith;
uniform vec4 uSkyHorizon;
uniform vec4 uLanternPos1;
uniform vec4 uClipParams;
uniform vec4 uPostParams;
uniform int uLinearOutput;
uniform sampler2DArray uFoliageTex;
uniform sampler2DShadow uShadowTex;
uniform sampler2D uSkyTex;
in vec3 vWorldPos;
in vec2 vUv;
in vec3 vCrownNormal;
in vec4 vShadowClip;
in vec2 vLeafMeta;
out vec4 outColor;
${GLSL_SKY_HELPER}
void main() {
  if (uClipParams.x > 0.5 && vWorldPos.y < uClipParams.y) discard;
  vec4 tex = texture(uFoliageTex, vec3(vUv, floor(vLeafMeta.x + 0.5)));
  if (tex.a < 0.42) discard;

  vec3 albedo = pow(tex.rgb, vec3(2.2));
  float shift = vLeafMeta.y;
  albedo *= vec3(1.0 + shift * 0.16, 1.0 + shift * 0.08, 1.0 - shift * 0.12);

  vec3 n = normalize(vCrownNormal);
  vec3 v = normalize(uCamPos.xyz - vWorldPos);
  vec3 sunDir = normalize(uSunDir.xyz);
  float sunIntensity = uSunDir.w;

  vec3 proj = vShadowClip.xyz / vShadowClip.w;
  vec2 suv = proj.xy * 0.5 + 0.5;
  float shadow = 1.0;
  if (suv.x > 0.01 && suv.x < 0.99 && suv.y > 0.01 && suv.y < 0.99 && proj.z > 0.0 && proj.z < 1.0) {
    float rawSh = texture(uShadowTex, vec3(clamp(suv, vec2(0.001), vec2(0.999)), clamp(proj.z - 0.003, 0.0, 1.0)));
    shadow = mix(0.32, 1.0, rawSh);
  }

  float ndl = clamp((dot(n, sunDir) + 0.18) / 1.18, 0.0, 1.0);
  float topBias = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
  float backlit = pow(clamp(dot(-v, sunDir), 0.0, 1.0), 2.5) * 0.36 + topBias * 0.10;
  vec3 transCol = vec3(0.54, 0.66, 0.18) * backlit * sunIntensity * shadow;
  float dusk = clamp(uSunColor.w, 0.0, 1.0);
  vec3 skyAmb = mix(uSkyHorizon.rgb, uSkyZenith.rgb, topBias) * mix(0.28, 0.10, dusk);
  float canopyAO = clamp(0.18 + 0.82 * topBias, 0.16, 1.0);
  vec3 leafLamp = vec3(0.0);
  if (uLanternPos1.w > 0.01) {
    vec3 toL = uLanternPos1.xyz - vWorldPos;
    float dL = length(toL);
    leafLamp = vec3(1.0, 0.56, 0.20) * (uLanternPos1.w / (1.0 + 0.65 * dL * dL)) * 0.32;
  }
  vec3 col = albedo * (skyAmb * canopyAO + vec3(0.020, 0.036, 0.044) * canopyAO * mix(1.0, 0.22, dusk) + uSunColor.rgb * sunIntensity * ndl * shadow + transCol + leafLamp);

  float dist = length(uCamPos.xyz - vWorldPos);
  col = mix(col, uSkyHorizon.rgb, clamp(1.0 - exp(-dist * uSkyHorizon.w), 0.0, 0.78));

  vec2 screenUv = gl_FragCoord.xy / uClipParams.zw;
  if (uLinearOutput == 1) {
    outColor = vec4(pow(clamp(acesFilmic(col * uPostParams.x), vec3(0.0), vec3(1.0)), vec3(1.0 / 2.2)), 1.0);
  } else {
    outColor = vec4(gradeAndEncode(col, screenUv, uPostParams.x, uPostParams.z), 1.0);
  }
}
`;

const WATER_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aGridPos;
uniform mat4 uViewProj;
uniform mat4 uLightViewProj;
uniform float uTime;
out vec3 vWorldPos;
out vec3 vWorldNormal;
out float vWaveCrest;
out vec4 vShadowClip;
${GLSL_CLIP_FIX}
float oceanSwell(float x, float z, float t) {
  float y = 0.0;
  y += sin(x * 0.42 + z * 0.28 + t * 1.15) * 0.14;
  y += sin(x * -0.26 + z * 0.58 + t * 1.48 + 1.3) * 0.095;
  y += sin(x * 0.88 - z * 0.64 + t * 1.95 + 2.7) * 0.045;
  y += sin(x * 1.55 + z * 1.25 - t * 2.35 + 0.5) * 0.022;
  return y;
}
void main() {
  float ax = abs(aGridPos.x);
  float az = abs(aGridPos.y);
  float wx = sign(aGridPos.x) * (ax * 15.0 + pow(ax, 3.3) * 145.0);
  float wz = sign(aGridPos.y) * (az * 15.0 + pow(az, 3.3) * 145.0);
  float h = oceanSwell(wx, wz, uTime);
  float eps = 0.16;
  float hx = oceanSwell(wx + eps, wz, uTime);
  float hz = oceanSwell(wx, wz + eps, uTime);
  vec3 wp = vec3(wx, h, wz);
  gl_Position = toGLClip(uViewProj * vec4(wp, 1.0));
  vWorldPos = wp;
  vWorldNormal = normalize(vec3(h - hx, eps, h - hz));
  vWaveCrest = clamp((h + 0.20) / 0.40, 0.0, 1.0);
  vShadowClip = uLightViewProj * vec4(wp, 1.0);
}
`;

const WATER_FS = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
uniform vec4 uCamPos;
uniform vec4 uSunDir;
uniform vec4 uSunColor;
uniform vec4 uSkyZenith;
uniform vec4 uSkyHorizon;
uniform vec4 uWaterShallow;
uniform vec4 uWaterDeep;
uniform vec4 uClipParams;
uniform vec4 uSplash1;
uniform vec4 uSplash2;
uniform vec4 uBioGlow1;
uniform vec4 uBioGlow2;
uniform vec4 uLanternPos0;
uniform vec4 uLanternPos1;
uniform vec4 uRaftCenter;
uniform vec4 uPostParams;
uniform sampler2DShadow uShadowTex;
uniform sampler2D uSkyTex;
uniform sampler2D uReflTex;
uniform sampler2D uWaveTex;
in vec3 vWorldPos;
in vec3 vWorldNormal;
in float vWaveCrest;
in vec4 vShadowClip;
out vec4 outColor;
${GLSL_SKY_HELPER}
vec2 hash22(vec2 pIn) {
  vec2 p = vec2(dot(pIn, vec2(127.1, 311.7)), dot(pIn, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}
float caustics(vec2 uv, float t) {
  vec2 i = floor(uv);
  vec2 f = fract(uv);
  float md = 8.0;
  float md2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = hash22(i + g);
      vec2 r = g + (0.5 + 0.42 * sin(t * 1.45 + o * 6.2831)) - f;
      float d = dot(r, r);
      if (d < md) { md2 = md; md = d; }
      else if (d < md2) { md2 = d; }
    }
  }
  return smoothstep(0.18, 0.02, sqrt(md2) - sqrt(md));
}
void main() {
  float t = uCamPos.w;
  vec3 sunDir = normalize(uSunDir.xyz);
  float sunIntensity = uSunDir.w;
  vec3 wp = vWorldPos;
  vec3 v = normalize(uCamPos.xyz - wp);
  float dist = length(uCamPos.xyz - wp);

  vec4 wA = texture(uWaveTex, wp.xz * 0.085 + vec2(t * 0.036, t * 0.020));
  vec4 wB = texture(uWaveTex, vec2(wp.x * 0.175 - wp.z * 0.080, wp.x * 0.080 + wp.z * 0.175) + vec2(-t * 0.028, t * 0.044));
  vec4 wC = texture(uWaveTex, wp.xz * 0.42 + vec2(t * 0.065, -t * 0.052));
  float slopeX = (wA.g - 0.5) * 0.64 + (wB.g - 0.5) * 0.42 + (wC.g - 0.5) * 0.22;
  float slopeZ = (wA.b - 0.5) * 0.64 + (wB.b - 0.5) * 0.42 + (wC.b - 0.5) * 0.22;
  vec3 n = normalize(vWorldNormal + vec3(slopeX, 0.0, slopeZ));
  float crest = clamp(vWaveCrest * 0.50 + (wA.r + wB.r) * 0.36 + wC.r * 0.10, 0.0, 1.0);

  float distRaft = length(wp.xz - uRaftCenter.xz);
  float nearRaft = exp(-distRaft * 0.088);
  float goboWave = sin(wp.x * 0.085 + wp.z * 0.062 - t * 0.08) * cos(wp.x * 0.055 - wp.z * 0.095 + t * 0.05);
  float farCloudShade = smoothstep(-0.35, 0.45, goboWave);
  float spotlightPool = smoothstep(26.0, 6.5, distRaft);
  float cloudGobo = mix(mix(0.46, 0.94, farCloudShade), 1.06, spotlightPool);

  vec3 waterCol = mix(uWaterDeep.rgb, uWaterShallow.rgb, clamp(nearRaft * 0.90 + crest * 0.18, 0.0, 1.0));
  waterCol *= clamp(dot(n, sunDir) * 0.72 + 0.42, 0.34, 1.28) * cloudGobo;
  waterCol += vec3(0.03, 0.42, 0.40) * pow(clamp(dot(v, -sunDir + n * 0.6), 0.0, 1.0), 2.4) * crest * cloudGobo * 0.82;

  vec2 cWarp = vec2(slopeX, slopeZ) * 0.55;
  float c1 = caustics(wp.xz * 1.15 + cWarp + vec2(t * 0.14, -t * 0.09), t);
  float c2 = caustics(wp.xz * 1.85 - cWarp * 0.7 - vec2(t * 0.11, t * 0.17), t * 1.2);
  float causticNet = clamp((c1 * 0.55 + c2 * 0.45) * 0.62, 0.0, 1.0);
  float causticFade = exp(-dist * 0.085) * (0.14 + 0.86 * nearRaft) * uWaterShallow.w;

  vec3 proj = vShadowClip.xyz / vShadowClip.w;
  vec2 suv = proj.xy * 0.5 + 0.5;
  float waterShadow = 1.0;
  if (suv.x > 0.01 && suv.x < 0.99 && suv.y > 0.01 && suv.y < 0.99 && proj.z > 0.0 && proj.z < 1.0) {
    waterShadow = texture(uShadowTex, vec3(clamp(suv, vec2(0.001), vec2(0.999)), clamp(proj.z - 0.0022, 0.0, 1.0)));
  }

  waterCol += vec3(0.14, 0.48, 0.44) * causticNet * causticFade * (0.25 + 0.75 * waterShadow);
  waterCol *= mix(0.46, 1.0, waterShadow);

  vec2 screenUv = gl_FragCoord.xy / uClipParams.zw;
  vec2 reflUv = clamp(vec2(screenUv.x, 1.0 - screenUv.y) + vec2(n.x * 0.058, n.z * 0.044), vec2(0.004), vec2(0.996));
  vec3 planarRefl = pow(texture(uReflTex, reflUv).rgb, vec3(2.2));
  vec3 reflDir = reflect(-v, n);
  vec3 skyRefl = mix(uSkyHorizon.rgb, uSkyZenith.rgb, smoothstep(0.0, 0.55, max(reflDir.y, 0.0)));
  vec3 combinedRefl = mix(skyRefl * (0.58 + 0.34 * cloudGobo), planarRefl * 0.66, clamp(0.18 + nearRaft * 0.52, 0.0, 0.66));

  float ndv = max(dot(n, v), 0.0);
  float fresnel = clamp(0.04 + 0.56 * pow(1.0 - ndv, 4.0) + nearRaft * 0.08, 0.0, 0.66);
  vec3 col = mix(waterCol, combinedRefl, fresnel);

  vec3 h = normalize(sunDir + v);
  col += uSunColor.rgb * (pow(max(dot(n, h), 0.0), 280.0) * 3.2 + pow(max(dot(n, h), 0.0), 32.0) * 0.24) * sunIntensity * waterShadow * cloudGobo;
  if (uLanternPos0.w > 0.5) {
    vec3 lDir0 = normalize(uLanternPos0.xyz - wp);
    vec3 h0 = normalize(lDir0 + v);
    float d0 = length(uLanternPos0.xyz - wp);
    col += vec3(1.0, 0.60, 0.22) * pow(max(dot(n, h0), 0.0), 64.0) * (uLanternPos0.w / (1.0 + 0.08 * d0 * d0)) * 0.65;
  }
  if (uLanternPos1.w > 0.5) {
    vec3 lDir1 = normalize(uLanternPos1.xyz - wp);
    vec3 h1 = normalize(lDir1 + v);
    float d1 = length(uLanternPos1.xyz - wp);
    col += vec3(1.0, 0.66, 0.28) * pow(max(dot(n, h1), 0.0), 48.0) * (uLanternPos1.w / (1.0 + 0.06 * d1 * d1)) * 0.72;
  }

  float foamTex = wA.a * 0.58 + wB.a * 0.42;
  float lacyMask = smoothstep(0.42, 0.74, foamTex);
  vec2 relMain = abs(wp.xz - vec2(-0.35, -0.25)) - vec2(2.75, 2.05);
  float mainDist = length(max(relMain, vec2(0.0))) + min(max(relMain.x, relMain.y), 0.0);
  vec2 relPier = abs(wp.xz - vec2(1.55, 2.65)) - vec2(0.68, 1.50);
  float pierDist = length(max(relPier, vec2(0.0))) + min(max(relPier.x, relPier.y), 0.0);
  float hullDist = min(mainDist, pierDist);
  float hullFoam = smoothstep(0.28, 0.02, abs(hullDist + (foamTex - 0.5) * 0.24)) * smoothstep(-0.18, 0.04, hullDist) * (0.38 + 0.62 * lacyMask);

  float bobberFoam = 0.0;
  if (uSplash1.w > 0.01) {
    float bd = length(wp.xz - uSplash1.xy);
    float rPhase = fract(t * 0.55);
    float ring = exp(-pow((bd - rPhase * 1.15) * 14.0, 2.0)) * (1.0 - rPhase);
    float rPhase2 = fract(t * 0.55 + 0.5);
    float ring2 = exp(-pow((bd - rPhase2 * 1.15) * 14.0, 2.0)) * (1.0 - rPhase2);
    bobberFoam = clamp((ring + ring2) * 0.42 * uSplash1.w, 0.0, 1.0);
  }
  float fishSplashFoam = 0.0;
  if (uSplash2.w > 0.01) {
    float fd = length(wp.xz - uSplash2.xy);
    float fp = fract(uSplash2.z);
    float fRing1 = exp(-pow((fd - fp * 1.45) * 11.0, 2.0)) * (1.0 - fp);
    float fp2 = fract(uSplash2.z + 0.35);
    float fRing2 = exp(-pow((fd - fp2 * 1.25) * 13.0, 2.0)) * (1.0 - fp2);
    float fCore = exp(-fd * fd * 12.0) * smoothstep(0.65, 0.0, fp);
    fishSplashFoam = clamp((fRing1 * 0.85 + fRing2 * 0.55 + fCore * 0.95) * uSplash2.w, 0.0, 1.0);
  }
  float ridgeFoam = smoothstep(0.80, 0.96, crest * 0.62 + foamTex * 0.48) * 0.24 * exp(-dist * 0.024);
  float totalFoam = clamp((hullFoam * 0.66 + bobberFoam + fishSplashFoam + ridgeFoam) * uWaterDeep.w, 0.0, 1.0);

  float globalBio = clamp(uBioGlow2.x, 0.0, 2.0);
  vec3 bioCyan = vec3(0.06, 0.90, 1.05);
  vec3 bioDeep = vec3(0.02, 0.42, 0.82);
  vec3 foamColor = mix(vec3(0.95, 0.96, 0.96), vec3(0.35, 1.12, 1.25), clamp(globalBio * 0.78, 0.0, 0.92));
  col = mix(col, foamColor, totalFoam);

  if (globalBio > 0.005 || uBioGlow1.z > 0.005) {
    float eddy1 = sin(wp.x * 0.38 + wp.z * 0.24 + t * 0.75 + slopeX * 5.2) * cos(wp.x * 0.22 - wp.z * 0.44 - t * 0.55 + slopeZ * 5.2);
    float eddy2 = sin(wp.x * 0.92 - wp.z * 0.78 - t * 1.10 + slopeZ * 4.0) * cos(wp.x * 0.68 + wp.z * 0.85 + t * 0.90);
    float swirl = smoothstep(-0.15, 0.78, eddy1 * 0.65 + eddy2 * 0.35);
    float sparkle = pow(clamp(wC.a * 0.55 + wB.a * 0.45, 0.0, 1.0), 3.0) * 0.85;
    float crestBio = smoothstep(0.42, 0.90, crest * 0.72 + foamTex * 0.48) * (0.40 + 0.60 * swirl);
    float nearBioFade = exp(-dist * 0.016);
    col += mix(bioDeep, bioCyan, crestBio) * (crestBio * 0.55 + swirl * 0.16 + sparkle * 0.38) * globalBio * nearBioFade;

    if (uBioGlow1.z > 0.005) {
      float dw = length(wp.xz - uBioGlow1.xy);
      float wRad = max(uBioGlow1.w, 1.5);
      float whaleHalo = exp(-(dw * dw) / (wRad * wRad));
      col += mix(bioDeep, vec3(0.16, 1.04, 1.22), whaleHalo) * whaleHalo * uBioGlow1.z * (0.68 + 0.32 * swirl) * 1.35;
    }

    float bPhase = uBioGlow2.y;
    if (bPhase > 0.005 && bPhase < 0.995) {
      float db = length(wp.xz - uBioGlow1.xy);
      float ringR1 = bPhase * 18.5;
      float ringR2 = max(0.0, bPhase - 0.16) * 14.5;
      float bRing1 = exp(-pow((db - ringR1) * 0.85, 2.0)) * (1.0 - bPhase);
      float bRing2 = exp(-pow((db - ringR2) * 1.10, 2.0)) * (1.0 - bPhase) * smoothstep(0.16, 0.25, bPhase);
      float bCore = exp(-(db * db) / 14.0) * smoothstep(0.55, 0.0, bPhase);
      col += vec3(0.14, 1.05, 1.25) * (bRing1 * 1.55 + bRing2 * 0.90 + bCore * 1.25) * (0.45 + 0.55 * foamTex);
    }

    if (globalBio > 0.25 && (abs(uBioGlow2.z) > 0.01 || abs(uBioGlow2.w) > 0.01)) {
      float dc = length(wp.xz - uBioGlow2.zw);
      float calfHalo = exp(-(dc * dc) / 20.0);
      col += bioCyan * calfHalo * globalBio * 0.88 * (0.68 + 0.32 * swirl);
    }
  }

  float horizonFog = 1.0 - exp(-max(0.0, dist - 28.0) * 0.013);
  float sunAlignW = max(dot(normalize(wp - uCamPos.xyz), sunDir), 0.0);
  vec3 horizMist = uSkyHorizon.rgb + uSunColor.rgb * (0.14 + 0.36 * pow(sunAlignW, 2.0));
  col = mix(col, horizMist, clamp(horizonFog, 0.0, 0.96));

  float lagoonDist = length(wp.xz - vec2(0.4, 5.2));
  float whaleWinDist = length(wp.xz - uBioGlow1.xy);
  float clearZone = max(
    smoothstep(11.5, 2.0, lagoonDist) * smoothstep(26.0, 7.0, dist),
    smoothstep(9.5, 2.5, whaleWinDist) * step(0.01, uBioGlow1.z) * 0.85
  );
  float waterAlpha = clamp(mix(0.95, 0.22, clearZone) + fresnel * 0.38 + totalFoam * 0.90 + horizonFog * 0.95, 0.22, 1.0);
  outColor = vec4(gradeAndEncode(col, screenUv, uPostParams.x, uPostParams.z), waterAlpha);
}
`;

function createTexture2DArray(gl, size, layers, bytesList, clampEdge = false) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, size, size, layers);
  for (let i = 0; i < layers; i++) {
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, bytesList[i]);
  }
  const wrap = clampEdge ? gl.CLAMP_TO_EDGE : gl.REPEAT;
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}

function createTexture2D(gl, w, h, bytes, wrapS, wrapT) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}

function getUniforms(gl, prog, names) {
  const map = {};
  for (const n of names) map[n] = gl.getUniformLocation(prog, n);
  return map;
}

export async function createWebGL2CinemaRenderer({ gl, width, height }) {
  const mobile = isMobileDevice();
  const shadowSize = mobile ? 1024 : 2048;
  const oceanDivs = mobile ? 96 : 140;
  const reflW = Math.max(128, Math.round(width * (mobile ? 0.45 : 0.6)));
  const reflH = Math.max(128, Math.round(height * (mobile ? 0.45 : 0.6)));

  const texData = await buildLookDevTextureData();

  const shadowProg = linkProgram(gl, SHADOW_VS, SHADOW_FS, "gl-shadow");
  const foliageShadowProg = linkProgram(gl, FOLIAGE_SHADOW_VS, FOLIAGE_SHADOW_FS, "gl-foliage-shadow");
  const skyProg = linkProgram(gl, SKY_VS, SKY_FS, "gl-sky");
  const meshProg = linkProgram(gl, MESH_VS, MESH_FS, "gl-mesh");
  const foliageProg = linkProgram(gl, FOLIAGE_VS, FOLIAGE_FS, "gl-foliage");
  const waterProg = linkProgram(gl, WATER_VS, WATER_FS, "gl-water");

  const uShadow = getUniforms(gl, shadowProg, ["uLightViewProj", "uModel", "uTime"]);
  const uFShadow = getUniforms(gl, foliageShadowProg, ["uLightViewProj", "uModel", "uTime", "uFoliageTex"]);
  const uSky = getUniforms(gl, skyProg, ["uInvViewProj", "uCamPos", "uSunDir", "uSunColor", "uSkyZenith", "uSkyHorizon", "uPostParams", "uLinearOutput", "uSkyTex"]);
  const uMesh = getUniforms(gl, meshProg, [
    "uViewProj", "uLightViewProj", "uModel", "uTime", "uCamPos", "uSunDir", "uSunColor",
    "uSkyZenith", "uSkyHorizon", "uWaterShallow", "uLanternPos0", "uLanternPos1", "uBioGlow2", "uClipParams", "uPostParams", "uTint",
    "uShadowTexel", "uLinearOutput", "uAlbedoTex", "uNormalTex", "uShadowTex", "uSkyTex",
  ]);
  const uFoliage = getUniforms(gl, foliageProg, [
    "uViewProj", "uLightViewProj", "uModel", "uTime", "uCamPos", "uSunDir", "uSunColor",
    "uSkyZenith", "uSkyHorizon", "uLanternPos1", "uClipParams", "uPostParams", "uLinearOutput",
    "uFoliageTex", "uShadowTex", "uSkyTex",
  ]);
  const uWater = getUniforms(gl, waterProg, [
    "uViewProj", "uLightViewProj", "uTime", "uCamPos", "uSunDir", "uSunColor",
    "uSkyZenith", "uSkyHorizon", "uWaterShallow", "uWaterDeep", "uClipParams",
    "uSplash1", "uSplash2", "uBioGlow1", "uBioGlow2", "uLanternPos0", "uLanternPos1", "uRaftCenter", "uPostParams", "uShadowTex", "uSkyTex", "uReflTex", "uWaveTex",
  ]);

  const albedoTex = createTexture2DArray(gl, texData.matSize, texData.matLayers, texData.albedoLayers, false);
  const normalTex = createTexture2DArray(gl, texData.matSize, texData.matLayers, texData.normalLayers, false);
  const foliageTex = createTexture2DArray(gl, texData.leafSize, 2, texData.foliageLayers, true);
  const skyTex = createTexture2D(gl, texData.skyWidth, texData.skyHeight, texData.skyBytes, gl.MIRRORED_REPEAT, gl.CLAMP_TO_EDGE);
  const waveTex = createTexture2D(gl, texData.waveSize, texData.waveSize, texData.waveBytes, gl.REPEAT, gl.REPEAT);

  // Directional shadow map FBO
  const shadowTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadowTex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, shadowSize, shadowSize);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);

  const shadowFbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTex, 0);
  gl.drawBuffers([gl.NONE]);

  // Planar reflection FBO
  const reflTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, reflTex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, reflW, reflH);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const reflDepthRb = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, reflDepthRb);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, reflW, reflH);

  const reflFbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, reflFbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, reflTex, 0);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, reflDepthRb);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  // Empty VAO for full-screen sky triangle
  const skyVao = gl.createVertexArray();

  // Ocean grid VAO
  const oceanVerts = [];
  const oceanIdx = [];
  for (let iz = 0; iz <= oceanDivs; iz++) {
    const gz = (iz / oceanDivs) * 2 - 1;
    for (let ix = 0; ix <= oceanDivs; ix++) oceanVerts.push((ix / oceanDivs) * 2 - 1, gz);
  }
  const row = oceanDivs + 1;
  for (let iz = 0; iz < oceanDivs; iz++) {
    for (let ix = 0; ix < oceanDivs; ix++) {
      const a = iz * row + ix, b = a + 1, c = a + row, d = c + 1;
      oceanIdx.push(a, c, d, a, d, b);
    }
  }
  const oceanVao = gl.createVertexArray();
  gl.bindVertexArray(oceanVao);
  const oceanVb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, oceanVb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(oceanVerts), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
  const oceanIb = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, oceanIb);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(oceanIdx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  const drawScenePass = (U, drawList, foliageDraws, targetW, targetH, linearOut) => {
    const viewProj = U.subarray(0, 16);
    const invViewProj = U.subarray(16, 32);
    const lightViewProj = U.subarray(32, 48);
    const camPos = U.subarray(48, 52);
    const sunDir = U.subarray(52, 56);
    const sunColor = U.subarray(56, 60);
    const skyZenith = U.subarray(60, 64);
    const skyHorizon = U.subarray(64, 68);
    const waterShallow = U.subarray(68, 72);
    const clipParams = [U[84], U[85], targetW, targetH];
    const postParams = U.subarray(96, 100);

    // Sky dome
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(skyProg);
    gl.uniformMatrix4fv(uSky.uInvViewProj, false, invViewProj);
    gl.uniform4fv(uSky.uCamPos, camPos);
    gl.uniform4fv(uSky.uSunDir, sunDir);
    gl.uniform4fv(uSky.uSunColor, sunColor);
    gl.uniform4fv(uSky.uSkyZenith, skyZenith);
    gl.uniform4fv(uSky.uSkyHorizon, skyHorizon);
    gl.uniform4fv(uSky.uPostParams, postParams);
    gl.uniform1i(uSky.uLinearOutput, linearOut ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, skyTex);
    gl.uniform1i(uSky.uSkyTex, 0);
    gl.bindVertexArray(skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Opaque meshes
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.useProgram(meshProg);
    gl.uniformMatrix4fv(uMesh.uViewProj, false, viewProj);
    gl.uniformMatrix4fv(uMesh.uLightViewProj, false, lightViewProj);
    gl.uniform1f(uMesh.uTime, camPos[3]);
    gl.uniform4fv(uMesh.uCamPos, camPos);
    gl.uniform4fv(uMesh.uSunDir, sunDir);
    gl.uniform4fv(uMesh.uSunColor, sunColor);
    gl.uniform4fv(uMesh.uSkyZenith, skyZenith);
    gl.uniform4fv(uMesh.uSkyHorizon, skyHorizon);
    gl.uniform4fv(uMesh.uWaterShallow, waterShallow);
    gl.uniform4fv(uMesh.uLanternPos0, U.subarray(76, 80));
    gl.uniform4fv(uMesh.uLanternPos1, U.subarray(80, 84));
    gl.uniform4fv(uMesh.uBioGlow2, U.subarray(124, 128));
    gl.uniform4fv(uMesh.uClipParams, clipParams);
    gl.uniform4fv(uMesh.uPostParams, postParams);
    gl.uniform1f(uMesh.uShadowTexel, 1 / shadowSize);
    gl.uniform1i(uMesh.uLinearOutput, linearOut ? 1 : 0);

    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, albedoTex); gl.uniform1i(uMesh.uAlbedoTex, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, normalTex); gl.uniform1i(uMesh.uNormalTex, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, shadowTex); gl.uniform1i(uMesh.uShadowTex, 2);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, skyTex); gl.uniform1i(uMesh.uSkyTex, 3);

    for (const item of drawList) {
      if (!item.mesh || item.mesh.indexCount === 0) continue;
      gl.uniformMatrix4fv(uMesh.uModel, false, item.matrix);
      gl.uniform4fv(uMesh.uTint, item.tint || [1, 1, 1, 0]);
      gl.bindVertexArray(item.mesh.vao);
      gl.drawElements(gl.TRIANGLES, item.mesh.indexCount, gl.UNSIGNED_INT, 0);
    }

    // Instanced alpha-tested botanical foliage
    if (foliageDraws.length > 0) {
      gl.useProgram(foliageProg);
      gl.uniformMatrix4fv(uFoliage.uViewProj, false, viewProj);
      gl.uniformMatrix4fv(uFoliage.uLightViewProj, false, lightViewProj);
      gl.uniform1f(uFoliage.uTime, camPos[3]);
      gl.uniform4fv(uFoliage.uCamPos, camPos);
      gl.uniform4fv(uFoliage.uSunDir, sunDir);
      gl.uniform4fv(uFoliage.uSunColor, sunColor);
      gl.uniform4fv(uFoliage.uSkyZenith, skyZenith);
      gl.uniform4fv(uFoliage.uSkyHorizon, skyHorizon);
      gl.uniform4fv(uFoliage.uLanternPos1, U.subarray(80, 84));
      gl.uniform4fv(uFoliage.uClipParams, clipParams);
      gl.uniform4fv(uFoliage.uPostParams, postParams);
      gl.uniform1i(uFoliage.uLinearOutput, linearOut ? 1 : 0);

      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, foliageTex); gl.uniform1i(uFoliage.uFoliageTex, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, shadowTex); gl.uniform1i(uFoliage.uShadowTex, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, skyTex); gl.uniform1i(uFoliage.uSkyTex, 2);

      for (const fd of foliageDraws) {
        gl.uniformMatrix4fv(uFoliage.uModel, false, fd.matrix);
        gl.bindVertexArray(fd.foliage.vao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, fd.foliage.count);
      }
    }
  };

  return {
    backend: "webgl2",

    uploadMesh(meshBuilder) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const vb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(meshBuilder.verts), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, VERTEX_STRIDE, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, VERTEX_STRIDE, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, VERTEX_STRIDE, 24);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, VERTEX_STRIDE, 32);
      gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, VERTEX_STRIDE, 48);

      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(meshBuilder.indices), gl.STATIC_DRAW);
      gl.bindVertexArray(null);

      return {
        vao,
        indexCount: meshBuilder.indices.length,
        destroy() {
          gl.deleteVertexArray(vao);
          gl.deleteBuffer(vb);
          gl.deleteBuffer(ib);
        },
      };
    },

    uploadFoliage(leafFloatArray, count) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const vb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, leafFloatArray, gl.STATIC_DRAW);
      const stride = LEAF_INSTANCE_FLOATS * 4;
      for (let loc = 0; loc < 4; loc++) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, stride, loc * 16);
        gl.vertexAttribDivisor(loc, 1);
      }
      gl.bindVertexArray(null);
      return {
        vao,
        count,
        destroy() {
          gl.deleteVertexArray(vao);
          gl.deleteBuffer(vb);
        },
      };
    },

    renderFrame({ mainUniforms, reflUniforms, drawList, foliageDraws = [] }) {
      const lightViewProj = mainUniforms.subarray(32, 48);
      const time = mainUniforms[51];

      gl.disable(gl.CULL_FACE);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LESS);

      // Pass 1: Shadow map
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
      gl.viewport(0, 0, shadowSize, shadowSize);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);

      gl.useProgram(shadowProg);
      gl.uniformMatrix4fv(uShadow.uLightViewProj, false, lightViewProj);
      gl.uniform1f(uShadow.uTime, time);
      for (const item of drawList) {
        if (!item.mesh || item.mesh.indexCount === 0 || item.castShadow === false) continue;
        gl.uniformMatrix4fv(uShadow.uModel, false, item.matrix);
        gl.bindVertexArray(item.mesh.vao);
        gl.drawElements(gl.TRIANGLES, item.mesh.indexCount, gl.UNSIGNED_INT, 0);
      }
      if (foliageDraws.length > 0) {
        gl.useProgram(foliageShadowProg);
        gl.uniformMatrix4fv(uFShadow.uLightViewProj, false, lightViewProj);
        gl.uniform1f(uFShadow.uTime, time);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, foliageTex);
        gl.uniform1i(uFShadow.uFoliageTex, 0);
        for (const fd of foliageDraws) {
          gl.uniformMatrix4fv(uFShadow.uModel, false, fd.matrix);
          gl.bindVertexArray(fd.foliage.vao);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, fd.foliage.count);
        }
      }

      // Pass 2: Planar water reflection
      gl.bindFramebuffer(gl.FRAMEBUFFER, reflFbo);
      gl.viewport(0, 0, reflW, reflH);
      gl.clearColor(0.14, 0.55, 0.72, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      drawScenePass(reflUniforms, drawList, foliageDraws, reflW, reflH, true);

      // Pass 3: Main canvas pass (Sky -> Meshes -> Foliage -> 28-Wave Ocean)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, width, height);
      gl.clearColor(0.18, 0.62, 0.80, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      drawScenePass(mainUniforms, drawList, foliageDraws, width, height, false);

      // Ocean water
      gl.useProgram(waterProg);
      gl.uniformMatrix4fv(uWater.uViewProj, false, mainUniforms.subarray(0, 16));
      gl.uniformMatrix4fv(uWater.uLightViewProj, false, lightViewProj);
      gl.uniform1f(uWater.uTime, time);
      gl.uniform4fv(uWater.uCamPos, mainUniforms.subarray(48, 52));
      gl.uniform4fv(uWater.uSunDir, mainUniforms.subarray(52, 56));
      gl.uniform4fv(uWater.uSunColor, mainUniforms.subarray(56, 60));
      gl.uniform4fv(uWater.uSkyZenith, mainUniforms.subarray(60, 64));
      gl.uniform4fv(uWater.uSkyHorizon, mainUniforms.subarray(64, 68));
      gl.uniform4fv(uWater.uWaterShallow, mainUniforms.subarray(68, 72));
      gl.uniform4fv(uWater.uWaterDeep, mainUniforms.subarray(72, 76));
      gl.uniform4fv(uWater.uClipParams, [0, -100, width, height]);
      gl.uniform4fv(uWater.uSplash1, mainUniforms.subarray(88, 92));
      gl.uniform4fv(uWater.uSplash2, mainUniforms.subarray(116, 120));
      gl.uniform4fv(uWater.uBioGlow1, mainUniforms.subarray(120, 124));
      gl.uniform4fv(uWater.uBioGlow2, mainUniforms.subarray(124, 128));
      gl.uniform4fv(uWater.uLanternPos0, mainUniforms.subarray(76, 80));
      gl.uniform4fv(uWater.uLanternPos1, mainUniforms.subarray(80, 84));
      gl.uniform4fv(uWater.uRaftCenter, mainUniforms.subarray(92, 96));
      gl.uniform4fv(uWater.uPostParams, mainUniforms.subarray(96, 100));

      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shadowTex); gl.uniform1i(uWater.uShadowTex, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, skyTex); gl.uniform1i(uWater.uSkyTex, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, reflTex); gl.uniform1i(uWater.uReflTex, 2);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, waveTex); gl.uniform1i(uWater.uWaveTex, 3);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(oceanVao);
      gl.drawElements(gl.TRIANGLES, oceanIdx.length, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
    },

    destroy() {
      gl.deleteProgram(shadowProg);
      gl.deleteProgram(foliageShadowProg);
      gl.deleteProgram(skyProg);
      gl.deleteProgram(meshProg);
      gl.deleteProgram(foliageProg);
      gl.deleteProgram(waterProg);
      gl.deleteTexture(albedoTex);
      gl.deleteTexture(normalTex);
      gl.deleteTexture(foliageTex);
      gl.deleteTexture(skyTex);
      gl.deleteTexture(waveTex);
      gl.deleteTexture(shadowTex);
      gl.deleteTexture(reflTex);
      gl.deleteRenderbuffer(reflDepthRb);
      gl.deleteFramebuffer(shadowFbo);
      gl.deleteFramebuffer(reflFbo);
      gl.deleteVertexArray(skyVao);
      gl.deleteVertexArray(oceanVao);
      gl.deleteBuffer(oceanVb);
      gl.deleteBuffer(oceanIb);
    },
  };
}
