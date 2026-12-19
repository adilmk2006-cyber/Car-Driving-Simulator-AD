// AI traffic: vehicles follow lane paths through the road network using the Intelligent Driver Model,
// obey signals, STOP / GIVE WAY rules, roundabout priority and pedestrian crossings, change lanes,
// and include some realistic bad drivers (see driverProfiles.js). Rendered with instancing.
import * as THREE from 'three';
import { vehicleGeometry, lampLayout, VEHICLE_SPECS, CAR_COLOURS } from '../vehicles/carModels.js';
import { vertexSurfMaterial, blobShadowMesh } from '../core/gfx.js';
import { PROFILES, pickProfile, range } from './driverProfiles.js';
import { makeRng, dist, rightOf, dirToHeading, clamp, smoothstep, ringAngleOf, ringPoint, DEG } from '../core/math2d.js';

const TYPES = ['sedan', 'suv', 'taxi', 'bus', 'ambulance'];
const TYPE_W = [0.52, 0.27, 0.15, 0.06, 0]; // ambulances are only created by spawnEmergency()
// emergency vehicle driver: faster, keeps left, signals, short headway
const EMERGENCY_PROFILE = { label: 'Ambulance (emergency)', speed: [1.18, 1.22], headway: [0.9, 1.0], indicates: 1, laneChangeTime: [1.6, 2.0], laneGap: 6, amberGo: 1, overtake: 1, prefersLeft: true };
const OPP = { N: 'S', S: 'N', E: 'W', W: 'E' };
const A_MAX = 1.7, B_COMF = 2.3, S0 = 2.2, A_LAT = 2.6;

let nextId = 1;

// Instance colour tints only the white "paint" vertices, so glass, tyres and lamps keep their colours.
export function paintTintMaterial() {
  const tint = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
#if defined( USE_INSTANCING_COLOR ) && defined( USE_COLOR )
  float paintMask = step( 0.985, min( color.r, min( color.g, color.b ) ) );
  vColor.rgb = mix( color, color * instanceColor.rgb, paintMask );
#endif`);
  };
  // per-vertex roughness/metalness (paint, glass, chrome, tyres) on medium/high quality
  return vertexSurfMaterial({ vertexColors: true }, tint, 'paintTint');
}

export class TrafficManager {
  constructor(net, scene, signals, opts = {}) {
    this.net = net; this.scene = scene; this.signals = signals;
    this.rng = makeRng(4242);
    this.target = opts.count ?? 28;
    this.vehicles = [];
    this.player = null; // set each frame: {x,z,yaw,v,dir,halfLen,halfW,path,s}
    this.pedestrians = null;
    this.time = 0;
    this.emergencyEnabled = opts.emergency ?? true;
    this.nextEmergencyAt = opts.firstEmergencyAt ?? 75;
    this._buildRendering(Math.max(4, this.target + 4));
    this._spawnInitial();
  }

