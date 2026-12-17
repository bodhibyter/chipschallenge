/**
 * Procedural WebAudio sound design. No audio files: every effect is synthesised
 * from oscillators and filtered noise so the game stays self-contained.
 */
export class GameAudio {
  constructor({ muted = false } = {}) {
    this.muted = muted;
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.ambientStarted = false;
    this.ambientNodes = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(this.ctx.destination);

    // One second of white noise reused for splashes, scrapes, and whooshes.
    const sr = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, sr, sr);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sr; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;

    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this._startAmbient();
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.55, now, 0.03);
    }
  }

  toggleMuted() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _startAmbient() {
    if (this.ambientStarted || !this.ctx) return;
    this.ambientStarted = true;
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.value = 0.03;
    bus.connect(this.master);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240;
    filter.Q.value = 1.5;
    filter.connect(bus);

    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 55;
    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 82.41;
    const gainA = ctx.createGain();
    gainA.gain.value = 0.55;
    const gainB = ctx.createGain();
    gainB.gain.value = 0.35;
    oscA.connect(gainA).connect(filter);
    oscB.connect(gainB).connect(filter);

    // A slow LFO breathes across the filter cutoff.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain).connect(filter.frequency);

    oscA.start();
    oscB.start();
    lfo.start();
    this.ambientNodes = { oscA, oscB, lfo, bus };
  }

  _tone({
    freq = 440, endFreq = null, duration = 0.15, type = 'sine', gain = 0.1,
    attack = 0.006, delay = 0, pan = 0, filterFreq = null,
  }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    let node = osc;
    if (filterFreq) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      osc.connect(filter);
      node = filter;
    }
    node.connect(amp);
    if (pan && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      amp.connect(panner).connect(this.master);
    } else {
      amp.connect(this.master);
    }
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  _noise({
    duration = 0.2, gain = 0.08, filterType = 'bandpass', freq = 800, endFreq = null,
    q = 1.2, delay = 0, attack = 0.005, pan = 0,
  }) {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(30, freq), t0);
    filter.Q.value = q;
    if (endFreq) filter.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t0 + duration);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    source.connect(filter).connect(amp);
    if (pan && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      amp.connect(panner).connect(this.master);
    } else {
      amp.connect(this.master);
    }
    source.start(t0);
    source.stop(t0 + duration + 0.03);
  }

  _arp(freqs, { step = 0.075, duration = 0.22, type = 'triangle', gain = 0.1, delay = 0 } = {}) {
    freqs.forEach((freq, i) => {
      this._tone({ freq, duration, type, gain, delay: delay + i * step });
    });
  }

  uiClick() {
    this._tone({ freq: 620, endFreq: 780, duration: 0.06, type: 'triangle', gain: 0.055 });
  }

  select() {
    this._arp([392, 523.25], { step: 0.06, duration: 0.16, type: 'triangle', gain: 0.065 });
    this._noise({ duration: 0.09, gain: 0.025, filterType: 'highpass', freq: 2500 });
  }

  step() {
    this._tone({ freq: 215, endFreq: 145, duration: 0.055, type: 'triangle', gain: 0.05 });
    this._noise({ duration: 0.04, gain: 0.018, filterType: 'bandpass', freq: 1800, q: 0.7 });
  }

  wait() {
    this._tone({ freq: 165, endFreq: 132, duration: 0.09, type: 'sine', gain: 0.045 });
  }

  bump() {
    this._tone({ freq: 125, endFreq: 62, duration: 0.14, type: 'sine', gain: 0.12 });
    this._noise({ duration: 0.09, gain: 0.03, filterType: 'lowpass', freq: 500 });
  }

  chip() {
    this._tone({ freq: 880, duration: 0.13, type: 'sine', gain: 0.1 });
    this._tone({ freq: 1318.5, duration: 0.2, type: 'triangle', gain: 0.085, delay: 0.07 });
    this._tone({ freq: 2637, duration: 0.14, type: 'sine', gain: 0.035, delay: 0.11 });
  }

  key() {
    this._tone({ freq: 1100, duration: 0.24, type: 'triangle', gain: 0.085 });
    this._tone({ freq: 1650, duration: 0.19, type: 'sine', gain: 0.045, delay: 0.02 });
    this._tone({ freq: 2480, duration: 0.14, type: 'sine', gain: 0.03, delay: 0.04 });
  }

  door() {
    this._tone({ freq: 240, endFreq: 620, duration: 0.2, type: 'triangle', gain: 0.075 });
    this._noise({ duration: 0.16, gain: 0.04, filterType: 'bandpass', freq: 1400, q: 2, delay: 0.05 });
    this._tone({ freq: 880, duration: 0.16, type: 'sine', gain: 0.05, delay: 0.13 });
  }

  push() {
    this._tone({ freq: 96, endFreq: 58, duration: 0.22, type: 'sine', gain: 0.12 });
    this._noise({ duration: 0.32, gain: 0.055, filterType: 'bandpass', freq: 260, endFreq: 160, q: 1.4 });
  }

  sink(hazard = 'water') {
    if (hazard === 'water') {
      this._noise({ duration: 0.42, gain: 0.09, filterType: 'lowpass', freq: 1100, endFreq: 380 });
      this._tone({ freq: 300, endFreq: 140, duration: 0.25, type: 'sine', gain: 0.07, delay: 0.06 });
      this._tone({ freq: 460, endFreq: 260, duration: 0.16, type: 'sine', gain: 0.04, delay: 0.18 });
    } else {
      this._noise({ duration: 0.38, gain: 0.075, filterType: 'highpass', freq: 700, endFreq: 2400 });
      this._tone({ freq: 180, endFreq: 85, duration: 0.24, type: 'triangle', gain: 0.06 });
    }
  }

  boot(boot = 'flippers') {
    const notes = {
      flippers: [520, 780, 1040],
      fire: [392, 523.25, 659.25],
      suction: [440, 660, 880],
    }[boot] || [520, 780, 1040];
    this._arp(notes, { step: 0.06, duration: 0.19, type: 'triangle', gain: 0.085 });
    this._tone({ freq: notes[notes.length - 1] * 2, duration: 0.18, type: 'sine', gain: 0.03, delay: 0.16 });
  }

  wade() {
    this._noise({ duration: 0.24, gain: 0.06, filterType: 'bandpass', freq: 700, endFreq: 1200, q: 1.1 });
    this._tone({ freq: 420, endFreq: 260, duration: 0.14, type: 'sine', gain: 0.03 });
  }

  scorch() {
    this._noise({ duration: 0.26, gain: 0.055, filterType: 'bandpass', freq: 1500, endFreq: 650, q: 0.9 });
  }

  teleportOut() {
    this._tone({ freq: 1250, endFreq: 240, duration: 0.22, type: 'sawtooth', gain: 0.045, filterFreq: 2600 });
    this._noise({ duration: 0.2, gain: 0.045, filterType: 'bandpass', freq: 2300, endFreq: 700, q: 2 });
    this._tone({ freq: 740, endFreq: 1720, duration: 0.19, type: 'sine', gain: 0.055, delay: 0.1 });
  }

  teleportArrive() {
    this._arp([1568, 2093, 2637], { step: 0.045, duration: 0.18, type: 'sine', gain: 0.045 });
  }

  glitchMove() {
    this._tone({ freq: 92, endFreq: 110, duration: 0.1, type: 'sawtooth', gain: 0.025, filterFreq: 500 });
    this._noise({ duration: 0.08, gain: 0.02, filterType: 'bandpass', freq: 2200, q: 3 });
  }

  death(cause = 'glitch') {
    this._tone({ freq: 420, endFreq: 52, duration: 0.52, type: 'sawtooth', gain: 0.12, filterFreq: 1600 });
    this._tone({ freq: 190, endFreq: 38, duration: 0.6, type: 'triangle', gain: 0.11, delay: 0.03 });
    this._noise({ duration: 0.45, gain: 0.07, filterType: 'lowpass', freq: 1200, endFreq: 180 });
    if (cause === 'water') {
      this._noise({ duration: 0.4, gain: 0.06, filterType: 'lowpass', freq: 800, endFreq: 240, delay: 0.1 });
    } else if (cause === 'fire') {
      this._noise({ duration: 0.35, gain: 0.06, filterType: 'highpass', freq: 1100, delay: 0.06 });
    } else {
      this._tone({ freq: 1800, endFreq: 300, duration: 0.18, type: 'square', gain: 0.035, delay: 0.12 });
      this._tone({ freq: 2600, endFreq: 420, duration: 0.14, type: 'square', gain: 0.025, delay: 0.22 });
    }
  }

  win() {
    this._arp([392, 523.25, 659.25, 783.99, 1046.5], { step: 0.085, duration: 0.42, type: 'triangle', gain: 0.085 });
    this._tone({ freq: 523.25, duration: 0.9, type: 'sine', gain: 0.065, delay: 0.32, attack: 0.05 });
    this._tone({ freq: 783.99, duration: 0.85, type: 'sine', gain: 0.05, delay: 0.38, attack: 0.05 });
    this._noise({ duration: 0.55, gain: 0.03, filterType: 'highpass', freq: 3200, delay: 0.28 });
  }

  levelStart() {
    this._arp([293.66, 349.23, 440], { step: 0.08, duration: 0.26, type: 'triangle', gain: 0.05 });
  }

  pause() {
    this._arp([440, 349.23, 293.66], { step: 0.07, duration: 0.22, type: 'triangle', gain: 0.05 });
  }
}
