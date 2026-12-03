// Parametric character system & identity/profession templates for Paper Town.
// Pure JSON recipes compile into characters compatible with figure.js & cast.js.

import { TAU, add, addScaled, clamp, cross, lerp, mix, normalize, scale, smoothstep, sub } from "./math.js";
import { FACE, facing } from "./figure.js";

const UP = [0, 1, 0];
const deg = (x) => (x * Math.PI) / 180;
export const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

// ---- Curated Storybook Palette (16 harmonious Paper Town colors) ---------------------------------

export const CHAR_PALETTE = [
  { id: "yellow", hex: "#FFD43B", zh: "小鸭黄", en: "Duck Yellow" },
  { id: "mustard", hex: "#E3A82B", zh: "芥末黄", en: "Mustard" },
  { id: "orange", hex: "#F28C28", zh: "喙橙", en: "Beak Orange" },
  { id: "terracotta", hex: "#E58D5B", zh: "陶土红", en: "Terracotta" },
  { id: "berry", hex: "#C95B5B", zh: "莓果红", en: "Berry Red" },
  { id: "blue", hex: "#4BA3C7", zh: "水彩蓝", en: "Water Blue" },
  { id: "navy", hex: "#26547C", zh: "深海蓝", en: "Sailor Navy" },
  { id: "teal", hex: "#2A7F8E", zh: "港湾青", en: "Harbor Teal" },
  { id: "green", hex: "#7AA874", zh: "草木绿", en: "Leaf Green" },
  { id: "sage", hex: "#A8C686", zh: "鼠尾草", en: "Soft Sage" },
  { id: "brown", hex: "#7A5A36", zh: "栗子棕", en: "Chestnut" },
  { id: "caramel", hex: "#B8864B", zh: "焦糖棕", en: "Caramel" },
  { id: "grey", hex: "#B9B5A8", zh: "暖纸灰", en: "Paper Grey" },
  { id: "cream", hex: "#F4ECD8", zh: "亚麻米", en: "Linen Cream" },
  { id: "white", hex: "#FFFFFF", zh: "纯白", en: "Crisp White" },
  { id: "ink", hex: "#211F17", zh: "炭墨黑", en: "Charcoal Ink" },
];

const PALETTE_MAP = Object.fromEntries(CHAR_PALETTE.map((c) => [c.id, hexToRgb(c.hex)]));
export function colorOf(id, fallback = "blue") {
  if (Array.isArray(id)) return id;
  return PALETTE_MAP[id] || PALETTE_MAP[fallback] || PALETTE_MAP.blue;
}

const HAIR_COLORS = ["ink", "brown", "caramel", "orange", "yellow", "blue", "berry", "grey", "white"];
const HARMONIES = [
  { top: "yellow", bottom: "navy", accent: "orange", shoe: "ink" },
  { top: "blue", bottom: "brown", accent: "yellow", shoe: "brown" },
  { top: "terracotta", bottom: "navy", accent: "cream", shoe: "ink" },
  { top: "green", bottom: "brown", accent: "yellow", shoe: "brown" },
  { top: "cream", bottom: "teal", accent: "orange", shoe: "brown" },
  { top: "berry", bottom: "ink", accent: "yellow", shoe: "ink" },
  { top: "sage", bottom: "navy", accent: "terracotta", shoe: "brown" },
  { top: "orange", bottom: "ink", accent: "blue", shoe: "ink" },
  { top: "navy", bottom: "grey", accent: "yellow", shoe: "ink" },
  { top: "mustard", bottom: "teal", accent: "cream", shoe: "brown" },
  { top: "white", bottom: "grey", accent: "orange", shoe: "ink" },
  { top: "teal", bottom: "cream", accent: "berry", shoe: "brown" },
];

// ---- Body Shapes ---------------------------------------------------------------------------------

export const BODY_SHAPES = {
  slim: { label: { zh: "修长", en: "Slim" }, rings: [[0.075, 0.055], [0.07, 0.05], [0.095, 0.06]] },
  balanced: { label: { zh: "标准", en: "Balanced" }, rings: [[0.092, 0.066], [0.088, 0.062], [0.104, 0.068]] },
  athletic: { label: { zh: "宽肩", en: "Athletic" }, rings: [[0.086, 0.062], [0.082, 0.058], [0.122, 0.076]] },
  round: { label: { zh: "圆润", en: "Round" }, rings: [[0.125, 0.102], [0.138, 0.115], [0.108, 0.08]] },
  pear: { label: { zh: "梨形", en: "Pear" }, rings: [[0.118, 0.088], [0.078, 0.058], [0.092, 0.062]] },
};

// ---- Parameter Option Catalogs (used by UI & validator) -----------------------------------------

export const OPTIONS = {
  shapes: Object.entries(BODY_SHAPES).map(([id, v]) => ({ id, ...v.label })),
  hairStyles: [
    { id: "none", zh: "光头", en: "None" },
    { id: "short", zh: "利落短发", en: "Short" },
    { id: "spikes", zh: "刺猬头", en: "Spikes" },
    { id: "bob", zh: "蘑菇头", en: "Bob" },
    { id: "part", zh: "偏分头", en: "Side Part" },
    { id: "ponytail", zh: "单马尾", en: "Ponytail" },
    { id: "twintails", zh: "双丸子", en: "Twin Buns" },
    { id: "curls", zh: "蓬松卷发", en: "Curls" },
    { id: "long", zh: "披肩长发", en: "Long" },
    { id: "strands", zh: "稀疏刘海", en: "Thinning" },
    { id: "sprout", zh: "呆毛蘑菇", en: "Sprout" },
  ],
  hatStyles: [
    { id: "none", zh: "无帽饰", en: "None" },
    { id: "bobble", zh: "毛线球帽", en: "Bobble Hat" },
    { id: "beret", zh: "画家贝雷帽", en: "Beret" },
    { id: "cap", zh: "鸭舌帽", en: "Cap" },
    { id: "sunhat", zh: "草编太阳帽", en: "Sun Hat" },
    { id: "headphones", zh: "头戴耳机", en: "Headphones" },
    { id: "chef", zh: "厨师高帽", en: "Chef Hat" },
    { id: "deerstalker", zh: "侦探猎鹿帽", en: "Deerstalker" },
    { id: "wizard", zh: "尖顶巫师帽", en: "Wizard Hat" },
    { id: "helmet", zh: "宇航头盔", en: "Space Helmet" },
    { id: "pirate", zh: "海盗三角帽", en: "Pirate Hat" },
    { id: "antenna", zh: "信号天线", en: "Antenna" },
  ],
  eyeStyles: [
    { id: "dot", zh: "圆点眼", en: "Dot" },
    { id: "wide", zh: "大眼睛", en: "Wide" },
    { id: "half", zh: "半眯眼", en: "Half-lidded" },
    { id: "happy", zh: "弯弯笑眼", en: "Happy Arc" },
    { id: "wink", zh: "俏皮眨眼", en: "Wink" },
  ],
  facialHair: [
    { id: "none", zh: "无胡须", en: "None" },
    { id: "mustache", zh: "小胡子", en: "Mustache" },
    { id: "beard", zh: "络腮胡", en: "Beard" },
  ],
  eyewear: [
    { id: "none", zh: "无眼镜", en: "None" },
    { id: "round", zh: "圆框眼镜", en: "Round Glasses" },
    { id: "square", zh: "方框眼镜", en: "Square Glasses" },
    { id: "sunglasses", zh: "酷墨镜", en: "Sunglasses" },
    { id: "eyepatch", zh: "海盗眼罩", en: "Eyepatch" },
    { id: "goggles", zh: "机械护目镜", en: "Goggles" },
  ],
  tops: [
    { id: "tee", zh: "基础短袖衫", en: "Tee" },
    { id: "sweater", zh: "暖绒毛衣", en: "Sweater" },
    { id: "jacket", zh: "翻领外套", en: "Jacket" },
    { id: "apron", zh: "工作围裙", en: "Apron" },
    { id: "overalls", zh: "背带装", en: "Overalls" },
    { id: "dress", zh: "A 字连衣裙", en: "Dress" },
    { id: "coat", zh: "长款风衣", en: "Long Coat" },
    { id: "robe", zh: "魔法长袍", en: "Robe" },
    { id: "spacesuit", zh: "宇航服", en: "Spacesuit" },
  ],
  sleeves: [
    { id: "none", zh: "火柴人细臂", en: "Stick Arms" },
    { id: "short", zh: "短袖袖口", en: "Short Sleeves" },
    { id: "long", zh: "长袖袖管", en: "Long Sleeves" },
  ],
  bottoms: [
    { id: "none", zh: "线条细腿", en: "Stick Legs" },
    { id: "short", zh: "短裤", en: "Shorts" },
    { id: "long", zh: "长裤", en: "Trousers" },
  ],
  shoes: [
    { id: "none", zh: "线条脚", en: "Stick Feet" },
    { id: "sneakers", zh: "球鞋", en: "Sneakers" },
    { id: "loafers", zh: "乐福鞋", en: "Loafers" },
    { id: "boots", zh: "短靴", en: "Boots" },
  ],
  necks: [
    { id: "none", zh: "无颈饰", en: "None" },
    { id: "scarf", zh: "飘动围巾", en: "Scarf" },
    { id: "tie", zh: "领带", en: "Tie" },
    { id: "bowtie", zh: "蝴蝶结", en: "Bowtie" },
    { id: "cape", zh: "短披风", en: "Cape" },
  ],
  backs: [
    { id: "none", zh: "无背包", en: "None" },
    { id: "backpack", zh: "双肩包", en: "Backpack" },
    { id: "satchel", zh: "斜挎邮包", en: "Satchel" },
    { id: "oxygen", zh: "宇航氧气包", en: "Oxygen Pack" },
  ],
  props: [
    { id: "none", zh: "空手", en: "None" },
    { id: "briefcase", zh: "公文包", en: "Briefcase" },
    { id: "coffee", zh: "外带咖啡", en: "Coffee Cup" },
    { id: "palette", zh: "调色盘", en: "Palette" },
    { id: "flower", zh: "小黄花", en: "Flower" },
    { id: "camera", zh: "复古相机", en: "Camera" },
    { id: "baguette", zh: "法棍面包", en: "Baguette" },
    { id: "book", zh: "精装书", en: "Book" },
    { id: "magnifier", zh: "放大镜", en: "Magnifier" },
    { id: "staff", zh: "星光法杖", en: "Wizard Staff" },
    { id: "spyglass", zh: "黄铜单筒镜", en: "Spyglass" },
    { id: "balloon", zh: "飘浮气球", en: "Balloon" },
    { id: "letter", zh: "牛皮信封", en: "Letter" },
  ],
  habits: [
    { id: "still", zh: "淡定伫立", en: "Still" },
    { id: "sway", zh: "悠闲轻晃", en: "Sway" },
    { id: "tap", zh: "急性跺脚", en: "Foot Tap" },
    { id: "bounce", zh: "轻快弹跳", en: "Bounce" },
    { id: "sigh", zh: "疲惫叹气", en: "Sigh" },
    { id: "rock", zh: "舞台摇摆", en: "Stage Rock" },
    { id: "fidget", zh: "左顾右盼", en: "Fidget" },
    { id: "armsCrossed", zh: "抱臂观察", en: "Arms Crossed" },
  ],
};

