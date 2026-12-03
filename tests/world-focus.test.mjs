// What E acts on: the reticle pick (client/focus.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { pickFocus } from "../site/world/client/focus.js";
import { createView } from "../site/world/client/view.js";

test("focus: the best-centred thing under the reticle wins, even with someone standing beside it", () => {
  // Looking down at an envelope on the ground; the courier who dropped it stands right next to it.
  const v = createView({ x: 0, y: 0, z: -0.9, yaw: 0, pitch: -1.0 });
  const envelope = { id: "item-envelope", kind: "item", pos: [0, 0, 0], radius: 2.6, size: 0.22 };
  const courier = { id: "agent-zip", kind: "agent", pos: [0.35, 1.1, -0.2], radius: 3, size: 0.45 };
  assert.equal(pickFocus(v, [courier, envelope], 0.62)?.id, "item-envelope");
});

test("focus: a prompt only shows where the simulation will let you do it", () => {
  const door = { id: "home-door", kind: "door", pos: [0, 1.25, 2.2], radius: 2.8, reach: 1.85 };
  const far = createView({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });
  assert.equal(pickFocus(far, [door], 0.62), null, "2.2 m away: no prompt");
  const near = createView({ x: 0, y: 0, z: 0.6, yaw: 0, pitch: 0 });
  assert.equal(pickFocus(near, [door], 0.62)?.id, "home-door");
  // From inside only (light switches).
  const sw = { id: "switch", kind: "act", pos: [0, 1.3, 1.0], radius: 2.2, from: { x0: -1, x1: 1, z0: 0.5, z1: 3 } };
  assert.equal(pickFocus(near, [sw], 0.62)?.id, "switch");
  assert.equal(pickFocus(far, [sw], 0.62), null);
});

test("focus: what you had stays picked unless something is clearly better centred", () => {
  const v = createView({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });
  const eye = v.eyeY();
  const a = { id: "a", kind: "item", pos: [0.12, eye, 2], radius: 3, size: 0.3 };
  const b = { id: "b", kind: "item", pos: [-0.1, eye, 2], radius: 3, size: 0.3 };
  assert.equal(pickFocus(v, [a, b], 0.62)?.id, "b");
  assert.equal(pickFocus(v, [a, b], 0.62, a)?.id, "a", "no flicker to a neighbour that's barely better");
});
