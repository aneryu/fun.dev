// "Drift Outpost" — Modular 4-Layer Native WebGPU Cinema Film Entry
// Composes:
//   1. Scene   (./drift-outpost/scene.js)   — Physical world, architecture, glass, vines, ocean atmosphere
//   2. Cameras (./drift-outpost/cameras.js) — Named camera rigs + damped mouse Free Orbit
//   3. Shots   (./drift-outpost/shots.js)   — 35mm optical lens profiles, DoF, GTAO, AgX exposure
//   4. Script  (./drift-outpost/script.js)  — Multi-shot film timeline & live Director Drawer hooks

import {
  mat4Invert,
  mat4LookAt,
  mat4Multiply,
  mat4OrthoZO,
  mat4PerspectiveZO,
  v3Add,
  v3Scale,
} from "../video/gfx/math.js";
import { SCENE_UNIFORM_FLOATS } from "../video/gfx/shaders.js";
import { createCinemaRenderer } from "../video/gfx/renderer.js";
import { synthesizeTidehouseAudio } from "../video/audio.js";
import { buildDriftScene, DEFAULT_SCENE_ENV, MODEL_CATALOG } from "./drift-outpost/scene.js";
import { CAMERA_RIGS, DEFAULT_ORBIT_STATE } from "./drift-outpost/cameras.js";
import { focalLengthMmToFovRad, LENS_PRESETS } from "./drift-outpost/shots.js";
import { evaluateDirectorFrame, FILM_SCRIPT, SCRIPT_DURATION } from "./drift-outpost/script.js";

function packSceneUniforms(target, {
  viewProj, invViewProj, lightViewProj, camPos, time, width, height, raftY,
  lampPos0, lampPos1, bobberXZ, tod, env, lens, clipEnabled, clipY,
}) {
  target.fill(0);
  target.set(viewProj, 0);
  target.set(invViewProj, 16);
  target.set(lightViewProj, 32);

  target[48] = camPos[0]; target[49] = camPos[1]; target[50] = camPos[2]; target[51] = time;
  target[52] = tod.sunDir[0]; target[53] = tod.sunDir[1]; target[54] = tod.sunDir[2]; target[55] = tod.sunIntensity;
  target[56] = tod.sunCol[0]; target[57] = tod.sunCol[1]; target[58] = tod.sunCol[2]; target[59] = tod.dusk;
  target[60] = tod.skyZenith[0]; target[61] = tod.skyZenith[1]; target[62] = tod.skyZenith[2]; target[63] = 0.58;
  target[64] = tod.skyHorizon[0]; target[65] = tod.skyHorizon[1]; target[66] = tod.skyHorizon[2]; target[67] = 0.0042;
  target[68] = tod.waterShallow[0]; target[69] = tod.waterShallow[1]; target[70] = tod.waterShallow[2]; target[71] = 0.95;
  target[72] = tod.waterDeep[0]; target[73] = tod.waterDeep[1]; target[74] = tod.waterDeep[2]; target[75] = 0.95;

  target[76] = lampPos0[0]; target[77] = lampPos0[1]; target[78] = lampPos0[2]; target[79] = tod.shelterLampPower;
  target[80] = lampPos1[0]; target[81] = lampPos1[1]; target[82] = lampPos1[2]; target[83] = tod.pierLampPower;

  target[84] = clipEnabled ? 1 : 0;
  target[85] = clipY;
  target[86] = width;
  target[87] = height;

  target[88] = bobberXZ[0]; target[89] = bobberXZ[1]; target[90] = time; target[91] = bobberXZ[2] ?? 0.85;
  target[92] = 0; target[93] = raftY; target[94] = 0.4; target[95] = 2.8;

  target[96] = lens.exposure ?? tod.exposure;
  target[97] = lens.bloomStrength ?? tod.bloom;
  target[98] = tod.fadeAlpha;
  target[99] = width / height;

  // Compute Ocean + Atmosphere parameters (120..123)
  target[120] = env.swellHeight;
  target[121] = env.windSpeed;
  target[122] = env.sunElevation;
  target[123] = env.fogScale;

  // Optical Lens & Post parameters (124..127)
  target[124] = lens.focusDistance;
  target[125] = lens.apertureBlur;
  target[126] = lens.bloomThreshold;
  target[127] = lens.gtaoStrength;
}

