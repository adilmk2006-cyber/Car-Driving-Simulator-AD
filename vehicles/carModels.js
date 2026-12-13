// Low-poly procedural vehicle geometry. Local axes: -Z = front, +X = right, Y = up, origin at ground under the centre.
// Paint areas use white vertex colour so an instance colour (or material colour) tints them.
import * as THREE from 'three';

const PAINT = [1, 1, 1], GLASS = [0.12, 0.15, 0.19], TYRE = [0.07, 0.07, 0.07], TRIM = [0.18, 0.18, 0.19],
  HEAD = [1.0, 0.97, 0.85], TAIL = [0.75, 0.05, 0.05], CHROME = [0.7, 0.7, 0.72], YEL = [1, 0.85, 0.1];

class MeshBuilder {
  constructor() { this.pos = []; this.col = []; this.nrm = []; }
  quad(a, b, c, d, color) {
    // a,b,c,d counter-clockwise when seen from outside
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const p of [a, b, c, a, c, d]) { this.pos.push(...p); this.col.push(...color); this.nrm.push(nx, ny, nz); }
  }
  // hexahedron from 8 corners: bottom (0..3) and top (4..7), each listed: front-left, front-right, rear-right, rear-left
  hex(c, color, colors = {}) {
    const [b0, b1, b2, b3, t0, t1, t2, t3] = c;
    const col = (k) => colors[k] || color;
    this.quad(t0, t3, t2, t1, col('top'));
    this.quad(b0, b1, b2, b3, col('bottom'));
    this.quad(b0, t0, t1, b1, col('front'));
    this.quad(b2, t2, t3, b3, col('rear'));
    this.quad(b1, t1, t2, b2, col('right'));
    this.quad(b3, t3, t0, b0, col('left'));
  }
  box(cx, cy, cz, sx, sy, sz, color) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    this.hex([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], color);
  }
  // tapered block: bottom half-widths/lengths and top ones, z extents given as [front, rear]
  taper(y0, y1, wb, zb, wt, zt, color, colors) {
    this.hex([[-wb, y0, zb[0]], [wb, y0, zb[0]], [wb, y0, zb[1]], [-wb, y0, zb[1]], [-wt, y1, zt[0]], [wt, y1, zt[0]], [wt, y1, zt[1]], [-wt, y1, zt[1]]], color, colors);
  }
  wheel(x, z, r, w, color = TYRE) {
    const n = 10, side = Math.sign(x);
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const p = (a, xx) => [xx, r + Math.sin(a) * r, z + Math.cos(a) * r];
      const xo = x + side * w / 2, xi = x - side * w / 2;
      if (side > 0) this.quad(p(a0, xo), p(a1, xo), p(a1, xi), p(a0, xi), color);
      else this.quad(p(a0, xi), p(a1, xi), p(a1, xo), p(a0, xo), color);
      // hub cap (outer face)
      const c = [xo, r, z];
      this.pos.push(...c, ...p(side > 0 ? a1 : a0, xo), ...p(side > 0 ? a0 : a1, xo));
      for (let k = 0; k < 3; k++) { this.col.push(...CHROME.map((v) => v * 0.6)); this.nrm.push(side, 0, 0); }
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}

export const VEHICLE_SPECS = {
  sedan: { length: 4.6, width: 1.82, height: 1.45, wheelbase: 2.7 },
  suv: { length: 4.85, width: 1.95, height: 1.78, wheelbase: 2.85 },
  taxi: { length: 4.7, width: 1.82, height: 1.6, wheelbase: 2.75 },
  bus: { length: 12, width: 2.55, height: 3.2, wheelbase: 6.2 },
  truck: { length: 9.5, width: 2.5, height: 3.4, wheelbase: 5.2 },
  ambulance: { length: 5.9, width: 2.05, height: 2.55, wheelbase: 3.5 }
};

