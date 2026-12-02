// Clean WebGL2 fallback matching WorldWebGPURenderer 1:1:
// Crisp warm paper (#FBF8EF) + subtle 3-tone directional volume shading + antialiased ink strokes.

import { FILL_STRIDE, SEG_STRIDE } from "../show/gfx.js";
import { MAX_LIGHTS, withEnvironment } from "./lighting.js";

const FILL_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aColor;
uniform mat4 uViewProj;
out vec3 vColor;
out vec3 vWorldPos;
void main() {
  gl_Position = uViewProj * vec4(aPos, 1.0);
  vColor = aColor;
  vWorldPos = aPos;
}`;

// Shared time-of-day lighting (no shadow map on this path: hatch shadows stay drawn).
const LIGHTING = `
uniform vec3 uEye;
uniform vec3 uKeyDir;
uniform vec3 uKeyColor;
uniform vec3 uAmbSky;
uniform vec3 uAmbGround;
uniform vec3 uHorizon;
uniform vec3 uInk;
uniform float uFog;
uniform int uLightCount;
uniform vec4 uLights[${MAX_LIGHTS * 2}];

vec3 pointLights(vec3 p, vec3 n, float wrap) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uLightCount) break;
    vec4 a = uLights[i * 2];
    vec4 b = uLights[i * 2 + 1];
    vec3 L = a.xyz - p;
    float d = length(L);
    float k = clamp(1.0 - (d * d) / (a.w * a.w), 0.0, 1.0);
    float att = k * k / (1.0 + 0.08 * d * d);
    c += b.rgb * att * mix(max(dot(n, L / max(d, 1e-3)), 0.0), 1.0, wrap);
  }
  return c;
}
vec3 shoulder(vec3 c) {
  float k = 0.72;
  vec3 over = max(c - vec3(k), vec3(0.0));
  return min(c, vec3(k)) + (1.0 - k) * (vec3(1.0) - exp(-over / (1.0 - k)));
}
vec3 fogged(vec3 col, vec3 p) {
  float f = 1.0 - exp(-length(p - uEye) * uFog);
  return mix(col, uHorizon, f * 0.7);
}
`;

const FILL_FS = `#version 300 es
precision highp float;
in vec3 vColor;
in vec3 vWorldPos;
out vec4 fragColor;
${LIGHTING}
void main() {
  vec3 n = cross(dFdx(vWorldPos), dFdy(vWorldPos));
  float nLen = length(n);
  n = nLen > 1e-8 ? (n / nLen) : vec3(0.0, 1.0, 0.0);
  if (dot(n, uEye - vWorldPos) < 0.0) n = -n;
  vec3 col;
  if (vColor.r >= 1.5) {
    col = vColor - vec3(2.0);
  } else {
    vec3 hemi = mix(uAmbGround, uAmbSky, n.y * 0.5 + 0.5);
    vec3 light = hemi + uKeyColor * max(dot(n, uKeyDir), 0.0) + pointLights(vWorldPos, n, 0.15);
    col = shoulder(vColor * light);
  }
  fragColor = vec4(clamp(fogged(col, vWorldPos), 0.0, 1.0), 1.0);
}`;

const LINE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aA;
layout(location = 1) in vec4 aB;
layout(location = 2) in vec4 aColor;
uniform mat4 uViewProj;
uniform vec3 uEye;
uniform float uPxScale;
uniform vec2 uViewport;
uniform float uPersp;
uniform float uRefDist;
uniform float uBias;

flat out vec2 vA;
flat out vec2 vB;
flat out vec2 vRadii;
flat out vec4 vColor;
flat out vec3 vWA;
flat out vec3 vWB;

const float NEAR_W = 0.05;

vec2 toPixels(vec4 clip) {
  vec2 ndc = clip.xy / clip.w;
  return vec2((ndc.x * 0.5 + 0.5) * uViewport.x, (0.5 - ndc.y * 0.5) * uViewport.y);
}

float radiusPx(float width, float w) {
  return max(0.5 * width * uPxScale * mix(1.0, uRefDist / max(w, 0.01), uPersp), 0.3);
}

void main() {
  vec4 ca = uViewProj * vec4(mix(aA.xyz, uEye, uBias), 1.0);
  vec4 cb = uViewProj * vec4(mix(aB.xyz, uEye, uBias), 1.0);
  if (ca.w < NEAR_W && cb.w < NEAR_W) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  if (ca.w < NEAR_W) ca = mix(ca, cb, (NEAR_W - ca.w) / (cb.w - ca.w));
  if (cb.w < NEAR_W) cb = mix(cb, ca, (NEAR_W - cb.w) / (ca.w - cb.w));

  vec2 pa = toPixels(ca);
  vec2 pb = toPixels(cb);
  float ra = radiusPx(aA.w, ca.w);
  float rb = radiusPx(aB.w, cb.w);
  vec2 dir = pb - pa;
  float len = length(dir);
  dir = len > 1e-4 ? dir / len : vec2(1.0, 0.0);
  vec2 normal = vec2(-dir.y, dir.x);
  float pad = max(ra, rb) + 1.5;

  int vi = gl_VertexID;
  bool atB = (vi >> 1) == 1;
  float side = float(vi & 1) * 2.0 - 1.0;
  vec2 p = atB ? (pb + dir * pad) : (pa - dir * pad);
  float z = atB ? (cb.z / cb.w) : (ca.z / ca.w);
  p += normal * side * pad;

  gl_Position = vec4(p.x / uViewport.x * 2.0 - 1.0, 1.0 - p.y / uViewport.y * 2.0, z, 1.0);
  vA = pa;
  vB = pb;
  vRadii = vec2(ra, rb);
  vColor = aColor;
  vWA = aA.xyz;
  vWB = aB.xyz;
}`;