// ---- 14 Identity & Profession Smart Templates (Daily + Cross-Genre Whimsy) ----------------------

export const ROLES = [
  {
    id: "citizen",
    group: "daily",
    name: { zh: "小镇居民", en: "Townsperson" },
    zone: "plaza",
    template: {
      hat: { style: "none" },
      outfit: { top: "tee", sleeves: "short", bottom: "long", shoes: "sneakers" },
      gear: { neck: "none", back: "none", prop: "none" },
      vibe: { lean: 0.02, habit: "sway", tempo: 1.0, bounce: 0.5, armSwing: 0.9 },
    },
    dialogue: [
      { zh: "「今天的纸面天气真好，墨线晒得暖洋洋的。」", en: "\"Lovely paper weather today — the ink lines feel warm in the sun.\"" },
      { zh: "「我在广场逛了半天，每一条街角都像刚翻开的绘本。」", en: "\"I've been strolling around the plaza — every corner feels like a freshly turned page.\"" },
    ],
  },
  {
    id: "barista",
    group: "daily",
    name: { zh: "咖啡师", en: "Barista" },
    zone: "plaza",
    template: {
      hat: { style: "cap", color: "brown", accent: "cream" },
      outfit: { top: "apron", sleeves: "short", bottom: "long", shoes: "sneakers", topColor: "cream", bottomColor: "ink", accentColor: "brown", shoeColor: "ink" },
      gear: { neck: "none", back: "none", prop: "coffee" },
      vibe: { lean: 0.03, habit: "bounce", tempo: 1.15, bounce: 0.7, armSwing: 1.0 },
    },
    dialogue: [
      { zh: "「刚手冲好一壶小鸭黄烘焙豆！要不要在露天遮阳伞下坐会儿？」", en: "\"Fresh pour-over just finished! Grab a seat under the plaza parasol?\"" },
      { zh: "「我每天给 7 路小黄巴司机留一杯热美式，他准时得很。」", en: "\"I keep a hot Americano ready for the Route 7 bus driver — right on schedule.\"" },
    ],
  },
  {
    id: "courier",
    group: "daily",
    name: { zh: "邮差", en: "Mail Carrier" },
    zone: "street",
    template: {
      hat: { style: "cap", color: "navy", accent: "yellow" },
      outfit: { top: "jacket", sleeves: "short", bottom: "short", shoes: "sneakers", topColor: "blue", bottomColor: "navy", accentColor: "yellow", shoeColor: "brown" },
      gear: { neck: "none", back: "satchel", prop: "letter" },
      vibe: { lean: 0.08, habit: "tap", tempo: 1.3, bounce: 0.8, armSwing: 1.25 },
    },
    dialogue: [
      { zh: "「街角那个圆顶陶土邮筒今天塞满了明信片，我得赶紧派送！」", en: "\"That terracotta postbox on the corner is packed with postcards today — gotta hustle!\"" },
      { zh: "「纸面小镇里寄信最快了，因为大家本身就住在同一张纸上。」", en: "\"Mail travels fast in Paper Town since we all live on the same sheet!\"" },
    ],
  },
  {
    id: "commuter",
    group: "daily",
    name: { zh: "上班族", en: "Commuter" },
    zone: "street",
    template: {
      hat: { style: "none" },
      outfit: { top: "jacket", sleeves: "long", bottom: "long", shoes: "loafers", topColor: "white", bottomColor: "grey", accentColor: "orange", shoeColor: "ink" },
      gear: { neck: "tie", back: "none", prop: "briefcase" },
      vibe: { lean: 0.14, habit: "sigh", tempo: 0.9, bounce: 0.2, armSwing: 0.5 },
    },
    dialogue: [
      { zh: "「公文包里装的其实不是报表，是三本漫画和一张咖啡集点卡。」", en: "\"Honestly, there are no spreadsheets in this briefcase — just comics and a coffee stamp card.\"" },
      { zh: "「再等一班 7 路小黄巴，要是还不想上班我就去公园数鸭子。」", en: "\"One more Route 7 bus. If I still don't feel like working, I'm going to count ducks in the park.\"" },
    ],
  },
  {
    id: "painter",
    group: "daily",
    name: { zh: "街头画家", en: "Street Painter" },
    zone: "park",
    template: {
      hat: { style: "beret", color: "berry", accent: "yellow" },
      outfit: { top: "overalls", sleeves: "long", bottom: "long", shoes: "loafers", topColor: "cream", bottomColor: "blue", accentColor: "berry", shoeColor: "brown" },
      gear: { neck: "scarf", back: "none", prop: "palette" },
      vibe: { lean: -0.03, habit: "rock", tempo: 1.0, bounce: 0.5, armSwing: 1.0 },
    },
    dialogue: [
      { zh: "「别动！你刚才站的光影角度正好落在暖纸底色上，特别像幅水彩。」", en: "\"Hold still! The angle you're standing at against the warm paper looks just like a watercolor.\"" },
      { zh: "「我正准备把池塘里那只漂浮小鸭画进我的速写本里。」", en: "\"I'm sketching the drifting pond duck into my notebook right now.\"" },
    ],
  },
  {
    id: "gardener",
    group: "daily",
    name: { zh: "园丁", en: "Gardener" },
    zone: "park",
    template: {
      hat: { style: "sunhat", color: "yellow", accent: "green" },
      outfit: { top: "overalls", sleeves: "short", bottom: "long", shoes: "boots", topColor: "sage", bottomColor: "brown", accentColor: "yellow", shoeColor: "brown" },
      gear: { neck: "none", back: "none", prop: "flower" },
      vibe: { lean: 0.04, habit: "sway", tempo: 0.85, bounce: 0.4, armSwing: 0.7 },
    },
    dialogue: [
      { zh: "「小公园里的层叠乔木每周都要修剪一次边缘墨线，才不会长得太毛躁。」", en: "\"I trim the ink outlines on the layered park trees every week so they stay crisp.\"" },
      { zh: "「送你一朵刚采的纸面小黄花，风吹不散的那种。」", en: "\"Here's a fresh paper marigold — the kind that never wilts in the breeze.\"" },
    ],
  },
  {
    id: "photographer",
    group: "daily",
    name: { zh: "摄影师", en: "Photographer" },
    zone: "terrace",
    template: {
      hat: { style: "cap", color: "ink", accent: "orange" },
      outfit: { top: "jacket", sleeves: "short", bottom: "long", shoes: "boots", topColor: "caramel", bottomColor: "ink", accentColor: "orange", shoeColor: "ink" },
      gear: { neck: "none", back: "backpack", prop: "camera" },
      vibe: { lean: 0.06, habit: "fidget", tempo: 1.1, bounce: 0.4, armSwing: 0.8 },
    },
    dialogue: [
      { zh: "「咔嚓！从观景高台往下拍，整个小镇的几何透视简直绝了。」", en: "\"Click! Shooting down from the Overlook Terrace gives the cleanest architectural perspective.\"" },
      { zh: "「我在等小黄巴刚好经过斑马线的那一帧。」", en: "\"I'm waiting for the exact frame when the yellow bus crosses the zebra stripes.\"" },
    ],
  },
  {
    id: "baker",
    group: "daily",
    name: { zh: "面包师", en: "Baker" },
    zone: "plaza",
    template: {
      hat: { style: "chef", color: "white", accent: "yellow" },
      outfit: { top: "apron", sleeves: "short", bottom: "long", shoes: "loafers", topColor: "white", bottomColor: "brown", accentColor: "caramel", shoeColor: "brown" },
      gear: { neck: "bowtie", back: "none", prop: "baguette" },
      vibe: { lean: 0.02, habit: "bounce", tempo: 1.05, bounce: 0.6, armSwing: 0.9 },
    },
    dialogue: [
      { zh: "「刚出炉的纸烤法棍！敲起来脆生生的，还带着一股奶油暖纸香。」", en: "\"Freshly baked paper baguettes! Crispy crust with a hint of warm cream paper.\"" },
      { zh: "「要是肚子饿了，广场咖啡座那儿永远有空位。」", en: "\"If you're hungry, there's always an open table at the plaza café.\"" },
    ],
  },
  {
    id: "student",
    group: "daily",
    name: { zh: "学生", en: "Student" },
    zone: "plaza",
    template: {
      hat: { style: "headphones", color: "orange", accent: "blue" },
      outfit: { top: "sweater", sleeves: "long", bottom: "short", shoes: "sneakers", topColor: "blue", bottomColor: "navy", accentColor: "yellow", shoeColor: "navy" },
      gear: { neck: "none", back: "backpack", prop: "book" },
      vibe: { lean: 0.05, habit: "bounce", tempo: 1.15, bounce: 0.8, armSwing: 1.1 },
    },
    dialogue: [
      { zh: "「书包里背着《3D 线条几何入门》，不过走着走着就忍不住看风景了。」", en: "\"I'm supposed to be reading 'Intro to 3D Ink Geometry', but the scenery keeps distracting me.\"" },
      { zh: "「你试过在 /assets 资产库里 360° 旋转看大家吗？超好玩！」", en: "\"Have you tried spinning everyone 360° in the /assets inspector? So much fun!\"" },
    ],
  },
  // ---- Cross-genre Whimsy Roles ----
  {
    id: "detective",
    group: "whimsy",
    name: { zh: "侦探", en: "Detective" },
    zone: "plaza",
    template: {
      hat: { style: "deerstalker", color: "brown", accent: "caramel" },
      outfit: { top: "coat", sleeves: "long", bottom: "long", shoes: "loafers", topColor: "caramel", bottomColor: "brown", accentColor: "ink", shoeColor: "ink" },
      gear: { neck: "bowtie", back: "none", prop: "magnifier" },
      vibe: { lean: 0.1, habit: "armsCrossed", tempo: 0.95, bounce: 0.2, armSwing: 0.6 },
    },
    dialogue: [
      { zh: "「嘘——我正在调查广场布告栏那支神秘 2B 铅笔的失踪案，线索指向公交站。」", en: "\"Shh — I'm investigating the mysterious 2B pencil on the noticeboard. Clues point to the bus stop.\"" },
      { zh: "「用放大镜仔细看，每一道手绘墨线都有独一无二的笔压指纹。」", en: "\"Look closely with a magnifier: every hand-drawn ink stroke has its own pressure fingerprint.\"" },
    ],
  },
  {
    id: "wizard",
    group: "whimsy",
    name: { zh: "魔法师", en: "Wizard" },
    zone: "park",
    template: {
      hat: { style: "wizard", color: "navy", accent: "yellow" },
      outfit: { top: "robe", sleeves: "long", bottom: "none", shoes: "boots", topColor: "navy", bottomColor: "navy", accentColor: "yellow", shoeColor: "brown" },
      gear: { neck: "cape", back: "none", prop: "staff" },
      vibe: { lean: -0.02, habit: "sway", tempo: 0.78, bounce: 0.3, armSwing: 0.5 },
    },
    dialogue: [
      { zh: "「别误会，我不是迷路闯进来的——这片纸面世界本身就是一页展开的魔法卷轴。」", en: "\"Don't worry, I'm not lost — this entire paper town is clearly an unfolded magic scroll.\"" },
      { zh: "「我刚对池塘小鸭念了个『永不加班咒』，它现在游得更开心了。」", en: "\"I just cast a 'No-Overtime Charm' on the pond duck. Look how happy it swims.\"" },
    ],
  },
  {
    id: "astronaut",
    group: "whimsy",
    name: { zh: "宇航员", en: "Astronaut" },
    zone: "terrace",
    template: {
      hat: { style: "helmet", color: "white", accent: "blue" },
      outfit: { top: "spacesuit", sleeves: "long", bottom: "long", shoes: "boots", topColor: "white", bottomColor: "white", accentColor: "orange", shoeColor: "grey" },
      gear: { neck: "none", back: "oxygen", prop: "none" },
      vibe: { lean: 0.0, habit: "bounce", tempo: 0.72, bounce: 1.5, armSwing: 0.8 },
    },
    dialogue: [
      { zh: "「休斯顿，这里是纸面高台 3.2 米观测点：重力正常，空气里有铅笔屑的味道。」", en: "\"Houston, Overlook Terrace at +3.2m: gravity nominal, atmosphere smells faintly of pencil shavings.\"" },
      { zh: "「我正借用高台的望远镜寻找下一块可以着陆的空白草稿纸。」", en: "\"I'm borrowing the terrace telescope to scout the next blank sheet of paper to land on.\"" },
    ],
  },
  {
    id: "pirate",
    group: "whimsy",
    name: { zh: "海盗", en: "Pirate" },
    zone: "park",
    template: {
      hat: { style: "pirate", color: "ink", accent: "yellow" },
      face: { eyewear: "eyepatch" },
      outfit: { top: "jacket", sleeves: "long", bottom: "long", shoes: "boots", topColor: "berry", bottomColor: "ink", accentColor: "yellow", shoeColor: "brown" },
      gear: { neck: "scarf", back: "none", prop: "spyglass" },
      vibe: { lean: -0.04, habit: "rock", tempo: 1.08, bounce: 0.6, armSwing: 1.1 },
    },
    dialogue: [
      { zh: "「啊哈！虽然这片『大海』只是公园池塘，但那只黄鸭子绝对藏着宝藏图！」", en: "\"Ahoy! This 'sea' may just be Sketch Park's pond, but that yellow duck is definitely guarding treasure!\"" },
      { zh: "「用我的单筒望远镜看，南边街屋屋顶像一排起伏的红褐色浪头。」", en: "\"Through my spyglass, those terracotta townhouse roofs look like rolling waves.\"" },
    ],
  },
  {
    id: "robot",
    group: "whimsy",
    name: { zh: "机器人观察员", en: "Robot Observer" },
    zone: "street",
    template: {
      hat: { style: "antenna", color: "teal", accent: "yellow" },
      face: { eyewear: "goggles" },
      outfit: { top: "spacesuit", sleeves: "long", bottom: "long", shoes: "boots", topColor: "grey", bottomColor: "teal", accentColor: "yellow", shoeColor: "ink" },
      gear: { neck: "none", back: "backpack", prop: "none" },
      vibe: { lean: 0.0, habit: "still", tempo: 1.15, bounce: 0.0, armSwing: 1.0 },
    },
    dialogue: [
      { zh: "「哔——扫描完成：小镇居民愉悦度 98.4%，线条抖动率 0.0%，非常适合散步。」", en: "\"Beep — scan complete: town joy index 98.4%, line boil 0.0%, optimal conditions for a stroll.\"" },
      { zh: "「正在记录 7 路小黄巴周期：30.00 秒，误差在可接受的趣味范围内。」", en: "\"Logging Route 7 bus interval: 30.00s. Variance within playful tolerances.\"" },
    ],
  },
];

