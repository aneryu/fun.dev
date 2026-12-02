// The picking desk: every candidate of a round plays live, side by side, on one shared timeline.
// The owner picks one and leaves short notes; the dev server writes them to picks/<round>.json.
// Without WebGPU the desk plays the exported MP4s from renders/ instead.

import { LineRenderer, requestDevice } from "/show/gfx.js";
import { ASPECTS, buildFrame, getClip } from "/show/stage.js";
import { getLook } from "/show/looks.js";
import { ROUNDS } from "/__pick/rounds/index.js";

const params = new URLSearchParams(location.search);
const round = ROUNDS.find((r) => r.id === params.get("round")) || ROUNDS[ROUNDS.length - 1];
// Rounds of written ideas have their own page.
if (round.kind === "ideas" || round.kind === "series") {
  location.replace(`/__pick/${round.kind}.html?round=${round.id}`);
  await new Promise(() => {});
}
// How many candidates to choose; a `free` round takes any number (each card is its own piece).
const want = round.free ? round.variants.length : round.pick || 1;
// Cards usually share the round's clip, but each may name its own; the timeline is as long as the longest.
const clipOf = (variant) => getClip(variant.clip || round.clip);
const clip = { fps: 30, duration: Math.max(...round.variants.map((v) => clipOf(v).duration)) };

const $ = (id) => document.getElementById(id);
const grid = $("grid");
const playButton = $("play");
const scrub = $("scrub");
const clock = $("clock");
const status = $("status");

$("round-title").textContent = round.title;
$("round-question").textContent = round.question;
document.title = `选片台 · ${round.title}`;

const state = {
  aspect: "landscape",
  playing: !matchMedia("(prefers-reduced-motion: reduce)").matches,
  time: 0,
  chosen: [], // variant ids
  none: false, // "none of these"
  zoomed: null,
  dirty: true,
};

// ---- cards ---------------------------------------------------------------------------------------

const device = await requestDevice();
const live = Boolean(device);
const format = live ? navigator.gpu.getPreferredCanvasFormat() : null;
const renderer = live ? new LineRenderer(device, format) : null;

const cards = round.variants.map((variant) => {
  const el = document.createElement("section");
  el.className = "card";
  el.innerHTML = `
    <button type="button" class="stage" aria-label="放大或缩小：${variant.name}"></button>
    <div class="caption"><h2></h2><p></p></div>
    <div class="card-actions">
      <button type="button" class="choose" aria-pressed="false">选这个</button>
      <input type="text" autocomplete="off" aria-label="对「${variant.name}」的意见" placeholder="想改的地方（可不填）">
    </div>`;
  el.querySelector("h2").textContent = variant.name;
  el.querySelector("p").textContent = variant.note;
  const stage = el.querySelector(".stage");
  const media = document.createElement(live ? "canvas" : "video");
  let context = null;
  if (live) {
    context = media.getContext("webgpu");
    context.configure({ device, format, alphaMode: "opaque" });
  } else {
    media.muted = true;
    media.loop = true;
    media.playsInline = true;
    media.preload = "auto";
  }
  stage.append(media);
  grid.append(el);

  const card = {
    variant, el, media, context,
    clip: clipOf(variant),
    look: getLook(variant.look),
    options: Object.fromEntries(["actor", "body", "duo", "lang"].filter((k) => variant[k]).map((k) => [k, variant[k]])),
    choose: el.querySelector(".choose"),
    comment: el.querySelector("input"),
  };
  stage.addEventListener("click", () => {
    state.zoomed = state.zoomed === variant.id ? null : variant.id;
    layout();
  });
  card.choose.addEventListener("click", () => {
    state.none = false;
    if (state.chosen.includes(variant.id)) state.chosen = state.chosen.filter((id) => id !== variant.id);
    else state.chosen = [...state.chosen, variant.id].slice(-want); // picking one too many drops the oldest
    showChoice();
  });
  return card;
});

