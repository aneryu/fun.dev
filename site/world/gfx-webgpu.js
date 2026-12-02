// WebGPU renderer for Paper Town with time-of-day lighting:
// sky pass (gradient, sun, moon, stars) → sun/moon shadow map → lit flat colour fills
// (hemisphere ambient + key light with PCF shadows + up to 16 point lights + emissive fills)
// → crisp screen-space ink strokes (ink follows the time of day, coloured strokes are lit).

import { FILL_STRIDE, SEG_STRIDE } from "../show/gfx.js";
import { MAX_LIGHTS, withEnvironment } from "./lighting.js";

const UNIFORM_FLOATS = 96 + MAX_LIGHTS * 8;
const UNIFORM_BYTES = UNIFORM_FLOATS * 4;

const COMMON = /* wgsl */ `
struct Uniforms {
  viewProj: mat4x4f,
  invViewProj: mat4x4f,
  lightViewProj: mat4x4f,
  eye: vec3f, pxScale: f32,
  viewport: vec2f, persp: f32, refDist: f32,
  keyDir: vec3f, bias: f32,
  keyColor: vec3f, lightCount: f32,
  ambSky: vec3f, night: f32,
  ambGround: vec3f, fogDensity: f32,
  zenith: vec3f, sunVisible: f32,
  horizon: vec3f, moonVisible: f32,
  ink: vec3f, shadowOn: f32,
  sunDir: vec3f, shadowSize: f32,
  moonDir: vec3f, pad1: f32,
  sunColor: vec3f, pad2: f32,
  lights: array<vec4f, ${MAX_LIGHTS * 2}>,
};
@group(0) @binding(0) var<uniform> u: Uniforms;
`;

const SHADOW_SHADER = COMMON + /* wgsl */ `
@vertex
fn shadowVs(@location(0) pos: vec3f, @location(1) color: vec3f) -> @builtin(position) vec4f {
  return u.lightViewProj * vec4f(pos, 1.0);
}
`;

const SKY_SHADER = COMMON + /* wgsl */ `
struct SkyOut {
  @builtin(position) pos: vec4f,
  @location(0) ndc: vec2f,
};

@vertex
fn skyVs(@builtin(vertex_index) vi: u32) -> SkyOut {
  var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  var out: SkyOut;
  out.pos = vec4f(p[vi], 1.0, 1.0);
  out.ndc = p[vi];
  return out;
}

fn hash3(p: vec3f) -> f32 {
  let q = fract(p * vec3f(0.1031, 0.1030, 0.0973));
  let r = q + dot(q, q.yxz + 33.33);
  return fract((r.x + r.y) * r.z);
}

@fragment
fn skyFs(in: SkyOut) -> @location(0) vec4f {
  let far = u.invViewProj * vec4f(in.ndc, 1.0, 1.0);
  let dir = normalize(far.xyz / far.w - u.eye);
  let up = dir.y;
  var col = mix(u.horizon, u.zenith, pow(clamp(up, 0.0, 1.0), 0.55));
  if (up < 0.0) { col = u.horizon * 0.92; }

  // Stars
  let g = dir * 260.0;
  let cell = floor(g);
  let f = fract(g) - 0.5;
  let star = step(0.9972, hash3(cell)) * smoothstep(0.32, 0.0, length(f)) * smoothstep(0.04, 0.3, up) * u.night;
  col += vec3f(0.85, 0.88, 1.0) * star * (0.5 + 0.5 * hash3(cell + 7.0));

  // Sun: halo + disc
  let sd = max(dot(dir, u.sunDir), 0.0);
  col += u.sunColor * pow(sd, 48.0) * 0.32 * u.sunVisible;
  col = mix(col, min(u.sunColor * 1.25, vec3f(1.0)), smoothstep(0.99955, 0.99975, sd) * u.sunVisible);

  // Moon: soft glow + pale disc with a darker limb
  let md = max(dot(dir, u.moonDir), 0.0);
  col += vec3f(0.55, 0.62, 0.85) * pow(md, 220.0) * 0.18 * u.moonVisible;
  col = mix(col, vec3f(0.93, 0.93, 0.88), smoothstep(0.99955, 0.99972, md) * u.moonVisible);
  return vec4f(clamp(col, vec3f(0.0), vec3f(1.0)), 1.0);
}
`;