export default {
  id: "tidehouse-drift",
  mode: "webgpu",
  sourcePath: "/videos/tidehouse-drift.js",
  title: {
    en: "Drift Outpost · WebGPU Look-Dev",
    zh: "漂流哨站 · WebGPU 电影工作室",
  },
  description: {
    en: "Native WebGPU film studio scene with GPU Compute IBL, Gerstner ocean spectrum, screen-space depth refraction, Fresnel architectural glass, GTAO, Gaussian Bloom & AgX tone mapping.",
    zh: "原生 WebGPU 电影级实景系统：GPU Compute 物理 IBL、实时海谱波浪、真实水下深度折射、玻璃菲涅尔反射、GTAO、多级 Bloom 与 AgX 色调映射，完整拆分场景/机位/镜头/脚本。",
  },
  width: 1280,
  height: 720,
  fps: 30,
  duration: SCRIPT_DURATION,
  seed: 4096,

  // Expose structured film metadata so /studio Director Panel controls Scene, Cameras, Shots & Script!
  filmMeta: {
    defaultEnv: DEFAULT_SCENE_ENV,
    defaultOrbit: DEFAULT_ORBIT_STATE,
    models: MODEL_CATALOG,
    cameras: CAMERA_RIGS.map((c) => ({ id: c.id, label: c.label, defaultLens: c.defaultLens })),
    lenses: Object.values(LENS_PRESETS),
    script: FILM_SCRIPT.map((s) => ({
      id: s.id,
      title: s.title,
      note: s.note,
      startSec: s.startSec,
      endSec: s.endSec,
      cameraId: s.cameraId,
      lensId: s.lensId,
    })),
  },

  audio: {
    sampleRate: 44100,
    synthesize: synthesizeTidehouseAudio,
  },

  async setup(ctx) {
    const renderer = await createCinemaRenderer(ctx);
    const scene = buildDriftScene(renderer);
    return {
      renderer,
      scene,
      mainScratch: new Float32Array(SCENE_UNIFORM_FLOATS),
      reflScratch: new Float32Array(SCENE_UNIFORM_FLOATS),
    };
  },

  render({ encoder, targetView, state }, frameInfo) {
    const t = frameInfo.time;
    const aspect = frameInfo.width / frameInfo.height;

    // Allow direct URL query `?cam=window_craft` for automated Look-Dev inspection
    const urlCam = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("cam") : null;
    const director = urlCam
      ? { ...(frameInfo.director || {}), cameraMode: urlCam }
      : frameInfo.director || null;

    // Evaluate preliminary raft matrix for raft-attached camera rigs (e.g. pier_fp)
    const preFrame = evaluateDirectorFrame(t, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], director);
    const sceneEval = state.scene.evaluate(t, preFrame.env);
    // Re-evaluate raft-bound cameras with exact live buoyancy matrix
    const dirFrame = evaluateDirectorFrame(t, sceneEval.raftMatrix, director);

    const { camera, lens, env } = dirFrame;
    const fovRad = focalLengthMmToFovRad(lens.focalMm);

    const view = mat4LookAt(camera.pos, camera.target, [0, 1, 0]);
    const proj = mat4PerspectiveZO(fovRad, aspect, 0.15, 260);
    const viewProj = mat4Multiply(proj, view);
    const invViewProj = mat4Invert(viewProj);

    const reflCamPos = [camera.pos[0], -camera.pos[1], camera.pos[2]];
    const reflTarget = [camera.target[0], -camera.target[1], camera.target[2]];
    const reflView = mat4LookAt(reflCamPos, reflTarget, [0, 1, 0]);
    const reflViewProj = mat4Multiply(proj, reflView);
    const reflInvViewProj = mat4Invert(reflViewProj);

    // Tight 4096x4096 world-space orthographic shadow frustum (±6.2m => 3.0mm/texel, 10.5x higher density!)
    // Fixed target center guarantees lightViewProj is bit-for-bit constant within every shot (zero snap pops!).
    const shadowTarget = [-0.35, 2.4, 0.75];
    const lightView = mat4LookAt(v3Add(shadowTarget, v3Scale(sceneEval.tod.sunDir, 26)), shadowTarget, [0, 1, 0]);
    const lightProj = mat4OrthoZO(-6.2, 6.2, -6.2, 6.2, 4.0, 48.0);
    const lightViewProj = mat4Multiply(lightProj, lightView);

    packSceneUniforms(state.mainScratch, {
      viewProj, invViewProj, lightViewProj,
      camPos: camera.pos, time: t,
      width: frameInfo.width, height: frameInfo.height,
      raftY: sceneEval.raftY,
      lampPos0: sceneEval.lampWorld0,
      lampPos1: sceneEval.lampWorld1,
      bobberXZ: sceneEval.bobberXZ,
      tod: sceneEval.tod,
      env,
      lens,
      clipEnabled: false, clipY: -100,
    });

    packSceneUniforms(state.reflScratch, {
      viewProj: reflViewProj, invViewProj: reflInvViewProj, lightViewProj,
      camPos: reflCamPos, time: t,
      width: frameInfo.width, height: frameInfo.height,
      raftY: sceneEval.raftY,
      lampPos0: sceneEval.lampWorld0,
      lampPos1: sceneEval.lampWorld1,
      bobberXZ: sceneEval.bobberXZ,
      tod: sceneEval.tod,
      env,
      lens,
      clipEnabled: true, clipY: -0.02,
    });

    state.renderer.renderFrame({
      encoder,
      targetView,
      mainUniforms: state.mainScratch,
      reflUniforms: state.reflScratch,
      drawList: sceneEval.drawList,
      foliageDraws: sceneEval.foliageDraws,
    });
  },

  dispose(_ctx, state) {
    if (!state) return;
    state.renderer?.destroy();
    state.scene?.destroy();
  },
};
