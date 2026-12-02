// The picking desk for a series: one large player, the episodes in order beside it, a note
// under each. Plays the exported MP4s from renders/ (the same frames the live renderer draws).

import { getClip } from "/show/stage.js";
import { ROUNDS } from "/__pick/rounds/index.js";

const params = new URLSearchParams(location.search);
const round = ROUNDS.find((r) => r.id === params.get("round") && r.kind === "series") || ROUNDS.filter((r) => r.kind === "series").pop();
const $ = (id) => document.getElementById(id);
const player = $("player");
const status = $("status");

$("round-title").textContent = round.title;
$("round-question").textContent = round.question;
document.title = `选片台 · ${round.title}`;

const state = { index: 0, aspect: "portrait", auto: true };
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

const items = round.variants.map((variant, index) => {
  const clip = getClip(variant.clip);
  const el = document.createElement("li");
  el.innerHTML = `
    <button type="button" class="pick"><span class="no"></span><span class="name"></span><span class="len"></span></button>
    <input type="text" autocomplete="off" placeholder="这一集想改的地方（可不填）">`;
  el.querySelector(".no").textContent = variant.no;
  el.querySelector(".name").textContent = variant.name;
  el.querySelector(".len").textContent = clock(clip.duration);
  el.querySelector("input").setAttribute("aria-label", `对「${variant.name}」的意见`);
  el.querySelector(".pick").addEventListener("click", () => play(index));
  $("list").append(el);
  return { variant, clip, el, comment: el.querySelector("input") };
});

function source(item) {
  return `/__renders/show-${item.clip.id}-${round.look}-${state.aspect}.mp4`;
}

function play(index, start = true) {
  state.index = (index + items.length) % items.length;
  const item = items[state.index];
  for (const other of items) other.el.classList.toggle("playing", other === item);
  $("now").textContent = `${item.variant.no}　${item.variant.name}`;
  $("missing").hidden = true;
  player.src = source(item);
  if (start) player.play().catch(() => {});
  item.el.scrollIntoView({ block: "nearest" });
}

player.addEventListener("ended", () => { if (state.auto && state.index < items.length - 1) play(state.index + 1); });
player.addEventListener("error", () => { $("missing").hidden = false; });
$("prev").addEventListener("click", () => play(state.index - 1));
$("next").addEventListener("click", () => play(state.index + 1));
$("auto").addEventListener("click", () => {
  state.auto = !state.auto;
  $("auto").setAttribute("aria-pressed", String(state.auto));
});
for (const button of document.querySelectorAll("[data-aspect]")) {
  button.addEventListener("click", () => {
    state.aspect = button.dataset.aspect;
    for (const b of document.querySelectorAll("[data-aspect]")) b.setAttribute("aria-pressed", String(b === button));
    const at = player.currentTime;
    const playing = !player.paused;
    play(state.index, false);
    player.addEventListener("loadedmetadata", () => { player.currentTime = at; if (playing) player.play().catch(() => {}); }, { once: true });
  });
}

$("save").addEventListener("click", async () => {
  status.className = "";
  const comments = {};
  for (const item of items) if (item.comment.value.trim()) comments[item.variant.id] = item.comment.value.trim();
  try {
    const res = await fetch(`/__pick/save?round=${round.id}`, { method: "POST", body: JSON.stringify({ comments, note: $("note").value.trim() }) });
    if (!res.ok) throw new Error(String(res.status));
    status.textContent = "已保存，可以回去告诉 Claude 了";
  } catch (err) {
    status.className = "error";
    status.textContent = `没保存上（${err.message}）`;
  }
});

const saved = await fetch(`/__pick/state?round=${round.id}`).then((r) => r.json()).catch(() => ({}));
if (saved.comments || saved.note) {
  $("note").value = saved.note || "";
  for (const item of items) item.comment.value = saved.comments?.[item.variant.id] || "";
  status.textContent = "已载入上次的意见";
}
play(0, false);
window.__series = { state, items };
