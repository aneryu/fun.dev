// Zone 1: Home Room — thick architectural walls (0.22m) so interior strokes never bleed
// through exterior faces, plus refined window mullions, porch mat, plant, and full colliders.

import { clamp } from "../../show/math.js";
import { PALETTE, surface, tint } from "../palette.js";
import { WINDOW_WARM, drawDeskLamp, drawMug, drawPottedPlant } from "../props.js";

export const HOME_BOUNDS = { x0: -10, x1: -2, z0: -10, z1: -2, h: 3.3, t: 0.22 };
const DOOR_X0 = -6.75;
const DOOR_X1 = -5.25;
const DOOR_H = 2.25;

export const homeZone = {
  id: "home",
  name: { zh: "你的小屋", en: "Your Room" },
  bounds: [HOME_BOUNDS.x0, HOME_BOUNDS.x1, HOME_BOUNDS.z0, HOME_BOUNDS.z1],

  colliders(state) {
    const { x0, x1, z0, z1, h, t } = HOME_BOUNDS;
    const cols = [
      // Solid outer walls (north, west, east)
      { x0, x1, z0, z1: z0 + t, yMax: h },
      { x0, x1: x0 + t, z0, z1, yMax: h },
      { x0: x1 - t, x1, z0, z1, yMax: h },
      // Front wall split around doorway
      { x0, x1: DOOR_X0, z0: z1 - t, z1, yMax: h },
      { x0: DOOR_X1, x1, z0: z1 - t, z1, yMax: h },
      // Desk in north-east corner
      { x0: -4.4, x1: -2.45, z0: -9.15, z1: -7.9, yMax: 0.9 },
      // Chair
      { x0: -4.02, x1: -3.38, z0: -7.42, z1: -6.78, yMax: 0.95 },
      // Bed along the north wall (you wake up beside it)
      { x0: -8.95, x1: -6.85, z0: -9.78, z1: -8.75, yMax: 0.55 },
      // Bookshelf flush against west inner wall
      { x0: -9.76, x1: -9.14, z0: -8.45, z1: -5.55, yMax: 2.15 },
      // Exterior potted plant beside front door
      { x0: -4.85, x1: -4.25, z0: z1 + 0.15, z1: z1 + 0.75, yMax: 1.0 },
    ];
    if (!state.homeDoorOpen) {
      cols.push({ id: "home-door", x0: DOOR_X0, x1: DOOR_X1, z0: z1 - t, z1, yMax: DOOR_H });
    }
    return cols;
  },

  floors() {
    return [];
  },

  interactables(state) {
    return [
      {
        id: "home-bed",
        kind: "act",
        pos: [-7.9, 0.6, -9.2],
        radius: 2.4,
        size: 1.0, // the whole bed
        label: { zh: "睡到明天（翻到下一页）", en: "Sleep till tomorrow (turn the page)" },
        onInteract(ctx) {
          ctx.act?.({ verb: "sleep" });
        },
      },
      {
        id: "home-shelf",
        kind: "shelf",
        pos: [-8.5, 1.45, -2.4],
        radius: 2.2,
        label: { zh: "看看纪念品架", en: "Look at the keepsake shelf" },
      },
      {
        id: "home-door",
        kind: "door",
        pos: [-6.0, 1.25, -2.0],
        radius: 2.8,
        reach: 1.85, // sim/life/actions.js door(): REACH + 0.6 from the doorway
        size: 0.9, // the whole doorway (someone standing in it doesn't steal E)
        label: state.homeDoorOpen
          ? { zh: "关上门", en: "Close door" }
          : { zh: "推开门出去", en: "Open door" },
        onInteract(ctx) {
          ctx.act?.({ verb: "door", target: "home" });
        },
      },
      {
        id: "home-chair",
        kind: "seat",
        pos: [-3.7, 0.55, -7.1],
        radius: 2.5,
        label: { zh: "坐到桌前", en: "Sit at desk" },
        seat: { x: -3.7, y: 0, z: -7.1, yaw: Math.PI, standPos: [-4.6, 0, -6.7] },
      },
      {
        id: "home-desk",
        kind: "inspect",
        pos: [-3.4, 0.95, -8.5],
        radius: 2.5,
        label: { zh: "看看桌上的便利贴", en: "Read desk note" },
        dialogue: {
          speaker: { zh: "便利贴", en: "Sticky Note" },
          lines: [
            {
              zh: "「今天天气不错，出去走走吧。7 路小黄巴每半分钟会经过主街，广场的风向标一直在转，北边高台能俯瞰整片街区。」",
              en: "\"Nice weather today. Go for a walk — the Route 7 bus passes Main Street every half minute, and the north terrace overlooks the whole neighborhood.\"",
            },
            {
              zh: "「累了可以随时在桌前、公交站、咖啡桌或池塘边的长椅上坐一会儿。」",
              en: "\"Whenever you want a breather, you can sit at the desk, the bus stop, the cafe table, or by the park pond.\"",
            },
          ],
        },
      },
    ];
  },

  draw(d, t, state) {
    const look = d.look;
    const { x0, x1, z0, z1, h, t: wt } = HOME_BOUNDS;
    const paper = look.paper;
    const wallColor = tint(PALETTE.yellow, 0.08, paper);
    const roofColor = tint(PALETTE.yellow, 0.24, paper);
    const S = d.part !== "dynamic"; // static layer (cached per chunk)
    const D = d.part !== "static"; // dynamic layer (rebuilt every frame)
    const sunFill = surface(look, "sun", PALETTE.yellow);

    if (S) {
      // Interior floor & rug (strictly inside thick walls)
      d.quad([x0 + wt, 0.005, z0 + wt], [x1 - wt, 0.005, z0 + wt], [x1 - wt, 0.005, z1 - wt], [x0 + wt, 0.005, z1 - wt], paper);
      const rugFill = surface(look, "rug", tint(PALETTE.blue, 0.22, paper));
      d.quad([-8.4, 0.012, -7.8], [-4.8, 0.012, -7.8], [-4.8, 0.012, -3.6], [-8.4, 0.012, -3.6], rugFill);
      d.outline([[-8.4, 0.015, -7.8], [-4.8, 0.015, -7.8], [-4.8, 0.015, -3.6], [-8.4, 0.015, -3.6]], { width: 0.7 });

      // Sunlit floor patch from east window (drawn only where real shadows can't produce it)
      if (!d.realShadows) {
        d.quad([-5.6, 0.02, -7.2], [-2.3, 0.02, -7.4], [-2.3, 0.02, -4.4], [-5.6, 0.02, -4.2], sunFill);
      }
    }
    if (D) {
      // Your own lights: ceiling bulb in the evening, desk lamp later
      if (d.light && d.env) {
        const evening = d.env.lamps;
        d.light([-6.0, 2.75, -6.0], WINDOW_WARM, 9, 1.7 * evening);
        d.light([-2.95, 1.3, -8.6], WINDOW_WARM, 4.5, 1.2 * evening);
        // The bulb you can see (it's what makes the room read as "lit").
        if (evening > 0.05 && d.glow) d.ball([-6.0, 2.78, -6.0], 0.08, { fill: d.glow([1, 0.86, 0.55], evening) }, { width: 0.4 });
      }
    }

    if (S) {
      // Solid 0.22m-thick walls (prevents interior artwork/strokes from ever bleeding outside!)
      // North wall
      d.box({ at: [(x0 + x1) * 0.5, 0, z0 + wt * 0.5], size: [x1 - x0, h, wt], fill: wallColor }, { width: 0.9 });
      // West wall
      d.box({ at: [x0 + wt * 0.5, 0, (z0 + z1) * 0.5], size: [wt, h, z1 - z0 - wt * 2], fill: wallColor }, { width: 0.9 });

      // East wall split around window opening (z in [-7.4, -4.4], y in [1.0, 2.45])
      const wz0 = -7.4;
      const wz1 = -4.4;
      const wy0 = 1.0;
      const wy1 = 2.45;
      const ex = x1 - wt * 0.5;
      d.box({ at: [ex, 0, (z0 + wt + wz0) * 0.5], size: [wt, h, wz0 - (z0 + wt)], fill: wallColor }, { width: 0.85 });
      d.box({ at: [ex, 0, (wz1 + z1 - wt) * 0.5], size: [wt, h, z1 - wt - wz1], fill: wallColor }, { width: 0.85 });
      d.box({ at: [ex, 0, (wz0 + wz1) * 0.5], size: [wt, wy0, wz1 - wz0], fill: wallColor }, { width: 0.85 });
      d.box({ at: [ex, wy1, (wz0 + wz1) * 0.5], size: [wt, h - wy1, wz1 - wz0], fill: wallColor }, { width: 0.85 });
      // Window sill & mullions centered in wall thickness
      d.box({ at: [ex, wy0 - 0.04, (wz0 + wz1) * 0.5], size: [wt + 0.14, 0.08, wz1 - wz0 + 0.16], fill: paper }, { width: 0.7 });
      d.line([ex, wy0, -5.9], [ex, wy1, -5.9], { width: 0.65 });
      d.line([ex, (wy0 + wy1) * 0.5, wz0], [ex, (wy0 + wy1) * 0.5, wz1], { width: 0.55, alpha: 0.7 });

      // South wall split around doorway
      const sz = z1 - wt * 0.5;
      d.box({ at: [(x0 + DOOR_X0) * 0.5, 0, sz], size: [DOOR_X0 - x0, h, wt], fill: wallColor }, { width: 0.9 });
      d.box({ at: [(DOOR_X1 + x1) * 0.5, 0, sz], size: [x1 - DOOR_X1, h, wt], fill: wallColor }, { width: 0.9 });
      d.box({ at: [(DOOR_X0 + DOOR_X1) * 0.5, DOOR_H, sz], size: [DOOR_X1 - DOOR_X0, h - DOOR_H, wt], fill: wallColor }, { width: 0.85 });

      // Exterior stone base plinth (勒脚) wrapping outer perimeter (clear of doorway)
      const plinthFill = tint(PALETTE.tone, 0.75, paper);
      d.box({ at: [(x0 + x1) * 0.5, 0, z0 - 0.02], size: [x1 - x0 + 0.08, 0.24, 0.06], fill: plinthFill }, { width: 0.65 });
      d.box({ at: [x0 - 0.02, 0, (z0 + z1) * 0.5], size: [0.06, 0.24, z1 - z0 + 0.08], fill: plinthFill }, { width: 0.65 });
      d.box({ at: [x1 + 0.02, 0, (z0 + z1) * 0.5], size: [0.06, 0.24, z1 - z0 + 0.08], fill: plinthFill }, { width: 0.65 });
      d.box({ at: [(x0 + DOOR_X0) * 0.5, 0, z1 + 0.02], size: [DOOR_X0 - x0 + 0.04, 0.24, 0.06], fill: plinthFill }, { width: 0.65 });
      d.box({ at: [(DOOR_X1 + x1) * 0.5, 0, z1 + 0.02], size: [x1 - DOOR_X1 + 0.04, 0.24, 0.06], fill: plinthFill }, { width: 0.65 });

      // Roof slab with stepped parapet & terracotta chimney
      d.box({ at: [(x0 + x1) * 0.5, h, (z0 + z1) * 0.5], size: [x1 - x0 + 0.4, 0.24, z1 - z0 + 0.4], fill: surface(look, "table", roofColor) }, { width: 0.95 });
      d.box({ at: [-8.6, h + 0.24, -8.4], size: [0.75, 0.9, 0.75], fill: surface(look, "pot", PALETTE.terracotta) }, { width: 0.8 });
      d.box({ at: [-8.6, h + 1.14, -8.4], size: [0.88, 0.1, 0.88], fill: paper }, { width: 0.65 });

      // Exterior overhang above front door with closed side triangular brackets
      const ohFill = surface(look, "window", tint(PALETTE.blue, 0.45, paper));
      const ohL = DOOR_X0 - 0.35;
      const ohR = DOOR_X1 + 0.35;
      d.quad([ohL, DOOR_H + 0.28, z1 + 0.02], [ohR, DOOR_H + 0.28, z1 + 0.02], [ohR, DOOR_H + 0.06, z1 + 0.78], [ohL, DOOR_H + 0.06, z1 + 0.78], ohFill);
      d.outline([[ohL, DOOR_H + 0.28, z1 + 0.02], [ohR, DOOR_H + 0.28, z1 + 0.02], [ohR, DOOR_H + 0.06, z1 + 0.78], [ohL, DOOR_H + 0.06, z1 + 0.78]], { width: 0.75 });
      for (const ox of [ohL, ohR]) {
        const t0 = [ox, DOOR_H + 0.28, z1 + 0.02];
        const t1 = [ox, DOOR_H + 0.06, z1 + 0.78];
        const t2 = [ox, DOOR_H + 0.06, z1 + 0.02];
        d.tri(t0, t1, t2, paper);
        d.outline([t0, t1, t2], { width: 0.65 });
      }

      // Exterior doorstep mat & accurate terracotta potted plant
      d.quad([-6.7, 0.014, z1 + 0.16], [-5.3, 0.014, z1 + 0.16], [-5.3, 0.014, z1 + 0.86], [-6.7, 0.014, z1 + 0.86], tint(PALETTE.orange, 0.45, paper));
      d.outline([[-6.7, 0.018, z1 + 0.16], [-5.3, 0.018, z1 + 0.16], [-5.3, 0.018, z1 + 0.86], [-6.7, 0.018, z1 + 0.86]], { width: 0.65 });
      drawPottedPlant(d, -4.55, 0, z1 + 0.45, 1.0);
      d.groundHatch([-4.45, 0, z1 + 0.55], 0.32, 0.22, 0.3);
    }

    if (D) {
      // Animated hinged door leaf (pivots cleanly inward from inner wall face)
      const targetOpen = state.homeDoorOpen ? 1 : 0;
      state.homeDoorAnim = state.homeDoorAnim ?? targetOpen;
      state.homeDoorAnim = clamp(state.homeDoorAnim + (targetOpen - state.homeDoorAnim) * 0.14, 0, 1);
      const angle = state.homeDoorAnim * 1.45;
      const dw = DOOR_X1 - DOOR_X0 - 0.04;
      const hingeZ = z1 - wt;
      const dx = DOOR_X0 + 0.02 + Math.cos(angle) * dw;
      const dz = hingeZ - Math.sin(angle) * dw;
      const doorFill = surface(look, "door", tint(PALETTE.yellow, 0.35, paper));
      d.quad([DOOR_X0 + 0.02, 0.02, hingeZ], [dx, 0.02, dz], [dx, DOOR_H - 0.02, dz], [DOOR_X0 + 0.02, DOOR_H - 0.02, hingeZ], doorFill);
      d.outline([[DOOR_X0 + 0.02, 0.02, hingeZ], [dx, 0.02, dz], [dx, DOOR_H - 0.02, dz], [DOOR_X0 + 0.02, DOOR_H - 0.02, hingeZ]], { width: 0.9 });
      const hx = DOOR_X0 + 0.02 + Math.cos(angle) * (dw * 0.85);
      const hz = hingeZ - Math.sin(angle) * (dw * 0.85);
      d.ball([hx, 1.05, hz], 0.055, { fill: PALETTE.orange }, { width: 0.7 });
    }

    if (S) {
      // Desk, ceramic mug with handle, articulated desk lamp, chair
      const tableFill = surface(look, "table", tint(PALETTE.yellow, 0.28, paper));
      d.box({ at: [-3.42, 0.72, -8.52], size: [1.76, 0.08, 1.06], fill: tableFill }, { width: 0.85 });
      for (const [lx, lz] of [[-4.22, -8.96], [-2.62, -8.96], [-4.22, -8.08], [-2.62, -8.08]]) {
        d.line([lx, 0, lz], [lx, 0.72, lz], { width: 0.85 });
      }
      drawMug(d, -3.9, 0.8, -8.3, PALETTE.orange);
      drawDeskLamp(d, -2.85, 0.8, -8.7);

      const seatFill = surface(look, "seat", PALETTE.orange);
      d.box({ at: [-3.7, 0.44, -7.1], size: [0.54, 0.06, 0.54], fill: seatFill }, { width: 0.8 });
      d.box({ at: [-3.7, 0.5, -6.86], size: [0.54, 0.46, 0.06], fill: seatFill }, { width: 0.8 });
      for (const [cx, cz] of [[-3.94, -7.34], [-3.46, -7.34], [-3.94, -6.86], [-3.46, -6.86]]) {
        d.line([cx, 0, cz], [cx, 0.44, cz], { width: 0.75 });
      }

      // Bookshelf flush against west inner wall (x = -9.78)
      d.box({ at: [-9.45, 0, -7.0], size: [0.54, 2.05, 2.75], fill: paper }, { width: 0.8 });
      for (const sy of [0.5, 1.0, 1.5]) {
        d.line([-9.17, sy, -8.36], [-9.17, sy, -5.64], { width: 0.65 });
      }
      d.box({ at: [-9.35, 1.02, -7.6], size: [0.28, 0.34, 0.44], fill: PALETTE.blue }, { width: 0.6 });
      d.box({ at: [-9.35, 1.52, -6.4], size: [0.28, 0.3, 0.38], fill: seatFill }, { width: 0.6 });

      // Framed picture cleanly mounted on north inner wall face (z = -9.78 + 0.03)
      const pz = z0 + wt + 0.03;
      const picFill = surface(look, "picture", tint(PALETTE.blue, 0.35, paper));
      d.quad([-7.2, 1.45, pz], [-5.4, 1.45, pz], [-5.4, 2.45, pz], [-7.2, 2.45, pz], picFill);
      d.outline([[-7.2, 1.45, pz], [-5.4, 1.45, pz], [-5.4, 2.45, pz], [-7.2, 2.45, pz]], { width: 0.8 });
      d.line([-7.1, 1.82, pz + 0.015], [-5.5, 1.82, pz + 0.015], { width: 0.55 });
      d.disc([-6.0, 2.15, pz + 0.02], 0.14, sunFill);

      // Bed: frame, mattress, pillow and a folded blanket
    d.box({ at: [-7.9, 0, -9.265], size: [2.1, 0.32, 1.03], fill: tint(PALETTE.terracotta, 0.5, paper) }, { width: 0.75 });
    d.box({ at: [-7.9, 0.32, -9.265], size: [2.0, 0.16, 0.95], fill: paper }, { width: 0.7 });
    d.box({ at: [-8.65, 0.48, -9.265], size: [0.42, 0.1, 0.7], fill: tint(PALETTE.blue, 0.2, paper) }, { width: 0.55 });
    d.box({ at: [-7.4, 0.48, -9.265], size: [0.9, 0.08, 0.97], fill: tint(PALETTE.yellow, 0.55, paper) }, { width: 0.55 });
    // Keepsake shelf on the front wall, left of the door (things on it are drawn live)
    for (const sy of [1.2, 1.6]) d.box({ at: [-8.5, sy, -2.35], size: [1.8, 0.04, 0.26], fill: tint(PALETTE.terracotta, 0.45, paper) }, { width: 0.6 });
    // House number plaque outside the door
      d.box({ at: [-4.6, 1.55, z1 + 0.04], size: [0.45, 0.3, 0.06], fill: sunFill }, { width: 0.65 });
    }
    void t;
  },
};
