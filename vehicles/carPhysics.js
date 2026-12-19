// Simple, stable car model: kinematic bicycle model with a grip limit (understeer), automatic gearbox,
// creep, auto-hold, handbrake and speed-sensitive steering. Units: metres, seconds, radians.
import { clamp } from '../core/math2d.js';

const G = 9.81;

export class CarPhysics {
  constructor(opts = {}) {
    this.wheelbase = opts.wheelbase || 2.7;
    this.length = opts.length || 4.6;
    this.width = opts.width || 1.82;
    this.maxSteer = 0.62;
    this.steerRate = 2.0;     // rad/s (keyboard)
    this.returnRate = 3.2;
    this.maxAccel = 3.6;      // m/s^2 at low speed
    this.powerPerMass = 88;   // W/kg  -> top speed ~200 km/h
    this.maxBrake = 8.6;      // m/s^2 on dry asphalt
    this.drag = 0.00058;
    this.roll = 0.14;
    this.engineBrake = 0.35;
    this.reverseMax = 4.5;    // m/s (~16 km/h)
    this.creepSpeed = 1.6;    // m/s (~6 km/h)
    this.reset(0, 0, 0);
  }
  reset(x, z, yaw) {
    this.x = x; this.z = z; this.yaw = yaw;
    this.v = 0; this.steer = 0; this.gear = 'D';
    this.autoHold = false; this.holdTimer = 0; this.revTimer = 0; this.pedalLock = false; this.braking = false;
    this.yawRate = 0; this.latAccel = 0; this.longAccel = 0; this.skid = false;
    this.odometer = 0;
  }
  get speedKmh() { return Math.abs(this.v) * 3.6; }

