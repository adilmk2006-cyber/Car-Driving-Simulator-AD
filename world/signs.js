// Places the handbook road signs (artwork in signCatalog.js) along the generated road network and builds
// them with instancing (one InstancedMesh per sign type), plus bilingual street-name plates and the
// flashing amber beacons at zebra crossings (handbook §1.10: one flashing amber light marks a crossing).
import * as THREE from 'three';
import { GFX, mat, SURF as MS } from '../core/gfx.js';
import { add, scale, rightOf, leftOf, dirToHeading, dist } from '../core/math2d.js';
import { SIGN_TYPES, signCanvas, toArabicDigits } from './signCatalog.js';
import { isBoxNode } from './roadNetwork.js';

export { SIGN_TYPES, signCanvas, toArabicDigits };
const BLUE = '#0b5cad', WHITE = '#fff';

const texCache = new Map();
function signTextures(type) {
  if (texCache.has(type)) return texCache.get(type);
  const S = 256;
  const mk = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const r = { front: mk(signCanvas(type, S)), back: mk(signCanvas(type, S, { back: true })) };
  texCache.set(type, r);
  return r;
}

// Street name plate: separate texture per name (bilingual)
function nameTexture(name) {
  const key = 'name:' + name.en;
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const ctx = c.getContext('2d');
  ctx.fillStyle = BLUE; ctx.fillRect(0, 0, 512, 128); ctx.strokeStyle = WHITE; ctx.lineWidth = 6; ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = WHITE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 40px Arial, Tahoma, sans-serif'; ctx.fillText(name.ar, 256, 42);
  ctx.font = 'bold 34px Arial, Tahoma, sans-serif'; ctx.fillText(name.en, 256, 92);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t); return t;
}

