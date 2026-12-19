// Traffic-signal controllers and their 3D light heads.
// Abu Dhabi style "split phasing": each approach gets its own green (all movements incl. left and U-turn),
// followed by an all-red pedestrian phase where every crosswalk shows the green man.
import * as THREE from 'three';
import { GFX, mat, SURF as MS } from '../core/gfx.js';
import { add, scale, rightOf, dirToHeading } from '../core/math2d.js';

const AMBER = 3.0, ALL_RED = 2.0;

export class SignalController {
  constructor(node, opts = {}) {
    this.node = node;
    this.green = opts.green || 11;
    this.pedGreen = opts.pedGreen || 8;
    this.pedFlash = opts.pedFlash || 4;
    // order of approaches (clockwise on the map: N, E, S, W)
    this.order = ['N', 'E', 'S', 'W'].filter((a) => node.arms[a] && node.arms[a].inLanes && node.arms[a].inLanes.length);
    this.phases = [];
    for (const a of this.order) {
      this.phases.push({ kind: 'green', arm: a, dur: this.green });
      this.phases.push({ kind: 'amber', arm: a, dur: AMBER });
      this.phases.push({ kind: 'allred', dur: ALL_RED });
    }
    this.phases.push({ kind: 'ped', dur: this.pedGreen });
    this.phases.push({ kind: 'pedflash', dur: this.pedFlash });
    this.phases.push({ kind: 'allred', dur: ALL_RED });
    this.cycle = this.phases.reduce((s, p) => s + p.dur, 0);
    this.t = opts.offset || 0;
    this.override = null; // e.g. police officer (Phase 2)
    this._compute();
  }
  update(dt) { this.t = (this.t + dt) % this.cycle; this._compute(); }
  _compute() {
    let t = this.t;
    for (let i = 0; i < this.phases.length; i++) {
      const p = this.phases[i];
      if (t < p.dur) { this.phaseIndex = i; this.phase = p; this.phaseT = t; this.phaseLeft = p.dur - t; return; }
      t -= p.dur;
    }
  }
  stateFor(arm) {
    const p = this.phase;
    if (p.arm === arm) return p.kind === 'green' ? 'green' : 'amber';
    return 'red';
  }
  // time (s) until this arm turns green (0 if green now)
  timeUntilGreen(arm) {
    if (this.stateFor(arm) === 'green') return 0;
    let acc = this.phaseLeft;
    for (let k = 1; k <= this.phases.length; k++) {
      const p = this.phases[(this.phaseIndex + k) % this.phases.length];
      if (p.kind === 'green' && p.arm === arm) return acc;
      acc += p.dur;
    }
    return acc;
  }
  // how long the current state of this arm has lasted
  timeInState(arm) {
    const st = this.stateFor(arm);
    if (st !== 'red') return this.phaseT;
    let acc = this.phaseT;
    for (let k = 1; k <= this.phases.length; k++) {
      const p = this.phases[(this.phaseIndex - k + this.phases.length * 2) % this.phases.length];
      if (p.arm === arm && p.kind === 'amber') return acc;
      acc += p.dur;
    }
    return acc;
  }
  pedState() {
    const k = this.phase.kind;
    if (k === 'ped') return 'walk';
    if (k === 'pedflash') return 'flash';
    return 'dont';
  }
}

// ----------------------------------------------------------------------------------------------
// 300 mm lenses, as used on main roads in the UAE
const lampGeo = new THREE.CircleGeometry(0.15, 20);
const housingGeo = new THREE.BoxGeometry(0.44, 1.2, 0.26);
const visorGeo = new THREE.BoxGeometry(0.38, 0.03, 0.22);
const poleGeo = new THREE.CylinderGeometry(0.08, 0.1, 1, 8); poleGeo.translate(0, 0.5, 0);

const OFF = { red: 0x2a0a0a, amber: 0x2a1c05, green: 0x062a12 };
const ON = { red: 0xff2a1a, amber: 0xffa600, green: 0x2bff6a };

