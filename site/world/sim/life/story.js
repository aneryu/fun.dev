// The baseline Tuesday and chains A–D (docs/town-day-script.md), written so that every outcome
// has a physical cause (R-有起因): residents walk over to things they can see, pick them up,
// carry them, drop them where they are. Chains change residents' plans and the bus plan.

import { PLACES } from "../town.js";

const EASEL_BANK = [-17.3, -8.5];
const NORTH_TABLE = [16.6, 0.85, -5.0];

export function installStory(L) {
  // An errand: a short sequence of walks, each with an action on arrival; afterwards the
  // resident goes back to their schedule.
  L.errand = (a, steps) => {
    a.errand = true;
    const next = (i) => {
      if (i >= steps.length) {
        a.errand = false;
        a.entry = -1;
        return;
      }
      const s = steps[i];
      L.goTo(a, s.to, s.activity || "errand", { run: s.run, then: (b) => {
        if (s.then && s.then(b) === false) {
          a.errand = false;
          a.entry = -1;
          return;
        }
        next(i + 1);
      } });
    };
    next(0);
  };

  const inBag = (itemId, who) => L.items.get(itemId)?.holder === `bag:${who}`;
  const seesItem = (a, itemId, range = 4) => {
    const it = L.items.get(itemId);
    const p = it && it.holder === null ? L.itemPos(it) : null;
    return p && L.canSee(a, p[0], p[2], { range }) ? p : null;
  };

  // ---- baseline beats (timed) ----------------------------------------------------------------
  L.timedBeats = () => {
    const hour = L.hour();
    const at = (h, key, fn) => {
      if (hour >= h) L.once(key, fn);
    };
    const milo = L.agent("barista-milo");
    at(6.85, "cafeOpenBell", () => L.say("barista-milo", "miloOpen"));
    at(7.0, "coffeeOut", () => {
      // Milo makes Mr. Song's Americano and sets it on the north table.
      const cup = L.spawnItem("coffee", "coffee", { holder: "barista-milo" });
      L.errand(milo, [{ to: { at: [14.85, -5.0], yaw: Math.PI / 2 }, then: () => L.dropItem(cup, NORTH_TABLE) }]);
    });
    at(7.1, "miloCoffee", () => L.say("barista-milo", "miloCoffee"));
    at(7.83, "exactArrives", () => L.say("exact", "exactTolerance"));
    at(8.5, "gloomyBench", () => L.say("gloomy", "gloomyNoWork"));
    at(9.0, "linDuck", () => L.say("painter-lin", "linDuck"));
    at(9.5, "zipLetter", () => L.say("courier-zip", "zipLetter"));
    at(9.67, "miloDrinks", () => {
      // She drinks it herself — only if it's still where she can see it.
      const p = seesItem(milo, "coffee", 9);
      if (!p) return;
      L.errand(milo, [{ to: { at: [p[0] - 0.7, p[2]] }, then: (m) => {
        const cup = L.items.get("coffee");
        if (!cup || cup.holder !== null) return false;
        L.giveTo(cup, m.id);
        L.say(m.id, "miloDrinks");
        L.consume(cup);
      } }]);
    });
    at(10.03, "hatBlows", () => {
      // A gust takes Lin's beret off her head towards Main Street.
      const lin = L.agent("painter-lin");
      const beret = L.items.get("beret");
      if (!beret || beret.holder !== "head:painter-lin" || lin.goal?.activity !== "paint") return;
      L.dropItem(beret, [lin.x, lin.y + 1.75, lin.z], [3.2, 2.4, 2.6]);
      L.say("painter-lin", "linHat");
    });
    at(12.5, "miloLunch", () => {
      if (!L.flags.A) L.say("barista-milo", "miloLunch");
    });
    at(15.0, "miloBicker", () => L.say("barista-milo", "miloBicker"));
    at(16.0, "wizardSpell", () => L.say("wizard-mira", "wizardSpell"));
    at(20.0, "zipSearch", () => {
      if (!L.flags.D) L.say("courier-zip", "zipSearch");
    });
    at(21.0, "harmonica", () => {
      if (L.flags.D) L.say("courier-zip", "zipHarmonica");
    });
    at(21.0, "stars", () => L.say("astro-nova", "novaStars"));
  };

  // ---- schedule events (fire when the entry starts; most act on arrival) ----------------------
  L.storyEvent = (a, ev) => {
    const arrive = (fn) => {
      if (a.goal) a.goal.then = fn;
    };
    switch (ev) {
      case "dropEnvelope":
        // The envelope slips out of a hole in the mail bag as he passes the lamp.
        arrive((z) => {
          if (!inBag("envelope", "courier-zip")) return;
          const env = L.items.get("envelope");
          L.dropItem(env, [z.x + 0.2, 0.9, z.z + 0.1], [0.4, 0.5, 0.6]);
          env.marker = "?";
        });
        break;
      case "missingLetter":
        arrive(() => {
          if (inBag("envelope", "courier-zip") || L.flags.B) return;
          L.say("courier-zip", "zipMissing");
          L.say("gloomy", "gloomyNobody");
        });
        break;
      case "dropKeys":
        // Getting up from the café chair, the keys slide out of his pocket.
        if (inBag("keys", "courier-zip")) {
          L.dropItem(L.items.get("keys"), [a.x + 0.15, 0.35, a.z - 0.25], [0, 0, 0]);
          L.items.get("keys").marker = "!"; // the glint under the chair
        }
        break;
      case "glint":
        arrive((h) => {
          if (seesItem(h, "keys", 5)) L.say("detective-holmes", "holmesGlint");
        });
        break;
      case "timetableParcel":
        arrive(() => L.say("courier-zip", "zipTimetables"));
        break;
      case "exactFindsKeys":
        arrive((e) => {
          const p = seesItem(e, "keys", 3.5);
          if (!p) return;
          L.errand(e, [
            { to: { at: [p[0] + 0.5, p[2]] }, then: (b) => {
              const keys = L.items.get("keys");
              if (!keys || keys.holder !== null) return false;
              L.giveTo(keys, b.id);
              L.say(b.id, "exactLostProperty");
            } },
            { to: "cafeSouth2", activity: "sit" },
          ]);
        });
        break;
      case "postKeyNotice":
        arrive((e) => {
          const keys = L.items.get("keys");
          if (keys && keys.holder === e.id) {
            L.giveTo(keys, "board");
            L.board.keyNotice = true;
          }
        });
        break;
      case "postPainting":
        arrive(() => {
          L.board.painting = L.flags.C ? "duck" : "dot";
          if (!L.flags.C) L.say("painter-lin", "lin47");
        });
        break;
      case "zipLockedOut":
        arrive(() => {
          if (!L.flags.D) L.say("courier-zip", "zipLockedOut");
        });
        break;
      case "cafeClose":
        if (L.flags.A && L.hour() < 21.5) {
          // Dinner with Mr. Song: the café stays open (and lit) until 21:30.
          L.goTo(a, "cafeSouth", "sit");
        }
        break;
      case "spell":
        arrive(() => {
          L.say("wizard-mira", "wizardSpell");
        });
        break;
      default:
        break;
    }
  };

  // Gloomy feeds the duck at noon: he tears up his bread and scatters it on the east shore.
  L.storyFeedDuck = () => {
    const g = L.agent("gloomy");
    if (L.hour() < 12 || L.hour() > 12.4 || g.goal?.activity !== "feedDuck" || g.mode === "walk") return;
    L.once("gloomyFeeds", () => {
      for (let i = 0; i < 2; i++) L.spawnItem(L.newItemId("crumbs"), "crumbs", { at: [-15.3 - i * 0.3, 0.15, -10.3 + i * 0.2] });
      L.say("gloomy", "gloomyFeeds");
    });
  };

  // Chain C: fed on Lin's bank while she paints at the easel → the duck poses for her.
  L.onDuckAte = (duck) => {
    const lin = L.agent("painter-lin");
    const hour = L.hour();
    const onBank = duck.onLand && Math.hypot(duck.x - EASEL_BANK[0], duck.z - EASEL_BANK[1]) < 2.5;
    const painting = lin.goal?.activity === "paint" && Math.hypot(lin.x - PLACES.easel.at[0], lin.z - PLACES.easel.at[1]) < 1.5;
    if (onBank && painting && hour >= 9 && hour <= 14.5 && !L.flags.C) {
      L.flags.C = true;
      L.award("brush");
      duck.until = hour + 0.5;
      L.say("painter-lin", "linDuckPoses");
      L.player.coins += 3;
      return "pose";
    }
    return "waddleBack";
  };

  // ---- chains ---------------------------------------------------------------------------------
  L.chainA = () => {
    if (L.flags.A) return;
    L.flags.A = true;
    L.award("pass");
    delete L.busPlan[14];
    L.busPlan[19] = { departDelay: 66 };
    L.busPlan[20] = { cancel: true };
    L.cafeClose = 21.5;
    L.player.coins += 5;
    const milo = L.agent("barista-milo");
    milo.plan = milo.plan.map((e) => (e.event === "cafeClose" ? { ...e, place: "cafeSouth", activity: "sit" } : e));
    milo.plan.push({ at: 21.5, place: "houseD.table", activity: "sit" }, { at: 23.0, place: "houseD.table", activity: "sleep" });
    milo.plan = milo.plan.filter((e, i, arr) => !(e.at === 23.0 && arr.findIndex((o) => o.at === 23.0) !== i)).sort((x, y) => x.at - y.at);
  };

  L.chainB = (g) => {
    if (L.flags.B) return;
    L.flags.B = true;
    L.award("postcard");
    L.player.coins += 5;
    L.say("gloomy", "gloomyHoliday");
    L.emote("gloomy", "♪", 600);
    const hour = L.hour();
    g.plan = [
      ...g.plan.filter((e) => e.at <= hour && e.at < 16),
      { at: Math.max(hour + 0.05, 16.0), place: "houseA.inside", activity: "stand" },
      { at: 16.67, place: "stop", activity: "stand" },
      { at: 17.15, place: "stop", activity: "ride" },
    ];
    g.entry = -1;
  };

  L.chainD = () => {
    if (L.flags.D) return;
    L.flags.D = true;
    L.award("harmonica");
    L.player.coins += 5;
    const z = L.agent("courier-zip");
    const hour = L.hour();
    z.plan = [
      ...z.plan.filter((e) => e.at < 19.3 || e.at <= hour).filter((e) => e.at < 19.3),
      { at: Math.max(19.3, hour + 0.01), place: "houseB.table", activity: "sit" },
      { at: 23.4, place: "houseB.table", activity: "sleep" },
    ];
    z.entry = -1;
  };
}
