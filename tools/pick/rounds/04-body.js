export default {
  id: "04-body",
  title: "第 2 轮（续）· 身体和裤子",
  question: "八个人站成一排，轮流做一个招牌动作。上身都是各有体型的色块（带脖子），下身四种做法挑一种；穿裙子和长外套的两位腿不变。",
  clip: "lineup",
  variants: [
    { id: "shaped", name: "不加下身", note: "只有上身色块，腿是线。", look: "marker-flat", body: "shaped" },
    { id: "shorts", name: "短裤", note: "两条分开的裤腿，到大腿一半；小腿是线。", look: "marker-flat", body: "shorts" },
    { id: "long", name: "长裤", note: "两条裤腿一直到脚踝，膝盖会弯；脚是线。", look: "marker-flat", body: "long" },
    { id: "mixed", name: "各穿各的", note: "急性子和慢半拍穿短裤，淡定、丧、较真、胆小穿长裤。", look: "marker-flat", body: "mixed" },
  ],
};
