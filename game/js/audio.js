// audio.js — all sound is synthesized with WebAudio: engine drone tied to
// throttle, wind rush tied to speed, ring chime, touchdown thump, stall horn.

const Sound = (() => {
  let ctx = null, engine = null, engineGain = null, wind = null, windGain = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engine = ctx.createOscillator(); engine.type = "sawtooth"; engine.frequency.value = 55;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engine.connect(lp).connect(engineGain).connect(ctx.destination); engine.start();
      const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      wind = ctx.createBufferSource(); wind.buffer = buf; wind.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 700;
      windGain = ctx.createGain(); windGain.gain.value = 0;
      wind.connect(bp).connect(windGain).connect(ctx.destination); wind.start();
      return true;
    } catch (e) { return false; }
  }
  function update(plane) {
    if (!ctx || muted) return;
    engine.frequency.value = 48 + plane.throttle * 95 + plane.speed * 0.25;
    engineGain.gain.value = plane.crashed ? 0 : 0.015 + plane.throttle * 0.05;
    windGain.gain.value = Math.min(0.09, plane.speed / 900);
  }
  function blip(freq, dur, type, vol) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.12, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + dur);
  }
  return {
    ensure, update,
    ring: () => { blip(880, 0.35, "sine", 0.14); setTimeout(() => blip(1318, 0.4, "sine", 0.1), 90); },
    thump: () => blip(72, 0.3, "triangle", 0.22),
    horn: () => blip(392, 0.18, "square", 0.05),
    fanfare: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.45, "triangle", 0.13), i * 130)),
    toggleMute: () => { muted = !muted; if (muted && engineGain) { engineGain.gain.value = 0; windGain.gain.value = 0; } return muted; },
  };
})();
