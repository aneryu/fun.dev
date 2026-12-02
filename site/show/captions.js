// The on-screen writing of the "how to" series: a title card, a list of steps that get ticked off
// whatever actually happens, and a stamp at the end. Painted with the 2D canvas API over the
// picture (see gfx.js drawOverlay). Times are in seconds on the clip's clock.
//
// script: { title: { zh, en }, steps: [{ at, tick, text: { zh, en } }], done, lang }

const INK = "#211F17";
const CREAM = "#FFF7D6";
const TICK = "#064F67";
const STAMP = "#9C3A12";
const FONT = '"SFMono-Regular", Consolas, "Liberation Mono", Menlo, "Noto Sans Mono CJK SC", "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", monospace';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => 1 - (1 - clamp01(x)) ** 3;
// Overshoots a little on the way in, like something put down firmly.
const pop = (x) => { const k = clamp01(x); return 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; };

function card(ctx, x, y, w, h, s) {
  ctx.fillStyle = CREAM;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.55 * s;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.fill();
  ctx.stroke();
}

export function howtoOverlay(ctx, W, H, t, script) {
  const lang = script.lang === "en" ? "en" : "zh";
  const tall = H > W;
  const s = Math.min(W, H) / 100; // one unit: a hundredth of the short side
  ctx.textBaseline = "middle";

  // Title card: "how to" small, the task large.
  if (t < script.titleUntil) {
    const inK = pop(t / 0.22);
    const outK = ease((t - (script.titleUntil - 0.22)) / 0.22);
    const big = (tall ? 9.5 : 8.5) * s;
    ctx.font = `700 ${big}px ${FONT}`;
    const w = Math.max(ctx.measureText(script.title[lang]).width + 12 * s, 46 * s);
    const h = big * 2.5;
    ctx.save();
    ctx.translate(W / 2, H * (tall ? 0.2 : 0.2) - outK * H * 0.1);
    ctx.rotate(-0.035);
    ctx.scale(inK, inK);
    ctx.globalAlpha = 1 - outK;
    card(ctx, -w / 2, -h / 2, w, h, s);
    ctx.fillStyle = INK;
    ctx.textAlign = "center";
    ctx.font = `400 ${big * 0.42}px ${FONT}`;
    ctx.fillText(lang === "zh" ? "怎样" : "How to", 0, -h * 0.24);
    ctx.font = `700 ${big}px ${FONT}`;
    ctx.fillText(script.title[lang], 0, h * 0.14);
    ctx.restore();
  }

  // Steps: each appears when it starts, and is ticked when its time is up.
  const size = (tall ? 4.4 : 3.9) * s;
  const row = size * 1.9;
  const box = size * 1.05;
  const left = 5 * s;
  let top = (tall ? 0.085 : 0.06) * H;
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.textAlign = "left";
  script.steps.forEach((step, i) => {
    if (t < step.at) return;
    const k = pop((t - step.at) / 0.2);
    const label = `${"①②③④⑤"[i]} ${step.text[lang]}`;
    const w = ctx.measureText(label).width + box + size * 2.1;
    ctx.save();
    ctx.translate(left, top + row / 2);
    ctx.rotate(i % 2 ? 0.008 : -0.008);
    ctx.scale(k, k);
    ctx.globalAlpha = clamp01((t - step.at) / 0.1);
    card(ctx, 0, -row * 0.44, w, row * 0.88, s);
    ctx.fillStyle = INK;
    ctx.fillText(label, size * 0.6, 0);
    const bx = w - box - size * 0.55;
    ctx.lineWidth = 0.5 * s;
    ctx.strokeRect(bx, -box / 2, box, box);
    const tk = ease((t - step.tick) / 0.16);
    if (tk > 0) {
      // A tick drawn in two strokes, the second only once the first is done.
      ctx.strokeStyle = TICK;
      ctx.lineWidth = 0.95 * s;
      ctx.lineCap = "round";
      const a = [bx + box * 0.16, box * 0.02];
      const b = [bx + box * 0.42, box * 0.32];
      const c = [bx + box * 1.05, -box * 0.55];
      const k1 = clamp01(tk / 0.4);
      const k2 = clamp01((tk - 0.4) / 0.6);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(a[0] + (b[0] - a[0]) * k1, a[1] + (b[1] - a[1]) * k1);
      if (k2 > 0) ctx.lineTo(b[0] + (c[0] - b[0]) * k2, b[1] + (c[1] - b[1]) * k2);
      ctx.stroke();
    }
    ctx.restore();
    top += row * 1.02;
  });

  // The stamp: slammed down at the end, whatever the result.
  if (t >= script.done) {
    const k = clamp01((t - script.done) / 0.13);
    const scale = 2.4 - 1.4 * ease(k) + (k >= 1 ? 0.03 * Math.exp(-(t - script.done - 0.13) * 14) * Math.sin((t - script.done) * 60) : 0);
    const big = (tall ? 13 : 11) * s;
    const text = lang === "zh" ? "完成" : "DONE";
    ctx.font = `700 ${big}px ${FONT}`;
    const w = ctx.measureText(text).width + big * 0.9;
    const h = big * 1.55;
    ctx.save();
    ctx.translate(W * (tall ? 0.56 : 0.72), H * (tall ? 0.885 : 0.78));
    ctx.rotate(-0.16);
    ctx.scale(scale, scale);
    ctx.globalAlpha = 0.93 * clamp01(k * 3);
    ctx.strokeStyle = STAMP;
    ctx.fillStyle = STAMP;
    ctx.lineJoin = "round";
    ctx.lineWidth = 1.1 * s;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.lineWidth = 0.4 * s;
    ctx.strokeRect(-w / 2 + 1.1 * s, -h / 2 + 1.1 * s, w - 2.2 * s, h - 2.2 * s);
    ctx.textAlign = "center";
    ctx.fillText(text, 0, big * 0.04);
    ctx.restore();
  }
}

// A white flash, for the instant something hits.
export function flash(ctx, W, H, t, at, length = 0.1) {
  const u = (t - at) / length;
  if (u < 0 || u >= 1) return;
  ctx.fillStyle = `rgba(255,255,255,${(1 - u) * 0.95})`;
  ctx.fillRect(0, 0, W, H);
}
