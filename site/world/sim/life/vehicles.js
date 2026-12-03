// Bikes and the handcart (docs/town-life-design.md §0.7). Bikes are Jolt motorcycle-controller
// vehicles: W pedals (Shift harder), S brakes, A/D steer; they lean into turns. Hit something
// hard and you go over the handlebars (your balance: knocked down); ride into someone and they
// take the blow. Get off and it stands on its kickstand; crash it and it falls over.
//
// The handcart: grab the handle and push; boxes (or a person) in it ride along.

import { VEHICLE_REACH } from "../town.js";
import { POND, inPond } from "../water.js";

export const BIKES = [
  // On the pavements (not the road: Route 7 would sweep them away).
  { id: "bike-1", at: [-4.2, 1.0], yaw: 0, color: "orange" }, // yours: outside your door, facing the road
  { id: "bike-2", at: [-3.7, 11.7], yaw: Math.PI / 2, color: "blue" }, // between houses B and C (not at a door)
];
export const CARTS = [{ id: "cart-1", at: [3.5, -6.0], yaw: Math.PI / 2 }]; // by the plaza steps, near the café boxes

const CRASH_SPEED = 4.0; // m/s lost in one tick that throws you off
const TIP = 1.0; // rad of roll at which you can't keep it up
const LOOK_STEER = 1.4; // steer per radian between where you look and where the bike points
const WADE_TOO_DEEP = 0.71 - 0.3; // bike centre height when the wheels are 30 cm under
const CART_HOLD = 1.5; // m from you to the cart's centre while you push (its handle is at your hands)

