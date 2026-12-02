// Headless export page: renders one frame of a clip at a time and posts the raw RGBA to the
// local render script (scripts/show-render.mjs).

import { FrameGrabber, LineRenderer, requestDevice } from "/show/gfx.js";
import { ASPECTS, buildFrame, getClip } from "/show/stage.js";
import { getLook } from "/show/looks.js";

const params = new URLSearchParams(location.search);
const clip = getClip(params.get("clip"));
const look = getLook(params.get("look"));
const aspect = params.get("aspect") === "portrait" ? "portrait" : "landscape";
const resolution = Number(params.get("scale")) || 1;
const options = {};
for (const key of ["actor", "body", "duo", "lang"]) if (params.get(key)) options[key] = params.get(key);
// Even sizes, as H.264 needs.
const width = Math.round((ASPECTS[aspect].width * resolution) / 2) * 2;
const height = Math.round((ASPECTS[aspect].height * resolution) / 2) * 2;

const device = await requestDevice();
if (!device) {
  document.body.dataset.ready = "no-webgpu";
} else {
  const grabber = new FrameGrabber(device, width, height);
  const renderer = new LineRenderer(device, grabber.format);
  window.__show = {
    meta: { clip: clip.id, look: look.id, actor: options.actor || null, body: options.body || null, duo: options.duo || null, lang: options.lang || null, aspect, width, height, fps: clip.fps, duration: clip.duration, totalFrames: Math.round(clip.duration * clip.fps) },
    async postFrameAt(time) {
      renderer.render(grabber.view, width, height, buildFrame(clip, look, aspect, time, options));
      const pixels = await grabber.read();
      const res = await fetch("/__frame", { method: "POST", body: pixels });
      if (!res.ok) throw new Error(`frame sink answered ${res.status}`);
      return pixels.length;
    },
  };
  document.body.dataset.ready = "true";
}
