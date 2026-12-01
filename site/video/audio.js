// Deterministic Cinema Stereo Audio Synthesizer for "Bioluminescent Tide" (30.0s):
//   - Sub-bass underwater pressure rumble + haunting multi-harmonic Humpback Whale Song
//   - Millisecond-synced survival foley: fish panic scatter (1.4s), reel screech (2.0s),
//     0.5s vacuum silence drop (7.7..8.2s), thunderous whale breach explosion (8.2s),
//     cascading bioluminescent chimes, massive splash-down crash (12.6s),
//     sanctuary lantern chime trio (16.0/16.7/17.4s), and Twin Mother+Calf whale calls!
//   - Sweeping Life-of-Pi emotional cello + lush string pad + felt piano arpeggio finale
//   - Pure Web Audio / Node PCM + RIFF/WAVE encoder (zero external audio dependencies)

import { TAU, createRng } from "./gfx/math.js";

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Synthesize a haunting, resonant multi-harmonic Humpback Whale Song call with smooth formant glissando!
 */
function addWhaleCall(left, right, sampleRate, startSec, durSec, fStart, fEnd, amp, pan) {
  const s0 = Math.max(0, Math.floor(startSec * sampleRate));
  const len = Math.floor(durSec * sampleRate);
  const s1 = Math.min(left.length, s0 + len);
  const gL = Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = Math.sin(((pan + 1) * Math.PI) / 4);

  let phase = 0;
  for (let i = s0; i < s1; i++) {
    const u = (i - s0) / len;
    const env = Math.sin(u * Math.PI) * Math.pow(Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.5), 0.7);
    const freq = fStart + (fEnd - fStart) * (u * u * (3 - 2 * u)) + Math.sin(u * TAU * 3.5) * (fStart * 0.035);
    phase += (TAU * freq) / sampleRate;
    const sig =
      (Math.sin(phase) * 0.52 +
        Math.sin(phase * 2.0 + 0.4) * 0.28 +
        Math.sin(phase * 3.0 + 0.9) * 0.14 +
        Math.sin(phase * 4.0) * 0.06) *
      env *
      amp;
    left[i] += sig * gL;
    right[i] += sig * gR;
  }
}

/**
 * Add a warm felt-piano or crystalline bioluminescent chime note.
 */
function addFeltNote(left, right, sampleRate, startSec, durSec, midi, amp, pan, shimmer = 0) {
  const s0 = Math.max(0, Math.floor(startSec * sampleRate));
  const len = Math.floor(durSec * sampleRate);
  const s1 = Math.min(left.length, s0 + len);
  const f = midiToHz(midi);
  const gL = Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = Math.sin(((pan + 1) * Math.PI) / 4);

  for (let i = s0; i < s1; i++) {
    const lt = (i - s0) / sampleRate;
    const attack = Math.min(1, lt / 0.018);
    const decay = Math.exp(-lt * (2.6 / Math.max(0.4, durSec)));
    const env = attack * decay;
    const tone =
      Math.sin(TAU * f * lt) * 0.66 +
      Math.sin(TAU * f * 2.0 * lt + 0.3) * (0.20 + shimmer * 0.12) * Math.exp(-lt * 2.4) +
      Math.sin(TAU * f * 3.0 * lt) * (0.08 + shimmer * 0.14) * Math.exp(-lt * 4.2) +
      Math.sin(TAU * f * 4.01 * lt) * shimmer * 0.10 * Math.exp(-lt * 5.0);
    const sig = tone * env * amp;
    left[i] += sig * gL;
    right[i] += sig * gR;
  }
}

/**
 * Add an explosive water breach / splash roar (sub-bass impact + filtered foaming cascade).
 */
