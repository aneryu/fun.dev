// Shared deterministic frame contract, validation, and WGSL shader wrapper.
// Pure ES module with zero DOM/WebGPU dependencies so it runs in both browser and Node tests.

export const SHADER_UNIFORM_BYTES = 32; // 8 x f32 (resolution.xy, time, duration, progress, frame, fps, seed)

export const SHADER_HEADER_WGSL = /* wgsl */ `
struct Uniforms {
  resolution: vec2f,
  time: f32,
  duration: f32,
  progress: f32,
  frame: f32,
  fps: f32,
  seed: f32,
};

@group(0) @binding(0) var<uniform> u: Uniforms;

struct VertexOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vsMain(@builtin(vertex_index) vid: u32) -> VertexOut {
  var positions = array<vec2f, 3>(
    vec2f(-1.0, -1.0),
    vec2f(3.0, -1.0),
    vec2f(-1.0, 3.0),
  );
  let p = positions[vid];
  var out: VertexOut;
  out.pos = vec4f(p, 0.0, 1.0);
  // Cartesian UV: (0, 0) bottom-left -> (1, 1) top-right
  out.uv = p * 0.5 + vec2f(0.5, 0.5);
  return out;
}
`;

const DEFAULT_FRAGMENT_ENTRY = /* wgsl */ `
@fragment
fn fsMain(in: VertexOut) -> @location(0) vec4f {
  return shade(in.uv);
}
`;

export function buildShaderWGSL(fragmentSource) {
  if (typeof fragmentSource !== "string" || !fragmentSource.trim()) {
    throw new Error("Shader video module requires a non-empty WGSL `fragment` string.");
  }
  const hasCustomFsMain = /@fragment\b[\s\S]*?\bfn\s+fsMain\b/.test(fragmentSource);
  return hasCustomFsMain
    ? `${SHADER_HEADER_WGSL}\n${fragmentSource}\n`
    : `${SHADER_HEADER_WGSL}\n${fragmentSource}\n${DEFAULT_FRAGMENT_ENTRY}`;
}

export function resolveVideoConfig(video, overrides = {}) {
  const width = Math.max(16, Math.round(Number(overrides.width ?? video.width) || 1280));
  const height = Math.max(16, Math.round(Number(overrides.height ?? video.height) || 720));
  const fps = Math.max(1, Math.round(Number(overrides.fps ?? video.fps) || 30));
  const duration = Math.max(0.1, Number(overrides.duration ?? video.duration) || 6);
  const seed = Number.isFinite(Number(overrides.seed ?? video.seed))
    ? Number(overrides.seed ?? video.seed)
    : 1;
  const totalFrames = Math.max(1, Math.round(duration * fps));
  return { width, height, fps, duration, seed, totalFrames };
}

export function computeFrameInfo(video, frameIndex, overrides = {}) {
  const cfg = resolveVideoConfig(video, overrides);
  const clampedFrame = Math.min(cfg.totalFrames - 1, Math.max(0, Math.floor(Number(frameIndex) || 0)));
  const dt = 1 / cfg.fps;
  const time = clampedFrame * dt;
  const progress = cfg.totalFrames > 0 ? clampedFrame / cfg.totalFrames : 0;

  return {
    frame: clampedFrame,
    totalFrames: cfg.totalFrames,
    fps: cfg.fps,
    time,
    dt,
    duration: cfg.duration,
    progress,
    seed: cfg.seed,
    width: cfg.width,
    height: cfg.height,
  };
}

export function packShaderUniforms(frameInfo, target = new Float32Array(8)) {
  target[0] = frameInfo.width;
  target[1] = frameInfo.height;
  target[2] = frameInfo.time;
  target[3] = frameInfo.duration;
  target[4] = frameInfo.progress;
  target[5] = frameInfo.frame;
  target[6] = frameInfo.fps;
  target[7] = frameInfo.seed;
  return target;
}

export function formatTimecode(frameIndex, fps) {
  const safeFps = Math.max(1, Math.round(Number(fps) || 30));
  const safeFrame = Math.max(0, Math.floor(Number(frameIndex) || 0));
  const totalSeconds = Math.floor(safeFrame / safeFps);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const remFrames = safeFrame % safeFps;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}:${String(remFrames).padStart(2, "0")}`;
}

export function validateVideoModule(video) {
  const errors = [];
  if (!video || typeof video !== "object") {
    return ["Video module must export an object."];
  }
  if (!video.id || typeof video.id !== "string" || !/^[a-z0-9-]+$/.test(video.id)) {
    errors.push(`Invalid video id: ${String(video.id)} (use lowercase a-z, 0-9, and -).`);
  }
  if (!video.title || (typeof video.title !== "string" && typeof video.title !== "object")) {
    errors.push(`Video "${video.id}" requires a title string or { en, zh } object.`);
  }
  if (video.mode !== "shader" && video.mode !== "webgpu") {
    errors.push(`Video "${video.id}" mode must be "shader" or "webgpu".`);
  }
  for (const field of ["width", "height", "fps", "duration"]) {
    if (!Number.isFinite(Number(video[field])) || Number(video[field]) <= 0) {
      errors.push(`Video "${video.id}" requires a positive number for ${field}.`);
    }
  }
  if (video.mode === "shader") {
    if (typeof video.fragment !== "string" || !video.fragment.trim()) {
      errors.push(`Shader video "${video.id}" requires a non-empty WGSL fragment string.`);
    }
  } else if (video.mode === "webgpu") {
    if (typeof video.setup !== "function" || typeof video.render !== "function") {
      errors.push(`WebGPU video "${video.id}" requires setup(ctx) and render(ctx, frameInfo) functions.`);
    }
  }
  if (video.audio !== undefined && video.audio !== null && typeof video.audio !== "object" && typeof video.audio !== "function") {
    errors.push(`Video "${video.id}" optional audio hook must be an object, function, or null.`);
  }
  return errors;
}
