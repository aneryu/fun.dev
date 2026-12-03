// Your hands (and a foot) in first person: they move the moment you act (instant feedback),
// hold what you carry, shove with both palms, swing a leg up for a kick. Drawn in camera space
// with the same ink + flat colour as everything else.

import { PALETTE, tint } from "../palette.js";

const SKIN = [0.98, 0.86, 0.72];
const ease = (t) => 1 - (1 - t) * (1 - t);
const pulse = (t) => (t <= 0 || t >= 1 ? 0 : Math.sin(t * Math.PI)); // out and back

export function createHands() {
  const anim = { reach: -1, push: -1, kick: -1, throw: -1, wave: -1 };
  return {
    // Start a gesture (seconds since the page loaded: performance.now() / 1000).
    play(kind, now) {
      anim[kind] = now;
    },
    draw(d, cam, { now, holding = null, seated = false, sleeve = PALETTE.blue, charge = 0, down = false, blocking = false }) {
      if (down) return;
      const at = (r, u, f) => cam.eye.map((v, i) => v + cam.right[i] * r + cam.up[i] * u + cam.forward[i] * f);
      const phase = (k, dur) => (anim[k] < 0 ? 0 : pulse((now - anim[k]) / dur));
      const reach = phase("reach", 0.35);
      const push = phase("push", 0.4);
      const throwK = phase("throw", 0.35);
      const kick = phase("kick", 0.45);
      const armColor = tint(sleeve, 0.85, d.look.paper);
      const arm = (side, hand) => {
        const shoulder = at(side * 0.22, -0.32, -0.05);
        const elbow = [(shoulder[0] + hand[0]) / 2 - cam.up[0] * 0.08, (shoulder[1] + hand[1]) / 2 - cam.up[1] * 0.08, (shoulder[2] + hand[2]) / 2 - cam.up[2] * 0.08];
        d.tube(shoulder, 0.045, elbow, 0.04, { fill: armColor }, { width: 0.9 });
        d.tube(elbow, 0.04, hand, 0.035, { fill: armColor }, { width: 0.9 });
        d.ball(hand, 0.045, { fill: SKIN }, { width: 0.8 });
      };
      // Right hand: resting low (just in view) → reaching forward / holding / winding up a throw.
      const hold = holding ? 1 : 0;
      const wind = charge > 0 ? Math.min(1, charge) : 0;
      const rf = 0.42 + reach * 0.3 + push * 0.28 + hold * 0.08 - wind * 0.3 + throwK * 0.35;
      const ru = (holding || wind || reach > 0.02 || push > 0.02 || throwK > 0.02 ? -0.3 : -0.5) + reach * 0.12 + push * 0.1 + hold * 0.06 + wind * 0.24 + throwK * 0.1;
      const rr = 0.2 - reach * 0.08 - push * 0.06 + wind * 0.14;
      let rightHand = at(rr, ru, rf);
      // Holding something real: the hands are on it.
      const spread = holding?.spread ?? 0.13;
      if (holding?.at) rightHand = [holding.at[0] + cam.right[0] * spread, holding.at[1] + cam.right[1] * spread, holding.at[2] + cam.right[2] * spread];
      // Blocking: both forearms up in front of your face.
      if (blocking) {
        arm(1, at(0.12, -0.02, 0.32));
        arm(-1, at(-0.12, -0.02, 0.32));
        return rightHand;
      }
      // Left hand joins for a shove, or to hold something big.
      const both = push > 0.02 || (holding && holding.big);
      if (!seated || holding) arm(1, rightHand);
      if (both) arm(-1, holding?.at ? [holding.at[0] - cam.right[0] * spread, holding.at[1] - cam.right[1] * spread, holding.at[2] - cam.right[2] * spread] : at(-rr, ru, rf));
      // A foot swinging up into view for a kick.
      if (kick > 0.02) {
        const hip = at(0.08, -1.2, 0.1);
        const footAt = at(0.06, -0.55 + kick * 0.25, 0.25 + ease(kick) * 0.55);
        d.tube(hip, 0.07, footAt, 0.06, { fill: tint(PALETTE.ink, 0.35, d.look.paper) }, { width: 1 });
        d.box({ at: [footAt[0], footAt[1] - 0.05, footAt[2]], size: [0.12, 0.08, 0.22], fill: PALETTE.orange }, { width: 0.8 });
      }
      return rightHand;
    },
  };
}
