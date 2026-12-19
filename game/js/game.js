// game.js — SKYLANE COURIER: chase-view island flight.
// Renderer: software perspective over a heightfield. Terrain cells, sea,
// runway, towns, trees and sky-rings are projected from the plane's eye
// and painted far-to-near; the Moth is drawn large in frame with a lit
// instrument panel (hud.js) below. Screens: title board, flying, landed
// debrief, crashed. ?shot=flight|rings|title|landed stages scenes.

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
const W = canvas.width, H = canvas.height;
const plane = new Aircraft();
const props = Terrain.scatterProps();
let screen = "title";            // title | flying | debrief
let sortie = null, sortieIndex = 0, totalPay = 0, message = "", messageUntil = 0;
let cameraMode = 0;              // 0 chase, 1 cockpit-ish high chase
let paused = false, lastT = performance.now(), simTime = 0;
const keys = {};
const shot = new URLSearchParams(location.search).get("shot");

addEventListener("keydown", (e) => {
  keys[e.code] = true; Sound.ensure();
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  if (screen === "title" && ["Digit1", "Digit2", "Digit3"].includes(e.code)) startSortie(+e.code.slice(-1) - 1);
  if (e.code === "KeyC") cameraMode = 1 - cameraMode;
  if (e.code === "KeyM") flash(Sound.toggleMute() ? "Sound off" : "Sound on");
  if (e.code === "KeyP" && screen === "flying") paused = !paused;
  if (e.code === "Enter" && screen === "debrief") { screen = "title"; }
  if (e.code === "KeyR" && plane.crashed) { plane.reset(); screen = "title"; sortie = null; }
});
addEventListener("keyup", (e) => { keys[e.code] = false; });
canvas.addEventListener("pointerdown", () => Sound.ensure());

function flash(text, secs) { message = text; messageUntil = simTime + (secs || 2.6); }
function startSortie(i) {
  sortieIndex = i; sortie = new Missions.Sortie(Missions.BOARD[i]);
  if (plane.crashed) plane.reset();
  plane.fuel = Math.max(plane.fuel, 78); plane.hull = Math.max(plane.hull, 70);
  screen = "flying";
  flash(Missions.BOARD[i].name + " — throttle up (SHIFT), pull up (S / ↓)", 4);
}

// ---- projection -----------------------------------------------------------
// Camera sits behind and above the plane, looking along its heading with
// a share of its pitch and bank, so the world rolls gently around it.
function camera() {
  const back = cameraMode === 0 ? 46 : 20, up = cameraMode === 0 ? 15 : 7;
  return {
    x: plane.x - Math.sin(plane.heading) * back,
    z: plane.z + Math.cos(plane.heading) * back,
    alt: plane.alt + up,
    heading: plane.heading, pitch: plane.pitch * 0.55, bank: plane.bank * 0.55,
  };
}
function project(cam, x, z, alt) {
  const dx = x - cam.x, dz = z - cam.z;
  const sinH = Math.sin(-cam.heading), cosH = Math.cos(-cam.heading);
  const fwd = dx * Math.sin(cam.heading) - dz * Math.cos(cam.heading);
  const right = dx * cosH - dz * sinH * -1;
  const right2 = dx * Math.cos(cam.heading) + dz * Math.sin(cam.heading);
  void right;
  if (fwd < 8) return null;
  const f = 620;
  let sx = W / 2 + (right2 / fwd) * f;
  let sy = H * 0.46 - ((alt - cam.alt) / fwd) * f + cam.pitch * 260;
  // Roll the whole frame around screen centre by the camera bank.
  const cx = W / 2, cy = H * 0.46, cb = Math.cos(-cam.bank), sb = Math.sin(-cam.bank);
  const rx = sx - cx, ry = sy - cy;
  sx = cx + rx * cb - ry * sb; sy = cy + rx * sb + ry * cb;
  return { x: sx, y: sy, d: fwd, s: f / fwd };
}
function poly(points, fill) {
  ctx.beginPath();
  points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}

