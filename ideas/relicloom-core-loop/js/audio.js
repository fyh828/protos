// All sound is synthesised with WebAudio. Nothing plays before unlock(), which the start
// button calls (browsers block audio until the first user gesture).
export class Sfx {
  constructor() { this.ctx = null; this.master = null; this.noiseBuf = null; this.lastTick = 0; }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  get ok() { return !!this.ctx && this.ctx.state === 'running'; }

  env(gainNode, t0, attack, dur, peak) {
    const g = gainNode.gain;
    g.setValueAtTime(0.0001, t0);
    g.linearRampToValueAtTime(peak, t0 + attack);
    g.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }

  tone(freq, dur, o = {}) {
    if (!this.ok) return;
    const t0 = this.ctx.currentTime + (o.delay || 0);
    const osc = this.ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(o.freqEnd, t0 + dur);
    const g = this.ctx.createGain();
    this.env(g, t0, o.attack ?? 0.005, dur, o.gain ?? 0.2);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, o = {}) {
    if (!this.ok) return;
    const t0 = this.ctx.currentTime + (o.delay || 0);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = o.filter || 'bandpass';
    f.frequency.setValueAtTime(o.freq || 1000, t0);
    if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(o.freqEnd, t0 + dur);
    f.Q.value = o.q ?? 1;
    const g = this.ctx.createGain();
    this.env(g, t0, o.attack ?? 0.002, dur, o.gain ?? 0.2);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + dur + 0.05);
  }

  pick() { this.tone(620, 0.09, { type: 'triangle', freqEnd: 930, gain: 0.12 }); }
  place() {
    this.noise(0.045, { filter: 'highpass', freq: 2500, gain: 0.35 });
    this.tone(190, 0.08, { freqEnd: 110, gain: 0.25 });
  }
  reject() {
    this.tone(210, 0.09, { type: 'square', gain: 0.06 });
    this.tone(150, 0.13, { type: 'square', gain: 0.06, delay: 0.1 });
  }
  rotate() { this.noise(0.03, { freq: 3500, q: 3, gain: 0.15 }); }
  tick() {
    const now = performance.now();
    if (now - this.lastTick < 35) return;
    this.lastTick = now;
    this.noise(0.014, { freq: 4800, q: 2.5, gain: 0.1 });
  }
  chime() { this.tone(1320, 0.4, { gain: 0.05 }); this.tone(1980, 0.3, { gain: 0.025 }); }
  bell() {
    [1, 2.76, 5.4, 8.93].forEach((m, i) => this.tone(640 * m, 1.8 / (i + 1), { gain: 0.16 / (i + 1), attack: 0.002 }));
  }
  jam() {
    this.noise(0.55, { freq: 260, q: 4, gain: 0.45 });
    this.tone(68, 0.5, { type: 'sawtooth', gain: 0.07 });
  }
  success() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 1.5, { type: 'triangle', gain: 0.09, delay: i * 0.09 }));
  }
  whoosh() { this.noise(0.9, { freq: 500, freqEnd: 2600, q: 0.8, gain: 0.18, attack: 0.2 }); }
  awaken() {
    [392, 493.88, 587.33, 783.99, 987.77].forEach((f, i) => this.tone(f, 2.2, { gain: 0.07, delay: i * 0.12, attack: 0.05 }));
    this.tone(1567.98, 1.6, { gain: 0.03, delay: 0.65 });
  }
}
