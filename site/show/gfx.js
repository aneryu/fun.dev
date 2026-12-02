// WebGPU renderer for the line show: paper-coloured fills that write depth, then ink strokes drawn
// as screen-space capsules that test against that depth. One renderer per target format.

const SHADER = /* wgsl */ `
struct Uniforms {
  viewProj: mat4x4f,
  eye: vec3f,
  pxScale: f32,
  viewport: vec2f,
  persp: f32,
  refDist: f32,
  bias: f32,
};
@group(0) @binding(0) var<uniform> u: Uniforms;

struct FillOut {
  @builtin(position) pos: vec4f,
  @location(0) color: vec3f,
};

@vertex
fn fillVs(@location(0) pos: vec3f, @location(1) color: vec3f) -> FillOut {
  var out: FillOut;
  out.pos = u.viewProj * vec4f(pos, 1.0);
  out.color = color;
  return out;
}

@fragment
fn fillFs(in: FillOut) -> @location(0) vec4f {
  return vec4f(in.color, 1.0);
}

struct LineOut {
  @builtin(position) pos: vec4f,
  @location(0) @interpolate(flat) a: vec2f,
  @location(1) @interpolate(flat) b: vec2f,
  @location(2) @interpolate(flat) radii: vec2f,
  @location(3) @interpolate(flat) color: vec4f,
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
  // Pull both ends a little toward the eye so a stroke lying on a surface wins the depth test.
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
  return vec4f(in.color.rgb, alpha);
}
`;

// Captions and other flat graphics are drawn with the 2D canvas API and laid over the picture.
const OVERLAY_SHADER = /* wgsl */ `
@group(0) @binding(0) var image: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
struct Out { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) vi: u32) -> Out {
  var out: Out;
  let p = vec2f(f32((vi << 1u) & 2u), f32(vi & 2u));
  out.pos = vec4f(p * 2.0 - 1.0, 0.0, 1.0);
  out.uv = vec2f(p.x, 1.0 - p.y);
  return out;
}
@fragment fn fs(in: Out) -> @location(0) vec4f { return textureSample(image, smp, in.uv); }
`;

const UNIFORM_BYTES = 112;
export const FILL_STRIDE = 6; // floats: position, colour
export const SEG_STRIDE = 12; // floats: a.xyz + width, b.xyz + width, rgba

export async function requestDevice() {
  if (typeof navigator === "undefined" || !navigator.gpu) return null;
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) return null;
  return adapter.requestDevice();
}

