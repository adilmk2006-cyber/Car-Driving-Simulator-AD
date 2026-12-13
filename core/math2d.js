// 2D helpers on the ground plane. World axes: X = east, Z = south, Y = up.
// A heading ("yaw") of 0 points north (-Z); positive yaw turns LEFT (counter-clockwise seen from above).

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const v2 = (x, z) => ({ x, z });
export const add = (a, b) => ({ x: a.x + b.x, z: a.z + b.z });
export const sub = (a, b) => ({ x: a.x - b.x, z: a.z - b.z });
export const scale = (a, s) => ({ x: a.x * s, z: a.z * s });
export const dot = (a, b) => a.x * b.x + a.z * b.z;
export const cross = (a, b) => a.x * b.z - a.z * b.x; // >0 : b is clockwise (to the right) of a on the map
export const len = (a) => Math.hypot(a.x, a.z);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
export const norm = (a) => { const l = Math.hypot(a.x, a.z) || 1; return { x: a.x / l, z: a.z / l }; };
export const rightOf = (d) => ({ x: -d.z, z: d.x });
export const leftOf = (d) => ({ x: d.z, z: -d.x });
export const lerp = (a, b, t) => a + (b - a) * t;
export const lerp2 = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

export function headingToDir(yaw) { return { x: -Math.sin(yaw), z: -Math.cos(yaw) }; }
export function dirToHeading(d) { return Math.atan2(-d.x, -d.z); }
export function wrapAngle(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
export function wrap360(deg) { deg %= 360; return deg < 0 ? deg + 360 : deg; }

// Ring angle convention for roundabouts: point = c + r*(cos phi, -sin phi). phi increases counter-clockwise on the map
// (which is the circulating direction for right-hand traffic).
export function ringPoint(c, r, phi) { return { x: c.x + r * Math.cos(phi), z: c.z - r * Math.sin(phi) }; }
export function ringTangent(phi) { return { x: -Math.sin(phi), z: -Math.cos(phi) }; } // direction of travel (ccw)
export function ringAngleOf(c, p) { return Math.atan2(-(p.z - c.z), p.x - c.x); }

export function bezier3(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, z: a * p0.z + b * p1.z + c * p2.z + d * p3.z };
}

export function sampleBezier3(p0, p1, p2, p3, step = 1.0) {
  // estimate length then sample evenly in t (good enough for gentle curves)
  let L = 0, prev = p0;
  for (let i = 1; i <= 24; i++) { const q = bezier3(p0, p1, p2, p3, i / 24); L += dist(prev, q); prev = q; }
  const n = Math.max(2, Math.ceil(L / step));
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push(bezier3(p0, p1, p2, p3, i / n));
  return pts;
}

// Intersection of two infinite lines p + t*d and q + u*e. Returns {t,u} or null.
export function lineIntersect(p, d, q, e) {
  const den = cross(d, e);
  if (Math.abs(den) < 1e-9) return null;
  const w = sub(q, p);
  return { t: cross(w, e) / den, u: cross(w, d) / den };
}

// Segment p1-p2 vs segment q1-q2 intersection test. Returns t along p (0..1) or -1.
export function segIntersect(p1, p2, q1, q2) {
  const r = sub(p2, p1), s = sub(q2, q1);
  const den = cross(r, s);
  if (Math.abs(den) < 1e-12) return -1;
  const w = sub(q1, p1);
  const t = cross(w, s) / den, u = cross(w, r) / den;
  return (t >= 0 && t <= 1 && u >= 0 && u <= 1) ? t : -1;
}

// Smooth curve connecting point p0 (heading d0) to p3 (heading d3): cubic bezier with circle-like control lengths.
export function connectBezier(p0, d0, p3, d3, step = 1.0) {
  const D = dist(p0, p3);
  let k0 = D / 3, k3 = D / 3;
  const c = dot(d0, d3);
  if (c < 0.95) {
    const hit = lineIntersect(p0, d0, p3, d3);
    if (hit && hit.t > 0 && hit.u > 0 && c > -0.5) { k0 = hit.t * 0.5523; k3 = hit.u * 0.5523; }
    else if (c <= -0.5) { k0 = k3 = D * 0.75; } // U-turn like
    else { k0 = k3 = D * 0.45; }
  }
  return sampleBezier3(p0, add(p0, scale(d0, k0)), sub(p3, scale(d3, k3)), p3, step);
}

