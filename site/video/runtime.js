import {
  SHADER_UNIFORM_BYTES,
  buildShaderWGSL,
  computeFrameInfo,
  packShaderUniforms,
  resolveVideoConfig,
  validateVideoModule,
} from "./protocol.js";

const BLIT_WGSL = /* wgsl */ `
@group(0) @binding(0) var srcSampler: sampler;
@group(0) @binding(1) var srcTex: texture_2d<f32>;

struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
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
  out.pos = vec4f(p, 0.0, 1.0);
  out.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

@fragment
fn fsMain(in: VsOut) -> @location(0) vec4f {
  return textureSample(srcTex, srcSampler, in.uv);
}
`;

export const OFFSCREEN_FORMAT = "rgba8unorm";

function align256(bytes) {
  return Math.ceil(bytes / 256) * 256;
}

async function assertShaderCompiled(shaderModule, label) {
  if (typeof shaderModule.getCompilationInfo !== "function") return;
  const info = await shaderModule.getCompilationInfo();
  const errors = info.messages.filter((m) => m.type === "error");
  if (errors.length > 0) {
    const details = errors.map((e) => `L${e.lineNum}:${e.linePos} ${e.message}`).join("\n");
    throw new Error(`WGSL compilation error in ${label}:\n${details}`);
  }
}

async function requestWebGPUAdapterSafe() {
  if (typeof navigator === "undefined" || !navigator.gpu) return null;
  // Android Chrome can return null for explicit high-performance on some drivers — retry with default options!
  const attempts = [
    () => navigator.gpu.requestAdapter({ powerPreference: "high-performance" }),
    () => navigator.gpu.requestAdapter(),
    () => navigator.gpu.requestAdapter({ forceFallbackAdapter: true }),
  ];
  for (const fn of attempts) {
    try {
      const adapter = await fn();
      if (adapter) return adapter;
    } catch {
      // Try next option
    }
  }
  return null;
}

function getWebGL2ContextSafe(canvas) {
  const attrs = [
    { antialias: true, alpha: false, depth: true, preserveDrawingBuffer: true, powerPreference: "high-performance" },
    { antialias: false, alpha: false, depth: true, preserveDrawingBuffer: true },
  ];
  for (const opt of attrs) {
    try {
      const gl = canvas.getContext("webgl2", opt);
      if (gl) return gl;
    } catch {
      // Try simpler attributes
    }
  }
  return null;
}

export class WebGPUVideoRuntime {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.onError = callbacks.onError || (() => {});

    this.backend = null; // "webgpu" | "webgl2"
    this.adapter = null;
    this.device = null;
    this.context = null;
    this.gl = null;
    this.presentationFormat = "bgra8unorm";

    this.blitPipeline = null;
    this.blitSampler = null;
    this.blitBindGroup = null;

    this.video = null;
    this.config = null;
    this.frameTexture = null;
    this.frameTextureView = null;
    this.readbackBuffer = null;
    this.readbackBytesPerRow = 0;

    // Mode "shader" resources (WebGPU)
    this.shaderPipeline = null;
    this.shaderUniformBuffer = null;
    this.shaderBindGroup = null;
    this.shaderUniformScratch = new Float32Array(SHADER_UNIFORM_BYTES / 4);

    // Mode "webgpu" resources (supports both WebGPU & WebGL2 fallback!)
    this.customContext = null;
    this.customState = null;

