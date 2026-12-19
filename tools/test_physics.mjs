// Car physics checks (no browser needed): node tools/test_physics.mjs
// Drives vehicles/carPhysics.js the way main.js does (120 Hz sub-steps inside each frame) and checks that
// acceleration, braking, steering, grip and stability are realistic and do not depend on the frame rate.
import { CarPhysics } from '../vehicles/carPhysics.js';

const PHYS_DT = 1 / 120;
let failed = 0;
const check = (ok, name, detail) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const kmh = (v) => v * 3.6;

// one frame of length dt, split into sub-steps exactly like main.js
function frame(car, dt, inp, env = {}) {
  const n = Math.max(1, Math.ceil(dt / PHYS_DT));
  for (let i = 0; i < n; i++) car.step(dt / n, inp, env);
}
function fresh() { const c = new CarPhysics({ wheelbase: 2.7, length: 4.6, width: 1.82 }); return c; }
// run a scripted drive at a given frame rate; script(t) -> input
function drive(fps, seconds, script, jitter = 0) {
  const car = fresh();
  let t = 0, i = 0, seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  while (t < seconds - 1e-9) {
    let dt = 1 / fps; if (jitter) dt *= 1 + (rnd() - 0.5) * 2 * jitter;
    dt = Math.min(dt, seconds - t);
    frame(car, dt, script(jitter ? t : i / fps, car)); // fixed rates: exact frame times (no rounding drift)
    t += dt; i++;
  }
  return car;
}

// ---- 1. acceleration ----
{
  const car = fresh(); let t = 0, t60 = null, t100 = null;
  while (t < 30 && t100 === null) { frame(car, 1 / 60, { throttle: 1 }); t += 1 / 60; if (t60 === null && kmh(car.v) >= 60) t60 = t; if (kmh(car.v) >= 100) t100 = t; }
  check(t100 !== null && t100 > 7 && t100 < 13, '0-100 km/h', `${t100 && t100.toFixed(1)} s (0-60 in ${t60 && t60.toFixed(1)} s; a family car takes about 9-11 s)`);
}

// ---- 2. braking distances (full brake, dry road) ----
for (const v0k of [50, 60, 80, 100]) {
  const car = fresh(); car.v = v0k / 3.6; let d = 0, t = 0;
  while (car.v > 0.01 && t < 20) { const x0 = car.x, z0 = car.z; frame(car, 1 / 60, { brakePedal: 1 }); d += Math.hypot(car.x - x0, car.z - z0); t += 1 / 60; }
  const ideal = (v0k / 3.6) ** 2 / (2 * 0.9 * 9.81); // about 0.9 g on dry asphalt with ABS
  check(Math.abs(d - ideal) / ideal < 0.2, `braking from ${v0k} km/h`, `${d.toFixed(1)} m in ${t.toFixed(1)} s (about ${ideal.toFixed(0)} m at 0.9 g; plus reaction distance in real life)`);
}

// ---- 3. frame-rate independence ----
{
  const script = (t) => t < 4 ? { throttle: 0.8 } : t < 6 ? { throttle: 0.3, steer: 1 } : t < 7 ? { throttle: 0.2 } : t < 9 ? { steer: -1, throttle: 0.2 } : { brakePedal: 0.7 };
  const ref = drive(240, 12, script);
  let worst = 0, worstYaw = 0;
  for (const [fps, jit] of [[20, 0], [30, 0], [60, 0], [144, 0], [45, 0.6]]) {
    const c = drive(fps, 12, script, jit);
    worst = Math.max(worst, Math.hypot(c.x - ref.x, c.z - ref.z));
    worstYaw = Math.max(worstYaw, Math.abs(c.yaw - ref.yaw) * 180 / Math.PI);
  }
  check(worst < 0.5 && worstYaw < 1, 'same drive at 20/30/45(jittery)/60/144 fps', `largest difference ${worst.toFixed(2)} m, ${worstYaw.toFixed(2)} deg after 12 s and ${ref.odometer.toFixed(0)} m`);
}

// ---- 4. stopping and standing still ----
{
  // brake to a stop from 50 km/h and keep holding the pedal (a red light): stays in D, auto-hold engages
  const car = fresh(); car.v = 50 / 3.6;
  for (let i = 0; i < 480; i++) frame(car, 1 / 60, { brakePedal: 1 }, { autoHoldEnabled: true });
  check(car.gear === 'D' && car.v === 0 && car.autoHold, 'holding the brake at a red light', `gear ${car.gear}, speed ${car.v.toFixed(2)}, auto-hold ${car.autoHold ? 'on' : 'off'} (must not slip into reverse)`);
  check(car.braking, 'brake lights while held', `braking flag ${car.braking}`);
  // release, then press and hold again while stopped: now reverse is selected on purpose
  for (let i = 0; i < 30; i++) frame(car, 1 / 60, {}, { autoHoldEnabled: true });
  for (let i = 0; i < 60; i++) frame(car, 1 / 60, { brakePedal: 1 }, { autoHoldEnabled: true });
  check(car.gear === 'R', 'selecting reverse on purpose', `release and hold S again while stopped -> gear ${car.gear}`);
  // reverse, stop with W and keep holding: stays in R; release and press again -> D
  for (let i = 0; i < 120; i++) frame(car, 1 / 60, { brakePedal: 1 });
  for (let i = 0; i < 120; i++) frame(car, 1 / 60, { throttle: 1 });
  check(car.gear === 'R' && car.v === 0, 'stopping from reverse with W', `gear ${car.gear}, speed ${car.v.toFixed(2)}`);
  for (let i = 0; i < 10; i++) frame(car, 1 / 60, {});
  for (let i = 0; i < 30; i++) frame(car, 1 / 60, { throttle: 1 });
  check(car.gear === 'D', 'back to drive', `gear ${car.gear}`);
}
{
  const car = fresh(); let drift = 0;
  for (let i = 0; i < 30; i++) frame(car, 1 / 60, { brakePedal: 0.3 }, { autoHoldEnabled: true });
  for (let i = 0; i < 300; i++) { frame(car, 1 / 60, { brakePedal: 0.3 }, { autoHoldEnabled: true }); drift = Math.max(drift, Math.hypot(car.x, car.z)); }
  check(drift === 0 && car.v === 0 && car.autoHold, 'holding the brake lightly from rest', `no movement, auto-hold ${car.autoHold ? 'on' : 'off'}, gear ${car.gear}`);
  for (let i = 0; i < 300; i++) frame(car, 1 / 60, {}, { autoHoldEnabled: true });
  check(car.v === 0 && car.autoHold, 'auto-hold keeps the car still', `speed ${car.v.toFixed(2)} m/s after releasing the brake for 5 s`);
  for (let i = 0; i < 6; i++) frame(car, 1 / 60, { throttle: 0.2 }, { autoHoldEnabled: true }); // a tap on the accelerator releases auto-hold
  for (let i = 0; i < 300; i++) frame(car, 1 / 60, {}, { autoHoldEnabled: true });
  check(Math.abs(kmh(car.v) - 5.8) < 1.5, 'creeping in D with no pedals', `${kmh(car.v).toFixed(1)} km/h (an automatic creeps at walking pace)`);
}

