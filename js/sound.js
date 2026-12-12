/* Sounds are synthesized with the Web Audio API — no audio files */
const Sound = (() => {
  'use strict';
  let ctx = null;
  let enabled = true;

  function ac() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function noise(dur, freq, q, gain, t0 = 0) {
    const c = ac();
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(c.destination);
    src.start(c.currentTime + t0);
  }

  function tone(freq, dur, type = 'sine', gain = 0.2, t0 = 0) {
    const c = ac();
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type; o.frequency.value = freq;
    const t = c.currentTime + t0;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }

  const play = (fn) => (...a) => { if (enabled) try { fn(...a); } catch (e) { /* ignore */ } };

  return {
    checker: play(() => { noise(0.07, 1700, 1.4, 0.7); tone(150, 0.09, 'sine', 0.25); }),
    hit: play(() => { noise(0.1, 1200, 1, 0.9); tone(110, 0.18, 'triangle', 0.3); tone(220, 0.12, 'square', 0.05, 0.03); }),
    dice: play(() => { for (let i = 0; i < 7; i++) noise(0.045, 2600 + Math.random() * 1600, 2.5, 0.45, i * 0.075 + Math.random() * 0.03); }),
    click: play(() => tone(660, 0.06, 'sine', 0.08)),
    win: play(() => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.35, 'triangle', 0.18, i * 0.12)); }),
    lose: play(() => { [392, 330, 262].forEach((f, i) => tone(f, 0.4, 'sine', 0.15, i * 0.18)); }),
    setEnabled(v) { enabled = v; },
    get enabled() { return enabled; },
  };
})();
