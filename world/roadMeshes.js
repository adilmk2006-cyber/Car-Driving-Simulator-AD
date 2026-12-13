// Builds all road-related meshes (asphalt, pavements, kerbs, medians, islands, markings, decals)
// from the RoadNetwork. Everything is merged into a handful of draw calls.
import * as THREE from 'three';
import { add, sub, scale, rightOf, norm, dist, dot, Polyline, ringPoint, DEG, TAU } from '../core/math2d.js';
import { asphaltTexture, paverTexture, grassTexture, markingAtlas, MARK_CELLS } from './textures.js';
import { SURF } from './roadNetwork.js';

export const Y = { ground: 0, sidewalk: 0.03, road: 0.06, mark: 0.075, decal: 0.078, island: 0.2, kerb: 0.15 };

class GeoBuilder {
  constructor() { this.pos = []; this.uv = []; this.col = []; this.nrm = []; this.idx = []; this.n = 0; }
  v(x, y, z, u = 0, w = 0, c = [1, 1, 1], nx = 0, ny = 1, nz = 0) {
    this.pos.push(x, y, z); this.uv.push(u, w); this.col.push(c[0], c[1], c[2]); this.nrm.push(nx, ny, nz);
    return this.n++;
  }
  triUp(a, b, c) { // ensure the triangle faces +Y
    const p = this.pos;
    const ax = p[a * 3], az = p[a * 3 + 2], bx = p[b * 3], bz = p[b * 3 + 2], cx = p[c * 3], cz = p[c * 3 + 2];
    const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    if (ny >= 0) this.idx.push(a, b, c); else this.idx.push(a, c, b);
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  // flat quad with world-space UVs
  quadFlat(p, y, uvScale, color) {
    const ids = p.map((q) => this.v(q.x, y, q.z, q.x * uvScale, q.z * uvScale, color));
    this.triUp(ids[0], ids[1], ids[2]); this.triUp(ids[0], ids[2], ids[3]);
  }
  ribbon(pts, wL, wR, y, uvScale, color) {
    const poly = new Polyline(pts);
    const L = poly.offset(-wL), R = poly.offset(wR);
    for (let i = 0; i < pts.length - 1; i++) {
      const q = [L[i], R[i], R[i + 1], L[i + 1]];
      if (uvScale) this.quadFlat(q, y, uvScale, color);
      else {
        const ids = q.map((p) => this.v(p.x, y, p.z, 0, 0, color));
        this.triUp(ids[0], ids[1], ids[2]); this.triUp(ids[0], ids[2], ids[3]);
      }
    }
  }
  rect(center, dir, halfLen, halfW, y, uvScale, color) {
    const r = rightOf(dir);
    const f = scale(dir, halfLen), s = scale(r, halfW);
    const p = [add(sub(center, f), scale(s, -1)), add(sub(center, f), s), add(add(center, f), s), add(add(center, f), scale(s, -1))];
    this.quadFlat(p, y, uvScale, color);
  }
  annulus(c, r0, r1, y, uvScale, color, a0 = 0, a1 = TAU, seg = 96) {
    const n = Math.max(4, Math.ceil(seg * (a1 - a0) / TAU));
    for (let i = 0; i < n; i++) {
      const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n;
      const q = [ringPoint(c, r0, t0), ringPoint(c, r1, t0), ringPoint(c, r1, t1), ringPoint(c, r0, t1)];
      if (r0 <= 0.001) { const ids = [q[0], q[1], q[2]].map((p) => this.v(p.x, y, p.z, p.x * uvScale, p.z * uvScale, color)); this.triUp(...ids); }
      else this.quadFlat(q, y, uvScale, color);
    }
  }
  // vertical wall strip along polyline (for kerbs / island sides)
  wall(pts, y0, y1, colorFn) {
    let acc = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const d = norm(sub(b, a)); const nrm = rightOf(d);
      const c = colorFn ? colorFn(acc) : [1, 1, 1];
      acc += dist(a, b);
      const i0 = this.v(a.x, y0, a.z, 0, 0, c, nrm.x, 0, nrm.z), i1 = this.v(b.x, y0, b.z, 1, 0, c, nrm.x, 0, nrm.z);
      const i2 = this.v(b.x, y1, b.z, 1, 1, c, nrm.x, 0, nrm.z), i3 = this.v(a.x, y1, a.z, 0, 1, c, nrm.x, 0, nrm.z);
      this.tri(i0, i1, i2); this.tri(i0, i2, i3);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

const WHITE = [0.95, 0.95, 0.93], YELLOW = [0.98, 0.78, 0.1], BLACK = [0.12, 0.12, 0.12], KERB_Y = [0.95, 0.8, 0.15];

function subdivide(a, b, step = 4) {
  const n = Math.max(1, Math.ceil(dist(a, b) / step)); const out = [];
  for (let i = 0; i <= n; i++) out.push({ x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n });
  return out;
}

export function buildRoadMeshes(net, quality = 'medium') {
  const group = new THREE.Group(); group.name = 'roads';
  const S = net.surfaces, SW = net.SW, LW = net.LW;

  // ---------------- asphalt ----------------
  const asph = new GeoBuilder(), uvA = 1 / 7;
  for (const r of S.roadRects) asph.rect(r.center, r.dir, r.halfLen, r.halfW, Y.road, uvA, [1, 1, 1]);
  for (const c of S.curves) asph.ribbon(c.pts, c.hw, c.hw, Y.road, uvA, [1, 1, 1]);
  for (const g of S.rings) asph.annulus(g.c, g.r0, g.r1 + 0.05, Y.road, uvA, [1, 1, 1]);
  for (const f of S.fillets) {
    const C = add(add(f.K, scale(f.d1, f.R)), scale(f.d2, f.R));
    const k = asph.v(f.K.x, Y.road, f.K.z, f.K.x * uvA, f.K.z * uvA);
    const arc = [];
    for (let i = 0; i <= 10; i++) {
      const t = (i / 10) * Math.PI / 2;
      const dx = -f.d2.x * Math.cos(t) - f.d1.x * Math.sin(t), dz = -f.d2.z * Math.cos(t) - f.d1.z * Math.sin(t);
      const p = { x: C.x + dx * f.R, z: C.z + dz * f.R };
      arc.push(asph.v(p.x, Y.road, p.z, p.x * uvA, p.z * uvA));
    }
    for (let i = 0; i < arc.length - 1; i++) asph.triUp(k, arc[i], arc[i + 1]);
  }
  const asphTex = asphaltTexture();
  const asphMat = new THREE.MeshLambertMaterial({ map: asphTex, color: 0xffffff });
  const asphMesh = new THREE.Mesh(asph.build(), asphMat); asphMesh.receiveShadow = true; asphMesh.name = 'asphalt';
  group.add(asphMesh);

  // ---------------- pavements ----------------
  const pav = new GeoBuilder(), uvP = 1 / 3;
  for (const r of S.sidewalkRects) pav.rect(r.center, r.dir, r.halfLen, r.halfW, Y.sidewalk, uvP, [1, 1, 1]);
  for (const c of S.curves) pav.ribbon(c.pts, c.hw + SW, c.hw + SW, Y.sidewalk, uvP, [1, 1, 1]);
  for (const g of S.rings) pav.annulus(g.c, g.r1 - 0.5, g.r1 + SW, Y.sidewalk, uvP, [1, 1, 1]);
  const pavMesh = new THREE.Mesh(pav.build(), new THREE.MeshLambertMaterial({ map: paverTexture() }));
  pavMesh.receiveShadow = true; pavMesh.name = 'pavement';
  group.add(pavMesh);

  // ---------------- kerbs (from the sidewalk graph, offset towards the road) ----------------
  const kerb = new GeoBuilder();
  const kerbColor = (s) => (Math.floor(s / 1.0) % 2 === 0 ? BLACK : KERB_Y);
  for (const e of net.sidewalkGraph.edges) {
    if (e.type !== 'sidewalk') continue;
    const pts = e.poly.pts;
    const mid = e.poly.pointAt(e.poly.length / 2);
    const r = rightOf(mid.dir);
    const testR = add(mid, scale(r, SW / 2 + 0.7)), testL = add(mid, scale(r, -(SW / 2 + 0.7)));
    const sR = net.surfaceAt(testR.x, testR.z), sL = net.surfaceAt(testL.x, testL.z);
    let side = 0;
    if (sR === SURF.ROAD) side = 1; else if (sL === SURF.ROAD) side = -1; else continue;
    const off = new Polyline(pts.length === 2 ? subdivide(pts[0], pts[1], 1) : pts).offset(side * (SW / 2 - 0.14));
    // top strip
    const offIn = new Polyline(off).offset(side * -0.28);
    for (let i = 0; i < off.length - 1; i++) {
      const c = kerbColor(i);
      const q = [off[i], off[i + 1], offIn[i + 1], offIn[i]];
      const ids = q.map((p) => kerb.v(p.x, Y.kerb, p.z, 0, 0, c));
      kerb.triUp(ids[0], ids[1], ids[2]); kerb.triUp(ids[0], ids[2], ids[3]);
    }
    // road-facing wall
    const wallPts = side > 0 ? off : off.slice().reverse();
    kerb.wall(wallPts, Y.road - 0.02, Y.kerb, (s) => kerbColor(Math.floor(s)));
  }
  const kerbMesh = new THREE.Mesh(kerb.build(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  kerbMesh.name = 'kerbs';
  group.add(kerbMesh);

  // ---------------- raised medians and islands ----------------
  const isl = new GeoBuilder(), islSide = new GeoBuilder();
  for (const m of net.medians) {
    isl.rect(m.center, m.dir, m.halfLen, m.halfW, Y.island, 1 / 2, [1, 1, 1]);
    const r = rightOf(m.dir), f = scale(m.dir, m.halfLen), s = scale(r, m.halfW);
    const c = [add(sub(m.center, f), scale(s, -1)), add(add(m.center, f), scale(s, -1)), add(add(m.center, f), s), add(sub(m.center, f), s)];
    const loop = [c[0], c[1], c[2], c[3], c[0]];
    const pts = [];
    for (let i = 0; i < 4; i++) { const seg = subdivide(loop[i], loop[i + 1], 1); if (i) seg.shift(); pts.push(...seg); }
    islSide.wall(pts.slice().reverse(), Y.road - 0.02, Y.island, (s) => kerbColor(Math.floor(s)));
  }
  for (const i of net.islands) {
    isl.annulus(i.c, 0, i.r, Y.island, 1 / 2, [1, 1, 1], 0, TAU, 48);
    const pts = []; for (let k = 0; k <= 64; k++) pts.push(ringPoint(i.c, i.r, (k / 64) * TAU));
    islSide.wall(pts, Y.road - 0.02, Y.island + 0.05, (s) => kerbColor(Math.floor(s)));
  }
  const islMesh = new THREE.Mesh(isl.build(), new THREE.MeshLambertMaterial({ map: grassTexture() }));
  islMesh.receiveShadow = true; islMesh.name = 'islands';
  group.add(islMesh);
  const islSideMesh = new THREE.Mesh(islSide.build(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  group.add(islSideMesh);

  // ---------------- painted markings ----------------
  const mk = new GeoBuilder();
  const line = (a, b, w, color) => { mk.ribbon([a, b], w / 2, w / 2, Y.mark, 0, color); };
  const dashed = (a, b, w, color, dash = 3, gap = 6, phase = 0) => {
    const L = dist(a, b), d = norm(sub(b, a));
    for (let s = phase; s < L; s += dash + gap) {
      const e = Math.min(L, s + dash);
      line(add(a, scale(d, s)), add(a, scale(d, e)), w, color);
    }
  };
  const lanePoint = (lane, s, latFromLaneCentre) => {
    const p = lane.poly.pointAt(s); const r = rightOf(lane.dir);
    return add(p, scale(r, latFromLaneCentre));
  };
  for (const road of Object.values(net.roads)) {
    for (const lanes of [road.lanesAB, road.lanesBA]) {
      const n = lanes.length; if (!n) continue;
      const l0 = lanes[0], L = l0.poly.length;
      // right edge line
      line(lanePoint(l0, 0, LW / 2 + 0.15), lanePoint(l0, L, LW / 2 + 0.15), 0.15, WHITE);
      // left edge (median side) for dual carriageways; white left edge on one-way streets
      if (road.median >= 1.5) { const ln = lanes[n - 1]; line(lanePoint(ln, 0, -LW / 2 - 0.15), lanePoint(ln, L, -LW / 2 - 0.15), 0.15, YELLOW); }
      if (road.oneway) { const ln = lanes[n - 1]; line(lanePoint(ln, 0, -LW / 2 - 0.15), lanePoint(ln, L, -LW / 2 - 0.15), 0.15, WHITE); }
      // no-stopping zone: continuous yellow line along the kerb (handbook marking 633)
      if (road.noStopping) {
        const kerbLat = LW / 2 + 0.42;
        line(lanePoint(l0, 0, kerbLat), lanePoint(l0, L, kerbLat), 0.12, YELLOW);
      }
      // lane dividers
      for (let i = 0; i < n - 1; i++) {
        const lane = lanes[i];
        const sf = Math.min(L, lane.solidFrom);
        if (sf > 0) dashed(lanePoint(lane, 0, -LW / 2), lanePoint(lane, sf, -LW / 2), 0.15, WHITE, 3, 6);
        if (sf < L) line(lanePoint(lane, sf, -LW / 2), lanePoint(lane, L, -LW / 2), 0.15, WHITE);
      }
    }
    // centre line for single carriageways (two-way only)
    if (road.median < 1.5 && !road.oneway) {
      const lane = road.lanesAB[road.lanes - 1];
      const L = lane.poly.length, lat = -LW / 2 - road.median / 2;
      const solidEnd = 20;
      line(lanePoint(lane, 0, lat), lanePoint(lane, Math.min(solidEnd, L), lat), 0.15, WHITE);
      if (L > 2 * solidEnd) dashed(lanePoint(lane, solidEnd, lat), lanePoint(lane, L - solidEnd, lat), 0.15, WHITE, 3, 6);
      line(lanePoint(lane, Math.max(0, L - solidEnd), lat), lanePoint(lane, L, lat), 0.15, WHITE);
    }
  }
  // corner curves: continue edge + centre lines around the bend
  for (const c of S.curves) {
    const node = c.node; const road = node.armList[0].road;
    const poly = new Polyline(c.pts);
    const edge = road.median / 2 + road.lanes * LW + 0.15;
    const ptsR = poly.offset(edge), ptsL = poly.offset(-edge);
    for (let i = 0; i < ptsR.length - 1; i++) { line(ptsR[i], ptsR[i + 1], 0.15, WHITE); line(ptsL[i], ptsL[i + 1], 0.15, WHITE); }
    if (road.median < 1.5) for (let i = 0; i < c.pts.length - 1; i++) line(c.pts[i], c.pts[i + 1], 0.15, WHITE);
  }
  // stop lines and give-way lines
  for (const sl of net.stopLines) {
    if (sl.type === 'signal' || sl.type === 'stop') {
      const a = sl.pts[0], b = sl.pts[sl.pts.length - 1];
      const back = scale(sl.dirIn, -0.25);
      line(add(a, back), add(b, back), 0.5, WHITE);
    } else {
      for (let i = 0; i < sl.pts.length - 1; i++) dashed(sl.pts[i], sl.pts[i + 1], 0.3, WHITE, 0.6, 0.4);
      if (sl.type === 'giveway') {
        const back = scale(sl.dirIn, -0.6);
        dashed(add(sl.pts[0], back), add(sl.pts[sl.pts.length - 1], back), 0.3, WHITE, 0.6, 0.4);
      }
    }
  }
  // zebra crossings
  for (const cr of net.crossings) {
    const r = rightOf(cr.roadDir);
    const half = cr.halfRoad - 0.4;
    for (let l = -half; l <= half - 0.5; l += 1.0) {
      const c0 = add(cr.center, scale(r, l + 0.25));
      line(add(c0, scale(cr.roadDir, -cr.width / 2)), add(c0, scale(cr.roadDir, cr.width / 2)), 0.5, WHITE);
    }
  }
  // speed humps: yellow speed-reduction lines across the lane before each hump (handbook marking 627)
  for (const lane of net.lanes) {
    for (const h of lane.humps) {
      for (let k = 0; k < 5; k++) {
        const s = h.s - h.hump.len / 2 - 6 - k * 1.6;
        if (s < 1) break;
        line(lanePoint(lane, s, -LW / 2 + 0.25), lanePoint(lane, s, LW / 2 - 0.25), 0.3, YELLOW);
      }
    }
  }
  // yellow box junction hatching
  for (const node of Object.values(net.nodes)) {
    if (!node.yellowBox) continue;
    const { hx, hz } = node.box; const cx = node.x, cz = node.z;
    const x0 = cx - hx + 0.5, x1 = cx + hx - 0.5, z0 = cz - hz + 0.5, z1 = cz + hz - 0.5;
    const corners = [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }, { x: x0, z: z0 }];
    for (let i = 0; i < 4; i++) line(corners[i], corners[i + 1], 0.2, YELLOW);
    const clip = (k, sign) => { // lines z = sign*(x - cx) + cz + k, clipped to the box
      const pts = [];
      for (const x of [x0, x1]) { const z = sign * (x - cx) + cz + k; if (z >= z0 - 1e-6 && z <= z1 + 1e-6) pts.push({ x, z }); }
      for (const z of [z0, z1]) { const x = (z - cz - k) / sign + cx; if (x >= x0 - 1e-6 && x <= x1 + 1e-6) pts.push({ x, z }); }
      if (pts.length >= 2) { pts.sort((a, b) => a.x - b.x); line(pts[0], pts[pts.length - 1], 0.15, YELLOW); }
    };
    const span = hx + hz;
    for (let k = -span; k <= span; k += 3) { clip(k, 1); clip(k, -1); }
  }
  // roundabout ring markings
  for (const node of Object.values(net.nodes)) {
    if (node.type !== 'roundabout') continue;
    const c = node.p, w = node.ringLaneWidth;
    for (let j = 1; j < node.ringLanes; j++) {
      const r = node.Ri + w * j;
      const n = Math.floor(TAU * r / 5);
      for (let i = 0; i < n; i++) { const t0 = (i / n) * TAU, t1 = t0 + (2.5 / r); line(ringPoint(c, r, t0), ringPoint(c, r, t1), 0.15, WHITE); }
    }
    // inner edge line (yellow, next to the island)
    { const r = node.Ri + 0.3, n = 72; for (let i = 0; i < n; i++) line(ringPoint(c, r, (i / n) * TAU), ringPoint(c, r, ((i + 1) / n) * TAU), 0.15, YELLOW); }
    // outer edge line, broken at the arm mouths
    const r = node.Ro - 0.25;
    const mouths = node.armList.map((a) => { const h = Math.asin(Math.min(0.99, (a.road.hw + 3) / node.Ro)); return [a.angle - h, a.angle + h]; });
    const n = 120;
    for (let i = 0; i < n; i++) {
      const t0 = (i / n) * TAU, t1 = ((i + 1) / n) * TAU, tm = (t0 + t1) / 2;
      if (mouths.some(([a0, a1]) => { const d = ((tm - (a0 + a1) / 2 + Math.PI * 3) % TAU) - Math.PI; return Math.abs(d) < (a1 - a0) / 2; })) continue;
      line(ringPoint(c, r, t0), ringPoint(c, r, t1), 0.15, WHITE);
    }
  }
  const mkMesh = new THREE.Mesh(mk.build(), new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  mkMesh.name = 'markings'; mkMesh.receiveShadow = true;
  group.add(mkMesh);

  // ---------------- decals (arrows, STOP, red speed numbers, give-way triangles) ----------------
  const dc = new GeoBuilder();
  const decal = (cell, center, dir, w, l) => {
    const r = rightOf(dir), f = scale(dir, l / 2), s = scale(r, w / 2);
    const u0 = cell / 16, u1 = (cell + 1) / 16;
    // image top (v=1) = far end (direction of travel)
    const p = [add(sub(center, f), scale(s, -1)), add(sub(center, f), s), add(add(center, f), s), add(add(center, f), scale(s, -1))];
    const uv = [[u0, 0], [u1, 0], [u1, 1], [u0, 1]];
    const ids = p.map((q, i) => dc.v(q.x, Y.decal, q.z, uv[i][0], uv[i][1]));
    dc.triUp(ids[0], ids[1], ids[2]); dc.triUp(ids[0], ids[2], ids[3]);
  };
  const arrowFor = (set) => {
    const has = (m) => set.has(m);
    if (has('straight') && has('right') && !has('left')) return 'straight_right';
    if (has('left') && has('uturn') && !has('straight')) return 'left_uturn';
    if (has('straight') && has('left') && !has('right')) return 'straight_left';
    if (set.size === 1) return [...set][0];
    return null;
  };
  for (const node of Object.values(net.nodes)) {
    for (const arm of node.armList) {
      const ins = arm.inLanes || []; if (!ins.length) continue;
      let kinds = null;
      if ((node.type === 'signal' || node.type === 'tjunction') && arm.laneUse && ins.length > 1) kinds = arm.laneUse.map(arrowFor);
      // handbook §2.2.3 diagram: right lane = right or straight on, left lane = left (and U-turn) or straight on
      if (node.type === 'roundabout' && ins.length > 1) kinds = ins.map((_, i) => (i === 0 ? 'straight_right' : 'straight_left'));
      if (kinds) ins.forEach((lane, i) => {
        const k = kinds[i]; if (!k) return;
        const L = lane.poly.length;
        for (const back of [9, 34]) if (L - back > 4) decal(MARK_CELLS[k], lane.poly.pointAt(L - back), lane.dir, 1.6, 5);
      });
      if (arm.stopLine && (arm.stopLine.type === 'giveway' || arm.stopLine.type === 'roundabout')) {
        ins.forEach((lane) => { const L = lane.poly.length; if (L > 10) decal(MARK_CELLS.triangle, lane.poly.pointAt(L - 6), lane.dir, 1.6, 3.6); });
      }
      if (arm.stopLine && arm.stopLine.type === 'stop') {
        ins.forEach((lane) => { const L = lane.poly.length; decal(MARK_CELLS.STOP, lane.poly.pointAt(L - 4), lane.dir, 2.4, 4.5); });
      }
    }
  }
  for (const lane of net.lanes) {
    const key = 'sp' + lane.limit;
    if (MARK_CELLS[key] === undefined || lane.poly.length < 60) continue;
    decal(MARK_CELLS[key], lane.poly.pointAt(16), lane.dir, 2.0, 4.6);
  }
  const dcMesh = new THREE.Mesh(dc.build(), new THREE.MeshLambertMaterial({ map: markingAtlas(), transparent: true, alphaTest: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
  dcMesh.name = 'decals'; dcMesh.renderOrder = 1;
  group.add(dcMesh);

  // ---------------- speed humps: raised, painted in yellow and black stripes ----------------
  if (net.humps.length) {
    const hb = new GeoBuilder();
    for (const h of net.humps) {
      const d = h.dir, r = rightOf(d), H = h.height, L2 = h.len / 2;
      const prof = [[-L2, 0], [-L2 * 0.45, H], [L2 * 0.45, H], [L2, 0]];
      const w0 = -h.halfW + 0.45, w1 = h.halfW - 0.45, stripe = 0.6;
      let k = 0;
      for (let w = w0; w < w1 - 0.01; w += stripe, k++) {
        const we = Math.min(w1, w + stripe), col = k % 2 ? BLACK : YELLOW;
        for (let i = 0; i < 3; i++) {
          const [a0, y0] = prof[i], [a1, y1] = prof[i + 1];
          const slope = Math.atan2(y1 - y0, a1 - a0);
          const n = { x: -d.x * Math.sin(slope), y: Math.cos(slope), z: -d.z * Math.sin(slope) };
          const P = (a, wl, y) => { const p = add(add(h.center, scale(d, a)), scale(r, wl)); return [p.x, Y.road + y, p.z]; };
          const q = [P(a0, w, y0), P(a0, we, y0), P(a1, we, y1), P(a1, w, y1)];
          const ids = q.map((p) => hb.v(p[0], p[1], p[2], 0, 0, col, n.x, n.y, n.z));
          hb.tri(ids[0], ids[2], ids[1]); hb.tri(ids[0], ids[3], ids[2]);
          hb.tri(ids[0], ids[1], ids[2]); hb.tri(ids[0], ids[2], ids[3]);
        }
      }
    }
    const hm = new THREE.Mesh(hb.build(), new THREE.MeshLambertMaterial({ vertexColors: true }));
    hm.receiveShadow = true; hm.name = 'humps';
    group.add(hm);
  }

  return group;
}

export { GeoBuilder };
