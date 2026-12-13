// Camera modes: cockpit (default, first person from the left-hand driver's seat), chase, top-down.
import * as THREE from 'three';
import { LAYER } from './layers.js';

export const CAMERA_MODES = ['cockpit', 'chase', 'top'];

export class CameraRig {
  constructor(renderer, player, settings) {
    this.player = player;
    this.settings = settings;
    this.camera = new THREE.PerspectiveCamera(settings.fov || 72, 1, 0.05, 2200);
    this.mode = 'cockpit';
    this.chasePos = new THREE.Vector3();
    this.chaseLook = new THREE.Vector3();
    this._applyMode();
  }
  setMode(m) { this.mode = m; this._applyMode(); }
  cycle() { this.setMode(CAMERA_MODES[(CAMERA_MODES.indexOf(this.mode) + 1) % CAMERA_MODES.length]); return this.mode; }
  _applyMode() {
    const cam = this.camera;
    if (cam.parent) cam.parent.remove(cam);
    cam.layers.set(LAYER.WORLD);
    if (this.mode === 'cockpit') {
      cam.layers.enable(LAYER.COCKPIT);
      this.player.head.add(cam);
      cam.position.set(0, 0, 0); cam.rotation.set(0, 0, 0);
      cam.near = 0.05;
    } else {
      cam.layers.enable(LAYER.PLAYER_EXTERIOR);
      this.player.scene.add(cam);
      cam.near = 0.3;
      this._snapChase = true;
    }
    cam.fov = this.mode === 'cockpit' ? (this.settings.fov || 72) : 60;
    cam.updateProjectionMatrix();
  }
  resize(w, h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  update(dt) {
    const p = this.player, cam = this.camera;
    if (this.mode === 'chase') {
      const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
      // look-back follows head yaw a little so glances still work
      const yaw = p.yaw + p.headYaw * 0.6;
      const bx = Math.sin(yaw), bz = Math.cos(yaw);
      const target = new THREE.Vector3(p.x + bx * 8.5, 3.6, p.z + bz * 8.5);
      const k = this._snapChase ? 1 : Math.min(1, dt * 5);
      this._snapChase = false;
      this.chasePos.lerp(target, k);
      cam.position.copy(this.chasePos);
      this.chaseLook.set(p.x + fx * 6, 1.2, p.z + fz * 6);
      cam.up.set(0, 1, 0);
      cam.lookAt(this.chaseLook);
    } else if (this.mode === 'top') {
      cam.position.set(p.x, 75, p.z + 0.01);
      cam.up.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); // heading-up
      cam.lookAt(p.x, 0, p.z);
    } else {
      cam.up.set(0, 1, 0);
    }
  }
}
