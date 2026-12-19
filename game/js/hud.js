// hud.js — lit cockpit instruments: airspeed, altimeter, artificial horizon,
// heading compass, vertical speed, fuel and hull gauges, plus the mission
// banner and off-screen target arrow. Drawn over the chase view.

const Hud = (() => {
  function gauge(ctx, x, y, r, label, value, min, max, unit, redFrom) {
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = "#10161d"; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = "#c8a24a"; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r - 5, 0, Math.PI * 2);
    ctx.fillStyle = "#1b2632"; ctx.fill();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      const hot = redFrom !== undefined && (min + (max - min) * i / 10) >= redFrom;
      ctx.strokeStyle = hot ? "#ff5a4a" : "#e8f2f8"; ctx.lineWidth = i % 5 === 0 ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * (r - 12), y + Math.sin(a) * (r - 12));
      ctx.lineTo(x + Math.cos(a) * (r - 6), y + Math.sin(a) * (r - 6));
      ctx.stroke();
    }
    const f = clamp((value - min) / (max - min), 0, 1);
    const na = Math.PI * 0.75 + f * Math.PI * 1.5;
    ctx.strokeStyle = "#ffd75e"; ctx.lineWidth = 3.5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(na) * (r - 14), y + Math.sin(na) * (r - 14)); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fillStyle = "#ffd75e"; ctx.fill();
    ctx.fillStyle = "#cfe6f5"; ctx.font = "bold 11px Verdana"; ctx.textAlign = "center";
    ctx.fillText(label, x, y + r - 16);
    ctx.fillStyle = "#ffffff"; ctx.font = "bold 15px Verdana";
    ctx.fillText(Math.round(value) + unit, x, y + r + 16);
    ctx.restore();
  }

  function horizon(ctx, x, y, r, pitch, bank) {
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
    ctx.translate(x, y); ctx.rotate(-bank);
    const dy = pitch * r * 1.5;
    ctx.fillStyle = "#3f8fd2"; ctx.fillRect(-r * 2, -r * 2 + dy, r * 4, r * 2);
    ctx.fillStyle = "#8a6238"; ctx.fillRect(-r * 2, dy, r * 4, r * 2);
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-r, dy); ctx.lineTo(r, dy); ctx.stroke();
    ctx.lineWidth = 1.2;
    for (const p of [-0.3, -0.15, 0.15, 0.3]) {
      const w = Math.abs(p) > 0.2 ? r * 0.34 : r * 0.52;
      ctx.beginPath(); ctx.moveTo(-w, dy + p * r * 1.5); ctx.lineTo(w, dy + p * r * 1.5); ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.lineWidth = 3; ctx.strokeStyle = "#c8a24a"; ctx.stroke();
    ctx.strokeStyle = "#ffd75e"; ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.2, y); ctx.lineTo(x - r * 0.12, y + 7);
    ctx.moveTo(x + r * 0.62, y); ctx.lineTo(x + r * 0.2, y); ctx.lineTo(x + r * 0.12, y + 7);
    ctx.stroke();
    ctx.fillStyle = "#cfe6f5"; ctx.font = "bold 11px Verdana"; ctx.textAlign = "center";
    ctx.fillText("ATTITUDE", x, y + r + 16);
    ctx.restore();
  }

  function compass(ctx, cx, y, headingDeg) {
    const w = 420;
    ctx.save();
    ctx.fillStyle = "rgba(10,18,26,0.72)";
    roundRect(ctx, cx - w / 2, y - 16, w, 34, 8); ctx.fill();
    ctx.strokeStyle = "#c8a24a"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.font = "bold 15px Verdana"; ctx.textAlign = "center";
    const names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
    for (let d = -60; d <= 60; d += 15) {
      const deg = ((Math.round(headingDeg / 15) * 15 + d) % 360 + 360) % 360;
      const x = cx + (deg - headingDeg + ((headingDeg - deg + 540) % 360) - 180 + (deg - headingDeg)) * 0 + d * 3.4
        - ((headingDeg % 15) * 3.4);
      ctx.fillStyle = names[deg] ? "#ffd75e" : "#9fc4dc";
      ctx.fillText(names[deg] || String(Math.round(deg / 10)).padStart(2, "0"), x, y + 6);
    }
    ctx.fillStyle = "#ff5a4a";
    ctx.beginPath(); ctx.moveTo(cx - 7, y - 18); ctx.lineTo(cx + 7, y - 18); ctx.lineTo(cx, y - 8); ctx.fill();
    ctx.restore();
  }

  function bar(ctx, x, y, w, label, frac, color) {
    ctx.save();
    ctx.fillStyle = "rgba(10,18,26,0.72)"; roundRect(ctx, x, y, w, 20, 6); ctx.fill();
    ctx.fillStyle = frac < 0.22 ? "#ff5a4a" : color;
    roundRect(ctx, x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), 16, 5); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "bold 12px Verdana"; ctx.textAlign = "left";
    ctx.fillText(label + " " + Math.round(frac * 100) + "%", x + 8, y + 15);
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function draw(ctx, W, H, plane, sortie, message) {
    // Cockpit coaming along the bottom.
    const grad = ctx.createLinearGradient(0, H - 150, 0, H);
    grad.addColorStop(0, "rgba(16,22,29,0)"); grad.addColorStop(0.35, "rgba(16,22,29,0.88)");
    grad.addColorStop(1, "#0c1219");
    ctx.fillStyle = grad; ctx.fillRect(0, H - 150, W, 150);
    gauge(ctx, 92, H - 94, 52, "KNOTS", plane.knots, 0, 180, "", 150);
    horizon(ctx, 232, H - 94, 52, plane.pitch, plane.bank);
    gauge(ctx, 372, H - 94, 52, "ALT FT", plane.feet, 0, 4000, "");
    gauge(ctx, W - 92, H - 94, 52, "VSI", plane.vs * 197, -2000, 2000, "");
    bar(ctx, W - 300, H - 128, 190, "FUEL", plane.fuel / 100, "#e8a33d");
    bar(ctx, W - 300, H - 100, 190, "HULL", plane.hull / 100, "#57c46a");
    // Throttle lever readout.
    ctx.save();
    ctx.fillStyle = "#cfe6f5"; ctx.font = "bold 12px Verdana"; ctx.textAlign = "left";
    ctx.fillText("THR " + Math.round(plane.throttle * 100) + "%", W - 300, H - 140);
    ctx.fillStyle = plane.stalled ? "#ff5a4a" : "#57c46a";
    ctx.fillText(plane.stalled ? "⚠ STALL" : (plane.onGround ? "ON GROUND" : "AIRBORNE"), W - 205, H - 140);
    ctx.restore();
    compass(ctx, W / 2, 34, plane.headingDeg);
    // Mission banner.
    ctx.save();
    ctx.fillStyle = "rgba(10,18,26,0.66)"; roundRect(ctx, 14, 14, 400, 64, 10); ctx.fill();
    ctx.strokeStyle = "#c8a24a"; ctx.stroke();
    ctx.fillStyle = "#ffd75e"; ctx.font = "bold 17px Verdana"; ctx.textAlign = "left";
    ctx.fillText(sortie ? sortie.def.name : "SKYLANE COURIER", 28, 40);
    ctx.fillStyle = "#e8f2f8"; ctx.font = "13px Verdana";
    if (sortie) {
      const t = sortie.target;
      const info = t ? `Ring ${sortie.next + 1}/${sortie.def.rings.length} · ` +
        Math.round(Math.hypot(plane.x - t.x, plane.z - t.z)) + " m · ring alt " + Math.round(t.alt * 3.281) + " ft"
        : "All rings threaded — land on the home strip!";
      ctx.fillText(info, 28, 62);
    } else ctx.fillText("Pick a sortie: press 1, 2 or 3", 28, 62);
    ctx.restore();
    if (message) {
      ctx.save();
      ctx.font = "bold 26px Verdana"; ctx.textAlign = "center";
      ctx.fillStyle = "rgba(10,18,26,0.6)";
      const w = ctx.measureText(message).width + 44;
      roundRect(ctx, W / 2 - w / 2, 92, w, 44, 12); ctx.fill();
      ctx.fillStyle = "#ffd75e"; ctx.fillText(message, W / 2, 122);
      ctx.restore();
    }
  }
  return { draw, roundRect };
})();
