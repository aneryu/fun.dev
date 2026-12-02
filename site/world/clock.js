// Paper Town clock and sky: one played day runs 06:00 → 24:00 at 60 real seconds per town hour
// (≈ 18 minutes). Everything here is a pure function of the town hour so lighting, lamps and
// (later) the simulation all agree on "what time it is".

export const DAY_START = 6;
export const DAY_END = 24;
export const SECONDS_PER_HOUR = 60;
const SPAN = DAY_END - DAY_START;

// Map the visitor's local clock to an entry hour. Night visitors (00:00–06:00) land in the
// last two hours before midnight so they see the page turn soon.
export function entryHour(date = new Date()) {
  const h = date.getHours() + date.getMinutes() / 60;
  return h >= DAY_START ? h : 22 + h / 3;
}

export function wrapHour(h) {
  return DAY_START + ((((h - DAY_START) % SPAN) + SPAN) % SPAN);
}

export function formatHour(h) {
  const total = Math.floor(h * 60);
  const hh = Math.floor(total / 60) % 24;
  const mm = total % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

// ---- deterministic per-object schedules -----------------------------------------------------

function hash01(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

// 0..1 how much a window/lamp is on; `on`/`off` are base hours, jittered per key.
export function scheduleLevel(key, hour, on = 18.8, off = 23.2, jitter = 1.1) {
  const a = on + hash01(key + ":on") * jitter;
  const b = off + hash01(key + ":off") * jitter;
  if (b >= 24) return hour >= a ? 1 : 0;
  return hour >= a && hour < b ? 1 : 0;
}

// ---- sky keyframes ----------------------------------------------------------------------------

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

// hour, zenith, horizon, ambient sky (rgb), ink
const KEYS = [
  { h: 6.0, zenith: hex("#34477A"), horizon: hex("#EE9C78"), amb: [0.44, 0.44, 0.58], ink: [0.12, 0.11, 0.14] },
  { h: 7.0, zenith: hex("#6894C4"), horizon: hex("#F4D0A6"), amb: [0.56, 0.6, 0.7], ink: [0.16, 0.145, 0.125] },
  { h: 9.0, zenith: hex("#78B2DE"), horizon: hex("#DCEBF0"), amb: [0.6, 0.67, 0.78], ink: [0.169, 0.149, 0.125] },
  { h: 13.0, zenith: hex("#6CAEE2"), horizon: hex("#E2EFF3"), amb: [0.62, 0.69, 0.8], ink: [0.169, 0.149, 0.125] },
  { h: 16.5, zenith: hex("#73ABD8"), horizon: hex("#EAE6D8"), amb: [0.6, 0.66, 0.76], ink: [0.169, 0.149, 0.125] },
  { h: 18.2, zenith: hex("#6683B8"), horizon: hex("#F4C28A"), amb: [0.54, 0.54, 0.62], ink: [0.16, 0.13, 0.12] },
  { h: 19.0, zenith: hex("#46558A"), horizon: hex("#EE8656"), amb: [0.4, 0.37, 0.48], ink: [0.13, 0.11, 0.13] },
  { h: 19.7, zenith: hex("#222A52"), horizon: hex("#86587A"), amb: [0.2, 0.21, 0.33], ink: [0.08, 0.08, 0.12] },
  { h: 20.6, zenith: hex("#0D1430"), horizon: hex("#283460"), amb: [0.12, 0.14, 0.25], ink: [0.06, 0.065, 0.11] },
  { h: 24.0, zenith: hex("#070A1C"), horizon: hex("#192244"), amb: [0.1, 0.12, 0.22], ink: [0.05, 0.055, 0.1] },
];

const mixv = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const norm = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

function sampleKeys(h) {
  if (h <= KEYS[0].h) return KEYS[0];
  for (let i = 1; i < KEYS.length; i++) {
    const a = KEYS[i - 1];
    const b = KEYS[i];
    if (h <= b.h) {
      const t = smooth(0, 1, (h - a.h) / (b.h - a.h));
      return {
        zenith: mixv(a.zenith, b.zenith, t),
        horizon: mixv(a.horizon, b.horizon, t),
        amb: mixv(a.amb, b.amb, t),
        ink: mixv(a.ink, b.ink, t),
      };
    }
  }
  return KEYS[KEYS.length - 1];
}

// +x = east, +z = south, -z = north. Sun rises 06:00 in the east, sets 19:00 in the west.
export function skyAt(hour) {
  const k = sampleKeys(hour);

  const theta = (Math.PI * (hour - 6)) / 13;
  const sunDir = norm([Math.cos(theta), Math.sin(theta) * 0.86, 0.12 + Math.sin(theta) * 0.5]);
  const sunUp = smooth(-0.03, 0.14, sunDir[1]);
  const sunTint = mixv([1.0, 0.55, 0.3], [1.0, 0.93, 0.8], smooth(0.04, 0.5, sunDir[1]));
  const sunI = 0.6 * sunUp;

  const phi = (Math.PI * (hour - 18.5)) / 9;
  const moonDir = norm([Math.cos(phi) * 0.85, 0.2 + Math.sin(phi) * 0.8, 0.45]);
  const night = smooth(19.0, 20.4, hour);
  const moonI = 0.3 * night;

  const useSun = sunI >= moonI;
  const keyDir = useSun ? sunDir : moonDir;
  const keyColor = useSun ? sunTint.map((c) => c * sunI) : [0.55 * moonI, 0.66 * moonI, 1.0 * moonI];

  const ambSky = k.amb;
  // Ground bounce is warm (paper), sky fill is cool: warm light / cool shadow.
  const ambGround = [k.amb[0] * 0.92, k.amb[1] * 0.82, k.amb[2] * 0.66];

  return {
    hour,
    zenith: k.zenith,
    horizon: k.horizon,
    ambSky,
    ambGround,
    ink: k.ink,
    sunDir,
    sunVisible: sunUp,
    sunColor: sunTint,
    moonDir,
    moonVisible: night,
    keyDir,
    keyColor,
    night,
    lamps: smooth(18.7, 19.3, hour),
  };
}