if (!live) {
  const note = document.createElement("p");
  note.className = "fallback-note";
  note.textContent = "这个浏览器没有 WebGPU，正在播放导出的 MP4（画面与实时渲染一致）。";
  grid.append(note);
}

function showChoice() {
  for (const card of cards) {
    const chosen = state.chosen.includes(card.variant.id);
    card.el.classList.toggle("chosen", chosen);
    card.choose.setAttribute("aria-pressed", String(chosen));
    card.choose.textContent = chosen ? "已选" : "选这个";
  }
  $("none").setAttribute("aria-pressed", String(state.none));
  if (round.free) $("save").textContent = `提交（选了 ${state.chosen.length} 条）`;
  else if (want > 1) $("save").textContent = `提交选择（${state.chosen.length}/${want}）`;
}

// ---- layout --------------------------------------------------------------------------------------

function layout() {
  const { width, height } = ASPECTS[state.aspect];
  const ratio = width / height;
  const narrow = innerWidth <= 760;
  const visible = cards.filter((c) => !state.zoomed || c.variant.id === state.zoomed);
  for (const card of cards) card.el.hidden = !visible.includes(card);
  grid.classList.toggle("zoomed", Boolean(state.zoomed));

  const box = grid.getBoundingClientRect();
  // Try every column count and keep the one that shows the pictures largest. Each card needs its
  // picture plus about 84px of caption and controls.
  let cols = 1;
  let cell = 0;
  const most = narrow ? (state.aspect === "landscape" ? 1 : 2) : visible.length;
  for (let c = 1; c <= most; c++) {
    const rows = Math.ceil(visible.length / c);
    let size = (box.width - 40 - (c - 1) * 16) / c;
    if (!narrow) size = Math.min(size, ((box.height - 16 - (rows - 1) * 12) / rows - 84) * ratio);
    if (size > cell + 1 || narrow) { cell = size; cols = c; }
  }
  cell = Math.max(140, Math.floor(cell));
  // Narrow cards have no room for the description; the name and the buttons stay.
  grid.classList.toggle("compact", !narrow && cell < 250);
  grid.style.setProperty("--cols", cols);
  grid.style.setProperty("--cell", `${cell}px`);
  grid.style.setProperty("--ratio", `${width} / ${height}`);

  const dpr = Math.min(devicePixelRatio || 1, 2);
  for (const card of visible) {
    if (live) {
      card.media.width = Math.max(2, Math.round(cell * dpr));
      card.media.height = Math.max(2, Math.round((cell / ratio) * dpr));
    } else {
      const src = `/__renders/show-${[card.clip.id, card.variant.actor, card.variant.body, card.variant.duo, card.variant.lang, card.variant.look, state.aspect].filter(Boolean).join("-")}.mp4`;
      if (!card.media.src.endsWith(src)) {
        card.media.src = src;
        card.media.currentTime = state.time % card.clip.duration;
        if (state.playing) card.media.play().catch(() => {});
      }
    }
  }
  state.dirty = true;
}

// ---- playback ------------------------------------------------------------------------------------

function showTime() {
  scrub.value = String(state.time / clip.duration);
  clock.textContent = `${state.time.toFixed(1)} / ${clip.duration.toFixed(1)} 秒`;
}

function setPlaying(playing) {
  state.playing = playing;
  playButton.textContent = playing ? "暂停" : "播放";
  playButton.setAttribute("aria-pressed", String(playing));
  if (!live) {
    for (const card of cards) {
      if (card.el.hidden) continue;
      if (playing) card.media.play().catch(() => {});
      else card.media.pause();
    }
  }
}

function seek(time) {
  state.time = Math.min(Math.max(time, 0), clip.duration - 1e-3);
  state.dirty = true;
  if (!live) for (const card of cards) if (!card.el.hidden) card.media.currentTime = state.time % card.clip.duration;
  showTime();
}

