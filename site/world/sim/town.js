// Town data for the simulation: places, item catalogue, the residents' baseline days and the
// Route 7 timetable — the "baseline Tuesday" of docs/town-day-script.md (v1.1).

import { ROW_HOUSES, houseGeometry } from "../houses.js";

const house = (id) => {
  const b = ROW_HOUSES.find((h) => h.id === id);
  const g = houseGeometry(b);
  return {
    door: [g.doorX, g.fz - 0.9],
    inside: [(g.inner.x0 + g.inner.x1) / 2, g.inner.z0 + 1.2],
    table: [(g.inner.x0 + g.inner.x1) / 2, g.inner.z1 - 2.6],
    tableYaw: 0, // the chair faces the table (+z, towards the back wall)
    insideYaw: 0,
  };
};

export const PLACES = {
  home: { at: [-6, -5.4] },
  homeDoor: { at: [-6, -1.2] },
  stop: { at: [5.0, 1.9], yaw: Math.PI }, // on the platform in front of the shelter
  stopBench: { at: [5.3, 0.6], yaw: Math.PI, sit: true },
  postbox: { at: [-1.2, 1.7], yaw: -Math.PI / 2 },
  lampW8: { at: [-8.0, 3.0] },
  cafeCounter: { at: [14.3, -9.2], yaw: Math.PI / 2 },
  cafeNorth: { at: [15.4, -5.0], yaw: Math.PI / 2, sit: true },
  cafeSouth: { at: [15.4, -11.0], yaw: Math.PI / 2, sit: true },
  cafeSouth2: { at: [17.8, -11.0], yaw: -Math.PI / 2, sit: true },
  board: { at: [4.5, -2.9], yaw: Math.PI },
  sculpture: { at: [11.5, -6.4], yaw: Math.PI },
  pondEastBench: { at: [-13.85, -11.5], yaw: -Math.PI / 2, sit: true },
  pondSouthBench: { at: [-18.2, -7.2], yaw: Math.PI, sit: true },
  pondShoreEast: { at: [-14.4, -10.0], yaw: -Math.PI / 2 },
  easel: { at: [-16.2, -4.6], yaw: -2.4 },
  terrace: { at: [3.6, -21.3], yaw: Math.PI },
  terraceBench: { at: [-5.2, -24.0], yaw: 0, sit: true },
  terraceWest: { at: [-3.0, -22.0], yaw: 0.6 },
  plazaWest: { at: [6.0, -9.0] },
  parkNW: { at: [-23.0, -17.0], yaw: 0.4 },
  offmap: { at: [33.5, 5.0], hidden: true }, // where the bus takes people
  houseA: house("A"),
  houseB: house("B"),
  houseC: house("C"),
  houseD: house("D"),
  houseE: house("E"),
};

