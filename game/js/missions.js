// missions.js — the courier board: three sorties with different goals.
// Each sortie is a chain of sky-rings to thread, then a landing back at
// the strip (or a marked field). Fuel and hull carry between sorties,
// refuelled and patched only when parked at the home strip.

const Missions = (() => {
  const BOARD = [
    {
      id: "milk-run", name: "1 · THE MILK RUN", pay: 120,
      brief: "Thread 5 rings over the bay and Port Sable, then land home.",
      rings: [
        { x: 0, z: 1500, alt: 220 }, { x: 700, z: 700, alt: 300 },
        { x: -300, z: 100, alt: 380 }, { x: -1500, z: 700, alt: 300 },
        { x: -700, z: 1800, alt: 240 },
      ],
    },
    {
      id: "lighthouse", name: "2 · LIGHTHOUSE POST", pay: 260,
      brief: "North to the lighthouse point through 7 rings. Watch the hills.",
      rings: [
        { x: -400, z: 1400, alt: 320 }, { x: -1400, z: 200, alt: 460 },
        { x: -1900, z: -1100, alt: 560 }, { x: -900, z: -2100, alt: 420 },
        { x: -260, z: -3050, alt: 300 }, { x: 900, z: -1900, alt: 520 },
        { x: 1500, z: -200, alt: 380 },
      ],
    },
    {
      id: "storm-mail", name: "3 · STORM MAIL", pay: 480,
      brief: "9 rings, low over the towns, in rising wind. Come home whole.",
      wind: 9,
      rings: [
        { x: 900, z: 2100, alt: 260 }, { x: 2300, z: 1900, alt: 300 },
        { x: 2400, z: 500, alt: 420 }, { x: 1700, z: -600, alt: 340 },
        { x: 600, z: -1500, alt: 560 }, { x: -900, z: -2100, alt: 400 },
        { x: -2100, z: -700, alt: 520 }, { x: -1500, z: 900, alt: 320 },
        { x: -500, z: 2100, alt: 240 },
      ],
    },
  ];

  class Sortie {
    constructor(def) {
      this.def = def; this.next = 0; this.done = false; this.time = 0;
      this.ringsHit = 0; this.bestCombo = 0; this.combo = 0;
    }
    get target() { return this.def.rings[this.next] || null; }
    // Returns an event string when the plane threads the current ring.
    update(dt, plane) {
      if (this.done) return null;
      this.time += dt;
      const t = this.target;
      if (!t) return null;
      const d = Math.hypot(plane.x - t.x, plane.z - t.z, (plane.alt - t.alt) * 1.4);
      if (d < 95) {
        this.next++; this.ringsHit++; this.combo++;
        this.bestCombo = Math.max(this.bestCombo, this.combo);
        if (this.next >= this.def.rings.length) return "rings-complete";
        return "ring";
      }
      if (d > 700) this.combo = 0;
      return null;
    }
    score(plane) {
      const timeBonus = Math.max(0, 300 - Math.floor(this.time)) * 2;
      return this.def.pay + this.ringsHit * 40 + timeBonus
        + Math.round(plane.fuel) + Math.round(plane.hull);
    }
  }
  return { BOARD, Sortie };
})();
