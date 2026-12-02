// The pond duck: circles the pond; goes for food only if it can see it (no walls between, within
// 8 m) and it lies in the park; waddles ashore, eats it, waddles back; startles at loud noises;
// poses for Lin when fed on her bank (chain C, see story.js).

const POND = { x0: -21.0, x1: -15.0, z0: -14.0, z1: -9.0 };
const PARK = { x0: -25.5, x1: -11.2, z0: -20.0, z1: -1.8 };

export function installDuck(L) {
  const duck = { x: -18, z: -11.5, yaw: 0, mode: "swim", target: null, until: 0, onLand: false, yawn: 0 };
  L.duck = duck;
  L.gloomyFeeding = false;

  L.startleDuck = (hours = 0.15) => {
    if (duck.mode === "pose") return;
    duck.mode = "startled";
    duck.until = L.hour() + hours;
    L.events.push({ type: "emote", target: "duck", sym: "!" });
  };

  function move(tx, tz, speed, dt) {
    const dx = tx - duck.x;
    const dz = tz - duck.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 1e-3) {
      const s = Math.min(dist, speed * dt);
      duck.x += (dx / dist) * s;
      duck.z += (dz / dist) * s;
      duck.yaw = Math.atan2(dx, dz);
    }
    duck.onLand = !(duck.x > POND.x0 && duck.x < POND.x1 && duck.z > POND.z0 && duck.z < POND.z1);
    return dist;
  }

  function seesFood() {
    const me = { x: duck.x, z: duck.z, yaw: duck.yaw, mode: "swim" };
    for (const { it, p } of L.looseNear(duck.x, duck.z, 8, "duckFood")) {
      const inPark = p[0] > PARK.x0 && p[0] < PARK.x1 && p[2] > PARK.z0 && p[2] < PARK.z1;
      // Ducks look all around: wide field of view, but walls still block.
      if (inPark && L.canSee(me, p[0], p[2], { range: 8, fov: -1 })) return { it, p };
    }
    return null;
  }

  L.stepDuck = (dt) => {
    const hour = L.hour();
    if (duck.mode === "swim" || duck.mode === "toFood") {
      const food = seesFood();
      if (food) {
        duck.mode = "toFood";
        duck.target = food;
      } else if (duck.mode === "toFood") duck.mode = "swim";
    }
    switch (duck.mode) {
      case "swim": {
        const t = L.sim.time();
        // Listening to the harmonica: paddle to the bank nearest you.
        const listen = duck.listenUntil > hour;
        const pp = L.playerPos();
        const lx = Math.min(POND.x1 - 0.3, Math.max(POND.x0 + 0.3, pp.x));
        const lz = Math.min(POND.z1 - 0.3, Math.max(POND.z0 + 0.3, pp.z));
        const tx = listen ? lx : L.gloomyFeeding ? -15.6 : -18 + Math.cos(t * 0.15) * 1.6;
        const tz = listen ? lz : L.gloomyFeeding ? -11.0 : -11.5 + Math.sin(t * 0.15) * 1.2;
        move(tx, tz, 0.5, dt);
        break;
      }
      case "toFood": {
        const { it, p } = duck.target;
        if (!L.items.has(it.id) || it.holder !== null) {
          duck.mode = "swim";
          break;
        }
        if (move(p[0], p[2], 0.9, dt) < 0.25) {
          L.consume(it);
          L.events.push({ type: "emote", target: "duck", sym: "♪" });
          duck.mode = L.onDuckAte ? L.onDuckAte(duck) || "waddleBack" : "waddleBack";
        }
        break;
      }
      case "pose": {
        const lin = L.agent("painter-lin");
        duck.yaw = Math.atan2(lin.x - duck.x, lin.z - duck.z);
        if (hour > duck.until) duck.mode = "waddleBack";
        break;
      }
      case "waddleBack":
        if (move(-18, -11.5, 0.7, dt) < 0.5) duck.mode = "swim";
        break;
      case "startled":
        if (move(-19.5, -12.8, 1.4, dt) < 0.3 || hour > duck.until) duck.mode = "swim";
        break;
      default:
        duck.mode = "swim";
    }
  };

  L.duckSnapshot = () => ({ x: duck.x, z: duck.z, yaw: duck.yaw, onLand: duck.onLand, mode: duck.mode });
}
