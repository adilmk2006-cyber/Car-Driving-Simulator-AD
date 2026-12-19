// Procedural vehicle geometry. Local axes: -Z = front, +X = right, Y = up, origin at ground under the centre.
// Bodies are lofted from cross-sections ("stations") along the vehicle, so they have rounded shoulders, a
// sloping windscreen, a curved roof and real wheel arches. Every vertex also carries `surf` (roughness,
// metalness) so paint, glass, chrome, plastic and rubber reflect differently while one vehicle type is still
// a single draw call. Paint areas use pure white vertex colour so an instance colour (or material colour)
// tints them; nothing else may be pure white.
import * as THREE from 'three';
import { GFX } from '../core/gfx.js';

// surface types: colour + [roughness, metalness]
const M = {
  paint: { c: [1, 1, 1], s: [0.3, 0.08] },
  glass: { c: [0.15, 0.18, 0.21], s: [0.05, 0.7] },
  tint: { c: [0.08, 0.09, 0.1], s: [0.06, 0.6] },      // dark privacy glass / door glass
  tyre: { c: [0.05, 0.05, 0.055], s: [0.92, 0] },
  wall: { c: [0.09, 0.09, 0.095], s: [0.85, 0] },       // tyre sidewall
  trim: { c: [0.07, 0.072, 0.078], s: [0.55, 0] },
  under: { c: [0.035, 0.035, 0.04], s: [0.95, 0] },
  chrome: { c: [0.8, 0.8, 0.82], s: [0.16, 1] },
  rim: { c: [0.66, 0.67, 0.69], s: [0.28, 1] },
  dish: { c: [0.2, 0.2, 0.21], s: [0.5, 0.7] },
  head: { c: [0.9, 0.92, 0.95], s: [0.06, 0.4] },
  tail: { c: [0.5, 0.025, 0.035], s: [0.12, 0.1] },
  reverse: { c: [0.85, 0.85, 0.85], s: [0.1, 0.2] },
  plate: { c: [0.94, 0.94, 0.9], s: [0.45, 0] },
  plateRed: { c: [0.75, 0.08, 0.1], s: [0.45, 0] },
  plateText: { c: [0.12, 0.12, 0.14], s: [0.5, 0] },
  yellow: { c: [1, 0.8, 0.08], s: [0.4, 0] },
  red: { c: [0.82, 0.07, 0.09], s: [0.32, 0.05] },
  blue: { c: [0.07, 0.2, 0.78], s: [0.3, 0.05] },
  amber: { c: [0.95, 0.55, 0.06], s: [0.25, 0] },
  cargo: { c: [0.93, 0.93, 0.91], s: [0.55, 0.2] },
  green: { c: [0.05, 0.45, 0.25], s: [0.35, 0.05] }
};

// level of detail of the geometry being built: 1 = close-up, 0 = distant traffic (fewer stations, simple wheels)
let LOD = 1;

