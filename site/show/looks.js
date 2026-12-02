// A look is a way of drawing the same world: how thick and how steady the line is, how much of an
// object gets drawn, and whether light and shadow are shown at all.

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

const BASE = {
  paper: hex("#FFFFFF"),
  ink: hex("#211F17"),
  faint: hex("#211F17"), // colour of secondary marks (drawn with lower alpha)
  width: 3, // stroke width in pixels on a 1920x1080 frame
  figureWidth: 3.8,
  persp: 0, // 0: same width at any distance, 1: thinner far away
  refDist: 9,
  segLen: 0.12,
  wobble: 0, // metres a stroke strays from the ruler
  wobbleFreq: 2.6,
  boil: 0, // part of the wobble that is redrawn boilFps times a second
  boilFps: 0,
  figureWobble: 0.5,
  overshoot: 0, // metres a stroke runs past its corner
  pressure: 0, // width variation along a stroke
  taper: 0, // strokes thin out toward their ends
  detail: 0, // 0: bare essentials, 1: lived-in room, 2: plus surface marks
  shadow: "none", // none | blob | hatch
  tone: hex("#E7E4DA"),
  // Flat colours for named things in a scene; anything not listed stays paper.
  colors: {},
  round: 1, // the picking round a look was made for
};

const YELLOW = hex("#FFD43B");
const ORANGE = hex("#F28C28");
const BLUE = hex("#4BA3C7");
const tint = (color, amount, paper = [1, 1, 1]) => color.map((c, i) => paper[i] + (c - paper[i]) * amount);

export const LOOKS = [
  {
    ...BASE,
    id: "fine",
    name: { zh: "细线", en: "Fine line" },
    note: {
      zh: "均匀的细线，笔直不抖，只画必要的轮廓。干净、冷静，像一张图纸。",
      en: "Even, steady hairlines and only the essential outlines. Clean and cool, like a diagram.",
    },
    width: 2.2,
    figureWidth: 3.2,
  },
  {
    ...BASE,
    id: "sketch",
    name: { zh: "手绘", en: "Hand-drawn" },
    note: {
      zh: "线条微微抖动并且在呼吸，拐角画出头，粗细有轻重。房间里多几件东西，影子用排线。",
      en: "Lines waver and breathe, corners overshoot, pressure varies. A fuller room, hatched shadows.",
    },
    paper: hex("#FBF8EF"),
    width: 2.8,
    figureWidth: 4,
    wobble: 0.011,
    boil: 0.004,
    boilFps: 6,
    overshoot: 0.05,
    pressure: 0.28,
    taper: 0.5,
    detail: 1,
    shadow: "hatch",
  },
  {
    ...BASE,
    id: "marker",
    name: { zh: "粗笔", en: "Marker" },
    note: {
      zh: "粗而有力的线，近粗远细，笔画两头收尖。东西很少，脚下一块灰色的影子。",
      en: "Bold strokes, thicker up close, tapering at the ends. Very few things, flat grey shadows.",
    },
    width: 5.5,
    figureWidth: 8,
    persp: 0.75,
    wobble: 0.005,
    taper: 0.9,
    pressure: 0.12,
    shadow: "blob",
  },
  {
    ...BASE,
    id: "sunny",
    name: { zh: "一抹黄", en: "A touch of yellow" },
    note: {
      zh: "手绘线条但不抖动，全片只用一种颜色：窗外照进来的那块阳光是小鸭黄。",
      en: "Hand-drawn but steady lines, and a single colour: the sunlight from the window is duck yellow.",
    },
    paper: hex("#FFFDF6"),
    width: 3,
    figureWidth: 4.4,
    wobble: 0.009,
    overshoot: 0.035,
    pressure: 0.2,
    taper: 0.35,
    detail: 1,
    shadow: "hatch",
    colors: { window: tint(YELLOW, 0.45, hex("#FFFDF6")), sun: YELLOW },
  },
];

// Round 1b: the marker line was chosen, with simple colour. Three ways to use colour.
const MARKER = LOOKS.find((l) => l.id === "marker");
LOOKS.push(
  {
    ...MARKER,
    id: "marker-sun",
    round: 2,
    name: { zh: "一种颜色", en: "One colour" },
    note: {
      zh: "只有光是黄色的：窗户和地上的阳光。其他全是黑线白纸，东西很少。",
      en: "Only the light is yellow: the window and the sun on the floor. Everything else is ink on paper.",
    },
    colors: { window: tint(YELLOW, 0.5), sun: YELLOW },
  },
  {
    ...MARKER,
    id: "marker-trio",
    round: 2,
    name: { zh: "三种颜色", en: "Three colours" },
    note: {
      zh: "黄色的阳光、蓝色的窗、橙色的椅面，每种颜色只出现一两处。房间里多几件东西。",
      en: "Yellow sun, blue window, orange seat; each colour appears once or twice. A fuller room.",
    },
    detail: 1,
    colors: { window: tint(BLUE, 0.4), sun: YELLOW, seat: ORANGE, mug: ORANGE, shade: YELLOW },
  },
  {
    ...MARKER,
    id: "marker-flat",
    round: 2,
    name: { zh: "色块", en: "Colour blocks" },
    note: {
      zh: "同样三种颜色，但大面积平涂：地毯、门、花盆、灯罩都上色，画面更热闹。",
      en: "The same three colours laid down in large flat areas: rug, door, pot and lamp are painted too.",
    },
    detail: 1,
    colors: {
      window: tint(BLUE, 0.4), sun: YELLOW, seat: ORANGE, mug: ORANGE, shade: YELLOW,
      rug: tint(BLUE, 0.22), door: tint(YELLOW, 0.3), pot: ORANGE, picture: tint(BLUE, 0.4), table: tint(YELLOW, 0.3),
      road: hex("#E7E4DA"), bus: YELLOW, glass: tint(BLUE, 0.4), sign: tint(BLUE, 0.85), bench: ORANGE, crown: tint(YELLOW, 0.5), board: tint(YELLOW, 0.3),
    },
  },
);

export function getLook(id) {
  return LOOKS.find((l) => l.id === id) || LOOKS[0];
}
