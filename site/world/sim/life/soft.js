// Soft things (docs/town-life-design.md §0.4): sheets on the park washing line (cloth you and
// residents push through, flapping in the wind) and water balloons (pressurised soft bodies,
// see items.js). Only what's near you moves: far away, the wind stops and the sheets sleep.

export const LAUNDRY = {
  x: -24.6,
  z0: -10.4,
  z1: -3.6,
  y: 2.05,
  sheets: [
    { id: "sheet-1", z: -9.1, w: 1.4, h: 1.15, color: "blue" },
    { id: "sheet-2", z: -7.0, w: 1.3, h: 1.05, color: "paper" },
    { id: "sheet-3", z: -4.9, w: 1.4, h: 1.2, color: "orange" },
  ],
};
const NX = 8;
const NY = 7;
const NEAR = 30; // m: closer than this the sheets are simulated and drawn moving

export function installSoft(L) {
  const { sim, physics } = L;
  for (const s of LAUNDRY.sheets) {
    physics.addCloth(s.id, { top: [LAUNDRY.x, LAUNDRY.y, s.z], along: [0, 0, 1], w: s.w, h: s.h, nx: NX, ny: NY });
  }

  const near = () => {
    const p = L.playerPos();
    return Math.hypot(p.x - LAUNDRY.x, p.z - (LAUNDRY.z0 + LAUNDRY.z1) / 2) < NEAR;
  };

  // Gusts from the west-south-west, swelling and dying away (a function of time: replays).
  L.softStep = (dt) => {
    if (!near()) return;
    const t = sim.time();
    const gust = Math.max(0, Math.sin(t * 0.37) * 0.6 + Math.sin(t * 1.3 + 1.1) * 0.25 + 0.2);
    const k = gust * 2.2 * dt;
    for (const s of LAUNDRY.sheets) physics.windCloth(s.id, [k, 0, k * 0.35 * Math.sin(t * 0.7 + s.z)]);
  };

  L.softSnapshot = () => {
    if (!near()) return null;
    return {
      sheets: LAUNDRY.sheets.map((s) => ({ id: s.id, color: s.color, nx: NX, ny: NY, v: Array.from(physics.clothVertices(s.id), (x) => Math.round(x * 1000) / 1000) })),
    };
  };
}