export class Polyline {
  constructor(pts) {
    // drop duplicate points
    const clean = [pts[0]];
    for (let i = 1; i < pts.length; i++) if (dist(pts[i], clean[clean.length - 1]) > 1e-4) clean.push(pts[i]);
    if (clean.length < 2) clean.push({ x: clean[0].x + 0.01, z: clean[0].z });
    this.pts = clean;
    const n = clean.length;
    this.cum = new Float64Array(n);
    this.dirs = new Array(n - 1);
    let acc = 0;
    for (let i = 1; i < n; i++) {
      const dx = clean[i].x - clean[i - 1].x, dz = clean[i].z - clean[i - 1].z;
      const l = Math.hypot(dx, dz) || 1e-6;
      acc += l; this.cum[i] = acc;
      this.dirs[i - 1] = { x: dx / l, z: dz / l };
    }
    this.length = acc;
    // curvature per vertex (1/m)
    this.curv = new Float32Array(n);
    for (let i = 1; i < n - 1; i++) {
      const a = this.dirs[i - 1], b = this.dirs[i];
      const ang = Math.atan2(cross(a, b), dot(a, b));
      const ds = (this.cum[i + 1] - this.cum[i - 1]) / 2 || 1;
      this.curv[i] = ang / ds;
    }
  }
  segAt(s) {
    const c = this.cum; let lo = 0, hi = c.length - 2;
    if (s <= 0) return 0; if (s >= this.length) return hi;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (c[mid] <= s) lo = mid; else hi = mid - 1; }
    return lo;
  }
  pointAt(s) {
    s = clamp(s, 0, this.length);
    const i = this.segAt(s);
    const a = this.pts[i], d = this.dirs[i];
    const t = s - this.cum[i];
    return { x: a.x + d.x * t, z: a.z + d.z * t, dir: d, seg: i };
  }
  // direction smoothly interpolated between neighbouring segments
  dirAt(s) {
    const i = this.segAt(s);
    const d = this.dirs[i];
    const segLen = this.cum[i + 1] - this.cum[i];
    const t = segLen > 0 ? (s - this.cum[i]) / segLen : 0;
    if (t > 0.5 && i + 1 < this.dirs.length) return norm(lerp2(d, this.dirs[i + 1], t - 0.5));
    if (t < 0.5 && i > 0) return norm(lerp2(this.dirs[i - 1], d, t + 0.5));
    return d;
  }
  curvatureAt(s) { const i = this.segAt(s); return this.curv[Math.min(i + 1, this.curv.length - 1)]; }
  // Project a point. Returns { s, lat (signed, + = right of travel), d2, seg }
  project(x, z, i0 = 0, i1 = this.pts.length - 2) {
    let best = null;
    i0 = Math.max(0, i0); i1 = Math.min(this.pts.length - 2, i1);
    for (let i = i0; i <= i1; i++) {
      const a = this.pts[i], d = this.dirs[i];
      const segLen = this.cum[i + 1] - this.cum[i];
      let t = (x - a.x) * d.x + (z - a.z) * d.z;
      t = clamp(t, 0, segLen);
      const px = a.x + d.x * t, pz = a.z + d.z * t;
      const d2 = (x - px) ** 2 + (z - pz) ** 2;
      if (!best || d2 < best.d2) {
        const lat = -(x - a.x) * d.z + (z - a.z) * d.x;
        best = { s: this.cum[i] + t, lat, d2, seg: i };
      }
    }
    return best;
  }
  offset(off) { // parallel polyline offset to the right by off
    const out = [];
    const n = this.pts.length;
    for (let i = 0; i < n; i++) {
      let d;
      if (i === 0) d = this.dirs[0]; else if (i === n - 1) d = this.dirs[n - 2];
      else d = norm(add(this.dirs[i - 1], this.dirs[i]));
      const r = rightOf(d);
      out.push({ x: this.pts[i].x + r.x * off, z: this.pts[i].z + r.z * off });
    }
    return out;
  }
  slice(s0, s1, step = 1) {
    const out = [];
    const n = Math.max(1, Math.ceil((s1 - s0) / step));
    for (let i = 0; i <= n; i++) { const p = this.pointAt(s0 + (s1 - s0) * i / n); out.push({ x: p.x, z: p.z }); }
    return out;
  }
}

// Seeded random (mulberry32) so the world is identical every load.
export function makeRng(seed = 12345) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
