// Clean WebGL2 fallback matching WorldWebGPURenderer 1:1:
// Crisp warm paper (#FBF8EF) + subtle 3-tone directional volume shading + antialiased ink strokes.

import { FILL_STRIDE, SEG_STRIDE } from "../show/gfx.js";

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

const FILL_FS = `#version 300 es
precision highp float;
in vec3 vColor;
in vec3 vWorldPos;
uniform vec3 uEye;
out vec4 fragColor;
void main() {
  vec3 n = cross(dFdx(vWorldPos), dFdy(vWorldPos));
  float nLen = length(n);
  n = nLen > 1e-6 ? (n / nLen) : vec3(0.0, 1.0, 0.0);
  vec3 viewDir = normalize(uEye - vWorldPos);
  if (dot(n, viewDir) < 0.0) n = -n;

  vec3 sunDir = normalize(vec3(0.45, 0.76, 0.46));
  float ndl = dot(n, sunDir);
  vec3 col = vColor;
  if (vWorldPos.y > 0.03 && vWorldPos.y < 14.0) {
    if (n.y > 0.85) {
      col = mix(col, vec3(1.0, 0.996, 0.98), 0.08);
    } else if (ndl < 0.12) {
      col = col * vec3(0.925, 0.935, 0.955);
    }
  }
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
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
}`;

const LINE_FS = `#version 300 es
precision highp float;
uniform vec2 uViewport;
flat in vec2 vA;
flat in vec2 vB;
flat in vec2 vRadii;
flat in vec4 vColor;
out vec4 fragColor;

void main() {
  vec2 fragPx = vec2(gl_FragCoord.x, uViewport.y - gl_FragCoord.y);
  vec2 pa = fragPx - vA;
  vec2 ba = vB - vA;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  float d = length(pa - ba * h) - mix(vRadii.x, vRadii.y, h);
  float alpha = clamp(0.5 - d, 0.0, 1.0) * vColor.a;
  if (alpha < 0.004) discard;
  fragColor = vec4(vColor.rgb, alpha);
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
    this.fillLoc = {
      uViewProj: gl.getUniformLocation(this.fillProg, "uViewProj"),
      uEye: gl.getUniformLocation(this.fillProg, "uEye"),
    };
    this.fillVao = gl.createVertexArray();
    this.fillBuf = gl.createBuffer();
    gl.bindVertexArray(this.fillVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fillBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, FILL_STRIDE * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, FILL_STRIDE * 4, 12);

    this.lineProg = link(gl, LINE_VS, LINE_FS);
    this.lineLoc = {
      uViewProj: gl.getUniformLocation(this.lineProg, "uViewProj"),
      uEye: gl.getUniformLocation(this.lineProg, "uEye"),
      uPxScale: gl.getUniformLocation(this.lineProg, "uPxScale"),
      uViewport: gl.getUniformLocation(this.lineProg, "uViewport"),
      uPersp: gl.getUniformLocation(this.lineProg, "uPersp"),
      uRefDist: gl.getUniformLocation(this.lineProg, "uRefDist"),
      uBias: gl.getUniformLocation(this.lineProg, "uBias"),
    };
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

  render(width, height, frame) {
    const { gl } = this;
    gl.viewport(0, 0, width, height);
    gl.clearColor(frame.paper[0], frame.paper[1], frame.paper[2], 1);
    gl.clearDepth(1);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const vp = toWebGLProj(frame.viewProj);

    if (frame.fillCount > 0) {
      gl.disable(gl.BLEND);
      gl.depthFunc(gl.LESS);
      gl.depthMask(true);
      gl.useProgram(this.fillProg);
      gl.uniformMatrix4fv(this.fillLoc.uViewProj, false, vp);
      gl.uniform3fv(this.fillLoc.uEye, frame.eye);
      gl.bindVertexArray(this.fillVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.fillBuf);
      gl.bufferData(gl.ARRAY_BUFFER, frame.fills.subarray(0, frame.fillCount * FILL_STRIDE), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, frame.fillCount);
    }

    if (frame.segCount > 0) {
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(false);
      gl.useProgram(this.lineProg);
      gl.uniformMatrix4fv(this.lineLoc.uViewProj, false, vp);
      gl.uniform3fv(this.lineLoc.uEye, frame.eye);
      gl.uniform1f(this.lineLoc.uPxScale, frame.widthScale * (Math.sqrt(width * height) / Math.sqrt(1920 * 1080)));
      gl.uniform2f(this.lineLoc.uViewport, width, height);
      gl.uniform1f(this.lineLoc.uPersp, frame.persp);
      gl.uniform1f(this.lineLoc.uRefDist, frame.refDist);
      gl.uniform1f(this.lineLoc.uBias, 0.004);
      gl.bindVertexArray(this.lineVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf);
      gl.bufferData(gl.ARRAY_BUFFER, frame.segs.subarray(0, frame.segCount * SEG_STRIDE), gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, frame.segCount);
    }
    gl.depthMask(true);
  }
}