function addWaterRoar(left, right, sampleRate, startSec, durSec, amp, subFreq = 52, pan = 0, rng) {
  const s0 = Math.max(0, Math.floor(startSec * sampleRate));
  const len = Math.floor(durSec * sampleRate);
  const s1 = Math.min(left.length, s0 + len);
  const gL = Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = Math.sin(((pan + 1) * Math.PI) / 4);

  let lp = 0;
  let hp = 0;
  let prev = 0;
  for (let i = s0; i < s1; i++) {
    const lt = (i - s0) / sampleRate;
    const u = (i - s0) / len;
    const attack = Math.min(1, lt / 0.035);
    const env = attack * Math.pow(1 - u, 1.45);
    const n = rng() * 2 - 1;
    lp += (n - lp) * (0.14 + (1 - u) * 0.16);
    hp = 0.78 * (hp + n - prev);
    prev = n;

    const sub = Math.sin(TAU * (subFreq * (1 - u * 0.45)) * lt) * Math.exp(-lt * 2.8) * 0.58;
    const sig = (lp * 0.55 + hp * 0.24 * Math.exp(-lt * 2.2) + sub) * env * amp;
    left[i] += sig * gL;
    right[i] += sig * gR;
  }
}

/**
 * Synthesize the complete 30-second stereo soundtrack & foley for "Bioluminescent Tide".
 * Supports both positional `(duration, sampleRate, seed)` and options-object `({ duration, sampleRate, seed })`.
 */
