// Something to do right now: one short lead at a time, pinned under the clock for a few seconds
// when you start and whenever it changes (a chain done, its window opening or closing). Not a
// journal — it never lists, never remembers, and it's always something you could do *now*.
// The windows follow docs/town-day-script.md §6.

// Carrying something that matters: where it goes next.
const carrying = (l, kind) => l.player.hand?.kind === kind || l.player.pockets.some((p) => p?.kind === kind);

const LEADS = [
  // Holding a story thing: who wants it (these come first — you're in the middle of something).
  { id: "haveEnvelope", targets: ["agent:gloomy", "agent:courier-zip"], when: (h, l) => carrying(l, "envelope") && !l.flags.B },
  { id: "havePencil", targets: ["agent:exact", "agent:detective-holmes"], when: (h, l) => carrying(l, "pencil") },
  { id: "haveKeys", targets: ["agent:courier-zip"], when: (h, l) => carrying(l, "keys") && !l.flags.D },
  { id: "haveCoffee", targets: ["agent:driver-song"], when: (h, l) => carrying(l, "coffee") && !l.flags.A },
  { id: "haveBread", targets: ["agent:painter-lin"], when: (h, l) => (carrying(l, "croissant") || carrying(l, "breadBag")) && !l.flags.C && h < 14.5 },
  // The first thing: your bike's outside the door.
  { id: "bike", targets: ["vehicle:bike-1"], when: (h, l, s) => !s.rode && !Object.values(l.flags).some(Boolean) },
  { id: "A", targets: ["agent:barista-milo"], when: (h, l) => !l.flags.A && h >= 7 && h < 9.65 },
  { id: "B", targets: ["item:envelope"], when: (h, l) => !l.flags.B && h >= 10.17 && h < 15.33 },
  { id: "C", targets: ["agent:painter-lin"], when: (h, l) => !l.flags.C && h >= 9 && h < 14.5 },
  { id: "D", targets: ["item:keys"], when: (h, l) => !l.flags.D && ((h >= 13.17 && h < 17.5) || (h >= 19.5 && h < 22)) },
  { id: "night", when: (h) => h >= 21 || h < 6 },
  { id: "toys", when: () => true },
];

export function createLeads({ el, reducedMotion }) {
  const seen = { rode: false, day: null };
  let current = null;
  let hideAt = 0;
  return {
    // Call every frame. `text(id)` gives the words in the current language.
    update(life, hour, day, now, text, started) {
      if (!el || !life || !started) return;
      if (day !== seen.day) {
        seen.day = day;
        seen.rode = false;
        current = null;
      }
      if (life.player.bike) seen.rode = true;
      const lead = LEADS.find((x) => x.when(hour, life, seen));
      if (lead.id !== current) {
        current = lead.id;
        el.textContent = text(lead.id);
        el.hidden = false;
        el.classList.toggle("calm", reducedMotion);
        hideAt = now + 12000;
      }
      if (!el.hidden && now > hideAt) el.hidden = true;
    },
    // What the current lead is about (pins drawn over them in the world): "agent:id", "item:id",
    // "vehicle:id".
    targets() {
      return LEADS.find((x) => x.id === current)?.targets || [];
    },
    // Show the current one again (help key / tapping the clock).
    show(now) {
      if (!el || !current) return;
      el.hidden = false;
      hideAt = now + 12000;
    },
  };
}
