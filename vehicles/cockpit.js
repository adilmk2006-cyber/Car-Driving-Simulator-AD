// Driver's-eye interior for a left-hand-drive car: dashboard, instrument cluster, steering wheel,
// pillars, hood and three live mirrors (render-to-texture).
import * as THREE from 'three';
import { LAYER } from '../core/layers.js';
import { mat, SURF as MS } from '../core/gfx.js';

export const EYE = new THREE.Vector3(-0.37, 1.17, 0.22);
export const MIRRORS = {
  rear: { pos: new THREE.Vector3(0.0, 1.33, -0.5), w: 0.27, h: 0.075 },
  left: { pos: new THREE.Vector3(-1.0, 1.0, -0.56), w: 0.2, h: 0.13 },
  right: { pos: new THREE.Vector3(0.93, 1.0, -0.95), w: 0.2, h: 0.13 }
};
// head angles (yaw +left, pitch +up) that point the eyes at each mirror
export function mirrorAngles(key) {
  const d = MIRRORS[key].pos.clone().sub(EYE);
  return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)), dir: d.normalize() };
}

// interior materials are made when the first cockpit is built (after the graphics quality is known)
let interiorMat, interiorDark, trimMat, seatMat;

function box(w, h, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; }
function beam(a, b, thick, mat) {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.BoxGeometry(thick, thick, len), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); return m;
}

