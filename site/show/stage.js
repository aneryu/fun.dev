// Turns (clip, look, aspect, time) into one frame for the renderer. The live player, the picking
// desk and the exporter all go through here, so they always show the same picture.

import { Drawing, makeCamera } from "./draw.js";
import lookTest from "./clips/room.js";
import busStop from "./clips/bus-stop.js";
import lineup from "./clips/lineup.js";
import shadow from "./clips/shadow.js";
import inertia from "./clips/inertia.js";
import howtoPicture from "./clips/howto-picture.js";
import icecream from "./clips/icecream.js";
import { KAPITAL } from "./kapital/index.js";

// `seat` is unfinished (it still fails the clipping audit), so it is not in the list yet.
export const CLIPS = [lookTest, busStop, lineup, shadow, inertia, howtoPicture, icecream, ...KAPITAL];

export const ASPECTS = {
  landscape: { width: 1920, height: 1080 },
  portrait: { width: 1080, height: 1920 },
};

export function getClip(id) {
  return CLIPS.find((c) => c.id === id) || CLIPS[0];
}

// `options` are the clip's own (for example which actor plays a casting scene).
export function buildFrame(clip, look, aspect, time, options = {}) {
  const size = ASPECTS[aspect] || ASPECTS.landscape;
  const camera = makeCamera({ ...clip.camera(aspect, time, options, size.width / size.height), aspect: size.width / size.height });
  const drawing = new Drawing(look, camera, time);
  clip.draw(drawing, time, options);
  const frame = drawing.frame();
  // Captions: a clip may paint flat graphics over its picture (see gfx.js drawOverlay).
  if (clip.overlay) frame.overlay = (ctx, width, height) => clip.overlay(ctx, width, height, time, options, drawing);
  return frame;
}