export function getRole(id) {
  return ROLES.find((r) => r.id === id) || ROLES[0];
}

// ---- Deterministic PRNG --------------------------------------------------------------------------

function hashSeed(seed) {
  const s = String(seed ?? "paper");
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed) {
  let state = hashSeed(seed) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (rng, list) => list[Math.floor(rng() * list.length)];
const pickId = (rng, list) => pick(rng, list).id;
const range = (rng, lo, hi) => lo + rng() * (hi - lo);

// ---- Recipe Normalization, Role Templating & Randomization --------------------------------------

export function defaultRecipe() {
  return {
    version: 1,
    seed: "paper-01",
    name: { zh: "新居民", en: "Newcomer" },
    role: "citizen",
    build: { size: 1.0, shape: "balanced", legs: 1.0, arms: 1.0, head: 1.0 },
    hair: { style: "bob", color: "ink" },
    hat: { style: "none", color: "blue", accent: "yellow" },
    face: { eyes: "dot", smile: 0.25, brow: 0, blush: false, facialHair: "none", eyewear: "none" },
    outfit: {
      top: "tee",
      sleeves: "short",
      bottom: "long",
      shoes: "sneakers",
      topColor: "blue",
      bottomColor: "navy",
      accentColor: "yellow",
      shoeColor: "ink",
    },
    gear: { neck: "none", back: "none", prop: "none" },
    vibe: { lean: 0.02, habit: "sway", tempo: 1.0, bounce: 0.5, armSwing: 0.9 },
  };
}

export function normalizeRecipe(raw = {}) {
  const base = defaultRecipe();
  const r = raw || {};
  return {
    version: 1,
    seed: String(r.seed ?? base.seed),
    name: typeof r.name === "string"
      ? { zh: r.name, en: r.name }
      : { zh: r.name?.zh || base.name.zh, en: r.name?.en || r.name?.zh || base.name.en },
    role: getRole(r.role).id,
    build: {
      size: clamp(Number(r.build?.size ?? base.build.size), 0.82, 1.18),
      shape: BODY_SHAPES[r.build?.shape] ? r.build.shape : base.build.shape,
      legs: clamp(Number(r.build?.legs ?? base.build.legs), 0.82, 1.18),
      arms: clamp(Number(r.build?.arms ?? base.build.arms), 0.85, 1.18),
      head: clamp(Number(r.build?.head ?? base.build.head), 0.85, 1.25),
    },
    hair: {
      style: OPTIONS.hairStyles.some((o) => o.id === r.hair?.style) ? r.hair.style : base.hair.style,
      color: PALETTE_MAP[r.hair?.color] ? r.hair.color : base.hair.color,
    },
    hat: {
      style: OPTIONS.hatStyles.some((o) => o.id === r.hat?.style) ? r.hat.style : base.hat.style,
      color: PALETTE_MAP[r.hat?.color] ? r.hat.color : base.hat.color,
      accent: PALETTE_MAP[r.hat?.accent] ? r.hat.accent : base.hat.accent,
    },
    face: {
      eyes: OPTIONS.eyeStyles.some((o) => o.id === r.face?.eyes) ? r.face.eyes : base.face.eyes,
      smile: clamp(Number(r.face?.smile ?? base.face.smile), -0.9, 1.0),
      brow: clamp(Number(r.face?.brow ?? base.face.brow), -1.0, 1.0),
      blush: Boolean(r.face?.blush),
      facialHair: OPTIONS.facialHair.some((o) => o.id === r.face?.facialHair) ? r.face.facialHair : base.face.facialHair,
      eyewear: OPTIONS.eyewear.some((o) => o.id === r.face?.eyewear) ? r.face.eyewear : base.face.eyewear,
    },
    outfit: {
      top: OPTIONS.tops.some((o) => o.id === r.outfit?.top) ? r.outfit.top : base.outfit.top,
      sleeves: OPTIONS.sleeves.some((o) => o.id === r.outfit?.sleeves) ? r.outfit.sleeves : base.outfit.sleeves,
      bottom: OPTIONS.bottoms.some((o) => o.id === r.outfit?.bottom) ? r.outfit.bottom : base.outfit.bottom,
      shoes: OPTIONS.shoes.some((o) => o.id === r.outfit?.shoes) ? r.outfit.shoes : base.outfit.shoes,
      topColor: PALETTE_MAP[r.outfit?.topColor] ? r.outfit.topColor : base.outfit.topColor,
      bottomColor: PALETTE_MAP[r.outfit?.bottomColor] ? r.outfit.bottomColor : base.outfit.bottomColor,
      accentColor: PALETTE_MAP[r.outfit?.accentColor] ? r.outfit.accentColor : base.outfit.accentColor,
      shoeColor: PALETTE_MAP[r.outfit?.shoeColor] ? r.outfit.shoeColor : base.outfit.shoeColor,
    },
    gear: {
      neck: OPTIONS.necks.some((o) => o.id === r.gear?.neck) ? r.gear.neck : base.gear.neck,
      back: OPTIONS.backs.some((o) => o.id === r.gear?.back) ? r.gear.back : base.gear.back,
      prop: OPTIONS.props.some((o) => o.id === r.gear?.prop) ? r.gear.prop : base.gear.prop,
    },
    vibe: {
      lean: clamp(Number(r.vibe?.lean ?? base.vibe.lean), -0.1, 0.3),
      habit: OPTIONS.habits.some((o) => o.id === r.vibe?.habit) ? r.vibe.habit : base.vibe.habit,
      tempo: clamp(Number(r.vibe?.tempo ?? base.vibe.tempo), 0.6, 1.5),
      bounce: clamp(Number(r.vibe?.bounce ?? base.vibe.bounce), 0, 1.8),
      armSwing: clamp(Number(r.vibe?.armSwing ?? base.vibe.armSwing), 0, 1.4),
    },
  };
}

// Applies a role's smart template onto a recipe while keeping face/hair/build/name intact.
export function applyRoleTemplate(recipe, roleId, { keepName = true } = {}) {
  const cur = normalizeRecipe(recipe);
  const role = getRole(roleId);
  const t = role.template || {};
  return normalizeRecipe({
    ...cur,
    role: role.id,
    name: keepName ? cur.name : role.name,
    hat: { ...cur.hat, ...(t.hat || {}) },
    face: {
      ...cur.face,
      eyewear: t.face?.eyewear ?? (cur.face.eyewear === "eyepatch" || cur.face.eyewear === "goggles" ? "none" : cur.face.eyewear),
    },
    outfit: { ...cur.outfit, ...(t.outfit || {}) },
    gear: { ...cur.gear, ...(t.gear || {}) },
    vibe: { ...cur.vibe, ...(t.vibe || {}) },
  });
}

// Generates a deterministic, aesthetically harmonious character recipe from a seed.
// Pass `role` to lock the role template and randomize body/hair/face/colors around it.
export function randomizeRecipe(seed = "paper", { role = null, keepRoleTemplate = false } = {}) {
  const rng = makeRng(seed);
  const chosenRole = role ? getRole(role) : pick(rng, ROLES);
  const harmony = pick(rng, HARMONIES);
  const hairStyle = pickId(rng, OPTIONS.hairStyles.filter((h) => h.id !== "none"));
  const hairColor = pick(rng, HAIR_COLORS);
  const eyeStyle = pickId(rng, OPTIONS.eyeStyles);
  const eyewear = rng() < 0.25 ? pick(rng, ["round", "square", "sunglasses"]) : "none";
  const facialHair = rng() < 0.14 ? pick(rng, ["mustache", "beard"]) : "none";

  let recipe = normalizeRecipe({
    seed: String(seed),
    name: chosenRole.name,
    role: chosenRole.id,
    build: {
      size: Number(range(rng, 0.88, 1.12).toFixed(2)),
      shape: pickId(rng, OPTIONS.shapes),
      legs: Number(range(rng, 0.9, 1.12).toFixed(2)),
      arms: Number(range(rng, 0.92, 1.1).toFixed(2)),
      head: Number(range(rng, 0.92, 1.16).toFixed(2)),
    },
    hair: { style: hairStyle, color: hairColor },
    hat: {
      style: rng() < 0.35 ? pick(rng, ["bobble", "beret", "cap", "sunhat", "headphones"]) : "none",
      color: harmony.accent,
      accent: harmony.top,
    },
    face: {
      eyes: eyeStyle,
      smile: Number(range(rng, -0.35, 0.85).toFixed(2)),
      brow: Number(range(rng, -0.4, 0.4).toFixed(2)),
      blush: rng() < 0.32,
      facialHair,
      eyewear,
    },
    outfit: {
      top: pick(rng, ["tee", "sweater", "jacket", "overalls", "dress", "coat"]),
      sleeves: pick(rng, ["none", "short", "long"]),
      bottom: pick(rng, ["short", "long"]),
      shoes: pick(rng, ["sneakers", "loafers", "boots"]),
      topColor: harmony.top,
      bottomColor: harmony.bottom,
      accentColor: harmony.accent,
      shoeColor: harmony.shoe,
    },
    gear: {
      neck: rng() < 0.25 ? pick(rng, ["scarf", "tie", "bowtie"]) : "none",
      back: rng() < 0.28 ? pick(rng, ["backpack", "satchel"]) : "none",
      prop: rng() < 0.35 ? pick(rng, ["coffee", "book", "flower", "camera", "balloon", "briefcase"]) : "none",
    },
    vibe: {
      lean: Number(range(rng, -0.04, 0.14).toFixed(2)),
      habit: pickId(rng, OPTIONS.habits),
      tempo: Number(range(rng, 0.78, 1.32).toFixed(2)),
      bounce: Number(range(rng, 0.15, 1.25).toFixed(2)),
      armSwing: Number(range(rng, 0.4, 1.25).toFixed(2)),
    },
  });

  if (keepRoleTemplate || chosenRole.id !== "citizen") {
    recipe = applyRoleTemplate(recipe, chosenRole.id, { keepName: false });
    // Slight color variety for daily roles when fully randomizing
    if (!keepRoleTemplate && chosenRole.group === "daily" && rng() < 0.45) {
      recipe.outfit.topColor = harmony.top;
      recipe.outfit.accentColor = harmony.accent;
    }
  }
  return recipe;
}

// Compact URL-safe base64 encoding for ?char=... sharing
export function encodeRecipe(recipe) {
  const json = JSON.stringify(normalizeRecipe(recipe));
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeRecipe(str) {
  try {
    const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return normalizeRecipe(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}

// ---- 3D Hair, Hat, Eyewear, Outfit & Prop Drawing Primitives ------------------------------------

function hairline(front, side, back, fringe = null) {
  return (phi) => {
    const a = Math.abs(phi);
    const k = a < Math.PI / 2 ? lerp(front, side, smoothstep(0.3, Math.PI / 2, a)) : lerp(side, back, smoothstep(Math.PI / 2, Math.PI, a));
    return deg(k + (fringe ? fringe(phi) : 0));
  };
}

function ribbon(d, pts, width, color) {
  d.stroke(pts, { width: width + 0.55, taper: 0.4, wobble: 0.4 });
  d.stroke(pts, { width: width - 0.25, color, taper: 0.4, wobble: 0.4 });
}

function trail(h, anchorOf, rest, count, lag, drag = 1) {
  const now = anchorOf(h.pose);
  const pts = [now];
  for (let k = 1; k <= count; k++) {
    const then = anchorOf(h.past(k * lag));
    let pull = scale(sub(then, now), drag);
    const far = Math.hypot(pull[0], pull[1], pull[2]);
    const limit = 0.045 * k;
    if (far > limit) pull = scale(pull, limit / far);
    const pulled = add(now, pull);
    pts.push(add(add(pulled, scale(rest, k)), scale(h.wind, k * k * 0.012)));
  }
  return pts;
}

function tuft(d, h, theta, phi, length, color, lean = [0, 0, 0]) {
  if (!h.shell) return;
  const base = h.shell.at(deg(theta), deg(phi), 0.96);
  const out = normalize(add(normalize(sub(base, h.head.c)), lean));
  d.tube(base, h.head.r * 0.42, addScaled(base, out, length), 0.004, { fill: color, caps: [false, false], rings: [false, false] }, { width: 0.75 });
}

function buildHairSpec(hairRecipe, hatStyle) {
  const color = colorOf(hairRecipe.color, "ink");
  if (hatStyle === "helmet") return null; // space helmet encloses the head cleanly
  if (hairRecipe.style === "none") return null;
  switch (hairRecipe.style) {
    case "spikes":
      return { color, size: 1.08, tilt: deg(20), line: hairline(60, 78, 96, (phi) => 5 * Math.sin(phi * 7) * Math.exp(-phi * phi)) };
    case "short":
      return { color, size: 1.06, tilt: deg(12), line: hairline(50, 72, 92) };
    case "bob":
    case "sprout":
      return { color, size: 1.12, tilt: deg(5), line: hairline(57, 98, 106) };
    case "part":
      return { color, size: 1.07, tilt: deg(12), line: hairline(60, 80, 96, (phi) => 9 * Math.sin(phi) * Math.exp(-phi * phi * 0.6)) };
    case "ponytail":
    case "twintails":
      return { color, size: 1.1, tilt: deg(15), line: hairline(56, 86, 100, (phi) => 6 * Math.cos(phi * 5) * Math.exp(-phi * phi * 1.5)) };
    case "curls":
      return { color, size: 1.15, tilt: deg(16), line: hairline(58, 104, 118, (phi) => 12 * Math.exp(-((phi - 0.5) ** 2) / 0.14)) };
    case "long":
      return { color, size: 1.12, tilt: deg(10), line: hairline(54, 108, 128) };
    case "strands":
      return { color, size: 1.05, tilt: deg(10), line: hairline(36, 64, 88) };
    default:
      return { color, size: 1.09, tilt: deg(12), line: hairline(56, 84, 100) };
  }
}

const FULL_HATS = new Set(["bobble", "beret", "cap", "sunhat", "chef", "deerstalker", "wizard", "pirate"]);

function drawHairExtras(d, h, recipe) {
  if (!h.shell || recipe.hat.style === "helmet") return;
  const color = colorOf(recipe.hair.color, "ink");
  const accent = colorOf(recipe.outfit.accentColor, "blue");
  const style = recipe.hair.style;
  const underHat = FULL_HATS.has(recipe.hat.style);

  if (style === "spikes" && !underHat) {
    const back = scale(h.head.f, -0.45);
    for (const [theta, phi, len] of [[6, 0, 0.13], [34, 55, 0.12], [34, -55, 0.12], [40, 150, 0.12], [40, -150, 0.12], [62, 180, 0.11]]) {
      tuft(d, h, theta, phi, len, color, back);
    }
  } else if (style === "sprout" && !underHat) {
    const { f } = h.head;
    const lag = sub(h.past(0.12).head, h.pose.head);
    const root = h.shell.at(0, 0);
    const mid = add(h.shell.at(0, 0, 1.18), scale(lag, 0.6));
    const tip = add(add(h.shell.at(0, 0, 1.1), scale(f, 0.12)), scale(lag, 1.4));
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const k = i / 8;
      pts.push(mix(mix(root, mid, k), mix(mid, tip, k), k));
    }
    d.stroke(pts, { taper: 1.2, width: 0.9 });
  } else if (style === "ponytail") {
    const root = (pose) => add(pose.head, sub(h.shell.at(deg(58), Math.PI, 1.02), h.head.c));
    const pts = trail(h, root, add(scale(h.head.f, -0.05), [0, -0.075, 0]), 3, 0.05, 0.6);
    const radii = [0.05, 0.062, 0.05, 0.012];
    for (let i = 0; i < 3; i++) {
      d.tube(pts[i], radii[i], pts[i + 1], radii[i + 1], { fill: color, caps: [false, false], rings: [false, false] }, { width: 0.8 });
    }
    d.ball(pts[0], 0.042, { fill: accent }, { width: 0.7 });
  } else if (style === "twintails" && !underHat) {
    for (const side of [-1, 1]) {
      const bun = h.shell.at(deg(48), deg(side * 102), 1.16);
      d.ball(bun, h.head.r * 0.44, { fill: color }, { width: 0.8 });
      d.ball(h.shell.at(deg(48), deg(side * 102), 0.98), h.head.r * 0.18, { fill: accent }, { width: 0.6 });
    }
  } else if (style === "curls") {
    for (const [theta, phi, size] of [[96, 118, 0.46], [96, -118, 0.46], [112, 160, 0.44], [112, -160, 0.44], [70, 180, 0.5], [118, 180, 0.4]]) {
      d.ball(h.shell.at(deg(theta), deg(phi), 1.0), h.head.r * size, { fill: color }, { width: 0.8 });
    }
  } else if (style === "long") {
    // Smooth continuous curved hair curtain sweeping cleanly around the back of the head
    const cols = 12;
    const rows = 4;
    const drop = h.head.r * 1.45;
    const grid = [];
    for (let rIdx = 0; rIdx <= rows; rIdx++) {
      const v = rIdx / rows;
      const row = [];
      for (let cIdx = 0; cIdx <= cols; cIdx++) {
        const u = cIdx / cols;
        const phi = lerp(deg(82), deg(278), u);
        const topPt = h.shell.at(deg(92), phi, 1.01);
        const edgeFade = Math.sin(u * Math.PI); // longer at the back center, softly tapered at sides
        const outFlare = 0.015 * v * edgeFade;
        const radial = normalize(sub(topPt, h.head.c));
        const p = add(topPt, add([0, -drop * v * (0.55 + 0.45 * edgeFade), 0], add(scale(h.head.f, -0.04 * v), scale(radial, outFlare))));
        row.push(p);
      }
      grid.push(row);
    }
    for (let rIdx = 0; rIdx < rows; rIdx++) {
      for (let cIdx = 0; cIdx < cols; cIdx++) {
        d.quad(grid[rIdx][cIdx], grid[rIdx][cIdx + 1], grid[rIdx + 1][cIdx + 1], grid[rIdx + 1][cIdx], color);
      }
    }
    // Crisp continuous outline along the sides and bottom hem of the curtain
    const leftSide = grid.map((row) => row[0]);
    const rightSide = grid.map((row) => row[cols]);
    const hemLine = grid[rows];
    d.stroke(leftSide, { width: 0.78 });
    d.stroke(rightSide, { width: 0.78 });
    d.stroke(hemLine, { width: 0.78 });
  } else if (style === "strands") {
    for (const [phi, drop] of [[-16, 0.4], [14, 0.32]]) {
      const from = h.shell.at(deg(34), deg(phi), 1.0);
      const to = add(h.shell.at(deg(34 + 60 * drop), deg(phi * 1.5), 0.97), [0, -0.01, 0]);
      d.stroke([from, mix(from, to, 0.5), to], { width: 0.8, taper: 1.5 });
    }
  } else if (style === "part" && !underHat) {
    d.stroke([h.shell.at(deg(4), deg(70), 1.01), h.shell.at(deg(30), deg(48), 1.01), h.shell.at(deg(54), deg(36), 1.01)], { width: 0.6 });
  }
}

function drawHat(d, h, recipe) {
  const style = recipe.hat.style;
  if (!style || style === "none") return;
  const { c, r, f, u, s } = h.head;
  const col = colorOf(recipe.hat.color, "blue");
  const acc = colorOf(recipe.hat.accent, "yellow");
  const R = h.shell ? h.shell.R : r * 1.05;
  const crown = addScaled(c, u, R * 0.92);

  if (style === "headphones") {
    const bandR = R * 1.05;
    const band = [];
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * Math.PI;
      band.push(add(c, add(scale(s, Math.cos(a) * bandR), scale(u, Math.sin(a) * bandR))));
    }
    d.stroke(band, { width: 1.0 });
    for (const side of [-1, 1]) d.ball(addScaled(c, s, side * bandR * 0.98), r * 0.4, { fill: col }, { width: 0.8 });
  } else if (style === "bobble") {
    const base = addScaled(c, u, R * 0.52);
    const top = addScaled(c, u, R * 1.15);
    d.tube(base, R * 0.98, top, R * 0.58, { fill: col, caps: [true, true], rings: [true, false] }, { width: 0.8 });
    d.ball(addScaled(c, u, R * 1.24), r * 0.3, { fill: acc }, { width: 0.8 });
  } else if (style === "beret") {
    const tilt = normalize(add(u, scale(s, 0.28)));
    const p0 = addScaled(c, u, R * 0.72);
    const p1 = addScaled(p0, tilt, r * 0.34);
    d.tube(p0, R * 1.08, p1, R * 1.15, { fill: col, caps: [true, true], rings: [true, true] }, { width: 0.78 });
    d.stroke([p1, addScaled(p1, tilt, r * 0.22)], { width: 0.9 });
  } else if (style === "cap") {
    const p0 = addScaled(c, u, R * 0.54);
    const p1 = addScaled(c, u, R * 1.04);
    d.tube(p0, R * 1.0, p1, R * 0.62, { fill: col, caps: [true, true], rings: [true, false] }, { width: 0.78 });
    // Forward visor bill
    const v0 = add(p0, add(scale(f, R * 0.55), scale(s, -R * 0.62)));
    const v1 = add(p0, add(scale(f, R * 0.55), scale(s, R * 0.62)));
    const v2 = add(p0, add(scale(f, R * 1.52), scale(s, R * 0.42)));
    const v3 = add(p0, add(scale(f, R * 1.52), scale(s, -R * 0.42)));
    d.quad(v0, v1, v2, v3, acc);
    d.stroke([v0, v3, v2, v1], { width: 0.78 });
  } else if (style === "sunhat") {
    const brimC = addScaled(c, u, R * 0.62);
    const brim = d.ringPoints(brimC, R * 1.65, s, f, 22);
    d.poly(brim.slice(0, 22), col);
    d.stroke(brim, { width: 0.8 });
    d.tube(brimC, R * 0.94, addScaled(c, u, R * 1.14), R * 0.74, { fill: col, caps: [false, true], rings: [true, true] }, { width: 0.78 });
    d.tube(brimC, R * 0.97, addScaled(brimC, u, r * 0.16), R * 0.95, { fill: acc, caps: [false, false], rings: [false, true] }, { width: 0.6 });
  } else if (style === "chef") {
    const band0 = addScaled(c, u, R * 0.58);
    const band1 = addScaled(c, u, R * 0.98);
    d.tube(band0, R * 0.96, band1, R * 1.02, { fill: col, caps: [true, true], rings: [true, false] }, { width: 0.75 });
    for (const [ox, oz] of [[0, 0], [0.46, 0], [-0.46, 0], [0, 0.44], [0, -0.44]]) {
      const puff = add(addScaled(c, u, R * 1.32), add(scale(s, ox * r), scale(f, oz * r)));
      d.ball(puff, r * 0.56, { fill: col }, { width: 0.72 });
    }
  } else if (style === "deerstalker") {
    const p0 = addScaled(c, u, R * 0.56);
    const p1 = addScaled(c, u, R * 1.12);
    d.tube(p0, R * 1.0, p1, R * 0.62, { fill: col, caps: [true, true], rings: [true, false] }, { width: 0.8 });
    // Front & back bills
    for (const dirSign of [1, -1]) {
      const v0 = add(p0, add(scale(f, dirSign * R * 0.5), scale(s, -R * 0.55)));
      const v1 = add(p0, add(scale(f, dirSign * R * 0.5), scale(s, R * 0.55)));
      const v2 = add(p0, add(scale(f, dirSign * R * 1.42), scale(s, R * 0.34)));
      const v3 = add(p0, add(scale(f, dirSign * R * 1.42), scale(s, -R * 0.34)));
      d.quad(v0, v1, v2, v3, acc);
      d.stroke([v0, v3, v2, v1], { width: 0.72 });
    }
  } else if (style === "wizard") {
    const brimC = addScaled(c, u, R * 0.62);
    const brim = d.ringPoints(brimC, R * 1.72, s, f, 22);
    d.poly(brim.slice(0, 22), col);
    d.stroke(brim, { width: 0.82 });
    const mid = add(addScaled(c, u, R * 1.65), scale(f, -r * 0.18));
    const tip = add(addScaled(c, u, R * 2.55), add(scale(f, -r * 0.55), scale(s, r * 0.25)));
    d.tube(brimC, R * 0.92, mid, R * 0.44, { fill: col, caps: [false, false], rings: [true, false] }, { width: 0.8 });
    d.tube(mid, R * 0.44, tip, 0.008, { fill: col, caps: [false, false], rings: [false, false] }, { width: 0.8 });
    // Accent star band
    d.tube(brimC, R * 0.95, addScaled(brimC, u, r * 0.18), R * 0.88, { fill: acc, caps: [false, false], rings: [false, true] }, { width: 0.65 });
  } else if (style === "helmet") {
    // Space helmet: outer crisp ring + sleek collar ring at the neck + visor sheen
    const hr = r * 1.32;
    const view = normalize(sub(c, d.camera.eye));
    let right = cross(view, UP);
    right = Math.hypot(right[0], right[1], right[2]) < 1e-4 ? [1, 0, 0] : normalize(right);
    const up = cross(right, view);
    const ring = d.ringPoints(c, hr, right, up, 32);
    d.stroke(ring, { width: 0.95 });
    // Neck collar ring tucked cleanly under the chin
    const neck = addScaled(c, u, -r * 1.1);
    d.tube(addScaled(neck, u, -0.025), r * 0.74, addScaled(neck, u, 0.025), r * 0.74, { fill: acc, caps: [true, true], rings: [true, true] }, { width: 0.75 });
    // Subtle visor sheen arc on the front
    const vPts = [];
    for (let i = 0; i <= 8; i++) {
      const a = lerp(-0.55, 0.55, i / 8);
      const p = addScaled(c, normalize(add(add(f, scale(s, Math.sin(a) * 0.75)), scale(u, 0.36 + Math.cos(a) * 0.12))), hr * 0.95);
      if (dotView(p, c, view) > 0.08) vPts.push(p);
    }
    if (vPts.length > 1) d.stroke(vPts, { width: 0.8, color: acc });
  } else if (style === "pirate") {
    const p0 = addScaled(c, u, R * 0.55);
    const p1 = addScaled(c, u, R * 1.15);
    d.tube(p0, R * 0.98, p1, R * 0.75, { fill: col, caps: [true, true], rings: [true, false] }, { width: 0.8 });
    // Wide upturned tricorn front crest
    const fl = add(p0, add(scale(f, R * 0.72), scale(s, -R * 1.42)));
    const fr = add(p0, add(scale(f, R * 0.72), scale(s, R * 1.42)));
    const topL = add(p1, add(scale(f, R * 0.58), scale(s, -R * 1.18)));
    const topC = add(addScaled(p1, u, r * 0.38), scale(f, R * 0.65));
    const topR = add(p1, add(scale(f, R * 0.58), scale(s, R * 1.18)));
    d.poly([fl, fr, topR, topC, topL], col);
    d.stroke([fl, topL, topC, topR, fr, fl], { width: 0.85 });
    // Gold emblem dot on front
    d.ball(add(mix(p0, topC, 0.55), scale(f, R * 0.1)), r * 0.17, { fill: acc }, { width: 0.55 });
  } else if (style === "antenna") {
    const stemTop = addScaled(crown, u, r * 0.95);
    d.stroke([crown, stemTop], { width: 0.95 });
    d.ball(stemTop, r * 0.22, { fill: acc }, { width: 0.75 });
    for (const side of [-1, 1]) {
      const ear = addScaled(c, s, side * R * 1.02);
      d.ball(ear, r * 0.26, { fill: col }, { width: 0.75 });
    }
  }
}

function dotView(p, c, view) {
  const dx = p[0] - c[0], dy = p[1] - c[1], dz = p[2] - c[2];
  return -(dx * view[0] + dy * view[1] + dz * view[2]);
}

function drawEyewear(d, h, recipe) {
  const style = recipe.face.eyewear;
  if (!style || style === "none") return;
  const { c, r, f, u, s } = h.head;
  const view = normalize(sub(c, d.camera.eye));
  const centre = (side) => addScaled(c, normalize(add(add(f, scale(s, side * FACE.eyeX)), scale(u, FACE.eyeY))), r * 1.05);

  if (style === "eyepatch") {
    const p = centre(1);
    if (dotView(p, c, view) > 0.04) {
      d.ball(p, r * 0.24, { fill: colorOf("ink") }, { width: 0.65 });
    }
    const strap = [];
    for (let i = 0; i <= 10; i++) {
      const a = lerp(-0.5, 1.4, i / 10);
      const q = addScaled(c, normalize(add(add(scale(f, Math.cos(a)), scale(s, Math.sin(a))), scale(u, 0.35 - i * 0.03))), r * 1.03);
      if (dotView(q, c, view) > -0.02) strap.push(q);
    }
    if (strap.length > 1) d.stroke(strap, { width: 0.65 });
    return;
  }

  for (const side of [-1, 1]) {
    const ctr = centre(side);
    if (dotView(ctr, c, view) < 0.02) continue;
    const out = normalize(sub(ctr, c));
    const across = normalize(sub(s, scale(out, s[0] * out[0] + s[1] * out[1] + s[2] * out[2])));
    const upward = cross(out, across);

    if (style === "round") {
      d.stroke(d.ringPoints(ctr, r * 0.3, across, upward, 14), { width: 0.6, wobble: 0.2 });
    } else if (style === "goggles") {
      const pts = d.ringPoints(ctr, r * 0.34, across, upward, 14);
      d.poly(pts.slice(0, 14), colorOf(recipe.hat.accent || "yellow"));
      d.stroke(pts, { width: 0.85, wobble: 0.1 });
    } else {
      const hw = r * (style === "sunglasses" ? 0.34 : 0.31);
      const hh = r * (style === "sunglasses" ? 0.24 : 0.25);
      const sq = [
        add(ctr, add(scale(across, -hw), scale(upward, -hh))),
        add(ctr, add(scale(across, hw), scale(upward, -hh))),
        add(ctr, add(scale(across, hw), scale(upward, hh))),
        add(ctr, add(scale(across, -hw), scale(upward, hh))),
      ];
      if (style === "sunglasses") d.poly(sq, colorOf("ink"));
      d.stroke([...sq, sq[0]], { width: 0.68, wobble: 0.15 });
    }
  }
  const bridgeL = addScaled(centre(-1), s, r * 0.22);
  const bridgeR = addScaled(centre(1), s, -r * 0.22);
  if (dotView(bridgeL, c, view) > 0.02 && dotView(bridgeR, c, view) > 0.02) {
    d.line(bridgeL, bridgeR, { width: 0.65 });
  }
}

// Wraps a curved cloth patch smoothly around the front of the torso oval (zero chord clipping).
function drawTorsoPatch(d, torso, t0, t1, halfAng, color, offset = 0.012, strokeW = 0.65) {
  const cols = 5;
  const rows = 3;
  const pt = (t, ang) => {
    const p = torso.point(t, ang);
    const ctr = mix(torso.point(t, 0), torso.point(t, Math.PI), 0.5);
    const out = normalize(sub(p, ctr));
    return addScaled(p, out, offset);
  };
  const grid = [];
  for (let r = 0; r <= rows; r++) {
    const t = lerp(t0, t1, r / rows);
    const row = [];
    for (let c = 0; c <= cols; c++) {
      const ang = Math.PI / 2 + lerp(-halfAng, halfAng, c / cols);
      row.push(pt(t, ang));
    }
    grid.push(row);
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      d.quad(grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c], color);
    }
  }
  if (strokeW > 0) {
    d.stroke(grid[0], { width: strokeW });
    d.stroke(grid[rows], { width: strokeW });
    d.stroke(grid.map((row) => row[0]), { width: strokeW });
    d.stroke(grid.map((row) => row[cols]), { width: strokeW });
  }
}