const v3sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nrm3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
// piecewise-linear profile from [[z, value], ...]
function prof(keys, z) {
  if (z <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (z <= keys[i][0]) { const [z0, a] = keys[i - 1], [z1, b] = keys[i]; return lerp(a, b, (z - z0) / (z1 - z0 || 1)); }
  return keys[keys.length - 1][1];
}

class MeshBuilder {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.srf = []; }
  _v(p, n, m) { this.pos.push(p[0], p[1], p[2]); this.nrm.push(n[0], n[1], n[2]); this.col.push(m.c[0], m.c[1], m.c[2]); this.srf.push(m.s[0], m.s[1]); }
  // triangle with per-vertex normals; the winding is chosen so the face points the same way as the normals
  tri(a, b, c, na, nb, nc, m) {
    const g = cross(v3sub(b, a), v3sub(c, a));
    if (dot3(g, [na[0] + nb[0] + nc[0], na[1] + nb[1] + nc[1], na[2] + nb[2] + nc[2]]) < 0) { [b, c] = [c, b]; [nb, nc] = [nc, nb]; }
    this._v(a, na, m); this._v(b, nb, m); this._v(c, nc, m);
  }
  quadN(a, b, c, d, na, nb, nc, nd, m) { this.tri(a, b, c, na, nb, nc, m); this.tri(a, c, d, na, nc, nd, m); }
  flat(a, b, c, d, n, m) { this.quadN(a, b, c, d, n, n, n, n, m); }
  box(cx, cy, cz, sx, sy, sz, m, skipBottom = true) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    this.flat([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0], m);
    this.flat([x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], [-1, 0, 0], m);
    this.flat([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], m);
    if (!skipBottom) this.flat([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], m);
    this.flat([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], m);
    this.flat([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [0, 0, -1], m);
  }
  // flat rectangle facing +z / -z (front/rear details) or +x / -x (side details)
  panelZ(cx, cy, z, w, h, facing, m) { const n = [0, 0, facing]; this.flat([cx - w / 2, cy - h / 2, z], [cx + w / 2, cy - h / 2, z], [cx + w / 2, cy + h / 2, z], [cx - w / 2, cy + h / 2, z], n, m); }
  panelX(x, cy, cz, len, h, facing, m) { const n = [facing, 0, 0]; this.flat([x, cy - h / 2, cz - len / 2], [x, cy + h / 2, cz - len / 2], [x, cy + h / 2, cz + len / 2], [x, cy - h / 2, cz + len / 2], n, m); }

  // ---- lofted body ----
  // stations: [{ z, yb, ys, yr, hw, hr, rs, rr, top }] from front (-z) to rear (+z).
  // top: 'hood' | 'ws' (windscreen) | 'roof' | 'rw' (rear window) | 'deck' (trunk / flat top)
  // style(seg, label, zMid, yMid) -> surface for each quad
  loft(stations, style) {
    const LABELS = ['under', 'under', 'low', 'side', 'side', 'side', 'side', 'belt', 'glass', 'glass', 'roof', 'roof', 'roof'];
    const half = (s) => {
      const rb = Math.min(0.08, (s.ys - s.yb) * 0.3), rs = s.rs, rr = s.rr, hwb = s.hw - (s.tuck ?? 0.04);
      const hg = s.hw - rs - 0.02;
      const ym = s.yb + rb + (s.ys - rs - s.yb - rb) * 0.55;
      return [
        [0, s.yb], [hwb - rb, s.yb], [hwb - rb * 0.3, s.yb + rb * 0.3], [hwb, s.yb + rb],
        [s.hw + (s.bulge ?? 0.015), ym], [s.hw, s.ys - rs], [s.hw - rs * 0.3, s.ys - rs * 0.3], [s.hw - rs, s.ys],
        [hg, s.ys + 0.01], [(hg + s.hr) / 2 + 0.008, (s.ys + 0.01 + s.yr - rr) / 2], [s.hr, s.yr - rr],
        [s.hr - rr * 0.3, s.yr - rr * 0.3], [s.hr - rr, s.yr], [0, s.yr + (s.crown ?? 0.02)]
      ];
    };
    const H = 14, N = 2 * (H - 1); // full ring: right half bottom->top, then left half top->bottom
    const rings = stations.map((s) => {
      const h = half(s), ring = [];
      for (let k = 0; k < H; k++) ring.push([h[k][0], h[k][1], s.z]);
      for (let k = H - 2; k >= 1; k--) ring.push([-h[k][0], h[k][1], s.z]);
      return ring;
    });
    const labelOf = (j) => (j < H - 1 ? LABELS[j] : LABELS[N - 1 - j]);
    // smooth normals from the grid
    const S = stations.length;
    const normals = rings.map((ring, i) => ring.map((p, j) => {
      const a = ring[(j + 1) % N], b = ring[(j - 1 + N) % N];
      const t1 = v3sub(a, b);
      const pn = rings[Math.min(S - 1, i + 1)][j], pp = rings[Math.max(0, i - 1)][j];
      let t2 = v3sub(pn, pp); if (Math.hypot(...t2) < 1e-6) t2 = [0, 0, 1];
      let n = nrm3(cross(t1, t2));
      const st = stations[i], yc = (st.yb + st.yr) / 2;
      if (dot3(n, [p[0], p[1] - yc, 0]) < 0) n = [-n[0], -n[1], -n[2]];
      return n;
    }));
    for (let i = 0; i < S - 1; i++) {
      const zMid = (stations[i].z + stations[i + 1].z) / 2;
      const seg = segTop(stations[i].top, stations[i + 1].top);
      for (let j = 0; j < N; j++) {
        const j1 = (j + 1) % N;
        const a = rings[i][j], b = rings[i][j1], c = rings[i + 1][j1], d = rings[i + 1][j];
        const m = style(seg, labelOf(j), zMid, (a[1] + b[1] + c[1] + d[1]) / 4, Math.sign(a[0] + b[0]));
        this.quadN(a, b, c, d, normals[i][j], normals[i][j1], normals[i + 1][j1], normals[i + 1][j], m);
      }
    }
    // end caps
    for (const [i, nz] of [[0, -1], [S - 1, 1]]) {
      const ring = rings[i];
      let cx = 0, cy = 0; for (const p of ring) { cx += p[0]; cy += p[1]; } cx /= N; cy /= N;
      const c = [cx, cy, ring[0][2]], n = [0, 0, nz];
      for (let j = 0; j < N; j++) {
        const lab = labelOf(j);
        const m = lab === 'under' || lab === 'low' ? M.trim : M.paint;
        this.tri(c, ring[j], ring[(j + 1) % N], n, n, n, m);
      }
    }
  }

  // ---- wheels: tyre (lathe), rim with five spokes, hub ----
  wheel(x, z, r, w) {
    const side = Math.sign(x), n = !LOD ? 8 : GFX.quality === 'low' ? 12 : 18;
    const prof = LOD ? [[0.64, -0.5], [0.9, -0.52], [1, -0.32], [1, 0.32], [0.9, 0.52], [0.64, 0.5]] : [[0.64, -0.5], [1, -0.4], [1, 0.4], [0.64, 0.5]];
    const tread = LOD ? 2 : 1;
    const P = (rad, ax, a) => [x + side * ax * w, r + Math.sin(a) * rad * r, z + Math.cos(a) * rad * r];
    const Nn = (nr, na, a) => nrm3([side * na, Math.sin(a) * nr, Math.cos(a) * nr]);
    // profile normals (radial, axial)
    const pn = prof.map((p, k) => {
      const a = prof[Math.max(0, k - 1)], b = prof[Math.min(prof.length - 1, k + 1)];
      const dr = b[0] - a[0], da = b[1] - a[1];
      let nr = da, na = -dr; if (nr * p[0] + na * p[1] * 0.5 < 0) { nr = -nr; na = -na; }
      const l = Math.hypot(nr, na) || 1; return [nr / l, na / l];
    });
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      for (let k = 0; k < prof.length - 1; k++) {
        const m = k === tread ? M.tyre : M.wall;
        this.quadN(P(prof[k][0], prof[k][1], a0), P(prof[k + 1][0], prof[k + 1][1], a0), P(prof[k + 1][0], prof[k + 1][1], a1), P(prof[k][0], prof[k][1], a1),
          Nn(pn[k][0], pn[k][1], a0), Nn(pn[k + 1][0], pn[k + 1][1], a0), Nn(pn[k + 1][0], pn[k + 1][1], a1), Nn(pn[k][0], pn[k][1], a1), m);
      }
    }
    // rim (outer face): lip ring, dark dish, spokes, hub
    const xo = x + side * (w * 0.48), xd = x + side * (w * 0.3), out = [side, 0, 0];
    const ring = (r0, r1, xx, m, xx1 = xx) => {
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
        const p = (rad, a, X) => [X, r + Math.sin(a) * rad * r, z + Math.cos(a) * rad * r];
        this.flat(p(r0, a0, xx1), p(r1, a0, xx), p(r1, a1, xx), p(r0, a1, xx1), out, m);
      }
    };
    ring(0.58, 0.66, xo, M.rim);
    if (!LOD) { ring(0, 0.58, xd, M.dish); return; }
    ring(0.16, 0.6, xd, M.dish);
    const spokes = 5;
    for (let s = 0; s < spokes; s++) {
      const a = (s / spokes) * Math.PI * 2, da = 0.16;
      const p = (rad, aa, X) => [X, r + Math.sin(aa) * rad * r, z + Math.cos(aa) * rad * r];
      this.flat(p(0.16, a - da * 1.6, xo - side * 0.01), p(0.6, a - da * 0.55, xo), p(0.6, a + da * 0.55, xo), p(0.16, a + da * 1.6, xo - side * 0.01), out, M.rim);
    }
    ring(0, 0.17, xo + side * 0.01, M.rim, xo + side * 0.005);
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('surf', new THREE.Float32BufferAttribute(this.srf, 2));
    g.computeBoundingSphere();
    return g;
  }
}

