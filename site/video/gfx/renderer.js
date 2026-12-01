// Unleashed Native WebGPU Cinema Look-Dev Renderer:
//   - @compute GPU Multi-Directional Gerstner Ocean Spectrum & Folding Foam (256x256 rgba16float)
//   - @compute GPU Prefiltered GGX IBL Environment Map & Diffuse Sky+Sea Irradiance (256x128 rgba16float, 6 mips)
//   - 2048x2048 3x3 PCF Shadow Map + Planar Mirror Reflection Pass
//   - True Screen-Space Water Refraction (rgba16float color + depth32float copy -> Snell refraction & Beer-Lambert depth!)
//   - Multi-Level Separable Gaussian HDR Bloom (half + quarter res) + 12-Tap Horizon GTAO + Lens DoF + AgX Filmic
//   - Live viewport resize(w, h) for full-bleed 100vw x 100vh browser Look-Dev + WebGL2 graceful fallback

import { VERTEX_STRIDE } from "./mesh.js";
import { createLookDevTexturePack } from "./textures.js";
import { createWebGL2CinemaRenderer } from "./renderer-webgl2.js";
import { createFFTOceanSystem } from "./ocean-fft.js";
import {
  BLOOM_BLUR_WGSL,
  BLOOM_EXTRACT_WGSL,
  DEPTH_PREPASS_WGSL,
  FOLIAGE_SHADOW_WGSL,
  FOLIAGE_WGSL,
  IBL_BAKE_MIP0_WGSL,
  IBL_PREFILTER_WGSL,
  LEAF_INSTANCE_FLOATS,
  MESH_WGSL,
  POST_WGSL,
  SCENE_UNIFORM_FLOATS,
  SHADOW_WGSL,
  SKY_WGSL,
  WATER_WGSL,
} from "./shaders.js";

const MODEL_UNIFORM_ALIGN = 256;
const MAX_DRAW_OBJECTS = 128;
const IBL_W = 256;
const IBL_H = 128;
const IBL_MIPS = 6;
const OCEAN_TEX_SIZE = 256;