function drawOutfitDetails(d, h, recipe) {
  const torso = h.head.torso;
  if (!torso) return;
  const top = recipe.outfit.top;
  const accent = colorOf(recipe.outfit.accentColor, "yellow");
  const bottomCol = colorOf(recipe.outfit.bottomColor, "navy");
  const frontPt = (t, ang = Math.PI / 2) => addScaled(torso.point(t, ang), torso.front, 0.012);

  if (top === "jacket" || top === "coat") {
    // Center lapel opening + two small buttons
    d.stroke([frontPt(0.95, Math.PI / 2 - 0.35), frontPt(0.7, Math.PI / 2), frontPt(0.15, Math.PI / 2)], { width: 0.7 });
    d.stroke([frontPt(0.95, Math.PI / 2 + 0.35), frontPt(0.7, Math.PI / 2)], { width: 0.7 });
    d.ball(frontPt(0.55, Math.PI / 2 + 0.14), 0.015, { fill: accent }, { width: 0.45 });
    d.ball(frontPt(0.38, Math.PI / 2 + 0.14), 0.015, { fill: accent }, { width: 0.45 });
  } else if (top === "apron") {
    // Curved apron bib + pocket hugging the torso cleanly
    drawTorsoPatch(d, torso, 0.14, 0.84, 0.56, accent, 0.014, 0.68);
    drawTorsoPatch(d, torso, 0.24, 0.42, 0.32, accent, 0.019, 0.55);
  } else if (top === "overalls") {
    // Two suspender straps + curved chest bib in bottom color
    for (const side of [-0.42, 0.42]) {
      ribbon(d, [frontPt(0.95, Math.PI / 2 + side), frontPt(0.68, Math.PI / 2 + side)], 1.15, bottomCol);
    }
    drawTorsoPatch(d, torso, 0.32, 0.68, 0.46, bottomCol, 0.014, 0.64);
  } else if (top === "spacesuit") {
    // Curved chest control module with indicator dots
    drawTorsoPatch(d, torso, 0.54, 0.8, 0.42, colorOf("grey"), 0.015, 0.65);
    d.ball(addScaled(torso.point(0.67, Math.PI / 2 - 0.16), torso.front, 0.022), 0.018, { fill: accent }, { width: 0.4 });
    d.ball(addScaled(torso.point(0.67, Math.PI / 2 + 0.16), torso.front, 0.022), 0.018, { fill: colorOf("blue") }, { width: 0.4 });
  } else if (top === "robe") {
    // Vertical trim stripe down the front
    ribbon(d, [frontPt(0.95), frontPt(0.55), frontPt(0.08)], 1.35, accent);
  }
}

