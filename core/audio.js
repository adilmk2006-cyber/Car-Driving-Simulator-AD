// WebAudio sound effects, all synthesised (no audio files): indicator relay ticks, horn, engine (a 4-cylinder
// firing note that follows an automatic gearbox), tyre/road rumble, wind, siren and feedback chimes.
export class Sfx {
  constructor() { this.ctx = null; this.enabled = true; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(this.ctx.destination);
      // engine: firing note + its second harmonic through a low-pass that opens with the throttle
      this.eng = this.ctx.createOscillator(); this.eng.type = 'sawtooth';
      this.eng2 = this.ctx.createOscillator(); this.eng2.type = 'triangle';
      this.eng2G = this.ctx.createGain(); this.eng2G.gain.value = 0.5;
      this.engF = this.ctx.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 300; this.engF.Q.value = 2.5;
      this.engG = this.ctx.createGain(); this.engG.gain.value = 0;
      this.eng.connect(this.engF); this.eng2.connect(this.eng2G); this.eng2G.connect(this.engF);
      this.engF.connect(this.engG); this.engG.connect(this.master); this.eng.start(); this.eng2.start();
      // looping noise for tyre/road rumble (low) and wind (higher band)
      const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
      let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = b * 3.5 + w * 0.15; }
      this.noise = this.ctx.createBufferSource(); this.noise.buffer = buf; this.noise.loop = true;
      this.roadF = this.ctx.createBiquadFilter(); this.roadF.type = 'lowpass'; this.roadF.frequency.value = 320;
      this.roadG = this.ctx.createGain(); this.roadG.gain.value = 0;
      this.windF = this.ctx.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 900; this.windF.Q.value = 0.6;
      this.windG = this.ctx.createGain(); this.windG.gain.value = 0;
      this.noise.connect(this.roadF); this.roadF.connect(this.roadG); this.roadG.connect(this.master);
      this.noise.connect(this.windF); this.windF.connect(this.windG); this.windG.connect(this.master);
      this.noise.start();
      this.rpm = 800;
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
  // speed in m/s, throttle 0..1. A gentle automatic gearbox: rpm rises through each gear, drops at each upshift.
  engine(speed, throttle, running) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, kmh = speed * 3.6;
    const GEARS = [[0, 16], [16, 32], [32, 52], [52, 78], [78, 110], [110, 999]];
    let rpm = 800 + throttle * 700;
    if (kmh > 2) {
      let g = GEARS.findIndex(([lo, hi]) => kmh < hi); if (g < 0) g = GEARS.length - 1;
      const [lo, hi] = GEARS[g], span = Math.min(hi, lo + 40) - lo;
      rpm = 1150 + Math.min(1, (kmh - lo) / span) * 1600 + throttle * 500;
    }
    this.rpm += (rpm - this.rpm) * 0.25;
    const f = (this.rpm / 60) * 2; // 4-stroke, 4 cylinders: two firings per revolution
    this.eng.frequency.setTargetAtTime(f, t, 0.06);
    this.eng2.frequency.setTargetAtTime(f * 2, t, 0.06);
    this.engF.frequency.setTargetAtTime(220 + throttle * 650 + this.rpm * 0.08, t, 0.1);
    const on = running && this.enabled;
    this.engG.gain.setTargetAtTime(on ? 0.022 + throttle * 0.03 : 0, t, 0.15);
    this.roadG.gain.setTargetAtTime(on ? Math.min(0.05, kmh / 1600) : 0, t, 0.2);
    this.windG.gain.setTargetAtTime(on ? Math.min(0.03, (kmh / 140) ** 2 * 0.03) : 0, t, 0.3);
    this.roadF.frequency.setTargetAtTime(220 + kmh * 3, t, 0.2);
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