function buildOceanGrid(device, divisions) {
  const verts = [];
  const indices = [];
  for (let iz = 0; iz <= divisions; iz++) {
    const gz = (iz / divisions) * 2 - 1;
    for (let ix = 0; ix <= divisions; ix++) {
      const gx = (ix / divisions) * 2 - 1;
      verts.push(gx, gz);
    }
  }
  const row = divisions + 1;
  for (let iz = 0; iz < divisions; iz++) {
    for (let ix = 0; ix < divisions; ix++) {
      const a = iz * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, d, a, d, b);
    }
  }

  const vData = new Float32Array(verts);
  const iData = new Uint32Array(indices);
  const vertexBuffer = device.createBuffer({
    label: "ocean-grid-vb",
    size: vData.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(vertexBuffer, 0, vData);

  const indexBuffer = device.createBuffer({
    label: "ocean-grid-ib",
    size: iData.byteLength,
    usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(indexBuffer, 0, iData);

  return {
    vertexBuffer,
    indexBuffer,
    indexCount: iData.length,
    destroy() {
      vertexBuffer.destroy();
      indexBuffer.destroy();
    },
  };
}

export async function createWebGPUCinemaRenderer({ device, format, width, height, assertShaderCompiled }) {
  const shadowSize = Math.min(4096, device.limits.maxTextureDimension2D || 4096);
  const oceanDivs = 224;
  const hdrFormat = "rgba16float";
  const depthFormat = "depth32float";

  // Compile all Compute + Render WGSL shader modules in parallel + initialize 6-Cascade Tessendorf FFT Ocean!
  const mods = {
    iblMip0: device.createShaderModule({ label: "cinema-ibl-mip0", code: IBL_BAKE_MIP0_WGSL }),
    iblPrefilter: device.createShaderModule({ label: "cinema-ibl-prefilter", code: IBL_PREFILTER_WGSL }),
    shadow: device.createShaderModule({ label: "cinema-shadow", code: SHADOW_WGSL }),
    depthPrepass: device.createShaderModule({ label: "cinema-depth-prepass", code: DEPTH_PREPASS_WGSL }),
    foliageShadow: device.createShaderModule({ label: "cinema-foliage-shadow", code: FOLIAGE_SHADOW_WGSL }),
    sky: device.createShaderModule({ label: "cinema-sky", code: SKY_WGSL }),
    mesh: device.createShaderModule({ label: "cinema-mesh", code: MESH_WGSL }),
    foliage: device.createShaderModule({ label: "cinema-foliage", code: FOLIAGE_WGSL }),
    water: device.createShaderModule({ label: "cinema-water", code: WATER_WGSL }),
    bloomExtract: device.createShaderModule({ label: "cinema-bloom-extract", code: BLOOM_EXTRACT_WGSL }),
    bloomBlur: device.createShaderModule({ label: "cinema-bloom-blur", code: BLOOM_BLUR_WGSL }),
    post: device.createShaderModule({ label: "cinema-post", code: POST_WGSL }),
  };

  const [fftOcean] = await Promise.all([
    createFFTOceanSystem(device, assertShaderCompiled),
    ...Object.entries(mods).map(([name, mod]) => assertShaderCompiled(mod, `cinema-${name}`)),
  ]);

  // =========================================================================
  // 1. BIND GROUP LAYOUTS
  // =========================================================================
  const modelBGL = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform", hasDynamicOffset: true } }],
  });

  const sceneOnlyBGL = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } }],
  });

  const iblMip0BGL = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, storageTexture: { access: "write-only", format: "rgba16float" } },
    ],
  });

  const iblPrefilterBGL = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, sampler: { type: "filtering" } },
      { binding: 2, visibility: GPUShaderStage.COMPUTE, texture: { sampleType: "float" } },
      { binding: 3, visibility: GPUShaderStage.COMPUTE, storageTexture: { access: "write-only", format: "rgba16float" } },
    ],
  });

  const foliageShadowSceneBGL = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float", viewDimension: "2d-array" } },
    ],
  });

  const meshSceneBGL = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float", viewDimension: "2d-array" } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float", viewDimension: "2d-array" } },
      { binding: 4, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "depth" } },
      { binding: 5, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "comparison" } },
      { binding: 6, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 7, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
    ],
  });

  const foliageSceneBGL = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float", viewDimension: "2d-array" } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "depth" } },
      { binding: 4, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "comparison" } },
      { binding: 5, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 6, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
    ],
  });

  const waterSceneBGL = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "depth" } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "comparison" } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 4, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 5, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 6, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 7, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 8, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, texture: { sampleType: "float", viewDimension: "2d-array" } },
      { binding: 9, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float", viewDimension: "2d-array" } },
      { binding: 10, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float", viewDimension: "2d-array" } },
      { binding: 11, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 12, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float", viewDimension: "2d-array" } },
      { binding: 13, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 14, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "depth" } },
    ],
  });

  const bloomExtractBGL = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
    ],
  });

  const bloomBlurBGL = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
    ],
  });

  const postBGL = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "depth" } },
      { binding: 4, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
      { binding: 5, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } },
    ],
  });

  // =========================================================================
  // 2. COMPUTE & RENDER PIPELINES
  // =========================================================================
  const iblMip0Pipeline = device.createComputePipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [iblMip0BGL] }),
    compute: { module: mods.iblMip0, entryPoint: "csMain" },
  });

  const iblPrefilterPipeline = device.createComputePipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [iblPrefilterBGL] }),
    compute: { module: mods.iblPrefilter, entryPoint: "csMain" },
  });

  const meshVertexLayout = [{
    arrayStride: VERTEX_STRIDE,
    attributes: [
      { shaderLocation: 0, offset: 0, format: "float32x3" },
      { shaderLocation: 1, offset: 12, format: "float32x3" },
      { shaderLocation: 2, offset: 24, format: "float32x2" },
      { shaderLocation: 3, offset: 32, format: "float32x4" },
      { shaderLocation: 4, offset: 48, format: "float32x4" },
    ],
  }];

  const foliageInstanceLayout = [{
    arrayStride: LEAF_INSTANCE_FLOATS * 4,
    stepMode: "instance",
    attributes: [
      { shaderLocation: 0, offset: 0, format: "float32x4" },
      { shaderLocation: 1, offset: 16, format: "float32x4" },
      { shaderLocation: 2, offset: 32, format: "float32x4" },
      { shaderLocation: 3, offset: 48, format: "float32x4" },
    ],
  }];

  const MSAA_SAMPLES = 4;

  const shadowPipeline = device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [sceneOnlyBGL, modelBGL] }),
    vertex: { module: mods.shadow, entryPoint: "vsMain", buffers: meshVertexLayout },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: "less", depthBias: 2, depthBiasSlopeScale: 1.8 },
  });

  const depthPrepassPipeline = device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [sceneOnlyBGL, modelBGL] }),
    vertex: { module: mods.depthPrepass, entryPoint: "vsMain", buffers: meshVertexLayout },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: "less" },
  });

  const foliageShadowPipeline = device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [foliageShadowSceneBGL, modelBGL] }),
    vertex: { module: mods.foliageShadow, entryPoint: "vsMain", buffers: foliageInstanceLayout },
    fragment: { module: mods.foliageShadow, entryPoint: "fsMain", targets: [] },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: "less", depthBias: 2, depthBiasSlopeScale: 1.8 },
  });

  const makeSkyPipeline = (count) => device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [sceneOnlyBGL] }),
    vertex: { module: mods.sky, entryPoint: "vsMain" },
    fragment: { module: mods.sky, entryPoint: "fsMain", targets: [{ format: hdrFormat }] },
    primitive: { topology: "triangle-list" },
    depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: "always" },
    multisample: { count },
  });
  const skyPipeline = makeSkyPipeline(1);
  const skyPipelineMsaa = makeSkyPipeline(MSAA_SAMPLES);

  const makeMeshPipeline = (count) => device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [meshSceneBGL, modelBGL] }),
    vertex: { module: mods.mesh, entryPoint: "vsMain", buffers: meshVertexLayout },
    fragment: { module: mods.mesh, entryPoint: "fsMain", targets: [{ format: hdrFormat }] },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: "less" },
    multisample: { count },
  });
  const meshPipeline = makeMeshPipeline(1);
  const meshPipelineMsaa = makeMeshPipeline(MSAA_SAMPLES);

  const makeFoliagePipeline = (count) => device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [foliageSceneBGL, modelBGL] }),
    vertex: { module: mods.foliage, entryPoint: "vsMain", buffers: foliageInstanceLayout },
    fragment: { module: mods.foliage, entryPoint: "fsMain", targets: [{ format: hdrFormat }] },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: "less" },
    multisample: { count },
  });
  const foliagePipeline = makeFoliagePipeline(1);
  const foliagePipelineMsaa = makeFoliagePipeline(MSAA_SAMPLES);

  const waterPipelineMsaa = device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [waterSceneBGL] }),
    vertex: {
      module: mods.water,
      entryPoint: "vsMain",
      buffers: [{ arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x2" }] }],
    },
    fragment: { module: mods.water, entryPoint: "fsMain", targets: [{ format: hdrFormat }] },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: "less" },
    multisample: { count: MSAA_SAMPLES },
  });

  const bloomExtractPipeline = device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [bloomExtractBGL] }),
    vertex: { module: mods.bloomExtract, entryPoint: "vsMain" },
    fragment: { module: mods.bloomExtract, entryPoint: "fsMain", targets: [{ format: hdrFormat }] },
    primitive: { topology: "triangle-list" },
  });

  const bloomBlurPipeline = device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [bloomBlurBGL] }),
    vertex: { module: mods.bloomBlur, entryPoint: "vsMain" },
    fragment: { module: mods.bloomBlur, entryPoint: "fsMain", targets: [{ format: hdrFormat }] },
    primitive: { topology: "triangle-list" },
  });

  const postPipeline = device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [postBGL] }),
    vertex: { module: mods.post, entryPoint: "vsMain" },
    fragment: { module: mods.post, entryPoint: "fsMain", targets: [{ format }] },
    primitive: { topology: "triangle-list" },
  });

  // =========================================================================
  // 3. PERSISTENT MATERIAL TEXTURES, SHADOW MAP, COMPUTE OCEAN & IBL TEXTURES
  // =========================================================================
  const texPack = await createLookDevTexturePack(device);
  const albedoView = texPack.albedoView;
  const normalView = texPack.normalView;
  const foliageView = texPack.foliageView;

  const shadowTex = device.createTexture({
    label: "shadow-map",
    size: [shadowSize, shadowSize, 1],
    format: depthFormat,
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  });
  const shadowView = shadowTex.createView();

  // Compute Prefiltered GGX IBL Environment Map (256x128 rgba16float, 6 roughness mip levels!)
  const iblSrcTex = device.createTexture({
    label: "compute-ibl-src",
    size: [IBL_W, IBL_H, 1],
    format: "rgba16float",
    usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
  });
  const iblSrcView = iblSrcTex.createView();

  const iblEnvTex = device.createTexture({
    label: "compute-ibl-prefiltered",
    size: [IBL_W, IBL_H, 1],
    mipLevelCount: IBL_MIPS,
    format: "rgba16float",
    usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  const iblEnvFullView = iblEnvTex.createView({ baseMipLevel: 0, mipLevelCount: IBL_MIPS });

  // Samplers (trilinear + balanced 4x anisotropic filtering across 10 mip levels for zero shimmer!)
  const matSampler = device.createSampler({ addressModeU: "repeat", addressModeV: "repeat", magFilter: "linear", minFilter: "linear", mipmapFilter: "linear", maxAnisotropy: 4 });
  const foliageSampler = device.createSampler({ addressModeU: "clamp-to-edge", addressModeV: "clamp-to-edge", magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" });
  const iblSampler = device.createSampler({ addressModeU: "repeat", addressModeV: "clamp-to-edge", magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" });
  const clampSampler = device.createSampler({ addressModeU: "clamp-to-edge", addressModeV: "clamp-to-edge", magFilter: "linear", minFilter: "linear" });
  const repeatSampler = device.createSampler({ addressModeU: "repeat", addressModeV: "repeat", magFilter: "linear", minFilter: "linear", mipmapFilter: "linear", maxAnisotropy: 16 });
  const shadowSampler = device.createSampler({ compare: "less-equal", magFilter: "linear", minFilter: "linear" });

  // Uniform buffers
  const mainSceneBuf = device.createBuffer({ label: "scene-main-ub", size: SCENE_UNIFORM_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const reflSceneBuf = device.createBuffer({ label: "scene-refl-ub", size: SCENE_UNIFORM_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const modelUniformBuf = device.createBuffer({ label: "model-dynamic-ub", size: MODEL_UNIFORM_ALIGN * MAX_DRAW_OBJECTS, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const modelScratch = new Float32Array((MODEL_UNIFORM_ALIGN / 4) * MAX_DRAW_OBJECTS);

  const blurHBuf = device.createBuffer({ label: "blur-h-ub", size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const blurVBuf = device.createBuffer({ label: "blur-v-ub", size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(blurHBuf, 0, new Float32Array([1, 0, 0, 0]));
  device.queue.writeBuffer(blurVBuf, 0, new Float32Array([0, 1, 0, 0]));

  // Prefilter uniform buffers & bind groups for IBL mips 1..5
  const prefilterRoughnesses = [0.0, 0.18, 0.38, 0.60, 0.82, 1.0];
  const iblPrefilterEntries = [];
  for (let m = 1; m < IBL_MIPS; m++) {
    const uBuf = device.createBuffer({ label: `ibl-pf-ub-${m}`, size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(uBuf, 0, new Float32Array([prefilterRoughnesses[m], m, 0, 0]));
    const dstView = iblEnvTex.createView({ baseMipLevel: m, mipLevelCount: 1 });
    const bg = device.createBindGroup({
      layout: iblPrefilterBGL,
      entries: [
        { binding: 0, resource: { buffer: uBuf } },
        { binding: 1, resource: iblSampler },
        { binding: 2, resource: iblSrcView },
        { binding: 3, resource: dstView },
      ],
    });
    iblPrefilterEntries.push({ mip: m, w: IBL_W >> m, h: IBL_H >> m, uBuf, bg });
  }

  const iblMip0BG = device.createBindGroup({
    layout: iblMip0BGL,
    entries: [
      { binding: 0, resource: { buffer: mainSceneBuf } },
      { binding: 1, resource: iblSrcView },
    ],
  });

  // Static bind groups (independent of viewport size!)
  const modelBG = device.createBindGroup({ layout: modelBGL, entries: [{ binding: 0, resource: { buffer: modelUniformBuf, size: 80 } }] });
  const shadowSceneBG = device.createBindGroup({ layout: sceneOnlyBGL, entries: [{ binding: 0, resource: { buffer: mainSceneBuf } }] });
  const foliageShadowSceneBG = device.createBindGroup({
    layout: foliageShadowSceneBGL,
    entries: [
      { binding: 0, resource: { buffer: mainSceneBuf } },
      { binding: 1, resource: foliageSampler },
      { binding: 2, resource: foliageView },
    ],
  });
  const skyMainBG = device.createBindGroup({ layout: sceneOnlyBGL, entries: [{ binding: 0, resource: { buffer: mainSceneBuf } }] });
  const skyReflBG = device.createBindGroup({ layout: sceneOnlyBGL, entries: [{ binding: 0, resource: { buffer: reflSceneBuf } }] });

  const makeMeshBG = (sceneBuf) => device.createBindGroup({
    layout: meshSceneBGL,
    entries: [
      { binding: 0, resource: { buffer: sceneBuf } },
      { binding: 1, resource: matSampler },
      { binding: 2, resource: albedoView },
      { binding: 3, resource: normalView },
      { binding: 4, resource: shadowView },
      { binding: 5, resource: shadowSampler },
      { binding: 6, resource: iblSampler },
      { binding: 7, resource: iblEnvFullView },
    ],
  });
  const meshMainBG = makeMeshBG(mainSceneBuf);
  const meshReflBG = makeMeshBG(reflSceneBuf);

  const makeFoliageBG = (sceneBuf) => device.createBindGroup({
    layout: foliageSceneBGL,
    entries: [
      { binding: 0, resource: { buffer: sceneBuf } },
      { binding: 1, resource: foliageSampler },
      { binding: 2, resource: foliageView },
      { binding: 3, resource: shadowView },
      { binding: 4, resource: shadowSampler },
      { binding: 5, resource: iblSampler },
      { binding: 6, resource: iblEnvFullView },
    ],
  });
  const foliageMainBG = makeFoliageBG(mainSceneBuf);
  const foliageReflBG = makeFoliageBG(reflSceneBuf);

  const oceanGrid = buildOceanGrid(device, oceanDivs);

  // =========================================================================
  // 4. VIEWPORT-DEPENDENT RENDER TARGETS (Supports Live Fullscreen Resize!)
  // =========================================================================
  let vp = null;
  let lastIblKey = "";

  function destroyViewportTargets() {
    if (!vp) return;
    vp.hdrMsaaTex.destroy();
    vp.depthMsaaTex.destroy();
    vp.hdrTex.destroy();
    vp.refractColorTex.destroy();
    vp.refractDepthTex.destroy();
    vp.reflTex.destroy();
    vp.reflDepthTex.destroy();
    vp.bloomHalfA.destroy();
    vp.bloomHalfB.destroy();
    vp.bloomQuarterA.destroy();
    vp.bloomQuarterB.destroy();
    vp = null;
  }

  function createViewportTargets(w, h) {
    destroyViewportTargets();
    const curW = Math.max(2, Math.round(w));
    const curH = Math.max(2, Math.round(h));
    const reflW = Math.max(64, Math.round(curW * 0.55));
    const reflH = Math.max(64, Math.round(curH * 0.55));
    const halfW = Math.max(32, Math.round(curW * 0.5));
    const halfH = Math.max(32, Math.round(curH * 0.5));
    const qW = Math.max(16, Math.round(curW * 0.25));
    const qH = Math.max(16, Math.round(curH * 0.25));

    const hdrMsaaTex = device.createTexture({
      label: "main-hdr-msaa4x",
      size: [curW, curH, 1],
      sampleCount: MSAA_SAMPLES,
      format: hdrFormat,
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
    const depthMsaaTex = device.createTexture({
      label: "main-depth-msaa4x",
      size: [curW, curH, 1],
      sampleCount: MSAA_SAMPLES,
      format: depthFormat,
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
    const hdrTex = device.createTexture({
      label: "main-hdr-resolved",
      size: [curW, curH, 1],
      format: hdrFormat,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const refractColorTex = device.createTexture({
      label: "refract-color",
      size: [curW, curH, 1],
      format: hdrFormat,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    const refractDepthTex = device.createTexture({
      label: "refract-depth",
      size: [curW, curH, 1],
      format: depthFormat,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    const reflTex = device.createTexture({
      label: "planar-refl",
      size: [reflW, reflH, 1],
      format: hdrFormat,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    const reflDepthTex = device.createTexture({
      label: "planar-refl-depth",
      size: [reflW, reflH, 1],
      format: depthFormat,
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });

    const mkBloom = (label, bw, bh) => device.createTexture({
      label,
      size: [bw, bh, 1],
      format: hdrFormat,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    const bloomHalfA = mkBloom("bloom-half-a", halfW, halfH);
    const bloomHalfB = mkBloom("bloom-half-b", halfW, halfH);
    const bloomQuarterA = mkBloom("bloom-q-a", qW, qH);
    const bloomQuarterB = mkBloom("bloom-q-b", qW, qH);

    const hdrMsaaView = hdrMsaaTex.createView();
    const depthMsaaView = depthMsaaTex.createView();
    const hdrView = hdrTex.createView();
    const refractColorView = refractColorTex.createView();
    const refractDepthView = refractDepthTex.createView();
    const reflView = reflTex.createView();
    const reflDepthView = reflDepthTex.createView();
    const bloomHalfAView = bloomHalfA.createView();
    const bloomHalfBView = bloomHalfB.createView();
    const bloomQuarterAView = bloomQuarterA.createView();
    const bloomQuarterBView = bloomQuarterB.createView();

    const makeWaterBG = (foamIdx) => device.createBindGroup({
      layout: waterSceneBGL,
      entries: [
        { binding: 0, resource: { buffer: mainSceneBuf } },
        { binding: 1, resource: shadowView },
        { binding: 2, resource: shadowSampler },
        { binding: 3, resource: iblSampler },
        { binding: 4, resource: iblEnvFullView },
        { binding: 5, resource: clampSampler },
        { binding: 6, resource: reflView },
        { binding: 7, resource: repeatSampler },
        { binding: 8, resource: fftOcean.dispFullView },
        { binding: 9, resource: fftOcean.derivFullView },
        { binding: 10, resource: fftOcean.momFullView },
        { binding: 11, resource: fftOcean.foamTexView },
        { binding: 12, resource: fftOcean.foamWorldViews[foamIdx] },
        { binding: 13, resource: refractColorView },
        { binding: 14, resource: refractDepthView },
      ],
    });
    const waterMainBGs = [makeWaterBG(0), makeWaterBG(1)];

    const bloomExtractBG = device.createBindGroup({
      layout: bloomExtractBGL,
      entries: [
        { binding: 0, resource: { buffer: mainSceneBuf } },
        { binding: 1, resource: clampSampler },
        { binding: 2, resource: hdrView },
      ],
    });

    const mkBlurBG = (dirBuf, srcView) => device.createBindGroup({
      layout: bloomBlurBGL,
      entries: [
        { binding: 0, resource: { buffer: dirBuf } },
        { binding: 1, resource: clampSampler },
        { binding: 2, resource: srcView },
      ],
    });

    const postBG = device.createBindGroup({
      layout: postBGL,
      entries: [
        { binding: 0, resource: { buffer: mainSceneBuf } },
        { binding: 1, resource: clampSampler },
        { binding: 2, resource: hdrView },
        { binding: 3, resource: refractDepthView },
        { binding: 4, resource: bloomHalfAView },
        { binding: 5, resource: bloomQuarterAView },
      ],
    });

    vp = {
      width: curW,
      height: curH,
      hdrMsaaTex, hdrMsaaView,
      depthMsaaTex, depthMsaaView,
      hdrTex, hdrView,
      refractColorTex, refractColorView,
      refractDepthTex, refractDepthView,
      reflTex, reflView, reflDepthTex, reflDepthView,
      bloomHalfA, bloomHalfAView,
      bloomHalfB, bloomHalfBView,
      bloomQuarterA, bloomQuarterAView,
      bloomQuarterB, bloomQuarterBView,
      waterMainBGs,
      bloomExtractBG,
      blurHalfHBG: mkBlurBG(blurHBuf, bloomHalfAView),
      blurHalfVBG: mkBlurBG(blurVBuf, bloomHalfBView),
      blurQuarterHBG: mkBlurBG(blurHBuf, bloomHalfAView),
      blurQuarterVBG: mkBlurBG(blurVBuf, bloomQuarterBView),
      postBG,
    };
  }

  createViewportTargets(width, height);

  return {
    backend: "webgpu",
    resize(newW, newH) {
      if (!vp || vp.width !== Math.round(newW) || vp.height !== Math.round(newH)) {
        createViewportTargets(newW, newH);
      }
    },

    uploadMesh(builder, label = "mesh") {
      const vData = new Float32Array(builder.verts);
      const iData = new Uint32Array(builder.indices);
      const vertexBuffer = device.createBuffer({
        label: `${label}-vb`,
        size: Math.max(64, vData.byteLength),
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
      });
      if (vData.byteLength > 0) device.queue.writeBuffer(vertexBuffer, 0, vData);

      const indexBuffer = device.createBuffer({
        label: `${label}-ib`,
        size: Math.max(16, iData.byteLength),
        usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
      });
      if (iData.byteLength > 0) device.queue.writeBuffer(indexBuffer, 0, iData);

      return {
        vertexBuffer,
        indexBuffer,
        indexCount: iData.length,
        destroy() {
          vertexBuffer.destroy();
          indexBuffer.destroy();
        },
      };
    },

    uploadFoliage(leafFloatArray, leafCount) {
      const instanceBuffer = device.createBuffer({
        label: "foliage-instances-vb",
        size: Math.max(64, leafFloatArray.byteLength),
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
      });
      if (leafFloatArray.byteLength > 0) device.queue.writeBuffer(instanceBuffer, 0, leafFloatArray);
      return {
        instanceBuffer,
        count: leafCount,
        destroy() {
          instanceBuffer.destroy();
        },
      };
    },

    renderFrame({ encoder, targetView, mainUniforms, reflUniforms, drawList, foliageDraws = [] }) {
      const frameW = Math.round(mainUniforms[86]);
      const frameH = Math.round(mainUniforms[87]);
      if (frameW > 0 && frameH > 0 && (vp.width !== frameW || vp.height !== frameH)) {
        createViewportTargets(frameW, frameH);
      }

      device.queue.writeBuffer(mainSceneBuf, 0, mainUniforms);
      device.queue.writeBuffer(reflSceneBuf, 0, reflUniforms);

      // Pack per-object model uniforms
      const allObjects = [...drawList, ...foliageDraws];
      const objCount = Math.min(allObjects.length, MAX_DRAW_OBJECTS);
      for (let i = 0; i < objCount; i++) {
        const base = (MODEL_UNIFORM_ALIGN / 4) * i;
        modelScratch.set(allObjects[i].matrix, base);
        const tint = allObjects[i].tint || [1, 1, 1, 0];
        modelScratch[base + 16] = tint[0];
        modelScratch[base + 17] = tint[1];
        modelScratch[base + 18] = tint[2];
        modelScratch[base + 19] = tint[3];
      }
      if (objCount > 0) {
        device.queue.writeBuffer(modelUniformBuf, 0, modelScratch.subarray(0, (MODEL_UNIFORM_ALIGN / 4) * objCount));
      }

      // =====================================================================
      // PASS 0A: @compute 6-Cascade Tessendorf FFT Ocean + LEAN Mips + Foam Clipmaps
      // =====================================================================
      const activeFoamIdx = fftOcean.encodeStep(encoder, {
        time: mainUniforms[51],
        swellHeight: mainUniforms[120],
        windSpeed: mainUniforms[121],
        camX: mainUniforms[48],
        camZ: mainUniforms[50],
      });

      // =====================================================================
      // PASS 0B: @compute GPU-Baked Prefiltered GGX IBL Environment Map
      //          (Re-bakes cleanly whenever sun/atmosphere/dusk shifts!)
      // =====================================================================
      const iblKey = `${mainUniforms[52].toFixed(2)}_${mainUniforms[53].toFixed(2)}_${mainUniforms[59].toFixed(2)}_${mainUniforms[64].toFixed(2)}`;
      if (iblKey !== lastIblKey) {
        lastIblKey = iblKey;
        {
          const pass = encoder.beginComputePass({ label: "compute-ibl-mip0" });
          pass.setPipeline(iblMip0Pipeline);
          pass.setBindGroup(0, iblMip0BG);
          pass.dispatchWorkgroups(IBL_W / 8, IBL_H / 8, 1);
          pass.end();
        }
        encoder.copyTextureToTexture(
          { texture: iblSrcTex, mipLevel: 0 },
          { texture: iblEnvTex, mipLevel: 0 },
          [IBL_W, IBL_H, 1]
        );
        for (const pf of iblPrefilterEntries) {
          const pass = encoder.beginComputePass({ label: `compute-ibl-mip${pf.mip}` });
          pass.setPipeline(iblPrefilterPipeline);
          pass.setBindGroup(0, pf.bg);
          pass.dispatchWorkgroups(Math.ceil(pf.w / 8), Math.ceil(pf.h / 8), 1);
          pass.end();
        }
      }

      // =====================================================================
      // PASS 1: 2048x2048 Directional Shadow Map
      // =====================================================================
      {
        const pass = encoder.beginRenderPass({
          label: "shadow-pass",
          colorAttachments: [],
          depthStencilAttachment: { view: shadowView, depthClearValue: 1.0, depthLoadOp: "clear", depthStoreOp: "store" },
        });
        pass.setPipeline(shadowPipeline);
        pass.setBindGroup(0, shadowSceneBG);
        for (let i = 0; i < drawList.length && i < MAX_DRAW_OBJECTS; i++) {
          const item = drawList[i];
          if (!item.mesh || item.mesh.indexCount === 0 || item.castShadow === false) continue;
          pass.setBindGroup(1, modelBG, [i * MODEL_UNIFORM_ALIGN]);
          pass.setVertexBuffer(0, item.mesh.vertexBuffer);
          pass.setIndexBuffer(item.mesh.indexBuffer, "uint32");
          pass.drawIndexed(item.mesh.indexCount);
        }
        if (foliageDraws.length > 0) {
          pass.setPipeline(foliageShadowPipeline);
          pass.setBindGroup(0, foliageShadowSceneBG);
          for (let f = 0; f < foliageDraws.length; f++) {
            const idx = drawList.length + f;
            if (idx >= MAX_DRAW_OBJECTS) break;
            const fd = foliageDraws[f];
            pass.setBindGroup(1, modelBG, [idx * MODEL_UNIFORM_ALIGN]);
            pass.setVertexBuffer(0, fd.foliage.instanceBuffer);
            pass.draw(6, fd.foliage.count);
          }
        }
        pass.end();
      }

      // =====================================================================
      // PASS 2: Planar Mirror Reflection Pass (rgba16float)
      // =====================================================================
      {
        const pass = encoder.beginRenderPass({
          label: "refl-pass",
          colorAttachments: [{ view: vp.reflView, clearValue: { r: 0.25, g: 0.55, b: 0.72, a: 1 }, loadOp: "clear", storeOp: "store" }],
          depthStencilAttachment: { view: vp.reflDepthView, depthClearValue: 1.0, depthLoadOp: "clear", depthStoreOp: "store" },
        });
        pass.setPipeline(skyPipeline);
        pass.setBindGroup(0, skyReflBG);
        pass.draw(3);

        pass.setPipeline(meshPipeline);
        pass.setBindGroup(0, meshReflBG);
        for (let i = 0; i < drawList.length && i < MAX_DRAW_OBJECTS; i++) {
          const item = drawList[i];
          if (!item.mesh || item.mesh.indexCount === 0) continue;
          pass.setBindGroup(1, modelBG, [i * MODEL_UNIFORM_ALIGN]);
          pass.setVertexBuffer(0, item.mesh.vertexBuffer);
          pass.setIndexBuffer(item.mesh.indexBuffer, "uint32");
          pass.drawIndexed(item.mesh.indexCount);
        }
        if (foliageDraws.length > 0) {
          pass.setPipeline(foliagePipeline);
          pass.setBindGroup(0, foliageReflBG);
          for (let f = 0; f < foliageDraws.length; f++) {
            const idx = drawList.length + f;
            if (idx >= MAX_DRAW_OBJECTS) break;
            const fd = foliageDraws[f];
            pass.setBindGroup(1, modelBG, [idx * MODEL_UNIFORM_ALIGN]);
            pass.setVertexBuffer(0, fd.foliage.instanceBuffer);
            pass.draw(6, fd.foliage.count);
          }
        }
        pass.end();
      }

      // =====================================================================
      // PASS 2.5: 1x Depth Prepass for Exact Screen-Space Underwater Refraction
      // =====================================================================
      {
        const pass = encoder.beginRenderPass({
          label: "refract-depth-prepass",
          colorAttachments: [],
          depthStencilAttachment: { view: vp.refractDepthView, depthClearValue: 1.0, depthLoadOp: "clear", depthStoreOp: "store" },
        });
        pass.setPipeline(depthPrepassPipeline);
        pass.setBindGroup(0, shadowSceneBG);
        for (let i = 0; i < drawList.length && i < MAX_DRAW_OBJECTS; i++) {
          const item = drawList[i];
          if (!item.mesh || item.mesh.indexCount === 0) continue;
          pass.setBindGroup(1, modelBG, [i * MODEL_UNIFORM_ALIGN]);
          pass.setVertexBuffer(0, item.mesh.vertexBuffer);
          pass.setIndexBuffer(item.mesh.indexBuffer, "uint32");
          pass.drawIndexed(item.mesh.indexCount);
        }
        pass.end();
      }

      // =====================================================================
      // PASS 3: Main Opaque HDR Pass at FULL 4x HARDWARE MSAA (Zero Edge Shimmer!)
      // =====================================================================
      {
        const pass = encoder.beginRenderPass({
          label: "main-opaque-msaa4x",
          colorAttachments: [{
            view: vp.hdrMsaaView,
            resolveTarget: vp.hdrView,
            clearValue: { r: 0.25, g: 0.58, b: 0.76, a: 1 },
            loadOp: "clear",
            storeOp: "store",
          }],
          depthStencilAttachment: { view: vp.depthMsaaView, depthClearValue: 1.0, depthLoadOp: "clear", depthStoreOp: "store" },
        });
        pass.setPipeline(skyPipelineMsaa);
        pass.setBindGroup(0, skyMainBG);
        pass.draw(3);

        pass.setPipeline(meshPipelineMsaa);
        pass.setBindGroup(0, meshMainBG);
        for (let i = 0; i < drawList.length && i < MAX_DRAW_OBJECTS; i++) {
          const item = drawList[i];
          if (!item.mesh || item.mesh.indexCount === 0) continue;
          pass.setBindGroup(1, modelBG, [i * MODEL_UNIFORM_ALIGN]);
          pass.setVertexBuffer(0, item.mesh.vertexBuffer);
          pass.setIndexBuffer(item.mesh.indexBuffer, "uint32");
          pass.drawIndexed(item.mesh.indexCount);
        }
        if (foliageDraws.length > 0) {
          pass.setPipeline(foliagePipelineMsaa);
          pass.setBindGroup(0, foliageMainBG);
          for (let f = 0; f < foliageDraws.length; f++) {
            const idx = drawList.length + f;
            if (idx >= MAX_DRAW_OBJECTS) break;
            const fd = foliageDraws[f];
            pass.setBindGroup(1, modelBG, [idx * MODEL_UNIFORM_ALIGN]);
            pass.setVertexBuffer(0, fd.foliage.instanceBuffer);
            pass.draw(6, fd.foliage.count);
          }
        }
        pass.end();
      }

      // =====================================================================
      // PASS 3.5: GPU Copy Resolved 4x-MSAA Opaque Color -> Refraction Buffer
      // =====================================================================
      encoder.copyTextureToTexture({ texture: vp.hdrTex }, { texture: vp.refractColorTex }, [vp.width, vp.height, 1]);

      // =====================================================================
      // PASS 4: True Screen-Space Refractive Ocean Pass at FULL 4x HARDWARE MSAA!
      // =====================================================================
      {
        const pass = encoder.beginRenderPass({
          label: "main-water-msaa4x",
          colorAttachments: [{
            view: vp.hdrMsaaView,
            resolveTarget: vp.hdrView,
            loadOp: "load",
            storeOp: "store",
          }],
          depthStencilAttachment: { view: vp.depthMsaaView, depthLoadOp: "load", depthStoreOp: "store" },
        });
        pass.setPipeline(waterPipelineMsaa);
        pass.setBindGroup(0, vp.waterMainBGs[activeFoamIdx]);
        pass.setVertexBuffer(0, oceanGrid.vertexBuffer);
        pass.setIndexBuffer(oceanGrid.indexBuffer, "uint32");
        pass.drawIndexed(oceanGrid.indexCount);
        pass.end();
      }

      // =====================================================================
      // PASS 5: Multi-Level Separable Gaussian HDR Bloom (Half + Quarter Res)
      // =====================================================================
      const runFullscreen = (label, dstView, pipeline, bg) => {
        const pass = encoder.beginRenderPass({
          label,
          colorAttachments: [{ view: dstView, clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: "clear", storeOp: "store" }],
        });
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bg);
        pass.draw(3);
        pass.end();
      };
      runFullscreen("bloom-extract", vp.bloomHalfAView, bloomExtractPipeline, vp.bloomExtractBG);
      runFullscreen("bloom-half-h", vp.bloomHalfBView, bloomBlurPipeline, vp.blurHalfHBG);
      runFullscreen("bloom-half-v", vp.bloomHalfAView, bloomBlurPipeline, vp.blurHalfVBG);
      runFullscreen("bloom-q-h", vp.bloomQuarterBView, bloomBlurPipeline, vp.blurQuarterHBG);
      runFullscreen("bloom-q-v", vp.bloomQuarterAView, bloomBlurPipeline, vp.blurQuarterVBG);

      // =====================================================================
      // PASS 6: Final Cinema Composite (12-Tap Horizon GTAO + Lens DoF + Bloom + AgX Filmic!)
      // =====================================================================
      runFullscreen("post-composite", targetView, postPipeline, vp.postBG);
    },

    destroy() {
      destroyViewportTargets();
      texPack.destroy();
      fftOcean.destroy();
      shadowTex.destroy();
      iblSrcTex.destroy();
      iblEnvTex.destroy();
      mainSceneBuf.destroy();
      reflSceneBuf.destroy();
      modelUniformBuf.destroy();
      blurHBuf.destroy();
      blurVBuf.destroy();
      for (const pf of iblPrefilterEntries) pf.uBuf.destroy();
      oceanGrid.destroy();
    },
  };
}

export async function createCinemaRenderer(ctx) {
  if (ctx.backend === "webgl2") {
    return createWebGL2CinemaRenderer(ctx);
  }
  return createWebGPUCinemaRenderer(ctx);
}
