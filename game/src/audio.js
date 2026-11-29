// All sound is synthesized with WebAudio: cannon booms, splashes, splintering hits,
// coin chimes, hull creaks, gulls, and a slow wash of waves under sparse shanty notes.
// Nothing loads from a file. The context is created on the first user gesture and every
// call is guarded, so a browser with no audio device simply stays silent.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let ambienceStarted = false;
  let noteTimer = 0;

  function unlock() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 0.5;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume();
      if (!ambienceStarted) startAmbience();
    } catch {
      ctx = null;
    }
  }

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * seconds)), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function burst({ seconds, freq, q, gain, type = 'lowpass', sweepTo = null }) {
    if (!ctx) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(seconds);
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, ctx.currentTime + seconds);
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
      src.connect(filter).connect(g).connect(master);
      src.start();
    } catch { /* silent */ }
  }

  function tone({ freq, seconds, gain, type = 'sine', slideTo = null, delay = 0 }) {
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      osc.type = type;
      const t0 = ctx.currentTime + delay;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
      osc.connect(g).connect(master);
      osc.start(t0);
      osc.stop(t0 + seconds + 0.05);
    } catch { /* silent */ }
  }

  function startAmbience() {
    ambienceStarted = true;
    try {
      // Waves: looping filtered noise breathing in and out.
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(3);
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      const g = ctx.createGain();
      g.gain.value = 0.05;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.09;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.025;
      lfo.connect(lfoGain).connect(g.gain);
      src.connect(filter).connect(g).connect(master);
      src.start();
      lfo.start();
    } catch { /* silent */ }
  }

  /** Sparse shanty notes while sailing; call once a frame with the frame's dt. */
  function tick(dt, sailing) {
    if (!ctx || muted || !sailing) return;
    noteTimer -= dt;
    if (noteTimer > 0) return;
    noteTimer = 1.6 + Math.random() * 2.4;
    const scale = [196, 220, 247, 294, 330, 392];
    const freq = scale[Math.floor(Math.random() * scale.length)];
    tone({ freq, seconds: 0.5, gain: 0.035, type: 'triangle' });
    if (Math.random() < 0.4) tone({ freq: freq * 1.5, seconds: 0.4, gain: 0.02, type: 'triangle', delay: 0.28 });
  }

  return {
    unlock,
    tick,
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    isMuted: () => muted,
    cannon() {
      burst({ seconds: 0.55, freq: 900, q: 0.6, gain: 0.5, sweepTo: 90 });
      tone({ freq: 68, seconds: 0.5, gain: 0.4, slideTo: 38 });
    },
    enemyCannon(distance) {
      const gain = Math.max(0.04, 0.3 - distance / 4000);
      burst({ seconds: 0.5, freq: 500, q: 0.6, gain, sweepTo: 80 });
    },
    hit() {
      burst({ seconds: 0.3, freq: 1400, q: 1.2, gain: 0.32, type: 'bandpass', sweepTo: 300 });
      tone({ freq: 110, seconds: 0.25, gain: 0.25, slideTo: 60 });
    },
    splash() {
      burst({ seconds: 0.35, freq: 1600, q: 0.8, gain: 0.12, type: 'bandpass', sweepTo: 500 });
    },
    coin() {
      tone({ freq: 1180, seconds: 0.12, gain: 0.14, type: 'square' });
      tone({ freq: 1560, seconds: 0.2, gain: 0.12, type: 'square', delay: 0.09 });
    },
    dig() {
      burst({ seconds: 0.25, freq: 700, q: 1, gain: 0.2, type: 'bandpass' });
      tone({ freq: 880, seconds: 0.3, gain: 0.12, type: 'triangle', delay: 0.15 });
      tone({ freq: 1320, seconds: 0.4, gain: 0.1, type: 'triangle', delay: 0.3 });
    },
    sunk() {
      burst({ seconds: 1.2, freq: 600, q: 0.5, gain: 0.35, sweepTo: 60 });
      tone({ freq: 55, seconds: 1.1, gain: 0.3, slideTo: 30 });
    },
    dock() {
      tone({ freq: 392, seconds: 0.25, gain: 0.12, type: 'triangle' });
      tone({ freq: 523, seconds: 0.35, gain: 0.12, type: 'triangle', delay: 0.16 });
    },
    upgrade() {
      tone({ freq: 523, seconds: 0.15, gain: 0.12, type: 'triangle' });
      tone({ freq: 659, seconds: 0.15, gain: 0.12, type: 'triangle', delay: 0.12 });
      tone({ freq: 784, seconds: 0.3, gain: 0.12, type: 'triangle', delay: 0.24 });
    },
    creak() {
      tone({ freq: 90 + Math.random() * 40, seconds: 0.7, gain: 0.05, type: 'sawtooth', slideTo: 70 });
    },
    gull() {
      tone({ freq: 1400, seconds: 0.22, gain: 0.045, type: 'sine', slideTo: 900 });
      tone({ freq: 1300, seconds: 0.2, gain: 0.04, type: 'sine', slideTo: 850, delay: 0.26 });
    },
  };
}
