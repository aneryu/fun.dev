// The explainer kit: turns a list of beats into a clip the stage can play. A beat is one picture
// held for a few seconds: who stands where and does what, the props (drawn by the beat itself),
// labels pinned to points in the scene, and one caption. Beats are joined by cuts.
//
// beat: {
//   say: "caption",  dur: seconds,
//   box: [x0, x1, y0, y1] | { landscape, portrait } | (u, tall) => box     what must be in the picture
//   cast: { name: { who?, at: [x, z], yaw?, cues?: [...] | (A) => [...], hide? } }
//         name "yellow" / "blue" are the two leads; `who` is a cast id or a character object
//   draw(d, s)                 props; s: { u, dur, tall, j: joints by name, A: actors by name,
//                              ramp(t0, t1), pop(t0, len?), label(at, text, opts?) }
// }

import { add, addScaled, lerp, mix, normalize, project, ramp, saturate, track } from "../math.js";
import { fitCamera } from "../camera.js";
import { drawJoints, duo, enlist, getCharacter, outfit } from "../cast.js";
import { layFigure, makeFigure } from "../figure.js";

export const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export const tint = (color, amount, paper = [1, 1, 1]) => color.map((c, i) => paper[i] + (c - paper[i]) * amount);
export const INK = hex("#211F17");
export const PAPER = hex("#FFFFFF");
export const YELLOW = hex("#FFD43B"); // what the worker takes home
export const ORANGE = hex("#F28C28"); // machines and materials used up
export const BLUE = hex("#4BA3C7"); // the part left over
export const DEEP = hex("#064F67");
export const BROWN = hex("#7A5A36");
export const GREY = hex("#B9B5A8");
export const TONE = hex("#E7E4DA");
export const CREAM = hex("#FFF7D6");
export const RUST = hex("#9C3A12");
export const GOLD = tint(YELLOW, 0.45);
const css = (c, a = 1) => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`;

export const LEADS = duo("same");
// A lead in other clothes: the same person, told apart by colour (other workers, other owners).
export const recolour = (base, body, bottom, hair) => {
  const c = typeof base === "string" ? LEADS[base] || getCharacter(base) : base;
  return { ...c, body: { ...c.body, color: body, bottom: c.body.bottom && { ...c.body.bottom, color: bottom || c.body.bottom.color } }, hair: c.hair && { ...c.hair, color: hair || c.hair.color } };
};

// The supporting cast, the same in every episode.
export const ROLES = {
  tailor: recolour("sunny", tint(BROWN, 0.5)),
  farmer: recolour("slow", tint(BROWN, 0.35)),
  worker2: recolour("yellow", tint(YELLOW, 0.5), GREY, BROWN), // other workers: paler yellows
  worker3: recolour("yellow", tint(YELLOW, 0.25), BROWN, GREY),
  woman: recolour("sunny", TONE), // a working woman
  child: recolour("timid", tint(YELLOW, 0.4)),
  boss2: recolour("blue", DEEP, INK), // other owners: other blues
  boss3: recolour("blue", tint(BLUE, 0.5), DEEP, BROWN),
  boss4: recolour("exact", tint(BLUE, 0.75)),
  manager: recolour("exact", GREY),
  inspector: recolour("cool", TONE),
  merchant: recolour("hasty", tint(BROWN, 0.6), BROWN),
  lender: getCharacter("gloomy"), // white shirt, tie, briefcase
  landlord: getCharacter("drama"), // black coat, scarf, golden curls
};

export const ease = (x) => { const k = saturate(x); return k * k * (3 - 2 * k); };
// Arrives a little too far and settles, like something put down firmly.
export const pop = (x) => { const k = saturate(x); return k <= 0 ? 0 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; };

const STAGE = { landscape: [-2.5, 2.5, -0.55, 2.95], portrait: [-1.7, 1.7, -1.0, 3.3] };
// Ready-made framings: WIDE holds a row of five people, MID three, CLOSE two and a diagram over them.
export const WIDE = STAGE;
export const MID = { landscape: [-2.2, 2.2, -0.5, 2.9], portrait: [-1.45, 1.45, -0.9, 3.2] };
export const CLOSE = { landscape: [-1.9, 1.9, -0.45, 2.85], portrait: [-1.2, 1.2, -0.8, 3.1] };
const FONT = '"Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", "Source Han Sans SC", sans-serif';
const MONO = '"SFMono-Regular", Consolas, "Liberation Mono", Menlo, "Noto Sans Mono CJK SC", "Noto Sans CJK SC", monospace';
const TITLE = 1.7; // seconds the episode title stays up

// Breaks a caption into lines no wider than `max`; punctuation never starts a line.
function wrap(ctx, text, max) {
  const lines = [];
  let line = "";
  for (const ch of text) {
    if (line && ctx.measureText(line + ch).width > max && !"，。；：！？、）”》—".includes(ch)) {
      lines.push(line);
      line = ch;
    } else line += ch;
  }
  if (line) lines.push(line);
  // A last line of one or two characters reads badly: take some from the line before.
  const n = lines.length;
  if (n > 1 && lines[n - 1].length <= 2 && lines[n - 2].length > 6) {
    lines[n - 1] = lines[n - 2].slice(-2) + lines[n - 1];
    lines[n - 2] = lines[n - 2].slice(0, -2);
  }
  return lines;
}

export function episode({ id, no, title, beats }) {
  const starts = [];
  let total = 0;
  for (const b of beats) {
    starts.push(total);
    total += b.dur;
  }
  const beatAt = (t) => {
    let i = starts.length - 1;
    while (i > 0 && starts[i] > t) i--;
    return i;
  };
  const parked = { yellow: enlist(LEADS.yellow, [], { start: [40, 0], yaw: 0, duration: 1 }), blue: enlist(LEADS.blue, [], { start: [44, 0], yaw: 0, duration: 1 }) };

  // Actors are built the first time a beat is shown.
  const companies = new Map();
  const company = (i) => {
    if (companies.has(i)) return companies.get(i);
    const beat = beats[i];
    const A = {};
    companies.set(i, A);
    for (const [name, spec] of Object.entries(beat.cast || {})) {
      const who = spec.who || name;
      const character = typeof who === "string" ? LEADS[who] || getCharacter(who) : who;
      const cues = typeof spec.cues === "function" ? spec.cues(A) : spec.cues || [];
      A[name] = enlist(character, cues, { start: spec.at, yaw: spec.yaw ?? 0, duration: beat.dur + 0.3, rhythm: spec.rhythm, posture: spec.posture });
      A[name].hide = spec.hide;
    }
    return A;
  };

  const boxOf = (beat, u, tall) => {
    let box = beat.box;
    if (typeof box === "function") box = box(u, tall);
    if (box && !Array.isArray(box)) box = tall ? box.portrait : box.landscape;
    if (box && typeof box[0] === "object") box = track(box, u);
    return box || (tall ? STAGE.portrait : STAGE.landscape);
  };

  return {
    id, no, title, beats, starts,
    duration: total,
    fps: 30,
    actors: ["yellow", "blue"],
    cuts: starts.slice(1),

    camera(aspect, t, options, ratio) {
      const i = beatAt(t);
      const beat = beats[i];
      const tall = ratio < 1;
      return fitCamera(ratio, boxOf(beat, t - starts[i], tall), { z: 0, fov: 22, margin: 1.04, side: 0.4, raise: 0.25, ...beat.cam });
    },

    figure: ({ actor } = {}) => parked[actor || "yellow"].fig,
    outfit: ({ actor } = {}) => parked[actor || "yellow"].body,
    pose(t, { actor } = {}) {
      const i = beatAt(t);
      const a = company(i)[actor];
      return a ? a.pose(t - starts[i]) : parked[actor].pose(0);
    },
    colliders: () => [],

    draw(d, t) {
      const i = beatAt(t);
      const beat = beats[i];
      const u = t - starts[i];
      const A = company(i);
      const s = {
        u, dur: beat.dur, tall: d.camera.aspect < 1, A, j: {},
        ramp: (t0, t1) => ramp(u, t0, t1),
        // 1 between t0 and t1 (to the end of the beat if t1 is left out), fading in and out.
        show: (t0, t1 = 1e9, fade = 0.3) => ramp(u, t0, t0 + fade) * (1 - ramp(u, t1, t1 + fade)),
        pop: (t0, len = 0.3) => pop((u - t0) / len),
        label: (at, text, opts = {}) => { if ((opts.alpha ?? 1) > 0.01) d.notes.push({ at, text: String(text), ...opts }); },
      };
      d.notes = [];
      if (beat.ground !== false) d.line([-9, 0, beat.groundZ ?? -0.9], [9, 0, beat.groundZ ?? -0.9], { taper: 1, width: 0.8 });
      for (const [name, a] of Object.entries(A)) {
        const hidden = typeof a.hide === "function" ? a.hide(u) : a.hide;
        if (hidden) continue;
        s.j[name] = a.draw(d, u);
        if (d.look.shadow === "blob") d.groundEllipse([s.j[name].pelvis[0], 0, s.j[name].pelvis[2] + 0.08], 0.27, 0.1, 0, d.look.tone);
      }
      if (beat.draw) beat.draw(d, s);
    },

    overlay(ctx, W, H, t, options = {}, drawing = null) {
      const i = beatAt(t);
      const beat = beats[i];
      const u = t - starts[i];
      const tall = H > W;
      const unit = Math.min(W, H) / 100;
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";

      // Labels pinned to the scene.
      if (drawing && drawing.notes) {
        for (const n of drawing.notes) {
          const p = project(drawing.camera.viewProj, n.at);
          if (p[3] <= 0) continue;
          const x = (p[0] * 0.5 + 0.5) * W + (n.dx || 0) * unit;
          const y = (0.5 - p[1] * 0.5) * H + (n.dy || 0) * unit;
          const size = (n.size || 3.1) * unit * (tall ? 1.12 : 1);
          ctx.save();
          ctx.globalAlpha = saturate(n.alpha ?? 1);
          ctx.font = `${n.weight || 700} ${size}px ${n.mono ? MONO : FONT}`;
          ctx.textAlign = n.align || "center";
          if (n.bg) {
            const w = ctx.measureText(n.text).width + size * 0.7;
            const left = n.align === "left" ? x - size * 0.35 : n.align === "right" ? x - w + size * 0.35 : x - w / 2;
            ctx.fillStyle = css(n.bg === true ? CREAM : n.bg);
            ctx.strokeStyle = css(INK);
            ctx.lineWidth = 0.34 * unit;
            ctx.beginPath();
            ctx.rect(left, y - size * 0.72, w, size * 1.44);
            ctx.fill();
            if (n.frame !== false) ctx.stroke();
          } else if (n.halo !== false) {
            ctx.strokeStyle = "rgba(255,255,255,0.92)";
            ctx.lineWidth = size * 0.3;
            ctx.strokeText(n.text, x, y);
          }
          ctx.fillStyle = css(n.color || INK);
          ctx.fillText(n.text, x, y);
          ctx.restore();
        }
      }

      // The caption: a card along the bottom, there for the whole beat.
      if (beat.say) {
        const size = (tall ? 4.5 : 3.5) * unit;
        ctx.font = `700 ${size}px ${FONT}`;
        const lines = wrap(ctx, beat.say, W * (tall ? 0.86 : 0.8));
        const row = size * 1.42;
        const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + size * 1.5;
        const h = lines.length * row + size * 0.75;
        const k = pop((u - 0.12) / 0.26);
        const out = ease((u - (beat.dur - 0.16)) / 0.16);
        ctx.save();
        ctx.translate(W / 2, (tall ? 0.865 : 0.9) * H);
        ctx.scale(0.9 + 0.1 * k, 0.9 + 0.1 * k);
        ctx.globalAlpha = saturate(k * 2) * (1 - out);
        ctx.fillStyle = css(CREAM);
        ctx.strokeStyle = css(INK);
        ctx.lineWidth = 0.5 * unit;
        ctx.beginPath();
        ctx.rect(-w / 2, -h / 2, w, h);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = css(INK);
        ctx.textAlign = "center";
        lines.forEach((line, n) => ctx.fillText(line, 0, (n - (lines.length - 1) / 2) * row + size * 0.04));
        ctx.restore();
      }

      // A dark card over everything (the last words of the series).
      if (beat.dark) {
        const k = typeof beat.dark === "function" ? beat.dark(u) : 1;
        ctx.fillStyle = css(INK, 0.96 * saturate(k));
        ctx.fillRect(0, 0, W, H);
        if (beat.darkText) {
          const size = (tall ? 5 : 4.2) * unit;
          ctx.font = `700 ${size}px ${FONT}`;
          ctx.fillStyle = css(CREAM, saturate(k));
          ctx.textAlign = "center";
          const lines = beat.darkText.flatMap((p) => [...wrap(ctx, p, W * (tall ? 0.8 : 0.66)), ""]).slice(0, -1);
          lines.forEach((line, n) => ctx.fillText(line, W / 2, H / 2 + (n - (lines.length - 1) / 2) * size * 1.55));
        }
      }

      // The episode's title, over its first moments.
      if (t < TITLE) {
        const inK = pop(t / 0.22);
        const outK = ease((t - (TITLE - 0.22)) / 0.22);
        const big = (tall ? 8 : 7) * unit;
        ctx.font = `700 ${big}px ${FONT}`;
        const w = Math.max(ctx.measureText(title).width + 10 * unit, 44 * unit);
        const h = big * 2.5;
        ctx.save();
        ctx.translate(W / 2, H * (tall ? 0.24 : 0.22) - outK * H * 0.08);
        ctx.rotate(-0.03);
        ctx.scale(inK, inK);
        ctx.globalAlpha = 1 - outK;
        ctx.fillStyle = css(CREAM);
        ctx.strokeStyle = css(INK);
        ctx.lineWidth = 0.55 * unit;
        ctx.beginPath();
        ctx.rect(-w / 2, -h / 2, w, h);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = css(INK);
        ctx.textAlign = "center";
        ctx.font = `400 ${big * 0.42}px ${FONT}`;
        ctx.fillText(no === 0 ? "《资本论》" : `《资本论》第 ${no} 集`, 0, -h * 0.24);
        ctx.font = `700 ${big}px ${FONT}`;
        ctx.fillText(title, 0, h * 0.14);
        ctx.restore();
      }
    },
  };
}

// Small helpers for writing beats.
export const stand = (x, z = 0, yaw = 0, cues = []) => ({ at: [x, z], yaw, cues });
export const RIGHT = Math.PI / 2; // facing +x
export const LEFT = -Math.PI / 2;
export const FRONT = 0; // facing the camera
export const BACK = Math.PI;
export const between = (a, b, k) => mix(a, b, k);
export const up = (p, h) => add(p, [0, h, 0]);
export { lerp, mix, ramp, track };

// Cue shorthands (see act.js for what each does).
export const cue = {
  look: (t, at, dur) => ({ t, do: "look", at, dur }),
  arm: (t, pose, side = "both", dur) => ({ t, do: "arm", side, pose, dur }),
  face: (t, f) => ({ t, do: "face", ...f }),
  walk: (t, to, opts = {}) => ({ t, do: "walk", to, ...opts }),
  turn: (t, to, dur) => (typeof to === "number" ? { t, do: "turn", to, dur } : { t, do: "turn", toward: to, dur }),
  body: (t, b) => ({ t, do: "body", ...b }),
  hop: (t, height = 0.08) => ({ t, do: "hop", height }),
};

// A point on an arc from a to b (k: 0..1), for things tossed or handed across.
export const fly = (a, b, k, lift = 0.25) => { const p = mix(a, b, saturate(k)); return [p[0], p[1] + lift * Math.sin(Math.PI * saturate(k)), p[2]]; };
// Where a thing held in a hand is: a little beyond the wrist.
export const held = (joints, side = "R", dy = 0) => { const h = joints[`hand${side}`]; return [h[0], h[1] + dy, h[2] + 0.02]; };

// Someone lying on the ground (collapsed, asleep): `feet` is [x, z], `dir` the way the head points.
export function lying(d, who, feet, dir = [1, 0], options = {}) {
  const character = typeof who === "string" ? LEADS[who] || getCharacter(who) : who;
  const wear = outfit(character, "mixed");
  const fig = makeFigure(wear.build);
  const along = normalize([dir[0], 0, dir[1]]);
  const side = [along[2], 0, -along[0]];
  const f = [feet[0], 0, feet[1]];
  const joints = layFigure(fig, addScaled(f, side, -fig.stance), addScaled(f, side, fig.stance), along, { face: { eyes: 0, smile: -0.4 }, ...options });
  drawJoints(d, fig, character, wear.body, joints, {});
  return joints;
}
