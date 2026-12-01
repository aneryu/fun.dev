import test from "node:test";
import assert from "node:assert/strict";
import { WebMMuxer } from "../site/video/webm-muxer.js";

function indexOfBytes(haystack, needle) {
  outer: for (let i = 0; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

test("WebMMuxer writes valid EBML header, webm doctype, codec id, and clusters", () => {
  const muxer = new WebMMuxer({ width: 640, height: 360, fps: 30, codec: "V_VP9" });
  muxer.addVideoChunk(new Uint8Array([1, 2, 3, 4]), 0, true);
  muxer.addVideoChunk(new Uint8Array([5, 6, 7]), 33_333, false);
  muxer.addVideoChunk(new Uint8Array([8, 9, 10, 11]), 2_000_000, true);

  const out = muxer.finalize();
  assert.ok(out instanceof Uint8Array);
  assert.ok(out.byteLength > 100);

  // EBML Header magic 0x1A 0x45 0xDF 0xA3
  assert.deepEqual(Array.from(out.subarray(0, 4)), [0x1a, 0x45, 0xdf, 0xa3]);

  // Contains ASCII "webm" and "V_VP9"
  const webmBytes = new TextEncoder().encode("webm");
  const codecBytes = new TextEncoder().encode("V_VP9");
  assert.ok(indexOfBytes(out, webmBytes) > 0, "Expected 'webm' DocType");
  assert.ok(indexOfBytes(out, codecBytes) > 0, "Expected 'V_VP9' CodecID");

  // Segment ID 0x18 0x53 0x80 0x67 and at least 2 Clusters (0x1F 0x43 0xB6 0x75) because 2 keyframes
  const segPos = indexOfBytes(out, [0x18, 0x53, 0x80, 0x67]);
  assert.ok(segPos > 0, "Expected Matroska Segment");

  let clusterCount = 0;
  let searchOffset = segPos;
  while (searchOffset < out.length) {
    const idx = indexOfBytes(out.subarray(searchOffset), [0x1f, 0x43, 0xb6, 0x75]);
    if (idx === -1) break;
    clusterCount++;
    searchOffset += idx + 4;
  }
  assert.equal(clusterCount, 2, "Expected 2 clusters for 2 keyframes");
});

test("WebMMuxer starts a new cluster when relative timestamp exceeds 30s", () => {
  const muxer = new WebMMuxer({ width: 320, height: 180, fps: 30, codec: "V_VP8" });
  muxer.addVideoChunk(new Uint8Array([0xaa]), 0, true);
  muxer.addVideoChunk(new Uint8Array([0xbb]), 35_000_000, false); // 35s > 30s limit

  const out = muxer.finalize();
  let clusterCount = 0;
  let pos = 0;
  while (pos < out.length) {
    const idx = indexOfBytes(out.subarray(pos), [0x1f, 0x43, 0xb6, 0x75]);
    if (idx === -1) break;
    clusterCount++;
    pos += idx + 4;
  }
  assert.equal(clusterCount, 2);
});
