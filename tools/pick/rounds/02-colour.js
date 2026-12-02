import { LOOKS } from "/show/looks.js";

export default {
  id: "02-colour",
  title: "第 1 轮（续）· 粗笔 + 色彩",
  question: "线条定为粗笔。颜色怎么用，三种做法挑一种；想换颜色或者增减上色的东西，写在格子下面。",
  clip: "look-test",
  variants: LOOKS.filter((look) => look.round === 2).map((look) => ({ id: look.id, name: look.name.zh, note: look.note.zh, look: look.id })),
};