let last = performance.now();
function tick(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (live) {
    if (state.playing) {
      state.time = (state.time + dt) % clip.duration;
      state.dirty = true;
    }
    if (state.dirty) {
      state.dirty = false;
      for (const card of cards) {
        if (card.el.hidden) continue;
        // Snap to the clip's frame rate so the desk shows exactly the frames an export would.
        // A shorter piece simply plays round again.
        const frameTime = Math.floor((state.time % card.clip.duration) * card.clip.fps) / card.clip.fps;
        const frame = buildFrame(card.clip, card.look, state.aspect, frameTime, card.options);
        renderer.render(card.context.getCurrentTexture().createView(), card.media.width, card.media.height, frame);
      }
      showTime();
    }
  } else if (state.playing) {
    const lead = cards.find((c) => !c.el.hidden);
    if (lead && lead.clip.duration >= clip.duration - 0.01) state.time = lead.media.currentTime % clip.duration;
    else state.time = (state.time + dt) % clip.duration;
    showTime();
  }
  requestAnimationFrame(tick);
}

playButton.addEventListener("click", () => setPlaying(!state.playing));
scrub.addEventListener("input", () => {
  setPlaying(false);
  seek(Number(scrub.value) * clip.duration);
});
for (const aspect of ["landscape", "portrait"]) {
  $(`aspect-${aspect}`).addEventListener("click", () => {
    state.aspect = aspect;
    $("aspect-landscape").setAttribute("aria-pressed", String(aspect === "landscape"));
    $("aspect-portrait").setAttribute("aria-pressed", String(aspect === "portrait"));
    layout();
  });
}
addEventListener("keydown", (event) => {
  if (event.target instanceof HTMLInputElement && event.target.type === "text") return;
  if (event.key === " ") {
    event.preventDefault();
    setPlaying(!state.playing);
  } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    setPlaying(false);
    seek(state.time + (event.key === "ArrowRight" ? 1 : -1) / clip.fps);
  } else if (event.key === "Escape" && state.zoomed) {
    state.zoomed = null;
    layout();
  }
});
addEventListener("resize", layout);

// ---- verdict -------------------------------------------------------------------------------------

$("none").addEventListener("click", () => {
  state.none = !state.none;
  if (state.none) state.chosen = [];
  showChoice();
});

$("save").addEventListener("click", async () => {
  status.className = "";
  if (!round.free && !state.none && state.chosen.length !== want) {
    status.className = "error";
    status.textContent = `要选 ${want} 个（现在 ${state.chosen.length} 个），或点「都不满意」`;
    return;
  }
  const comments = {};
  for (const card of cards) if (card.comment.value.trim()) comments[card.variant.id] = card.comment.value.trim();
  const pick = { choice: state.none ? "none" : want === 1 && !round.free ? state.chosen[0] : state.chosen, comments, note: $("note").value.trim(), aspect: state.aspect, live };
  try {
    const res = await fetch(`/__pick/save?round=${round.id}`, { method: "POST", body: JSON.stringify(pick) });
    if (!res.ok) throw new Error(String(res.status));
    status.textContent = "已保存，可以回去告诉 Claude 了";
  } catch (err) {
    status.className = "error";
    status.textContent = `没保存上（${err.message}）`;
  }
});

const saved = await fetch(`/__pick/state?round=${round.id}`).then((r) => r.json()).catch(() => ({}));
if (saved.choice) {
  state.none = saved.choice === "none";
  state.chosen = state.none ? [] : [].concat(saved.choice);
  $("note").value = saved.note || "";
  for (const card of cards) card.comment.value = saved.comments?.[card.variant.id] || "";
  status.textContent = "已载入上次的选择";
}

showChoice();
layout();
setPlaying(state.playing);
showTime();
requestAnimationFrame(tick);
window.__pick = { state, seek, setPlaying, live };
