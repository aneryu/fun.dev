import { CAST } from "/show/cast.js";

export default {
  id: "03-cast",
  title: "第 2 轮 · 选角",
  question: "同一场戏：等公交，车没停就开走了。八个人八种反应，挑三个当主角；最好挑互相不一样的。身体已经换成定下来的色块躯干和裤子。",
  clip: "bus-stop",
  pick: 3,
  variants: CAST.map((c) => ({ id: c.id, name: c.name.zh, note: c.note.zh, look: "marker-flat", actor: c.id })),
};