// ---------------------------------------------------------------------------------------------
// Placement. Each placement: {type, x, z, yaw, size, h, dir}; dir = travel direction of the drivers
// the sign is meant for (the sign faces them).
export function planSigns(net) {
  const out = [];
  const LW = net.LW;
  // position at the right-hand verge of a lane group
  const verge = (lane, s, extra = 1.4) => {
    const p = lane.poly.pointAt(Math.max(0, Math.min(lane.poly.length, s)));
    const lane0 = lane.siblings[0];
    const off = lane0.offset - lane.offset + LW / 2 + extra; // from this lane's centre to the verge
    return add(p, scale(rightOf(lane.dir), off));
  };
  const median = (lane, s, extra = 0) => {
    const p = lane.poly.pointAt(s);
    const off = lane.offset - lane.road.median / 2 + extra;
    return add(p, scale(leftOf(lane.dir), off));
  };
  const put = (type, pos, dir, size = 0.9, h = 2.2) => { if (SIGN_TYPES[type]) out.push({ type, x: pos.x, z: pos.z, yaw: dirToHeading(dir), size, h, dir }); };
  // a second sign on the same post, below the first
  const putBelow = (type, pos, dir, size = 0.75) => put(type, pos, dir, size, 2.2 - 0.55 - size * 0.5);

  for (const road of Object.values(net.roads)) {
    for (const lanes of [road.lanesAB, road.lanesBA]) {
      if (!lanes.length) continue;
      const l0 = lanes[0], L = l0.poly.length;
      const from = l0.from, to = l0.to;
      // speed limit after each junction
      if (L > 40) {
        put('speed_' + road.limit, verge(l0, Math.min(10, L * 0.2)), l0.dir, 0.9);
        if (road.median >= 4) put('speed_' + road.limit, median(lanes[lanes.length - 1], Math.min(10, L * 0.2)), l0.dir, 0.8);
      }
      // priority road: you are on the main road through the next T-junction / leaving one as the main road
      const mainAt = (node, arm) => node.type === 'tjunction' && arm && arm.name !== node.minorArm;
      if (L > 60 && mainAt(from, l0.fromArm)) put('priority_road', verge(l0, 24), l0.dir, 0.75);
      if (L > 60 && road.noStopping) put('no_stopping', verge(l0, 36), l0.dir, 0.75);
      if (road.oneway && L > 30) { put('one_way', verge(l0, 4), l0.dir, 0.8); put('one_way', median(lanes[lanes.length - 1], 4, LW / 2 + 1.2), l0.dir, 0.8); }
      if (to.type === 'signal' && L > 90) put('w_signals', verge(l0, L - 70), l0.dir, 1.1);
      if (to.type === 'roundabout' && L > 80) {
        put('w_roundabout', verge(l0, L - 60), l0.dir, 1.1);
        // countdown markers to the give-way line (handbook signs 329-331)
        const toLine = to.Ro + 12 - (to.Ro + 1.2);
        for (const [type, m] of [['countdown_100', 100], ['countdown_200', 200], ['countdown_300', 300]]) {
          const s = L + toLine - m;
          if (s > 4) put(type, verge(l0, s, 1.6), l0.dir, 0.85, 1.8);
        }
      }
      if (to.type === 'uncontrolled' && L > 50) put('w_junction', verge(l0, L - 38), l0.dir, 1.0);
      if (to.type === 'tjunction' && l0.toArm && l0.toArm.name === to.minorArm && L > 70) put('w_t_junction', verge(l0, L - 48), l0.dir, 1.0);
      if (to.type === 'culdesac' && L > 30) put('no_through_road', verge(l0, 14), l0.dir, 0.85);
      // zebras on roads: advance warning
      for (const c of l0.crossings) if (c.crossing.type === 'zebra' && !c.crossing.node && c.s > 45) {
        put(c.crossing.school ? 'w_school' : 'w_pedestrian', verge(l0, c.s - 40), l0.dir, 1.0);
        if (c.crossing.school) putBelow('sup_distance', verge(l0, c.s - 40), l0.dir, 0.7);
      }
      // humps: advance information + warning
      if (l0.humps.length) {
        if (L > 40) put('humps_ahead', verge(l0, Math.min(20, L * 0.25)), l0.dir, 0.85, 2.0);
        for (const h of l0.humps) if (h.s > 30) put('w_bump', verge(l0, h.s - 26), l0.dir, 0.95);
      }
      if (road.school && L > 50) put('no_horn', verge(l0, L * 0.3), l0.dir, 0.75);
    }
    // pedestrian-crossing triangle at each zebra (both sides, both directions)
    for (const cr of road.crossingsList) {
      if (cr.type !== 'zebra') continue;
      const r = rightOf(cr.roadDir);
      put('w_pedestrian', add(add(cr.center, scale(r, cr.halfRoad + 1.0)), scale(cr.roadDir, -2.6)), cr.roadDir, 0.75);
      put('w_pedestrian', add(add(cr.center, scale(r, -cr.halfRoad - 1.0)), scale(cr.roadDir, 2.6)), scale(cr.roadDir, -1), 0.75);
    }
  }
  for (const node of Object.values(net.nodes)) {
    for (const arm of node.armList) {
      const ins = arm.inLanes || [], road = arm.road;
      // a one-way street that only arrives at this junction (no lane leads into it from here): No Entry signs
      // at its mouth, facing drivers who might try to turn into it
      if (isBoxNode(node) && ins.length && !(arm.outLanes || []).length) {
        const r = rightOf(arm.dir), base = add(node.p, scale(arm.dir, arm.off + 1.5));
        put('no_entry', add(base, scale(r, road.hw + 1.2)), arm.dir, 0.85);
        put('no_entry', add(base, scale(r, -road.hw - 1.2)), arm.dir, 0.85);
      }
      if (!ins.length) continue;
      const l0 = ins[0], L = l0.poly.length;
      if (node.type === 'tjunction' && arm.name === node.minorArm) {
        put(node.control === 'stop' ? 'stop' : 'give_way', verge(l0, L - 0.5, 2.2), l0.dir, 0.95);
      }
      // prohibited movements: sign at the approach
      const bans = node.banned && node.banned[arm.name];
      if (bans) {
        const typeOf = { left: 'no_left', right: 'no_right', uturn: 'no_uturn' };
        bans.forEach((m, k) => {
          if (m === 'uturn' && road.median >= 1.5) put('no_uturn', median(ins[ins.length - 1], L - 3 - k * 0.1, 0.0), l0.dir, 0.75, 2.0);
          else put(typeOf[m], verge(l0, L - 8 - k * 4, 1.6), l0.dir, 0.8);
        });
      }
      if (node.type === 'roundabout') {
        put('give_way', verge(l0, L, 1.6), l0.dir, 0.95);
        // roundabout mandatory sign + keep-right on the splitter island
        if (road.median >= 1.5) {
          const nose = add(node.p, scale(arm.dir, node.Ro + 4));
          put('roundabout', nose, l0.dir, 0.8, 2.6);
          put('keep_right', nose, l0.dir, 0.7, 1.3);
        } else {
          put('roundabout', verge(l0, L - 8, 1.6), l0.dir, 0.8);
        }
      }
      if (node.type === 'signal' && road.median >= 1.5) {
        const nose = add(node.p, scale(arm.dir, arm.boxEdge + node.filletR + 5.2));
        put('keep_right', nose, l0.dir, 0.7, 1.3);
      }
    }
  }
  // car park and mosque information signs
  const marsa = net.roads.marsa, K = net.nodes.K;
  if (marsa && K && marsa.lanesAB.length) {
    const l0 = marsa.lanesAB[0], pr = l0.poly.project(K.x - 58, K.z);
    put('parking', verge(l0, pr.s, 1.2), l0.dir, 0.8);
  }
  const mn = net.roads.manara_n;
  if (mn && mn.lanesAB.length) { const l0 = mn.lanesAB[0]; put('mosque', verge(l0, l0.poly.length * 0.4), l0.dir, 0.8); }
  // keep signs from sitting on top of each other on the same post position
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
    const a = out[i], b = out[j];
    if (Math.abs(a.yaw - b.yaw) < 0.1 && dist(a, b) < 0.8 && Math.abs(a.h - b.h) < 0.5) { b.x += Math.cos(b.yaw) * 1.0; b.z -= Math.sin(b.yaw) * 1.0; }
  }
  return out;
}