export class LineRenderer {
  constructor(device, format, sampleCount = 4) {
    this.device = device;
    this.format = format;
    this.sampleCount = sampleCount;
    this.targets = new Map();
    this.fillBuffer = null;
    this.segBuffer = null;

    const module = device.createShaderModule({ code: SHADER });
    this.uniformBuffer = device.createBuffer({
      size: UNIFORM_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const bindLayout = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: {} }],
    });
    this.bindGroup = device.createBindGroup({
      layout: bindLayout,
      entries: [{ binding: 0, resource: { buffer: this.uniformBuffer } }],
    });
    const layout = device.createPipelineLayout({ bindGroupLayouts: [bindLayout] });
    const multisample = { count: sampleCount };

    this.fillPipeline = device.createRenderPipeline({
      layout,
      vertex: {
        module,
        entryPoint: "fillVs",
        buffers: [{
          arrayStride: FILL_STRIDE * 4,
          attributes: [
            { shaderLocation: 0, offset: 0, format: "float32x3" },
            { shaderLocation: 1, offset: 12, format: "float32x3" },
          ],
        }],
      },
      fragment: { module, entryPoint: "fillFs", targets: [{ format }] },
      primitive: { topology: "triangle-list", cullMode: "none" },
      depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
      multisample,
    });

    this.linePipeline = device.createRenderPipeline({
      layout,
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

    const overlayModule = device.createShaderModule({ code: OVERLAY_SHADER });
    this.overlayPipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: { module: overlayModule, entryPoint: "vs" },
      fragment: {
        module: overlayModule,
        entryPoint: "fs",
        targets: [{ format, blend: { color: { srcFactor: "one", dstFactor: "one-minus-src-alpha" }, alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" } } }],
      },
      primitive: { topology: "triangle-list" },
    });
    this.overlaySampler = device.createSampler({ magFilter: "linear", minFilter: "linear" });
    this.overlays = new Map();
  }

  // frame.overlay(ctx, width, height) paints onto a transparent 2D canvas the size of the picture.
  drawOverlay(resolveView, width, height, paint) {
    const { device } = this;
    const key = `${width}x${height}`;
    let o = this.overlays.get(key);
    if (!o) {
      const canvas = new OffscreenCanvas(width, height);
      const texture = device.createTexture({
        size: [width, height],
        format: "rgba8unorm",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      });
      const bindGroup = device.createBindGroup({
        layout: this.overlayPipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: texture.createView() }, { binding: 1, resource: this.overlaySampler }],
      });
      o = { canvas, ctx: canvas.getContext("2d"), texture, bindGroup };
      this.overlays.set(key, o);
    }
    o.ctx.clearRect(0, 0, width, height);
    paint(o.ctx, width, height);
    // The quick way hands the canvas straight to the GPU. Some browsers refuse; then the pixels
    // are read back and uploaded by hand (with alpha multiplied in, as the blend expects).
    if (!this.overlayByHand) {
      try {
        device.queue.copyExternalImageToTexture({ source: o.canvas }, { texture: o.texture, premultipliedAlpha: true }, [width, height]);
      } catch {
        this.overlayByHand = true;
      }
    }
    if (this.overlayByHand) {
      const pixels = o.ctx.getImageData(0, 0, width, height).data;
      for (let i = 0; i < pixels.length; i += 4) {
        const a = pixels[i + 3];
        if (a === 255 || a === 0) continue;
        pixels[i] = (pixels[i] * a) / 255;
        pixels[i + 1] = (pixels[i + 1] * a) / 255;
        pixels[i + 2] = (pixels[i + 2] * a) / 255;
      }
      device.queue.writeTexture({ texture: o.texture }, pixels, { bytesPerRow: width * 4 }, [width, height]);
    }
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view: resolveView, loadOp: "load", storeOp: "store" }] });
    pass.setPipeline(this.overlayPipeline);
    pass.setBindGroup(0, o.bindGroup);
    pass.draw(3);
    pass.end();
    device.queue.submit([encoder.finish()]);
  }

  // Multisample colour and depth attachments, cached per size.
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

  // frame: { viewProj, eye, paper, fills, fillCount, segs, segCount, widthScale, persp, refDist }
  render(resolveView, width, height, frame) {
    const { device } = this;
    const uniforms = new Float32Array(UNIFORM_BYTES / 4);
    uniforms.set(frame.viewProj, 0);
    uniforms.set(frame.eye, 16);
    uniforms[19] = frame.widthScale * (Math.sqrt(width * height) / Math.sqrt(1920 * 1080));
    uniforms[20] = width;
    uniforms[21] = height;
    uniforms[22] = frame.persp;
    uniforms[23] = frame.refDist;
    uniforms[24] = 0.004;
    device.queue.writeBuffer(this.uniformBuffer, 0, uniforms);

    const fillBuffer = this.upload("fillBuffer", frame.fills, frame.fillCount * FILL_STRIDE, GPUBufferUsage.VERTEX);
    const segBuffer = this.upload("segBuffer", frame.segs, frame.segCount * SEG_STRIDE, GPUBufferUsage.VERTEX);
    const target = this.attachments(width, height);

    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [{
        view: target.colorView,
        resolveTarget: resolveView,
        clearValue: { r: frame.paper[0], g: frame.paper[1], b: frame.paper[2], a: 1 },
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
    if (frame.fillCount > 0) {
      pass.setPipeline(this.fillPipeline);
      pass.setVertexBuffer(0, fillBuffer);
      pass.draw(frame.fillCount);
    }
    if (frame.segCount > 0) {
      pass.setPipeline(this.linePipeline);
      pass.setVertexBuffer(0, segBuffer);
      pass.draw(4, frame.segCount);
    }
    pass.end();
    device.queue.submit([encoder.finish()]);
    if (frame.overlay && typeof OffscreenCanvas !== "undefined") this.drawOverlay(resolveView, width, height, frame.overlay);
  }
}

// Offscreen target with RGBA readback, for deterministic export.
export class FrameGrabber {
  constructor(device, width, height) {
    this.device = device;
    this.width = width;
    this.height = height;
    this.format = "rgba8unorm";
    this.texture = device.createTexture({
      size: [width, height],
      format: this.format,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });
    this.view = this.texture.createView();
    this.bytesPerRow = Math.ceil((width * 4) / 256) * 256;
    this.buffer = device.createBuffer({
      size: this.bytesPerRow * height,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
  }

  async read() {
    const { device, width, height, bytesPerRow } = this;
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture: this.texture }, { buffer: this.buffer, bytesPerRow }, [width, height]);
    device.queue.submit([encoder.finish()]);
    await this.buffer.mapAsync(GPUMapMode.READ);
    const padded = new Uint8Array(this.buffer.getMappedRange());
    const out = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
      out.set(padded.subarray(y * bytesPerRow, y * bytesPerRow + width * 4), y * width * 4);
    }
    this.buffer.unmap();
    return out;
  }
}