function sedan(b, opts = {}) {
  const L = 2.3, W = 0.91;
  b.taper(0.28, 0.62, W, [-L, L], W, [-L + 0.05, L - 0.02], PAINT);              // lower body
  b.taper(0.62, 0.86, W, [-L + 0.05, L - 0.02], W - 0.04, [-L + 0.35, L - 0.12], PAINT); // shoulder / hood
  b.taper(0.86, 1.4, W - 0.06, [-0.95, 1.25], W - 0.2, [-0.3, 0.85], GLASS, { bottom: PAINT });     // greenhouse
  b.taper(1.4, 1.45, W - 0.2, [-0.3, 0.85], W - 0.22, [-0.25, 0.8], PAINT);          // roof
  b.box(0, 0.42, -L - 0.03, 1.7, 0.22, 0.12, TRIM); b.box(0, 0.42, L + 0.03, 1.7, 0.22, 0.12, TRIM); // bumpers
  b.box(-0.62, 0.68, -L + 0.02, 0.42, 0.12, 0.08, HEAD); b.box(0.62, 0.68, -L + 0.02, 0.42, 0.12, 0.08, HEAD);
  b.box(-0.65, 0.72, L - 0.01, 0.4, 0.12, 0.08, TAIL); b.box(0.65, 0.72, L - 0.01, 0.4, 0.12, 0.08, TAIL);
  for (const [x, z] of [[-0.8, -1.35], [0.8, -1.35], [-0.8, 1.35], [0.8, 1.35]]) b.wheel(x, z, 0.33, 0.22);
  if (opts.roofSign) b.box(0, 1.55, 0.25, 0.7, 0.2, 0.3, YEL);
}
function suv(b) {
  const L = 2.42, W = 0.97;
  b.taper(0.32, 0.72, W, [-L, L], W, [-L + 0.05, L - 0.02], PAINT);
  b.taper(0.72, 1.02, W, [-L + 0.05, L - 0.02], W - 0.04, [-L + 0.3, L - 0.05], PAINT);
  b.taper(1.02, 1.7, W - 0.06, [-1.0, 2.25], W - 0.14, [-0.45, 2.15], GLASS, { bottom: PAINT });
  b.taper(1.7, 1.78, W - 0.14, [-0.45, 2.15], W - 0.16, [-0.4, 2.1], PAINT);
  b.box(0, 0.48, -L - 0.03, 1.85, 0.26, 0.12, TRIM); b.box(0, 0.48, L + 0.03, 1.85, 0.26, 0.12, TRIM);
  b.box(-0.66, 0.85, -L + 0.02, 0.42, 0.14, 0.08, HEAD); b.box(0.66, 0.85, -L + 0.02, 0.42, 0.14, 0.08, HEAD);
  b.box(-0.72, 0.95, L - 0.01, 0.3, 0.3, 0.08, TAIL); b.box(0.72, 0.95, L - 0.01, 0.3, 0.3, 0.08, TAIL);
  for (const [x, z] of [[-0.84, -1.45], [0.84, -1.45], [-0.84, 1.4], [0.84, 1.4]]) b.wheel(x, z, 0.38, 0.26);
}
function bus(b) {
  const L = 6, W = 1.27;
  b.taper(0.35, 1.1, W, [-L, L], W, [-L, L], PAINT);
  b.taper(1.1, 2.6, W, [-L, L], W, [-L + 0.15, L], GLASS, { front: GLASS, rear: PAINT });
  b.taper(2.6, 3.2, W, [-L + 0.15, L], W - 0.05, [-L + 0.3, L - 0.1], PAINT);
  b.box(-0.9, 0.7, -L - 0.02, 0.35, 0.15, 0.06, HEAD); b.box(0.9, 0.7, -L - 0.02, 0.35, 0.15, 0.06, HEAD);
  b.box(-1.0, 0.9, L + 0.02, 0.2, 0.4, 0.06, TAIL); b.box(1.0, 0.9, L + 0.02, 0.2, 0.4, 0.06, TAIL);
  for (const [x, z] of [[-1.1, -4.0], [1.1, -4.0], [-1.1, 2.6], [1.1, 2.6], [-1.1, 3.8], [1.1, 3.8]]) b.wheel(x, z, 0.5, 0.3);
}
function truck(b) {
  // cab
  b.taper(0.5, 1.6, 1.24, [-4.75, -2.8], 1.24, [-4.7, -2.8], PAINT);
  b.taper(1.6, 2.7, 1.2, [-4.6, -2.8], 1.15, [-4.3, -2.8], GLASS, { rear: PAINT, left: PAINT, right: PAINT, top: PAINT });
  // cargo box
  b.box(0, 2.0, 0.85, 2.5, 2.8, 7.3, [0.92, 0.92, 0.9]);
  b.box(0, 0.6, 0, 2.3, 0.3, 9.3, TRIM);
  b.box(-0.95, 0.9, -4.77, 0.3, 0.18, 0.06, HEAD); b.box(0.95, 0.9, -4.77, 0.3, 0.18, 0.06, HEAD);
  b.box(-1.0, 0.8, 4.52, 0.25, 0.2, 0.06, TAIL); b.box(1.0, 0.8, 4.52, 0.25, 0.2, 0.06, TAIL);
  for (const [x, z] of [[-1.1, -3.6], [1.1, -3.6], [-1.1, 2.4], [1.1, 2.4], [-1.1, 3.6], [1.1, 3.6]]) b.wheel(x, z, 0.52, 0.32);
}

