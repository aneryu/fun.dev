// Page-side handle on the simulation worker: sends input, keeps the last two snapshots and
// interpolates between them so movement stays smooth at any display refresh rate.

const INTERP_DELAY = 1 / 60; // render one tick behind the newest snapshot

export function startSim({ startHour, seed = 20261202, spawn, customs = [], keepsakes = [], coins = null, timeoutMs = 20000 }) {
  return new Promise((resolve, reject) => {
    let worker;
    try {
      const url = new URL("./sim/worker.js", import.meta.url);
      if (url.origin === location.origin) {
        worker = new Worker(url, { type: "module" });
      } else {
        // Production serves scripts from static.fun.dev; workers must be same-origin, so start a
        // same-origin blob worker that imports the real one (CORS-enabled module).
        const shim = new Blob([`import ${JSON.stringify(url.href)};`], { type: "text/javascript" });
        worker = new Worker(URL.createObjectURL(shim), { type: "module" });
      }
    } catch (err) {
      reject(err);
      return;
    }
    const timer = setTimeout(() => reject(new Error("simulation worker timed out")), timeoutMs);
    let prev = null;
    let next = null;
    let events = [];
    let nextAt = 0;
    let prevAt = 0;

    const client = {
      worker,
      ffMs: 0,
      input(input) {
        worker.postMessage({ type: "input", input });
      },
      teleport(x, y, z) {
        worker.postMessage({ type: "teleport", x, y, z });
      },
      setState(patch) {
        worker.postMessage({ type: "state", patch });
      },
      setHour(hour) {
        worker.postMessage({ type: "setHour", hour });
      },
      clearKeepsakes() {
        worker.postMessage({ type: "clearKeepsakes" });
      },
      pauseClock(paused) {
        worker.postMessage({ type: "pauseClock", paused });
      },
      act(msg) {
        worker.postMessage({ type: "act", ...msg });
      },
      // Bubbles/replies/sounds since the last call (each delivered once).
      drainEvents() {
        const out = events;
        events = [];
        return out;
      },
      // Interpolated view of the world at `now` (performance.now()/1000).
      sample(now) {
        if (!next) return null;
        if (!prev) {
          const bodies = new Map((next.bodyIds || []).map((id, i) => [id, Array.from(next.bodies.slice(i * 7, i * 7 + 7))]));
          return { ...next, alpha: 1, bodyMap: bodies };
        }
        const span = Math.max(1e-3, nextAt - prevAt);
        const alpha = Math.min(1, Math.max(0, (now - INTERP_DELAY - prevAt) / span));
        const lerp = (a, b) => a + (b - a) * alpha;
        const pp = prev.player;
        const np = next.player;
        // Loose bodies by id, interpolated where both snapshots have them.
        const bodies = new Map();
        const prevIdx = new Map((prev.bodyIds || []).map((id, i) => [id, i]));
        (next.bodyIds || []).forEach((id, i) => {
          const o = i * 7;
          const j = prevIdx.get(id);
          const v = [];
          for (let k = 0; k < 7; k++) {
            const b = next.bodies[o + k];
            v.push(j === undefined ? b : lerp(prev.bodies[j * 7 + k], b));
          }
          bodies.set(id, v);
        });
        return {
          tick: next.tick,
          life: next.life,
          bodyMap: bodies,
          time: lerp(prev.time, next.time),
          hour: Math.abs(next.hour - prev.hour) > 1 ? next.hour : lerp(prev.hour, next.hour),
          player: { x: lerp(pp.x, np.x), y: lerp(pp.y, np.y), z: lerp(pp.z, np.z), grounded: np.grounded, vy: np.vy },
          bodies: next.bodies,
          prevBodies: prev.bodies,
          alpha,
        };
      },
    };

    worker.onmessage = (e) => {
      const msg = e.data;
      if (msg.type === "error") {
        clearTimeout(timer);
        reject(new Error(msg.message));
        return;
      }
      const now = performance.now() / 1000;
      if (msg.type === "ready") {
        // First start, or a rebuilt day after a time jump: start interpolating afresh.
        clearTimeout(timer);
        prev = null;
        next = msg.snapshot;
        nextAt = now;
        client.ffMs = msg.ffMs;
        client.days = (client.days || 0) + 1;
        if (msg.newDay) client.onNewDay?.(msg.day);
        resolve(client);
        return;
      }
      if (msg.type === "snap") {
        if (msg.snapshot.life?.events?.length) events.push(...msg.snapshot.life.events);
        prev = next;
        prevAt = nextAt;
        next = msg.snapshot;
        nextAt = now;
      }
    };
    worker.onerror = (e) => {
      clearTimeout(timer);
      reject(new Error(e.message || "simulation worker failed"));
    };
    worker.postMessage({ type: "init", startHour, seed, spawn, customs, keepsakes, coins });
  });
}
