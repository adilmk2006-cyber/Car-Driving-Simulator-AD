// Injected into the page: route-following autopilot + scenario helpers for automated rule tests.
window.__T = (() => {
  const S = window.__sim;
  const ap = { pts: [], cum: [], idx: 0, speed: 10, events: [] };
  function setRoute(pointArrays, speedKmh) {
    const pts = [];
    for (const arr of pointArrays) for (const p of arr) { if (!pts.length || Math.hypot(p.x - pts[pts.length - 1].x, p.z - pts[pts.length - 1].z) > 0.3) pts.push({ x: p.x, z: p.z }); }
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    ap.pts = pts; ap.cum = cum; ap.idx = 0; ap.speed = speedKmh / 3.6; ap.stopAt = null;
  }
  function project(x, z) {
    let best = ap.idx, bd = Infinity;
    for (let i = Math.max(0, ap.idx - 5); i < Math.min(ap.pts.length, ap.idx + 60); i++) { const d = (ap.pts[i].x - x) ** 2 + (ap.pts[i].z - z) ** 2; if (d < bd) { bd = d; best = i; } }
    ap.idx = best; return best;
  }
  function pointAtS(s) {
    const c = ap.cum; let i = 0; while (i < c.length - 2 && c[i + 1] < s) i++;
    const a = ap.pts[i], b = ap.pts[Math.min(i + 1, ap.pts.length - 1)], L = (c[i + 1] - c[i]) || 1, t = Math.max(0, Math.min(1, (s - c[i]) / L));
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  }
  window.__autopilot = (dt) => {
    const ph = S.player.phys;
    if (!ap.pts.length) return { throttle: 0, brake: 1, steer: 0 };
    const i = project(ph.x, ph.z);
    const v = Math.abs(ph.v);
    const Ld = 5 + v * 0.7;
    const tgt = pointAtS(ap.cum[i] + Ld);
    const fx = -Math.sin(ph.yaw), fz = -Math.cos(ph.yaw);
    const dx = tgt.x - ph.x, dz = tgt.z - ph.z;
    const fwd = dx * fx + dz * fz, left = dx * fz - dz * fx; // left of travel: (fz, -fx)
    const alpha = Math.atan2(left, fwd);
    const k = 2 * Math.sin(alpha) / Math.max(1, Math.hypot(dx, dz));
    const delta = Math.atan(k * ph.wheelbase);
    const maxS = Math.min(0.62, Math.atan((8 * ph.wheelbase) / Math.max(1, v * v)));
    const steer = Math.max(-1, Math.min(1, delta / maxS));
    let target = ap.speed;
    const remain = ap.cum[ap.cum.length - 1] - ap.cum[i];
    if (remain < 15) target = Math.min(target, remain / 3);
    if (ap.stopAt != null) { const d = ap.stopAt - ap.cum[i] - 2.3; target = Math.min(target, Math.max(0, Math.sqrt(Math.max(0, 2 * 3 * d)))); if (d < 0.5) target = 0; }
    const e = target - ph.v;
    if (target < 0.3) return { throttle: 0, brake: 1, steer, analogSteer: true };
    return { throttle: e > 0 ? Math.min(1, e * 0.5) : 0, brake: e < -0.05 ? Math.min(1, -e * 0.5 + 0.1) : 0, steer, analogSteer: true };
  };
  function run(seconds, dt = 1 / 30, until = null) {
    const n = Math.round(seconds / dt);
    for (let i = 0; i < n; i++) { S.simulate(dt); if (until && until()) return i * dt; }
    return seconds;
  }
  function start(cl = { seatbelt: true, phone: true, adjust: true }) {
    S.startDrive(cl);
    S.traffic.vehicles = []; S.traffic.target = 0; // empty roads unless a test adds traffic
    S.peds.list = []; S.peds.count = 0;
  }
  function place(laneId, s) {
    const lane = S.net.lanes.find((l) => l.id === laneId);
    const p = lane.poly.pointAt(s);
    S.player.reset({ x: p.x, z: p.z, yaw: Math.atan2(-lane.dir.x, -lane.dir.z) });
    S.player.phys.autoHold = false;
    S.engine.loc = null; S.engine.lane = null; S.engine.appr = null; S.engine.junction = null; S.engine.ring = null;
    ap.idx = 0;
    return lane;
  }
  const P = (id) => S.net.paths.find((p) => p.id === id);
  const pts = (path, s0 = 0, s1 = null) => path.poly.slice(s0, s1 ?? path.poly.length, 1);
  const viol = () => S.engine.violations.filter((v) => !v.superseded).map((v) => v.ruleId);
  const clearViol = () => { S.engine.violations = []; S.engine.cooldowns.clear(); };
  return { ap, setRoute, run, start, place, P, pts, viol, clearViol, S };
})();