    this.currentFrame = 0;
    this.directorState = null;
    this._renderQueue = Promise.resolve();
  }

  setDirectorState(directorState) {
    this.directorState = directorState;
  }

  resizeViewport(newWidth, newHeight) {
    const task = this._renderQueue.then(() => this._resizeViewportNow(newWidth, newHeight));
    this._renderQueue = task.catch(() => {});
    return task;
  }

  _resizeViewportNow(newWidth, newHeight) {
    if (!this.backend || !this.config) return;
    const w = Math.max(64, Math.round(newWidth));
    const h = Math.max(64, Math.round(newHeight));
    if (this.config.width === w && this.config.height === h) return;

    this.config = { ...this.config, width: w, height: h };
    this.canvas.width = w;
    this.canvas.height = h;
    if (this.customContext) {
      this.customContext.width = w;
      this.customContext.height = h;
    }

    if (this.backend === "webgpu") {
      if (this.frameTexture) this.frameTexture.destroy();
      if (this.readbackBuffer) this.readbackBuffer.destroy();
      this.frameTexture = this.device.createTexture({
        label: `frame-target-${this.video.id}`,
        size: [w, h, 1],
        format: OFFSCREEN_FORMAT,
        usage:
          GPUTextureUsage.RENDER_ATTACHMENT |
          GPUTextureUsage.TEXTURE_BINDING |
          GPUTextureUsage.COPY_SRC,
      });
      this.frameTextureView = this.frameTexture.createView();
      this.readbackBytesPerRow = align256(w * 4);
      this.readbackBuffer = this.device.createBuffer({
        label: `frame-readback-${this.video.id}`,
        size: this.readbackBytesPerRow * h,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      });
      this.blitBindGroup = this.device.createBindGroup({
        label: `blit-bg-${this.video.id}`,
        layout: this.blitPipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: this.blitSampler },
          { binding: 1, resource: this.frameTextureView },
        ],
      });
      this.customState?.renderer?.resize?.(w, h);
    }
  }

  async init({ preferBackend = null } = {}) {
    if (preferBackend !== "webgl2") {
      const wgResult = await this._tryInitWebGPU();
      if (wgResult.ok) return wgResult;
    }

    const glResult = this._tryInitWebGL2();
    if (glResult.ok) return glResult;

    return { ok: false, reason: "unsupported" };
  }

  async _tryInitWebGPU() {
    try {
      const adapter = await requestWebGPUAdapterSafe();
      if (!adapter) return { ok: false, reason: "no-adapter" };

      const device = await adapter.requestDevice();
      const context = this.canvas.getContext("webgpu");
      if (!context) {
        device.destroy();
        return { ok: false, reason: "no-context" };
      }

      const presentationFormat = navigator.gpu.getPreferredCanvasFormat();
      context.configure({
        device,
        format: presentationFormat,
        alphaMode: "opaque",
      });

      const blitModule = device.createShaderModule({ label: "fun-video-blit", code: BLIT_WGSL });
      await assertShaderCompiled(blitModule, "blit");

      const blitPipeline = device.createRenderPipeline({
        label: "fun-video-blit-pipeline",
        layout: "auto",
        vertex: { module: blitModule, entryPoint: "vsMain" },
        fragment: {
          module: blitModule,
          entryPoint: "fsMain",
          targets: [{ format: presentationFormat }],
        },
        primitive: { topology: "triangle-list" },
      });

      this.backend = "webgpu";
      this.adapter = adapter;
      this.device = device;
      this.context = context;
      this.presentationFormat = presentationFormat;
      this.blitPipeline = blitPipeline;
      this.blitSampler = device.createSampler({ magFilter: "linear", minFilter: "linear" });

      this.device.addEventListener("uncapturederror", (event) => {
        const msg = event?.error?.message || "WebGPU uncaptured error";
        this.onError(msg);
      });

      return { ok: true, backend: "webgpu", adapterInfo: adapter.info || null };
    } catch {
      return { ok: false, reason: "webgpu-init-failed" };
    }
  }

  _tryInitWebGL2() {
    const gl = getWebGL2ContextSafe(this.canvas);
    if (!gl) return { ok: false, reason: "no-webgl2" };
    this.backend = "webgl2";
    this.gl = gl;
    return { ok: true, backend: "webgl2" };
  }

  _disposeVideoResources() {
    if (this.video && this.video.mode === "webgpu" && typeof this.video.dispose === "function") {
      try {
        this.video.dispose(this.customContext, this.customState);
      } catch (err) {
        this.onError(err.message);
      }
    }
    this.customContext = null;
    this.customState = null;

    this.shaderPipeline = null;
    this.shaderBindGroup = null;
    if (this.shaderUniformBuffer) {
      this.shaderUniformBuffer.destroy();
      this.shaderUniformBuffer = null;
    }

    this.blitBindGroup = null;
    if (this.frameTexture) {
      this.frameTexture.destroy();
      this.frameTexture = null;
      this.frameTextureView = null;
    }
    if (this.readbackBuffer) {
      this.readbackBuffer.destroy();
      this.readbackBuffer = null;
      this.readbackBytesPerRow = 0;
    }
  }

  async loadVideo(video, overrides = {}) {
    if (!this.backend) {
      throw new Error("WebGPUVideoRuntime must be initialized before loading a video.");
    }
    const validationErrors = validateVideoModule(video);
    if (validationErrors.length > 0) {
      throw new Error(validationErrors.join(" "));
    }

    await this._renderQueue;
    this._disposeVideoResources();

    const cfg = resolveVideoConfig(video, overrides);
    this.video = video;
    this.config = cfg;
    this.currentFrame = 0;

    this.canvas.width = cfg.width;
    this.canvas.height = cfg.height;

    if (this.backend === "webgl2") {
      if (video.mode !== "webgpu") {
        throw new Error("Shader-only WGSL videos require WebGPU.");
      }
      this.customContext = {
        backend: "webgl2",
        gl: this.gl,
        width: cfg.width,
        height: cfg.height,
        fps: cfg.fps,
        duration: cfg.duration,
        totalFrames: cfg.totalFrames,
        seed: cfg.seed,
      };
      this.customState = await video.setup(this.customContext);
      return cfg;
    }

    // WebGPU path
    this.context.configure({
      device: this.device,
      format: this.presentationFormat,
      alphaMode: "opaque",
    });

    this.frameTexture = this.device.createTexture({
      label: `frame-target-${video.id}`,
      size: [cfg.width, cfg.height, 1],
      format: OFFSCREEN_FORMAT,
      usage:
        GPUTextureUsage.RENDER_ATTACHMENT |
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_SRC,
    });
    this.frameTextureView = this.frameTexture.createView();

    this.readbackBytesPerRow = align256(cfg.width * 4);
    this.readbackBuffer = this.device.createBuffer({
      label: `frame-readback-${video.id}`,
      size: this.readbackBytesPerRow * cfg.height,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });

    this.blitBindGroup = this.device.createBindGroup({
      label: `blit-bg-${video.id}`,
      layout: this.blitPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: this.blitSampler },
        { binding: 1, resource: this.frameTextureView },
      ],
    });

    if (video.mode === "shader") {
      const fullWgsl = buildShaderWGSL(video.fragment);
      const shaderModule = this.device.createShaderModule({
        label: `video-shader-${video.id}`,
        code: fullWgsl,
      });
      await assertShaderCompiled(shaderModule, video.id);

      this.shaderPipeline = this.device.createRenderPipeline({
        label: `video-shader-pipeline-${video.id}`,
        layout: "auto",
        vertex: { module: shaderModule, entryPoint: "vsMain" },
        fragment: {
          module: shaderModule,
          entryPoint: "fsMain",
          targets: [{ format: OFFSCREEN_FORMAT }],
        },
        primitive: { topology: "triangle-list" },
      });

      this.shaderUniformBuffer = this.device.createBuffer({
        label: `video-uniforms-${video.id}`,
        size: SHADER_UNIFORM_BYTES,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });

      this.shaderBindGroup = this.device.createBindGroup({
        label: `video-shader-bg-${video.id}`,
        layout: this.shaderPipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: this.shaderUniformBuffer } }],
      });
    } else {
      this.customContext = {
        backend: "webgpu",
        device: this.device,
        format: OFFSCREEN_FORMAT,
        width: cfg.width,
        height: cfg.height,
        fps: cfg.fps,
        duration: cfg.duration,
        totalFrames: cfg.totalFrames,
        seed: cfg.seed,
        assertShaderCompiled,
      };
      this.customState = await video.setup(this.customContext);
    }

    return cfg;
  }

  renderFrame(frameIndex, options = {}) {
    const task = this._renderQueue.then(() => this._renderFrameNow(frameIndex, options));
    this._renderQueue = task.catch(() => {});
    return task;
  }

  async _renderFrameNow(frameIndex, { present = true, waitGpu = false, timeOverride = null } = {}) {
    if (!this.backend || !this.video || !this.config) {
      throw new Error("No video loaded in WebGPUVideoRuntime.");
    }

    const frameInfo = computeFrameInfo(this.video, frameIndex, this.config);
    if (Number.isFinite(timeOverride)) {
      frameInfo.time = timeOverride;
    }
    frameInfo.director = this.directorState;
    this.currentFrame = frameInfo.frame;

    if (this.backend === "webgl2") {
      await this.video.render(
        {
          ...this.customContext,
          state: this.customState,
        },
        frameInfo
      );
      if (waitGpu) this.gl.finish();
      return frameInfo;
    }

    const encoder = this.device.createCommandEncoder({
      label: `frame-${this.video.id}-${frameInfo.frame}`,
    });

    if (this.video.mode === "shader") {
      packShaderUniforms(frameInfo, this.shaderUniformScratch);
      this.device.queue.writeBuffer(this.shaderUniformBuffer, 0, this.shaderUniformScratch);

      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: this.frameTextureView,
            loadOp: "clear",
            storeOp: "store",
            clearValue: { r: 0.086, g: 0.078, b: 0.059, a: 1 },
          },
        ],
      });
      pass.setPipeline(this.shaderPipeline);
      pass.setBindGroup(0, this.shaderBindGroup);
      pass.draw(3);
      pass.end();
    } else {
      await this.video.render(
        {
          ...this.customContext,
          encoder,
          targetTexture: this.frameTexture,
          targetView: this.frameTextureView,
          state: this.customState,
        },
        frameInfo
      );
    }

    if (present) {
      const swapView = this.context.getCurrentTexture().createView();
      const blitPass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: swapView,
            loadOp: "clear",
            storeOp: "store",
            clearValue: { r: 0.086, g: 0.078, b: 0.059, a: 1 },
          },
        ],
      });
      blitPass.setPipeline(this.blitPipeline);
      blitPass.setBindGroup(0, this.blitBindGroup);
      blitPass.draw(3);
      blitPass.end();
    }

    this.device.queue.submit([encoder.finish()]);
    if (waitGpu) {
      await this.device.queue.onSubmittedWorkDone();
    }
    return frameInfo;
  }

  async readFrameRGBA() {
    if (!this.config) {
      throw new Error("No rendered frame available for readback.");
    }
    const { width, height } = this.config;

    if (this.backend === "webgl2") {
      const raw = new Uint8Array(width * height * 4);
      this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
      this.gl.readPixels(0, 0, width, height, this.gl.RGBA, this.gl.UNSIGNED_BYTE, raw);
      // Flip WebGL bottom-up rows to standard top-down RGBA
      const rowBytes = width * 4;
      const flipped = new Uint8Array(width * height * 4);
      for (let y = 0; y < height; y++) {
        const srcOff = (height - 1 - y) * rowBytes;
        flipped.set(raw.subarray(srcOff, srcOff + rowBytes), y * rowBytes);
      }
      return flipped;
    }

    if (!this.device || !this.frameTexture || !this.readbackBuffer) {
      throw new Error("No WebGPU frame available for readback.");
    }
    const encoder = this.device.createCommandEncoder({ label: "frame-readback" });
    encoder.copyTextureToBuffer(
      { texture: this.frameTexture },
      {
        buffer: this.readbackBuffer,
        bytesPerRow: this.readbackBytesPerRow,
        rowsPerImage: height,
      },
      [width, height, 1]
    );
    this.device.queue.submit([encoder.finish()]);

    await this.readbackBuffer.mapAsync(GPUMapMode.READ);
    const mapped = new Uint8Array(this.readbackBuffer.getMappedRange());
    const rowBytes = width * 4;
    const tight = new Uint8Array(rowBytes * height);
    if (this.readbackBytesPerRow === rowBytes) {
      tight.set(mapped.subarray(0, tight.byteLength));
    } else {
      for (let y = 0; y < height; y++) {
        const srcOffset = y * this.readbackBytesPerRow;
        tight.set(mapped.subarray(srcOffset, srcOffset + rowBytes), y * rowBytes);
      }
    }
    this.readbackBuffer.unmap();
    return tight;
  }

  async capturePNGBlob(frameIndex = this.currentFrame) {
    await this.renderFrame(frameIndex, { present: true, waitGpu: true });
    const rgba = await this.readFrameRGBA();
    const { width, height } = this.config;
    const offscreen = document.createElement("canvas");
    offscreen.width = width;
    offscreen.height = height;
    const ctx2d = offscreen.getContext("2d");
    const imgData = new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength), width, height);
    ctx2d.putImageData(imgData, 0, 0);
    return new Promise((resolve, reject) => {
      offscreen.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to encode PNG snapshot."));
      }, "image/png");
    });
  }

  dispose() {
    this._disposeVideoResources();
    if (this.device) {
      this.device.destroy();
      this.device = null;
    }
  }
}
