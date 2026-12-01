import { WebMMuxer } from "./webm-muxer.js";

const CODEC_CANDIDATES = [
  { webCodecs: "vp09.00.10.08", webm: "V_VP9", label: "VP9" },
  { webCodecs: "vp8", webm: "V_VP8", label: "VP8" },
];

export function isWebCodecsSupported() {
  return typeof VideoEncoder === "function" && typeof VideoFrame === "function";
}

async function pickSupportedCodec({ width, height, fps, bitrate }) {
  for (const candidate of CODEC_CANDIDATES) {
    const config = {
      codec: candidate.webCodecs,
      width,
      height,
      framerate: fps,
      bitrate,
      bitrateMode: "variable",
    };
    try {
      const support = await VideoEncoder.isConfigSupported(config);
      if (support.supported) {
        return { candidate, config: support.config || config };
      }
    } catch {
      // Try next codec candidate
    }
  }
  return null;
}

export async function exportWebM(runtime, { onProgress = () => {}, signal = null } = {}) {
  if (!isWebCodecsSupported()) {
    throw new Error("WebCodecs (VideoEncoder/VideoFrame) is unavailable in this browser. Use `npm run render` locally or capture a PNG frame.");
  }
  if (!runtime || !runtime.video || !runtime.config) {
    throw new Error("No video loaded to export.");
  }

  const { width, height, fps, totalFrames, duration } = runtime.config;
  const pixelsPerSec = width * height * fps;
  const bitrate = Math.min(20_000_000, Math.max(2_500_000, Math.round(pixelsPerSec * 0.25)));

  const picked = await pickSupportedCodec({ width, height, fps, bitrate });
  if (!picked) {
    throw new Error("No supported VP9/VP8 WebCodecs encoder configuration was found.");
  }

  const muxer = new WebMMuxer({
    width,
    height,
    fps,
    codec: picked.candidate.webm,
  });

  let encodeError = null;
  const encoder = new VideoEncoder({
    output(chunk) {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      muxer.addVideoChunk(data, chunk.timestamp, chunk.type === "key");
    },
    error(err) {
      encodeError = err;
    },
  });

  encoder.configure(picked.config);

  const keyFrameInterval = Math.max(1, Math.round(fps * 2));
  const frameDurationUs = Math.round(1_000_000 / fps);

  try {
    for (let frame = 0; frame < totalFrames; frame++) {
      if (signal?.aborted) {
        throw new DOMException("Export cancelled", "AbortError");
      }
      if (encodeError) throw encodeError;

      // Throttle encoder queue to avoid memory spikes on high-res videos.
      while (encoder.encodeQueueSize > 6) {
        await new Promise((r) => setTimeout(r, 8));
        if (encodeError) throw encodeError;
      }

      await runtime.renderFrame(frame, { present: true, waitGpu: true });
      const rgba = await runtime.readFrameRGBA();
      const timestampUs = Math.round((frame * 1_000_000) / fps);

      const videoFrame = new VideoFrame(rgba, {
        format: "RGBA",
        codedWidth: width,
        codedHeight: height,
        timestamp: timestampUs,
        duration: frameDurationUs,
      });

      try {
        encoder.encode(videoFrame, { keyFrame: frame % keyFrameInterval === 0 });
      } finally {
        videoFrame.close();
      }

      onProgress({
        frame: frame + 1,
        totalFrames,
        percent: Math.round(((frame + 1) / totalFrames) * 100),
      });
    }

    await encoder.flush();
    if (encodeError) throw encodeError;

    const webmBytes = muxer.finalize();
    const blob = new Blob([webmBytes], { type: "video/webm" });
    return {
      blob,
      bytes: webmBytes.byteLength,
      codec: picked.candidate.label,
      frames: totalFrames,
      duration,
      filename: `${runtime.video.id}-${width}x${height}-${fps}fps.webm`,
    };
  } finally {
    if (encoder.state !== "closed") {
      encoder.close();
    }
  }
}