// the visual type of a quad strip between two stations
function segTop(a, b) {
  if (a === 'ws' || b === 'ws') return (a === 'hood' || b === 'hood') && !(a === 'ws' && b === 'ws') ? 'ws' : 'ws';
  if (a === 'rw' || b === 'rw') return 'rw';
  if (a === 'roof' && b === 'roof') return 'roof';
  return a === 'hood' || b === 'hood' ? 'hood' : 'deck';
}

// Build the station list for a body from its profiles.
// p: { L, wheels: [z...], r (wheel radius), ybase, ys: keys, yr: keys (roof line), hw: keys, hrRoof, rs, rr,
//      tops: [[zFrom, top], ...] }
function stations(p) {
  const L2 = p.L / 2, fine = GFX.quality !== 'low' && LOD > 0;
  const zs = new Set();
  const step = (fine ? 0.24 : 0.5) * Math.max(1, p.L / 6);
  for (let z = -L2; z <= L2 + 1e-6; z += step) zs.add(+z.toFixed(4));
  const archR = p.r + (p.archGap ?? 0.05), na = fine ? 5 : 2;
  for (const wz of p.wheels) for (let k = -na; k <= na; k++) zs.add(+(wz + (k / na) * archR * 1.04).toFixed(4));
  for (const d of fine ? [0, 0.03, 0.08, 0.15, 0.25] : [0, 0.06, 0.2]) { zs.add(+(-L2 + d).toFixed(4)); zs.add(+(L2 - d).toFixed(4)); }
  for (const k of p.keys || []) zs.add(+k.toFixed(4));
  for (const [z] of p.ys) zs.add(+z.toFixed(4));
  for (const [z] of p.yr) zs.add(+z.toFixed(4));
  const list = [...zs].filter((z) => z >= -L2 - 1e-6 && z <= L2 + 1e-6).sort((a, b) => a - b).filter((z, i, a) => i === 0 || z - a[i - 1] > 0.02);
  const yrMax = Math.max(...p.yr.map((k) => k[1]));
  return list.map((z) => {
    let top = p.tops[0][1];
    for (const [z0, t] of p.tops) if (z >= z0 - 1e-6) top = t;
    let yb = prof(p.ybase, z);
    for (const wz of p.wheels) { const d = Math.abs(z - wz); if (d < archR) yb = Math.max(yb, p.r + Math.sqrt(archR * archR - d * d) * (p.archScale ?? 1)); }
    const ys = prof(p.ys, z), hw = prof(p.hw, z), rs = p.rs;
    const hg = hw - rs - 0.02;
    let yr, hr, rr;
    if (top === 'hood' || top === 'deck') { yr = ys + 0.03; hr = hg; rr = 0.02; }
    else {
      yr = Math.max(ys + 0.03, prof(p.yr, z));
      const t = clamp01((yr - ys - 0.03) / (yrMax - ys - 0.03 || 1));
      hr = lerp(hg, p.hrRoof, t); rr = lerp(0.02, p.rr, t);
    }
    return { z, yb: Math.min(yb, ys - 0.06), ys, yr, hw, hr, rs, rr, top, tuck: p.tuck, bulge: p.bulge, crown: p.crown };
  });
}