export function planStreetNames(net) {
  const out = [];
  for (const node of Object.values(net.nodes)) {
    if (!isBoxNode(node) && node.type !== 'roundabout') continue;
    for (const arm of node.armList) {
      const ins = arm.inLanes || []; if (!ins.length) continue;
      const l0 = ins[0];
      const p = add(l0.poly.pointAt(l0.poly.length), scale(rightOf(l0.dir), 3.8));
      out.push({ name: arm.road.name, x: p.x, z: p.z, yaw: dirToHeading(l0.dir) + Math.PI / 2 });
    }
  }
  return out;
}

export function buildSigns(net) {
  const group = new THREE.Group(); group.name = 'signs';
  const plan = planSigns(net);
  const byType = new Map();
  for (const s of plan) { if (!byType.has(s.type)) byType.set(s.type, []); byType.get(s.type).push(s); }
  const plane = new THREE.PlaneGeometry(1, 1);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
  for (const [type, list] of byType) {
    const tex = signTextures(type);
    // sign faces are retro-reflective: a little self-illumination keeps their colours bright in any light
    const fm = mat({ map: tex.front, alphaTest: 0.5, side: THREE.FrontSide, ...(GFX.pbr ? { emissive: 0xffffff, emissiveMap: tex.front, emissiveIntensity: 0.32 } : {}) }, MS.sign);
    const bm = mat({ map: tex.back, alphaTest: 0.5, side: THREE.FrontSide }, MS.galv);
    const front = new THREE.InstancedMesh(plane, fm, list.length), back = new THREE.InstancedMesh(plane, bm, list.length);
    list.forEach((s, i) => {
      e.set(0, s.yaw, 0); q.setFromEuler(e);
      pos.set(s.x, s.h, s.z); scl.set(s.size, s.size, 1);
      m4.compose(pos, q, scl); front.setMatrixAt(i, m4);
      e.set(0, s.yaw + Math.PI, 0); q.setFromEuler(e);
      const d = { x: Math.sin(s.yaw), z: Math.cos(s.yaw) };
      pos.set(s.x - d.x * 0.02, s.h, s.z - d.z * 0.02);
      m4.compose(pos, q, scl); back.setMatrixAt(i, m4);
    });
    front.name = 'sign:' + type;
    group.add(front, back);
  }
  // poles (instanced)
  const poleGeo = new THREE.CylinderGeometry(0.04, 0.04, 1, 6); poleGeo.translate(0, 0.5, 0);
  const poles = new THREE.InstancedMesh(poleGeo, mat({ color: 0x8a8f94 }, MS.galv), plan.length);
  poles.castShadow = GFX.pbr;
  plan.forEach((s, i) => {
    const d = { x: Math.sin(s.yaw), z: Math.cos(s.yaw) };
    m4.compose(pos.set(s.x - d.x * 0.05, 0, s.z - d.z * 0.05), q.identity(), scl.set(1, s.h + s.size * 0.1, 1));
    poles.setMatrixAt(i, m4);
  });
  group.add(poles);
  // street-name plates
  for (const n of planStreetNames(net)) {
    const nm = mat({ map: nameTexture(n.name), side: THREE.DoubleSide, ...(GFX.pbr ? { emissive: 0xffffff, emissiveMap: nameTexture(n.name), emissiveIntensity: 0.25 } : {}) }, MS.sign);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.45), nm);
    m.position.set(n.x, 2.9, n.z); m.rotation.y = n.yaw;
    group.add(m);
    const p = new THREE.Mesh(poleGeo, poles.material); p.position.set(n.x, 0, n.z); p.scale.set(1, 3.1, 1); group.add(p);
  }
  // flashing amber beacons at zebra crossings (both kerbs)
  const zebras = net.crossings.filter((c) => c.type === 'zebra');
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0x4a3000, toneMapped: false });
  const beacons = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 10, 8), beaconMat, Math.max(1, zebras.length * 2));
  const bpoles = new THREE.InstancedMesh(poleGeo, poles.material, Math.max(1, zebras.length * 2));
  let bi = 0;
  for (const cr of zebras) {
    const r = rightOf(cr.roadDir);
    for (const side of [1, -1]) {
      const p = add(add(cr.center, scale(r, side * (cr.halfRoad + 0.9))), scale(cr.roadDir, side * 2.6));
      m4.compose(pos.set(p.x, 2.75, p.z), q.identity(), scl.set(1, 1, 1)); beacons.setMatrixAt(bi, m4);
      m4.compose(pos.set(p.x, 0, p.z), q.identity(), scl.set(1, 2.6, 1)); bpoles.setMatrixAt(bi, m4);
      bi++;
    }
  }
  beacons.count = bi; bpoles.count = bi;
  group.add(beacons, bpoles);
  let t = 0;
  group.userData.update = (dt) => { t = (t + dt) % 1.0; beaconMat.color.setHex(t < 0.5 ? 0xffaa00 : 0x4a3000); };
  group.userData.plan = plan;
  return group;
}