  // ---------------------------------------------------------------------------- rendering
  _buildRendering(cap) {
    this.cap = cap;
    // two levels of detail per type: detailed models near the player, simplified ones further away
    this.meshes = {}; this.meshesFar = {};
    const paint = paintTintMaterial();
    for (const t of TYPES) {
      for (const [lod, store, tag] of [[1, this.meshes, ''], [0, this.meshesFar, ':far']]) {
        const im = new THREE.InstancedMesh(vehicleGeometry(t, lod), paint, cap);
        im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
        im.count = 0; im.frustumCulled = false; im.castShadow = true; im.receiveShadow = false; im.name = 'traffic:' + t + tag;
        this.scene.add(im); store[t] = im;
      }
    }
    const lampGeo = new THREE.BoxGeometry(0.2, 0.11, 0.05);
    this.lamps = new THREE.InstancedMesh(lampGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), cap * 8);
    this.lamps.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 24), 3);
    this.lamps.count = 0; this.lamps.frustumCulled = false;
    this.scene.add(this.lamps);
    this.blobs = blobShadowMesh(cap); this.scene.add(this.blobs); this._blobS = new THREE.Vector3();
    this._m4 = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1); this._c = new THREE.Color();
  }

  // ---------------------------------------------------------------------------- spawning
  _pickType() { let r = this.rng(), a = 0; for (let i = 0; i < TYPES.length; i++) { a += TYPE_W[i]; if (r <= a) return TYPES[i]; } return 'sedan'; }

  _spawnInitial() { let guard = 0; while (this.vehicles.length < this.target && guard++ < this.target * 20) this._trySpawn(true); }

  _trySpawn(initial = false) {
    const lanes = this.net.lanes.filter((l) => l.poly.length > 30);
    const total = lanes.reduce((s, l) => s + l.poly.length, 0);
    let r = this.rng() * total, lane = lanes[0];
    for (const l of lanes) { r -= l.poly.length; if (r <= 0) { lane = l; break; } }
    const s = 8 + this.rng() * (lane.poly.length - 16);
    const p = lane.poly.pointAt(s);
    if (this.player && dist(p, this.player) < (initial ? 45 : 90)) return null;
    for (const o of this.vehicles) if (dist(o, p) < 14) return null;
    const type = this._pickType();
    const v = this._makeVehicle(type, lane, s);
    this.vehicles.push(v);
    return v;
  }

  _makeVehicle(type, lane, s) {
    const rng = this.rng;
    const spec = VEHICLE_SPECS[type];
    const emergency = type === 'ambulance';
    const profileKey = type === 'bus' ? 'normal' : emergency ? 'emergency' : pickProfile(rng);
    const prof = emergency ? EMERGENCY_PROFILE : PROFILES[profileKey];
    const v = {
      id: nextId++, type, spec, halfLen: spec.length / 2, halfW: spec.width / 2,
      color: type === 'taxi' ? 0xd8d8d8 : type === 'bus' || emergency ? 0xf4f4f4 : CAR_COLOURS[Math.floor(rng() * CAR_COLOURS.length)],
      emergency, born: this.time, blockedT: 0,
      profileKey, prof, speedF: range(rng, prof.speed) * (type === 'bus' ? 0.85 : 1), headway: range(rng, prof.headway),
      path: lane, s, v: 0, lat: 0, latStart: 0, lcT: 0, lcDur: 1, lcPending: null, prevLat: 0,
      route: null, indicator: 'off', blinkT: rng(), stopWait: 0, cleared: null, committed: false, amberGo: null,
      stuck: 0, ghost: 0, crashed: 0, x: 0, z: 0, yaw: 0, dir: { x: 0, z: -1 }, braking: false, willIndicate: true,
      reason: '', leaderGap: Infinity
    };
    v.v = Math.min(lane.limit / 3.6 * 0.7, 12);
    this._planRoute(v);
    this._pose(v, 0.016);
    return v;
  }

  _planRoute(v) {
    const lane = v.path;
    const cands = lane.siblings.flatMap((l) => l.next);
    if (!cands.length) { v.route = null; return; }
    const w = cands.map((c) => {
      if (c.movement === 'ring') return [0, 1.4, 2.4, 1.2, 0.35, 0.3][c.exitNumber] || 0.5;
      return { straight: 3, right: 1.6, left: 1.2, uturn: 0.35, curve: 1 }[c.movement] || 1;
    });
    let r = this.rng() * w.reduce((a, b) => a + b, 0), pick = cands[0];
    for (let i = 0; i < cands.length; i++) { r -= w[i]; if (r <= 0) { pick = cands[i]; break; } }
    v.route = pick;
    v.willIndicate = this.rng() < v.prof.indicates;
    v.cleared = null; v.committed = false; v.amberGo = null; v.stopWait = 0;
  }

  // ---------------------------------------------------------------------------- emergency vehicles
  // An ambulance with lights and siren appears behind the player from time to time (handbook §1.5.1:
  // slow down, move to the right, stop if necessary). Only on multi-lane roads, in the player's lane.
  spawnEmergency(lane, s) {
    for (const o of this.vehicles) if (o.path === lane && Math.abs(o.s - s) < 12) o.remove = true;
    const amb = this._makeVehicle('ambulance', lane, s);
    amb.v = Math.min(lane.limit / 3.6, 14);
    this.vehicles.push(amb);
    return amb;
  }
  _emergencyTick() {
    const P = this.player;
    if (!this.emergencyEnabled || !P || !P.path) return;
    if (this.vehicles.some((v) => v.emergency)) return;
    if (this.time < this.nextEmergencyAt) return;
    const lane = P.path;
    if (lane.kind !== 'lane' || lane.count < 2 || P.s < 75 || lane.poly.length - P.s < 45 || Math.abs(P.v) < 6) return;
    this.spawnEmergency(lane, P.s - 62);
    this.nextEmergencyAt = this.time + 170 + this.rng() * 90;
  }
  emergencyNear(x, z) { let best = null; for (const v of this.vehicles) if (v.emergency) { const d = Math.hypot(v.x - x, v.z - z); if (!best || d < best.d) best = { v, d }; } return best; }

  // ---------------------------------------------------------------------------- helpers
  _others() {
    const list = this.vehicles.slice();
    if (this.player) list.push(this.player);
    return list;
  }

  // next path for look-ahead only (no side effects)
  _peekNext(v, path) {
    if (path.kind === 'lane' && v.route && v.route.inLane === path) return v.route;
    return path.next[0] || null;
  }

  // next path when actually leaving the current one
  _advanceNext(v) {
    const path = v.path;
    if (path.kind === 'lane') {
      if (!(v.route && v.route.inLane === path)) {
        if (!path.next.length) return null;
        v.route = path.next[Math.floor(this.rng() * path.next.length)];
      }
      return v.route;
    }
    return path.next[0] || null;
  }

  _lookahead(v, D) {
    const pts = [];
    let path = v.path, s = v.s, along = 0, guard = 0;
    while (path && along < D && guard++ < 5) {
      const L = path.poly.length;
      while (s <= L && along <= D) {
        const p = path.poly.pointAt(s);
        pts.push({ x: p.x, z: p.z, dx: p.dir.x, dz: p.dir.z, along, k: path.poly.curvatureAt(s) });
        s += 2.5; along += 2.5;
      }
      s -= L;
      path = this._peekNext(v, path);
    }
    return pts;
  }

  _laneSafe(v, target, gapF = 1) {
    const g = v.prof.laneGap * gapF;
    for (const o of this._others()) {
      if (o === v) continue;
      const pr = target.poly.project(o.x, o.z);
      if (Math.abs(pr.lat) > 2.4) continue;
      const ds = pr.s - v.s;
      const behind = g + Math.max(0, (o.v || 0) - v.v) * 2.5;
      if (ds > -behind - o.halfLen && ds < g * 0.7 + v.halfLen) return false;
    }
    return true;
  }

  _junctionClear(v, node, mode) {
    const myArm = v.path.toArm ? v.path.toArm.name : null;
    for (const o of this._others()) {
      if (o === v) continue;
      const op = o.path; if (!op) continue;
      if (op.kind === 'connector' && op.node === node) {
        if (mode === 'oncoming' && op.inArm && op.inArm.name !== OPP[myArm]) continue;
        if (dist(o, node.p) < 22) return false;
      }
      // side by side at the same line: a bus or truck turning out sweeps the next lane, so do not go together
      if (op.kind === 'lane' && op.to === node && op.toArm && op.toArm.name === myArm && op !== v.path && o.cleared === node.id && (o.halfLen > 3 || v.halfLen > 3)) return false;
      if (op.kind === 'lane' && op.to === node && op.toArm && op.toArm.name !== myArm) {
        if (mode === 'oncoming' && op.toArm.name !== OPP[myArm]) continue;
        const d = op.poly.length - o.s;
        const tta = d / Math.max(o.v, 0.5);
        if (d < 75 && (tta < 5 || d < 12)) return false;
      }
    }
    return true;
  }

  // Uncontrolled junction (handbook §1.4.1 left-hand rule): give way to traffic approaching from the LEFT;
  // when turning left also to oncoming traffic (turning rule §1.4.4). Entries are serialised with a short
  // lock so two drivers never decide to go in the same frame, and a driver who has waited longest at the
  // line goes first when everyone is waiting for someone on their left (four-way stand-off).
  _leftRuleClear(v, node, route) {
    const myArm = v.path.toArm;
    const dIn = { x: -myArm.dir.x, z: -myArm.dir.z };
    const leftDir = { x: dIn.z, z: -dIn.x };
    let leftArm = null, oppArm = null;
    for (const a of node.armList) {
      if (a === myArm) continue;
      if (a.dir.x * leftDir.x + a.dir.z * leftDir.z > 0.7) leftArm = a;
      else if (a.dir.x * dIn.x + a.dir.z * dIn.z > 0.7) oppArm = a;
    }
    if (node._commit && node._commit.v !== v && this.time - node._commit.t < 2.2) return false;
    const box = node.box;
    for (const o of this._others()) {
      if (o === v) continue;
      const op = o.path;
      // anyone inside the junction box
      if (Math.abs(o.x - node.x) < box.hx + 1.5 && Math.abs(o.z - node.z) < box.hz + 1.5 && Math.abs(o.v) > 0.2) return false;
      if (op && op.kind === 'connector' && op.node === node && o.s < op.poly.length - 3) return false;
      if (!op || op.kind !== 'lane' || op.to !== node) continue;
      const d = op.poly.length - o.s - (o.halfLen || 2.3);
      const tta = d / Math.max(Math.abs(o.v), 0.5);
      if (op.toArm === leftArm && d < 60 && (tta < 4.5 || d < 10)) {
        // courtesy: the car on my left is itself stopped at its line and I have waited longer (or equally long and
        // I have the lower id): it is waiting for someone else, so I may go
        const ow = o.stopWait || 0, mw = v.stopWait || 0;
        if (!o.isPlayer && Math.abs(o.v) < 0.3 && d < 6 && mw > 1.2 && (mw > ow + 0.5 || (Math.abs(mw - ow) <= 0.5 && v.id < o.id))) continue;
        return false;
      }
      if (route.movement === 'left' && op.toArm === oppArm && d < 50 && (tta < 4.5 || d < 10)) {
        if (o.route && o.route.inLane === op && o.route.movement === 'left') continue; // two opposite left turns pass each other
        return false;
      }
    }
    return true;
  }

  // is the outer ring lane free alongside us (for leaving from the inner lane across it)?
  _outerLaneClear(v, conn) {
    const node = conn.node, c = node.p;
    const r0 = node.ringRadius(0), w = node.ringLaneWidth;
    const phiV = ringAngleOf(c, v);
    for (const o of this._others()) {
      if (o === v) continue;
      // leaving at the same exit into its own (right-hand) lane: our paths stay side by side
      const op = o.path;
      if (op && op.kind === 'connector' && op.node === node && op.outArm === conn.outArm && op.outLane !== conn.outLane) continue;
      const r = dist(o, c);
      if (r < r0 - w * 0.45 || r > node.Ro + 0.5) continue; // not in the outer lane band
      if (o.isPlayer && Math.abs(o.v) < 0.3 && r > node.Ro - 0.5) continue;
      let dphi = ((ringAngleOf(c, o) - phiV) / DEG) % 360; if (dphi > 180) dphi -= 360; if (dphi < -180) dphi += 360;
      const arc = dphi * DEG * r0; // >0: ahead of us
      const behind = v.halfLen + o.halfLen + 3 + Math.max(0, Math.abs(o.v) - v.v) * 2;
      const ahead = v.halfLen + o.halfLen + 1.5;
      if (arc > -behind && arc < ahead) return false;
    }
    return true;
  }

  _ringClear(v, conn) {
    const node = conn.node, c = node.p;
    const phiC = conn.inArm.angle + 12 * DEG;
    for (const o of this._others()) {
      if (o === v) continue;
      let inRing = false;
      const op = o.path;
      const r = dist(o, c);
      if (o.isPlayer) { inRing = r > node.Ri - 0.5 && r < node.Ro + 0.8 && Math.abs(o.v) > 0.8; }
      else if (op && op.kind === 'connector' && op.node === node && op.control.type === 'roundabout' && op.inArm !== conn.inArm && o.s <= op.sYield - 1 && o.s > op.sYield - 5 && (o.committed || o.v > 2.5)) inRing = true; // about to enter upstream
      else if (op && op.kind === 'connector' && op.node === node && op.control.type === 'roundabout' && o.s > op.sYield - 1) {
        if (op.outArm === conn.inArm) {
          // leaves at our arm, so it never crosses our entry. But a bus or truck swings its front over
          // the arm while turning out, so wait for it if either of us is a long vehicle
          if ((o.halfLen > 3 || v.halfLen > 3) && o.s < op.poly.length && dist(o, ringPoint(c, node.Ro, conn.inArm.angle)) < 24) return false;
          continue;
        }
        inRing = true;
      }
      if (!inRing) continue;
      const psi = ringAngleOf(c, o);
      let delta = ((phiC - psi) / DEG) % 360; if (delta < 0) delta += 360;
      if (delta > 115) continue;
      const arc = delta * DEG * Math.max(r, 6);
      const tta = arc / Math.max(Math.abs(o.v), 0.5);
      if (tta < 4.0 || arc < 9) return false; // the rules engine wants >= 3 s when the player crosses the line
    }
    return true;
  }

  _exitBlocked(v) {
    const out = v.route && v.route.outLane; if (!out) return false;
    for (const o of this._others()) {
      if (o === v || o.path !== out) continue;
      if (o.s < o.halfLen + v.halfLen + 4 && Math.abs(o.v) < 2) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------------------- update
  update(dt, time) {
    this.time = time;
    for (const v of this.vehicles) this._updateVehicle(v, dt);
    // respawn stuck or missing vehicles away from the player
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      if (v.emergency && (time - v.born > 100 || (this.player && dist(v, this.player) > 220))) v.remove = true;
      if ((v.stuck > 50 || v.remove) && (!this.player || dist(v, this.player) > 70 || (v.emergency && v.remove))) this.vehicles.splice(i, 1);
    }
    if (this.vehicles.length < this.target && this.rng() < dt * 2) this._trySpawn(false);
    this._emergencyTick();
    this._render(dt);
  }

  _updateVehicle(v, dt) {
    if (v.crashed > 0) { v.crashed -= dt; v.v = Math.max(0, v.v - 8 * dt); v.indicator = 'hazard'; v.braking = true; this._pose(v, dt); return; }
    if (v.ghost > 0) v.ghost -= dt;
    const path = v.path;
    const L = path.poly.length;
    const limit = path.limit / 3.6;
    let v0 = limit * v.speedF;
    const D = Math.max(35, v.v * 4.5 + 20);
    const pts = this._lookahead(v, D);
    // curvature speed
    for (const p of pts) {
      if (Math.abs(p.k) < 1e-3) continue;
      const vc = Math.sqrt(A_LAT / Math.abs(p.k));
      const allowed = Math.sqrt(vc * vc + 2 * B_COMF * Math.max(0, p.along - 2));
      if (allowed < v0) v0 = allowed;
    }
    // speed humps: crawl over them (about 15 km/h), braking comfortably beforehand
    {
      const HV = 4.2;
      const humpLimit = (hs) => { if (hs < -v.halfLen * 2 - 1.5) return; const a = Math.sqrt(HV * HV + 2 * B_COMF * Math.max(0, hs - v.halfLen)); if (a < v0) v0 = a; };
      for (const h of path.humps || []) humpLimit(h.s - v.s);
      const nx = this._peekNext(v, path);
      if (nx && path.poly.length - v.s < 40) {
        for (const h of nx.humps || []) humpLimit(path.poly.length - v.s + h.s);
        const nx2 = nx.kind === 'connector' ? nx.outLane : null;
        if (nx2) for (const h of nx2.humps || []) humpLimit(path.poly.length - v.s + nx.poly.length + h.s);
      }
    }
    let gap = Infinity, vl = 0, reason = '';
    let leader = null;
    const consider = (g, speed, why, who = null) => { if (g < gap) { gap = g; vl = speed; reason = why; leader = who; } };
    // virtual stop target: IDM halts s0 short of the gap, so shift it to stop ~0.4 m before the line
    const stopAt = (d, why) => consider(d + S0 - 0.4, 0, why);

    // ---- obstacles on the path (vehicles, player, pedestrians) ----
    const peds = this.pedestrians ? this.pedestrians.list : [];
    const others = this._others();
    // mid lane change the body is still partly in the old lane: watch that line too for the next few metres
    const latNow = Math.abs(v.lat) > 0.3 ? v.lat : 0;
    for (const o of others) {
      if (o === v) continue;
      if (v.ghost > 0 && !o.isPlayer) continue;
      const dx = o.x - v.x, dz = o.z - v.z;
      if (dx * dx + dz * dz > (D + 10) * (D + 10)) continue;
      if (dx * v.dir.x + dz * v.dir.z < -3) continue;
      const thr = v.halfW + o.halfW + 0.35;
      // test the other vehicle's centre and both ends (matters for long buses)
      let bestAlong = Infinity, bestPt = null;
      for (const f of [0, -0.75, 0.75]) {
        const ox = o.x + o.dir.x * o.halfLen * f, oz = o.z + o.dir.z * o.halfLen * f;
        let bi = -1, bd = thr * thr;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          let d2 = (ox - p.x) ** 2 + (oz - p.z) ** 2;
          if (latNow && p.along < 15) { const qx = p.x - p.dz * latNow, qz = p.z + p.dx * latNow; d2 = Math.min(d2, (ox - qx) ** 2 + (oz - qz) ** 2); }
          if (d2 < bd) { bd = d2; bi = i; }
        }
        if (bi < 0) continue;
        const a = pts[bi].along - (f === 0 ? o.halfLen : o.halfLen * 0.25);
        if (a < bestAlong) { bestAlong = a; bestPt = pts[bi]; }
      }
      if (!bestPt) continue;
      const proj = o.dir.x * bestPt.dx + o.dir.z * bestPt.dz;
      // oncoming traffic passing alongside is not an obstacle; a car turning across our path is
      if (!o.isPlayer && proj < -0.5) {
        const lat = (o.x - bestPt.x) * -bestPt.dz + (o.z - bestPt.z) * bestPt.dx;
        if (Math.abs(lat) > 1.2) continue;
      }
      // two AI cars side by side on converging paths (a merge, e.g. leaving the inner roundabout lane):
      // the one further ahead goes first and the one behind yields, so they can neither deadlock
      // (both waiting) nor drive into each other (both going)
      if (!o.isPlayer && o.path !== v.path && o.dir.x * v.dir.x + o.dir.z * v.dir.z > 0.7) {
        const lon = dx * v.dir.x + dz * v.dir.z;
        if (lon < -0.05 || (lon <= 0.05 && o.id > v.id)) continue;
      }
      consider(bestAlong - v.halfLen, Math.max(0, (o.v || 0) * proj), o.isPlayer ? 'player' : 'vehicle', o);
    }
    for (const o of peds) {
      if (o.hit) continue;
      const dx = o.x - v.x, dz = o.z - v.z;
      if (dx * dx + dz * dz > D * D || dx * v.dir.x + dz * v.dir.z < 0) continue;
      let best = -1, bd = (v.halfW + 0.9) ** 2;
      for (let i = 0; i < pts.length; i++) { const p = pts[i]; const d2 = (o.x - p.x) ** 2 + (o.z - p.z) ** 2; if (d2 < bd) { bd = d2; best = i; } }
      if (best >= 0) consider(pts[best].along - v.halfLen - 1.5, 0, 'pedestrian');
    }
    v.leaderGap = gap;

    // ---- rules at the end of the current lane ----
    if (v.emergency) {
      // an emergency vehicle with lights and siren may pass red lights and give-way lines, but slowly and
      // carefully (it still stops for pedestrians on crossings)
      if (path.kind === 'lane') {
        const node = path.to; const dLine = L - v.s - v.halfLen - 0.3;
        const careful = node && (node.type === 'signal' || node.type === 'uncontrolled' || node.type === 'roundabout' || (node.type === 'tjunction' && path.toArm && path.toArm.name === node.minorArm));
        if (careful && dLine < 30) v0 = Math.min(v0, 6.5);
        for (const c of path.crossings) this._crossingCheck(v, c.crossing, c.s - v.s, stopAt);
      } else {
        v.committed = true; v0 = Math.min(v0, 8);
        const out = path.outLane;
        if (out) for (const c of out.crossings) this._crossingCheck(v, c.crossing, L - v.s + c.s, stopAt);
      }
    } else if (path.kind === 'lane') {
      const node = path.to, arm = path.toArm;
      const dLine = L - v.s - v.halfLen - 0.3;
      const route = v.route && v.route.inLane === path ? v.route : null;
      if (node.type === 'signal' && arm) {
        const st = this.signals.stateForArm(node, arm.name);
        if (st === 'red') {
          // already over the line, or committed on amber and nearly there: carry on
          if (dLine > -0.5 && !(v.amberGo && dLine < v.v * 1.2)) stopAt(dLine, 'red light');
        } else if (st === 'amber') {
          if (v.amberGo === null) {
            const canStop = dLine > (v.v * v.v) / (2 * 3.2) + 1;
            v.amberGo = dLine < -0.5 || !canStop || (this.rng() < v.prof.amberGo && dLine < v.v * 1.6);
          }
          if (!v.amberGo) stopAt(dLine, 'amber light');
        } else {
          v.amberGo = null;
          if (route && dLine > -0.5 && dLine < 25 && this._exitBlocked(v)) stopAt(dLine, 'exit blocked (yellow box)');
        }
      } else if (node.type === 'tjunction' && arm && arm.name === node.minorArm) {
        if (v.cleared !== node.id) {
          if (node.control === 'stop') {
            if (dLine < 1.8 && v.v < 0.3) v.stopWait += dt;
            if (v.stopWait > 1.0 && this._junctionClear(v, node, 'minor')) v.cleared = node.id;
            else stopAt(dLine, 'STOP sign');
          } else {
            if (dLine < 28) v0 = Math.min(v0, 5.5);
            // keep looking until right at the line; only then commit
            if (dLine < 10) { if (!this._junctionClear(v, node, 'minor')) stopAt(dLine, 'give way'); else if (dLine < 2) v.cleared = node.id; }
          }
        }
      } else if (route && route.control.type === 'left_rule' && v.cleared !== node.id) {
        // junction without signs: approach slowly, give way to the left (and oncoming when turning left)
        if (dLine < 30) v0 = Math.min(v0, 6.0);
        if (dLine < 2 && v.v < 0.3) v.stopWait += dt;
        if (dLine < 9) {
          if (!this._leftRuleClear(v, node, route)) stopAt(dLine, 'give way (left-hand rule)');
          else if (dLine < 2.5) { v.cleared = node.id; node._commit = { v, t: this.time }; }
        }
      } else if (route && route.control.type === 'yield_oncoming' && v.cleared !== node.id) {
        if (dLine < 20) v0 = Math.min(v0, 6);
        if (dLine < 8) { if (!this._junctionClear(v, node, 'oncoming')) stopAt(dLine, 'oncoming traffic'); else if (dLine < 2) v.cleared = node.id; }
      } else if (route && route.control.type === 'roundabout' && !v.committed) {
        const dY = L - v.s + route.sYield - v.halfLen;
        if (dY < 30) v0 = Math.min(v0, 7.5);
        if (dY < 18 && !this._ringClear(v, route)) stopAt(dY, 'roundabout traffic');
      }
      // pedestrian crossings on this lane
      for (const c of path.crossings) this._crossingCheck(v, c.crossing, c.s - v.s, stopAt);
      // crossings on the next lane (e.g. just after a roundabout exit)
      if (route && route.outLane) for (const c of route.outLane.crossings) this._crossingCheck(v, c.crossing, L - v.s + route.poly.length + c.s, stopAt);
    } else if (path.kind === 'connector') {
      if (path.control.type === 'roundabout' && !v.committed) {
        const dY = path.sYield - v.s - v.halfLen;
        if (dY < -0.5) v.committed = true;                    // already over the line: carry on
        else if (!this._ringClear(v, path)) stopAt(dY, 'roundabout traffic');
        else if (dY < 1.5) v.committed = true;                // clear, at the line: go
      }
      // leaving from the inner lane: move across to the outer lane only when it is free alongside
      if (path.control.type === 'roundabout' && path.ringLane > 0 && path.sLaneChange0 != null && v.s < path.sLaneChange1 - 2) {
        const dC = path.sLaneChange0 - v.s - v.halfLen * 0.5;
        if (dC < 20 && !this._outerLaneClear(v, path)) stopAt(Math.max(0, dC), 'roundabout lane change');
      }
      const out = path.outLane;
      if (out) for (const c of out.crossings) this._crossingCheck(v, c.crossing, L - v.s + c.s, stopAt);
    }

    // ---- IDM ----
    let acc;
    const T = v.headway;
    if (gap === Infinity) acc = A_MAX * (1 - Math.pow(v.v / Math.max(v0, 0.1), 4));
    else {
      const dv = v.v - vl;
      const sStar = S0 + Math.max(0, v.v * T + (v.v * dv) / (2 * Math.sqrt(A_MAX * B_COMF)));
      const g = Math.max(gap, 0.05);
      acc = A_MAX * (1 - Math.pow(v.v / Math.max(v0, 0.1), 4) - (sStar / g) ** 2);
    }
    acc = clamp(acc, -9, A_MAX);
    v.braking = acc < -0.8 || v.v < 0.3;
    v.v = Math.max(0, v.v + acc * dt);
    if (gap < 0.3 && reason !== 'pedestrian') v.v = Math.min(v.v, 0.5);
    v.reason = reason; v.leader = leader;
    // stuck detection (ignoring legit waits)
    // a wait is legitimate if it is for a rule, or we queue behind someone whose wait is legitimate
    v.waitLegit = /light|STOP|give way|roundabout|oncoming|pedestrian|box|player/.test(reason) || (reason === 'vehicle' && this._queueLegit(v, leader));
    if (v.v < 0.2 && !v.waitLegit) v.stuck += dt; else v.stuck = Math.max(0, v.stuck - dt * 2);
    if (v.stuck > 12 && v.ghost <= 0) v.ghost = 3.5;
    if (v.emergency) {
      v.blockedT = (reason === 'vehicle' || reason === 'player') && gap < 25 && v.v < 6 ? v.blockedT + dt : Math.max(0, v.blockedT - dt);
    }

    // ---- lane changes ----
    if (path.kind === 'lane') this._laneChangeLogic(v, dt, gap, vl, v0);

    // ---- advance along the path ----
    v.s += v.v * dt;
    while (v.s > v.path.poly.length) {
      const over = v.s - v.path.poly.length;
      const next = this._advanceNext(v);
      if (!next) { v.s = v.path.poly.length; v.v = 0; v.remove = true; break; }
      const wasConnector = v.path.kind === 'connector';
      v.prevPath = v.path; v.path = next; v.s = over;
      v.lat = 0; v.latStart = 0; v.lcPending = null;
      if (next.kind === 'lane' && wasConnector) this._planRoute(v);
      if (next.kind === 'connector') { v.committed = next.control.type !== 'roundabout' ? true : v.committed; }
    }
    // lateral offset decay (lane change)
    if (v.latStart !== 0) {
      // lateral progress goes with forward motion: no sliding sideways while (almost) stopped
      v.lcT += dt * clamp(v.v / 7, 0.12, 1);
      v.lat = v.latStart * (1 - smoothstep(0, 1, v.lcT / v.lcDur));
      if (v.lcT >= v.lcDur) { v.lat = 0; v.latStart = 0; if (v.indicator !== 'hazard') v.indicator = 'off'; }
    }
    this._indicatorLogic(v, dt);
    this._pose(v, dt);
  }

  _crossingCheck(v, cr, ds, stopAt) {
    const d = ds - v.halfLen - cr.width / 2 - 1.2;
    if (d < -1.5) return;
    if (cr.pedsOn > 0) stopAt(d, 'pedestrian');
    else if (cr.type === 'zebra' && cr.waiting > 0 && d > (v.v * v.v) / (2 * 3.5)) stopAt(d, 'pedestrian');
  }

  // queueing behind someone is legitimate if the queue ends at a rule-based wait, the player or a moving
  // car. A queue that loops back on itself is a deadlock: not legitimate, so stuck detection rescues it.
  _queueLegit(v, leader) {
    let c = leader;
    for (let i = 0; c && i < 40; i++) {
      if (c === v) return false;
      if (c.isPlayer || c.v > 0.5) return true;
      if (c.reason !== 'vehicle') return !!c.waitLegit;
      c = c.leader;
    }
    return false;
  }

  _laneChangeLogic(v, dt, gap, vl, v0) {
    const lane = v.path, sibs = lane.siblings;
    if (sibs.length < 2) return;
    if (v.latStart !== 0) return; // changing now
    const sf = lane.solidFrom - 4;
    // could not get into the lane for the planned turn in time: take a movement this lane allows, and
    // decide it early enough to signal properly (a careful driver goes round the block instead)
    if (v.route && v.route.inLane !== lane && v.route.inLane.siblings === sibs && v.s > sf - 25 && lane.next.length) {
      v.route = lane.next[Math.floor(this.rng() * lane.next.length)];
      v.lcPending = null; if (v.indicator !== 'hazard') v.indicator = 'off';
    }
    if (v.s > sf) { v.lcPending = null; return; }
    let want = 0, why = '';
    const emBehind = !v.emergency && this.vehicles.some((o) => o.emergency && o.path === lane && o.s < v.s && v.s - o.s < 70);
    if (v.emergency) {
      // keep to the left lane; if the vehicle ahead will not move over for a long time, pass on the right
      if (v.blockedT > 9 && lane.index > 0 && gap < 30) { want = -1; why = 'pass'; }
      else if (lane.index < sibs.length - 1 && v.blockedT <= 9) { want = 1; why = 'left'; }
    } else if (emBehind && lane.index > 0) { want = -1; why = 'emergency'; }
    else if (v.route && v.route.inLane.siblings === sibs && v.route.inLane !== lane) { want = Math.sign(v.route.inLane.index - lane.index); why = 'route'; }
    else if (v.prof.prefersLeft && lane.index < sibs.length - 1) { want = 1; why = 'left'; }
    else if (gap < 35 && vl < v0 * 0.75 && v.prof.overtake > 0 && lane.index < sibs.length - 1 && this.rng() < v.prof.overtake * dt) { want = 1; why = 'overtake'; }
    else if (!v.prof.prefersLeft && lane.index > 0 && gap > 50 && this.rng() < 0.12 * dt && (!v.route || v.route.inLane.index < lane.index || v.route.inLane.siblings !== sibs)) { want = -1; why = 'keep right'; }
    else if (v.prof.randomLaneChange && this.rng() < v.prof.randomLaneChange * dt) { want = this.rng() < 0.5 ? -1 : 1; why = 'random'; }
    if (want && why !== 'route' && why !== 'emergency' && v.v < 2) want = 0; // no optional lane changes from a standstill
    if (!want) {
      // route lane unreachable -> follow own lane instead
      if (v.route && v.route.inLane !== lane && v.s > sf - 15 && lane.next.length) { v.route = lane.next[Math.floor(this.rng() * lane.next.length)]; }
      return;
    }
    const target = sibs[lane.index + want];
    if (!target) return;
    if (!v.lcPending || v.lcPending.target !== target) v.lcPending = { target, wait: v.willIndicate ? 1.3 : 0.05, t: 0, why };
    const pnd = v.lcPending;
    pnd.t += dt;
    if (v.willIndicate) v.indicator = want > 0 ? 'left' : 'right';
    if (pnd.t < pnd.wait) return;
    const gapF = v.profileKey === 'sudden' ? 0.6 : 1;
    if (this._laneSafe(v, target, gapF)) {
      const off = lane.offset - target.offset; // >0 when moving left
      v.path = target; v.prevPath = null; v.latStart = off; v.lat = off; v.lcT = 0;
      v.lcDur = range(this.rng, v.prof.laneChangeTime);
      v.lcPending = null;
      if (!v.willIndicate) v.indicator = 'off';
    } else if (pnd.t > 6) { v.lcPending = null; if (v.indicator !== 'hazard') v.indicator = 'off'; }
  }

  _indicatorLogic(v, dt) {
    v.blinkT = (v.blinkT + dt) % 0.72;
    if (v.crashed > 0 || v.latStart !== 0 || v.lcPending) return;
    let ind = 'off';
    if (v.willIndicate) {
      const p = v.path;
      if (p.kind === 'lane' && v.route && v.route.inLane === p && p.poly.length - v.s < 45) {
        const m = v.route.movement;
        if (m === 'right') ind = 'right'; else if (m === 'left' || m === 'uturn') ind = 'left';
        else if (m === 'ring') ind = v.route.exitNumber === 1 ? 'right' : v.route.exitNumber >= 3 ? 'left' : 'off';
      } else if (p.kind === 'connector') {
        if (p.movement === 'right') ind = 'right'; else if (p.movement === 'left' || p.movement === 'uturn') ind = 'left';
        else if (p.movement === 'ring') {
          if (v.s > p.sRingEnd - 22 && v.s < p.sRingEnd + 6) ind = 'right';
          else if (p.exitNumber >= 3 && v.s < p.sRingEnd - 22) ind = 'left';
          else if (p.exitNumber === 1) ind = 'right';
        }
      }
    }
    v.indicator = ind;
  }

  // point at distance s along the vehicle's path, running on into the next path or back into the previous one
  _pathPoint(v, s) {
    let poly = v.path.poly;
    if (s > poly.length) {
      const nx = this._peekNext(v, v.path);
      if (nx && s - poly.length <= nx.poly.length) return nx.poly.pointAt(s - poly.length);
      const p = poly.pointAt(poly.length), d = poly.dirAt(poly.length), e = s - poly.length;
      return { x: p.x + d.x * e, z: p.z + d.z * e };
    }
    if (s < 0) {
      const pv = v.prevPath;
      if (pv && pv.poly.length + s >= 0) return pv.poly.pointAt(pv.poly.length + s);
      const p = poly.pointAt(0), d = poly.dirAt(0);
      return { x: p.x + d.x * s, z: p.z + d.z * s };
    }
    return poly.pointAt(s);
  }

  _pose(v, dt) {
    // both axles sit on the path, so long vehicles track realistically through bends instead of
    // swinging their tail sideways into the next lane
    const hw = (v.spec.wheelbase || 2.7) / 2;
    const f = this._pathPoint(v, v.s + hw), b = this._pathPoint(v, v.s - hw);
    const n = Math.hypot(f.x - b.x, f.z - b.z) || 1;
    const d = { x: (f.x - b.x) / n, z: (f.z - b.z) / n };
    const r = rightOf(d);
    v.x = (f.x + b.x) / 2 + r.x * v.lat; v.z = (f.z + b.z) / 2 + r.z * v.lat;
    const latRate = dt > 0 ? (v.lat - v.prevLat) / dt : 0;
    v.prevLat = v.lat;
    const yawCap = v.halfLen > 3 ? 0.1 : 0.2; // long vehicles cannot crab across at an angle
    v.yaw = dirToHeading(d) - clamp(Math.atan2(latRate, Math.max(v.v, 2)), -yawCap, yawCap);
    v.dir = { x: -Math.sin(v.yaw), z: -Math.cos(v.yaw) };
  }

  _render() {
    const counts = {}, countsFar = {}; for (const t of TYPES) { counts[t] = 0; countsFar[t] = 0; }
    const P = this.player;
    const m4 = this._m4, q = this._q, e = this._e, pos = this._p, scl = this._s, col = this._c;
    let li = 0, bi = 0;
    for (const v of this.vehicles) {
      const far = P && (v.x - P.x) ** 2 + (v.z - P.z) ** 2 > 75 * 75;
      const im = far ? this.meshesFar[v.type] : this.meshes[v.type];
      const i = far ? countsFar[v.type]++ : counts[v.type]++;
      e.set(0, v.yaw, 0); q.setFromEuler(e); pos.set(v.x, 0.02, v.z);
      m4.compose(pos, q, scl); im.setMatrixAt(i, m4);
      col.setHex(v.color); im.setColorAt(i, col);
      // soft contact shadow under the body
      pos.set(v.x, 0.085, v.z); this._blobS.set(v.spec.width * 1.18, 1, v.spec.length * 1.06);
      m4.compose(pos, q, this._blobS); this.blobs.setMatrixAt(bi++, m4);
      // lamps
      const L = lampLayout(v.type);
      const blink = v.blinkT < 0.36;
      const lOn = blink && (v.indicator === 'left' || v.indicator === 'hazard');
      const rOn = blink && (v.indicator === 'right' || v.indicator === 'hazard');
      const cs = Math.cos(v.yaw), sn = Math.sin(v.yaw);
      const put = (lp, hex, sc = scl) => {
        pos.set(v.x + lp[0] * cs + lp[2] * sn, lp[1], v.z - lp[0] * sn + lp[2] * cs);
        m4.compose(pos, q, sc); this.lamps.setMatrixAt(li, m4); col.setHex(hex); this.lamps.setColorAt(li, col); li++;
      };
      if (v.emergency && L.barL) {
        // flashing light bar: red and blue alternate
        const ph = (this.time * 2.6 + v.id * 0.13) % 1, a = ph < 0.5;
        this._barS = this._barS || new THREE.Vector3(2.25, 1.35, 6.2);
        put(L.barL, a ? 0xff2020 : 0x3a0606, this._barS); put(L.barR, a ? 0x101830 : 0x2050ff, this._barS);
      }
      put(L.indFL, lOn ? 0xffa000 : 0x3a3a3a); put(L.indRL, lOn ? 0xffa000 : 0x3a2a10);
      put(L.indFR, rOn ? 0xffa000 : 0x3a3a3a); put(L.indRR, rOn ? 0xffa000 : 0x3a2a10);
      put(L.brakeL, v.braking ? 0xff1a1a : 0x4a0808); put(L.brakeR, v.braking ? 0xff1a1a : 0x4a0808);
    }
    for (const t of TYPES) {
      for (const [im, n] of [[this.meshes[t], counts[t]], [this.meshesFar[t], countsFar[t]]]) {
        im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      }
    }
    this.lamps.count = li; this.lamps.instanceMatrix.needsUpdate = true; this.lamps.instanceColor.needsUpdate = true;
    this.blobs.count = bi; this.blobs.instanceMatrix.needsUpdate = true;
  }

  // collision from the player
  onCollision(v) { v.crashed = 12; }

  // snapshot for replay / minimap
  snapshot() { return this.vehicles.map((v) => ({ id: v.id, x: v.x, z: v.z, yaw: v.yaw, l: v.spec.length, w: v.spec.width, ind: v.indicator, type: v.type })); }
}
