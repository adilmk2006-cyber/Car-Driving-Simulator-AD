// Scripted rule scenarios: drives the player car with an autopilot and checks which violations the
// rules engine reports. Usage: node tools/test_rules.js [scenario,scenario...]
// Needs a local server (python3 -m http.server 8000) and Playwright (npm i playwright).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const URL = process.env.SIM_URL || 'http://localhost:8000/';
const harness = fs.readFileSync(path.join(__dirname, 'harness.js'), 'utf8');
// [] = must be a clean drive; otherwise these rule ids must all be reported
const EXPECT = {
  clean_straight: [], speeding: ['SPEED_OVER_UP_TO_20'], red_light: ['RED_LIGHT'], green_straight: [],
  lane_change_bad: ['NO_INDICATOR_LANE_CHANGE', 'NO_MIRROR_CHECK', 'NO_BLIND_SPOT_CHECK'], lane_change_good: [],
  solid_line: ['SOLID_LINE_LANE_CHANGE'], roundabout_good: [], roundabout_wrong_lane: ['RBT_WRONG_ENTRY_LANE'],
  rbt_inner_left_good: [], rbt_inner_straight_good: [], rbt_inner_no_check: ['RBT_EXIT_FROM_INNER_LANE'],
  roundabout_fail_give_way: ['RBT_FAIL_GIVE_WAY'],
  stop_sign_bad: ['STOP_SIGN', 'NO_INDICATOR_TURN'], stop_sign_good: [], wrong_lane_turn: ['WRONG_LANE_FOR_TURN'],
  wrong_way: ['WRONG_WAY'], pavement: ['DRIVING_ON_PAVEMENT'], tailgating: ['TAILGATING'],
  zebra_ped: ['COLLISION_PEDESTRIAN'], zebra_ped_far: ['PEDESTRIAN_CROSSING'], zebra_stop_ok: [],
  yellow_box: ['YELLOW_BOX'], hazards: ['HAZARD_LIGHTS_MOVING'], seatbelt: ['SEATBELT'], giveway_fail: ['FAIL_GIVE_WAY_JUNCTION'],
  // handbook update
  left_rule_fail: ['FAIL_GIVE_WAY_LEFT'], left_rule_good: [], junction_too_fast: ['JUNCTION_TOO_FAST'],
  no_entry: ['NO_ENTRY'], prohibited_turn: ['PROHIBITED_TURN'], hump_fast: ['HUMP_TOO_FAST'], hump_slow: [],
  stop_on_road: ['STOPPING_ON_ROAD'], stop_near_crossing: ['STOP_NEAR_JUNCTION'], stop_no_stopping: ['NO_STOPPING_ZONE'],
  overtake_good: [], overtake_oncoming: ['UNSAFE_OVERTAKE'], overtake_near_junction: ['OVERTAKE_PROHIBITED_PLACE'],
  enter_from_carpark: ['ENTERING_ROAD_DANGEROUSLY'], horn_long: ['HORN_MISUSE'], horn_school: ['HORN_MISUSE'],
  overtake_stopped_for_ped: ['OVERTAKE_STOPPED_FOR_PEDESTRIAN'],
  emergency_block: ['EMERGENCY_VEHICLE'], emergency_give_way: []
};
const scenarios = {
  clean_straight: async (T) => { T.start(); T.place('nahda_ww:AB:0', 20); T.setRoute([T.chain(['nahda_ww:AB:0', 'P1:nahda_ww:AB:0>nahda_w:AB:0', 'nahda_w:AB:0'], 20, 60)], 55); T.run(12); },
  speeding: async (T) => { T.start(); T.place('nahda_ww:AB:0', 20); T.setRoute([T.chain(['nahda_ww:AB:0', 'P1:nahda_ww:AB:0>nahda_w:AB:0', 'nahda_w:AB:0'], 20, 80)], 75); T.run(9); },
  red_light: async (T) => {
    T.start(); const L = T.place('nahda_w:AB:0', 40);
    const c = T.S.signals.controllerFor(T.S.net.nodes.E); c.t = 0.5; c._compute();
    T.setRoute([T.pts(L, 40), T.pts(T.P('E:nahda_w:AB:0>nahda_e:AB:0')), T.pts(T.P('nahda_e:AB:0'), 0, 40)], 45); T.run(12);
  },
  green_straight: async (T) => {
    T.start(); const L = T.place('nahda_w:AB:0', 45); T.green('E', 'W');
    T.setRoute([T.pts(L, 45), T.pts(T.P('E:nahda_w:AB:0>nahda_e:AB:0')), T.pts(T.P('nahda_e:AB:0'), 0, 40)], 40); T.run(10);
  },
  lane_change_bad: async (T) => {
    T.start(); T.place('nahda_e:AB:0', 15);
    T.setRoute([T.pts(T.P('nahda_e:AB:0'), 15, 40), T.pts(T.P('nahda_e:AB:1'), 85, 150)], 50); T.run(12);
  },
  lane_change_good: async (T) => {
    T.start(); T.place('nahda_e:AB:0', 15);
    T.setRoute([T.pts(T.P('nahda_e:AB:0'), 15, 40), T.pts(T.P('nahda_e:AB:1'), 85, 150)], 50);
    T.run(1.0); const now = T.S.state.now; T.S.player.checks.rearMirror = now; T.S.player.checks.leftMirror = now; T.S.player.checks.leftShoulder = now + 0.5; T.S.player.setIndicator('left', now); T.run(11);
  },
  solid_line: async (T) => {
    T.start(); const L = T.P('nahda_e:AB:0'); const len = L.poly.length; T.place('nahda_e:AB:0', len - 75);
    T.setRoute([T.pts(L, len - 75, len - 28), T.pts(T.P('nahda_e:AB:1'), len - 6, len - 1)], 30);
    T.run(1.0); const now = T.S.state.now; T.S.player.checks.rearMirror = now; T.S.player.checks.leftMirror = now; T.S.player.checks.leftShoulder = now; T.S.player.setIndicator('left', now); T.run(9);
  },
  roundabout_good: async (T) => {
    T.start(); const L = T.P('nahda_e:AB:0'); const len = L.poly.length; T.place('nahda_e:AB:0', len - 70);
    const C = T.P('F:nahda_e:AB:0>marsa:AB:0');
    T.setRoute([T.pts(L, len - 70), T.pts(C), T.pts(T.P('marsa:AB:0'), 0, 40)], 28);
    T.run(30, 1 / 30, () => T.S.engine.ring && T.S.state.now - T.S.engine.ring.tEntry > 1.0);
    T.S.player.setIndicator('right', T.S.state.now); T.run(10);
  },
  // approach in the RIGHT lane, then go round in the outer lane to the 3rd exit (left turn): wrong lane
  roundabout_wrong_lane: async (T) => {
    const m = await import('./core/math2d.js');
    T.start(); const L = T.P('nahda_e:AB:0'); const len = L.poly.length; T.place('nahda_e:AB:0', len - 70);
    const C0 = T.P('F:nahda_e:AB:0>marsa:AB:0'); const out = T.P('bustan_n:BA:0');
    const node = T.S.net.nodes.F, r0 = node.ringRadius(0), exitArm = out.fromArm;
    let phEnd = exitArm.angle - 0.55; while (phEnd < C0.phiM + 0.3) phEnd += Math.PI * 2;
    const ring = []; for (let ph = C0.phiM; ph <= phEnd; ph += 0.03) ring.push(m.ringPoint(node.p, r0, ph));
    const D = ring[ring.length - 1];
    const ex = m.connectBezier(D, m.ringTangent(phEnd), out.poly.pts[0], out.dir, 1);
    T.setRoute([T.pts(L, len - 70), T.pts(C0, 0, C0.sRingStart), ring, ex, T.pts(out, 0, 30)], 26);
    T.run(40, 1 / 30, () => T.S.engine.ring && T.S.state.now - T.S.engine.ring.tEntry > 4.0);
    T.S.player.setIndicator('right', T.S.state.now); T.run(12);
  },
  // approach in the LEFT lane, keep the inner lane, leave at the 3rd exit into a one-lane road (book §2.2.3)
  rbt_inner_left_good: async (T) => {
    T.start(); const L = T.P('nahda_e:AB:1'); const len = L.poly.length; T.place('nahda_e:AB:1', len - 70);
    const CN = T.P('F:nahda_e:AB:1>bustan_n:BA:0');
    T.setRoute([T.pts(L, len - 70), T.pts(CN), T.pts(T.P('bustan_n:BA:0'), 0, 30)], 26);
    T.S.player.setIndicator('left', T.S.state.now);
    T.run(40, 1 / 30, () => T.S.engine.ring && T.S.engine.ring.ringLane === 1 && (T.S.player.phys.x - T.S.net.nodes.F.x) > 6);
    const now = T.S.state.now; T.S.player.setIndicator('right', now); T.S.player.checks.rightMirror = now; T.S.player.checks.rightShoulder = now + 0.5;
    T.run(12);
  },
  rbt_inner_straight_good: async (T) => {
    T.start(); const L = T.P('nahda_e:AB:1'); const len = L.poly.length; T.place('nahda_e:AB:1', len - 70);
    const CN = T.P('F:nahda_e:AB:1>marsa:AB:1');
    T.setRoute([T.pts(L, len - 70), T.pts(CN), T.pts(T.P('marsa:AB:1'), 0, 30)], 26);
    T.run(40, 1 / 30, () => T.S.engine.ring && T.S.engine.ring.ringLane === 1 && (T.S.player.phys.z - T.S.net.nodes.F.z) > 4);
    const now = T.S.state.now; T.S.player.setIndicator('right', now); T.S.player.checks.rightMirror = now;
    T.run(12);
  },
  rbt_inner_no_check: async (T) => {
    T.start(); const L = T.P('nahda_e:AB:1'); const len = L.poly.length; T.place('nahda_e:AB:1', len - 70);
    const CN = T.P('F:nahda_e:AB:1>marsa:AB:1');
    T.setRoute([T.pts(L, len - 70), T.pts(CN), T.pts(T.P('marsa:AB:1'), 0, 30)], 26);
    T.run(40, 1 / 30, () => T.S.engine.ring && T.S.engine.ring.ringLane === 1 && (T.S.player.phys.z - T.S.net.nodes.F.z) > 4);
    T.S.player.setIndicator('right', T.S.state.now);
    T.run(12);
  },
  roundabout_fail_give_way: async (T) => {
    T.start(); const L = T.P('nahda_e:AB:0'); const len = L.poly.length; T.place('nahda_e:AB:0', len - 60); T.S.player.phys.v = 8;
    const C = T.P('F:nahda_e:AB:0>marsa:AB:0');
    T.setRoute([T.pts(L, len - 60), T.pts(C), T.pts(T.P('marsa:AB:0'), 0, 30)], 30);
    const node = T.S.net.nodes.F;
    T.run(10, 1 / 30, () => Math.hypot(T.S.player.x - node.x, T.S.player.z - node.z) < 50);
    const tr = T.S.traffic; const lane = T.P('bustan_n:AB:0');
    const v = tr._makeVehicle('sedan', lane, 5); const conn = lane.next.find((c) => c.outArm.name === 'S');
    v.path = conn; v.route = conn; v.s = conn.sYield + 2; v.v = 7; v.committed = true; tr.vehicles.push(v);
    T.run(8);
  },
  stop_sign_bad: async (T) => {
    T.start(); const L = T.P('waha_n:BA:0'); const len = L.poly.length; T.place('waha_n:BA:0', len - 70);
    T.setRoute([T.pts(L, len - 70), T.pts(T.P('B:waha_n:BA:0>reem_e:AB:0')), T.pts(T.P('reem_e:AB:0'), 0, 40)], 25); T.run(16);
  },
  stop_sign_good: async (T) => {
    T.start(); const L = T.P('waha_n:BA:0'); const len = L.poly.length; T.place('waha_n:BA:0', len - 70);
    T.setRoute([T.pts(L, len - 70), T.pts(T.P('B:waha_n:BA:0>reem_e:AB:0')), T.pts(T.P('reem_e:AB:0'), 0, 40)], 25);
    T.ap.stopAt = 66;
    T.S.player.setIndicator('right', T.S.state.now);
    T.run(25, 1 / 30, () => T.ap.cum[T.ap.idx] > 60 && T.S.player.speedKmh < 0.2);
    T.run(2); const now = T.S.state.now; T.S.player.checks.rightMirror = now; T.S.player.checks.rearMirror = now; T.ap.stopAt = null; T.run(12);
  },
  wrong_lane_turn: async (T) => {
    const m = await import('./core/math2d.js');
    T.start(); const L = T.P('nahda_w:AB:0'); const len = L.poly.length; T.place('nahda_w:AB:0', len - 60);
    T.green('E', 'W', 0.2);
    const out = T.P('waha_n:BA:1'); const p0 = L.poly.pts[L.poly.pts.length - 1];
    const turn = m.connectBezier(p0, L.dir, out.poly.pts[0], out.dir, 1);
    T.setRoute([T.pts(L, len - 60), turn, T.pts(out, 0, 40)], 25);
    T.run(1); const now = T.S.state.now; T.S.player.setIndicator('left', now); T.S.player.checks.leftMirror = now + 1;
    T.run(22);
  },
  wrong_way: async (T) => {
    T.start(); const L = T.P('nahda_w:BA:0');
    const ptsRev = T.pts(L, 10, 90).reverse();
    const p = ptsRev[0]; T.S.player.reset({ x: p.x, z: p.z, yaw: Math.atan2(L.dir.x, L.dir.z) });
    T.setRoute([ptsRev], 35); T.run(7);
  },
  pavement: async (T) => {
    const m = await import('./core/math2d.js');
    T.start(); const L = T.place('nahda_e:AB:0', 20); const r = m.rightOf(L.dir);
    const a = T.pts(L, 20, 60), b = T.pts(L, 75, 120).map((p) => ({ x: p.x + r.x * 6.5, z: p.z + r.z * 6.5 }));
    T.setRoute([a, b], 25); T.run(10);
  },
  tailgating: async (T) => {
    T.start(); T.place('nahda_e:AB:0', 20); const lane = T.P('nahda_e:AB:0');
    const v = T.S.traffic._makeVehicle('sedan', lane, 36); v.speedF = 0.75; v.v = 12; v.prof = { ...v.prof, laneGap: 99, overtake: 0, randomLaneChange: 0, prefersLeft: false }; v.route = lane.next[0]; T.S.traffic.vehicles.push(v);
    T.S.player.phys.v = 12;
    T.setRoute([T.pts(lane, 20, lane.poly.length - 5)], 45);
    const orig = window.__autopilot;
    window.__autopilot = (dt) => { const o = orig(dt); const ph = T.S.player.phys; const gap = Math.hypot(v.x - ph.x, v.z - ph.z) - 4.6; const tv = v.v + (gap - 9) * 0.6; const e = tv - ph.v; o.throttle = e > 0 ? Math.min(1, e * 0.5) : 0; o.brake = e < -0.3 ? Math.min(1, -e * 0.4) : 0; return o; };
    T.run(9); window.__autopilot = orig;
  },
  zebra_ped: async (T) => {
    T.start(); const L = T.P('reem_e:AB:0'); T.place('reem_e:AB:0', 60);
    const lc = L.crossings[0]; const cr = lc.crossing;
    const peds = T.S.peds; const e = T.S.net.sidewalkGraph.edges.find((x) => x.crossing === cr);
    const p = peds._spawn(); p.edge = e; p.fwd = 1; p.s = 1.0; p.state = 'cross'; p.crossing = cr; p.speed = 1.2;
    T.setRoute([T.pts(L, 60, 200)], 40); T.run(9);
  },
  zebra_ped_far: async (T) => {
    T.start(); const L = T.P('reem_e:AB:0'); T.place('reem_e:AB:0', 60);
    const cr = L.crossings[0].crossing; const peds = T.S.peds; const e = T.S.net.sidewalkGraph.edges.find((x) => x.crossing === cr);
    const p = peds._spawn(); p.edge = e; p.fwd = 1; p.s = 0.5; p.state = 'cross'; p.crossing = cr; p.speed = 0.35;
    T.setRoute([T.pts(L, 60, 200)], 40); T.run(9);
  },
  zebra_stop_ok: async (T) => {
    T.start(); const L = T.P('reem_e:AB:0'); T.place('reem_e:AB:0', 60);
    const lc = L.crossings[0]; const cr = lc.crossing; const peds = T.S.peds; const e = T.S.net.sidewalkGraph.edges.find((x) => x.crossing === cr);
    const p = peds._spawn(); p.edge = e; p.fwd = 1; p.s = 0.5; p.state = 'cross'; p.crossing = cr; p.speed = 1.3;
    T.setRoute([T.pts(L, 60, 200)], 40); T.ap.stopAt = lc.s - 60 - 4;
    T.run(14, 1 / 30, () => p.state !== 'cross' && p.edge !== e);
    T.ap.stopAt = null; T.run(8);
  },
  // a car stopped at the zebra in the next lane (roundabout arm, two lanes): passing it is dangerous
  overtake_stopped_for_ped: async (T) => {
    T.start(); const L0 = T.P('marsa:BA:0'), L1 = T.P('marsa:BA:1'); const lc = L1.crossings[0];
    T.place('marsa:BA:1', 60);
    const car = T.addCar('marsa:BA:0', lc.s - 9, 0); car.speedF = 0; // waiting before the crossing
    T.setRoute([T.pts(L1, 60, L1.poly.length)], 30); T.run(12); void L0;
  },
  yellow_box: async (T) => {
    T.start(); const L = T.place('nahda_w:AB:0', 40); T.green('E', 'W');
    T.setRoute([T.pts(L, 40), T.pts(T.P('E:nahda_w:AB:0>nahda_e:AB:0')), T.pts(T.P('nahda_e:AB:0'), 0, 40)], 30);
    const len = L.poly.length; T.ap.stopAt = (len - 40) + 22;
    T.run(16);
  },
  hazards: async (T) => { T.start(); T.place('nahda_ww:AB:0', 20); T.S.player.toggleHazard(T.S.state.now); T.setRoute([T.chain(['nahda_ww:AB:0', 'P1:nahda_ww:AB:0>nahda_w:AB:0', 'nahda_w:AB:0'], 20, 60)], 35); T.run(10); },
  seatbelt: async (T) => { T.start({ seatbelt: false, phone: true, adjust: true }); T.place('nahda_ww:AB:0', 20); T.setRoute([T.pts(T.P('nahda_ww:AB:0'), 20, 100)], 30); T.run(5); },
  giveway_fail: async (T) => {
    T.start(); const L = T.P('nahda_ww:BA:0'); const len = L.poly.length; T.place('nahda_ww:BA:0', len - 50);
    const maj = T.P('manara_s:AB:0'); const v = T.S.traffic._makeVehicle('sedan', maj, maj.poly.length - 88); v.v = 11; v.speedF = 0.95; v.route = maj.next.find((c) => c.outArm && c.outArm.name === 'N') || maj.next[0]; T.S.traffic.vehicles.push(v);
    const conn = L.next.find((c) => c.movement === 'right');
    T.setRoute([T.pts(L, len - 50), T.pts(conn), T.pts(conn.outLane, 0, 40)], 22);
    T.S.player.setIndicator('right', T.S.state.now); T.S.player.checks.rightMirror = T.S.state.now + 6;
    T.run(14);
  },
  // ---------------------------------------------------------------- handbook update scenarios
  // Al Falah Street northbound into the unmarked crossroads J while a car comes from the LEFT (Al Yasmin west)
  left_rule_fail: async (T) => {
    T.start(); T.place('falah_s:AB:0', 62);
    T.addCar('yasmin_w:AB:0', 66, 5.5, { route: 'J:yasmin_w:AB:0>yasmin_e:AB:0' });
    T.setRoute([T.chain(['falah_s:AB:0', 'J:falah_s:AB:0>falah_n:AB:0', 'falah_n:AB:0'], 62, 40)], 22); T.run(14);
  },
  left_rule_good: async (T) => {
    T.start(); T.place('falah_s:AB:0', 62);
    const car = T.addCar('yasmin_w:AB:0', 66, 5.5, { route: 'J:yasmin_w:AB:0>yasmin_e:AB:0' });
    T.setRoute([T.chain(['falah_s:AB:0', 'J:falah_s:AB:0>falah_n:AB:0', 'falah_n:AB:0'], 62, 40)], 20);
    T.ap.stopAt = (106 - 62) - 1;
    T.run(20, 1 / 30, () => car.x > -110);
    T.ap.stopAt = null; T.run(10);
  },
  junction_too_fast: async (T) => {
    T.start(); T.place('falah_s:AB:0', 62);
    T.setRoute([T.chain(['falah_s:AB:0', 'J:falah_s:AB:0>falah_n:AB:0', 'falah_n:AB:0'], 62, 50)], 38); T.run(10);
  },
  // turning right from Al Nahda Street into the one-way Al Falah Street against its direction
  no_entry: async (T) => {
    const m = await import('./core/math2d.js');
    T.start(); const L = T.place('nahda_ww:AB:0', 55); const one = T.P('falah_n:AB:0');
    const p0 = L.poly.pts[L.poly.pts.length - 1], q = one.poly.pointAt(one.poly.length - 4);
    const turn = m.connectBezier(p0, L.dir, q, { x: -one.dir.x, z: -one.dir.z }, 1);
    T.S.player.setIndicator('right', T.S.state.now); T.S.player.checks.rightMirror = T.S.state.now + 2;
    T.setRoute([T.pts(L, 55), turn, T.pts(one, 20, one.poly.length - 4).reverse()], 20); T.run(14);
  },
  // Al Yasmin Street east to Al Waha Street: turning left is banned (No Left Turn sign)
  prohibited_turn: async (T) => {
    const m = await import('./core/math2d.js');
    T.start(); const L = T.place('yasmin_e:AB:0', 50); const out = T.P('waha_s:BA:1');
    const p0 = L.poly.pts[L.poly.pts.length - 1];
    const turn = m.connectBezier(p0, L.dir, out.poly.pts[0], out.dir, 1);
    const now = T.S.state.now; T.S.player.setIndicator('left', now); T.S.player.checks.leftMirror = now + 2; T.S.player.checks.rearMirror = now + 2;
    T.setRoute([T.pts(L, 50), turn, T.pts(out, 0, 40)], 20); T.run(16);
  },
  hump_fast: async (T) => { T.start(); T.place('yasmin_w:AB:0', 15); T.setRoute([T.pts(T.P('yasmin_w:AB:0'), 15, 95)], 38); T.run(9); },
  hump_slow: async (T) => { T.start(); T.place('yasmin_w:AB:0', 15); T.setRoute([T.pts(T.P('yasmin_w:AB:0'), 15, 95)], 18); T.run(16); },
  stop_on_road: async (T) => { T.start(); T.place('reem_e:AB:0', 30); T.setRoute([T.pts(T.P('reem_e:AB:0'), 30, 80)], 30); T.ap.stopAt = 30; T.run(19); },
  stop_near_crossing: async (T) => { T.start(); T.place('reem_e:AB:0', 60); T.setRoute([T.pts(T.P('reem_e:AB:0'), 60, 104)], 30); T.ap.stopAt = 40; T.run(19); },
  stop_no_stopping: async (T) => { T.start(); T.place('nahda_e:AB:0', 60); T.setRoute([T.pts(T.P('nahda_e:AB:0'), 60, 120)], 30); T.ap.stopAt = 40; T.run(19); },
  // overtaking a slow car on Al Reem Road (one lane each way, broken centre line)
  overtake_good: async (T) => {
    T.start(); const A = T.P('reem_w:AB:0'), B = T.P('reem_w:BA:0'), L = A.poly.length;
    T.place('reem_w:AB:0', 20); T.S.player.phys.v = 8;
    T.addCar('reem_w:AB:0', 60, 3);
    const opp = (s0, s1) => B.poly.slice(L - s1, L - s0, 1).reverse();
    T.setRoute([T.pts(A, 20, 42), opp(52, 108), T.pts(A, 120, 190)], 36);
    T.run(1.2); const now = T.S.state.now; T.S.player.setIndicator('left', now); T.S.player.checks.rearMirror = now + 1; T.S.player.checks.leftMirror = now + 1.2; T.S.player.checks.leftShoulder = now + 1.4;
    T.run(14);
  },
  overtake_oncoming: async (T) => {
    T.start(); const A = T.P('reem_w:AB:0'), B = T.P('reem_w:BA:0'), L = A.poly.length;
    T.place('reem_w:AB:0', 20); T.S.player.phys.v = 8;
    T.addCar('reem_w:AB:0', 60, 3); T.addCar('reem_w:BA:0', L - 165, 11);
    const opp = (s0, s1) => B.poly.slice(L - s1, L - s0, 1).reverse();
    T.setRoute([T.pts(A, 20, 42), opp(52, 108), T.pts(A, 120, 190)], 36);
    T.run(1.2); const now = T.S.state.now; T.S.player.setIndicator('left', now); T.S.player.checks.rearMirror = now + 1; T.S.player.checks.leftMirror = now + 1.2; T.S.player.checks.leftShoulder = now + 1.4;
    T.run(10);
  },
  overtake_near_junction: async (T) => {
    T.start(); const A = T.P('reem_w:AB:0'), B = T.P('reem_w:BA:0'), L = A.poly.length;
    T.place('reem_w:AB:0', 150); T.S.player.phys.v = 7;
    T.addCar('reem_w:AB:0', 192, 2);
    const opp = (s0, s1) => B.poly.slice(L - s1, L - s0, 1).reverse();
    T.setRoute([T.pts(A, 150, 180), opp(190, 208)], 30);
    T.run(1); const now = T.S.state.now; T.S.player.setIndicator('left', now); T.S.player.checks.rearMirror = now + 1; T.S.player.checks.leftMirror = now + 1;
    T.run(8);
  },
  // out of the car park at the end of Al Marsa Street into the path of a car (Exit and Entering rule)
  enter_from_carpark: async (T) => {
    T.start(); const K = T.S.net.nodes.K; const lane = T.P('marsa:AB:0');
    T.S.player.reset({ x: K.x - 45, z: K.z + 34, yaw: 0 }); T.S.player.phys.autoHold = false;
    T.S.engine.loc = null; T.S.engine.lane = null;
    const sJoin = lane.poly.project(K.x - 34, K.z).s;
    const start = []; for (let z = K.z + 34; z > K.z + 8.6; z -= 1) start.push({ x: K.x - 45, z });
    T.setRoute([start, T.pts(lane, sJoin, lane.poly.length)], 18);
    T.run(2.5);
    T.addCar('marsa:AB:0', sJoin - 40, 10);
    T.run(10);
  },
  horn_long: async (T) => {
    T.start(); T.place('reem_e:AB:0', 20); T.setRoute([T.pts(T.P('reem_e:AB:0'), 20, 100)], 30);
    T.run(2); T.ap.horn = true; T.run(3); T.ap.horn = false; T.run(3);
  },
  horn_school: async (T) => {
    T.start(); T.place('qasr_w:AB:0', 10); T.setRoute([T.pts(T.P('qasr_w:AB:0'), 10, 35)], 25);
    T.run(1.5); T.ap.horn = true; T.run(0.3); T.ap.horn = false; T.run(4);
  }
};
// ambulance tests: added before the runner so they share the helpers above
scenarios.emergency_block = async (T) => {
  T.start(); const L = T.place('nahda_e:AB:1', 25); T.S.player.phys.v = 8;
  T.S.traffic.spawnEmergency(L, 4);
  T.setRoute([T.pts(L, 25, 150)], 30); T.run(11);
};
scenarios.emergency_give_way = async (T) => {
  T.start(); const L = T.place('nahda_e:AB:1', 25); T.S.player.phys.v = 8;
  T.S.traffic.spawnEmergency(L, 4);
  T.setRoute([T.pts(L, 25, 40), T.pts(T.P('nahda_e:AB:0'), 68, 150)], 30);
  T.run(0.8); const now = T.S.state.now; T.S.player.checks.rearMirror = now; T.S.player.checks.rightMirror = now; T.S.player.checks.rightShoulder = now + 0.4; T.S.player.setIndicator('right', now);
  T.run(11);
  window.__log = T.S.traffic.vehicles.filter((v) => v.emergency).map((v) => ({ path: v.path.id, s: +v.s.toFixed(1), v: +v.v.toFixed(1) }));
};
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + '\n' + e.stack));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__sim, null, { timeout: 60000 });
  await page.evaluate(harness + ';0');
  await page.evaluate(() => { window.__goods = []; window.__sim.engine.onGood((t) => window.__goods.push(t)); });
  const only = process.argv[2];
  let ran = 0, failed = 0;
  for (const [name, fn] of Object.entries(scenarios)) {
    if (only && !only.split(',').includes(name)) continue;
    const res = await page.evaluate(async (src) => {
      window.__goods = []; window.__log = null;
      const fn = eval('(' + src + ')');
      try { await fn(window.__T); } catch (e) { return { err: e.message + ' ' + e.stack }; }
      const S = window.__sim;
      return { log: window.__log, v: window.__T.viol(), what: S.engine.violations.map((v) => v.ruleId + ': ' + v.what), goods: window.__goods, end: { x: +S.player.x.toFixed(1), z: +S.player.z.toFixed(1), kmh: +S.player.speedKmh.toFixed(0) } };
    }, fn.toString());
    const exp = EXPECT[name];
    const got = res.v || [];
    const ok = !res.err && exp && (exp.length ? exp.every((id) => got.includes(id)) : got.length === 0);
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${res.err ? 'ERROR ' + res.err : JSON.stringify(got)}${ok ? '' : '  expected ' + JSON.stringify(exp)}`);
    if ((!ok || process.env.VERBOSE) && res.what) res.what.forEach((w) => console.log('      - ' + w));
    if (process.env.VERBOSE && res.goods && res.goods.length) res.goods.forEach((w) => console.log('      + ' + w));
    if (!ok && res.end) console.log('      end', JSON.stringify(res.end));
    ran++;
  }
  if (errors.length) console.log('\nPage errors:\n' + errors.slice(0, 20).join('\n'));
  console.log(`\n${ran - failed}/${ran} scenarios passed`);
  await browser.close();
  process.exit(failed || errors.length ? 1 : 0);
})();
