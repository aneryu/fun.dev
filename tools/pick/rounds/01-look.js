import { LOOKS } from "/show/looks.js";

export default {
  id: "01-look",
  title: "第 1 轮 · 画法",
  question: "同一段戏，四种画法。挑一种作为整部剧的画法；哪里想改，写在对应的格子下面。",
  clip: "look-test",
  variants: LOOKS.filter((look) => look.round === 1).map((look) => ({ id: look.id, name: look.name.zh, note: look.note.zh, look: look.id })),
};
