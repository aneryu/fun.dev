// /world: boots the renderer and the town simulation, then runs the frame loop. The pieces live
// in site/world/client/ (input, view, focus + action bar, dialogue, page chrome, frame assembly);
// the town itself — bodies, residents, items, time — lives only in the simulation worker
// (site/world/sim/), which is the single source of truth.

import { entryHour, formatHour, skyAt, wrapHour } from "./clock.js";
import { WORLD_LOOK } from "./palette.js";
import { EDGE, drawWorld, zoneAt } from "./zones/index.js";
import { StaticLayer } from "./static-layer.js";
import { startSim } from "./sim-client.js";
import { NPC_BY_ID, NPCS } from "./npcs.js";
import { getRole } from "../show/character.js";
import { createHud } from "./hud.js";
import { houseAt } from "./houses.js";
import { KEEPSAKES, VEHICLE_REACH } from "./sim/town.js";
import { copyFor } from "./client/copy.js";
import { initRenderer } from "./client/renderer.js";
import { createView, rideOf } from "./client/view.js";
import { createInput } from "./client/input.js";
import { gatherInteractables, pickFocus } from "./client/focus.js";
import { availableActions, createActionBar } from "./client/actions-bar.js";
import { createDialogue } from "./client/dialogue.js";
import { createChrome } from "./client/chrome.js";
import { buildFrame } from "./client/frame.js";
import { createHands } from "./client/hands.js";
import { createLeads } from "./client/leads.js";

const $ = (id) => document.getElementById(id);

function nearestVehicle(life, view) {
  let best = null;
  for (const v of life?.vehicles || []) {
    const d = Math.hypot(v.pos[0] - view.x, v.pos[2] - view.z);
    if (d <= VEHICLE_REACH && (!best || d < best.d)) best = { ...v, d };
  }
  return best;
}

