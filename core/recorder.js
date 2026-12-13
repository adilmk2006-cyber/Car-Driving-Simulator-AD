// Ring buffer of the last few seconds of the world (player, AI cars, pedestrians, signals) for the
// top-down "replay last 10 seconds" view.
export class Recorder {
  constructor({ player, traffic, peds, signals, seconds = 12, hz = 12 }) {
    Object.assign(this, { player, traffic, peds, signals, seconds, hz });
    this.frames = [];
    this.acc = 0;
  }
  reset() { this.frames = []; this.acc = 0; }

  update(dt, now) {
    this.acc += dt;
    if (this.acc < 1 / this.hz) return;
    this.acc = 0;
    const P = this.player;
    const sig = {};
    for (const [id, c] of Object.entries(this.signals.controllers)) {
      const s = {};
      for (const a of c.order) s[a] = c.stateFor(a);
      s.ped = c.pedState();
      sig[id] = s;
    }
    this.frames.push({
      t: now, x: P.x, z: P.z, yaw: P.yaw, v: P.speedKmh, ind: P.hazard ? 'hazard' : P.indicator, gear: P.phys.gear,
      cars: this.traffic.snapshot(), peds: this.peds.snapshot(), sig
    });
    while (this.frames.length && now - this.frames[0].t > this.seconds) this.frames.shift();
  }

  // copy of the last 10 s (plus a short tail if the call happens right at the event)
  capture(now, correct = null) {
    const frames = this.frames.filter((f) => now - f.t <= 10.5);
    return { frames, tEvent: now, correct };
  }
}