export function installVehicles(L) {
  const { sim, physics } = L;
  for (const b of BIKES) {
    physics.addBike(b.id, [b.at[0], 0.71, b.at[1]], b.yaw);
    physics.vehicleInput(b.id, 0, 0, 0, 1); // parked: kickstand down (upright), brake on
  }
  for (const c of CARTS) physics.addCart(c.id, [c.at[0], 0.01, c.at[1]], c.yaw);
  L.player.bike = null; // { id, lastSpeed }
  // Things residents walk round (refreshed at think rate): parked bikes and carts.
  L.obstacles = [];
  L.vehiclesThink = () => {
    L.obstacles = physics.vehicleIds().map((id) => {
      const s = physics.vehicleState(id);
      return { x: s.pos[0], z: s.pos[2], r: id.startsWith("cart") ? 0.75 : 0.6 };
    });
    // Boxes on the ground, too (nobody walks a box along the pavement with their shins).
    for (const it of L.items.values()) {
      if (it.holder !== null || !it.tags.includes("breakable")) continue;
      const q = physics.bodyPosition(it.id);
      if (q && q[1] < 1.2) L.obstacles.push({ x: q[0], z: q[2], r: it.kind === "bigCrate" ? 0.5 : 0.4 });
    }
  };
  L.player.cart = null; // id
  const hitCooldown = new Map();

  const yawOf = (q) => {
    // Forward (+z) rotated by q, flattened.
    const [x, y, z, w] = q;
    const fx = 2 * (x * z + w * y);
    const fz = 1 - 2 * (x * x + y * y);
    return Math.atan2(fx, fz);
  };
  const rollOf = (q) => {
    const [x, y, z, w] = q;
    const ux = 2 * (x * y - w * z);
    const uy = 1 - 2 * (x * x + z * z);
    const uz = 2 * (y * z + w * x);
    // Sideways tilt relative to the bike's own right axis.
    const yaw = yawOf(q);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    return Math.atan2(ux * rx + uz * rz, uy);
  };

  // The nearest bike or cart within reach (for the action bar and E).
  // (`id`: that one, if it's in reach; otherwise the nearest of `kind`.)
  L.nearVehicle = (kind = null, id = null) => {
    const p = L.playerPos();
    let best = null;
    for (const vid of physics.vehicleIds()) {
      const k = vid.startsWith("cart") ? "cart" : "bike";
      if ((kind && k !== kind) || (id && vid !== id)) continue;
      const s = physics.vehicleState(vid);
      const d = Math.hypot(s.pos[0] - p.x, s.pos[2] - p.z);
      if (d < VEHICLE_REACH + 0.1 && (!best || d < best.d)) best = { id: vid, d, kind: k };
    }
    return best;
  };

  L.mountBike = (id) => {
    if (L.player.bike) return L.dismount();
    if (L.player.hand) return L.fail("handsFull");
    if (L.player.cart) L.grabCart();
    const v = L.nearVehicle("bike", id);
    if (!v) return L.fail("tooFar");
    L.standUp?.(); // off the bench first
    L.player.bike = { id: v.id, lastSpeed: 0 };
    physics.vehicleRidden(v.id, true);
  };

  L.dismount = (thrown = false) => {
    const r = L.player.bike;
    if (!r) return;
    L.player.bike = null;
    // Stepping off: it stays up on its stand. Thrown off: it goes over.
    physics.vehicleInput(r.id, 0, 0, 0, 1);
    if (thrown) physics.vehicleRidden(r.id, false);
    const s = physics.vehicleState(r.id);
    const yaw = yawOf(s.quat);
    // Step off to the left of it (or land where the crash put you).
    const side = thrown ? 0 : 0.7;
    physics.teleportPlayer(s.pos[0] - Math.cos(yaw) * side, Math.max(0.05, s.pos[1] - 0.6), s.pos[2] + Math.sin(yaw) * side);
  };

  L.grabCart = (id = null) => {
    if (L.player.cart) {
      physics.cartBrake(L.player.cart, true);
      L.player.cart = null;
      return;
    }
    if (L.player.hand) return L.fail("handsFull");
    const v = L.nearVehicle("cart", id);
    if (!v) return L.fail("tooFar");
    L.standUp?.();
    // You step round to the handle (wherever you grabbed it from), facing the way it points.
    const s = physics.vehicleState(v.id);
    const yaw = yawOf(s.quat);
    physics.teleportPlayer(s.pos[0] - Math.sin(yaw) * CART_HOLD, Math.max(0.05, L.playerPos().y), s.pos[2] - Math.cos(yaw) * CART_HOLD);
    L.player.cart = v.id;
    L.player.cartSnag = 0;
    L.player.face = { yaw, pitch: -0.38, tick: sim.tick }; // the page turns your view to match
    physics.cartBrake(v.id, false);
  };

  L.vehiclesStep = (dt) => {
    // Pushing the cart: it goes where you go, a step ahead of you, facing your way.
    if (L.player.cart) {
      const p = L.playerPos();
      const s = physics.vehicleState(L.player.cart);
      const yaw = sim.input.yaw;
      const tx = p.x + Math.sin(yaw) * CART_HOLD;
      const tz = p.z + Math.cos(yaw) * CART_HOLD;
      const dx = tx - s.pos[0];
      const dz = tz - s.pos[2];
      // Snagged (stuck on something while you walk on) for a moment: you let go.
      L.player.cartSnag = Math.hypot(dx, dz) > 1.6 ? (L.player.cartSnag || 0) + 1 : 0;
      if (L.player.cartSnag > 40) {
        physics.cartBrake(L.player.cart, true);
        L.player.cart = null;
        L.fail("lostGrip");
      } else {
        // Keep pace with you (your own velocity) and close any gap.
        const ps = physics.playerState();
        physics.vehicleDrive(L.player.cart, [(ps.vx || 0) + dx * 8, 0, (ps.vz || 0) + dz * 8], yaw);
        // Pushed into someone's shins: they stumble out of the way (and tell you about it).
        const cs = Math.hypot(s.vel[0], s.vel[2]);
        if (cs > 0.6) {
          const fx = s.pos[0] + Math.sin(yaw) * 0.8;
          const fz = s.pos[2] + Math.cos(yaw) * 0.8;
          for (const a of L.agents.values()) {
            if (a.mode === "hidden" || Math.hypot(a.x - fx, a.z - fz) > 0.6 || (hitCooldown.get(a.id) || 0) > sim.tick) continue;
            hitCooldown.set(a.id, sim.tick + 60);
            L.bodyImpulse(a, [s.vel[0] * 30 + Math.sin(yaw) * 20, 10, s.vel[2] * 30 + Math.cos(yaw) * 20], "pelvis");
            L.say(a.id, "pushed");
          }
        }
      }
    }

    const r = L.player.bike;
    if (!r) return;
    const inp = sim.input;
    const pedal = inp.frozen ? 0 : Math.max(0, inp.forward) * (inp.sprint ? 1 : 0.7);
    const brake = inp.frozen ? 0 : Math.max(0, -inp.forward);
    const s = physics.vehicleState(r.id);
    const speed = Math.hypot(s.vel[0], s.vel[2]);
    const yaw = yawOf(s.quat);
    // A/D steer directly; otherwise the bike heads where you're looking — look behind you and it
    // swings round (full lock) until it faces that way.
    let steer = inp.right;
    if (Math.abs(steer) < 0.1) {
      const off = Math.atan2(Math.sin(inp.yaw - yaw), Math.cos(inp.yaw - yaw));
      steer = Math.max(-1, Math.min(1, -off * LOOK_STEER));
    }
    if (inp.frozen) steer = 0;
    if (brake > 0 && speed < 0.6) {
      // Stopped and still holding S: shuffle it backwards with your feet (off a kerb, out of a
      // corner), turning a little the way you steer.
      physics.vehicleInput(r.id, 0, steer, 0, 0);
      physics.vehicleDrive(r.id, [-Math.sin(yaw) * 1.2, 0, -Math.cos(yaw) * 1.2], yaw + steer * 0.35, 2);
    } else physics.vehicleInput(r.id, pedal, steer, pedal === 0 && brake === 0 ? 0.12 : brake, 0); // coasting: rolling resistance
    // Pedalling against something that won't give: tell them how to get out.
    r.pushing = pedal > 0 && speed < 0.25 ? (r.pushing || 0) + 1 : 0;
    if (r.pushing === 90) L.fail("bikeStuck");

    // Ran into someone: they take the blow (and a hard one throws you too).
    if (speed > 2) {
      const fx = s.pos[0] + Math.sin(yaw) * 0.75;
      const fz = s.pos[2] + Math.cos(yaw) * 0.75;
      for (const a of L.agents.values()) {
        if (a.mode === "hidden" || Math.hypot(a.x - fx, a.z - fz) > 0.55) continue;
        if ((hitCooldown.get(a.id) || 0) > sim.tick) continue;
        hitCooldown.set(a.id, sim.tick + 60);
        L.bodyImpulse(a, [s.vel[0] * 35, 30, s.vel[2] * 35], "pelvis");
        L.onShoved(a, { hard: speed > 3 });
        L.events.push({ type: "impact", hard: speed > 3 });
        if (speed > CRASH_SPEED) r.lastSpeed = 99; // over the bars, below
      }
    }
    // Into the deep part of the pond: wheels bog down, over you go (with a splash).
    if (inPond(s.pos[0], s.pos[2]) && s.pos[1] < WADE_TOO_DEEP) {
      L.dismount(true);
      L.events.push({ type: "splash", at: [s.pos[0], POND.surface + 0.1, s.pos[2]] });
      L.hitPlayer([Math.sin(yaw) * 60, Math.cos(yaw) * 60], { from: null });
      L.fail("bikeInPond");
      return;
    }
    // Crash: a sudden stop, or it went over.
    const roll = rollOf(s.quat);
    if (r.lastSpeed - speed > CRASH_SPEED || Math.abs(roll) > TIP) {
      const v = r.lastSpeed > 50 ? speed : r.lastSpeed;
      L.dismount(true);
      L.hitPlayer([Math.sin(yaw) * (60 + v * 20), Math.cos(yaw) * (60 + v * 20)], { from: null });
      L.events.push({ type: "crash", at: s.pos });
      return;
    }
    r.lastSpeed = speed;
  };

  // After the physics step: you sit on the saddle (the character is carried, not walked).
  L.afterPhysics = () => {
    const r = L.player.bike;
    if (!r) return;
    const s = physics.vehicleState(r.id);
    const yaw = yawOf(s.quat);
    physics.teleportPlayer(s.pos[0] - Math.sin(yaw) * 0.15, s.pos[1] - 0.55, s.pos[2] - Math.cos(yaw) * 0.15);
  };

  L.vehiclesThink();

  L.vehiclesSnapshot = () =>
    physics.vehicleIds().map((id) => {
      const s = physics.vehicleState(id);
      const round = (a) => a.map((x) => Math.round(x * 1000) / 1000);
      return {
        id,
        kind: id.startsWith("cart") ? "cart" : "bike",
        color: BIKES.find((b) => b.id === id)?.color || "terracotta",
        pos: round(s.pos),
        quat: round(s.quat),
        wheels: s.wheels.map(round),
        speed: Math.round(Math.hypot(s.vel[0], s.vel[2]) * 100) / 100,
      };
    });
}
