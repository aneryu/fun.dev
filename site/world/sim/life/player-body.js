// Your own body in first person (docs/town-life-design.md §0.2): the same balance idea as the
// residents', expressed through the camera — a knock makes you stagger (a slide you can't walk
// against, the view lurches); a big one knocks you down (the view drops and rolls to the
// ground, you get up after a moment). Knocked down three times in a fight: dazed, stars, sit it out.
//
// state: ok | stagger | down | getUp   (the page renders the camera from this)

const STAGGER = 30; // N·s
const KNOCKDOWN = 110;
const DOWN_TIME = 1.2; // s
const GETUP_TIME = 0.9;

export function installPlayerBody(L) {
  const { sim } = L;
  const pb = L.player.body;

  // impulse: [x, z] in N·s (your mass ≈ 70 kg).
  L.hitPlayer = (impulse0, { from = null } = {}) => {
    // Blocking (arms up, braced) soaks most of it.
    const k = L.player.blocking ? 0.3 : 1;
    const impulse = [impulse0[0] * k, impulse0[1] * k];
    const mag = Math.hypot(impulse[0], impulse[1]);
    if (pb.state === "down" || pb.state === "getUp") return;
    pb.kick = [impulse[0] / 70 + pb.kick[0], impulse[1] / 70 + pb.kick[1]];
    pb.fromYaw = from ? Math.atan2(from.x - L.playerPos().x, from.z - L.playerPos().z) : null;
    if (mag >= KNOCKDOWN) {
      if (L.player.bike) L.dismount(true);
      pb.state = "down";
      pb.t = 0;
      pb.knocks += 1;
      L.player.seated = null;
      // Whatever was in your hands flies out.
      if (L.player.hand) {
        const it = L.items.get(L.player.hand);
        const p = L.playerPos();
        if (it) L.dropItem(it, [p.x, p.y + 1.0, p.z], [impulse[0] / 30, 1.5, impulse[1] / 30]);
      }
      L.events.push({ type: "knockedDown", by: from?.id || null });
      if (pb.knocks >= 3) {
        pb.dazedUntil = sim.tick + 60 * 6;
        pb.knocks = 0;
        L.events.push({ type: "dazed" });
      }
    } else if (mag >= STAGGER) {
      pb.state = "stagger";
      pb.t = 0;
    }
  };

  L.playerBodyStep = (dt) => {
    pb.t += dt;
    if (pb.state === "stagger" && pb.t > 0.5) pb.state = "ok";
    if (pb.state === "down" && pb.t > DOWN_TIME + (sim.tick < pb.dazedUntil ? 4.5 : 0)) {
      pb.state = "getUp";
      pb.t = 0;
    }
    if (pb.state === "getUp" && pb.t > GETUP_TIME) {
      pb.state = "ok";
      pb.t = 0;
    }
  };

  L.playerBodySnapshot = () => ({ state: pb.state, t: pb.t, dazed: sim.tick < pb.dazedUntil, fromYaw: pb.fromYaw ?? null });
}