// Item catalogue: tags drive generic reactions (food → duck, owner → "that's mine!", ...).
export const ITEM_KINDS = {
  coffee: { name: { zh: "美式外带杯", en: "Takeaway Americano" }, tags: ["drink", "hot"], size: [0.09, 0.14, 0.09], mass: 0.3, pocket: false },
  croissant: { name: { zh: "羊角面包", en: "Croissant" }, tags: ["food", "duckFood"], size: [0.16, 0.06, 0.08], mass: 0.1, pocket: true },
  breadBag: { name: { zh: "面包袋", en: "Bread bag" }, tags: ["food", "duckFood"], size: [0.2, 0.12, 0.14], mass: 0.3, pocket: false },
  envelope: { name: { zh: "蓝信封", en: "Blue envelope" }, tags: ["paper", "letter"], size: [0.22, 0.01, 0.12], mass: 0.05, pocket: true },
  keys: { name: { zh: "一串钥匙", en: "Bunch of keys" }, tags: ["metal", "shiny", "lost"], size: [0.08, 0.02, 0.06], mass: 0.1, pocket: true },
  pencil: { name: { zh: "2B 铅笔", en: "2B pencil" }, tags: ["lost"], size: [0.18, 0.012, 0.012], mass: 0.02, pocket: true },
  beret: { name: { zh: "贝雷帽", en: "Beret" }, tags: ["hat", "light"], size: [0.26, 0.06, 0.26], mass: 0.08, pocket: false },
  crumbs: { name: { zh: "一撮面包屑", en: "Some crumbs" }, tags: ["duckFood", "crumbs"], size: [0.12, 0.01, 0.12], mass: 0.02, pocket: false },
  receipt: { name: { zh: "一张收据", en: "A receipt" }, tags: ["paper"], size: [0.12, 0.005, 0.08], mass: 0.01, pocket: true },
  waterBalloon: { name: { zh: "水气球", en: "Water balloon" }, tags: ["wet", "throwable"], size: [0.16, 0.16, 0.16], mass: 0.4, pocket: false, soft: true },
  crate: { name: { zh: "纸板箱", en: "Cardboard box" }, tags: ["box", "breakable"], size: [0.6, 0.6, 0.6], mass: 14, pocket: false },
  bigCrate: { name: { zh: "大纸板箱", en: "Big cardboard box" }, tags: ["box", "breakable"], size: [0.7, 0.7, 0.7], mass: 24, pocket: false },
  shard: { name: { zh: "一片纸板", en: "A piece of cardboard" }, tags: ["light", "piece"], size: [0.3, 0.03, 0.25], mass: 0.4, pocket: false },
  floatRing: { name: { zh: "游泳圈", en: "Swim ring" }, tags: ["light"], size: [0.6, 0.15, 0.6], mass: 0.3, pocket: false },
};

// Items present at 06:00 (others appear during the day through events).
export const START_ITEMS = [
  { id: "pencil", kind: "pencil", holder: "sculpture", owner: "exact" }, // stuck in a vane slot
  { id: "beret", kind: "beret", holder: "head:painter-lin", owner: "painter-lin" }, // worn
  { id: "breadBag", kind: "breadBag", holder: "bag:gloomy", owner: "gloomy" }, // in the briefcase
  { id: "envelope", kind: "envelope", holder: "bag:courier-zip", owner: "gloomy" }, // in the mail bag
  { id: "keys", kind: "keys", holder: "bag:courier-zip", owner: "courier-zip" }, // in a pocket
];

// Route 7: arrives :20, leaves :34, first stop 07:20, last 22:20. Drives in from the west over
// ten town-minutes and out to the east over ten.
export const BUS = { firstHour: 7, lastHour: 22, arrive: 20, depart: 34, approach: 10, z: 4.9, stopX: 5.5 };