const SCENE_SHADER = COMMON + /* wgsl */ `
@group(1) @binding(0) var shadowTex: texture_depth_2d;
@group(1) @binding(1) var shadowSamp: sampler_comparison;

fn shadowAt(p: vec3f, n: vec3f) -> f32 {
  if (u.shadowOn < 0.5) { return 1.0; }
  let lp = u.lightViewProj * vec4f(p + n * 0.05, 1.0);
  let ndc = lp.xyz / lp.w;
  let uv = vec2f(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5);
  let inside = all(uv > vec2f(0.0)) && all(uv < vec2f(1.0)) && ndc.z < 1.0;
  let texel = 1.0 / u.shadowSize;
  var s = 0.0;
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      s += textureSampleCompareLevel(shadowTex, shadowSamp, uv + vec2f(f32(x), f32(y)) * texel, ndc.z - 0.0015);
    }
  }
  return select(1.0, s / 9.0, inside);
}

fn pointLights(p: vec3f, n: vec3f, wrap: f32) -> vec3f {
  var c = vec3f(0.0);
  let count = i32(u.lightCount);
  for (var i = 0; i < count; i++) {
    let a = u.lights[i * 2];
    let b = u.lights[i * 2 + 1];
    let L = a.xyz - p;
    let d = length(L);
    let k = clamp(1.0 - (d * d) / (a.w * a.w), 0.0, 1.0);
    let att = k * k / (1.0 + 0.08 * d * d);
    let facing = mix(max(dot(n, L / max(d, 1e-3)), 0.0), 1.0, wrap);
    c += b.rgb * att * facing;
  }
  return c;
}

fn shoulder(c: vec3f) -> vec3f {
  let k = 0.72;
  let over = max(c - vec3f(k), vec3f(0.0));
  return min(c, vec3f(k)) + (1.0 - k) * (vec3f(1.0) - exp(-over / (1.0 - k)));
}

fn fog(col: vec3f, p: vec3f) -> vec3f {
  let d = length(p - u.eye);
  let f = 1.0 - exp(-d * u.fogDensity);
  return mix(col, u.horizon, f * 0.7);
}

struct FillOut {
  @builtin(position) pos: vec4f,
  @location(0) color: vec3f,
  @location(1) worldPos: vec3f,
};

@vertex
fn fillVs(@location(0) pos: vec3f, @location(1) color: vec3f) -> FillOut {
  var out: FillOut;
  out.pos = u.viewProj * vec4f(pos, 1.0);
  out.color = color;
  out.worldPos = pos;
  return out;
}

@fragment
fn fillFs(in: FillOut) -> @location(0) vec4f {
  var n = cross(dpdx(in.worldPos), dpdy(in.worldPos));
  let nLen = length(n);
  if (nLen > 1e-8) { n = n / nLen; } else { n = vec3f(0.0, 1.0, 0.0); }
  if (dot(n, u.eye - in.worldPos) < 0.0) { n = -n; }

  var col: vec3f;
  if (in.color.r >= 1.5) {
    col = in.color - vec3f(2.0);
  } else {
    let hemi = mix(u.ambGround, u.ambSky, n.y * 0.5 + 0.5);
    let ndl = max(dot(n, u.keyDir), 0.0);
    let light = hemi + u.keyColor * ndl * shadowAt(in.worldPos, n) + pointLights(in.worldPos, n, 0.15);
    col = shoulder(in.color * light);
  }
  return vec4f(clamp(fog(col, in.worldPos), vec3f(0.0), vec3f(1.0)), 1.0);
}

struct LineOut {
  @builtin(position) pos: vec4f,
  @location(0) @interpolate(flat) a: vec2f,
  @location(1) @interpolate(flat) b: vec2f,
  @location(2) @interpolate(flat) radii: vec2f,
  @location(3) @interpolate(flat) color: vec4f,
  @location(4) @interpolate(flat) wa: vec3f,
  @location(5) @interpolate(flat) wb: vec3f,
};

const NEAR_W = 0.05;

fn toPixels(clip: vec4f) -> vec2f {
  let ndc = clip.xy / clip.w;
  return vec2f((ndc.x * 0.5 + 0.5) * u.viewport.x, (0.5 - ndc.y * 0.5) * u.viewport.y);
}

fn radiusPx(width: f32, w: f32) -> f32 {
  return max(0.5 * width * u.pxScale * mix(1.0, u.refDist / max(w, 0.01), u.persp), 0.3);
}

@vertex
fn lineVs(
  @builtin(vertex_index) vi: u32,
  @location(0) a: vec4f,
  @location(1) b: vec4f,
  @location(2) color: vec4f,
) -> LineOut {
  var out: LineOut;
  var ca = u.viewProj * vec4f(mix(a.xyz, u.eye, u.bias), 1.0);
  var cb = u.viewProj * vec4f(mix(b.xyz, u.eye, u.bias), 1.0);
  if (ca.w < NEAR_W && cb.w < NEAR_W) {
    out.pos = vec4f(2.0, 2.0, 2.0, 1.0);
    return out;
  }
  if (ca.w < NEAR_W) { ca = mix(ca, cb, (NEAR_W - ca.w) / (cb.w - ca.w)); }
  if (cb.w < NEAR_W) { cb = mix(cb, ca, (NEAR_W - cb.w) / (ca.w - cb.w)); }

  let pa = toPixels(ca);
  let pb = toPixels(cb);
  let ra = radiusPx(a.w, ca.w);
  let rb = radiusPx(b.w, cb.w);
  var dir = pb - pa;
  let len = length(dir);
  if (len > 1e-4) { dir = dir / len; } else { dir = vec2f(1.0, 0.0); }
  let normal = vec2f(-dir.y, dir.x);
  let pad = max(ra, rb) + 1.5;
  let atB = (vi >> 1u) == 1u;
  let side = f32(vi & 1u) * 2.0 - 1.0;
  var p = pa - dir * pad;
  var z = ca.z / ca.w;
  if (atB) {
    p = pb + dir * pad;
    z = cb.z / cb.w;
  }
  p += normal * side * pad;
  out.pos = vec4f(p.x / u.viewport.x * 2.0 - 1.0, 1.0 - p.y / u.viewport.y * 2.0, z, 1.0);
  out.a = pa;
  out.b = pb;
  out.radii = vec2f(ra, rb);
  out.color = color;
  out.wa = a.xyz;
  out.wb = b.xyz;
  return out;
}

@fragment
fn lineFs(in: LineOut) -> @location(0) vec4f {
  let pa = in.pos.xy - in.a;
  let ba = in.b - in.a;
  let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  let d = length(pa - ba * h) - mix(in.radii.x, in.radii.y, h);
  let alpha = clamp(0.5 - d, 0.0, 1.0) * in.color.a;
  if (alpha < 0.004) { discard; }

  let wp = mix(in.wa, in.wb, h);
  var rgb = in.color.rgb;
  if (rgb.r >= 1.5) {
    rgb = rgb - vec3f(2.0);
  } else if (max(rgb.r, max(rgb.g, rgb.b)) < 0.3) {
    rgb = u.ink;
  } else {
    let up = vec3f(0.0, 1.0, 0.0);
    let light = mix(u.ambGround, u.ambSky, 0.7) + u.keyColor * 0.6 * shadowAt(wp, up) + pointLights(wp, up, 0.7);
    rgb = shoulder(rgb * light);
  }
  return vec4f(clamp(fog(rgb, wp), vec3f(0.0), vec3f(1.0)), alpha);
}
`;

