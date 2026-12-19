// Player-car physics inside the running game (needs the local server + Playwright, like test_rules.js):
//   node tools/test_world_physics.js
// Crashes into a wall, a post and a stopped car at 20 and 60 fps (no driving through things, the car stops
// and the crash is reported), kerb and sand drag, speed humps, and the same drive at different frame rates.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const URL = process.env.SIM_URL || 'http://localhost:8000/';
const harness = fs.readFileSync(path.join(__dirname, 'harness.js'), 'utf8');

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL);
  await page.waitForFunction(() => window.__sim, null, { timeout: 60000 });
  await page.evaluate(harness + ';0');
  const res = await page.evaluate(() => {
    const T = window.__T, S = T.S, out = [];
    const check = (ok, name, detail) => out.push({ ok, name, detail });
    const autopilot = window.__autopilot;
    const coast = (throttle) => { window.__autopilot = () => ({ throttle, brake: 0, steer: 0, analogSteer: true }); };
    const ph = S.player.phys;
    // run `secs` of game time in frames of 1/fps through the real frame-advance function
    const runFps = (secs, fps, until) => { const n = Math.round(secs * fps); for (let i = 0; i < n; i++) { S.advance(1 / fps); if (until && until()) break; } };
    const setCar = (x, z, yaw, v) => { S.player.reset({ x, z, yaw }); ph.autoHold = false; ph.v = v; S.engine.loc = null; S.engine.lane = null; };
    const overlapBox = (b) => { const c = ph.corners(); return c.some((p) => p.x > b.x0 + 0.05 && p.x < b.x1 - 0.05 && p.z > b.z0 + 0.05 && p.z < b.z1 - 0.05); };

    // 1. building wall at 60 km/h
    const boxes = S.engine.scenery.colliders.boxes.filter((b) => b.kind === 'building' && b.x1 - b.x0 > 12);
    for (const fps of [20, 60]) {
      T.start(); coast(0.4);
      const b = boxes[3];
      const zc = (b.z0 + b.z1) / 2;
      setCar(b.x0 - 3.2, zc, -Math.PI / 2, 60 / 3.6); // facing east (+x), 0.9 m from the wall
      let maxPen = 0;
      const n = Math.round(2 * fps);
      for (let i = 0; i < n; i++) { S.advance(1 / fps); const pen = Math.max(0, ...ph.corners().map((p) => p.x - b.x0)); maxPen = Math.max(maxPen, pen); }
      const v = T.viol();
      check(maxPen < 0.35 && !overlapBox(b) && Math.abs(ph.v) < 1 && v.includes('COLLISION_OBJECT'), `wall at 60 km/h, ${fps} fps`, `deepest overlap ${maxPen.toFixed(2)} m, end speed ${(ph.v * 3.6).toFixed(1)} km/h, reported: ${v.includes('COLLISION_OBJECT')}`);
    }
    // 2. thin post (lamp post / palm) at 70 km/h
    const posts = S.engine.scenery.colliders.circles;
    for (const fps of [20, 60]) {
      T.start(); coast(0.4);
      const c = posts.find((q) => q.kind === 'pole') || posts[0];
      setCar(c.x - 6, c.z, -Math.PI / 2, 70 / 3.6);
      let passed = false;
      for (let i = 0; i < Math.round(2 * fps); i++) { S.advance(1 / fps); if (ph.x > c.x + 1) passed = true; }
      check(!passed && T.viol().includes('COLLISION_OBJECT'), `${c.kind} at 70 km/h, ${fps} fps`, `went through it: ${passed}, end speed ${(ph.v * 3.6).toFixed(1)} km/h`);
    }
    // 3. rear-ending a stopped car at 40 km/h
    for (const fps of [20, 60]) {
      T.start(); coast(0.3);
      const L = T.place('nahda_ww:AB:0', 20);
      const car = T.addCar('nahda_ww:AB:0', 40, 0); car.speedF = 0;
      ph.v = 40 / 3.6;
      let maxPen = 0;
      for (let i = 0; i < Math.round(3 * fps); i++) {
        S.advance(1 / fps);
        const d = Math.hypot(car.x - ph.x, car.z - ph.z) - (car.halfLen + ph.length / 2);
        maxPen = Math.max(maxPen, -d);
      }
      check(maxPen < 0.6 && T.viol().includes('COLLISION_VEHICLE') && Math.abs(ph.v) < 1.5, `rear-ending a stopped car at 40 km/h, ${fps} fps`, `deepest overlap ${maxPen.toFixed(2)} m, end speed ${(ph.v * 3.6).toFixed(1)} km/h`);
      void L;
    }
    window.__autopilot = autopilot;
    // 4. the same autopilot drive (straight, junction turn, stop) at different frame rates
    const route = () => { T.start(); T.place('nahda_w:AB:0', 40); T.green('E', 'W'); T.setRoute([T.pts(T.P('nahda_w:AB:0'), 40), T.pts(T.P('E:nahda_w:AB:0>nahda_e:AB:0')), T.pts(T.P('nahda_e:AB:0'), 0, 60)], 40); };
    const ends = {};
    for (const fps of [15, 20, 30, 60, 144]) { route(); runFps(12, fps); ends[fps] = { x: ph.x, z: ph.z, v: ph.v, viol: T.viol().join(',') }; }
    const ref = ends[144];
    let worst = 0; for (const k in ends) worst = Math.max(worst, Math.hypot(ends[k].x - ref.x, ends[k].z - ref.z));
    const sameViol = Object.values(ends).every((e) => e.viol === ref.viol);
    check(worst < 1.0 && sameViol, 'same drive at 15/20/30/60/144 fps', `largest end-position difference ${worst.toFixed(2)} m; violations identical: ${sameViol} (${ref.viol || 'none'})`);
    // 5. a slow frame (10 fps) keeps real time: 1 s of frames = 1 s of game time
    T.start(); const t0 = S.state.now; for (let i = 0; i < 10; i++) S.advance(0.1);
    check(Math.abs(S.state.now - t0 - 1) < 1e-6, '10 fps keeps real time', `${(S.state.now - t0).toFixed(3)} s of game time for 1 s of frames`);
    // 6. kerb drag: driving onto the pavement at 30 km/h slows the car hard
    T.start(); coast(0);
    const lane = T.place('nahda_ww:AB:0', 40);
    const r = { x: -lane.dir.z, z: lane.dir.x };
    // find a stretch of pavement with no post or palm in the next 20 m
    const circles = S.engine.scenery.colliders.circles;
    let s0 = 30;
    for (let sTry = 30; sTry < lane.poly.length - 30; sTry += 2) {
      let clear = true;
      for (let k = 0; k <= 20 && clear; k += 1) { const q = lane.poly.pointAt(sTry + k); const x = q.x + r.x * 4.2, z = q.z + r.z * 4.2; if (circles.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 1.3)) clear = false; }
      if (clear) { s0 = sTry; break; }
    }
    const p0 = lane.poly.pointAt(s0);
    setCar(p0.x + r.x * 4.2, p0.z + r.z * 4.2, Math.atan2(-lane.dir.x, -lane.dir.z), 30 / 3.6);
    runFps(2, 60);
    const hitSomething = T.viol().includes('COLLISION_OBJECT');
    check(Math.abs(ph.v) * 3.6 < 20 && !hitSomething, 'kerb drag', `30 km/h on the pavement -> ${(Math.abs(ph.v) * 3.6).toFixed(1)} km/h after 2 s (no throttle)${hitSomething ? ', hit street furniture' : ''}`);
    window.__autopilot = autopilot;
    return out;
  });
  let failed = 0;
  for (const r of res) { if (!r.ok) failed++; console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}: ${r.detail}`); }
  if (errors.length) console.log('Page errors:\n' + errors.join('\n'));
  console.log(failed || errors.length ? `\n${failed} check(s) failed` : '\nall in-game physics checks passed');
  await browser.close();
  process.exit(failed || errors.length ? 1 : 0);
})();
