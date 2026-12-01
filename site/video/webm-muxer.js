// Minimal zero-dependency EBML / WebM muxer for WebCodecs VideoEncoder chunks.
// Produces spec-compliant WebM (V_VP9 or V_VP8) with exact element sizes.

const textEncoder = new TextEncoder();

function encodeVintLength(value) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`Invalid EBML element length: ${value}`);
  }
  // Find minimum byte width (1..8) where value < 2^(7*width) - 1 (all-1s is reserved for unknown size).
  let width = 1;
  while (width < 8) {
    const maxVal = Math.pow(2, 7 * width) - 2;
    if (value <= maxVal) break;
    width++;
  }
  const out = new Uint8Array(width);
  let remaining = value;
  for (let i = width - 1; i >= 0; i--) {
    out[i] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }
  out[0] |= 1 << (8 - width);
  return out;
}

function encodeUint(value) {
  const v = Math.max(0, Math.floor(value));
  if (v === 0) return new Uint8Array([0]);
  const bytes = [];
  let remaining = v;
  while (remaining > 0) {
    bytes.unshift(remaining & 0xff);
    remaining = Math.floor(remaining / 256);
  }
  return new Uint8Array(bytes);
}

function encodeFloat64(value) {
  const buf = new ArrayBuffer(8);
  new DataView(buf).setFloat64(0, value, false);
  return new Uint8Array(buf);
}

function concatBytes(parts) {
  let total = 0;
  for (const p of parts) total += p.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.byteLength;
  }
  return out;
}

function ebmlElement(idBytes, data) {
  const payload = Array.isArray(data) ? concatBytes(data) : data;
  return concatBytes([new Uint8Array(idBytes), encodeVintLength(payload.byteLength), payload]);
}

function ebmlUint(idBytes, value) {
  return ebmlElement(idBytes, encodeUint(value));
}

function ebmlString(idBytes, text) {
  return ebmlElement(idBytes, textEncoder.encode(text));
}

function ebmlFloat64(idBytes, value) {
  return ebmlElement(idBytes, encodeFloat64(value));
}

function makeSimpleBlock(trackNumber, relativeTimestampMs, isKeyFrame, chunkBytes) {
  if (trackNumber < 1 || trackNumber > 126) {
    throw new RangeError(`Unsupported track number: ${trackNumber}`);
  }
  const header = new Uint8Array(4);
  header[0] = 0x80 | trackNumber; // 1-byte VINT track number
  header[1] = (relativeTimestampMs >> 8) & 0xff;
  header[2] = relativeTimestampMs & 0xff;
  header[3] = isKeyFrame ? 0x80 : 0x00;
  return ebmlElement([0xa3], [header, chunkBytes]);
}

export class WebMMuxer {
  constructor({ width, height, fps = 30, codec = "V_VP9", writingApp = "fun.dev WebGPU Studio" }) {
    if (!width || !height) {
      throw new Error("WebMMuxer requires positive width and height.");
    }
    this.width = Math.round(width);
    this.height = Math.round(height);
    this.fps = Math.max(1, Number(fps) || 30);
    this.codec = codec;
    this.writingApp = writingApp;
    this.clusters = [];
    this.currentCluster = null;
    this.lastTimestampMs = 0;
    this.frameCount = 0;
  }

  /**
   * Add a video chunk.
   * @param {Uint8Array} bytes Raw encoded frame payload
   * @param {number} timestampUs Presentation timestamp in microseconds
   * @param {boolean} isKeyFrame Whether this chunk is a keyframe
   */
  addVideoChunk(bytes, timestampUs, isKeyFrame = false) {
    const payload = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const timestampMs = Math.max(0, Math.round(timestampUs / 1000));

    const mustStartCluster =
      !this.currentCluster ||
      isKeyFrame ||
      timestampMs - this.currentCluster.timestampMs > 30000 ||
      timestampMs < this.currentCluster.timestampMs;

    if (mustStartCluster) {
      this.currentCluster = {
        timestampMs,
        blocks: [],
      };
      this.clusters.push(this.currentCluster);
    }

    const relMs = timestampMs - this.currentCluster.timestampMs;
    this.currentCluster.blocks.push(makeSimpleBlock(1, relMs, Boolean(isKeyFrame), payload));
    if (timestampMs > this.lastTimestampMs) {
      this.lastTimestampMs = timestampMs;
    }
    this.frameCount++;
  }

  finalize() {
    const frameDurationMs = 1000 / this.fps;
    const totalDurationMs = Math.max(frameDurationMs, this.lastTimestampMs + frameDurationMs);

    const ebmlHeader = ebmlElement([0x1a, 0x45, 0xdf, 0xa3], [
      ebmlUint([0x42, 0x86], 1), // EBMLVersion
      ebmlUint([0x42, 0xf7], 1), // EBMLReadVersion
      ebmlUint([0x42, 0xf2], 4), // EBMLMaxIDLength
      ebmlUint([0x42, 0xf3], 8), // EBMLMaxSizeLength
      ebmlString([0x42, 0x82], "webm"), // DocType
      ebmlUint([0x42, 0x87], 2), // DocTypeVersion
      ebmlUint([0x42, 0x85], 2), // DocTypeReadVersion
    ]);

    const info = ebmlElement([0x15, 0x49, 0xa9, 0x66], [
      ebmlUint([0x2a, 0xd7, 0xb1], 1_000_000), // TimecodeScale = 1 ms
      ebmlString([0x4d, 0x80], "fun.dev"), // MuxingApp
      ebmlString([0x57, 0x41], this.writingApp), // WritingApp
      ebmlFloat64([0x44, 0x89], totalDurationMs), // Duration (in TimecodeScale ticks)
    ]);

    const videoTrack = ebmlElement([0xe0], [
      ebmlUint([0xb0], this.width), // PixelWidth
      ebmlUint([0xba], this.height), // PixelHeight
    ]);

    const trackEntry = ebmlElement([0xae], [
      ebmlUint([0xd7], 1), // TrackNumber
      ebmlUint([0x73, 0xc5], 1), // TrackUID
      ebmlUint([0x83], 1), // TrackType = video
      ebmlString([0x86], this.codec), // CodecID
      ebmlUint([0x23, 0xe3, 0x83], Math.round(1e9 / this.fps)), // DefaultDuration (ns)
      videoTrack,
    ]);

    const tracks = ebmlElement([0x16, 0x54, 0xae, 0x6b], [trackEntry]);

    const clusterElements = this.clusters.map((cluster) =>
      ebmlElement([0x1f, 0x43, 0xb6, 0x75], [
        ebmlUint([0xe7], cluster.timestampMs), // Cluster Timestamp
        ...cluster.blocks,
      ])
    );

    const segment = ebmlElement([0x18, 0x53, 0x80, 0x67], [info, tracks, ...clusterElements]);
    return concatBytes([ebmlHeader, segment]);
  }
}