function drawNeckGear(d, h, recipe) {
  const style = recipe.gear.neck;
  if (!style || style === "none") return;
  const accent = colorOf(recipe.outfit.accentColor, "blue");
  const neck = h.joints.chest;

  if (style === "scarf") {
    // Cozy snug wrap right around the base of the neck (never a wide floating halo)
    const base = add(neck, [0, -0.045, 0]);
    const rWrap = 0.052;
    const wrap = [];
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * TAU;
      wrap.push(add(base, add(scale(h.forward, Math.cos(a) * rWrap), scale(h.right, Math.sin(a) * rWrap))));
    }
    const back = (pose) => add(pose.chest, add(scale(h.forward, -rWrap), [0, -0.05, 0]));
    ribbon(d, trail(h, back, add(scale(h.forward, -0.018), [0, -0.075, 0]), 6, 0.07, 2.0), 2.1, accent);
    ribbon(d, wrap, 2.0, accent);
  } else if (style === "tie" && h.head.torso) {
    const pts = [];
    for (let i = 0; i <= 5; i++) pts.push(addScaled(h.head.torso.point(0.96 - i * 0.085, Math.PI / 2), h.head.torso.front, 0.012));
    ribbon(d, pts, 1.5, accent);
  } else if (style === "bowtie" && h.head.torso) {
    const ctr = addScaled(h.head.torso.point(0.94, Math.PI / 2), h.head.torso.front, 0.016);
    const l0 = add(ctr, add(scale(h.right, -0.06), [0, 0.028, 0]));
    const l1 = add(ctr, add(scale(h.right, -0.06), [0, -0.028, 0]));
    const r0 = add(ctr, add(scale(h.right, 0.06), [0, 0.028, 0]));
    const r1 = add(ctr, add(scale(h.right, 0.06), [0, -0.028, 0]));
    d.tri(ctr, l0, l1, accent);
    d.tri(ctr, r0, r1, accent);
    d.stroke([l0, l1, ctr, r0, r1, ctr, l0], { width: 0.6 });
  } else if (style === "cape") {
    const shL = addScaled(h.joints.shoulderL, h.forward, -0.05);
    const shR = addScaled(h.joints.shoulderR, h.forward, -0.05);
    const tailL = add(addScaled(shL, h.forward, -0.18), [0, -0.48, 0]);
    const tailR = add(addScaled(shR, h.forward, -0.18), [0, -0.48, 0]);
    d.quad(shL, shR, tailR, tailL, accent);
    d.stroke([shL, tailL, tailR, shR], { width: 0.78 });
  }
}