export async function bootWorld() {
  const dom = {
    canvas: $("stage"),
    overlay: $("overlay"),
    enterBtn: $("enter-btn"),
    title: $("card-title"),
    subtitle: $("card-subtitle"),
    keys: $("keys-grid"),
    status: $("backend-status"),
    zone: $("zone-badge"),
    clock: $("clock-badge"),
    assetsLink: $("assets-link"),
    langBtn: $("lang-btn"),
    helpBtn: $("help-btn"),
    fsBtn: $("fs-btn"),
    reticle: $("reticle"),
    hint: $("hint-strip"),
    actions: $("actions"),
    touchControls: $("touch-controls"),
    joystick: $("joystick"),
    joystickKnob: $("joystick-knob"),
    jumpBtn: $("touch-jump"),
    rotateHint: $("rotate-hint"),
    rotateText: $("rotate-text"),
    rotateOk: $("rotate-dismiss"),
    scrub: $("time-scrub"),
  };
  const isTouch = window.matchMedia?.("(pointer: coarse)")?.matches || "ontouchstart" in window;
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  const params = new URLSearchParams(location.search);

  const renderer = await initRenderer(dom.canvas);
  const view = createView();
  view.reducedMotion = reducedMotion;
  // Zones read the town's state from the simulation each frame (bus, duck, board, door, …).
  const state = { homeDoorOpen: true, homeDoorAnim: 1, sculptureAngle: 0, sculptureBoost: 0 };
  const staticLayer = new StaticLayer(WORLD_LOOK, (d) => drawWorld(d, 0, state, null), { realShadows: renderer.realShadows });

  let sim = null;
  let life = null;
  const act = (msg) => sim?.act(msg);
  const chrome = createChrome({ dom, isTouch, onLangChange: () => dialogue.rerender(), onResize: () => resize() });
  const hud = createHud({
    bubblesEl: $("bubbles"),
    coinEl: $("coin-badge"),
    handLabelEl: $("hand-label"),
    pocketsEl: $("pockets"),
    toastEl: $("toast"),
    troubleEl: $("trouble-badge"),
    onPocket: (slot) => act({ verb: "stow", slot }),
  });
  const dialogue = createDialogue({
    el: $("dialogue"),
    speakerEl: $("dialogue-speaker"),
    stepEl: $("dialogue-step"),
    textEl: $("dialogue-text"),
    optionsEl: $("dialogue-options"),
    nextBtn: $("dialogue-next"),
    act,
    getLife: () => life,
    getCopy: () => copyFor(chrome.lang),
    getLang: () => chrome.lang,
    // Back to the game: take the mouse again (the key or click that closed it is the gesture).
    onClose: () => {
      if (!isTouch && chrome.started && !chrome.paused) dom.canvas.requestPointerLock?.()?.catch?.(() => {});
    },
  });
  const releasePointer = () => {
    if (document.pointerLockElement === dom.canvas) document.exitPointerLock?.();
  };

  // ---- actions --------------------------------------------------------------------------------
  let focus = null;
  const hands = createHands();
  const nowS = () => performance.now() / 1000;
  let throwFrom = null;
  let attackFrom = null;
  let blocking = false;
  const yp = () => ({ yaw: view.yaw, pitch: view.pitch });
  function interact(f) {
    if (!f) return;
    hands.play("reach", nowS());
    if (f.kind === "agent") {
      dialogue.talk(f.npcId);
      releasePointer();
    } else if (f.kind === "item") act({ verb: "pickup", target: f.itemId });
    else if (f.kind === "seat") act({ verb: "sit", target: f.id });
    else if (f.kind === "shelf") openShelf();
    else {
      if (typeof f.onInteract === "function") f.onInteract({ state, player: view, act });
      if (f.dialogue) {
        dialogue.read(f.dialogue.speaker, f.dialogue.lines);
        releasePointer();
      }
    }
  }
  function onAction(id) {
    if (id === "escape") return dialogue.open && dialogue.close(true);
    if (id === "enter") return dialogue.open && dialogue.advance();
    if (id.startsWith("option")) return dialogue.open && dialogue.choose(Number(id.slice(6)));
    if (dialogue.open) {
      if (id === "interact") dialogue.advance();
      return;
    }
    const agent = focus?.kind === "agent" ? focus.npcId : null;
    switch (id) {
      case "interact":
        if (life?.player.bike) return act({ verb: "bike" });
        if (life?.player.cart) return act({ verb: "cart" });
        return interact(focus);
      case "getOff": return act({ verb: "bike" });
      case "throwPerson":
        hands.play("throw", nowS());
        return act({ verb: "throw", charge: 1, ...yp() });
      case "letGo": return act({ verb: "cart" });
      case "drop": return act({ verb: "drop", ...yp() });
      case "throwStart":
        // Holding someone by the collar: F throws them at once (no wind-up to lose them in).
        if (life?.player.collar) {
          hands.play("throw", nowS());
          return act({ verb: "throw", charge: 1, ...yp() });
        }
        // F with empty hands is the vehicle key (GTA): on/off a bike, grab/let go of the cart.
        if (life && !life.player.hand && !life.player.collar) {
          if (life.player.bike) return act({ verb: "bike" });
          if (life.player.cart) return act({ verb: "cart" });
          // Near a bike or the cart: F takes it, wherever you happen to be looking.
          const v = nearestVehicle(life, view);
          if (v) return act({ verb: v.kind, target: v.id });
        }
        throwFrom = performance.now();
        return;
      case "throwEnd":
        if (throwFrom === null) return;
        act({ verb: "throw", charge: Math.min(1, (performance.now() - throwFrom) / 1000), ...yp() });
        hands.play("throw", nowS());
        throwFrom = null;
        return;
      case "give":
        hands.play("reach", nowS());
        return agent && act({ verb: "give", target: agent });
      case "push":
        hands.play("push", nowS());
        return agent && act({ verb: "push", target: agent });
      case "shout": return act({ verb: "shout" });
      case "stand": return act({ verb: "stand" });
      case "doodle": return act({ verb: "doodle", ...yp() });
      case "collar": return act({ verb: "collar" });
      case "shove":
        hands.play("push", nowS());
        return act({ verb: "shove" });
      // Left button: tap = shove, hold & release = kick (the longer, the harder).
      case "attackStart":
        attackFrom = performance.now();
        return;
      case "attackEnd":
      case "kickEnd": {
        if (attackFrom === null) return;
        const held = (performance.now() - attackFrom) / 1000;
        attackFrom = null;
        if (held < 0.22 && id === "attackEnd") {
          hands.play("push", nowS());
          return act({ verb: "shove" });
        }
        hands.play("kick", nowS());
        return act({ verb: "kick", charge: Math.min(1, held / 0.8) });
      }
      case "blockStart":
        blocking = true;
        return act({ verb: "block", on: true });
      case "blockEnd":
        blocking = false;
        return act({ verb: "block", on: false });
      case "harmonica": return act({ verb: "harmonica" });
      case "pocket1":
      case "pocket2":
      case "pocket3":
        return act({ verb: "stow", slot: Number(id.slice(-1)) - 1 });
      default:
    }
  }
  // Keepsakes live in this browser; the simulation gets them at the start of every day.
  const KEEP_KEY = "fundev-keepsakes";
  const loadKeepsakes = () => {
    try {
      const v = JSON.parse(localStorage.getItem(KEEP_KEY) || "[]");
      return Array.isArray(v) ? v.filter((k) => KEEPSAKES[k]) : [];
    } catch {
      return [];
    }
  };
  const saveKeepsakes = (list) => {
    try {
      localStorage.setItem(KEEP_KEY, JSON.stringify(list));
    } catch {
      // storage full / private mode: they last until you close the tab
    }
  };
  // Coins you've earned carry over too (this browser only), like keepsakes.
  const COINS_KEY = "fundev-coins";
  const loadCoins = () => {
    try {
      const v = Number(localStorage.getItem(COINS_KEY));
      return localStorage.getItem(COINS_KEY) !== null && Number.isFinite(v) && v >= 0 ? v : null;
    } catch {
      return null;
    }
  };
  let lastCoins = null;
  const saveCoins = (n) => {
    if (n === lastCoins) return;
    lastCoins = n;
    try {
      localStorage.setItem(COINS_KEY, String(n));
    } catch {
      // storage full / private mode
    }
  };
  function openShelf() {
    const c = copyFor(chrome.lang);
    const owned = life?.play.keepsakes || [];
    const lines = owned.length
      ? owned.map((k) => ({ zh: `${KEEPSAKES[k].name.zh} —— ${KEEPSAKES[k].use.zh}`, en: `${KEEPSAKES[k].name.en} — ${KEEPSAKES[k].use.en}` }))
      : [{ zh: c.shelfEmpty, en: c.shelfEmpty }];
    dialogue.read({ zh: copyFor("zh").shelfTitle, en: copyFor("en").shelfTitle }, lines, owned.length
      ? { label: c.shelfClear, confirm: c.shelfConfirm, run: () => {
          saveKeepsakes([]);
          sim.clearKeepsakes();
        } }
      : null);
    releasePointer();
  }

  const canPlay = () => chrome.started && !chrome.paused && !dialogue.open && !pageTurning;
  let pageTurning = false;
  const input = createInput({
    canvas: dom.canvas,
    joystickEl: dom.joystick,
    joystickKnobEl: dom.joystickKnob,
    jumpBtn: dom.jumpBtn,
    isTouch,
    view,
    canPlay,
    onAction,
    // Send movement the moment it changes (not on the next frame) so stops are crisp.
    onMove: () => sim?.input({ ...input.move(), yaw: view.yaw, pitch: view.pitch, frozen: false }),
  });
  const actionBar = createActionBar({ el: dom.actions, isTouch, onAction });
  const leads = createLeads({ el: $("lead"), reducedMotion });

  dom.enterBtn.addEventListener("click", () => {
    chrome.start();
    if (!isTouch) dom.canvas.requestPointerLock?.()?.catch?.(() => {});
  });
  dom.helpBtn.addEventListener("click", () => {
    if (chrome.toggleCard()) releasePointer();
  });

  // ---- resolution -----------------------------------------------------------------------------
  // Phones start at ≤1.5× pixels and drop further if frames run slow.
  let renderScale = 1;
  let slow = 0;
  let fast = 0;
  function adapt(dt) {
    if (dt > 1 / 38) slow++;
    else if (dt < 1 / 55) fast++;
    if (slow > 45) {
      renderScale = Math.max(0.5, renderScale * 0.85);
      slow = fast = 0;
      resize();
    } else if (fast > 240 && renderScale < 1) {
      renderScale = Math.min(1, renderScale / 0.9);
      slow = fast = 0;
      resize();
    }
  }
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 2) * renderScale;
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (dom.canvas.width !== w || dom.canvas.height !== h) {
      dom.canvas.width = w;
      dom.canvas.height = h;
    }
  }
  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", () => setTimeout(resize, 150));
  window.visualViewport?.addEventListener("resize", resize);
  resize();
  chrome.syncText(renderer.backend);

  // ---- the simulation -------------------------------------------------------------------------
  const pinned = params.has("time") ? Number(params.get("time")) : NaN;
  const startHour = Number.isFinite(pinned) ? wrapHour(pinned) : entryHour();
  const customs = NPCS.filter((n) => n.custom).map((n) => ({ id: n.id, zone: getRole(n.role).zone }));
  chrome.setStatus(chrome.lang === "en" ? "Waking the town…" : "正在唤醒小镇…");
  try {
    sim = await startSim({ startHour, spawn: { x: view.x, y: view.y, z: view.z }, customs, keepsakes: loadKeepsakes(), coins: loadCoins() });
  } catch (err) {
    console.warn("Simulation unavailable:", err?.message || err);
    chrome.fatal(copyFor(chrome.lang).noSim);
    return;
  }
  if (params.has("pause")) sim.pauseClock(true);
  // The page turns (midnight or bed): a short flip card while the next day is built.
  const pageTurnEl = $("page-turn");
  sim.onNewDay = (day) => {
    const c = copyFor(chrome.lang);
    $("page-turn-text").textContent = c.day(day);
    pageTurnEl.classList.remove("note");
    pageTurnEl.hidden = false;
    pageTurning = true;
    // The first time round, say what just happened (it's a loop, not a lost save).
    {
      const n = life?.play.keepsakes.length || 0;
      const total = Object.keys(KEEPSAKES).length;
      setTimeout(() => hud.toast(day === 2 ? c.loopNote(n, total) : c.keepsakeCount(n, total), day === 2 ? 6000 : 3000), 1800);
    }
    dialogue.close();
    dialogue.newDay();
    Object.assign(view, { yaw: Math.PI, pitch: -0.05 });
    setTimeout(() => {
      pageTurnEl.hidden = true;
      pageTurning = false;
    }, 1700);
  };
  chrome.syncText(renderer.backend);

  let lastFrame = null;
  let currentHour = startHour;
  if (dom.scrub && params.has("dev")) {
    dom.scrub.hidden = false;
    // Jumping rebuilds the day, so do it when you let go of the slider.
    dom.scrub.addEventListener("change", () => sim.setHour(Number(dom.scrub.value)));
  }
  // Verification / debug hooks.
  window.__WORLD__ = {
    state,
    get player() {
      return view;
    },
    backend: renderer.backend,
    sim: "worker",
    get staticStats() {
      return staticLayer.stats;
    },
    get days() {
      return sim.days;
    },
    get dialogueOpen() {
      return dialogue.open;
    },
    get hour() {
      return currentHour;
    },
    enter() {
      chrome.start();
    },
    debug: () => ({ started: chrome.started, paused: chrome.paused, dialogue: dialogue.open, focus: focus?.id || null, view: [view.x, view.z, view.yaw], frames, tick: lastTick, tickMs: +tickMs.toFixed(1), move: input.move() }),
    teleport(x, y, z, yaw, pitch) {
      Object.assign(view, { x, y, z });
      if (yaw !== undefined) view.yaw = yaw;
      if (pitch !== undefined) view.pitch = pitch;
      sim.teleport(x, y, z);
    },
    setHour: (h) => sim.setHour(wrapHour(h)),
    act: (msg) => act(msg),
    // Latest simulated body position, independent of the frame loop (for input tests).
    simPlayer: () => sim.sample(performance.now() / 1000)?.player || null,
    simLife: () => { const l = sim.sample(performance.now() / 1000)?.life; return l ? { bike: l.player.bike, vehicles: l.vehicles?.map((v) => [v.id, v.pos, v.speed]) } : null; },
    pauseClock: (on = true) => sim.pauseClock(on),
    capture: () => (renderer.capture && lastFrame ? renderer.capture(dom.canvas.width, dom.canvas.height, lastFrame) : null),
  };

  // ---- frame loop -----------------------------------------------------------------------------
  let lastTs = performance.now();
  const splashes = [];
  const wetEl = $("wet");
  const hintStrip = $("hint-strip");
  let lastKeepsakes = "";
  let lastAtEdge = false;
  let frames = 0;
  let lastTick = 0;
  let tickMs = 0;
  function tick(ts) {
    frames++;
    const t0 = performance.now();
    const rawDt = (ts - lastTs) / 1000;
    const dt = Math.min(rawDt, 0.05);
    lastTs = ts;
    if (chrome.started && !document.hidden && rawDt < 0.5) adapt(rawDt);
    const lang = chrome.lang;
    const c = copyFor(lang);

    const snap = sim.sample(performance.now() / 1000);
    if (snap) {
      lastTick = snap.tick;
      life = snap.life;
      Object.assign(state, life.world, { bus: life.bus, duck: life.duck, board: life.board, cafeOpen: life.cafeOpen });
      view.follow(snap.player, life.player.seated, dt, reducedMotion, rideOf(life), Math.abs(input.move().right) > 0.1, life.player.face);
      view.bodyFx = life.player.body || view.bodyFx;
      document.body.classList.toggle("dazed", Boolean(life.player.body?.dazed));
      const events = sim.drainEvents();
      if (events.length) {
        const talking = dialogue.talkingTo;
        hud.push(events.filter((e) => !(e.type === "bubble" && e.agent === talking)), lang, performance.now());
        for (const e of events) {
          if (e.type === "fail") hud.toast(c.fail[e.reason] || e.reason);
          if (e.type === "keepsake") {
            const k = KEEPSAKES[e.id];
            hud.toast(c.keepsakeGot(k ? k.name[lang] || k.name.zh : e.id), 4000);
          }
          if (e.type === "splash") splashes.push({ at: e.at, until: performance.now() + 1500 });
          if (e.type === "ripple") splashes.push({ at: e.at, ripple: true, born: performance.now(), until: performance.now() + 1600 });
          if (e.type === "caught") {
            // He has you by the arm; then a card over the walk home (the cut to your room).
            setTimeout(() => {
              $("page-turn-text").textContent = c.caught;
              pageTurnEl.classList.add("note");
              pageTurnEl.hidden = false;
              setTimeout(() => {
                pageTurnEl.hidden = true;
                pageTurnEl.classList.remove("note");
              }, 4200);
            }, 600);
          }
          if (e.type === "patrolGaveUp") hud.toast(c.patrolGaveUp, 3500);
          if (e.type === "dazed") hud.toast(c.dazed, 3500);
          if (e.type === "knockedDown" && e.by) {
            const who = NPC_BY_ID.get(e.by);
            const name = who?.character?.name?.[lang] || who?.character?.name?.zh || e.by;
            hud.toast(c.knockedBy(name), 3000);
          }
          if (e.type === "notice") hud.toast(c.notice[e.key] || e.key, 3500);
          if (e.type === "sound" && e.name === "shout") hud.toast(c.youShout, 1500);
          if (e.type === "impact") view.shake = { at: performance.now(), amp: e.hard ? 1 : 0.45 };
        }
        dialogue.onEvents(events);
      }
      dialogue.sync(life);
      // Keep the shelf in this browser in step with the simulation.
      const ks = life.play.keepsakes;
      if (ks.join() !== lastKeepsakes) {
        lastKeepsakes = ks.join();
        saveKeepsakes(ks);
      }
      if (Number.isFinite(life.player.coins)) {
        saveCoins(life.player.coins);
      }
      const guFar = life.trouble.guDist;
      hud.trouble(life.trouble.level, life.trouble.chased, guFar !== null && guFar !== undefined ? c.guComing(Math.max(1, Math.round(guFar / 5) * 5)) : c.trouble[life.trouble.level]);
      leads.update(life, snap.hour, sim.days, performance.now(), (id) => (isTouch && c.leadsTouch[id]) || c.leads[id], chrome.started && !pageTurning);
      wetEl.hidden = !life.play.wet;
      if (life.play.riding) hud.toast(c.riding, 600);
    }
    const time = snap ? snap.time : 0;
    const hour = snap ? snap.hour : startHour;
    currentHour = hour;
    if (dom.scrub && !dom.scrub.hidden && document.activeElement !== dom.scrub) dom.scrub.value = String(hour);

    // Movement intent → simulation (moving while seated stands you up).
    const move = input.move();
    if (life?.player.seated && (Math.abs(move.forward) > 0.1 || Math.abs(move.right) > 0.1 || move.jump)) act({ verb: "stand" });
    // (charge: winding up a throw — your hands pull back with the thing in them.)
    sim.input({ ...move, yaw: view.yaw, pitch: view.pitch, frozen: false, charge: throwFrom !== null && life?.player.hand ? Math.min(1, (performance.now() - throwFrom) / 1000) : 0 });

    // Where you are, what you're looking at, what you can do.
    const house = houseAt(view.x, view.z);
    const owner = house ? NPC_BY_ID.get(house.resident)?.character?.name : null;
    const zone = zoneAt(view.x, view.z);
    // Near the unseen walls where the paper ends.
    const atEdge = Math.min(view.x - EDGE.x0, EDGE.x1 - view.x, view.z - EDGE.z0, EDGE.z1 - view.z) < 2.5;
    if (atEdge && !lastAtEdge && chrome.started) hud.toast(c.edgeHint, 3500);
    lastAtEdge = atEdge;
    chrome.badges(owner ? (lang === "en" ? `${owner.en}'s place` : `${owner.zh}家`) : zone.name[lang] || zone.name.zh, formatHour(hour));
    const interactables = gatherInteractables(state, time, life, snap?.bodyMap || new Map(), view, lang, c);
    focus = canPlay() ? pickFocus(view, interactables, isTouch ? 0.4 : 0.62, focus) : null;
    dom.reticle.classList.toggle("focused", Boolean(focus));
    // Charge ring: throw (hold F, 1 s to full) or kick (hold the button, 0.8 s to full).
    const chargeK = throwFrom !== null && life?.player.hand ? (performance.now() - throwFrom) / 1000 : attackFrom !== null ? (performance.now() - attackFrom - 220) / 580 : 0;
    dom.reticle.classList.toggle("charging", chargeK > 0);
    if (chargeK > 0) dom.reticle.style.setProperty("--charge", Math.min(1, chargeK).toFixed(2));
    // On a bike the hint strip shows how to ride.
    const hintText = life?.player.bike ? c.rideHint : c.lifeHint;
    if (hintStrip && hintStrip.textContent !== hintText) hintStrip.textContent = hintText;
    if (hintStrip) hintStrip.hidden = dialogue.open; // (it sits under the conversation card)
    actionBar.render(canPlay() ? availableActions({ focus, hand: life?.player.hand, seated: life?.player.seated, copy: c, lang, keepsakes: life?.play.keepsakes, collar: life?.player.collar, touch: isTouch, bike: life?.player.bike, cart: life?.player.cart }) : []);

    const aspect = dom.canvas.width / Math.max(1, dom.canvas.height);
    const env = skyAt(hour);
    const { frame, cam } = buildFrame({
      view,
      aspect,
      env,
      time,
      state,
      life,
      bodyMap: snap?.bodyMap || new Map(),
      renderer,
      staticLayer,
      talkingTo: dialogue.talkingTo,
      splashes: splashes.filter((s) => s.until > performance.now()),
      focus,
      pins: leads.targets(),
      hands,
      now: nowS(),
      charge: throwFrom === null ? 0 : (performance.now() - throwFrom) / 1000,
      blocking,
    });
    while (splashes.length && splashes[0].until < performance.now()) splashes.shift();
    if (life) {
      hud.update({
        agents: life.agents,
        camera: cam,
        width: window.innerWidth,
        height: window.innerHeight,
        lang,
        now: performance.now(),
        player: view,
        coins: life.player.coins,
        hand: life.player.hand,
        pockets: life.player.pockets,
      });
    }
    lastFrame = frame;
    renderer.render(dom.canvas.width, dom.canvas.height, frame);
    tickMs = tickMs * 0.9 + (performance.now() - t0) * 0.1;
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

bootWorld().catch((err) => {
  console.error(err);
  const el = document.getElementById("backend-status");
  if (el) el.textContent = `Renderer error: ${err.message}`;
});
