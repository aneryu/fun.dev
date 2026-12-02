// Zone 2: Main Street, Bus Stop, South Row-Houses, and a live looping Duck Yellow Bus.

import { smoothstep } from "../../show/math.js";
import { PALETTE, surface, tint } from "../palette.js";
import { drawBusSign, drawPostbox, drawSlattedBench, drawSwanLamp, drawTownhouse, drawYellowBus } from "../props.js";

const ROAD_Z0 = 2.4;
const ROAD_Z1 = 10.4;
const BUS_Z = 4.9;
const BUS_CYCLE = 30; // seconds per loop

export function busPositionAt(t) {
  const u = ((t % BUS_CYCLE) + BUS_CYCLE) % BUS_CYCLE;
  // 0..10s: drive from x=-34 to stop at x=5.5
  // 10..17s: parked at bus stop x=5.5
  // 17..27s: pull away to x=+38
  // 27..30s: off-screen turnaround
  if (u < 10) {
    const k = smoothstep(0, 10, u);
    // Ease out into the stop
    const eased = 1 - (1 - k) * (1 - k);
    return { x: -34 + (5.5 - -34) * eased, stopped: false, visible: true };
  }
  if (u < 17) return { x: 5.5, stopped: true, visible: true };
  if (u < 27) {
    const k = (u - 17) / 10;
    const eased = k * k;
    return { x: 5.5 + (38 - 5.5) * eased, stopped: false, visible: true };
  }
  return { x: 42, stopped: false, visible: false };
}

const ROW_HOUSES = [
  { x: -16.2, w: 7.2, h: 4.8, d: 5.2, gable: 1.4, roof: PALETTE.blue, door: PALETTE.orange, awning: PALETTE.blue, shutter: tint(PALETTE.blue, 0.72) },
  { x: -7.6, w: 6.4, h: 6.0, d: 5.0, gable: 0, roof: PALETTE.terracotta, door: PALETTE.blue, awning: PALETTE.orange, shutter: tint(PALETTE.yellow, 0.78) },
  { x: 0.4, w: 6.8, h: 4.5, d: 5.2, gable: 1.3, roof: PALETTE.terracotta, door: PALETTE.yellow, awning: PALETTE.yellow, shutter: tint(PALETTE.terracotta, 0.72) },
  { x: 9.0, w: 7.4, h: 5.5, d: 5.2, gable: 0, roof: PALETTE.blue, door: PALETTE.orange, awning: PALETTE.orange, shutter: tint(PALETTE.blue, 0.72) },
  { x: 17.8, w: 6.6, h: 4.9, d: 5.0, gable: 1.35, roof: PALETTE.yellow, door: PALETTE.blue, awning: PALETTE.blue, shutter: tint(PALETTE.softGreen, 0.85) },
];