function drawBackGear(d, h, recipe) {
  const style = recipe.gear.back;
  if (!style || style === "none") return;
  const yaw = h.pose.yaw || 0;
  const midBack = addScaled(mix(h.joints.pelvis, h.joints.chest, 0.42), h.forward, -0.12);
  const acc = colorOf(recipe.outfit.accentColor, "orange");

  if (style === "backpack") {
    d.box({ at: [midBack[0], midBack[1] - 0.14, midBack[2]], size: [0.22, 0.28, 0.11], yaw, fill: acc }, { width: 0.75 });
  } else if (style === "satchel") {
    // Messenger mail bag resting cleanly on the lower-back / rear-right hip, completely clear of the right arm
    const bagPos = add(addScaled(h.joints.pelvis, h.right, 0.06), scale(h.forward, -0.14));
    d.box({ at: [bagPos[0], bagPos[1] - 0.12, bagPos[2]], size: [0.22, 0.18, 0.085], yaw, fill: colorOf("brown") }, { width: 0.74 });
    // Brass buckle dot on the rear flap
    d.ball(add(bagPos, add(scale(h.forward, -0.048), [0, -0.04, 0])), 0.018, { fill: colorOf("yellow") }, { width: 0.45 });
    // Curved crossbody strap hugging the front torso from left shoulder around the right waist to the bag
    if (h.head.torso) {
      const strap = [];
      for (let i = 0; i <= 8; i++) {
        const u = i / 8;
        const t = lerp(0.95, 0.18, u);
        const ang = Math.PI / 2 + lerp(-0.8, 1.35, u);
        const p = h.head.torso.point(t, ang);
        const ctr = mix(h.head.torso.point(t, 0), h.head.torso.point(t, Math.PI), 0.5);
        strap.push(addScaled(p, normalize(sub(p, ctr)), 0.016));
      }
      strap.push([bagPos[0] + h.right[0] * 0.08, bagPos[1] + 0.05, bagPos[2] + h.right[2] * 0.08]);
      ribbon(d, strap, 1.0, colorOf("brown"));
    }
  } else if (style === "oxygen") {
    const packBase = addScaled(mix(h.joints.pelvis, h.joints.chest, 0.36), h.forward, -0.14);
    d.box({ at: [packBase[0], packBase[1] - 0.15, packBase[2]], size: [0.24, 0.34, 0.12], yaw, fill: colorOf("white") }, { width: 0.78 });
    d.box({ at: [packBase[0], packBase[1] + 0.06, packBase[2]], size: [0.18, 0.06, 0.13], yaw, fill: acc }, { width: 0.55 });
  }
}

