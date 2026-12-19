// The learner's car: physics + exterior model + cockpit + live mirrors + indicators + gaze (mirror / blind-spot) tracking.
import * as THREE from 'three';
import { CarPhysics } from './carPhysics.js';
import { vehicleGeometry, lampLayout, VEHICLE_SPECS } from './carModels.js';
import { Cockpit, EYE, MIRRORS, mirrorAngles } from './cockpit.js';
import { LAYER } from '../core/layers.js';
import { vertexSurfMaterial, blobShadowTexture } from '../core/gfx.js';
import { clamp, wrapAngle } from '../core/math2d.js';

const BLINK_PERIOD = 0.72;

export class PlayerCar {
  constructor(scene, settings) {
    this.scene = scene;
    this.settings = settings;
    const spec = VEHICLE_SPECS.sedan;
    this.phys = new CarPhysics({ wheelbase: spec.wheelbase, length: spec.length, width: spec.width });
    this.root = new THREE.Group(); this.root.name = 'player';
    scene.add(this.root);
    this.paint = 0xf5f5f7;
    // exterior (visible in chase/top views and in the side mirrors)
    const body = new THREE.Mesh(vehicleGeometry('sedan'), vertexSurfMaterial({ vertexColors: true, color: this.paint }));
    body.castShadow = true; body.layers.set(LAYER.PLAYER_EXTERIOR);
    this.root.add(body);
    this.body = body;
    // soft contact shadow (stays on the road when the body heaves over a hump)
    const sg = new THREE.PlaneGeometry(spec.width * 1.18, spec.length * 1.06); sg.rotateX(-Math.PI / 2);
    this.blob = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: blobShadowTexture(), transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -8, toneMapped: false, fog: false }));
    this.blob.renderOrder = 1; this.blob.position.y = 0.085; this.root.add(this.blob);
    // exterior lamps
    this.lamps = {};
    const L = lampLayout('sedan');
    const lampGeo = new THREE.BoxGeometry(0.16, 0.1, 0.04);
    for (const [k, p] of Object.entries(L)) {
      if (k === 'barL' || k === 'barR') continue; // roof light bar: emergency vehicles only
      const m = new THREE.Mesh(lampGeo, new THREE.MeshBasicMaterial({ color: 0x222222, toneMapped: false }));
      m.position.set(p[0], p[1], p[2]); m.layers.set(LAYER.PLAYER_EXTERIOR); this.body.add(m); this.lamps[k] = m; // lamps move with the body
    }
    // cockpit
    this.cockpit = new Cockpit(this.paint);
    this.root.add(this.cockpit.group);
    // head (camera mount)
    this.head = new THREE.Object3D(); this.head.position.copy(EYE); this.head.rotation.order = 'YXZ';
    this.root.add(this.head);
    this.headYaw = 0; this.headPitch = 0; this.headTargetYaw = 0; this.headTargetPitch = 0;
    this.glance = { key: null, t: 0 };
    this.mouseLook = { active: false, yaw: 0, pitch: 0 };
    // gaze log (for the rules engine)
    this.checks = { leftMirror: -99, rightMirror: -99, rearMirror: -99, leftShoulder: -99, rightShoulder: -99 };
    this._dwell = { left: 0, right: 0, rear: 0 };
    this.mirrorDirs = { left: mirrorAngles('left'), right: mirrorAngles('right'), rear: mirrorAngles('rear') };
    // indicators
    this.indicator = 'off'; this.hazard = false; this.blinkT = 0; this.blink = false;
    this.indicatorOnAt = -99; this.indicatorYawRef = 0; this.indicatorTurned = false;
    this.indicatorHistory = []; // {t, state}
    this.handbrake = false;
    this.headlights = false;
    this.seatbelt = true;
    this.horn = false;
    this._setupMirrors();
  }

  _setupMirrors() {
    const q = this.settings.quality;
    const scaleRT = q === 'high' ? 1 : q === 'medium' ? 0.75 : 0.5;
    this.mirrorRT = {};
    this.mirrorCams = {};
    const mk = (key, w, h, fov, yawOff, pos) => {
      const rt = new THREE.WebGLRenderTarget(Math.round(w * scaleRT), Math.round(h * scaleRT));
      rt.texture.colorSpace = THREE.SRGBColorSpace;
      const cam = new THREE.PerspectiveCamera(fov, w / h, 0.3, 450);
      cam.position.copy(pos); cam.rotation.order = 'YXZ'; cam.rotation.y = Math.PI + yawOff; cam.rotation.x = -0.035;
      cam.layers.set(LAYER.WORLD);
      if (key !== 'rear') cam.layers.enable(LAYER.PLAYER_EXTERIOR);
      this.root.add(cam);
      this.mirrorRT[key] = rt; this.mirrorCams[key] = cam;
      this.cockpit.mirrorMeshes[key].material = new THREE.MeshBasicMaterial({ map: rt.texture });
    };
    mk('rear', 512, 150, 13, 0, new THREE.Vector3(0, 1.3, 1.9));
    mk('left', 256, 168, 26, -0.22, new THREE.Vector3(-1.02, 1.0, -0.4));
    mk('right', 256, 168, 26, 0.22, new THREE.Vector3(1.02, 1.0, -0.4));
    this._mirrorFrame = 0;
  }

  reset(pose) {
    this.phys.reset(pose.x, pose.z, pose.yaw);
    this.indicator = 'off'; this.hazard = false; this.handbrake = false;
    this.indicatorHistory = [];
    this._sync();
  }

  get x() { return this.phys.x; } get z() { return this.phys.z; } get yaw() { return this.phys.yaw; }
  get speed() { return this.phys.v; } get speedKmh() { return this.phys.speedKmh; }

  setIndicator(state, now) {
    if (this.indicator === state) state = 'off';
    this.indicator = state;
    if (state !== 'off') { this.indicatorOnAt = now; this.indicatorYawRef = this.phys.yaw; this.indicatorTurned = false; this.blinkT = 0; }
    this.indicatorHistory.push({ t: now, state });
    if (this.indicatorHistory.length > 60) this.indicatorHistory.shift();
  }
  toggleHazard(now) { this.hazard = !this.hazard; this.indicatorHistory.push({ t: now, state: this.hazard ? 'hazard' : 'hazard_off' }); }
  // was the given indicator ('left'|'right') active at any time in [t0, t1]? and since when?
  indicatorActiveDuring(side, t0, t1) {
    let state = 'off', since = -99;
    const hist = this.indicatorHistory;
    // state before t0
    for (const h of hist) { if (h.t > t0) break; if (h.state === 'left' || h.state === 'right' || h.state === 'off') { state = h.state; since = h.t; } }
    if (state === side) return { active: true, since };
    for (const h of hist) { if (h.t <= t0) continue; if (h.t > t1) break; if (h.state === side) return { active: true, since: h.t }; }
    return { active: false, since: -99 };
  }

  // head look: glance keys / mouse
  updateHead(dt, input, now, cameraMode) {
    const g = input.glance; // 'left' | 'right' | 'rear' | null  (held)
    if (g !== this.glance.key) { this.glance.key = g; this.glance.t = 0; } else if (g) this.glance.t += dt;
    let ty = 0, tp = 0;
    if (g === 'left' || g === 'right') {
      const m = this.mirrorDirs[g];
      if (this.glance.t < 0.35) { ty = m.yaw; tp = m.pitch; }
      else { ty = g === 'left' ? 1.75 : -1.75; tp = -0.08; } // over-the-shoulder
    } else if (g === 'rear') { ty = this.mirrorDirs.rear.yaw; tp = this.mirrorDirs.rear.pitch; }
    if (input.mouseLook) { ty = clamp(input.mouseLook.yaw, -2.3, 2.3); tp = clamp(input.mouseLook.pitch, -0.7, 0.6); }
    if (input.padLook && (Math.abs(input.padLook.x) > 0.15 || Math.abs(input.padLook.y) > 0.15)) { ty = -input.padLook.x * 1.8; tp = -input.padLook.y * 0.5; }
    const k = Math.min(1, dt * 11);
    this.headYaw += (ty - this.headYaw) * k; this.headPitch += (tp - this.headPitch) * k;
    this.head.rotation.set(this.headPitch, this.headYaw, 0);
    // gaze detection
    const cy = Math.cos(this.headPitch);
    const gaze = new THREE.Vector3(-Math.sin(this.headYaw) * cy, Math.sin(this.headPitch), -Math.cos(this.headYaw) * cy);
    for (const key of ['left', 'right', 'rear']) {
      const ang = gaze.angleTo(this.mirrorDirs[key].dir);
      if (ang < 0.16) { this._dwell[key] += dt; if (this._dwell[key] > 0.1) this.checks[key + 'Mirror'] = now; }
      else this._dwell[key] = 0;
    }
    if (this.headYaw > 1.25) this.checks.leftShoulder = now;
    if (this.headYaw < -1.25) this.checks.rightShoulder = now;
    void cameraMode;
  }

  update(dt, input, env, now) {
    this.handbrake = input.handbrake;
    this.phys.step(dt, { throttle: input.throttle, brakePedal: input.brake, steer: input.steer, handbrake: input.handbrake, analogSteer: input.analogSteer }, env);
    // indicator blink + self-cancel after a turn
    this.blinkT = (this.blinkT + dt) % BLINK_PERIOD;
    this.blink = this.blinkT < BLINK_PERIOD / 2;
    if (this.indicator !== 'off') {
      const turned = Math.abs(wrapAngle(this.phys.yaw - this.indicatorYawRef));
      if (turned > 0.75) this.indicatorTurned = true;
      if (this.indicatorTurned && Math.abs(this.phys.steer) < 0.04) { this.indicator = 'off'; this.indicatorHistory.push({ t: now, state: 'off', auto: true }); }
    }
    this._sync();
  }

  _sync() {
    const b = this.bump;
    this.root.position.set(this.phys.x, b ? b.heave : 0, this.phys.z);
    this.root.rotation.order = 'YXZ';
    this.root.rotation.set(b ? b.pitch : 0, this.phys.yaw, 0);
    // body motion on the suspension (exterior only): nose dives under braking, squats when accelerating,
    // leans out of turns. A damped spring, so it settles smoothly.
    {
      const now = performance.now() / 1000, dt = Math.min(0.05, Math.max(0, now - (this._bodyT || now))); this._bodyT = now;
      const S = this._susp || (this._susp = { p: 0, pv: 0, r: 0, rv: 0 });
      const tp = clamp(this.phys.longAccel * 0.0035, -0.032, 0.014), tr = clamp(-this.phys.latAccel * 0.0038, -0.03, 0.03);
      const w = 9, z = 0.75; // natural frequency (rad/s) and damping ratio
      S.pv += (w * w * (tp - S.p) - 2 * z * w * S.pv) * dt; S.p += S.pv * dt;
      S.rv += (w * w * (tr - S.r) - 2 * z * w * S.rv) * dt; S.r += S.rv * dt;
      this.body.position.y = Math.abs(S.r) * 0.3; // keep the low side off the road while leaning
      this.body.rotation.set(S.p, 0, S.r);
    }
    this.cockpit.setSteer(this.phys.steer);
    // lamps
    const amber = 0xffa000, off = 0x2a2a2a;
    const leftOn = this.blink && (this.indicator === 'left' || this.hazard);
    const rightOn = this.blink && (this.indicator === 'right' || this.hazard);
    this.lamps.indFL.material.color.setHex(leftOn ? amber : off); this.lamps.indRL.material.color.setHex(leftOn ? amber : off);
    this.lamps.indFR.material.color.setHex(rightOn ? amber : off); this.lamps.indRR.material.color.setHex(rightOn ? amber : off);
    const braking = this.phys.braking || this.phys.autoHold || this.phys.longAccel < -3.0; // pedal pressed, held, or hard deceleration
    this.lamps.brakeL.material.color.setHex(braking ? 0xff1a1a : 0x4a0a0a); this.lamps.brakeR.material.color.setHex(braking ? 0xff1a1a : 0x4a0a0a);
  }

  renderMirrors(renderer, scene, enabled) {
    if (!enabled) return;
    const q = this.settings.quality;
    this._mirrorFrame++;
    const every = q === 'low' ? 3 : q === 'medium' ? 2 : 1;
    const keys = ['rear', 'left', 'right'];
    const prevTarget = renderer.getRenderTarget();
    const prevShadow = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    for (let i = 0; i < 3; i++) {
      if (every > 1 && (this._mirrorFrame + i) % every !== 0) continue;
      const k = keys[i];
      renderer.setRenderTarget(this.mirrorRT[k]);
      renderer.render(scene, this.mirrorCams[k]);
    }
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.autoUpdate = prevShadow;
  }

  footprint() { return this.phys.corners(); }
}

export { MIRRORS };