export const streetZone = {
  id: "street",
  name: { zh: "主街与公交站", en: "Main Street & Bus Stop" },
  bounds: [-34, 34, -2, 22],

  colliders(state, t) {
    const cols = [
      // Bus stop shelter back wall, front posts, bench & sign pole
      { x0: 3.05, x1: 7.95, z0: 0.05, z1: 0.35, yMax: 2.5 },
      { x0: 3.05, x1: 3.35, z0: 1.4, z1: 1.7, yMax: 2.5 },
      { x0: 7.65, x1: 7.95, z0: 1.4, z1: 1.7, yMax: 2.5 },
      { x0: 3.85, x1: 6.75, z0: 0.45, z1: 1.05, yMax: 0.7 },
      { x0: 8.2, x1: 8.6, z0: 1.4, z1: 1.8, yMax: 2.6 },
      // Street postbox near crosswalk
      { x0: -2.4, x1: -1.8, z0: 1.25, z1: 1.85, yMax: 1.45 },
      // Streetlamp poles
      ...[-18, -8, 12, 22].map((lx) => ({ x0: lx - 0.18, x1: lx + 0.18, z0: 1.88, z1: 2.22, yMax: 4.5 })),
      // South row-houses
      ...ROW_HOUSES.map((b) => ({
        x0: b.x - b.w / 2,
        x1: b.x + b.w / 2,
        z0: 13.5,
        z1: 13.6 + b.d,
        yMax: b.h,
      })),
    ];
    const bus = busPositionAt(t);
    if (bus.visible && Math.abs(bus.x) < 33) {
      cols.push({ id: "bus", x0: bus.x - 4.1, x1: bus.x + 4.1, z0: BUS_Z - 1.25, z1: BUS_Z + 1.25, yMax: 2.95 });
    }
    void state;
    return cols;
  },

  floors() {
    return [];
  },

  interactables(state, t) {
    const bus = busPositionAt(t);
    return [
      {
        id: "bus-bench",
        kind: "seat",
        pos: [5.3, 0.55, 0.75],
        radius: 2.6,
        label: { zh: "在公交站坐一会儿", en: "Sit at bus stop" },
        seat: { x: 5.3, y: 0, z: 0.85, yaw: 0, standPos: [5.3, 0, 1.65] },
      },
      {
        id: "bus-sign",
        kind: "inspect",
        pos: [8.4, 1.5, 1.6],
        radius: 2.6,
        label: { zh: "查看公交站牌", en: "Read bus timetable" },
        dialogue: {
          speaker: { zh: "7 路小黄巴站牌", en: "Route 7 Bus Stop" },
          lines: [
            {
              zh: bus.stopped
                ? "「7 路小黄巴正在进站！开往：纸面尽头 → 中心广场 → 原地绕圈。」"
                : "「7 路小黄巴 · 每 30 秒一班。下一班正在主街路上。」",
              en: bus.stopped
                ? "\"Route 7 Yellow Bus is at the stop right now! Bound for: Edge of Paper → Loop.\""
                : "\"Route 7 Yellow Bus · Every 30 seconds. Next bus approaching along Main Street.\"",
            },
          ],
        },
      },
    ];
  },

  draw(d, t) {
    const look = d.look;
    const paper = look.paper;
    const roadFill = surface(look, "road", look.tone);
    const S = d.part !== "dynamic"; // static layer (cached per chunk)
    const D = d.part !== "static"; // dynamic layer (rebuilt every frame)

    if (S) {
      // Roadway + 3D raised stone sidewalk curbs (南北实体路缘石收口)
      d.quad([-34, 0.004, ROAD_Z0], [34, 0.004, ROAD_Z0], [34, 0.004, ROAD_Z1], [-34, 0.004, ROAD_Z1], roadFill);
      const curbFill = tint(PALETTE.tone, 0.55, paper);
      d.box({ at: [0, 0, ROAD_Z0 - 0.1], size: [68, 0.1, 0.2], fill: curbFill }, { width: 0.75 });
      d.box({ at: [0, 0, ROAD_Z1 + 0.1], size: [68, 0.1, 0.2], fill: curbFill }, { width: 0.75 });
      for (let x = -32; x <= 32; x += 2.0) {
        d.line([x, 0.105, ROAD_Z0 - 0.2], [x, 0.105, ROAD_Z0], { width: 0.45, alpha: 0.5 });
        d.line([x, 0.105, ROAD_Z1], [x, 0.105, ROAD_Z1 + 0.2], { width: 0.45, alpha: 0.5 });
      }

      // Dashed lane divider
      for (let x = -30; x <= 30; x += 4.2) {
        d.line([x, 0.012, 6.4], [x + 2.0, 0.012, 6.4], { width: 0.7, alpha: 0.55 });
      }

      // Zebra crosswalk connecting Home/Plaza to South Street
      for (let z = ROAD_Z0 + 0.6; z <= ROAD_Z1 - 0.6; z += 1.0) {
        d.quad([-1.2, 0.01, z - 0.28], [1.6, 0.01, z - 0.28], [1.6, 0.01, z + 0.28], [-1.2, 0.01, z + 0.28], paper);
        d.outline([[-1.2, 0.012, z - 0.28], [1.6, 0.012, z - 0.28], [1.6, 0.012, z + 0.28], [-1.2, 0.012, z + 0.28]], { width: 0.55 });
      }

      // Bus Stop Shelter with proper fascia roof trim, glass mullions & square column base plates
      const glassFill = surface(look, "glass", tint(PALETTE.blue, 0.35, paper));
      const frameFill = tint(PALETTE.tone, 0.6, paper);
      // Back glass panel in crisp frame + vertical mullion divider
      d.quad([3.25, 0.26, 0.2], [7.75, 0.26, 0.2], [7.75, 2.32, 0.2], [3.25, 2.32, 0.2], glassFill);
      d.outline([[3.25, 0.26, 0.2], [7.75, 0.26, 0.2], [7.75, 2.32, 0.2], [3.25, 2.32, 0.2]], { width: 0.8 });
      d.line([5.5, 0.26, 0.2], [5.5, 2.32, 0.2], { width: 0.7 });
      d.line([4.1, 1.45, 0.22], [4.75, 2.1, 0.22], { width: 0.4, color: paper, alpha: 0.85 });
      d.line([4.45, 1.4, 0.22], [4.85, 1.8, 0.22], { width: 0.35, color: paper, alpha: 0.75 });
      // Bottom kick-rail & stepped canopy roof with fascia trim
      d.box({ at: [5.5, 0.14, 0.2], size: [4.6, 0.12, 0.08], fill: frameFill }, { width: 0.65 });
      d.box({ at: [5.5, 2.32, 0.88], size: [4.95, 0.16, 1.72], fill: surface(look, "table", tint(PALETTE.yellow, 0.34, paper)) }, { width: 0.88 });
      d.box({ at: [5.5, 2.48, 0.88], size: [5.08, 0.06, 1.84], fill: paper }, { width: 0.7 });
      // Posts with solid square column base plates (柱脚底座)
      for (const [px, pz] of [[3.2, 0.2], [7.8, 0.2], [3.2, 1.55], [7.8, 1.55]]) {
        d.box({ at: [px, 0, pz], size: [0.22, 0.09, 0.22], fill: frameFill }, { width: 0.65 });
        d.tube([px, 0.09, pz], 0.045, [px, 2.32, pz], 0.045, { fill: paper }, { width: 0.75 });
      }
      // Slatted wooden bench inside bus stop shelter
      drawSlattedBench(d, 5.3, 0, 0.8, 0, 2.6);

      // Accurate Bus Stop Sign & Street Postbox
      drawBusSign(d, 8.4, 1.6);
      drawPostbox(d, -2.1, 1.55);
    }

    // Graceful Swan-Neck Streetlamps along north sidewalk
    for (const lx of [-18, -8, 12, 22]) {
      drawSwanLamp(d, lx, 2.05, 1);
    }

    if (D) {
      // Live Route 7 Yellow Bus (cylindrical wheels, mirrors, folding door, roof AC)
      const bus = busPositionAt(t);
      if (bus.visible && Math.abs(bus.x) < 34) {
        drawYellowBus(d, bus.x, BUS_Z);
      }
    }

    // South Row-Houses across the street (clean warm-paper walls + accurate coloured roofs/shutters/awnings)
    for (const b of ROW_HOUSES) {
      drawTownhouse(d, b, 13.6);
    }
  },
};