const LINE_FS = `#version 300 es
precision highp float;
uniform vec2 uViewport;
flat in vec2 vA;
flat in vec2 vB;
flat in vec2 vRadii;
flat in vec4 vColor;
flat in vec3 vWA;
flat in vec3 vWB;
out vec4 fragColor;
${LIGHTING}
void main() {
  vec2 fragPx = vec2(gl_FragCoord.x, uViewport.y - gl_FragCoord.y);
  vec2 pa = fragPx - vA;
  vec2 ba = vB - vA;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  float d = length(pa - ba * h) - mix(vRadii.x, vRadii.y, h);
  float alpha = clamp(0.5 - d, 0.0, 1.0) * vColor.a;
  if (alpha < 0.004) discard;
  vec3 wp = mix(vWA, vWB, h);
  vec3 rgb = vColor.rgb;
  if (rgb.r >= 1.5) {
    rgb -= vec3(2.0);
  } else if (max(rgb.r, max(rgb.g, rgb.b)) < 0.3) {
    rgb = uInk;
  } else {
    vec3 up = vec3(0.0, 1.0, 0.0);
    rgb = shoulder(rgb * (mix(uAmbGround, uAmbSky, 0.7) + uKeyColor * 0.6 + pointLights(wp, up, 0.7)));
  }
  fragColor = vec4(clamp(fogged(rgb, wp), 0.0, 1.0), alpha);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

function link(gl, vsSrc, fsSrc) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}

function toWebGLProj(m) {
  const out = new Float32Array(m);
  out[2] = 2 * m[2] - m[3];
  out[6] = 2 * m[6] - m[7];
  out[10] = 2 * m[10] - m[11];
  out[14] = 2 * m[14] - m[15];
  return out;
}

export class WebGL2LineRenderer {
  constructor(canvas) {
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, depth: true, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL2 not available");
    this.gl = gl;
    this.backend = "webgl2";

    this.fillProg = link(gl, FILL_VS, FILL_FS);
    this.fillLoc = this.locations(this.fillProg);
    this.fillVao = gl.createVertexArray();
    this.fillBuf = gl.createBuffer();
    gl.bindVertexArray(this.fillVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fillBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, FILL_STRIDE * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, FILL_STRIDE * 4, 12);

    this.lineProg = link(gl, LINE_VS, LINE_FS);
    this.lineLoc = this.locations(this.lineProg);
    this.lineVao = gl.createVertexArray();
    this.lineBuf = gl.createBuffer();
    gl.bindVertexArray(this.lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, SEG_STRIDE * 4, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
  }

  fillArray(buf) {
    const { gl } = this;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, FILL_STRIDE * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, FILL_STRIDE * 4, 12);
    gl.bindVertexArray(null);
    return vao;
  }

  segArray(buf) {
    const { gl } = this;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, SEG_STRIDE * 4, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
    return vao;
  }

  // Static chunks are immutable: upload once per (chunk id, layer version).
  staticArrays(chunk, version) {
    const { gl } = this;
    if (!this.staticCache) this.staticCache = new Map();
    let e = this.staticCache.get(chunk.id);
    if (e && e.version === version) return e;
    const upload = (data) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return buf;
    };
    e = {
      version,
      fillVao: chunk.fillCount ? this.fillArray(upload(chunk.fills)) : null,
      segVao: chunk.segCount ? this.segArray(upload(chunk.segs)) : null,
      fillCount: chunk.fillCount,
      segCount: chunk.segCount,
    };
    this.staticCache.set(chunk.id, e);
    return e;
  }

  locations(prog) {
    const { gl } = this;
    const names = ["uViewProj", "uEye", "uPxScale", "uViewport", "uPersp", "uRefDist", "uBias", "uKeyDir", "uKeyColor",
      "uAmbSky", "uAmbGround", "uHorizon", "uInk", "uFog", "uLightCount", "uLights"];
    return Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(prog, n)]));
  }

  setLighting(loc, frame) {
    const { gl } = this;
    const env = frame.env;
    gl.uniform3fv(loc.uKeyDir, env.keyDir);
    gl.uniform3fv(loc.uKeyColor, env.keyColor);
    gl.uniform3fv(loc.uAmbSky, env.ambSky);
    gl.uniform3fv(loc.uAmbGround, env.ambGround);
    gl.uniform3fv(loc.uHorizon, env.horizon);
    gl.uniform3fv(loc.uInk, env.ink);
    gl.uniform1f(loc.uFog, frame.studio ? 0 : 0.0042);
    gl.uniform1i(loc.uLightCount, frame.lights.length);
    const data = new Float32Array(MAX_LIGHTS * 8);
    frame.lights.forEach((l, i) => {
      data.set(l.pos, i * 8);
      data[i * 8 + 3] = l.radius;
      data[i * 8 + 4] = l.color[0] * l.intensity;
      data[i * 8 + 5] = l.color[1] * l.intensity;
      data[i * 8 + 6] = l.color[2] * l.intensity;
    });
    gl.uniform4fv(loc.uLights, data);
  }

  render(width, height, rawFrame) {
    const { gl } = this;
    const frame = withEnvironment(rawFrame);
    gl.viewport(0, 0, width, height);
    gl.clearColor(frame.env.horizon[0], frame.env.horizon[1], frame.env.horizon[2], 1);
    gl.clearDepth(1);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const vp = toWebGLProj(frame.viewProj);

    const visible = frame.static ? frame.static.visible.map((c) => this.staticArrays(c, frame.static.version)) : [];
    {
      gl.disable(gl.BLEND);
      gl.depthFunc(gl.LESS);
      gl.depthMask(true);
      gl.useProgram(this.fillProg);
      gl.uniformMatrix4fv(this.fillLoc.uViewProj, false, vp);
      gl.uniform3fv(this.fillLoc.uEye, frame.eye);
      this.setLighting(this.fillLoc, frame);
      for (const c of visible) {
        if (!c.fillVao) continue;
        gl.bindVertexArray(c.fillVao);
        gl.drawArrays(gl.TRIANGLES, 0, c.fillCount);
      }
      if (frame.fillCount > 0) {
        gl.bindVertexArray(this.fillVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.fillBuf);
        gl.bufferData(gl.ARRAY_BUFFER, frame.fills.subarray(0, frame.fillCount * FILL_STRIDE), gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLES, 0, frame.fillCount);
      }
    }

    {
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(false);
      gl.useProgram(this.lineProg);
      gl.uniformMatrix4fv(this.lineLoc.uViewProj, false, vp);
      gl.uniform3fv(this.lineLoc.uEye, frame.eye);
      this.setLighting(this.lineLoc, frame);
      gl.uniform1f(this.lineLoc.uPxScale, frame.widthScale * (Math.sqrt(width * height) / Math.sqrt(1920 * 1080)));
      gl.uniform2f(this.lineLoc.uViewport, width, height);
      gl.uniform1f(this.lineLoc.uPersp, frame.persp);
      gl.uniform1f(this.lineLoc.uRefDist, frame.refDist);
      gl.uniform1f(this.lineLoc.uBias, 0.004);
      for (const c of visible) {
        if (!c.segVao) continue;
        gl.bindVertexArray(c.segVao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.segCount);
      }
      if (frame.segCount > 0) {
        gl.bindVertexArray(this.lineVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
        gl.bufferData(gl.ARRAY_BUFFER, frame.segs.subarray(0, frame.segCount * SEG_STRIDE), gl.DYNAMIC_DRAW);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, frame.segCount);
      }
    }
    gl.bindVertexArray(null);
    gl.depthMask(true);
  }
}