export class Cockpit {
  constructor(paintColor = 0xf2f2f2) {
    this.group = new THREE.Group(); this.group.name = 'cockpit';
    const g = this.group;
    interiorMat = interiorMat || mat({ color: 0x2b2c30 }, { roughness: 0.75 });
    interiorDark = interiorDark || mat({ color: 0x18191b }, { roughness: 0.7 });
    trimMat = trimMat || mat({ color: 0x55575c }, MS.metal);
    seatMat = seatMat || mat({ color: 0x3a3430 }, { roughness: 0.85 });
    const paint = mat({ color: paintColor }, { roughness: 0.35, metalness: 0.1 });
    // hood (seen through the windscreen)
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.06, 1.45), paint);
    hood.position.set(0, 0.92, -1.58); hood.rotation.x = -0.09; g.add(hood);
    const hoodEdge = box(1.76, 0.18, 0.08, paint, 0, 0.82, -2.3); g.add(hoodEdge);
    // dashboard
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.2, 0.5), interiorMat); dash.position.set(0, 0.87, -0.74); g.add(dash);
    const dashTop = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.04, 0.36), interiorDark); dashTop.position.set(0, 0.985, -0.8); dashTop.rotation.x = 0.12; g.add(dashTop);
    g.add(box(0.52, 0.07, 0.24, interiorDark, EYE.x, 1.02, -0.6)); // cluster hood
    g.add(box(0.26, 0.32, 0.7, interiorMat, 0.02, 0.55, -0.25)); // centre console
    g.add(box(0.05, 0.12, 0.05, trimMat, 0.02, 0.76, -0.12)); // gear lever
    // instrument cluster screen
    this.clusterCanvas = document.createElement('canvas'); this.clusterCanvas.width = 512; this.clusterCanvas.height = 208;
    this.clusterTex = new THREE.CanvasTexture(this.clusterCanvas); this.clusterTex.colorSpace = THREE.SRGBColorSpace;
    const cluster = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.18), new THREE.MeshBasicMaterial({ map: this.clusterTex, toneMapped: false }));
    cluster.position.set(EYE.x, 0.955, -0.585); cluster.lookAt(EYE.x, EYE.y + 0.05, EYE.z); g.add(cluster);
    // centre screen (navigation)
    this.navTex = null;
    this.navMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.17), new THREE.MeshBasicMaterial({ color: 0x111111 }));
    this.navMesh.position.set(0.08, 0.94, -0.64); this.navMesh.lookAt(EYE.x + 0.2, EYE.y, EYE.z); g.add(this.navMesh);
    // steering wheel
    this.wheelTilt = new THREE.Group(); this.wheelTilt.position.set(EYE.x, 0.93, -0.3); this.wheelTilt.rotation.x = -0.36; g.add(this.wheelTilt);
    this.wheel = new THREE.Group(); this.wheelTilt.add(this.wheel);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.022, 8, 28), interiorDark); this.wheel.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.05, 12), interiorMat); hub.rotation.x = Math.PI / 2; this.wheel.add(hub);
    for (const a of [Math.PI / 2 + Math.PI, 0.25, Math.PI - 0.25]) {
      const sp = box(0.17, 0.03, 0.02, interiorMat, Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0); sp.rotation.z = a; this.wheel.add(sp);
    }
    const mark = box(0.03, 0.02, 0.03, new THREE.MeshBasicMaterial({ color: 0xc8102e }), 0, 0.185, 0.01); this.wheel.add(mark);
    g.add(box(0.06, 0.06, 0.3, interiorMat, EYE.x, 0.88, -0.45)); // column
    // pillars, roof, doors
    const P = (x, y, z) => new THREE.Vector3(x, y, z);
    g.add(beam(P(-0.84, 0.98, -0.84), P(-0.69, 1.42, -0.22), 0.07, interiorMat));
    g.add(beam(P(0.84, 0.98, -0.84), P(0.69, 1.42, -0.22), 0.07, interiorMat));
    g.add(box(1.46, 0.07, 0.12, interiorMat, 0, 1.425, -0.2));          // windscreen header
    g.add(box(1.46, 0.04, 1.75, mat({ color: 0x8c8780 }, { roughness: 0.95 }), 0, 1.46, 0.67)); // headliner
    g.add(beam(P(-0.86, 0.97, 0.58), P(-0.74, 1.44, 0.6), 0.1, interiorMat)); // B pillars
    g.add(beam(P(0.86, 0.97, 0.58), P(0.74, 1.44, 0.6), 0.1, interiorMat));
    g.add(beam(P(-0.82, 0.97, 1.5), P(-0.66, 1.42, 1.0), 0.16, interiorMat)); // C pillars
    g.add(beam(P(0.82, 0.97, 1.5), P(0.66, 1.42, 1.0), 0.16, interiorMat));
    g.add(box(0.07, 0.55, 2.4, interiorMat, -0.9, 0.7, 0.3)); // doors
    g.add(box(0.07, 0.55, 2.4, interiorMat, 0.9, 0.7, 0.3));
    g.add(box(0.12, 0.05, 2.3, trimMat, -0.87, 0.975, 0.3)); // window sills
    g.add(box(0.12, 0.05, 2.3, trimMat, 0.87, 0.975, 0.3));
    g.add(box(1.6, 0.06, 0.4, interiorDark, 0, 0.96, 1.7)); // parcel shelf
    g.add(box(1.6, 0.4, 0.1, seatMat, 0, 0.75, 1.9));
    // seats
    g.add(box(0.5, 0.6, 0.12, seatMat, 0.37, 0.95, 0.5)); g.add(box(0.5, 0.15, 0.5, seatMat, 0.37, 0.55, 0.25));
    g.add(box(0.5, 0.6, 0.12, seatMat, -0.37, 0.95, 0.52));
    g.add(box(1.4, 0.55, 0.15, seatMat, 0, 0.85, 1.42)); g.add(box(1.4, 0.15, 0.5, seatMat, 0, 0.52, 1.15));
    // mirrors
    this.mirrorMeshes = {};
    for (const key of ['rear', 'left', 'right']) {
      const m = MIRRORS[key];
      const geo = new THREE.PlaneGeometry(m.w, m.h);
      const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); // mirror image
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x333333 }));
      mesh.position.copy(m.pos); mesh.lookAt(EYE);
      const housing = new THREE.Mesh(new THREE.BoxGeometry(m.w + 0.03, m.h + 0.03, 0.05), key === 'rear' ? interiorDark : paint);
      housing.position.copy(m.pos); housing.lookAt(EYE); housing.translateZ(-0.03);
      g.add(housing, mesh);
      this.mirrorMeshes[key] = mesh;
      if (key !== 'rear') { // stalk to the door
        const s = m.pos.clone(); const t = new THREE.Vector3(Math.sign(m.pos.x) * 0.86, 0.97, -0.75);
        g.add(beam(s, t, 0.04, paint));
      } else g.add(beam(m.pos.clone().add(new THREE.Vector3(0, 0.04, 0)), P(0, 1.43, -0.42), 0.025, interiorDark));
    }
    g.traverse((o) => o.layers.set(LAYER.COCKPIT));
    this._lastCluster = 0;
  }
  setSteer(steerRad) { this.wheel.rotation.z = steerRad * 14; }
  setNavTexture(tex) { this.navMesh.material = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }); }

  drawCluster(s) {
    const c = this.clusterCanvas, ctx = c.getContext('2d');
    const W = c.width, H = c.height;
    ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, W, H);
    // speedometer arc
    const cx = 120, cy = 112, R = 86;
    ctx.lineWidth = 8; ctx.strokeStyle = '#222b36'; ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
    const frac = Math.min(1, s.speed / 220);
    ctx.strokeStyle = s.over ? '#ff4a3d' : '#3fb6ff'; ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI * 0.75, Math.PI * 0.75 + frac * Math.PI * 1.5); ctx.stroke();
    ctx.fillStyle = '#9fb3c8'; ctx.font = '14px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let v = 0; v <= 220; v += 40) { const a = Math.PI * 0.75 + (v / 220) * Math.PI * 1.5; ctx.fillText(v, cx + Math.cos(a) * (R - 22), cy + Math.sin(a) * (R - 22)); }
    // limit marker on the arc
    if (s.limit) { const a = Math.PI * 0.75 + (s.limit / 220) * Math.PI * 1.5; ctx.strokeStyle = '#ff2a1a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (R - 9), cy + Math.sin(a) * (R - 9)); ctx.lineTo(cx + Math.cos(a) * (R + 9), cy + Math.sin(a) * (R + 9)); ctx.stroke(); }
    ctx.fillStyle = s.over ? '#ff5a4f' : '#ffffff'; ctx.font = 'bold 46px Arial'; ctx.fillText(Math.round(s.speed), cx, cy - 4);
    ctx.fillStyle = '#9fb3c8'; ctx.font = '14px Arial'; ctx.fillText('km/h', cx, cy + 28);
    // limit sign
    if (s.limit) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(268, 70, 30, 0, 7); ctx.fill(); ctx.lineWidth = 7; ctx.strokeStyle = '#c8102e'; ctx.stroke(); ctx.fillStyle = '#111'; ctx.font = 'bold 26px Arial'; ctx.fillText(s.limit, 268, 71); }
    // gear
    ctx.fillStyle = '#fff'; ctx.font = 'bold 40px Arial'; ctx.fillText(s.gear, 268, 150);
    // indicators
    const blinkOn = s.blink;
    const arrow = (x, dir, on) => { ctx.fillStyle = on ? '#3bd95a' : '#18301c'; ctx.beginPath(); ctx.moveTo(x + dir * 24, 26); ctx.lineTo(x, 8); ctx.lineTo(x, 44); ctx.closePath(); ctx.fill(); ctx.fillRect(dir > 0 ? x - 18 : x, 19, 18, 14); };
    arrow(360, -1, blinkOn && (s.indicator === 'left' || s.hazard));
    arrow(480, 1, blinkOn && (s.indicator === 'right' || s.hazard));
    ctx.fillStyle = s.hazard && blinkOn ? '#ff3b30' : '#3a1414'; ctx.beginPath(); ctx.moveTo(420, 10); ctx.lineTo(440, 44); ctx.lineTo(400, 44); ctx.closePath(); ctx.fill();
    // status icons
    ctx.font = 'bold 15px Arial'; ctx.textAlign = 'left';
    let y = 80;
    const tag = (txt, col) => { ctx.fillStyle = col; ctx.fillText(txt, 340, y); y += 22; };
    if (s.autoHold) tag('AUTO HOLD', '#3bd95a');
    if (s.handbrake) tag('(P) HANDBRAKE', '#ff4a3d');
    if (!s.seatbelt) tag('SEATBELT!', '#ff4a3d');
    if (s.headlights) tag('LIGHTS', '#3fb6ff');
    ctx.fillStyle = '#5f6b78'; ctx.fillText(`ODO ${(s.odo / 1000).toFixed(1)} km`, 340, 190);
    this.clusterTex.needsUpdate = true;
  }
}