// default body styling: paint, glass by region, dark sills and underbody
function bodyStyle(o = {}) {
  return (seg, label, z, y, sx) => {
    if (label === 'under') return M.under;
    if (label === 'low') return o.lowPaint ? M.paint : M.trim;
    for (const b of o.bands || []) if (y >= b.y0 && y <= b.y1 && (label === 'side' || label === 'belt' || (label === 'glass' && seg === 'roof' && !inside(o.glass, z)))) return b.m;
    if (label === 'side') return M.paint;
    if (label === 'belt') return o.beltTrim && seg === 'roof' ? M.trim : M.paint;
    if (label === 'glass') {
      if (seg === 'roof') {
        if (!inside(o.glass, z)) return M.paint;
        for (const [z0, z1, m] of o.pillars || []) if (z >= z0 && z <= z1) return m || M.trim;
        return o.sideGlass || M.glass;
      }
      return M.paint; // A / C pillars beside the windscreens
    }
    if (label === 'roof') return seg === 'ws' || seg === 'rw' ? (seg === 'rw' && o.rearGlass === false ? M.paint : M.glass) : M.paint;
    return M.paint;
  };
}
const inside = (range, z) => !range || ranges(range).some(([a, b]) => z >= a && z <= b);
const ranges = (r) => (Array.isArray(r[0]) ? r : [r]);

export const VEHICLE_SPECS = {
  sedan: { length: 4.6, width: 1.82, height: 1.45, wheelbase: 2.7 },
  suv: { length: 4.85, width: 1.95, height: 1.78, wheelbase: 2.85 },
  taxi: { length: 4.7, width: 1.82, height: 1.6, wheelbase: 2.75 },
  bus: { length: 12, width: 2.55, height: 3.2, wheelbase: 6.2 },
  truck: { length: 9.5, width: 2.5, height: 3.4, wheelbase: 5.2 },
  ambulance: { length: 5.9, width: 2.05, height: 2.55, wheelbase: 3.5 }
};

