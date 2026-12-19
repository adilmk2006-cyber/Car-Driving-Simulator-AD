// Pedestrians walk the sidewalk graph built by roadNetwork.js. At signalised crossings they wait for the
// green man; at zebra crossings they step out only when approaching drivers can stop; a few jaywalk.
// They report crossing occupancy (crossing.pedsOn / crossing.waiting) so AI drivers and the rules engine
// can react. Rendered as instanced low-poly figures (body, head, two legs, two arms).
import * as THREE from 'three';
import { GFX, mat as gmat, blobShadowMesh } from '../core/gfx.js';
import { makeRng, dist, rightOf, dirToHeading, clamp } from '../core/math2d.js';
import { SURF } from '../world/roadNetwork.js';

const OUTFITS = [
  // [torso, legs, arms, weight]  kandura (white), abaya (black), casual clothes, work uniform
  { torso: 0xf4f4f0, legs: 0xf4f4f0, arms: 0xf4f4f0, w: 0.3, long: true },
  { torso: 0x151515, legs: 0x151515, arms: 0x151515, w: 0.2, long: true },
  { torso: 0x2f5d8a, legs: 0x2b2b33, arms: null, w: 0.15 },
  { torso: 0xb04a3a, legs: 0x3d4a5c, arms: null, w: 0.1 },
  { torso: 0xe0c26a, legs: 0x4a4038, arms: null, w: 0.1 },
  { torso: 0x3d7a4f, legs: 0x22252b, arms: null, w: 0.08 },
  { torso: 0x2a62c9, legs: 0x2a62c9, arms: 0x2a62c9, w: 0.07 } // overalls (workers)
];
const SKIN = [0x8d5a3b, 0xa86f4a, 0xc58c63, 0x6e4430, 0xd2a07a, 0x5b3726];

export class Pedestrians {
  constructor(net, scene, signals, opts = {}) {
    this.net = net; this.signals = signals; this.scene = scene;
    this.g = net.sidewalkGraph;
    this.rng = makeRng(777);
    this.count = opts.count ?? 46;
    this.jaywalkChance = opts.jaywalkChance ?? 0.05;
    this.list = [];
    this.vehicles = () => [];
    this._buildRendering(this.count + 4);
    let guard = 0;
    while (this.list.length < this.count && guard++ < 500) this._spawn();
  }