// The body's own "up" (pelvis → chest): world up when standing, along the ground when lying.
function bodyUp(h) {
  const j = h.joints;
  if (!j.chest || !j.pelvis) return UP;
  const v = sub(j.chest, j.pelvis);
  return Math.hypot(v[0], v[1], v[2]) > 1e-3 ? normalize(v) : UP;
}

function drawHeldProp(d, h, recipe) {
  const prop = recipe.gear.prop;
  if (!prop || prop === "none") return;
  const hand = h.joints.handL;
  const handR = h.joints.handR;
  const yaw = h.pose.yaw || 0;
  const { forward, right } = facing(yaw);
  const acc = colorOf(recipe.outfit.accentColor, "orange");

  if (prop === "briefcase") {
    // Hang cleanly below & slightly outside the left hand so the box never clips hand or leg
    const grip = addScaled(hand, right, -0.05);
    const gripY = grip[1] - 0.04;
    const base = Math.max(gripY - 0.3, 0);
    d.box({ at: [grip[0], base, grip[2]], size: [0.32, 0.22, 0.075], yaw: yaw - Math.PI / 2, fill: acc }, { width: 0.8 });
    d.stroke([
      [grip[0] - forward[0] * 0.055, base + 0.22, grip[2] - forward[2] * 0.055],
      [grip[0], gripY, grip[2]],
      [grip[0] + forward[0] * 0.055, base + 0.22, grip[2] + forward[2] * 0.055],
    ], { width: 0.7 });
  } else if (prop === "coffee") {
    const base = add(hand, add(scale(forward, 0.06), scale(right, -0.02)));
    d.tube([base[0], base[1] - 0.05, base[2]], 0.032, [base[0], base[1] + 0.075, base[2]], 0.044, { fill: colorOf("cream"), caps: [true, true], rings: [true, true] }, { width: 0.65 });
    d.tube([base[0], base[1] + 0.075, base[2]], 0.048, [base[0], base[1] + 0.095, base[2]], 0.044, { fill: colorOf("brown"), caps: [false, true], rings: [true, true] }, { width: 0.6 });
  } else if (prop === "palette") {
    // Artist palette held cleanly in front-left of the hand (hand ball grips the inner rim, zero leg collision)
    const ctr = add(hand, add(scale(forward, 0.06), add(scale(right, -0.09), [0, 0.02, 0])));
    const vAxis = normalize(add(scale(UP, 0.82), scale(forward, 0.42)));
    const uAxis = normalize(cross(vAxis, forward));
    const nAxis = normalize(cross(uAxis, vAxis));
    const disc = d.ringPoints(ctr, 0.115, uAxis, vAxis, 16);
    d.poly(disc.slice(0, 16), colorOf("caramel"));
    d.stroke(disc, { width: 0.75 });
    const dab = (du, dv, col) => {
      const p = add(ctr, add(scale(uAxis, du), add(scale(vAxis, dv), scale(nAxis, 0.014))));
      d.ball(p, 0.02, { fill: colorOf(col) }, { width: 0.35 });
    };
    dab(-0.04, 0.048, "yellow");
    dab(0.012, 0.056, "berry");
    dab(0.052, 0.02, "blue");
    dab(0.038, -0.036, "green");
  } else if (prop === "flower") {
    const stemBase = add(hand, add(scale(forward, 0.05), scale(right, -0.03)));
    const top = [stemBase[0] + forward[0] * 0.05, stemBase[1] + 0.24, stemBase[2] + forward[2] * 0.05];
    d.stroke([[stemBase[0], stemBase[1] - 0.03, stemBase[2]], top], { width: 0.85, color: colorOf("green") });
    d.ball(top, 0.048, { fill: colorOf("yellow") }, { width: 0.65 });
    d.ball(addScaled(top, forward, 0.02), 0.022, { fill: colorOf("orange") }, { width: 0.45 });
  } else if (prop === "camera") {
    const pos = add(hand, add(scale(forward, 0.09), add(scale(right, -0.04), [0, -0.02, 0])));
    d.box({ at: pos, size: [0.16, 0.1, 0.08], yaw, fill: colorOf("ink") }, { width: 0.72 });
    d.tube(add(pos, [0, 0.05, 0]), 0.032, add(add(pos, [0, 0.05, 0]), scale(forward, 0.07)), 0.032, { fill: colorOf("grey"), caps: [false, true], rings: [false, true] }, { width: 0.65 });
  } else if (prop === "baguette") {
    const p0 = add(hand, add(scale(forward, 0.0), add(scale(right, -0.06), [0, -0.04, 0])));
    const p1 = add(hand, add(scale(forward, 0.12), add(scale(right, -0.09), [0, 0.34, 0])));
    d.tube(p0, 0.042, p1, 0.036, { fill: colorOf("caramel"), caps: [true, true], rings: [false, false] }, { width: 0.78 });
  } else if (prop === "book") {
    const pos = add(hand, add(scale(right, -0.05), [0, -0.18, 0]));
    d.box({ at: pos, size: [0.05, 0.21, 0.15], yaw, fill: acc }, { width: 0.72 });
  } else if (prop === "magnifier") {
    const base = add(hand, add(scale(forward, 0.05), scale(right, -0.03)));
    const top = [base[0] + forward[0] * 0.1, base[1] + 0.18, base[2] + forward[2] * 0.1];
    d.stroke([[base[0], base[1] - 0.02, base[2]], top], { width: 0.9 });
    const lens = d.ringPoints(addScaled(top, UP, 0.065), 0.072, right, UP, 16);
    d.poly(lens.slice(0, 16), colorOf("cream"));
    d.stroke(lens, { width: 0.85 });
  } else if (prop === "staff") {
    // Along the body (pelvis → chest), so it goes down with them when they fall.
    const up = bodyUp(h);
    const grip = add(hand, add(scale(forward, 0.08), scale(right, -0.06)));
    const bot = addScaled(grip, up, -0.75);
    bot[1] = Math.max(0.02, bot[1]);
    const top = addScaled(grip, up, 0.78);
    d.tube(bot, 0.018, top, 0.022, { fill: colorOf("brown"), caps: [true, true], rings: [false, false] }, { width: 0.75 });
    d.ball(addScaled(top, up, 0.06), 0.062, { fill: colorOf("yellow") }, { width: 0.75 });
  } else if (prop === "spyglass") {
    const p0 = add(handR, add(scale(forward, 0.02), scale(right, 0.03)));
    const p1 = add(handR, add(scale(forward, 0.24), add(scale(right, 0.03), [0, 0.08, 0])));
    d.tube(p0, 0.024, p1, 0.038, { fill: colorOf("mustard"), caps: [true, true], rings: [true, true] }, { width: 0.72 });
  } else if (prop === "balloon") {
    const top = [hand[0] + h.wind[0] * 0.18, hand[1] + 0.72, hand[2] + h.wind[2] * 0.18];
    d.stroke([hand, mix(hand, top, 0.5), top], { width: 0.55 });
    d.ball([top[0], top[1] + 0.14, top[2]], 0.15, { fill: acc }, { width: 0.8 });
  } else if (prop === "letter") {
    const pos = add(hand, add(scale(forward, 0.05), add(scale(right, -0.075), [0, -0.055, 0])));
    const v = d.box({ at: pos, size: [0.13, 0.09, 0.014], yaw, fill: colorOf("cream") }, { width: 0.65 });
    // Envelope V-flap on front face
    const mid = mix(mix(v[2], v[3], 0.5), mix(v[6], v[7], 0.5), 0.45);
    d.stroke([v[7], mid, v[6]], { width: 0.55 });
  }
}