// Baseline days. `at` is a town hour; each entry is a goal: go to a place and do something.
// activity: stand | sit | work | paint | read | sleep | ride (on the bus, hidden)
export const SCHEDULES = {
  "barista-milo": [
    { at: 6.0, place: "houseD.inside", activity: "stand" },
    { at: 6.6, place: "cafeCounter", activity: "work", event: "cafeOpen" },
    { at: 19.0, place: "houseD.table", activity: "sit", event: "cafeClose" },
    { at: 23.0, place: "houseD.table", activity: "sleep" },
  ],
  "courier-zip": [
    { at: 6.0, place: "houseB.inside", activity: "stand" },
    { at: 7.5, place: "postbox", activity: "work" },
    { at: 10.0, place: "lampW8", activity: "walk", event: "dropEnvelope" },
    { at: 10.6, place: "pondShoreEast", activity: "stand", event: "missingLetter" },
    { at: 11.3, place: "terrace", activity: "stand" },
    { at: 12.3, place: "cafeSouth", activity: "sit" },
    { at: 13.15, place: "houseC.door", activity: "work", event: "dropKeys" },
    { at: 15.4, place: "houseC.door", activity: "work", event: "timetableParcel" },
    { at: 16.2, place: "plazaWest", activity: "stand" },
    { at: 17.4, place: "postbox", activity: "work" },
    { at: 18.2, place: "board", activity: "stand" },
    { at: 19.3, place: "houseB.door", activity: "stand", event: "zipLockedOut" },
    { at: 20.0, place: "lampW8", activity: "search" },
    { at: 21.6, place: "stopBench", activity: "sleep", event: "zipSleepsAtStop" },
  ],
  "driver-song": [
    { at: 6.0, place: "offmap", activity: "drive" }, // on the bus all day; steps out at stops
  ],
  patrol: [
    { at: 6.0, place: "offmap", activity: "patrolHome" }, // at the post; comes out for trouble (trouble.js)
  ],
  exact: [
    { at: 6.0, place: "houseC.inside", activity: "stand" },
    { at: 7.6, place: "stop", activity: "stand" },
    { at: 8.1, place: "stop", activity: "ride" },
    { at: 17.2, place: "cafeSouth2", activity: "sit", event: "exactFindsKeys" },
    { at: 17.9, place: "board", activity: "work", event: "postKeyNotice" },
    { at: 18.4, place: "houseC.table", activity: "sit" },
    { at: 22.0, place: "houseC.table", activity: "sleep" },
  ],
  gloomy: [
    { at: 6.0, place: "houseA.inside", activity: "stand" },
    { at: 8.0, place: "pondEastBench", activity: "sit" },
    { at: 12.0, place: "pondShoreEast", activity: "feedDuck" },
    { at: 12.5, place: "pondEastBench", activity: "sit" },
    { at: 18.0, place: "houseA.table", activity: "sit" },
    { at: 23.5, place: "houseA.table", activity: "sleep" },
  ],
  "painter-lin": [
    { at: 6.0, place: "houseE.inside", activity: "stand" },
    { at: 7.5, place: "easel", activity: "paint" },
    { at: 16.5, place: "houseE.inside", activity: "stand" },
    { at: 16.75, place: "board", activity: "work", event: "postPainting" },
    { at: 17.5, place: "terraceWest", activity: "paint" },
    { at: 19.3, place: "houseE.table", activity: "sit" },
    { at: 23.5, place: "houseE.table", activity: "sleep" },
  ],
  // Background residents: simple routines (docs/town-day-script.md §8).
  cool: [
    { at: 6.0, place: "stop", activity: "stand" },
    { at: 12.0, place: "terrace", activity: "stand" },
    { at: 19.0, place: "homeDoor", activity: "stand" },
    { at: 20.0, place: "stop", activity: "ride" },
  ],
  sunny: [
    { at: 6.0, place: "plazaWest", activity: "stroll" },
    { at: 12.0, place: "sculpture", activity: "stand", event: "spinSculpture" },
    { at: 12.3, place: "plazaWest", activity: "stroll" },
    { at: 18.6, place: "stop", activity: "ride" },
  ],
  drama: [
    { at: 6.0, place: "terraceWest", activity: "stroll" },
    { at: 19.8, place: "stop", activity: "ride" },
  ],
  timid: [
    { at: 6.0, place: "homeDoor", activity: "stand" },
    { at: 13.0, place: "parkNW", activity: "stand" },
    { at: 17.9, place: "stop", activity: "ride" },
  ],
  "detective-holmes": [
    { at: 6.0, place: "sculpture", activity: "stand" },
    { at: 13.25, place: "cafeSouth2", activity: "stand", event: "glint" },
    { at: 13.4, place: "sculpture", activity: "stand" },
    { at: 20.9, place: "stop", activity: "ride" },
  ],
  "wizard-mira": [
    { at: 6.0, place: "parkNW", activity: "stand" },
    { at: 16.0, place: "pondShoreEast", activity: "stand", event: "spell" },
    { at: 16.3, place: "parkNW", activity: "stand" },
  ],
  "astro-nova": [
    { at: 6.0, place: "terrace", activity: "stand" },
    { at: 20.8, place: "terraceBench", activity: "sit" },
  ],
};