// soft halo drawn in front of a lit lamp (only from the front, like the real light)
let glowTex = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c); return glowTex;
}
const glowGeo = new THREE.PlaneGeometry(1.05, 1.05);
let housingMat = null;
function makeHead() {
  const g = new THREE.Group();
  housingMat = housingMat || mat({ color: 0x1b1d20 }, MS.plastic);
  const housing = new THREE.Mesh(housingGeo, housingMat);
  housing.castShadow = GFX.pbr;
  g.add(housing);
  const lamps = {}, glows = {};
  [['red', 0.37], ['amber', 0], ['green', -0.37]].forEach(([k, y]) => {
    const m = new THREE.Mesh(lampGeo, new THREE.MeshBasicMaterial({ color: OFF[k], toneMapped: false }));
    m.position.set(0, y, 0.132); g.add(m); lamps[k] = m;
    const v = new THREE.Mesh(visorGeo, housing.material); v.position.set(0, y + 0.18, 0.24); g.add(v);
    if (GFX.pbr) {
      const gl = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ map: glowTexture(), color: ON[k], transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
      gl.position.set(0, y, 0.15); gl.visible = false; gl.renderOrder = 2; g.add(gl); glows[k] = gl;
    }
  });
  g.userData.lamps = lamps; g.userData.glows = glows;
  return g;
}