// common car details: lamps, grille, plates, mirrors, handles, sills
function carDetails(b, o) {
  const { zf, zr, hw } = o;
  // headlights (lens + chrome reflector edge) and tail lights
  for (const s of [-1, 1]) {
    b.box(s * o.headX, o.headY, zf + 0.035, o.headW, o.headH, 0.07, M.head);
    b.box(s * (o.headX + o.headW / 2 - 0.02), o.headY - o.headH / 2 + 0.01, zf + 0.04, 0.05, 0.02, 0.06, M.amber);
    b.box(s * o.tailX, o.tailY, zr - 0.035, o.tailW, o.tailH, 0.07, M.tail);
    b.box(s * (o.tailX - o.tailW / 2 + 0.05), o.tailY, zr - 0.03, 0.08, o.tailH * 0.8, 0.07, M.reverse);
  }
  // grille and lower intake
  b.panelZ(0, o.grilleY, zf - 0.004, o.grilleW, o.grilleH, -1, M.trim);
  b.panelZ(0, o.intakeY, zf - 0.004, o.grilleW * 1.35, 0.07, -1, M.trim);
  if (LOD) for (let i = -2; i <= 2; i++) b.panelZ(i * o.grilleW * 0.18, o.grilleY, zf - 0.006, 0.012, o.grilleH * 0.8, -1, M.chrome);
  // number plates (Abu Dhabi style: white with a red code box on the left)
  for (const [z, f, y] of [[zf - 0.01, -1, o.plateYf], [zr + 0.01, 1, o.plateYr]]) {
    b.panelZ(0, y, z, 0.52, 0.12, f, M.plate);
    if (!LOD) continue;
    b.panelZ(f < 0 ? -0.2 : 0.2, y, z + f * 0.002, 0.08, 0.08, f, M.plateRed);
    b.panelZ(f < 0 ? 0.04 : -0.04, y, z + f * 0.002, 0.3, 0.05, f, M.plateText);
  }
  // bumpers' black lower lips
  b.box(0, o.lipY, zf + 0.06, hw * 1.7, 0.06, 0.12, M.trim);
  b.box(0, o.lipY + 0.02, zr - 0.06, hw * 1.7, 0.08, 0.12, M.trim);
  // side mirrors on the doors
  for (const s of [-1, 1]) {
    b.box(s * (o.mirrorX + 0.07), o.mirrorY, o.mirrorZ, 0.15, 0.1, 0.09, M.paint);
    b.box(s * (o.mirrorX + 0.03), o.mirrorY - 0.03, o.mirrorZ + 0.02, 0.07, 0.03, 0.04, M.trim);
    b.panelZ(s * (o.mirrorX + 0.08), o.mirrorY, o.mirrorZ + 0.046, 0.12, 0.07, 1, M.glass);
  }
  // door handles
  if (LOD) for (const s of [-1, 1]) for (const z of o.handles) b.box(s * (hw + 0.005), o.handleY, z, 0.02, 0.025, 0.13, M.chrome);
}

function sedan(b, opts = {}) {
  const L = 4.6, r = 0.33;
  b.loft(stations({
    L, r, wheels: [-1.35, 1.35], rs: 0.07, rr: 0.11, hrRoof: 0.69, tuck: 0.05, crown: 0.03,
    ybase: [[-2.3, 0.44], [-2.16, 0.3], [2.16, 0.3], [2.3, 0.46]],
    ys: [[-2.3, 0.68], [-2.24, 0.73], [-2.08, 0.77], [-1.2, 0.84], [-0.95, 0.88], [0.9, 0.92], [1.5, 0.95], [2.18, 0.96], [2.26, 0.95], [2.3, 0.9]],
    yr: [[-0.95, 0.88], [-0.75, 1.14], [-0.5, 1.36], [-0.28, 1.44], [0.55, 1.45], [0.82, 1.39], [1.12, 1.18], [1.45, 0.98]],
    hw: [[-2.3, 0.8], [-2.22, 0.87], [-2.0, 0.9], [-1.0, 0.91], [1.8, 0.91], [2.2, 0.89], [2.3, 0.84]],
    tops: [[-9, 'hood'], [-0.95, 'ws'], [-0.28, 'roof'], [0.82, 'rw'], [1.45, 'deck']]
  }), bodyStyle({ glass: [-0.62, 1.0], pillars: [[0.06, 0.17, M.trim]] }));
  carDetails(b, {
    zf: -2.3, zr: 2.3, hw: 0.91, headX: 0.58, headY: 0.65, headW: 0.38, headH: 0.09, tailX: 0.62, tailY: 0.84, tailW: 0.34, tailH: 0.1,
    grilleY: 0.55, grilleW: 0.62, grilleH: 0.1, intakeY: 0.38, plateYf: 0.46, plateYr: 0.66, lipY: 0.32,
    mirrorX: 0.9, mirrorY: 0.97, mirrorZ: -0.78, handles: [-0.2, 0.55], handleY: 0.84
  });
  for (const [x, z] of [[-0.8, -1.35], [0.8, -1.35], [-0.8, 1.35], [0.8, 1.35]]) b.wheel(x, z, r, 0.22);
  if (opts.roofSign) { // Abu Dhabi taxi roof sign
    b.box(0, 1.53, 0.2, 0.62, 0.15, 0.3, M.yellow);
    b.box(0, 1.47, 0.2, 0.66, 0.03, 0.34, M.trim);
  }
}

