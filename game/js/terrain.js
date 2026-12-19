// terrain.js — the island world: heightfield, sea, runway, towns, trees.
// World units are metres. The island is a ring of green hills around a bay,
// with a flat airfield strip on the south shore and a lighthouse point north.

const Terrain = (() => {
  const RUNWAY = { x: 0, z: 2600, len: 900, wid: 46, heading: 0 }; // strip runs north
  const TOWNS = [
    { x: -1500, z: 900, r: 420, name: "Port Sable" },
    { x: 1700, z: -600, r: 380, name: "Kite Harbor" },
    { x: -900, z: -2100, r: 340, name: "Low Lantern" },
    { x: 2300, z: 1900, r: 300, name: "East Quay" },
  ];

  // Deterministic value-noise so every load builds the same island.
  function hash(ix, iz) {
    let h = (ix * 374761393 + iz * 668265263) | 0;
    h = (h ^ (h >> 13)) | 0; h = Math.imul(h, 1274126177);
    return ((h ^ (h >> 16)) >>> 0) / 4294967295;
  }
  function noise(x, z) {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
    const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
    return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
  }

  // Ground height at a world point. Sea level is 0.
  function heightAt(x, z) {
    const d = Math.hypot(x, z);
    // Island falloff: land inside ~3400 m, open sea beyond.
    const island = Math.max(0, 1 - Math.pow(d / 3600, 2.4));
    let h = island * (60 + 520 * Math.pow(noise(x / 1500 + 7, z / 1500 + 3), 1.6));
    h += island * 140 * noise(x / 420, z / 420);
    // A bay carved into the middle-east so the coast reads from the air.
    const bay = Math.exp(-(Math.pow(x - 500, 2) + Math.pow(z - 300, 2)) / (2 * 900 * 900));
    h -= bay * 260;
    // Flatten near towns and the airfield.
    for (const t of TOWNS) {
      const td = Math.hypot(x - t.x, z - t.z);
      if (td < t.r) h = h * (td / t.r) + 14 * (1 - td / t.r);
    }
    const rd = Math.max(Math.abs(x - RUNWAY.x) - RUNWAY.wid, Math.abs(z - RUNWAY.z) - RUNWAY.len / 2 - 160);
    if (rd < 420) { const k = Math.max(0, rd / 420); h = h * k + 10 * (1 - k); }
    return h;
  }

  function isWater(x, z) { return heightAt(x, z) <= 2; }

  // Colour for a terrain cell by height, slope and a patchwork tint.
  function cellColor(x, z, h, slope) {
    if (h <= 2) return "#1d6f9e";                       // sea
    if (h < 9) return "#e8d9a0";                        // beach sand
    if (slope > 0.85) return h > 330 ? "#eef3f6" : "#7d7a72"; // rock / snowcap
    const patch = hash(Math.floor(x / 260), Math.floor(z / 260));
    if (h < 90) return patch > 0.62 ? "#c9b458" : (patch > 0.3 ? "#79b84f" : "#5da244"); // fields
    if (h < 240) return patch > 0.5 ? "#4c8f3e" : "#3e7d37";   // pasture / forest
    return patch > 0.5 ? "#5b7d4a" : "#4a6b40";                // high moor
  }

  // Scattered set dressing placed once: houses, trees, lighthouse, boats.
  const props = [];
  function scatterProps() {
    if (props.length) return props;
    let seed = 12345;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (const t of TOWNS) {
      for (let i = 0; i < 46; i++) {
        const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * t.r * 0.82;
        const x = t.x + Math.cos(a) * r, z = t.z + Math.sin(a) * r;
        props.push({ kind: "house", x, z, h: 14 + rnd() * 16, w: 22 + rnd() * 20,
                     roof: ["#b5502f", "#8c4a3a", "#c96f3b", "#6e7f8c"][i % 4] });
      }
    }
    for (let i = 0; i < 520; i++) {
      const a = rnd() * Math.PI * 2, r = 500 + rnd() * 2900;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, h = heightAt(x, z);
      if (h > 12 && h < 300) props.push({ kind: "tree", x, z, h: 16 + rnd() * 14 });
    }
    props.push({ kind: "lighthouse", x: -260, z: -3150, h: 86 });
    for (let i = 0; i < 14; i++) {
      const a = rnd() * Math.PI * 2, r = 3800 + rnd() * 1600;
      props.push({ kind: "boat", x: Math.cos(a) * r, z: Math.sin(a) * r, h: 12 });
    }
    return props;
  }

  return { RUNWAY, TOWNS, heightAt, isWater, cellColor, scatterProps, hash };
})();