  _buildRendering(cap) {
    const mat = gmat({ color: 0xffffff }, { roughness: 0.85 });
    const mk = (geo) => {
      const im = new THREE.InstancedMesh(geo, mat, cap);
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      im.count = 0; im.frustumCulled = false; im.castShadow = true; this.scene.add(im); return im;
    };
    const box = (w, h, d, oy) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, oy, 0); return g; };
    // rounded figures on medium/high quality, simple boxes on low
    const cyl = (rt, rb, h, oy, sz = 1, seg = 10) => { const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.scale(1, 1, sz); g.translate(0, oy, 0); return g; };
    if (GFX.pbr) {
      const head = new THREE.SphereGeometry(0.112, 14, 10); head.scale(1, 1.13, 1.05); head.translate(0, 1.63, 0);
      this.parts = {
        torso: mk(cyl(0.2, 0.165, 0.64, 1.17, 0.62)),
        robe: mk(cyl(0.2, 0.28, 0.92, 0.46, 0.78, 14)),
        head: mk(head),
        legL: mk(cyl(0.072, 0.056, 0.86, -0.43, 1, 8)),
        legR: mk(cyl(0.072, 0.056, 0.86, -0.43, 1, 8)),
        armL: mk(cyl(0.05, 0.04, 0.64, -0.3, 1, 8)),
        armR: mk(cyl(0.05, 0.04, 0.64, -0.3, 1, 8))
      };
      // headwear: ghutra / shayla (or hair), a drape down the back for long garments, and the agal cord ring
      const cap = new THREE.SphereGeometry(0.128, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.58); cap.scale(1, 1.05, 1.06); cap.translate(0, 1.645, 0);
      const drape = new THREE.BoxGeometry(0.27, 0.38, 0.05); drape.translate(0, 1.5, 0.12);
      const agal = new THREE.TorusGeometry(0.112, 0.016, 6, 18); agal.rotateX(Math.PI / 2); agal.translate(0, 1.72, 0);
      this.parts.hat = mk(cap); this.parts.drape = mk(drape); this.parts.agal = mk(agal);
    } else {
      this.parts = {
        torso: mk(box(0.42, 0.62, 0.24, 1.17)),
        robe: mk(box(0.44, 0.9, 0.3, 0.45)), // long garment lower part (kandura / abaya)
        head: mk(box(0.21, 0.24, 0.23, 1.62)),
        legL: mk(box(0.15, 0.86, 0.16, -0.43)),
        legR: mk(box(0.15, 0.86, 0.16, -0.43)),
        armL: mk(box(0.1, 0.64, 0.11, -0.3)),
        armR: mk(box(0.1, 0.64, 0.11, -0.3))
      };
    }
    this.blobs = blobShadowMesh(cap, 0.55); this.scene.add(this.blobs); this._bs = new THREE.Vector3(0.75, 1, 0.75); this._bq = new THREE.Quaternion();
    this._m = new THREE.Matrix4(); this._m2 = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler();
    this._v = new THREE.Vector3(); this._one = new THREE.Vector3(1, 1, 1); this._c = new THREE.Color();
  }

  _pickOutfit() { let r = this.rng(), a = 0; for (const o of OUTFITS) { a += o.w; if (r <= a) return o; } return OUTFITS[2]; }

  _spawn(farFrom = null) {
    const edges = this.g.edges.filter((e) => e.type === 'sidewalk' && e.poly.length > 6);
    const e = edges[Math.floor(this.rng() * edges.length)];
    const s = this.rng() * e.poly.length;
    const p = e.poly.pointAt(s);
    if (farFrom && dist(p, farFrom) < 80) return null;
    for (const o of this.list) if (dist(o, p) < 2) return null;
    const outfit = this._pickOutfit();
    const ped = {
      id: this.list.length, isPed: true, x: p.x, z: p.z, dir: { x: 1, z: 0 }, yaw: 0, v: 0,
      speed: 1.05 + this.rng() * 0.5, halfW: 0.3, halfLen: 0.3,
      edge: e, s, fwd: this.rng() < 0.5 ? 1 : -1, lat: 0.4 + this.rng() * 0.8,
      state: 'walk', wait: 0, crossing: null, jay: null, jaywalking: false, hit: false, hitT: 0,
      phase: this.rng() * 6, outfit, skin: SKIN[Math.floor(this.rng() * SKIN.length)],
      cameFrom: null
    };
    this.list.push(ped);
    return ped;
  }

  _edgeEndNode(ped) { return ped.fwd > 0 ? ped.edge.b : ped.edge.a; }

  _chooseNext(ped, node) {
    let opts = node.edges.filter((e) => e !== ped.edge);
    if (!opts.length) opts = node.edges;
    // pedestrians like crossings about half the time, otherwise keep walking along the pavement
    const w = opts.map((e) => (e.type === 'crossing' ? 0.9 : 1.0));
    let r = this.rng() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < opts.length; i++) { r -= w[i]; if (r <= 0) return opts[i]; }
    return opts[0];
  }

  _enterEdge(ped, e, node) {
    ped.edge = e;
    ped.fwd = e.a === node ? 1 : -1;
    ped.s = ped.fwd > 0 ? 0 : e.poly.length;
    if (e.type === 'crossing') {
      ped.state = 'wait'; ped.crossing = e.crossing; ped.wait = 0;
    } else {
      ped.state = 'walk'; ped.crossing = null;
      if (e.poly.length > 30 && this.rng() < this.jaywalkChance) ped.jayAt = 6 + this.rng() * (e.poly.length - 12);
      else ped.jayAt = null;
    }
  }

  // can a pedestrian step onto this crossing now?
  _crossingGo(ped, cr) {
    if (cr.type === 'signal') {
      const ctrl = this.signals.controllerFor(cr.node);
      return ctrl ? ctrl.pedState() === 'walk' : true;
    }
    // zebra: wait until every approaching driver could comfortably stop
    for (const o of this.vehicles()) {
      const rx = cr.center.x - o.x, rz = cr.center.z - o.z;
      const along = rx * o.dir.x + rz * o.dir.z;
      const lat = Math.abs(rx * o.dir.z - rz * o.dir.x);
      if (lat > cr.halfRoad + 1.5 || along < -3 || along > 80) continue;
      const v = Math.abs(o.v || 0);
      const d = along - (o.halfLen || 2.3) - cr.width / 2;
      if (Math.abs(along) < (o.halfLen || 2.3) + 2.5) return false; // a car is on the crossing
      if (v > 0.5 && (d < (v * v) / (2 * 3.0) + 3 || d < 6)) return false;
    }
    return true;
  }

  // A jaywalker is careless, not suicidal: only step out if no vehicle will reach the line we are about
  // to walk along before we are across (plus a margin). Drivers must still anticipate them.
  _gapForJaywalk(ped) {
    const j = ped.jay, a = j.from, b = j.to;
    const len = dist(a, b), ux = (b.x - a.x) / (len || 1), uz = (b.z - a.z) / (len || 1);
    const tCross = len / (ped.speed * 1.25) + 2.5;
    for (const o of this.vehicles()) {
      const dx = a.x - o.x, dz = a.z - o.z;
      if (Math.hypot(dx, dz) < 12 || dist(b, o) < 12) return false;
      // where does the vehicle's heading line cross the walking line?
      const den = o.dir.x * uz - o.dir.z * ux;
      if (Math.abs(den) < 0.2) continue; // driving parallel to our line
      const t = (dx * uz - dz * ux) / den;          // metres ahead of the vehicle
      const u = (dx * o.dir.z - dz * o.dir.x) / den; // metres along our line from the start
      if (t < -3 || u < -4 || u > len + 4) continue;
      const sp = Math.max(Math.abs(o.v), 0.1);
      if (t < 15 || (sp > 1 && t / sp < tCross)) return false;
    }
    return true;
  }

  // find the far side of the road from point p walking along direction dir
  _planJaywalk(ped) {
    const p = { x: ped.x, z: ped.z };
    const d = ped.edge.poly.dirAt(ped.s);
    for (const side of [1, -1]) {
      const n = rightOf(d); n.x *= side; n.z *= side;
      let seenRoad = false, end = null;
      for (let k = 1; k < 80; k++) {
        const q = { x: p.x + n.x * k * 0.5, z: p.z + n.z * k * 0.5 };
        const sf = this.net.surfaceAt(q.x, q.z);
        if (sf === SURF.ROAD) seenRoad = true;
        else if (sf === SURF.ISLAND) break; // median: give up (no crossing over raised medians)
        else if (seenRoad && sf === SURF.SIDEWALK) { end = { x: q.x + n.x * 1.6, z: q.z + n.z * 1.6 }; break; }
        else if (!seenRoad && k > 6) break;
      }
      if (end) return { from: p, to: end, dir: n };
    }
    return null;
  }

  _snapToSidewalk(ped) {
    let best = null;
    for (const e of this.g.edges) {
      if (e.type !== 'sidewalk') continue;
      const pr = e.poly.project(ped.x, ped.z);
      if (!best || pr.d2 < best.d2) best = { e, s: pr.s, d2: pr.d2 };
    }
    if (!best) return;
    ped.edge = best.e; ped.s = best.s; ped.fwd = this.rng() < 0.5 ? 1 : -1; ped.state = 'walk'; ped.jayAt = null;
  }

  update(dt) {
    for (const cr of this.net.crossings) { cr.pedsOn = 0; cr.waiting = 0; }
    for (const ped of this.list) this._updatePed(ped, dt);
    // respawn knocked-down pedestrians after a while (away from the player)
    const player = this.player;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      if (p.hit && p.hitT > 20 && (!player || dist(p, player) > 60)) { this.list.splice(i, 1); }
    }
    let guard = 0;
    while (this.list.length < this.count && guard++ < 10) this._spawn(player);
    this._render();
  }

  _updatePed(ped, dt) {
    if (ped.hit) {
      ped.hitT += dt; ped.v = 0;
      if (ped.state === 'cross' && ped.crossing) ped.crossing.pedsOn++; // still lying on the crossing
      return;
    }
    let target = ped.speed;
    if (ped.state === 'wait') {
      const cr = ped.crossing;
      cr.waiting++;
      ped.v = 0; ped.wait += dt;
      // face the road while waiting
      const e = ped.edge; const d = e.poly.dirs[0];
      ped.dir = ped.fwd > 0 ? d : { x: -d.x, z: -d.z };
      if (this._crossingGo(ped, cr)) { ped.state = 'cross'; }
      else if (ped.wait > 40) { // give up and walk elsewhere
        const node = ped.fwd > 0 ? e.a : e.b;
        const back = node.edges.filter((x) => x !== e);
        if (back.length) { this._enterEdge(ped, back[Math.floor(this.rng() * back.length)], node); }
      }
      this._place(ped);
      return;
    }
    if (ped.state === 'jaywait') {
      ped.v = 0; ped.wait += dt;
      ped.dir = ped.jay.dir;
      if (this._gapForJaywalk(ped)) { ped.state = 'jay'; ped.jaywalking = true; }
      else if (ped.wait > 9) { ped.state = 'walk'; ped.jay = null; }
      return;
    }
    if (ped.state === 'jay') {
      const j = ped.jay;
      const rem = dist(ped, j.to);
      ped.v = ped.speed * 1.25;
      const step = Math.min(rem, ped.v * dt);
      ped.x += j.dir.x * step; ped.z += j.dir.z * step; ped.dir = j.dir;
      ped.phase += step * 3.2;
      if (rem < 0.1) { ped.jaywalking = false; ped.jay = null; this._snapToSidewalk(ped); }
      return;
    }
    if (ped.state === 'cross') {
      ped.crossing.pedsOn++;
      // hurry if the green man is flashing
      if (ped.crossing.type === 'signal') {
        const ctrl = this.signals.controllerFor(ped.crossing.node);
        if (ctrl && ctrl.pedState() !== 'walk') target = ped.speed * 1.45;
      }
    }
    ped.v += clamp(target - ped.v, -3 * dt, 2 * dt);
    const e = ped.edge;
    ped.s += ped.fwd * ped.v * dt;
    ped.phase += ped.v * dt * 3.2;
    if (ped.state === 'walk' && ped.jayAt != null && Math.abs(ped.s - ped.jayAt) < 0.8) {
      ped.jayAt = null;
      const plan = this._planJaywalk(ped);
      if (plan) { ped.jay = plan; ped.state = 'jaywait'; ped.wait = 0; this._place(ped); return; }
    }
    if (ped.s < 0 || ped.s > e.poly.length) {
      const node = this._edgeEndNode(ped);
      ped.s = clamp(ped.s, 0, e.poly.length);
      const next = this._chooseNext(ped, node);
      this._enterEdge(ped, next, node);
    }
    this._place(ped);
  }

  _place(ped) {
    const e = ped.edge;
    const p = e.poly.pointAt(ped.s);
    const d0 = e.poly.dirAt(ped.s);
    const d = ped.fwd > 0 ? d0 : { x: -d0.x, z: -d0.z };
    const r = rightOf(d);
    // keep to the right of the pavement (or of the crossing)
    const lat = e.type === 'crossing' ? ped.lat * 0.9 : ped.lat;
    ped.x = p.x + r.x * lat; ped.z = p.z + r.z * lat;
    if (ped.state !== 'wait') ped.dir = d;
  }

  _render() {
    const P = this.parts;
    const m = this._m, m2 = this._m2, q = this._q, e = this._e, v = this._v, one = this._one, col = this._c;
    let i = 0;
    const set = (im, mat, hex) => { im.setMatrixAt(i, mat); col.setHex(hex); im.setColorAt(i, col); };
    for (const ped of this.list) {
      ped.yaw = dirToHeading(ped.dir);
      const fall = ped.hit ? Math.min(1, ped.hitT * 3) * (Math.PI / 2) : 0;
      e.set(-fall, ped.yaw, 0, 'YXZ'); q.setFromEuler(e);
      v.set(ped.x, 0.04 + (ped.hit ? 0.12 : 0), ped.z);
      v.y = 0.045; m.compose(v, this._bq, this._bs); this.blobs.setMatrixAt(i, m);
      v.set(ped.x, 0.04 + (ped.hit ? 0.12 : 0), ped.z);
      m.compose(v, q, one);
      const o = ped.outfit;
      set(P.torso, m, o.torso);
      set(P.head, m, ped.skin);
      // robe (long garments) or hidden robe (scaled to zero)
      if (o.long) set(P.robe, m, o.legs);
      else { m2.makeScale(0, 0, 0); set(P.robe, m2, o.legs); }
      if (P.hat) {
        // kandura: white ghutra + black agal; abaya: black shayla; others: hair
        const kandura = o.long && o.torso === 0xf4f4f0, abaya = o.long && !kandura;
        set(P.hat, m, kandura ? 0xf6f6f2 : abaya ? 0x141414 : ped.hair || 0x2a1d14);
        if (o.long) set(P.drape, m, kandura ? 0xf6f6f2 : 0x141414); else { m2.makeScale(0, 0, 0); set(P.drape, m2, 0); }
        if (kandura) set(P.agal, m, 0x111111); else { m2.makeScale(0, 0, 0); set(P.agal, m2, 0); }
      }
      const swing = Math.sin(ped.phase) * 0.55 * Math.min(1, ped.v / 1.1);
      const limb = (im, x, y, ang, hex) => {
        m2.makeRotationX(ang); m2.setPosition(x, y, 0);
        m2.premultiply(m);
        set(im, m2, hex);
      };
      limb(P.legL, -0.1, 0.88, swing, o.legs);
      limb(P.legR, 0.1, 0.88, -swing, o.legs);
      const ax = P.hat ? 0.235 : 0.27; // rounded torso is a little narrower than the box one
      limb(P.armL, -ax, 1.44, -swing * 0.8, o.arms ?? ped.skin);
      limb(P.armR, ax, 1.44, swing * 0.8, o.arms ?? ped.skin);
      i++;
    }
    for (const k in P) { const im = P[k]; im.count = i; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
    this.blobs.count = i; this.blobs.instanceMatrix.needsUpdate = true;
  }

  snapshot() { return this.list.map((p) => ({ x: p.x, z: p.z, hit: p.hit, j: p.jaywalking })); }
}