// ---- Compile a Recipe into a Cast-Compatible Character Object -----------------------------------

export function buildCharacter(rawRecipe) {
  const recipe = normalizeRecipe(rawRecipe);
  const shape = BODY_SHAPES[recipe.build.shape] || BODY_SHAPES.balanced;
  const top = recipe.outfit.top;
  const isLongHem = top === "dress" || top === "coat" || top === "robe";
  const hem = top === "robe" ? 0.34 : top === "coat" ? 0.24 : top === "dress" ? 0.18 : top === "sweater" ? 0.07 : 0.03;
  const flare = top === "robe" ? 0.32 : top === "dress" ? 0.36 : top === "coat" ? 0.22 : 0;

  const eyeMap = {
    dot: { eyes: 1.0, eyeStyle: "dot" },
    wide: { eyes: 1.35, eyeStyle: "wide" },
    half: { eyes: 0.5, eyeStyle: "half" },
    happy: { eyes: 1.0, eyeStyle: "happy" },
    wink: { eyes: 1.0, eyeStyle: "wink" },
  }[recipe.face.eyes] || { eyes: 1.0, eyeStyle: "dot" };

  const body = {
    color: colorOf(recipe.outfit.topColor, "blue"),
    rings: shape.rings,
    hem,
    flare,
    sleeves: recipe.outfit.sleeves,
    sleeveColor: top === "overalls" ? colorOf(recipe.outfit.topColor) : colorOf(recipe.outfit.topColor),
    shoes: recipe.outfit.shoes !== "none" ? { style: recipe.outfit.shoes, color: colorOf(recipe.outfit.shoeColor, "ink") } : null,
  };

  if (!isLongHem && recipe.outfit.bottom !== "none") {
    body.bottom = {
      color: colorOf(recipe.outfit.bottomColor, "navy"),
      legs: recipe.outfit.bottom,
    };
  }

  return {
    id: recipe.seed || recipe.role,
    role: recipe.role,
    recipe,
    name: recipe.name,
    build: {
      size: recipe.build.size,
      legs: recipe.build.legs,
      arms: recipe.build.arms,
      head: recipe.build.head,
    },
    face: {
      smile: recipe.face.smile,
      brow: recipe.face.brow,
      eyes: eyeMap.eyes,
      eyeStyle: eyeMap.eyeStyle,
      blush: recipe.face.blush,
      facialHair: recipe.face.facialHair,
    },
    body,
    posture: { lean: recipe.vibe.lean, crouch: recipe.vibe.habit === "sigh" ? 0.04 : 0 },
    rhythm: {
      tempo: recipe.vibe.tempo,
      snap: recipe.vibe.habit === "tap" ? 0.85 : 0.45,
      overshoot: recipe.vibe.habit === "bounce" || recipe.vibe.habit === "rock" ? 0.25 : 0.05,
      walkSpeed: lerp(0.8, 1.65, clamp((recipe.vibe.tempo - 0.6) / 0.9, 0, 1)),
      stride: lerp(0.75, 1.15, clamp((recipe.build.legs - 0.82) / 0.36, 0, 1)),
      bounce: recipe.vibe.bounce,
      armSwing: recipe.vibe.armSwing,
      habit: recipe.vibe.habit,
    },
    hair: buildHairSpec(recipe.hair, recipe.hat.style),
    extras(d, h) {
      drawHairExtras(d, h, recipe);
      drawHat(d, h, recipe);
      drawEyewear(d, h, recipe);
      drawOutfitDetails(d, h, recipe);
      drawNeckGear(d, h, recipe);
      drawBackGear(d, h, recipe);
    },
    carry(d, h) {
      drawHeldProp(d, h, recipe);
    },
  };
}

// ---- Named Preset Recipes for Classic Paper Town Citizens ---------------------------------------

export const CLASSIC_RECIPES = {
  cool: normalizeRecipe({
    seed: "cool",
    name: { zh: "淡定", en: "Unbothered" },
    role: "student",
    build: { size: 1.0, shape: "balanced", legs: 1.0, arms: 1.0, head: 1.0 },
    hair: { style: "short", color: "blue" },
    hat: { style: "headphones", color: "orange", accent: "blue" },
    face: { eyes: "half", smile: 0.0, brow: 0, blush: false, facialHair: "none", eyewear: "none" },
    outfit: { top: "sweater", sleeves: "none", bottom: "long", shoes: "sneakers", topColor: "grey", bottomColor: "ink", accentColor: "orange", shoeColor: "white" },
    gear: { neck: "none", back: "none", prop: "none" },
    vibe: { lean: -0.03, habit: "still", tempo: 0.8, bounce: 0.1, armSwing: 0.0 },
  }),
  exact: normalizeRecipe({
    seed: "exact",
    name: { zh: "较真", en: "By the book" },
    role: "commuter",
    build: { size: 1.0, shape: "slim", legs: 1.0, arms: 1.0, head: 1.0 },
    hair: { style: "part", color: "brown" },
    hat: { style: "none" },
    face: { eyes: "dot", smile: -0.1, brow: -0.2, blush: false, facialHair: "none", eyewear: "round" },
    outfit: { top: "jacket", sleeves: "none", bottom: "long", shoes: "loafers", topColor: "blue", bottomColor: "brown", accentColor: "yellow", shoeColor: "brown" },
    gear: { neck: "tie", back: "none", prop: "book" },
    vibe: { lean: -0.02, habit: "tap", tempo: 1.0, bounce: 0.0, armSwing: 0.9 },
  }),
  sunny: normalizeRecipe({
    seed: "sunny",
    name: { zh: "乐天", en: "Sunny" },
    role: "citizen",
    build: { size: 0.96, shape: "pear", legs: 1.02, arms: 1.0, head: 1.08 },
    hair: { style: "ponytail", color: "orange" },
    hat: { style: "none" },
    face: { eyes: "happy", smile: 0.9, brow: 0.2, blush: true, facialHair: "none", eyewear: "none" },
    outfit: { top: "dress", sleeves: "none", bottom: "none", shoes: "sneakers", topColor: "blue", bottomColor: "navy", accentColor: "yellow", shoeColor: "yellow" },
    gear: { neck: "none", back: "none", prop: "none" },
    vibe: { lean: 0.03, habit: "bounce", tempo: 1.2, bounce: 1.5, armSwing: 1.2 },
  }),
  gloomy: normalizeRecipe({
    seed: "gloomy",
    name: { zh: "丧", en: "Worn out" },
    role: "commuter",
    build: { size: 1.0, shape: "balanced", legs: 0.98, arms: 1.0, head: 1.0 },
    hair: { style: "strands", color: "ink" },
    hat: { style: "none" },
    face: { eyes: "half", smile: -0.6, brow: -0.2, blush: false, facialHair: "none", eyewear: "none" },
    outfit: { top: "jacket", sleeves: "none", bottom: "long", shoes: "loafers", topColor: "white", bottomColor: "grey", accentColor: "orange", shoeColor: "ink" },
    gear: { neck: "tie", back: "none", prop: "briefcase" },
    vibe: { lean: 0.26, habit: "sigh", tempo: 0.68, bounce: 0.0, armSwing: 0.25 },
  }),
  drama: normalizeRecipe({
    seed: "drama",
    name: { zh: "戏精", en: "Dramatic" },
    role: "painter",
    build: { size: 1.1, shape: "slim", legs: 1.06, arms: 1.12, head: 0.97 },
    hair: { style: "curls", color: "yellow" },
    hat: { style: "none" },
    face: { eyes: "dot", smile: 0.35, brow: 0.3, blush: false, facialHair: "none", eyewear: "none" },
    outfit: { top: "coat", sleeves: "long", bottom: "none", shoes: "boots", topColor: "ink", bottomColor: "ink", accentColor: "blue", shoeColor: "ink" },
    gear: { neck: "scarf", back: "none", prop: "none" },
    vibe: { lean: -0.05, habit: "rock", tempo: 1.1, bounce: 0.6, armSwing: 1.2 },
  }),
  timid: normalizeRecipe({
    seed: "timid",
    name: { zh: "胆小", en: "Timid" },
    role: "citizen",
    build: { size: 0.87, shape: "round", legs: 0.92, arms: 0.94, head: 1.12 },
    hair: { style: "bob", color: "brown" },
    hat: { style: "bobble", color: "blue", accent: "yellow" },
    face: { eyes: "wide", smile: -0.2, brow: 0.2, blush: true, facialHair: "none", eyewear: "none" },
    outfit: { top: "sweater", sleeves: "none", bottom: "long", shoes: "sneakers", topColor: "yellow", bottomColor: "blue", accentColor: "orange", shoeColor: "brown" },
    gear: { neck: "none", back: "backpack", prop: "none" },
    vibe: { lean: 0.12, habit: "fidget", tempo: 1.3, bounce: 0.2, armSwing: 0.4 },
  }),
};
