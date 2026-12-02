// The picking desk for a round of written ideas: cards to read, keep, and annotate.

import { ROUNDS } from "/__pick/rounds/index.js";

const params = new URLSearchParams(location.search);
const round = ROUNDS.find((r) => r.id === params.get("round") && r.kind === "ideas") || ROUNDS.filter((r) => r.kind === "ideas").pop();
const [least, most] = round.pick;
const $ = (id) => document.getElementById(id);
const status = $("status");

$("round-title").textContent = round.title;
$("round-question").textContent = round.question;
document.title = `选片台 · ${round.title}`;

const chosen = new Set();
let filter = null;

const cards = round.variants.map((variant) => {
  const el = document.createElement("article");
  el.className = "idea";
  el.innerHTML = `
    <span class="kind"></span>
    <h2></h2>
    <p></p>
    <span class="cast"></span>
    <div class="row">
      <button type="button" class="choose" aria-pressed="false">想看</button>
      <input type="text" autocomplete="off" placeholder="想改的地方（可不填）">
    </div>`;
  el.querySelector(".kind").textContent = variant.kind;
  el.querySelector("h2").textContent = variant.name;
  el.querySelector("p").textContent = variant.note;
  el.querySelector(".cast").textContent = `出场：${variant.cast}`;
  el.querySelector("input").setAttribute("aria-label", `对「${variant.name}」的意见`);
  const choose = el.querySelector(".choose");
  choose.addEventListener("click", () => {
    if (chosen.has(variant.id)) chosen.delete(variant.id);
    else chosen.add(variant.id);
    show();
  });
  $("board").append(el);
  return { variant, el, choose, comment: el.querySelector("input") };
});

const kindButtons = [null, ...round.kinds].map((kind) => {
  const button = document.createElement("button");
  button.type = "button";
  button.addEventListener("click", () => {
    filter = kind;
    show();
  });
  $("kinds").append(button);
  return { kind, button };
});

function show() {
  for (const card of cards) {
    const on = chosen.has(card.variant.id);
    card.el.classList.toggle("chosen", on);
    card.el.hidden = Boolean(filter) && card.variant.kind !== filter;
    card.choose.setAttribute("aria-pressed", String(on));
    card.choose.textContent = on ? "已选" : "想看";
  }
  for (const { kind, button } of kindButtons) {
    const picked = cards.filter((c) => (!kind || c.variant.kind === kind) && chosen.has(c.variant.id)).length;
    button.textContent = `${kind || "全部"}（${picked}）`;
    button.setAttribute("aria-pressed", String(filter === kind));
  }
  $("save").textContent = `提交选择（${chosen.size}，建议 ${least}–${most} 个）`;
}

$("save").addEventListener("click", async () => {
  status.className = "";
  if (chosen.size === 0) {
    status.className = "error";
    status.textContent = "还没有选";
    return;
  }
  const comments = {};
  for (const card of cards) if (card.comment.value.trim()) comments[card.variant.id] = card.comment.value.trim();
  const pick = { choice: cards.filter((c) => chosen.has(c.variant.id)).map((c) => c.variant.id), comments, note: $("note").value.trim() };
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
if (Array.isArray(saved.choice)) {
  for (const id of saved.choice) chosen.add(id);
  $("note").value = saved.note || "";
  for (const card of cards) card.comment.value = saved.comments?.[card.variant.id] || "";
  status.textContent = "已载入上次的选择";
}
show();
window.__ideas = { chosen };
