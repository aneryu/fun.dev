// Line-up: the whole cast walks in, stands in a row against a height chart, and each in turn does
// one move of their own. For comparing designs side by side (bodies, hair, colours).

import { clamp } from "../math.js";
import { drawFigure, facing, makeFigure, solvePose } from "../figure.js";
import { perform } from "../act.js";
import { CAST, drawCharacter, outfit } from "../cast.js";

const DURATION = 10;
const WALL_Z = -1.2;
const SPACING = 0.92;
const spot = (i) => [(i - (CAST.length - 1) / 2) * SPACING, 0.15 * (i % 2)];
const CAMERA = [0, 1.4, 9]; // everyone ends up looking here

// One signature move each, and the face that goes with it.
const MOVES = {
  hasty: [{ do: "arm", side: "L", pose: "watch" }, { do: "look", at: "wrist" }, { do: "face", smile: -0.7 }],
  slow: [{ do: "arm", side: "R", pose: "wave" }, { do: "face", smile: 0.6 }],
  cool: [{ do: "look", at: [3, 1.5, 6] }, { do: "face", eyes: 0.5, smile: 0.2 }],
  sunny: [{ do: "arm", pose: "bigWave" }, { do: "hop", height: 0.14 }, { do: "face", smile: 1, open: 0.6 }],
  gloomy: [{ do: "arm", side: "R", pose: "halfUp" }, { do: "face", smile: -0.9 }],
  drama: [{ do: "arm", pose: "sky" }, { do: "look", at: [0, 7, 4] }, { do: "face", open: 0.9, eyes: 0 }],
  exact: [{ do: "arm", side: "R", pose: "up" }, { do: "face", smile: -0.2, open: 0.3 }],
  timid: [{ do: "arm", pose: "onHead" }, { do: "body", crouch: 0.2, lean: 0.15 }, { do: "face", eyes: 1.6, open: 0.5 }],
};

function cuesFor(character, i) {
  const [x, z] = spot(i);
  const cue = 4.2 + i * 0.5;
  const cues = [
    { t: 0, do: "walk", to: [x, z] },
    { t: 3.2, do: "turn", toward: [CAMERA[0] * 0.3 + x * 0.7 + 0.6, CAMERA[2]], dur: 0.5 },
    { t: 3.4, do: "look", at: CAMERA },
    { t: 3.5, do: "habit" },
  ];
  if (character.id === "cool") cues.push({ t: 0, do: "arm", pose: "pocket", dur: 0.01 });
  if (character.id === "gloomy") cues.push({ t: 0, do: "arm", side: "L", pose: "carry", dur: 0.01 });
  for (const move of MOVES[character.id]) {
    const at = move.at === "wrist" ? [x + 0.3, 1.0, z + 0.5] : move.at;
    cues.push({ t: cue, ...move, at });
  }
  // Back to rest.
  const rest = cue + 1.5;
  if (character.id !== "cool") cues.push({ t: rest, do: "arm", side: character.id === "gloomy" ? "R" : "both", pose: "swing" });
  cues.push({ t: rest, do: "look", at: CAMERA }, { t: rest, do: "body", crouch: 0, lean: 0 });
  cues.push({ t: rest, do: "face", smile: character.face?.smile ?? 0, open: 0, eyes: character.face?.eyes ?? 1 });
  return cues;
}

const stages = new Map();
function stageFor({ body = "mixed" } = {}) {
  if (!stages.has(body)) {
    stages.set(body, CAST.map((character, i) => {
      const wear = outfit(character, body);
      const fig = makeFigure(wear.build);
      const [x, z] = spot(i);
      // Everyone starts far enough back to arrive at their own pace by about three seconds in.
      const from = x - Math.min(2.6 * (character.rhythm.walkSpeed || 1.25), 4.5);
      const performance = perform(fig, character, cuesFor(character, i), { start: [from, z], yaw: Math.PI / 2, duration: DURATION });
      return { character, fig, performance, body: wear.body };
    }));
  }
  return stages.get(body);
}

function drawBackdrop(d) {
  const look = d.look;
  const faint = { alpha: 0.4, width: 0.6 };
  d.quad([-40, 0, WALL_Z], [40, 0, WALL_Z], [40, 12, WALL_Z], [-40, 12, WALL_Z], look.paper);
  d.line([-6.5, 0, WALL_Z], [6.5, 0, WALL_Z], { taper: 1 });
  // Height chart.
  for (let h = 1.0; h <= 2.01; h += 0.2) {
    d.line([-4.6, h, WALL_Z + 0.002], [4.6, h, WALL_Z + 0.002], { ...faint, taper: 1 });
  }
}

export default {
  id: "lineup",
  duration: DURATION,
  fps: 30,
  actors: CAST.map((c) => c.id),

  camera(aspect, t) {
    if (aspect === "portrait") {
      // A tall frame sees three at a time, so it travels along the row.
      const x = -3.1 + 6.2 * clamp((t - 1.5) / 7.5, 0, 1);
      return { eye: [x + 0.3, 1.5, 9.5], target: [x, 1.05, 0], fov: 21 };
    }
    return { eye: [0.4, 1.5, 12 - 0.08 * t], target: [0, 0.98, 0], fov: 22 };
  },

  // For the tests, each actor is checked on their own.
  figure: ({ actor, body } = {}) => stageFor({ body }).find((s) => s.character.id === actor).fig,
  outfit: ({ actor, body } = {}) => stageFor({ body }).find((s) => s.character.id === actor).body,
  pose: (t, { actor, body } = {}) => stageFor({ body }).find((s) => s.character.id === actor).performance.pose(t),
  colliders: () => [{ name: "wall", type: "box", center: [0, 3, WALL_Z - 0.05], half: [40, 3, 0.05] }],

  draw(d, t, options = {}) {
    drawBackdrop(d);
    for (const { character, fig, performance, body } of stageFor(options)) {
      const joints = drawCharacter(d, fig, character, performance, t, { solvePose, drawFigure, facing }, [0, 0, 0], body);
      if (d.look.shadow === "blob") {
        const lifted = Math.min(joints.footL[1], joints.footR[1]);
        const k = clamp(1 - lifted * 2.5, 0.4, 1);
        d.groundEllipse([(joints.pelvis[0] + (joints.footL[0] + joints.footR[0]) / 2) / 2 - 0.05, 0, joints.pelvis[2] + 0.1], 0.34 * k, 0.13 * k, 0.1, d.look.tone);
      }
    }
  },
};