// ---- scene ----------------------------------------------------------------
function drawSky(cam) {
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  g.addColorStop(0, "#2e6fb8"); g.addColorStop(0.55, "#79b6e0"); g.addColorStop(1, "#dceef7");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Sun with a warm halo, fixed to the north-west sky.
  const sun = project(cam, cam.x - 9000, cam.z - 14000, cam.alt + 5200);
  if (sun) {
    const halo = ctx.createRadialGradient(sun.x, sun.y, 8, sun.x, sun.y, 190);
    halo.addColorStop(0, "rgba(255,244,190,0.95)"); halo.addColorStop(0.25, "rgba(255,226,140,0.5)");
    halo.addColorStop(1, "rgba(255,226,140,0)");
    ctx.fillStyle = halo; ctx.fillRect(sun.x - 200, sun.y - 200, 400, 400);
    ctx.beginPath(); ctx.arc(sun.x, sun.y, 34, 0, Math.PI * 2); ctx.fillStyle = "#fff3c4"; ctx.fill();
  }
  // Puffy deterministic clouds drifting slowly.
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  for (let i = 0; i < 26; i++) {
    const cx = ((i * 1733 + simTime * 14) % 9000) - 4500;
    const cz = ((i * 2917) % 9000) - 4500;
    const p = project(cam, cx, cz, 950 + (i % 5) * 90);
    if (!p || p.d > 7000) continue;
    const r = clamp(90 * p.s, 6, 90);
    for (const [ox, oy, rr] of [[0, 0, 1], [-0.9, 0.18, 0.7], [0.9, 0.15, 0.75], [0.2, -0.35, 0.65]]) {
      ctx.beginPath(); ctx.ellipse(p.x + ox * r, p.y + oy * r, r * rr, r * rr * 0.52, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawTerrain(cam) {
  const step = 190, range = 5200;
  const cells = [];
  const gx0 = Math.floor((plane.x - range) / step), gx1 = Math.ceil((plane.x + range) / step);
  const gz0 = Math.floor((plane.z - range) / step), gz1 = Math.ceil((plane.z + range) / step);
  for (let gx = gx0; gx < gx1; gx++) for (let gz = gz0; gz < gz1; gz++) {
    const x = gx * step, z = gz * step;
    const h = Terrain.heightAt(x + step / 2, z + step / 2);
    const d = Math.hypot(x - plane.x, z - plane.z);
    if (d > range) continue;
    cells.push({ x, z, h, d });
  }
  cells.sort((a, b) => b.d - a.d);
  for (const c of cells) {
    const h = (xx, zz) => Math.max(Terrain.heightAt(xx, zz), 0);
    const p1 = project(cam, c.x, c.z, h(c.x, c.z));
    const p2 = project(cam, c.x + step, c.z, h(c.x + step, c.z));
    const p3 = project(cam, c.x + step, c.z + step, h(c.x + step, c.z + step));
    const p4 = project(cam, c.x, c.z + step, h(c.x, c.z + step));
    if (!p1 || !p2 || !p3 || !p4) continue;
    const slope = Math.abs(h(c.x + step, c.z) - h(c.x, c.z)) / step
                + Math.abs(h(c.x, c.z + step) - h(c.x, c.z)) / step;
    poly([p1, p2, p3, p4], Terrain.cellColor(c.x, c.z, c.h, slope));
    if (c.h <= 2 && ((c.x / step + c.z / step) % 3 === 0)) { // sea sparkle
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      ctx.fillRect((p1.x + p3.x) / 2, (p1.y + p3.y) / 2, Math.max(2, 26 * p1.s), 2);
    }
  }
}

function drawRunway(cam) {
  const r = Terrain.RUNWAY;
  const corner = (dx, dz, alt) => project(cam, r.x + dx, r.z + dz, alt);
  const a = corner(-r.wid, -r.len / 2, 11), b = corner(r.wid, -r.len / 2, 11);
  const c = corner(r.wid, r.len / 2, 11), d = corner(-r.wid, r.len / 2, 11);
  if (!a || !b || !c || !d) return;
  poly([a, b, c, d], "#3a4149");
  // Threshold piano keys, centreline dashes, edge lights.
  for (let i = -3; i <= 3; i++) {
    const p1 = corner(i * 11 - 3, r.len / 2 - 46, 11.4), p2 = corner(i * 11 + 3, r.len / 2 - 46, 11.4);
    const p3 = corner(i * 11 + 3, r.len / 2 - 8, 11.4), p4 = corner(i * 11 - 3, r.len / 2 - 8, 11.4);
    if (p1 && p2 && p3 && p4) poly([p1, p2, p3, p4], "#f4f7f9");
  }
  for (let z = -r.len / 2 + 70; z < r.len / 2 - 60; z += 90) {
    const p1 = corner(-2.4, z, 11.4), p2 = corner(2.4, z, 11.4);
    const p3 = corner(2.4, z + 42, 11.4), p4 = corner(-2.4, z + 42, 11.4);
    if (p1 && p2 && p3 && p4) poly([p1, p2, p3, p4], "#ffd75e");
  }
  ctx.fillStyle = "#7df0a0";
  for (let z = -r.len / 2; z <= r.len / 2; z += 90) {
    for (const sx of [-r.wid - 4, r.wid + 4]) {
      const p = corner(sx, z, 13);
      if (p) { ctx.beginPath(); ctx.arc(p.x, p.y, clamp(3.2 * p.s, 1.4, 5), 0, Math.PI * 2); ctx.fill(); }
    }
  }
  // Windsleeve + hangar beside the strip.
  const hangar = project(cam, r.x + 150, r.z + 260, 11);
  if (hangar) {
    const w = clamp(120 * hangar.s, 8, 180), hh = w * 0.42;
    ctx.fillStyle = "#8c5a3b"; ctx.fillRect(hangar.x - w / 2, hangar.y - hh, w, hh);
    ctx.fillStyle = "#b5502f";
    ctx.beginPath(); ctx.moveTo(hangar.x - w / 2 - 4, hangar.y - hh);
    ctx.lineTo(hangar.x, hangar.y - hh * 1.55); ctx.lineTo(hangar.x + w / 2 + 4, hangar.y - hh); ctx.fill();
  }
}

function drawProps(cam) {
  const near = props
    .map((p) => ({ p, d: Math.hypot(p.x - plane.x, p.z - plane.z) }))
    .filter((e) => e.d < 4200).sort((a, b) => b.d - a.d);
  for (const { p } of near) {
    const base = Math.max(Terrain.heightAt(p.x, p.z), 0);
    const foot = project(cam, p.x, p.z, base);
    if (!foot) continue;
    const s = foot.s;
    if (p.kind === "tree") {
      const top = project(cam, p.x, p.z, base + p.h);
      if (!top) continue;
      ctx.strokeStyle = "#5d4028"; ctx.lineWidth = clamp(3 * s, 1, 4);
      ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(top.x, top.y + 8 * s); ctx.stroke();
      ctx.fillStyle = "#2f6b2e";
      ctx.beginPath(); ctx.arc(top.x, top.y, clamp(15 * s, 2, 26), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#3c8540";
      ctx.beginPath(); ctx.arc(top.x - 6 * s, top.y - 5 * s, clamp(10 * s, 1.5, 18), 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === "house") {
      const w = clamp(p.w * s, 3, 90), hh = clamp(p.h * s, 3, 60);
      ctx.fillStyle = "#f2e7d3"; ctx.fillRect(foot.x - w / 2, foot.y - hh, w, hh);
      ctx.fillStyle = p.roof;
      ctx.beginPath(); ctx.moveTo(foot.x - w / 2 - 3, foot.y - hh);
      ctx.lineTo(foot.x, foot.y - hh * 1.5); ctx.lineTo(foot.x + w / 2 + 3, foot.y - hh); ctx.fill();
      if (w > 22) { ctx.fillStyle = "#ffe9a8"; ctx.fillRect(foot.x - w / 4, foot.y - hh * 0.62, w / 5, hh * 0.3); }
    } else if (p.kind === "lighthouse") {
      const top = project(cam, p.x, p.z, base + p.h);
      if (!top) continue;
      const w = clamp(17 * s, 3, 34);
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 ? "#f4f7f9" : "#c93b32";
        const y1 = foot.y - (foot.y - top.y) * i / 4, y2 = foot.y - (foot.y - top.y) * (i + 1) / 4;
        ctx.fillRect(foot.x - w / 2 + i * 0.6, y2, w - i * 1.2, y1 - y2);
      }
      ctx.fillStyle = "#ffe9a8";
      ctx.beginPath(); ctx.arc(top.x, top.y, clamp(7 * s, 2, 10), 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === "boat") {
      const w = clamp(34 * s, 3, 40);
      ctx.fillStyle = "#f4f7f9";
      ctx.beginPath(); ctx.moveTo(foot.x, foot.y - w * 0.9); ctx.lineTo(foot.x, foot.y);
      ctx.lineTo(foot.x + w * 0.55, foot.y); ctx.fill();
      ctx.fillStyle = "#8c4a3a"; ctx.fillRect(foot.x - w * 0.5, foot.y, w, w * 0.18);
    }
  }
}

function drawRings(cam) {
  if (!sortie) return;
  sortie.def.rings.forEach((ring, i) => {
    const p = project(cam, ring.x, ring.z, ring.alt);
    if (!p) return;
    const r = clamp(72 * p.s, 7, 230);
    const isNext = i === sortie.next, done = i < sortie.next;
    ctx.save();
    ctx.lineWidth = clamp(9 * p.s, 2.5, 15);
    ctx.strokeStyle = done ? "rgba(87,196,106,0.5)" : isNext ? "#ffd75e" : "rgba(255,150,60,0.85)";
    ctx.shadowColor = isNext ? "#ffb52e" : "transparent"; ctx.shadowBlur = isNext ? 26 : 0;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.94, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
    // Chevrons pointing through the ring.
    ctx.fillStyle = isNext ? "#ffd75e" : "rgba(255,170,80,0.9)";
    ctx.font = `bold ${clamp(30 * p.s, 11, 40)}px Verdana`; ctx.textAlign = "center";
    ctx.fillText(done ? "✓" : String(i + 1), p.x, p.y + clamp(11 * p.s, 4, 14));
    ctx.restore();
    if (isNext) { // light pillar so the target reads from far off
      const foot = project(cam, ring.x, ring.z, Math.max(Terrain.heightAt(ring.x, ring.z), 0));
      if (foot) {
        ctx.strokeStyle = "rgba(255,215,94,0.35)"; ctx.lineWidth = clamp(5 * p.s, 1.5, 7);
        ctx.setLineDash([10, 12]);
        ctx.beginPath(); ctx.moveTo(p.x, p.y + r); ctx.lineTo(foot.x, foot.y); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  });
  // Off-screen arrow to the next ring.
  const t = sortie.target;
  if (t) {
    const p = project(cam, t.x, t.z, t.alt);
    if (!p || p.x < 30 || p.x > W - 30 || p.y < 70 || p.y > H - 170) {
      const bearing = Math.atan2(t.x - plane.x, -(t.z - plane.z));
      let rel = bearing - plane.heading;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const ax = W / 2 + Math.sin(rel) * 330, ay = 150 - Math.cos(rel) * 46;
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(rel);
      ctx.fillStyle = "#ffd75e";
      ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(13, 12); ctx.lineTo(0, 4); ctx.lineTo(-13, 12); ctx.fill();
      ctx.restore();
    }
  }
}

// The Moth, drawn large from behind: fuselage, wing, tail, spinning prop,
// courier satchel stripe and registration. Banks and pitches with the plane.
function drawPlane() {
  const cx = W / 2, cy = H * 0.60 + Math.sin(simTime * 2.1) * 2.5;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(plane.bank * 0.82);
  const squash = 1 - Math.abs(plane.pitch) * 0.28;
  ctx.scale(1, squash);
  // Shadow-side wing then lit wing.
  const wing = (dir) => {
    ctx.beginPath();
    ctx.moveTo(dir * 26, -6); ctx.lineTo(dir * 252, 26); ctx.lineTo(dir * 262, 48);
    ctx.lineTo(dir * 40, 30); ctx.closePath();
    const g = ctx.createLinearGradient(dir * 20, 0, dir * 260, 40);
    g.addColorStop(0, "#e8b23a"); g.addColorStop(1, "#c96f2e");
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = "rgba(90,50,10,0.55)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#2e6fb8"; ctx.fillRect(dir > 0 ? 196 : -252, 17, 56, 20); // tip band
    ctx.fillStyle = dir > 0 ? "#57c46a" : "#ff5a4a";                    // nav lights
    ctx.beginPath(); ctx.arc(dir * 258, 40, 6, 0, Math.PI * 2); ctx.fill();
  };
  wing(-1); wing(1);
  // Tailplane and fin.
  ctx.fillStyle = "#d99a30";
  ctx.beginPath(); ctx.moveTo(-96, 86); ctx.lineTo(96, 86); ctx.lineTo(74, 108); ctx.lineTo(-74, 108); ctx.fill();
  ctx.fillStyle = "#2e6fb8";
  ctx.beginPath(); ctx.moveTo(-9, 108); ctx.lineTo(0, 34); ctx.lineTo(13, 108); ctx.fill();
  ctx.fillStyle = "#ffd75e"; ctx.font = "bold 13px Verdana"; ctx.textAlign = "center";
  ctx.fillText("SKY-1", 1, 96);
  // Fuselage body tapering to the tail.
  const body = ctx.createLinearGradient(-46, 0, 46, 0);
  body.addColorStop(0, "#b57a28"); body.addColorStop(0.42, "#f4c95c");
  body.addColorStop(0.62, "#ffe29a"); body.addColorStop(1, "#b57a28");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -96);
  ctx.bezierCurveTo(40, -88, 48, -30, 40, 34);
  ctx.bezierCurveTo(34, 84, 16, 112, 0, 114);
  ctx.bezierCurveTo(-16, 112, -34, 84, -40, 34);
  ctx.bezierCurveTo(-48, -30, -40, -88, 0, -96);
  ctx.fill(); ctx.strokeStyle = "rgba(90,50,10,0.5)"; ctx.stroke();
  // Courier stripe + satchel emblem.
  ctx.fillStyle = "#2e6fb8"; ctx.fillRect(-41, 6, 82, 15);
  ctx.fillStyle = "#fff"; ctx.font = "bold 12px Verdana";
  ctx.fillText("✉ SKYLANE POST", 0, 18);
  // Canopy glass with a sky reflection.
  const glass = ctx.createLinearGradient(0, -86, 0, -18);
  glass.addColorStop(0, "#bfe6ff"); glass.addColorStop(0.55, "#4a90c4"); glass.addColorStop(1, "#27567e");
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.ellipse(0, -52, 27, 40, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#7a5210"; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.beginPath(); ctx.ellipse(-10, -70, 8, 20, -0.35, 0, Math.PI * 2); ctx.fill();
  // Pilot helmet silhouette.
  ctx.fillStyle = "#5b3a22";
  ctx.beginPath(); ctx.arc(0, -44, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#c93b32"; ctx.beginPath(); ctx.arc(0, -50, 13.5, Math.PI, Math.PI * 2); ctx.fill();
  // Propeller blur disc at the nose.
  ctx.save(); ctx.translate(0, -98);
  ctx.fillStyle = "rgba(30,30,34,0.20)";
  ctx.beginPath(); ctx.ellipse(0, 0, 92, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(Math.sin(plane.propAngle) * 0.16);
  ctx.fillStyle = "rgba(40,32,24,0.75)";
  ctx.beginPath(); ctx.ellipse(0, 0, 90, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#8c2f26";
  ctx.beginPath(); ctx.arc(0, -98, 10, 0, Math.PI * 2); ctx.fill();
  // Fixed gear legs and wheels.
  ctx.strokeStyle = "#4a4a4a"; ctx.lineWidth = 6; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-30, 44); ctx.lineTo(-58, 92); ctx.moveTo(30, 44); ctx.lineTo(58, 92); ctx.stroke();
  ctx.fillStyle = "#22262b";
  for (const sx of [-62, 62]) { ctx.beginPath(); ctx.ellipse(sx, 98, 13, 17, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

// ---- screens ---------------------------------------------------------------
function panel(x, y, w, h) {
  ctx.fillStyle = "rgba(9,17,25,0.86)"; Hud.roundRect(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = "#c8a24a"; ctx.lineWidth = 2; ctx.stroke();
}
function drawTitle() {
  ctx.save(); ctx.textAlign = "center";
  ctx.font = "900 74px Verdana";
  ctx.fillStyle = "rgba(9,17,25,0.55)"; ctx.fillText("SKYLANE COURIER", W / 2 + 3, 123);
  ctx.fillStyle = "#ffd75e"; ctx.fillText("SKYLANE COURIER", W / 2, 120);
  ctx.font = "bold 20px Verdana"; ctx.fillStyle = "#eaf6ff";
  ctx.fillText("Fly the island post in the little yellow Moth — thread the rings, mind the fuel, land her home.", W / 2, 156);
  panel(W / 2 - 430, 196, 860, 300);
  ctx.textAlign = "left";
  Missions.BOARD.forEach((m, i) => {
    const y = 252 + i * 82;
    ctx.fillStyle = "#ffd75e"; ctx.font = "900 25px Verdana";
    ctx.fillText(m.name, W / 2 - 392, y);
    ctx.fillStyle = "#57c46a"; ctx.textAlign = "right";
    ctx.fillText(m.pay + " cr", W / 2 + 392, y); ctx.textAlign = "left";
    ctx.fillStyle = "#d7ecfa"; ctx.font = "17px Verdana";
    ctx.fillText(m.brief, W / 2 - 392, y + 30);
    ctx.fillStyle = "#9fc4dc"; ctx.font = "bold 15px Verdana";
    ctx.fillText("press " + (i + 1), W / 2 - 392, y + 54);
  });
  ctx.textAlign = "center"; ctx.fillStyle = "#eaf6ff"; ctx.font = "bold 17px Verdana";
  ctx.fillText("SHIFT throttle · S/↓ climb · W/↑ dive · A D / ← → bank · SPACE boost · C camera · M sound", W / 2, 548);
  ctx.fillStyle = "#9fc4dc"; ctx.font = "15px Verdana";
  ctx.fillText("Stall below ~47 kt if you haul the nose up. Gentle, wings-level, on the strip = paid in full.", W / 2, 576);
  if (totalPay) { ctx.fillStyle = "#ffd75e"; ctx.font = "bold 19px Verdana"; ctx.fillText("Career earnings: " + totalPay + " cr", W / 2, 612); }
  ctx.restore();
}
function drawDebrief() {
  panel(W / 2 - 360, 170, 720, 340);
  ctx.save(); ctx.textAlign = "center";
  ctx.fillStyle = plane.crashed ? "#ff5a4a" : "#ffd75e"; ctx.font = "900 42px Verdana";
  ctx.fillText(plane.crashed ? "THE MOTH IS DOWN" : "SORTIE COMPLETE", W / 2, 238);
  ctx.fillStyle = "#eaf6ff"; ctx.font = "19px Verdana";
  const lines = [
    sortie.def.name,
    `Rings threaded ${sortie.ringsHit}/${sortie.def.rings.length} · time ${Math.floor(sortie.time / 60)}:${String(Math.floor(sortie.time % 60)).padStart(2, "0")}`,
    `Fuel left ${Math.round(plane.fuel)}% · hull ${Math.round(plane.hull)}%`,
    plane.lastLanding || "",
  ];
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 292 + i * 36));
  ctx.fillStyle = "#57c46a"; ctx.font = "900 30px Verdana";
  ctx.fillText("Paid " + sortie.paid + " cr · career " + totalPay + " cr", W / 2, 452);
  ctx.fillStyle = "#9fc4dc"; ctx.font = "bold 16px Verdana";
  ctx.fillText(plane.crashed ? "press R for a fresh Moth" : "press ENTER for the courier board", W / 2, 488);
  ctx.restore();
}

// ---- loop -------------------------------------------------------------------
function readInput() {
  return {
    pitch: (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0),
    bank: (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0),
    throttleDelta: (keys.ShiftLeft || keys.ShiftRight ? 1 : 0) - (keys.ControlLeft || keys.ControlRight ? 1 : 0),
    boost: !!keys.Space,
  };
}
let wasAirborne = false;
function update(dt) {
  if (screen !== "flying" || paused) return;
  const wind = sortie && sortie.def.wind ? Math.sin(simTime * 0.7) * sortie.def.wind * dt : 0;
  plane.x += wind;
  const wasGround = plane.onGround;
  plane.step(dt, readInput());
  if (wasGround && !plane.onGround) flash("Airborne — chase the gold ring", 2.2);
  if (!wasGround && plane.onGround) {
    Sound.thump(); flash(plane.lastLanding || "Touchdown", 3);
    const r = Terrain.RUNWAY;
    const home = Math.abs(plane.x - r.x) < r.wid + 60 && Math.abs(plane.z - r.z) < r.len / 2 + 120;
    if (sortie && !sortie.target && home && plane.speed < 26) finishSortie();
  }
  if (plane.crashed && screen === "flying") { sortie.paid = 0; screen = "debrief"; }
  if (sortie) {
    const ev = sortie.update(dt, plane);
    if (ev === "ring") { Sound.ring(); flash(`Ring ${sortie.ringsHit}/${sortie.def.rings.length} ✓`, 1.8); }
    if (ev === "rings-complete") { Sound.fanfare(); flash("All rings! Land on the home strip", 3.4); }
  }
  if (plane.stalled && Math.floor(simTime * 2) !== Math.floor((simTime - dt) * 2)) Sound.horn();
  Sound.update(plane);
  wasAirborne = !plane.onGround; void wasAirborne;
}
function finishSortie() {
  sortie.done = true;
  sortie.paid = sortie.score(plane);
  totalPay += sortie.paid;
  plane.fuel = 100; plane.hull = Math.min(100, plane.hull + 25);
  Sound.fanfare();
  screen = "debrief";
}
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  simTime += dt;
  if (!shot) update(dt);
  const cam = camera();
  drawSky(cam); drawTerrain(cam); drawRunway(cam); drawProps(cam); drawRings(cam);
  drawPlane();
  if (screen === "flying") Hud.draw(ctx, W, H, plane, sortie, simTime < messageUntil ? message : "");
  if (screen === "title") drawTitle();
  if (screen === "debrief") { Hud.draw(ctx, W, H, plane, sortie, ""); drawDebrief(); }
  if (paused) {
    ctx.fillStyle = "rgba(9,17,25,0.6)"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#ffd75e"; ctx.font = "900 52px Verdana"; ctx.textAlign = "center";
    ctx.fillText("PAUSED", W / 2, H / 2);
  }
  requestAnimationFrame(frame);
}

// Staged scenes for screenshots (real renders of this same code).
function stage(name) {
  if (name === "title") { screen = "title"; plane.x = 0; plane.z = 1500; plane.alt = 420; plane.heading = 0.25; plane.speed = 52; plane.throttle = 0.8; }
  if (name === "flight") {
    startSortie(0); plane.x = -160; plane.z = 2050; plane.alt = 250; plane.heading = 0.06;
    plane.speed = 54; plane.throttle = 0.82; plane.pitch = 0.08; plane.onGround = false; plane.vs = 4;
  }
  if (name === "rings") {
    startSortie(1); sortie.next = 2; sortie.ringsHit = 2;
    plane.x = -1480; plane.z = -330; plane.alt = 545; plane.heading = -0.5;
    plane.speed = 58; plane.throttle = 0.9; plane.bank = -0.38; plane.pitch = 0.05; plane.onGround = false; plane.vs = 2;
  }
  if (name === "landed") {
    startSortie(0); sortie.next = 5; sortie.ringsHit = 5; sortie.time = 164;
    plane.x = 0; plane.z = 3350; plane.alt = 150; plane.heading = 0.02;
    plane.speed = 34; plane.throttle = 0.3; plane.pitch = 0.12; plane.onGround = false; plane.vs = -2;
    flash("All rings! Land on the home strip", 99);
  }
  simTime = 12;
}
if (shot) stage(shot);
requestAnimationFrame(frame);
