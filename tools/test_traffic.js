// AI traffic health check: runs the world without the player for SECS simulated seconds and reports
// vehicle-vehicle overlaps (oriented boxes), pose errors, stuck vehicles and pedestrians hit.
// Usage: SECS=600 node tools/test_traffic.js   (needs a local server and Playwright)
//        EMERGENCY=1 also sends an ambulance through the traffic every 45 s.
const { chromium } = require('playwright');
const URL = process.env.SIM_URL || 'http://localhost:8000/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 400, height: 300 } });
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(URL);
  await p.waitForFunction(() => window.__sim && window.__sim.net, null, { timeout: 60000 });
  const r = await p.evaluate(([secs, emergency]) => {
    const S = window.__sim, T = S.traffic;
    S.startDrive({ seatbelt: true, phone: true, adjust: true });
    // park the player far away so it does not interact
    S.player.phys.x = -400; S.player.phys.z = -400; S.player.phys.v = 0;
    const corners = (v) => { const d = v.dir, r = { x: -d.z, z: d.x }; const L = v.halfLen, W = v.halfW; return [[L, W], [L, -W], [-L, -W], [-L, W]].map(([a, w]) => ({ x: v.x + d.x * a + r.x * w, z: v.z + d.z * a + r.z * w })); };
    const sat = (A, B) => { let depth = Infinity; for (const poly of [A, B]) for (let i = 0; i < 4; i++) { const p1 = poly[i], p2 = poly[(i + 1) % 4]; const L = Math.hypot(p2.z - p1.z, p2.x - p1.x); const n = { x: -(p2.z - p1.z) / L, z: (p2.x - p1.x) / L }; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (const q of A) { const t = q.x * n.x + q.z * n.z; a0 = Math.min(a0, t); a1 = Math.max(a1, t); } for (const q of B) { const t = q.x * n.x + q.z * n.z; b0 = Math.min(b0, t); b1 = Math.max(b1, t); } if (a1 < b0 || b1 < a0) return 0; depth = Math.min(depth, Math.min(a1 - b0, b1 - a0)); } return depth; };
    const maxDepth = {};
    const out = { overlaps: [], poseBad: [], steps: 0 };
    const seenPair = new Set();
    // EMERGENCY=1: an ambulance (passes red lights carefully) enters a random two-lane road every 45 s
    const multi = S.net.lanes.filter((l) => l.count >= 2 && l.poly.length > 60);
    out.ambulances = 0; out.ambGhostSteps = 0; out.ambSteps = 0; out.ambMaxV = 0;
    if (emergency) T.player = null; // ambulances are normally removed when far from the player
    for (let i = 0; i < secs * 20; i++) {
      if (emergency && i % 900 === 450) { T.spawnEmergency(multi[(i / 900 | 0) % multi.length], 6); out.ambulances++; }
      S.simulate(0.05); out.steps++;
      if (i % 2) continue;
      const vs = T.vehicles;
      for (const v of vs) if (v.emergency) { out.ambSteps++; if (v.ghost > 0) out.ambGhostSteps++; out.ambMaxV = Math.max(out.ambMaxV, +v.v.toFixed(1)); }
      for (const v of vs) {
        const q = v.path.poly.pointAt(Math.min(Math.max(v.s, 0), v.path.poly.length));
        const d = Math.hypot(q.x - v.x, q.z - v.z);
        if (d > Math.abs(v.lat) + 1.5 && out.poseBad.length < 15) out.poseBad.push(`t=${S.state.now.toFixed(1)} ${v.id} ${v.type} path=${v.path.id} s=${v.s.toFixed(1)}/${v.path.poly.length.toFixed(1)} lat=${v.lat.toFixed(2)} d=${d.toFixed(2)} prev=${v.prevPath && v.prevPath.id} route=${v.route && v.route.id}`);
      }
      for (let a = 0; a < vs.length; a++) for (let c = a + 1; c < vs.length; c++) {
        const A = vs[a], B = vs[c];
        if (Math.hypot(A.x - B.x, A.z - B.z) > A.halfLen + B.halfLen + 1) continue;
        if (A.ghost > 0 || B.ghost > 0) continue;
        const dep = sat(corners(A), corners(B));
        if (dep > 0) { const k = A.id + '-' + B.id; maxDepth[k] = Math.max(maxDepth[k] || 0, dep); if (!seenPair.has(k)) { seenPair.add(k); if (out.overlaps.length < 25) out.overlaps.push(`t=${S.state.now.toFixed(1)} ${A.id}${A.type[0]} ${A.path.id} s=${A.s.toFixed(1)} v=${A.v.toFixed(1)} ${A.reason} | ${B.id}${B.type[0]} ${B.path.id} s=${B.s.toFixed(1)} v=${B.v.toFixed(1)} ${B.reason}`); } }
      }
    }
    out.pairs = seenPair.size; out.maxDepth = maxDepth;
    out.stuckNow = T.vehicles.filter((v) => v.stuck > 5).map((v) => `${v.id} ${v.path.id} ${v.reason}`);
    out.ghostRescues = T.vehicles.filter((v) => v.ghost > 0).length; out.pedHit = S.peds.list.filter((q) => q.hit).length;
    return out;
  }, [+(process.env.SECS || 600), !!process.env.EMERGENCY]);
  console.log(JSON.stringify(r, null, 1));
  if (errors.length) console.log('Page errors:\n' + errors.join('\n'));
  const deep = Object.values(r.maxDepth).filter((d) => d > 0.25).length;
  const ok = !errors.length && !r.poseBad.length && !deep && !r.pedHit && !r.stuckNow.length;
  console.log(ok ? 'PASS (contacts under 25 cm are tolerated: long vehicles turning side by side)' : 'FAIL');
  await b.close();
  process.exit(ok ? 0 : 1);
})();