export function synthesizeTidehouseAudio(durationOrOpts = 30, sampleRateArg = 44100, seedArg = 4096) {
  const isObj = durationOrOpts && typeof durationOrOpts === "object";
  const duration = isObj ? (durationOrOpts.duration ?? 30) : (durationOrOpts ?? 30);
  const sampleRate = isObj ? (durationOrOpts.sampleRate ?? 44100) : (sampleRateArg ?? 44100);
  const seed = isObj ? (durationOrOpts.seed ?? 4096) : (seedArg ?? 4096);
  const totalSamples = Math.max(1, Math.round(duration * sampleRate));
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);
  const rng = createRng(seed ^ 0x51a7b3);

  // =========================================================================
  // 1. DYNAMIC OCEAN SURF + SUB-BASS UNDERWATER PRESSURE + 0.5s VACUUM SILENCE DROP!
  // =========================================================================
  let l1 = 0, l2 = 0, r1 = 0, r2 = 0;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;

    // Dramatic 0.5-second vacuum silence drop right before the whale explodes through the surface (7.65..8.20s)!
    const silenceDip =
      t > 7.55 && t < 8.22
        ? 1.0 - 0.90 * Math.sin(((t - 7.55) / (8.22 - 7.55)) * Math.PI)
        : 1.0;

    const swell = 0.55 + 0.45 * Math.sin(t * 0.52 + 0.4);
    const chop = 0.50 + 0.50 * Math.sin(t * 1.18 + 1.1);
    const nL = rng() * 2 - 1;
    const nR = rng() * 2 - 1;
    l1 += (nL - l1) * 0.020;
    l2 += (l1 - l2) * 0.055;
    r1 += (nR - r1) * 0.020;
    r2 += (r1 - r2) * 0.055;

    const surfAmp = (0.11 * swell + 0.045 * chop) * silenceDip;
    left[i] = l2 * surfAmp + (l1 - l2) * 0.03 * silenceDip;
    right[i] = r2 * surfAmp + (r1 - r2) * 0.03 * silenceDip;

    // Beat 2 (3.5..7.6s): Deep underwater sub-bass pressure rumble as colossal dark shadow glides under the raft!
    if (t > 3.2 && t < 7.8) {
      const u = (t - 3.2) / (7.8 - 3.2);
      const env = Math.sin(u * Math.PI) * silenceDip;
      const rumble = (Math.sin(TAU * 42 * t) * 0.62 + Math.sin(TAU * 63 * t + 0.5) * 0.38) * 0.14 * env;
      left[i] += rumble;
      right[i] += rumble * 0.96;
    }

    // Beat 2.5 (7.55..8.22s): Eerie rising crystalline cyan surge shimmer during the vacuum silence!
    if (t > 7.55 && t < 8.22) {
      const u = (t - 7.55) / (8.22 - 7.55);
      const riseHz = 420 + u * u * 1120;
      const shimmer = Math.sin(TAU * riseHz * t) * Math.sin(u * Math.PI) * 0.065;
      left[i] += shimmer;
      right[i] += shimmer;
    }

    // Beats 4 & 5 (15.5..29.6s): Sweeping emotional Life-of-Pi Cello + Lush String Choir Pad!
    if (t > 15.2 && t < 29.8) {
      const padIn = Math.min(1, (t - 15.2) / 2.2);
      const padOut = Math.min(1, Math.max(0, (29.8 - t) / 2.4));
      const padEnv = padIn * padOut;
      // Harmonic progression: Dm9 (15.2..19.2) -> BbMaj7 (19.2..22.8) -> F/C (22.8..26.2) -> Csus4 -> F (26.2..29.8)
      let chord;
      if (t < 19.2) chord = [50, 57, 62, 65, 69];      // Dm
      else if (t < 22.8) chord = [46, 53, 58, 62, 65]; // BbMaj7
      else if (t < 26.0) chord = [48, 53, 60, 65, 69]; // F/C
      else chord = [41, 53, 60, 65, 69];               // Rich F Major resolution!

      let strL = 0;
      let strR = 0;
      for (let k = 0; k < chord.length; k++) {
        const hz = midiToHz(chord[k]);
        const vib = 1 + Math.sin(t * 4.4 + k * 1.1) * 0.0028;
        const w = (Math.sin(TAU * hz * vib * t) * 0.65 + Math.sin(TAU * hz * 2 * vib * t) * 0.22 + Math.sin(TAU * hz * 3 * vib * t) * 0.08);
        const weight = k === 0 ? 0.055 : 0.026;
        strL += w * weight * (k % 2 === 0 ? 1.05 : 0.85);
        strR += w * weight * (k % 2 === 0 ? 0.85 : 1.05);
      }
      left[i] += strL * padEnv;
      right[i] += strR * padEnv;
    }
  }

  // =========================================================================
  // 2. MILLISECOND-SYNCED SURVIVAL & WHALE BREACH FOLEY
  // =========================================================================
  // 1.4s: Sudden fish panic scatter water flurry!
  addWaterRoar(left, right, sampleRate, 1.38, 0.72, 0.16, 110, -0.15, rng);

  // 2.0..3.6s: Violent bobber plunge + frantic fishing reel ratchet screech!
  addWaterRoar(left, right, sampleRate, 1.98, 0.55, 0.22, 85, 0.1, rng);
  {
    const s0 = Math.floor(2.02 * sampleRate);
    const s1 = Math.min(totalSamples, Math.floor(3.65 * sampleRate));
    for (let i = s0; i < s1; i++) {
      const lt = (i - s0) / sampleRate;
      const env = Math.sin((lt / 1.63) * Math.PI);
      const clickRate = 26 + lt * 22;
      const ratchet = Math.pow(Math.max(0, Math.sin(TAU * clickRate * lt)), 10.0);
      const zing = Math.sin(TAU * (980 + lt * 640) * lt) * 0.055 * (0.4 + 0.6 * ratchet);
      left[i] += zing * env * 0.82;
      right[i] += zing * env * 1.0;
    }
  }

  // 4.1s: Haunting deep underwater Humpback Whale Song as colossal dark shadow glides under the raft!
  addWhaleCall(left, right, sampleRate, 4.10, 3.20, 210, 112, 0.16, -0.18);

  // 8.20s: EXPLOSIVE WHALE BREACH WATER-ROAR + SOARING MOTHER WHALE CALL + BIOLUMINESCENT CHIMES!
  addWaterRoar(left, right, sampleRate, 8.18, 2.65, 0.44, 46, 0.0, rng);
  addWhaleCall(left, right, sampleRate, 8.65, 3.40, 310, 165, 0.18, 0.12);

  // Cascading crystalline bioluminescent water-droplet chimes raining down during the breach (8.8..12.2s)!
  const bioChimes = [
    [8.85, 81, -0.35], [9.18, 84, 0.25], [9.52, 88, -0.15], [9.88, 93, 0.35],
    [10.30, 86, -0.25], [10.72, 89, 0.20], [11.20, 93, 0.0], [11.75, 84, -0.30],
  ];
  for (const [ct, midi, pan] of bioChimes) {
    addFeltNote(left, right, sampleRate, ct, 1.35, midi, 0.055, pan, 0.9);
  }

  // 12.55s: MASSIVE SPLASH-DOWN IMPACT CRASH & SURGING FLUORESCENT WAVE!
  addWaterRoar(left, right, sampleRate, 12.50, 2.80, 0.46, 40, -0.05, rng);

  // 16.0 / 16.7 / 17.4s: Warm Sanctuary Lantern Chime Trio as the raft lights up!
  addFeltNote(left, right, sampleRate, 16.00, 1.8, 72, 0.095, -0.22, 0.4);
  addFeltNote(left, right, sampleRate, 16.70, 1.8, 77, 0.105, 0.12, 0.4);
  addFeltNote(left, right, sampleRate, 17.40, 2.4, 81, 0.115, 0.28, 0.5);

  // 18.4s: Calf Whale playful breach splash + higher harmonic Calf Call!
  addWaterRoar(left, right, sampleRate, 18.35, 1.65, 0.28, 62, 0.32, rng);
  addWhaleCall(left, right, sampleRate, 18.60, 2.25, 440, 275, 0.12, 0.38);

  // 21.8s & 24.8s: Twin Mother + Calf Whale Calls echoing across the starry aerial finale!
  addWaterRoar(left, right, sampleRate, 22.10, 2.20, 0.26, 48, -0.35, rng);
  addWhaleCall(left, right, sampleRate, 21.65, 3.30, 265, 148, 0.15, -0.40);
  addWhaleCall(left, right, sampleRate, 24.90, 2.60, 415, 255, 0.11, 0.42);
  addWaterRoar(left, right, sampleRate, 25.40, 1.85, 0.22, 58, 0.35, rng);

  // =========================================================================
  // 3. EMOTIONAL FELT-PIANO ARPEGGIO (Opening Dusk Motif + Sweeping Starry Finale!)
  // =========================================================================
  const pianoEvents = [
    // Beat 1: Quiet dusk contemplation before the storm (0.2..1.7s)
    [0.25, 62, 1.8, 0.075, -0.2], [0.95, 69, 1.6, 0.070, 0.2], [1.55, 65, 1.2, 0.055, 0.0],
    // Beats 4 & 5: Soaring wondrous felt-piano melody over the strings (15.8..28.4s)
    [15.80, 62, 2.2, 0.085, -0.25], [16.50, 69, 2.0, 0.085, 0.15], [17.20, 74, 2.4, 0.095, 0.25],
    [18.10, 72, 2.0, 0.080, -0.15], [19.20, 58, 2.4, 0.090, -0.30], [19.90, 65, 2.2, 0.085, 0.10],
    [20.60, 70, 2.4, 0.090, 0.25], [21.40, 74, 2.6, 0.095, -0.10],
    [22.60, 60, 2.6, 0.095, -0.25], [23.30, 65, 2.4, 0.090, 0.15], [24.00, 69, 2.6, 0.100, 0.25],
    [24.80, 77, 3.0, 0.105, 0.0], [25.80, 76, 2.4, 0.085, -0.20], [26.60, 72, 2.8, 0.090, 0.20],
    [27.45, 69, 3.2, 0.095, 0.0], [28.20, 65, 3.2, 0.080, -0.10],
  ];
  for (const [st, midi, dur, amp, pan] of pianoEvents) {
    if (st < duration) {
      addFeltNote(left, right, sampleRate, st, dur, midi, amp, pan, 0.22);
    }
  }

  // Smooth master envelope + warm analog soft-clipping limiter (zero digital clipping!)
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const fadeIn = Math.min(1, t / 0.22);
    const fadeOut = Math.min(1, Math.max(0, (duration - t) / 1.45));
    const env = fadeIn * fadeOut;
    left[i] = Math.tanh(left[i] * env * 1.15) * 0.92;
    right[i] = Math.tanh(right[i] * env * 1.15) * 0.92;
  }

  return { left, right, sampleRate, duration };
}

/**
 * Encode stereo Float32Array PCM buffers into a standard 16-bit PCM RIFF/WAVE Uint8Array.
 */
export function encodeWavPCM16({ left, right, sampleRate }) {
  const numFrames = left.length;
  const numChannels = 2;
  const bytesPerSample = 2;
  const dataBytes = numFrames * numChannels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const sL = Math.max(-1, Math.min(1, left[i]));
    const sR = Math.max(-1, Math.min(1, right[i]));
    view.setInt16(offset, Math.round(sL * 32767), true);
    view.setInt16(offset + 2, Math.round(sR * 32767), true);
    offset += 4;
  }

  return new Uint8Array(buffer);
}

export const encodeWav = encodeWavPCM16;