export function resolvePlace(name) {
  if (typeof name !== "string") return name; // already { at, yaw? }
  const [a, b] = name.split(".");
  const p = PLACES[a];
  if (!b) return p;
  return { at: p[b], yaw: p[`${b}Yaw`] ?? p.yaw };
}

// ---- reality rules (docs/world-modules.md §3.5) ----------------------------------------------------
export const REACH = 1.3; // m: take / give / push / switch — arm's length (horizontal, from your centre)
export const TALK_REACH = 2.4; // m: conversation distance
export const VEHICLE_REACH = 2.2; // m: get on a bike / take the cart handle (they are big: you reach for any part)
export const FACING_COS = 0.0; // roughly in front (±90°): the crosshair already chose the target
export const SPEECH_RANGE = 6; // m: a normal voice; each wall halves it
export const SHOUT_RANGE = 20; // m
export const SIGHT_RANGE = 22; // m
export const SIGHT_COS = 0.5; // ±60° field of view (≈120°)
export const CAFE_COUNTER = { at: [14.95, -9.2], half: [0.3, 0.7], top: 0.95, serve: [15.75, -9.2] };

// Residents made in /characters: background routines from their role's home zone.
export const CUSTOM_SPOTS = {
  plaza: [[8.6, -3.2], [14.2, -3.4], [17.5, -8.2], [7.5, -13.6], [13.8, -14.0]],
  street: [[-4.2, 1.1], [10.5, 1.1], [-11.5, 1.1], [15.5, 1.1], [-15.5, 1.1]],
  park: [[-22.2, -8.2], [-12.2, -8.0], [-22.2, -11.5], [-15.5, -16.0], [-20.5, -5.0]],
  terrace: [[5.4, -25.2], [-5.2, -21.5], [2.8, -25.6], [6.8, -23.5], [-1.2, -25.8]],
};
export function customSchedule(zone, index) {
  const spots = CUSTOM_SPOTS[zone] || CUSTOM_SPOTS.plaza;
  const at = spots[index % spots.length];
  return [
    { at: 6.0, place: { at }, activity: "stand" },
    { at: 11.5 + (index % 3) * 0.3, place: { at }, activity: "stroll" },
    { at: 17.5, place: { at }, activity: "stand" },
    { at: 19.6 + (index % 2) * 0.5, place: "stop", activity: "ride" },
  ];
}

// Keepsakes: one per chain, kept on your shelf across days (docs/town-life-design.md §8).
export const KEEPSAKES = {
  pass: { chain: "A", from: "driver-song", name: { zh: "宋师傅的月票", en: "Mr. Song's bus pass" }, use: { zh: "车停站时，在车门边「上车坐一圈」：一小时后回到站台", en: "When the bus is in, “ride a loop” at its door: back at the stop an hour later" } },
  postcard: { chain: "B", from: "gloomy", name: { zh: "海边寄来的明信片", en: "A postcard from the sea" }, use: { zh: "每天一开始，你就记得「蓝信封」这件事", en: "Every day starts with you remembering the blue envelope" } },
  brush: { chain: "C", from: "painter-lin", name: { zh: "小林的画笔", en: "Lin's brush" }, use: { zh: "对着墙按 B 涂鸦（被人看见会惹麻烦）", en: "Press B facing a wall to doodle (trouble if seen)" } },
  harmonica: { chain: "D", from: "courier-zip", name: { zh: "阿快的旧口琴", en: "Zip's old harmonica" }, use: { zh: "按 H 吹一段：附近的人会停下听，鸭子会游过来（半夜吹会吵醒人）", en: "Press H to play: people nearby stop to listen, the duck swims over (at night you'll wake people)" } },
};
export const WATER_TAP = { at: [-14.3, -15.4] };