function suv(b) {
  const L = 4.85, r = 0.38;
  b.loft(stations({
    L, r, wheels: [-1.45, 1.4], rs: 0.07, rr: 0.1, hrRoof: 0.8, tuck: 0.05, crown: 0.025,
    ybase: [[-2.425, 0.52], [-2.28, 0.36], [2.28, 0.36], [2.425, 0.52]],
    ys: [[-2.425, 0.86], [-2.36, 0.92], [-2.18, 0.97], [-1.1, 1.02], [-0.95, 1.05], [2.1, 1.08], [2.36, 1.07], [2.425, 1.02]],
    yr: [[-0.95, 1.05], [-0.62, 1.47], [-0.38, 1.7], [-0.2, 1.76], [1.95, 1.76], [2.22, 1.66], [2.36, 1.3], [2.425, 1.08]],
    hw: [[-2.425, 0.86], [-2.32, 0.94], [-2.1, 0.97], [2.2, 0.97], [2.425, 0.93]],
    tops: [[-9, 'hood'], [-0.95, 'ws'], [-0.2, 'roof'], [2.0, 'rw']]
  }), bodyStyle({ glass: [-0.15, 2.0], pillars: [[0.36, 0.48, M.trim], [1.28, 1.36, M.trim]] }));
  carDetails(b, {
    zf: -2.425, zr: 2.425, hw: 0.97, headX: 0.62, headY: 0.84, headW: 0.42, headH: 0.11, tailX: 0.72, tailY: 1.0, tailW: 0.24, tailH: 0.18,
    grilleY: 0.7, grilleW: 0.8, grilleH: 0.18, intakeY: 0.5, plateYf: 0.56, plateYr: 0.78, lipY: 0.38,
    mirrorX: 0.96, mirrorY: 1.14, mirrorZ: -0.75, handles: [-0.05, 0.85], handleY: 1.0
  });
  // roof rails
  for (const s of [-1, 1]) {
    b.box(s * 0.66, 1.83, 0.85, 0.05, 0.04, 2.0, M.chrome);
    for (const z of [-0.1, 1.8]) b.box(s * 0.66, 1.79, z, 0.06, 0.06, 0.08, M.trim);
  }
  for (const [x, z] of [[-0.84, -1.45], [0.84, -1.45], [-0.84, 1.4], [0.84, 1.4]]) b.wheel(x, z, r, 0.26);
}

function bus(b) {
  const L = 12, r = 0.5;
  const pillars = [];
  for (let z = -4.6; z < 5.6; z += 1.36) pillars.push([z, z + 0.1, M.trim]);
  b.loft(stations({
    L, r, wheels: [-4.0, 2.6, 3.8], rs: 0.03, rr: 0.24, hrRoof: 1.21, tuck: 0.02, bulge: 0.004, crown: 0.04, archGap: 0.07,
    ybase: [[-6, 0.42], [-5.9, 0.36], [5.9, 0.36], [6, 0.42]],
    ys: [[-6, 1.0], [-5.95, 1.1], [-5.85, 1.15], [6, 1.15]],
    yr: [[-6, 1.13], [-5.96, 2.3], [-5.88, 2.95], [-5.75, 3.08], [5.85, 3.08], [5.95, 2.95], [6, 2.7]],
    hw: [[-6, 1.2], [-5.95, 1.25], [-5.85, 1.27], [5.9, 1.27], [6, 1.23]],
    tops: [[-9, 'hood'], [-5.99, 'ws'], [-5.75, 'roof'], [5.85, 'rw']]
  }), bodyStyle({ glass: [-5.6, 5.6], pillars, sideGlass: M.tint, beltTrim: true, bands: [{ y0: 0.55, y1: 0.72, m: M.green }] }));
  // front: destination display, lamps, bumper
  b.box(0, 2.86, -5.99, 1.7, 0.22, 0.04, M.trim);
  b.panelZ(0, 2.86, -6.015, 1.5, 0.14, -1, M.amber);
  for (const s of [-1, 1]) {
    b.box(s * 0.9, 0.72, -5.99, 0.36, 0.16, 0.06, M.head);
    b.box(s * 1.0, 0.95, 5.99, 0.2, 0.42, 0.06, M.tail);
  }
  b.box(0, 0.45, -6.0, 2.4, 0.22, 0.1, M.trim); b.box(0, 0.45, 6.0, 2.4, 0.22, 0.1, M.trim);
  b.panelZ(0, 0.62, -6.03, 0.52, 0.12, -1, M.plate); b.panelZ(0, 0.75, 6.03, 0.52, 0.12, 1, M.plate);
  // passenger doors (right side) and the driver's mirrors
  for (const z of [-5.05, 0.4]) { b.panelX(1.276, 1.5, z, 0.95, 2.1, 1, M.tint); b.panelX(1.278, 1.5, z, 0.03, 2.1, 1, M.trim); }
  for (const s of [-1, 1]) { b.box(s * 1.4, 2.25, -5.75, 0.06, 0.06, 0.35, M.trim); b.box(s * 1.42, 2.0, -5.55, 0.1, 0.35, 0.12, M.trim); }
  for (const [x, z] of [[-1.1, -4.0], [1.1, -4.0], [-1.1, 2.6], [1.1, 2.6], [-1.1, 3.8], [1.1, 3.8]]) b.wheel(x, z, r, 0.3);
}