export class WorldWebGPURenderer {
  constructor(device, format, sampleCount = 4, { shadowSize = 2048 } = {}) {
    this.device = device;
    this.format = format;
    this.sampleCount = sampleCount;
    this.shadowSize = shadowSize;
    this.targets = new Map();
    this.fillBuffer = null;
    this.segBuffer = null;
    this.uniforms = new Float32Array(UNIFORM_FLOATS);

    this.uniformBuffer = device.createBuffer({
      size: UNIFORM_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const uniformLayout = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: {} }],
    });
    this.bindGroup = device.createBindGroup({
      layout: uniformLayout,
      entries: [{ binding: 0, resource: { buffer: this.uniformBuffer } }],
    });

    this.shadowTex = device.createTexture({
      size: [shadowSize, shadowSize],
      format: "depth32float",
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    this.shadowView = this.shadowTex.createView();
    const shadowLayout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "depth" } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "comparison" } },
      ],
    });
    this.shadowBindGroup = device.createBindGroup({
      layout: shadowLayout,
      entries: [
        { binding: 0, resource: this.shadowView },
        { binding: 1, resource: device.createSampler({ compare: "less-equal", magFilter: "linear", minFilter: "linear" }) },
      ],
    });

    const fillBuffers = [{
      arrayStride: FILL_STRIDE * 4,
      attributes: [
        { shaderLocation: 0, offset: 0, format: "float32x3" },
        { shaderLocation: 1, offset: 12, format: "float32x3" },
      ],
    }];
    const multisample = { count: sampleCount };
    const uniformOnly = device.createPipelineLayout({ bindGroupLayouts: [uniformLayout] });
    const sceneLayout = device.createPipelineLayout({ bindGroupLayouts: [uniformLayout, shadowLayout] });

    const shadowModule = device.createShaderModule({ code: SHADOW_SHADER });
    this.shadowPipeline = device.createRenderPipeline({
      layout: uniformOnly,
      vertex: { module: shadowModule, entryPoint: "shadowVs", buffers: fillBuffers },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: {
        format: "depth32float",
        depthWriteEnabled: true,
        depthCompare: "less",
        depthBias: 2,
        depthBiasSlopeScale: 2.5,
      },
    });

    const skyModule = device.createShaderModule({ code: SKY_SHADER });
    this.skyPipeline = device.createRenderPipeline({
      layout: uniformOnly,
      vertex: { module: skyModule, entryPoint: "skyVs" },
      fragment: { module: skyModule, entryPoint: "skyFs", targets: [{ format }] },
      primitive: { topology: "triangle-list" },
      depthStencil: { format: "depth24plus", depthWriteEnabled: false, depthCompare: "always" },
      multisample,
    });

    const module = device.createShaderModule({ code: SCENE_SHADER });
    this.fillPipeline = device.createRenderPipeline({
      layout: sceneLayout,
      vertex: { module, entryPoint: "fillVs", buffers: fillBuffers },
      fragment: { module, entryPoint: "fillFs", targets: [{ format }] },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
      multisample,
    });

    this.linePipeline = device.createRenderPipeline({
      layout: sceneLayout,
      vertex: {
        module,
        entryPoint: "lineVs",
        buffers: [{
          arrayStride: SEG_STRIDE * 4,
          stepMode: "instance",
          attributes: [
            { shaderLocation: 0, offset: 0, format: "float32x4" },
            { shaderLocation: 1, offset: 16, format: "float32x4" },
            { shaderLocation: 2, offset: 32, format: "float32x4" },
          ],
        }],
      },
      fragment: {
        module,
        entryPoint: "lineFs",
        targets: [{
          format,
          blend: {
            color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha" },
            alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
          },
        }],
      },
      primitive: { topology: "triangle-strip", cullMode: "none" },
      depthStencil: { format: "depth24plus", depthWriteEnabled: false, depthCompare: "less-equal" },
      multisample,
    });
  }

  attachments(width, height) {
    const key = `${width}x${height}`;
    let t = this.targets.get(key);
    if (!t) {
      if (this.targets.size > 6) {
        for (const old of this.targets.values()) {
          old.color.destroy();
          old.depth.destroy();
        }
        this.targets.clear();
      }
      const size = [width, height];
      const usage = GPUTextureUsage.RENDER_ATTACHMENT;
      const color = this.device.createTexture({ size, format: this.format, sampleCount: this.sampleCount, usage });
      const depth = this.device.createTexture({ size, format: "depth24plus", sampleCount: this.sampleCount, usage });
      t = { color, depth, colorView: color.createView(), depthView: depth.createView() };
      this.targets.set(key, t);
    }
    return t;
  }

  upload(name, data, floats, usage) {
    const bytes = Math.max(floats * 4, 16);
    let buffer = this[name];
    if (!buffer || buffer.size < bytes) {
      if (buffer) buffer.destroy();
      buffer = this.device.createBuffer({ size: Math.ceil((bytes * 1.5) / 4) * 4, usage: usage | GPUBufferUsage.COPY_DST });
      this[name] = buffer;
    }
    if (floats > 0) this.device.queue.writeBuffer(buffer, 0, data.buffer, data.byteOffset, floats * 4);
    return buffer;
  }

  // Static chunks are immutable: upload once per (chunk id, layer version).
  staticBuffers(chunk, version) {
    if (!this.staticCache) this.staticCache = new Map();
    const key = chunk.id;
    let e = this.staticCache.get(key);
    if (e && e.version === version) return e;
    if (e) {
      e.fill?.destroy();
      e.seg?.destroy();
    }
    const make = (data, count, stride) => {
      if (!count) return null;
      const buf = this.device.createBuffer({ size: Math.max(16, count * stride * 4), usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
      this.device.queue.writeBuffer(buf, 0, data.buffer, data.byteOffset, count * stride * 4);
      return buf;
    };
    e = {
      version,
      fill: make(chunk.fills, chunk.fillCount, FILL_STRIDE),
      seg: make(chunk.segs, chunk.segCount, SEG_STRIDE),
      fillCount: chunk.fillCount,
      segCount: chunk.segCount,
    };
    this.staticCache.set(key, e);
    return e;
  }

  writeUniforms(width, height, frame) {
    const u = this.uniforms;
    const env = frame.env;
    u.fill(0);
    u.set(frame.viewProj, 0);
    u.set(frame.invViewProj, 16);
    u.set(frame.lightViewProj, 32);
    u.set(frame.eye, 48);
    u[51] = frame.widthScale * (Math.sqrt(width * height) / Math.sqrt(1920 * 1080));
    u[52] = width;
    u[53] = height;
    u[54] = frame.persp;
    u[55] = frame.refDist;
    u.set(env.keyDir, 56);
    u[59] = 0.004;
    u.set(env.keyColor, 60);
    u[63] = frame.lights.length;
    u.set(env.ambSky, 64);
    u[67] = env.night;
    u.set(env.ambGround, 68);
    u[71] = frame.studio ? 0 : 0.0042;
    u.set(env.zenith, 72);
    u[75] = env.sunVisible;
    u.set(env.horizon, 76);
    u[79] = env.moonVisible;
    u.set(env.ink, 80);
    u[83] = !frame.studio && env.keyColor.some((c) => c > 0.02) ? 1 : 0;
    u.set(env.sunDir, 84);
    u[87] = this.shadowSize;
    u.set(env.moonDir, 88);
    u.set(env.sunColor, 92);
    frame.lights.forEach((l, i) => {
      const o = 96 + i * 8;
      u.set(l.pos, o);
      u[o + 3] = l.radius;
      u[o + 4] = l.color[0] * l.intensity;
      u[o + 5] = l.color[1] * l.intensity;
      u[o + 6] = l.color[2] * l.intensity;
    });
    this.device.queue.writeBuffer(this.uniformBuffer, 0, u);
  }

  render(resolveView, width, height, rawFrame) {
    const { device } = this;
    const frame = withEnvironment(rawFrame);
    this.writeUniforms(width, height, frame);

    const fillBuffer = this.upload("fillBuffer", frame.fills, frame.fillCount * FILL_STRIDE, GPUBufferUsage.VERTEX);
    const segBuffer = this.upload("segBuffer", frame.segs, frame.segCount * SEG_STRIDE, GPUBufferUsage.VERTEX);
    const target = this.attachments(width, height);
    const encoder = device.createCommandEncoder();

    const shadowPass = encoder.beginRenderPass({
      colorAttachments: [],
      depthStencilAttachment: {
        view: this.shadowView,
        depthClearValue: 1,
        depthLoadOp: "clear",
        depthStoreOp: "store",
      },
    });
    const stat = frame.static;
    const casters = stat ? stat.casters.map((c) => this.staticBuffers(c, stat.version)) : [];
    const visible = stat ? stat.visible.map((c) => this.staticBuffers(c, stat.version)) : [];
    if (!frame.studio) {
      shadowPass.setPipeline(this.shadowPipeline);
      shadowPass.setBindGroup(0, this.bindGroup);
      for (const c of casters) {
        if (!c.fill) continue;
        shadowPass.setVertexBuffer(0, c.fill);
        shadowPass.draw(c.fillCount);
      }
      if (frame.fillCount > 0) {
        shadowPass.setVertexBuffer(0, fillBuffer);
        shadowPass.draw(frame.fillCount);
      }
    }
    shadowPass.end();

    const pass = encoder.beginRenderPass({
      colorAttachments: [{
        view: target.colorView,
        resolveTarget: resolveView,
        clearValue: { r: frame.env.horizon[0], g: frame.env.horizon[1], b: frame.env.horizon[2], a: 1 },
        loadOp: "clear",
        storeOp: "discard",
      }],
      depthStencilAttachment: {
        view: target.depthView,
        depthClearValue: 1,
        depthLoadOp: "clear",
        depthStoreOp: "discard",
      },
    });
    pass.setBindGroup(0, this.bindGroup);
    if (!frame.studio) {
      pass.setPipeline(this.skyPipeline);
      pass.draw(3);
    }
    pass.setBindGroup(1, this.shadowBindGroup);
    pass.setPipeline(this.fillPipeline);
    for (const c of visible) {
      if (!c.fill) continue;
      pass.setVertexBuffer(0, c.fill);
      pass.draw(c.fillCount);
    }
    if (frame.fillCount > 0) {
      pass.setVertexBuffer(0, fillBuffer);
      pass.draw(frame.fillCount);
    }
    pass.setPipeline(this.linePipeline);
    for (const c of visible) {
      if (!c.seg) continue;
      pass.setVertexBuffer(0, c.seg);
      pass.draw(4, c.segCount);
    }
    if (frame.segCount > 0) {
      pass.setVertexBuffer(0, segBuffer);
      pass.draw(4, frame.segCount);
    }
    pass.end();
    device.queue.submit([encoder.finish()]);
  }
}