function pedTexture(kind) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const ctx = c.getContext('2d');
  ctx.fillStyle = '#111'; ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = kind === 'walk' ? '#2bff6a' : kind === 'dont' ? '#ff2a1a' : '#222';
  if (kind !== 'off') {
    ctx.beginPath(); ctx.arc(32, 14, 6, 0, 7); ctx.fill();
    ctx.lineWidth = 7; ctx.strokeStyle = ctx.fillStyle; ctx.lineCap = 'round';
    if (kind === 'walk') { ctx.beginPath(); ctx.moveTo(32, 22); ctx.lineTo(30, 40); ctx.lineTo(22, 56); ctx.moveTo(30, 40); ctx.lineTo(40, 55); ctx.moveTo(32, 26); ctx.lineTo(22, 36); ctx.moveTo(32, 26); ctx.lineTo(42, 34); ctx.stroke(); }
    else { ctx.beginPath(); ctx.moveTo(32, 22); ctx.lineTo(32, 42); ctx.lineTo(27, 57); ctx.moveTo(32, 42); ctx.lineTo(37, 57); ctx.moveTo(32, 25); ctx.lineTo(24, 42); ctx.moveTo(32, 25); ctx.lineTo(40, 42); ctx.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class SignalSystem {
  constructor(net, scene) {
    this.net = net;
    this.controllers = {};
    this.heads = []; // {group, ctrl, arm}
    this.pedHeads = [];
    this.group = new THREE.Group(); this.group.name = 'signals';
    scene.add(this.group);
    this.pedTex = { walk: pedTexture('walk'), dont: pedTexture('dont'), off: pedTexture('off') };
    let offset = 0;
    for (const node of Object.values(net.nodes)) {
      if (node.type !== 'signal') continue;
      const ctrl = new SignalController(node, { offset });
      offset += 17;
      this.controllers[node.id] = ctrl;
      this._buildNode(node, ctrl);
    }
    this.flash = 0;
  }
  _buildNode(node, ctrl) {
    const poleMat = mat({ color: 0x5d6166 }, MS.galv);
    for (const arm of node.armList) {
      const ins = arm.inLanes; if (!ins || !ins.length) continue;
      const dIn = scale(arm.dir, -1), r = rightOf(dIn);
      const road = arm.road;
      const yaw = dirToHeading(dIn); // faces drivers approaching
      // near-side pole at the stop line (right verge)
      const base = add(node.p, scale(arm.dir, arm.off - 0.5));
      const nearPos = add(base, scale(r, road.hw + 1.0));
      this._pole(nearPos, 3.2, poleMat);
      const h1 = makeHead(); h1.position.set(nearPos.x, 2.9, nearPos.z); h1.rotation.y = yaw; this.group.add(h1);
      this.heads.push({ group: h1, ctrl, arm: arm.name });
      // overhead mast arm over the lanes
      const mastLen = road.hw - road.median / 2 + 1.0;
      const arm3d = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, mastLen + 0.6), poleMat);
      const mastMid = add(nearPos, scale(r, -(mastLen / 2)));
      arm3d.position.set(mastMid.x, 5.6, mastMid.z); arm3d.rotation.y = yaw + Math.PI / 2; this.group.add(arm3d);
      const tall = this._pole(nearPos, 5.7, poleMat);
      void tall;
      for (let k = 0; k < ins.length; k++) {
        const lane = ins[k];
        const p = add(base, scale(r, lane.offset));
        const h = makeHead(); h.position.set(p.x, 4.95, p.z); h.rotation.y = yaw; this.group.add(h);
        this.heads.push({ group: h, ctrl, arm: arm.name });
      }
      // far-side head (across the junction) for drivers at the line
      const far = add(add(node.p, scale(dIn, (dIn.x !== 0 ? node.box.hx : node.box.hz) + 2.5)), scale(r, road.hw + 1.2));
      this._pole(far, 3.2, poleMat);
      const h2 = makeHead(); h2.position.set(far.x, 2.9, far.z); h2.rotation.y = yaw; this.group.add(h2);
      this.heads.push({ group: h2, ctrl, arm: arm.name });
      // second far-side head on the left (on the far road's central median, or its far kerb): drivers in the
      // left lane, and anyone stopped right at the line, can see it ahead
      const opp = node.armList.find((a) => a !== arm && a.dir.x * arm.dir.x + a.dir.z * arm.dir.z < -0.9);
      const farRoad = opp ? opp.road : road;
      const latL = farRoad.median >= 2 ? 0 : -(farRoad.hw + 1.2);
      const farL = add(add(node.p, scale(dIn, (dIn.x !== 0 ? node.box.hx : node.box.hz) + 2.5)), scale(r, latL));
      this._pole(farL, 3.5, poleMat);
      const h3 = makeHead(); h3.position.set(farL.x, 3.2, farL.z); h3.rotation.y = yaw; this.group.add(h3);
      this.heads.push({ group: h3, ctrl, arm: arm.name });
    }
    // pedestrian signals at both ends of each crosswalk
    for (const cr of this.net.crossings) {
      if (cr.node !== node) continue;
      for (const [end, toward] of [[cr.a, cr.b], [cr.b, cr.a]]) {
        const d = { x: toward.x - end.x, z: toward.z - end.z };
        const l = Math.hypot(d.x, d.z); d.x /= l; d.z /= l;
        const p = add(end, scale(cr.roadDir, cr.width / 2 + 0.6));
        this._pole(p, 2.6, poleMat);
        const pm = new THREE.MeshBasicMaterial({ map: this.pedTex.dont, toneMapped: false });
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), pm);
        // face pedestrians waiting at the other end
        m.position.set(p.x, 2.4, p.z); m.rotation.y = dirToHeading(scale(d, -1));
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.12), housingMat || mat({ color: 0x1b1d20 }, MS.plastic));
        box.position.set(p.x - d.x * 0.07, 2.4, p.z - d.z * 0.07); box.rotation.y = m.rotation.y;
        this.group.add(box, m);
        this.pedHeads.push({ mesh: m, ctrl });
      }
    }
  }
  _pole(p, h, mat) {
    const m = new THREE.Mesh(poleGeo, mat); m.position.set(p.x, 0, p.z); m.scale.set(1, h, 1); this.group.add(m); return m;
  }
  update(dt) {
    for (const c of Object.values(this.controllers)) c.update(dt);
    this.flash = (this.flash + dt) % 1;
    for (const h of this.heads) {
      const st = h.ctrl.stateFor(h.arm);
      const L = h.group.userData.lamps;
      L.red.material.color.setHex(st === 'red' ? ON.red : OFF.red);
      L.amber.material.color.setHex(st === 'amber' ? ON.amber : OFF.amber);
      L.green.material.color.setHex(st === 'green' ? ON.green : OFF.green);
      const G = h.group.userData.glows;
      if (G.red) { G.red.visible = st === 'red'; G.amber.visible = st === 'amber'; G.green.visible = st === 'green'; }
    }
    for (const p of this.pedHeads) {
      const st = p.ctrl.pedState();
      const tex = st === 'walk' ? this.pedTex.walk : st === 'flash' ? (this.flash < 0.5 ? this.pedTex.walk : this.pedTex.off) : this.pedTex.dont;
      if (p.mesh.material.map !== tex) { p.mesh.material.map = tex; p.mesh.material.needsUpdate = true; }
    }
  }
  controllerFor(node) { return this.controllers[node.id]; }
  stateForArm(node, armName) { const c = this.controllers[node.id]; return c ? c.stateFor(armName) : 'green'; }
}