function truck(b) {
  const r = 0.52;
  // cab (lofted, then shifted forward)
  const cab = stations({
    L: 1.95, r, wheels: [0.155], rs: 0.05, rr: 0.18, hrRoof: 1.14, tuck: 0.02, bulge: 0.005, archGap: 0.06,
    ybase: [[-0.975, 0.7], [0.975, 0.7]],
    ys: [[-0.975, 1.45], [-0.9, 1.55], [0.975, 1.58]],
    yr: [[-0.975, 1.6], [-0.9, 2.3], [-0.7, 2.66], [-0.5, 2.72], [0.975, 2.72]],
    hw: [[-0.975, 1.18], [-0.9, 1.24], [0.975, 1.24]],
    tops: [[-9, 'hood'], [-0.97, 'ws'], [-0.5, 'roof']]
  }).map((s) => ({ ...s, z: s.z - 3.775 }));
  b.loft(cab, bodyStyle({ glass: [-4.25, -3.55], lowPaint: true }));
  // grille, lamps, bumper
  b.panelZ(0, 1.15, -4.755, 1.5, 0.5, -1, M.trim);
  for (let i = 0; i < 5; i++) b.panelZ(0, 0.95 + i * 0.1, -4.76, 1.45, 0.025, -1, M.chrome);
  for (const s of [-1, 1]) b.box(s * 0.95, 0.9, -4.74, 0.3, 0.18, 0.06, M.head);
  b.box(0, 0.62, -4.72, 2.45, 0.28, 0.16, M.trim);
  b.panelZ(0, 0.65, -4.81, 0.52, 0.12, -1, M.plate);
  for (const s of [-1, 1]) { b.box(s * 1.36, 2.1, -4.35, 0.08, 0.42, 0.14, M.trim); b.box(s * 1.3, 2.32, -4.45, 0.12, 0.04, 0.04, M.trim); }
  // chassis, cargo box, mudguards, tail lamps
  b.box(0, 0.88, 0.9, 1.6, 0.22, 7.4, M.under, false);
  b.box(0, 2.25, 0.85, 2.5, 2.3, 7.3, M.cargo);
  for (let z = -2.4; z < 4.4; z += 0.9) for (const s of [-1, 1]) b.box(s * 1.252, 2.25, z, 0.01, 2.2, 0.05, M.chrome); // panel ribs
  b.box(0, 3.39, 0.85, 2.52, 0.04, 7.32, M.cargo);
  for (const s of [-1, 1]) b.box(s * 1.1, 1.12, 3.0, 0.4, 0.06, 1.95, M.trim);
  for (const s of [-1, 1]) b.box(s * 1.0, 0.85, 4.5, 0.25, 0.2, 0.06, M.tail);
  b.panelZ(0, 0.85, 4.53, 0.52, 0.12, 1, M.plate);
  for (const [x, z] of [[-1.1, -3.62], [1.1, -3.62], [-1.1, 2.4], [1.1, 2.4], [-1.1, 3.6], [1.1, 3.6]]) b.wheel(x, z, r, 0.32);
}

