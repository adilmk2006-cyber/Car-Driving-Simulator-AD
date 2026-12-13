// Tiny WebAudio sound effects: indicator relay ticks, horn, engine hum and a feedback chime. No audio files needed.
export class Sfx {
  constructor() { this.ctx = null; this.enabled = true; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(this.ctx.destination);
      // engine hum
      this.eng = this.ctx.createOscillator(); this.eng.type = 'sawtooth';
      this.engF = this.ctx.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 300;
      this.engG = this.ctx.createGain(); this.engG.gain.value = 0;
      this.eng.connect(this.engF); this.engF.connect(this.engG); this.engG.connect(this.master); this.eng.start();
    } catch { this.ctx = null; }
  }
  tick(on) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'square'; o.frequency.value = on ? 2100 : 1500;
    g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.03);
  }
  horn(on) {
    if (!this.ctx || !this.enabled) return;
    if (on && !this.hornNodes) {
      const g = this.ctx.createGain(); g.gain.value = 0.08; g.connect(this.master);
      const a = this.ctx.createOscillator(), b = this.ctx.createOscillator();
      a.type = b.type = 'square'; a.frequency.value = 415; b.frequency.value = 494;
      a.connect(g); b.connect(g); a.start(); b.start();
      this.hornNodes = { a, b, g };
    } else if (!on && this.hornNodes) { this.hornNodes.a.stop(); this.hornNodes.b.stop(); this.hornNodes.g.disconnect(); this.hornNodes = null; }
  }
  // emergency siren: a two-tone wail whose loudness follows distance (0 = off)
  siren(volume) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const want = this.enabled ? Math.max(0, Math.min(1, volume)) : 0;
    if (want > 0.001 && !this.sirenNodes) {
      const g = this.ctx.createGain(); g.gain.value = 0; g.connect(this.master);
      const o = this.ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 700;
      const lfo = this.ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 0.9; // hi-lo every ~0.55 s
      const depth = this.ctx.createGain(); depth.gain.value = 160;
      lfo.connect(depth); depth.connect(o.frequency); o.connect(g); o.start(); lfo.start();
      this.sirenNodes = { o, lfo, g };
    }
    if (this.sirenNodes) {
      this.sirenNodes.g.gain.setTargetAtTime(want * 0.07, t, 0.2);
      if (want <= 0.001 && this.sirenNodes.g.gain.value < 0.002) { this.sirenNodes.o.stop(); this.sirenNodes.lfo.stop(); this.sirenNodes.g.disconnect(); this.sirenNodes = null; }
    }
  }
  engine(speed, throttle, running) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 38 + speed * 2.2 + throttle * 25 - Math.floor(speed / 12) * 12; // crude gear steps
    this.eng.frequency.setTargetAtTime(Math.max(30, f), t, 0.1);
    this.engG.gain.setTargetAtTime(running && this.enabled ? 0.025 + throttle * 0.025 : 0, t, 0.15);
  }
  chime(kind) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const notes = kind === 'good' ? [660, 880] : kind === 'severe' ? [440, 330] : [520, 420];
    notes.forEach((fr, i) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.value = fr;
      g.gain.setValueAtTime(0.0001, t + i * 0.12); g.gain.exponentialRampToValueAtTime(0.09, t + i * 0.12 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.12 + 0.25);
      o.connect(g); g.connect(this.master); o.start(t + i * 0.12); o.stop(t + i * 0.12 + 0.3);
    });
  }
}
