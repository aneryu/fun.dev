import test from "node:test";
import assert from "node:assert/strict";
import { VIDEOS, getVideoById } from "../site/videos/index.js";
import { STUDIO_I18N } from "../site/studio-i18n.js";
import {
  buildShaderWGSL,
  computeFrameInfo,
  formatTimecode,
  packShaderUniforms,
  validateVideoModule,
} from "../site/video/protocol.js";
import { encodeWavPCM16, synthesizeTidehouseAudio } from "../site/video/audio.js";

test("all registered videos pass module validation with unique ids", () => {
  assert.ok(VIDEOS.length >= 1, "Expected at least one registered video");
  const seen = new Set();
  for (const video of VIDEOS) {
    const errs = validateVideoModule(video);
    assert.deepEqual(errs, [], `Video ${video.id} failed validation: ${errs.join("; ")}`);
    assert.ok(!seen.has(video.id), `Duplicate video id: ${video.id}`);
    seen.add(video.id);
  }
  const primary = getVideoById("tidehouse-drift");
  assert.equal(primary.id, "tidehouse-drift");
  assert.equal(primary.width, 1280);
  assert.equal(primary.height, 720);
  assert.equal(primary.fps, 30);
  assert.equal(primary.duration, 28);
  assert.ok(primary.filmMeta?.cameras?.length >= 4, "Expected filmMeta camera rigs");
  assert.ok(primary.filmMeta?.script?.length >= 3, "Expected filmMeta script shots");
  assert.equal(typeof primary.audio?.synthesize, "function");
  assert.equal(getVideoById("unknown-id"), VIDEOS[0]);
});

test("buildShaderWGSL wraps shade() and respects custom fsMain", () => {
  const wrapped = buildShaderWGSL("fn shade(uv: vec2f) -> vec4f { return vec4f(uv, 0.0, 1.0); }");
  assert.match(wrapped, /struct Uniforms/);
  assert.match(wrapped, /fn vsMain/);
  assert.match(wrapped, /fn fsMain/);
  assert.match(wrapped, /return shade\(in\.uv\)/);

  const custom = buildShaderWGSL("@fragment fn fsMain(in: VertexOut) -> @location(0) vec4f { return vec4f(1.0); }");
  assert.equal(custom.match(/@fragment/g)?.length, 1, "Should not duplicate @fragment fsMain");
});

test("computeFrameInfo and packShaderUniforms are deterministic and clamp bounds", () => {
  const spec = { width: 720, height: 1280, fps: 30, duration: 30, seed: 9 };
  const f0 = computeFrameInfo(spec, -5);
  assert.equal(f0.frame, 0);
  assert.equal(f0.totalFrames, 900);
  assert.equal(f0.time, 0);
  assert.equal(f0.progress, 0);

  const fMid = computeFrameInfo(spec, 450);
  assert.equal(fMid.frame, 450);
  assert.equal(fMid.time, 15);
  assert.equal(fMid.progress, 0.5);

  const fEnd = computeFrameInfo(spec, 9999);
  assert.equal(fEnd.frame, 899);

  const packed = packShaderUniforms(fMid);
  assert.deepEqual(Array.from(packed), [720, 1280, 15, 30, 0.5, 450, 30, 9]);
});

test("formatTimecode formats MM:SS:FF", () => {
  assert.equal(formatTimecode(0, 30), "00:00:00");
  assert.equal(formatTimecode(45, 30), "00:01:15");
  assert.equal(formatTimecode(1800 + 30 * 5 + 7, 30), "01:05:07");
});

test("procedural stereo soundtrack and WAV encoder produce valid non-silent RIFF/WAVE", () => {
  const pcm = synthesizeTidehouseAudio(2, 22050);
  assert.equal(pcm.left.length, 44100);
  assert.equal(pcm.right.length, 44100);
  let peak = 0;
  for (let i = 0; i < pcm.left.length; i += 10) {
    peak = Math.max(peak, Math.abs(pcm.left[i]), Math.abs(pcm.right[i]));
  }
  assert.ok(peak > 0.05 && peak <= 1.0, `Unexpected audio peak: ${peak}`);

  const wav = encodeWavPCM16(pcm);
  assert.equal(new TextDecoder().decode(wav.subarray(0, 4)), "RIFF");
  assert.equal(new TextDecoder().decode(wav.subarray(8, 12)), "WAVE");
  assert.equal(wav.byteLength, 44 + 44100 * 4);
});

test("STUDIO_I18N keeps identical keys and placeholders across en and zh", () => {
  const enKeys = Object.keys(STUDIO_I18N.en).sort();
  const zhKeys = Object.keys(STUDIO_I18N.zh).sort();
  assert.deepEqual(zhKeys, enKeys);

  const placeholders = (str) => [...str.matchAll(/\{[a-zA-Z0-9_]+\}/g)].map((m) => m[0]).sort();
  for (const key of enKeys) {
    assert.deepEqual(
      placeholders(STUDIO_I18N.zh[key]),
      placeholders(STUDIO_I18N.en[key]),
      `Placeholder mismatch for i18n key "${key}"`
    );
  }
});