// emergency ambulance: white van body, red side band, light bar (its lamps flash red/blue via the traffic lamps)
function ambulance(b) {
  const L = 5.9, r = 0.4;
  b.loft(stations({
    L, r, wheels: [-1.75, 1.75], rs: 0.05, rr: 0.13, hrRoof: 0.97, tuck: 0.03, bulge: 0.008, crown: 0.03,
    ybase: [[-2.95, 0.5], [-2.82, 0.38], [2.85, 0.38], [2.95, 0.45]],
    ys: [[-2.95, 0.88], [-2.86, 0.98], [-2.62, 1.06], [-2.1, 1.16], [2.95, 1.18]],
    yr: [[-2.1, 1.16], [-1.8, 1.82], [-1.5, 2.33], [-1.3, 2.45], [2.95, 2.45]],
    hw: [[-2.95, 0.94], [-2.85, 1.0], [-2.6, 1.02], [2.95, 1.02]],
    tops: [[-9, 'hood'], [-2.1, 'ws'], [-1.3, 'roof']]
  }), bodyStyle({ glass: [-1.3, -0.55], bands: [{ y0: 0.95, y1: 1.12, m: M.red }, { y0: 1.95, y1: 2.05, m: M.red }], rearGlass: false }));
  carDetails(b, {
    zf: -2.95, zr: 2.95, hw: 1.02, headX: 0.7, headY: 0.85, headW: 0.38, headH: 0.13, tailX: 0.82, tailY: 1.05, tailW: 0.22, tailH: 0.34,
    grilleY: 0.66, grilleW: 0.8, grilleH: 0.16, intakeY: 0.48, plateYf: 0.55, plateYr: 0.72, lipY: 0.42,
    mirrorX: 1.02, mirrorY: 1.5, mirrorZ: -1.95, handles: [-1.0], handleY: 1.1
  });
  b.box(0, 2.53, -L / 2 + 0.75, 1.4, 0.16, 0.32, M.trim);                                        // light bar base
  b.box(-0.45, 2.66, -L / 2 + 0.75, 0.42, 0.12, 0.28, M.red); b.box(0.45, 2.66, -L / 2 + 0.75, 0.42, 0.12, 0.28, M.blue);
  b.panelZ(0, 1.55, L / 2 + 0.012, 1.2, 0.5, 1, M.red); b.panelZ(0, 1.55, L / 2 + 0.014, 0.18, 0.5, 1, M.paint); b.panelZ(0, 1.55, L / 2 + 0.016, 0.5, 0.14, 1, M.paint); // rear cross
  b.panelZ(0, 1.6, L / 2 + 0.008, 0.02, 1.7, 1, M.trim); // rear door split
  for (const [x, z] of [[-0.88, -1.75], [0.88, -1.75], [-0.88, 1.75], [0.88, 1.75]]) b.wheel(x, z, r, 0.28);
}

const geoCache = new Map();
// lod 1: detailed (player, nearby traffic); lod 0: simplified for traffic further away
export function vehicleGeometry(type, lod = 1) {
  const key = type + ':' + lod;
  if (geoCache.has(key)) return geoCache.get(key);
  LOD = lod;
  const b = new MeshBuilder();
  if (type === 'sedan') sedan(b);
  else if (type === 'taxi') sedan(b, { roofSign: true });
  else if (type === 'suv') suv(b);
  else if (type === 'bus') bus(b);
  else if (type === 'truck') truck(b);
  else if (type === 'ambulance') ambulance(b);
  else sedan(b);
  const g = b.geometry();
  LOD = 1;
  geoCache.set(key, g);
  return g;
}

// Positions of signal lamps (indicators/brake) in local space for a vehicle type: just proud of the body ends.
export function lampLayout(type) {
  const s = VEHICLE_SPECS[type] || VEHICLE_SPECS.sedan;
  const hl = s.length / 2 + 0.02, hw = s.width / 2 - 0.14, y = type === 'bus' || type === 'truck' ? 1.0 : 0.72;
  return {
    indFL: [-hw, y - 0.05, -hl], indFR: [hw, y - 0.05, -hl],
    indRL: [-hw, y + 0.1, hl], indRR: [hw, y + 0.1, hl],
    brakeL: [-hw + 0.25, y, hl], brakeR: [hw - 0.25, y, hl],
    // roof light bar (used by emergency vehicles)
    barL: [-0.45, s.height + 0.13, -s.length / 2 + 0.75], barR: [0.45, s.height + 0.13, -s.length / 2 + 0.75]
  };
}

export const CAR_COLOURS = [0xf2f2f2, 0xf2f2f2, 0xd9d9d9, 0x1d1d1f, 0x9ea3a8, 0x7a1f1f, 0x1f3a6b, 0xb8a27a, 0x2f2f33, 0xffffff, 0x4b5b45, 0xc0c0c8];