// emergency ambulance: white van body, red side band, light bar (its lamps flash red/blue via the traffic lamps)
const AMB_RED = [0.86, 0.1, 0.12], AMB_BLUE = [0.1, 0.25, 0.8];
function ambulance(b) {
  const L = 2.95, W = 1.02;
  b.taper(0.35, 0.95, W, [-L, L], W, [-L + 0.05, L], PAINT);
  b.taper(0.95, 1.15, W + 0.01, [-L + 0.05, L], W + 0.01, [-L + 0.15, L], AMB_RED);      // red side band
  b.taper(1.15, 2.45, W, [-L + 0.15, L], W - 0.04, [-L + 0.55, L - 0.05], PAINT);
  b.box(0, 1.75, -L + 0.33, 1.7, 0.55, 0.3, GLASS);                                         // windscreen
  b.box(-W + 0.01, 1.75, -L + 1.05, 0.04, 0.5, 0.9, GLASS); b.box(W - 0.01, 1.75, -L + 1.05, 0.04, 0.5, 0.9, GLASS);
  b.box(0, 2.53, -L + 0.75, 1.4, 0.16, 0.32, TRIM);                                        // light bar base
  b.box(-0.45, 2.66, -L + 0.75, 0.42, 0.12, 0.28, AMB_RED); b.box(0.45, 2.66, -L + 0.75, 0.42, 0.12, 0.28, AMB_BLUE);
  b.box(0, 1.55, L + 0.01, 1.2, 0.5, 0.04, AMB_RED);                                        // rear cross
  b.box(0, 0.5, -L - 0.03, 1.95, 0.26, 0.12, TRIM); b.box(0, 0.5, L + 0.03, 1.95, 0.26, 0.12, TRIM);
  b.box(-0.7, 0.85, -L + 0.02, 0.4, 0.14, 0.08, HEAD); b.box(0.7, 0.85, -L + 0.02, 0.4, 0.14, 0.08, HEAD);
  b.box(-0.8, 1.0, L - 0.01, 0.25, 0.3, 0.08, TAIL); b.box(0.8, 1.0, L - 0.01, 0.25, 0.3, 0.08, TAIL);
  for (const [x, z] of [[-0.88, -1.75], [0.88, -1.75], [-0.88, 1.75], [0.88, 1.75]]) b.wheel(x, z, 0.4, 0.28);
}

const geoCache = new Map();
export function vehicleGeometry(type) {
  if (geoCache.has(type)) return geoCache.get(type);
  const b = new MeshBuilder();
  if (type === 'sedan') sedan(b);
  else if (type === 'taxi') sedan(b, { roofSign: true });
  else if (type === 'suv') suv(b);
  else if (type === 'bus') bus(b);
  else if (type === 'truck') truck(b);
  else if (type === 'ambulance') ambulance(b);
  else sedan(b);
  const g = b.geometry();
  geoCache.set(type, g);
  return g;
}

// Positions of signal lamps (indicators/brake) in local space for a vehicle type.
export function lampLayout(type) {
  const s = VEHICLE_SPECS[type] || VEHICLE_SPECS.sedan;
  const hl = s.length / 2 + 0.03, hw = s.width / 2 - 0.08, y = type === 'bus' || type === 'truck' ? 1.0 : 0.72;
  return {
    indFL: [-hw, y - 0.05, -hl], indFR: [hw, y - 0.05, -hl],
    indRL: [-hw, y + 0.1, hl], indRR: [hw, y + 0.1, hl],
    brakeL: [-hw + 0.25, y, hl], brakeR: [hw - 0.25, y, hl],
    // roof light bar (used by emergency vehicles)
    barL: [-0.45, s.height + 0.13, -s.length / 2 + 0.75], barR: [0.45, s.height + 0.13, -s.length / 2 + 0.75]
  };
}

export const CAR_COLOURS = [0xf2f2f2, 0xf2f2f2, 0xd9d9d9, 0x1d1d1f, 0x9ea3a8, 0x7a1f1f, 0x1f3a6b, 0xb8a27a, 0x2f2f33, 0xffffff, 0x4b5b45, 0xc0c0c8];