  // input: {throttle 0..1 (W), brakePedal 0..1 (S), steer -1..1 (+ = left), handbrake bool, analogSteer bool}
  // env: {mu (grip, 1 = dry), autoHoldEnabled}
  step(dt, input, env = {}) {
    const mu = env.mu ?? 0.95;
    const wPedal = input.throttle || 0, sPedal = input.brakePedal || 0;
    // ---- gear logic: W = forward pedal, S = backward pedal (automatic) ----
    // Holding the brake pedal while stopped selects the other direction, but a press that was used to bring
    // the car to a stop never does: at a red light the car stays in gear (and auto-hold engages). To change
    // direction, release the pedal and press it again while stopped.
    let throttle = 0, brake = 0;
    const brakePedal = this.gear === 'D' ? sPedal : wPedal, otherPedal = this.gear === 'D' ? wPedal : sPedal;
    if (brakePedal <= 0.1) this.pedalLock = false;
    else if (Math.abs(this.v) > 0.3) this.pedalLock = true;
    if (this.gear === 'D') {
      throttle = wPedal; brake = sPedal;
      if (sPedal > 0.5 && Math.abs(this.v) < 0.15 && otherPedal === 0 && !this.pedalLock) { this.revTimer += dt; if (this.revTimer > 0.45) { this.gear = 'R'; this.revTimer = 0; this.autoHold = false; } }
      else this.revTimer = 0;
    } else { // R
      throttle = sPedal; brake = wPedal;
      if (wPedal > 0.5 && Math.abs(this.v) < 0.15 && otherPedal === 0 && !this.pedalLock) { this.revTimer += dt; if (this.revTimer > 0.2) { this.gear = 'D'; this.revTimer = 0; this.autoHold = false; } }
      else this.revTimer = 0;
    }
    this.braking = brake > 0.05;
    // ---- auto hold ----
    if (env.autoHoldEnabled !== false) {
      if (Math.abs(this.v) < 0.05 && brake > 0.2) { this.holdTimer += dt; if (this.holdTimer > 0.6) this.autoHold = true; }
      else this.holdTimer = 0;
      if (throttle > 0.05) this.autoHold = false;
    } else this.autoHold = false;

    // ---- steering ----
    const sp = Math.abs(this.v);
    // Speed-sensitive steering: full lock gives at most ~5.5 m/s^2 of lateral acceleration on the keyboard
    // (a gentle, controllable car at speed) and up to ~8 m/s^2 with an analogue stick.
    const latCap = input.analogSteer ? 8.0 : 5.5;
    const maxSteerV = Math.min(this.maxSteer, Math.atan((latCap * this.wheelbase) / Math.max(1, sp * sp)));
    const target = clamp(input.steer || 0, -1, 1) * maxSteerV;
    if (input.analogSteer) this.steer += clamp(target - this.steer, -6 * dt, 6 * dt);
    else {
      const returning = Math.abs(target) < Math.abs(this.steer) || Math.sign(target) !== Math.sign(this.steer);
      // reach full (speed-limited) lock in ~0.35 s; centre a little faster
      const base = Math.max(0.12, Math.min(this.steerRate, maxSteerV / 0.35));
      const rate = (returning ? base * 1.6 : base) * dt;
      this.steer += clamp(target - this.steer, -rate, rate);
    }
    // never hold more lock than the current speed allows (e.g. after accelerating out of a turn)
    if (!input.analogSteer && Math.abs(this.steer) > maxSteerV * 1.05) this.steer -= Math.sign(this.steer) * Math.min(Math.abs(this.steer) - maxSteerV, 1.5 * dt);
    this.steer = clamp(this.steer, -this.maxSteer, this.maxSteer);

    // ---- longitudinal ----
    const dirSign = this.gear === 'D' ? 1 : -1;
    let aDrive = 0;
    if (throttle > 0) {
      if (this.gear === 'D') aDrive = throttle * Math.min(this.maxAccel, this.powerPerMass / Math.max(1, sp));
      else aDrive = -throttle * 2.4 * (this.v > -this.reverseMax ? 1 : 0);
    } else if (brake === 0 && !this.autoHold && !input.handbrake) {
      // automatic-gearbox creep
      if (this.gear === 'D' && this.v < this.creepSpeed) aDrive = 0.7;
      if (this.gear === 'R' && this.v > -this.creepSpeed * 0.7) aDrive = -0.6;
    }
    // resistive decelerations (always oppose motion)
    let aResist = this.drag * this.v * this.v + this.roll;
    if (throttle === 0) aResist += this.engineBrake * (sp > 2 ? 1 : 0);
    aResist += brake * this.maxBrake * Math.min(1, mu / 0.95);
    if (input.handbrake) aResist += 5.5 * Math.min(1, mu / 0.95);
    const prevV = this.v;
    let v = this.v + aDrive * dt;
    const dec = aResist * dt;
    if (v > 0) v = Math.max(0, v - dec); else if (v < 0) v = Math.min(0, v + dec);
    this.v = v;
    if (this.autoHold) this.v = 0;
    if (this.gear === 'D' && this.v < 0 && aDrive >= 0) this.v = 0; // no rolling back in D (flat world)
    if (this.gear === 'R' && this.v > 0 && aDrive <= 0) this.v = 0;
    this.longAccel = (this.v - prevV) / dt;
    void dirSign;

    // ---- lateral: bicycle model with grip limit ----
    let k = Math.tan(this.steer) / this.wheelbase;
    const limit = mu * G * 0.92 * (input.handbrake ? 0.75 : 1);
    this.skid = false;
    if (sp > 0.5 && Math.abs(this.v * this.v * k) > limit) { k = Math.sign(k) * limit / (this.v * this.v); this.skid = true; }
    this.yawRate = this.v * k;
    if (input.handbrake && sp > 4) this.yawRate *= 1.25;
    this.latAccel = this.v * this.yawRate;
    this.yaw += this.yawRate * dt;
    const dx = -Math.sin(this.yaw) * this.v * dt, dz = -Math.cos(this.yaw) * this.v * dt;
    this.x += dx; this.z += dz;
    this.odometer += Math.hypot(dx, dz);
  }

  // Corners of the car footprint (for collisions)
  corners(margin = 0) {
    const hl = this.length / 2 + margin, hw = this.width / 2 + margin;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    return [[hl, -hw], [hl, hw], [-hl, hw], [-hl, -hw]].map(([f, r]) => ({ x: this.x + fx * f + rx * r, z: this.z + fz * f + rz * r }));
  }
}