// ---- 5. steering and grip ----
{
  // tightest circle at walking pace (full lock)
  const car = fresh(); car.v = 2;
  for (let i = 0; i < 240; i++) frame(car, 1 / 60, { steer: 1, throttle: 0 });
  const R = Math.abs(car.v / car.yawRate);
  const kerbR = Math.hypot(R + car.width / 2, car.wheelbase + (car.length - car.wheelbase) / 2);
  check(kerbR > 4.8 && kerbR < 6.2, 'turning circle', `kerb-to-kerb radius ${kerbR.toFixed(1)} m (a mid-size car: about 5.3-5.8 m)`);
  // full keyboard lock at 100 km/h stays controllable
  const c2 = fresh(); c2.v = 100 / 3.6; let maxLat = 0;
  for (let i = 0; i < 180; i++) { frame(c2, 1 / 60, { steer: 1, throttle: 0.4 }); maxLat = Math.max(maxLat, Math.abs(c2.latAccel)); }
  check(maxLat < 6.5, 'full lock at 100 km/h (keyboard)', `peak lateral acceleration ${maxLat.toFixed(1)} m/s^2 (gentle and controllable)`);
  // grip limit with an analogue stick
  const c3 = fresh(); c3.v = 90 / 3.6; let maxLat3 = 0;
  for (let i = 0; i < 180; i++) { frame(c3, 1 / 60, { steer: 1, analogSteer: true, throttle: 0.5 }); maxLat3 = Math.max(maxLat3, Math.abs(c3.latAccel)); }
  check(maxLat3 <= 0.95 * 9.81 * 0.92 + 0.05, 'grip limit (analogue full lock at 90 km/h)', `peak ${maxLat3.toFixed(1)} m/s^2 (steering assist keeps it just under the tyres' grip)`);
  // lower grip on sand
  const c4 = fresh(); c4.v = 50 / 3.6; let maxLat4 = 0;
  for (let i = 0; i < 120; i++) { frame(c4, 1 / 60, { steer: 1, analogSteer: true }, { mu: 0.6 }); maxLat4 = Math.max(maxLat4, Math.abs(c4.latAccel)); }
  check(maxLat4 < 0.6 * 9.81, 'less grip on sand', `peak ${maxLat4.toFixed(1)} m/s^2`);
}

// ---- 6. reverse and handbrake ----
{
  const car = fresh();
  for (let i = 0; i < 60; i++) frame(car, 1 / 60, { brakePedal: 1 });
  for (let i = 0; i < 600; i++) frame(car, 1 / 60, { brakePedal: 1 });
  check(car.gear === 'R' && kmh(-car.v) <= 16.5 && car.v < -1, 'reverse', `gear ${car.gear}, ${kmh(-car.v).toFixed(1)} km/h backwards (limited to about 16)`);
  const c2 = fresh(); c2.v = 30 / 3.6; let t = 0;
  while (c2.v > 0.01 && t < 10) { frame(c2, 1 / 60, { handbrake: true }); t += 1 / 60; }
  check(t < 2.5, 'handbrake stops the car', `from 30 km/h in ${t.toFixed(1)} s`);
}

// ---- 7. robustness: random inputs and frame times, no NaN, speed stays bounded ----
{
  const car = fresh(); let seed = 11, bad = false, vmax = 0;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let inp = {};
  for (let i = 0; i < 40000; i++) {
    if (i % 30 === 0) inp = { throttle: rnd() < 0.5 ? rnd() : 0, brakePedal: rnd() < 0.3 ? rnd() : 0, steer: rnd() * 2 - 1, handbrake: rnd() < 0.05, analogSteer: rnd() < 0.5 };
    frame(car, 0.002 + rnd() * 0.1, inp, { mu: rnd() < 0.2 ? 0.6 : 0.95 });
    if (![car.x, car.z, car.v, car.yaw, car.steer].every(Number.isFinite)) { bad = true; break; }
    vmax = Math.max(vmax, Math.abs(car.v));
  }
  check(!bad && vmax < 70, 'random driving for 40,000 frames', bad ? 'NaN/Infinity appeared' : `no invalid numbers, top speed ${kmh(vmax).toFixed(0)} km/h`);
}

console.log(failed ? `\n${failed} check(s) failed` : '\nall physics checks passed');
process.exit(failed ? 1 : 0);
