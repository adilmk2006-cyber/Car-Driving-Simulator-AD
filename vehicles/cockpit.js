// Driver's-eye interior for a left-hand-drive car: dashboard, instrument cluster, steering wheel,
// pillars, hood and three live mirrors (render-to-texture).
import * as THREE from 'three';
import { LAYER } from '../core/layers.js';
import { mat, SURF as MS } from '../core/gfx.js';

export const EYE = new THREE.Vector3(-0.37, 1.2, 0.22); // a slightly raised seat: better view over the bonnet
export const MIRRORS = {
  rear: { pos: new THREE.Vector3(0.0, 1.33, -0.5), w: 0.27, h: 0.075 },
  left: { pos: new THREE.Vector3(-1.0, 1.0, -0.56), w: 0.23, h: 0.15 },
  right: { pos: new THREE.Vector3(0.95, 0.99, -0.95), w: 0.24, h: 0.155 }
};
// head angles (yaw +left, pitch +up) that point the eyes at each mirror
export function mirrorAngles(key) {
  const d = MIRRORS[key].pos.clone().sub(EYE);
  return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)), dir: d.normalize() };
}

// interior materials are made when the first cockpit is built (after the graphics quality is known)
let interiorMat, interiorDark, trimMat, seatMat;

// fine soft-touch grain for plastics and leather (tiles every few centimetres)
let grainTex = null;
function interiorGrain() {
  if (grainTex) return grainTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 64, 64);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900; i++) { const v = 200 + rnd() * 55; ctx.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`; ctx.fillRect(rnd() * 64, rnd() * 64, 1.5, 1.5); }
  grainTex = new THREE.CanvasTexture(c); grainTex.colorSpace = THREE.SRGBColorSpace; grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping; grainTex.repeat.set(12, 12);
  return grainTex;
}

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
    // two-tone interior: dark anti-glare dashboard top, warm grey lower trim, beige leather seats
    const grain = interiorGrain();
    interiorMat = interiorMat || mat({ color: 0x5b554d, map: grain }, { roughness: 0.8 });
    interiorDark = interiorDark || mat({ color: 0x232427, map: grain }, { roughness: 0.85 });
    trimMat = trimMat || mat({ color: 0x8d9095 }, MS.metal);
    seatMat = seatMat || mat({ color: 0x9a8670, map: grain }, { roughness: 0.6 });
    const headliner = mat({ color: 0x9f998f }, { roughness: 0.95 });
    const black = mat({ color: 0x101113 }, { roughness: 0.5 });
    const paint = mat({ color: paintColor }, { roughness: 0.35, metalness: 0.1 });
    // hood (seen through the windscreen)
    // (kept low, as on a real sedan: from the driver's seat the road shows from about 5-6 m ahead of the bumper)
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.06, 1.45), paint);
    hood.position.set(0, 0.85, -1.58); hood.rotation.x = -0.07; g.add(hood);
    const hoodEdge = box(1.76, 0.16, 0.08, paint, 0, 0.74, -2.3); g.add(hoodEdge);
    // dashboard: a sculpted profile (top, rounded edge, instrument face, knee roll) across the car
    const prof = new THREE.Shape();
    prof.moveTo(-1.0, 0.955);
    prof.quadraticCurveTo(-0.8, 1.0, -0.66, 1.0);
    prof.quadraticCurveTo(-0.615, 1.0, -0.62, 0.965);
    prof.lineTo(-0.632, 0.84);
    prof.quadraticCurveTo(-0.64, 0.74, -0.52, 0.69);
    prof.lineTo(-0.55, 0.6);
    prof.lineTo(-1.0, 0.58);
    prof.closePath();
    const dW = 1.72;
    const dashGeo = new THREE.ExtrudeGeometry(prof, { depth: dW, bevelEnabled: false, curveSegments: 10 });
    // shape x -> car z, shape y -> height, extrusion -> across the car (a proper rotation, so faces stay outward)
    dashGeo.applyMatrix4(new THREE.Matrix4().set(0, 0, -1, dW / 2, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
    g.add(new THREE.Mesh(dashGeo, interiorMat));
    // dark anti-glare top skin
    const top = box(dW - 0.02, 0.012, 0.36, interiorDark, 0, 0.996, -0.83); top.rotation.x = 0.1; g.add(top);
    // (no instrument hood: a slim floating display keeps the road just ahead of the car in view)
    // air vents (dark louvres with a bright surround) on the dash face
    for (const vx of [-0.76, -0.04, 0.2, 0.76]) {
      g.add(box(0.15, 0.065, 0.012, trimMat, vx, 0.905, -0.628));
      g.add(box(0.13, 0.05, 0.012, black, vx, 0.905, -0.622));
    }
    // centre console with gear selector and cup holders
    g.add(box(0.26, 0.32, 0.7, interiorMat, 0.02, 0.55, -0.25));
    g.add(box(0.24, 0.02, 0.62, interiorDark, 0.02, 0.715, -0.25));
    g.add(box(0.05, 0.12, 0.05, trimMat, 0.02, 0.76, -0.12)); // gear lever
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 10), black); knob.position.set(0.02, 0.83, -0.12); g.add(knob);
    for (const cz of [-0.38, -0.29]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.012, 16), black); cup.position.set(0.02, 0.722, cz); g.add(cup); }
    // floor, footwell and pedals (so the road does not show under the dashboard)
    g.add(box(1.66, 0.03, 2.6, mat({ color: 0x1c1c1e }, { roughness: 1 }), 0, 0.33, 0.3));
    const fw = box(1.66, 0.04, 0.42, mat({ color: 0x1c1c1e }, { roughness: 1 }), 0, 0.46, -0.85); fw.rotation.x = 0.75; g.add(fw);
    const brake = box(0.09, 0.07, 0.015, trimMat, EYE.x + 0.04, 0.46, -0.7); brake.rotation.x = -0.5; g.add(brake);
    const accel = box(0.05, 0.13, 0.012, trimMat, EYE.x + 0.18, 0.45, -0.72); accel.rotation.x = -0.6; g.add(accel);
    // instrument cluster screen (with a bezel)
    this.clusterCanvas = document.createElement('canvas'); this.clusterCanvas.width = 512; this.clusterCanvas.height = 208;
    this.clusterTex = new THREE.CanvasTexture(this.clusterCanvas); this.clusterTex.colorSpace = THREE.SRGBColorSpace;
    const cluster = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.18), new THREE.MeshBasicMaterial({ map: this.clusterTex, toneMapped: false }));
    cluster.position.set(EYE.x, 0.96, -0.585); cluster.lookAt(EYE.x, EYE.y + 0.05, EYE.z); g.add(cluster);
    const bez = box(0.46, 0.195, 0.02, black, 0, 0, -0.012); cluster.add(bez);
    // centre screen (navigation), mounted like a tablet on the dash
    this.navTex = null;
    this.navMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.17), new THREE.MeshBasicMaterial({ color: 0x111111 }));
    this.navMesh.position.set(0.08, 0.94, -0.615); this.navMesh.lookAt(EYE.x + 0.2, EYE.y, EYE.z); g.add(this.navMesh);
    this.navMesh.add(box(0.285, 0.195, 0.02, black, 0, 0, -0.012));
    // steering wheel: leather rim, three spokes with a bright trim strip, airbag hub
    this.wheelTilt = new THREE.Group(); this.wheelTilt.position.set(EYE.x, 0.915, -0.3); this.wheelTilt.rotation.x = -0.36; g.add(this.wheelTilt);
    this.wheel = new THREE.Group(); this.wheelTilt.add(this.wheel);
    const rimMat = mat({ color: 0x1a1a1c, map: grain }, { roughness: 0.55 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.025, 12, 48), rimMat); this.wheel.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.07, 0.06, 24), interiorDark); hub.rotation.x = Math.PI / 2; this.wheel.add(hub);
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.064, 16), trimMat); badge.rotation.x = Math.PI / 2; this.wheel.add(badge);
    for (const a of [Math.PI / 2 + Math.PI, 0.25, Math.PI - 0.25]) {
      const sp = box(0.17, 0.034, 0.024, interiorDark, Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0); sp.rotation.z = a; this.wheel.add(sp);
      const st = box(0.1, 0.006, 0.026, trimMat, Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0.001); st.rotation.z = a; this.wheel.add(st);
    }
    const mark = box(0.03, 0.02, 0.03, new THREE.MeshBasicMaterial({ color: 0xc8102e }), 0, 0.185, 0.01); this.wheel.add(mark);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.32, 12), interiorDark); col.rotation.x = Math.PI / 2 - 0.36; col.position.set(EYE.x, 0.865, -0.45); g.add(col);
    // pillars, roof, doors (pillar trim matches the headliner, as in most cars)
    const P = (x, y, z) => new THREE.Vector3(x, y, z);
    // slim A pillars (they hide less of the road at junctions) and a slightly higher windscreen top edge
    g.add(beam(P(-0.86, 0.985, -0.88), P(-0.7, 1.455, -0.24), 0.055, headliner));
    g.add(beam(P(0.86, 0.985, -0.88), P(0.7, 1.455, -0.24), 0.055, headliner));
    g.add(box(1.46, 0.06, 0.12, headliner, 0, 1.46, -0.22));          // windscreen header
    g.add(box(1.46, 0.04, 1.75, headliner, 0, 1.49, 0.67)); // headliner
    for (const vx of [-0.38, 0.38]) g.add(box(0.56, 0.025, 0.17, headliner, vx, 1.44, -0.12)); // sun visors (folded up)
    g.add(beam(P(-0.86, 0.97, 0.58), P(-0.74, 1.47, 0.6), 0.1, headliner)); // B pillars
    g.add(beam(P(0.86, 0.97, 0.58), P(0.74, 1.47, 0.6), 0.1, headliner));
    g.add(beam(P(-0.82, 0.97, 1.5), P(-0.66, 1.45, 1.0), 0.16, headliner)); // C pillars
    g.add(beam(P(0.82, 0.97, 1.5), P(0.66, 1.45, 1.0), 0.16, headliner));
    for (const sx of [-1, 1]) {
      g.add(box(0.07, 0.55, 2.4, interiorMat, sx * 0.9, 0.7, 0.3)); // door
      g.add(box(0.1, 0.05, 0.55, interiorDark, sx * 0.84, 0.8, -0.05)); // armrest
      g.add(box(0.012, 0.02, 0.075, trimMat, sx * 0.861, 0.905, -0.4)); // door handle
      const spk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.01, 18), black); spk.rotation.z = Math.PI / 2; spk.position.set(sx * 0.863, 0.55, -0.35); g.add(spk);
    }
    g.add(box(0.12, 0.05, 2.3, interiorDark, -0.87, 0.975, 0.3)); // window sills
    g.add(box(0.12, 0.05, 2.3, interiorDark, 0.87, 0.975, 0.3));
    g.add(box(1.6, 0.06, 0.4, interiorDark, 0, 0.96, 1.7)); // parcel shelf
    g.add(box(1.6, 0.4, 0.1, seatMat, 0, 0.75, 1.9));
    // seats (with headrests)
    for (const [sx, z] of [[0.37, 0.5], [-0.37, 0.52]]) {
      g.add(box(0.5, 0.6, 0.12, seatMat, sx, 0.95, z));
      g.add(box(0.26, 0.16, 0.1, seatMat, sx, 1.33, z + 0.02));
      g.add(box(0.03, 0.08, 0.03, trimMat, sx - 0.07, 1.23, z + 0.02)); g.add(box(0.03, 0.08, 0.03, trimMat, sx + 0.07, 1.23, z + 0.02));
    }
    g.add(box(0.5, 0.15, 0.5, seatMat, 0.37, 0.55, 0.25));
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
      } else g.add(beam(m.pos.clone().add(new THREE.Vector3(0, 0.04, 0)), P(0, 1.46, -0.42), 0.025, interiorDark));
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
