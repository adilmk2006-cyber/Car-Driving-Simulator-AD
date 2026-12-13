// Builds the complete road model from mapData: lanes, junction geometry, connectors (turn paths),
// stop/give-way lines, pedestrian crossings, sidewalk graph, a surface raster and a spatial index.
// AI traffic, the rules engine, rendering and the minimap all read from this one model.
import {
  add, sub, scale, dot, cross, norm, dist, rightOf, leftOf, clamp, smoothstep,
  connectBezier, sampleBezier3, Polyline, ringPoint, ringTangent, ringAngleOf, DEG, TAU, dirToHeading
} from '../core/math2d.js';

const DIRS = { N: { x: 0, z: -1 }, E: { x: 1, z: 0 }, S: { x: 0, z: 1 }, W: { x: -1, z: 0 } };
// junctions built as a square box with kerb fillets: traffic lights, T-junctions and uncontrolled crossroads
const BOX_TYPES = new Set(['signal', 'tjunction', 'uncontrolled']);
export const isBoxNode = (n) => !!n && BOX_TYPES.has(n.type);
// lateral offset (right of travel, from the road centre line) of lane i (0 = right-most)
export function laneOffset(road, i, LW) {
  if (road.oneway) return (road.lanes / 2 - i - 0.5) * LW;
  return road.median / 2 + (road.lanes - 1 - i + 0.5) * LW;
}
function dirNameOf(d) { return Math.abs(d.x) > Math.abs(d.z) ? (d.x > 0 ? 'E' : 'W') : (d.z > 0 ? 'S' : 'N'); }
function armAngle(d) { let a = Math.atan2(-d.z, d.x); if (a < 0) a += TAU; return a; } // ring-angle of an arm direction

export function classifyMovement(dIn, dOut) {
  const c = dot(dIn, dOut);
  if (c > 0.7) return 'straight';
  if (c < -0.7) return 'uturn';
  return cross(dIn, dOut) > 0 ? 'right' : 'left';
}

function computeLaneUse(n, avail, nodeType) {
  const has = (m) => avail.includes(m);
  const use = Array.from({ length: n }, () => new Set());
  if (n === 1) { avail.forEach((m) => use[0].add(m)); return use; }
  if (has('right')) use[0].add('right');
  if (has('left')) use[n - 1].add('left');
  if (has('uturn')) use[n - 1].add('uturn');
  if (has('straight')) {
    // At signalised junctions the left-most lane is a dedicated left-turn / U-turn lane.
    const last = nodeType === 'signal' && (has('left') || has('uturn')) ? n - 1 : n;
    for (let i = 0; i < last; i++) use[i].add('straight');
  }
  for (let i = 0; i < n; i++) {
    if (use[i].size) continue;
    if (has('straight')) use[i].add('straight');
    else if (i < n / 2 && has('right')) use[i].add('right');
    else if (has('left')) use[i].add('left');
  }
  return use;
}

// ---------------------------------------------------------------------------------------------
class Raster {
  constructor(minX, minZ, maxX, maxZ, cell = 0.5) {
    this.minX = minX; this.minZ = minZ; this.cell = cell;
    this.w = Math.ceil((maxX - minX) / cell); this.h = Math.ceil((maxZ - minZ) / cell);
    this.data = new Uint8Array(this.w * this.h);
  }
  idx(x, z) {
    const i = Math.floor((x - this.minX) / this.cell), j = Math.floor((z - this.minZ) / this.cell);
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return -1;
    return j * this.w + i;
  }
  get(x, z) { const k = this.idx(x, z); return k < 0 ? 0 : this.data[k]; }
  _range(x0, z0, x1, z1, fn) {
    const c = this.cell;
    const i0 = Math.max(0, Math.floor((x0 - this.minX) / c)), i1 = Math.min(this.w - 1, Math.floor((x1 - this.minX) / c));
    const j0 = Math.max(0, Math.floor((z0 - this.minZ) / c)), j1 = Math.min(this.h - 1, Math.floor((z1 - this.minZ) / c));
    for (let j = j0; j <= j1; j++) {
      const z = this.minZ + (j + 0.5) * c;
      for (let i = i0; i <= i1; i++) { const x = this.minX + (i + 0.5) * c; if (fn(x, z)) this.data[j * this.w + i] = fn.val; }
    }
  }
  fillOrientedRect(center, dir, halfLen, halfW, val) {
    const r = rightOf(dir);
    const ex = Math.abs(dir.x) * halfLen + Math.abs(r.x) * halfW, ez = Math.abs(dir.z) * halfLen + Math.abs(r.z) * halfW;
    const fn = (x, z) => {
      const dx = x - center.x, dz = z - center.z;
      return Math.abs(dx * dir.x + dz * dir.z) <= halfLen && Math.abs(dx * r.x + dz * r.z) <= halfW;
    };
    fn.val = val;
    this._range(center.x - ex, center.z - ez, center.x + ex, center.z + ez, fn);
  }
  fillStroke(pts, halfW, val) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p.x); z0 = Math.min(z0, p.z); x1 = Math.max(x1, p.x); z1 = Math.max(z1, p.z); }
    const poly = new Polyline(pts);
    const h2 = halfW * halfW;
    const fn = (x, z) => poly.project(x, z).d2 <= h2;
    fn.val = val;
    this._range(x0 - halfW, z0 - halfW, x1 + halfW, z1 + halfW, fn);
  }
  fillFillet(K, d1, d2, R, val) {
    const C = add(add(K, scale(d1, R)), scale(d2, R));
    const fn = (x, z) => {
      const u = (x - K.x) * d1.x + (z - K.z) * d1.z, v = (x - K.x) * d2.x + (z - K.z) * d2.z;
      if (u < -0.01 || v < -0.01 || u > R || v > R) return false;
      return (x - C.x) ** 2 + (z - C.z) ** 2 >= R * R;
    };
    fn.val = val;
    const xs = [K.x, K.x + d1.x * R, K.x + d2.x * R, C.x], zs = [K.z, K.z + d1.z * R, K.z + d2.z * R, C.z];
    this._range(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), fn);
  }
  fillAnnulus(c, r0, r1, val) {
    const a = r0 * r0, b = r1 * r1;
    const fn = (x, z) => { const d2 = (x - c.x) ** 2 + (z - c.z) ** 2; return d2 >= a && d2 <= b; };
    fn.val = val;
    this._range(c.x - r1, c.z - r1, c.x + r1, c.z + r1, fn);
  }
}
export const SURF = { NONE: 0, ROAD: 1, SIDEWALK: 2, ISLAND: 3 };

// ---------------------------------------------------------------------------------------------
export class RoadNetwork {
  constructor(map) {
    this.map = map;
    this.LW = map.laneWidth;
    this.SW = map.sidewalkWidth;
    this.nodes = {};
    this.roads = {};
    this.lanes = [];
    this.connectors = [];
    this.paths = [];
    this.stopLines = [];
    this.crossings = [];
    this.medians = [];
    this.islands = [];
    this.surfaces = { roadRects: [], sidewalkRects: [], curves: [], rings: [] };
    this._pathId = 0;

    this._buildNodesAndRoads();
    this._computeArmOffsets();
    this._buildLanes();
    this._buildConnectors();
    this._buildStopLines();
    this._buildCrossings();
    this._buildHumps();
    this._buildMediansAndSurfaces();
    this._buildSidewalkGraph();
    this._buildRaster();
    this._buildIndex();
  }

  // -------------------------------------------------------------------------------------------
  _buildNodesAndRoads() {
    for (const n of this.map.nodes) {
      this.nodes[n.id] = { ...n, p: { x: n.x, z: n.z }, arms: {} };
    }
    for (const r of this.map.roads) {
      const A = this.nodes[r.a], B = this.nodes[r.b];
      const d = norm(sub(B.p, A.p));
      const road = {
        ...r, A, B, dir: d, length: dist(A.p, B.p),
        hw: r.oneway ? r.lanes * this.LW / 2 + 0.5 : r.median / 2 + r.lanes * this.LW + 0.5,
        lanesAB: [], lanesBA: [], crossingsList: [], humpsList: []
      };
      this.roads[r.id] = road;
      const nameA = dirNameOf(d), nameB = dirNameOf(scale(d, -1));
      A.arms[nameA] = { name: nameA, node: A, road, dir: d, end: 'A', angle: armAngle(d) };
      B.arms[nameB] = { name: nameB, node: B, road, dir: scale(d, -1), end: 'B', angle: armAngle(scale(d, -1)) };
    }
    for (const n of Object.values(this.nodes)) {
      n.armList = Object.values(n.arms).sort((a, b) => a.angle - b.angle);
    }
  }

  _computeArmOffsets() {
    for (const n of Object.values(this.nodes)) {
      const arms = n.arms;
      if (isBoxNode(n)) {
        const hx = Math.max(arms.N ? arms.N.road.hw : 0, arms.S ? arms.S.road.hw : 0);
        const hz = Math.max(arms.E ? arms.E.road.hw : 0, arms.W ? arms.W.road.hw : 0);
        n.box = { hx, hz };
        n.filletR = n.type === 'signal' ? 6 : n.type === 'uncontrolled' ? 6 : 7; // kerb radius at the junction corners
        for (const arm of n.armList) {
          const boxEdge = (arm.name === 'E' || arm.name === 'W') ? hx : hz;
          arm.boxEdge = boxEdge;
          if (n.type === 'signal') {
            arm.crosswalkDist = boxEdge + n.filletR + 2; // 4 m wide crosswalk just beyond the corner radius
            arm.off = boxEdge + n.filletR + 5;          // stop line here
          } else if (arm.name === n.minorArm) {
            arm.off = boxEdge + 5;
          } else {
            arm.off = boxEdge + n.filletR;
          }
        }
      } else if (n.type === 'corner') {
        const hw = Math.max(...n.armList.map((a) => a.road.hw));
        n.cornerR = Math.max(20, hw * 2.6);
        for (const arm of n.armList) arm.off = n.cornerR;
      } else if (n.type === 'roundabout') {
        n.Ro = n.islandRadius + n.ringLanes * n.ringLaneWidth;
        n.Ri = n.islandRadius;
        for (const arm of n.armList) { arm.off = n.Ro + 12; arm.zebraDist = n.Ro + 17; }
      } else if (n.type === 'culdesac') {
        n.islandRadius = 5; n.ringLanes = 1; n.ringLaneWidth = n.radius - 5;
        n.Ri = 5; n.Ro = n.radius;
        for (const arm of n.armList) arm.off = n.Ro + 4;
      }
    }
  }

  _newPath(obj) { obj.pid = this._pathId++; this.paths.push(obj); obj.next = obj.next || []; obj.prev = obj.prev || []; return obj; }

  _buildLanes() {
    const LW = this.LW;
    for (const r of Object.values(this.roads)) {
      const armA = r.A.arms[dirNameOf(r.dir)], armB = r.B.arms[dirNameOf(scale(r.dir, -1))];
      r.armA = armA; r.armB = armB;
      for (const dirKey of ['AB', 'BA']) {
        if (r.oneway && dirKey === 'BA') continue; // one-way streets only run from a to b
        const d = dirKey === 'AB' ? r.dir : scale(r.dir, -1);
        const start = dirKey === 'AB' ? r.A.p : r.B.p;
        const sOff = dirKey === 'AB' ? armA.off : armB.off;
        const eOff = dirKey === 'AB' ? armB.off : armA.off;
        const nR = rightOf(d);
        const list = dirKey === 'AB' ? r.lanesAB : r.lanesBA;
        for (let i = 0; i < r.lanes; i++) {
          const o = laneOffset(r, i, LW);
          const p0 = add(add(start, scale(d, sOff)), scale(nR, o));
          const p1 = add(add(start, scale(d, r.length - eOff)), scale(nR, o));
          const lane = this._newPath({
            kind: 'lane', id: `${r.id}:${dirKey}:${i}`, road: r, dirKey, index: i, count: r.lanes,
            from: dirKey === 'AB' ? r.A : r.B, to: dirKey === 'AB' ? r.B : r.A,
            fromArm: dirKey === 'AB' ? armA : armB, toArm: dirKey === 'AB' ? armB : armA,
            offset: o, dir: d, poly: new Polyline([p0, p1]), limit: r.limit, crossings: [], humps: []
          });
          list.push(lane);
          this.lanes.push(lane);
        }
      }
      armA.inLanes = r.lanesBA; armA.outLanes = r.lanesAB;
      armB.inLanes = r.lanesAB; armB.outLanes = r.lanesBA;
    }
    for (const lane of this.lanes) {
      const t = lane.to.type;
      lane.solidFrom = (t === 'signal' || t === 'roundabout') ? Math.max(0, lane.poly.length - 30) : lane.poly.length + 1;
      lane.siblings = lane.dirKey === 'AB' ? lane.road.lanesAB : lane.road.lanesBA;
    }
  }

  _connector(node, inLane, outLane, movement, control, pts, extra = {}) {
    const conn = this._newPath({
      kind: 'connector', id: `${node.id}:${inLane.id}>${outLane.id}`, node, inLane, outLane, movement, control,
      poly: new Polyline(pts), limit: inLane.limit, ...extra
    });
    conn.next = [outLane];
    conn.prev = [inLane];
    inLane.next.push(conn);
    outLane.prev.push(conn);
    this.connectors.push(conn);
    return conn;
  }

  _buildConnectors() {
    for (const node of Object.values(this.nodes)) {
      if (isBoxNode(node)) this._junctionConnectors(node);
      else if (node.type === 'corner') this._cornerConnectors(node);
      else if (node.type === 'roundabout' || node.type === 'culdesac') this._ringConnectors(node);
    }
  }

  _junctionConnectors(node) {
    for (const inArm of node.armList) {
      const inLanes = inArm.inLanes;
      if (!inLanes || !inLanes.length) continue;
      const dIn = scale(inArm.dir, -1);
      const moves = [];
      for (const outArm of node.armList) {
        const m = classifyMovement(dIn, outArm.dir);
        if (outArm === inArm && m !== 'uturn') continue;
        if (m === 'uturn' && !(node.type === 'signal' && inArm.road.median >= 2)) continue;
        if (!outArm.outLanes || !outArm.outLanes.length) continue;
        // movements banned by a sign (e.g. "No left turn") get no connector, so AI never takes them
        if (node.banned && node.banned[inArm.name] && node.banned[inArm.name].includes(m)) continue;
        moves.push({ m, outArm });
      }
      const use = computeLaneUse(inLanes.length, moves.map((x) => x.m), node.type);
      inArm.laneUse = use;
      for (const mv of moves) {
        const allowed = [];
        for (let i = 0; i < inLanes.length; i++) if (use[i].has(mv.m)) allowed.push(i);
        const outs = mv.outArm.outLanes;
        allowed.forEach((i, k) => {
          let t;
          if (mv.m === 'right') t = 0;
          else if (mv.m === 'uturn' && inArm.road.median < 4) t = 0; // narrow median: swing out into the kerb lane
          else if (mv.m === 'left' || mv.m === 'uturn') t = Math.max(0, outs.length - 1 - (allowed.length - 1 - k));
          else t = clamp(k, 0, outs.length - 1);
          const inLane = inLanes[i], outLane = outs[t];
          let control;
          if (node.type === 'signal') control = { type: 'signal', arm: inArm.name };
          else if (node.type === 'uncontrolled') control = { type: 'left_rule' }; // give way to traffic from the left
          else if (inArm.name === node.minorArm) control = { type: node.control };
          else if (mv.m === 'left') control = { type: 'yield_oncoming' };
          else control = { type: 'priority' };
          const p0 = inLane.poly.pts[inLane.poly.pts.length - 1];
          const d0 = inLane.dir;
          const p3 = outLane.poly.pts[0];
          const d3 = outLane.dir;
          let pts;
          if (mv.m === 'uturn') {
            const f = 3;
            const q0 = add(p0, scale(d0, f)), q3 = add(p3, scale(d0, f));
            const w = dist(q0, q3);
            const k2 = Math.max(4, w * 0.75);
            pts = [p0, ...sampleBezier3(q0, add(q0, scale(d0, k2)), add(q3, scale(d0, k2)), q3, 1), p3];
          } else if (mv.m === 'right' && isBoxNode(node) && Math.abs(dot(inArm.dir, mv.outArm.dir)) < 0.02) {
            pts = this._kerbArc(node, inArm, mv.outArm, p0, d0, p3, d3);
          } else {
            pts = connectBezier(p0, d0, p3, d3, 1);
          }
          this._connector(node, inLane, outLane, mv.m, control, pts, { inArm, outArm: mv.outArm });
        });
      }
    }
  }

  _cornerConnectors(node) {
    const [a1, a2] = node.armList;
    for (const [inArm, outArm] of [[a1, a2], [a2, a1]]) {
      const ins = inArm.inLanes, outs = outArm.outLanes;
      ins.forEach((inLane, i) => {
        const outLane = outs[Math.min(i, outs.length - 1)];
        const p0 = inLane.poly.pts[inLane.poly.pts.length - 1];
        const pts = connectBezier(p0, inLane.dir, outLane.poly.pts[0], outLane.dir, 1);
        this._connector(node, inLane, outLane, 'curve', { type: 'priority' }, pts, { inArm, outArm });
      });
    }
    // centre-line curve for rendering / raster
    const P1 = add(node.p, scale(a1.dir, node.cornerR)), P2 = add(node.p, scale(a2.dir, node.cornerR));
    const q = (t) => ({
      x: (1 - t) * (1 - t) * P1.x + 2 * (1 - t) * t * node.p.x + t * t * P2.x,
      z: (1 - t) * (1 - t) * P1.z + 2 * (1 - t) * t * node.p.z + t * t * P2.z
    });
    const pts = []; for (let i = 0; i <= 24; i++) pts.push(q(i / 24));
    node.centerCurve = pts;
  }

  // right turn at a square corner: run straight on, follow an arc concentric with the kerb radius, then
  // straight into the new lane, so the car keeps the same clearance from the kerb all the way round
  _kerbArc(node, inArm, outArm, p0, d0, p3, d3) {
    const R = node.filletR;
    const C = add(add(node.p, scale(inArm.dir, outArm.road.hw + R)), scale(outArm.dir, inArm.road.hw + R));
    const tA = dot(sub(C, p0), d0), tB = dot(sub(C, p3), d3);
    if (tA < 0 || tB > 0) return connectBezier(p0, d0, p3, d3, 1);
    const A = add(p0, scale(d0, tA)), B = add(p3, scale(d3, tB));
    const vA = sub(A, C), vB = sub(B, C);
    const rA = Math.hypot(vA.x, vA.z), rB = Math.hypot(vB.x, vB.z);
    const th = Math.atan2(cross(vA, vB), dot(vA, vB));
    const n = Math.max(4, Math.ceil(Math.abs(th) * Math.max(rA, rB)));
    const pts = [p0];
    if (tA > 0.5) pts.push(A);
    for (let i = 1; i < n; i++) {
      const t = i / n, a = th * t, r = (rA + (rB - rA) * t) / rA;
      const c = Math.cos(a), s = Math.sin(a);
      pts.push({ x: C.x + (vA.x * c - vA.z * s) * r, z: C.z + (vA.x * s + vA.z * c) * r });
    }
    if (tB < -0.5) pts.push(B);
    pts.push(p3);
    // densify the straight parts so curvature lookups stay smooth
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], L = dist(a, b), k = Math.max(1, Math.ceil(L / 1.0));
      for (let j = 1; j <= k; j++) out.push({ x: a.x + (b.x - a.x) * j / k, z: a.z + (b.z - a.z) * j / k });
    }
    return out;
  }

  _ringConnectors(node) {
    const c = node.p, Ro = node.Ro, w = node.ringLaneWidth, nR = node.ringLanes;
    const N = node.armList.length;
    const isCul = node.type === 'culdesac';
    node.ringRadius = (j) => Ro - w * (j + 0.5);
    node.armList.forEach((inArm, ai) => {
      const ins = inArm.inLanes;
      if (!ins || !ins.length) return;
      const phiA = inArm.angle;
      for (let k = 1; k <= N; k++) {
        const outArm = node.armList[(ai + k) % N];
        let delta = (outArm.angle - phiA) / DEG; if (delta <= 1) delta += 360;
        const n = ins.length;
        for (let i = 0; i < n; i++) {
          let allowed;
          if (isCul || n === 1) allowed = true;
          else if (i === 0) allowed = delta <= 200;
          else if (i === n - 1) allowed = delta >= 160;
          else allowed = delta >= 160 && delta <= 200;
          if (!allowed) continue;
          let j;
          if (isCul) j = 0;
          else if (n === 1) j = delta <= 200 ? 0 : nR - 1;
          else j = i === 0 ? 0 : nR - 1;
          const inLane = ins[i];
          // Handbook §2.2.3: keep the lane you entered in all the way round and while leaving. The outer
          // (right) lane leaves into the right-hand lane of the exit road, the inner (left) lane into its
          // left-hand lane (crossing the outer lane, so it must give way to vehicles on its right).
          const outs = outArm.outLanes;
          const outLane = j > 0 && outs.length >= 2 ? outs[outs.length - 1] : outs[0];
          const rj = node.ringRadius(j);
          const latIn = inLane.offset, latOut = outLane.offset;
          const phiM = phiA + Math.asin(clamp(latIn / Ro, -0.9, 0.9)) + (isCul ? 40 : 16 + 4 * j) * DEG;
          let phiX = outArm.angle - Math.asin(clamp(latOut / Ro, -0.9, 0.9)) - (isCul ? 40 : 16 + 6 * j) * DEG;
          while (phiX < phiM + 10 * DEG) phiX += TAU;
          const P0 = inLane.poly.pts[inLane.poly.pts.length - 1];
          const M = ringPoint(c, rj, phiM);
          const entry = connectBezier(P0, inLane.dir, M, ringTangent(phiM), 1);
          const arc = [];
          const arcLenApprox = rj * (phiX - phiM);
          const steps = Math.max(2, Math.ceil(arcLenApprox / 1.0));
          for (let s = 1; s <= steps; s++) arc.push(ringPoint(c, rj, phiM + (phiX - phiM) * s / steps));
          const D = arc[arc.length - 1];
          const P3 = outLane.poly.pts[0];
          const exit = connectBezier(D, ringTangent(phiX), P3, outLane.dir, 1);
          const pts = [...entry, ...arc, ...exit.slice(1)];
          const conn = this._connector(node, inLane, outLane, 'ring', { type: isCul ? 'priority' : 'roundabout' }, pts, {
            inArm, outArm, exitNumber: k, ringLane: j, entryLane: i, phiM, phiX,
            movementName: isCul ? 'turn around' : (delta < 135 ? 'right (1st exit)' : delta < 225 ? 'straight on' : delta < 315 ? 'left' : 'U-turn')
          });
          // key distances along the connector
          const poly = conn.poly;
          let sYield = 0;
          for (let q = 0; q < poly.pts.length; q++) {
            if (dist(poly.pts[q], c) <= Ro + 1.2) { sYield = poly.cum[q]; break; }
          }
          const sRingStart = poly.project(M.x, M.z).s;
          const sRingEnd = poly.project(D.x, D.z).s;
          conn.sYield = sYield; conn.sRingStart = sRingStart; conn.sRingEnd = sRingEnd;
          // leaving from the inner lane: the path crosses the outer lane between these distances
          if (j > 0) {
            const mid = node.Ri + w * (nR - j); // boundary between the inner and the outer lane
            let a = null, b = null;
            for (let q = 0; q < poly.pts.length; q++) {
              if (poly.cum[q] < sRingEnd - 2) continue;
              const r = dist(poly.pts[q], c);
              if (a === null && r > mid - 0.3) a = poly.cum[q];
              if (r > Ro) { b = poly.cum[q]; break; }
            }
            conn.sLaneChange0 = a ?? sRingEnd; conn.sLaneChange1 = b ?? (sRingEnd + 8);
          }
        }
      }
    });
  }

  _buildStopLines() {
    const LW = this.LW;
    for (const node of Object.values(this.nodes)) {
      for (const arm of node.armList) {
        const ins = arm.inLanes; if (!ins || !ins.length) continue;
        const road = arm.road;
        const dIn = scale(arm.dir, -1);
        const nR = rightOf(dIn);
        let type = null;
        if (node.type === 'signal') type = 'signal';
        else if (node.type === 'tjunction' && arm.name === node.minorArm) type = node.control;
        else if (node.type === 'roundabout') type = 'roundabout';
        if (!type) continue;
        if (type === 'roundabout') {
          const R = node.Ro + 1.2;
          const a0 = arm.angle + Math.asin(clamp((road.median / 2 + 0.2) / R, -1, 1));
          const a1 = arm.angle + Math.asin(clamp((road.median / 2 + ins.length * LW) / R, -1, 1));
          const pts = []; for (let i = 0; i <= 8; i++) pts.push(ringPoint(node.p, R, a0 + (a1 - a0) * i / 8));
          this.stopLines.push({ type, node, arm, pts, dirIn: dIn, lanes: ins });
        } else {
          const base = add(node.p, scale(arm.dir, arm.off));
          const inner = Math.min(...ins.map((l) => l.offset)) - LW / 2, outer = Math.max(...ins.map((l) => l.offset)) + LW / 2;
          const a = add(base, scale(nR, inner + 0.15)), b = add(base, scale(nR, outer));
          this.stopLines.push({ type, node, arm, pts: [a, b], dirIn: dIn, lanes: ins });
        }
      }
    }
    for (const sl of this.stopLines) { sl.arm.stopLine = sl; }
  }

  _buildCrossings() {
    let id = 0;
    const SW = this.SW;
    const addCrossing = (type, center, roadDir, road, node, arm) => {
      const r = rightOf(roadDir);
      const half = road.hw + SW / 2;
      const cr = {
        id: id++, type, center, roadDir, road, node, arm, width: 4,
        a: add(center, scale(r, -half)), b: add(center, scale(r, half)),
        halfRoad: road.hw, pedsOn: 0, waiting: 0
      };
      this.crossings.push(cr);
      road.crossingsList.push(cr);
      // lanes passing over it
      for (const lane of [...road.lanesAB, ...road.lanesBA]) {
        const pr = lane.poly.project(center.x, center.z);
        if (pr.s > 0.5 && pr.s < lane.poly.length - 0.5) lane.crossings.push({ crossing: cr, s: pr.s });
      }
      return cr;
    };
    for (const node of Object.values(this.nodes)) {
      if (node.type === 'signal') {
        for (const arm of node.armList) addCrossing('signal', add(node.p, scale(arm.dir, arm.crosswalkDist)), arm.dir, arm.road, node, arm);
      }
      if (node.type === 'roundabout') {
        for (const arm of node.armList) addCrossing('zebra', add(node.p, scale(arm.dir, arm.zebraDist)), arm.dir, arm.road, node, arm);
      }
    }
    for (const road of Object.values(this.roads)) {
      for (const c of road.crossings || []) {
        addCrossing(c.type || 'zebra', add(road.A.p, scale(road.dir, road.length * c.t)), road.dir, road, null, null);
      }
    }
    for (const lane of this.lanes) lane.crossings.sort((a, b) => a.s - b.s);
  }

  // speed humps (map: road.humps = [fraction along the road from a]); each lane gets the distances
  _buildHumps() {
    this.humps = [];
    for (const road of Object.values(this.roads)) {
      for (const t of road.humps || []) {
        const center = add(road.A.p, scale(road.dir, road.length * t));
        const h = { id: this.humps.length, center, dir: road.dir, halfW: road.hw, len: 3.6, height: 0.09, road };
        this.humps.push(h); road.humpsList.push(h);
        for (const lane of [...road.lanesAB, ...road.lanesBA]) {
          const pr = lane.poly.project(center.x, center.z);
          if (pr.s > 1 && pr.s < lane.poly.length - 1) lane.humps.push({ s: pr.s, hump: h });
        }
      }
    }
    for (const lane of this.lanes) lane.humps.sort((a, b) => a.s - b.s);
  }

  // speed hump under a point, if any (used for the car's bounce and the hump rule)
  humpAt(x, z) {
    for (const h of this.humps) {
      const dx = x - h.center.x, dz = z - h.center.z;
      const a = dx * h.dir.x + dz * h.dir.z, l = dx * -h.dir.z + dz * h.dir.x;
      if (Math.abs(a) < h.len / 2 && Math.abs(l) < h.halfW) return { hump: h, a };
    }
    return null;
  }

  _buildMediansAndSurfaces() {
    const SW = this.SW;
    for (const r of Object.values(this.roads)) {
      const ext = (node, arm, forSidewalk) => {
        if (isBoxNode(node)) return 0;
        if (node.type === 'corner') return arm.off;
        // the asphalt must reach the ring circle across the whole road width, i.e. where the circle
        // meets the road edges (sqrt(Ro^2 - hw^2)), not just on the centre line
        if (node.type === 'roundabout') return forSidewalk ? node.Ro : Math.min(node.Ro - 1.5, Math.sqrt(Math.max(0, node.Ro * node.Ro - r.hw * r.hw)) - 0.5);
        if (node.type === 'culdesac') return forSidewalk ? node.Ro * 0.6 : node.Ro * 0.5;
        return 0;
      };
      const sA = ext(r.A, r.armA, false), sB = r.length - ext(r.B, r.armB, false);
      const center = add(r.A.p, scale(r.dir, (sA + sB) / 2));
      this.surfaces.roadRects.push({ center, dir: r.dir, halfLen: (sB - sA) / 2, halfW: r.hw, road: r });
      const wA = ext(r.A, r.armA, true), wB = r.length - ext(r.B, r.armB, true);
      this.surfaces.sidewalkRects.push({ center: add(r.A.p, scale(r.dir, (wA + wB) / 2)), dir: r.dir, halfLen: (wB - wA) / 2, halfW: r.hw + SW, road: r });
      // raised median
      if (r.median >= 1.5) {
        const mEnd = (node, arm) => {
          if (node.type === 'signal') return arm.boxEdge + node.filletR + 4.6;
          if (node.type === 'tjunction' || node.type === 'uncontrolled') return arm.off + 0.3;
          if (node.type === 'roundabout') return node.Ro + 4;
          if (node.type === 'culdesac') return node.Ro + 1;
          return arm.off;
        };
        const m0 = mEnd(r.A, r.armA), m1 = r.length - mEnd(r.B, r.armB);
        const med = { center: add(r.A.p, scale(r.dir, (m0 + m1) / 2)), dir: r.dir, halfLen: (m1 - m0) / 2, halfW: r.median / 2 - 0.1, road: r };
        this.medians.push(med);
      }
    }
    this.surfaces.fillets = [];
    for (const node of Object.values(this.nodes)) {
      if (isBoxNode(node)) {
        const list = node.armList;
        for (let i = 0; i < list.length; i++) {
          const a1 = list[i], a2 = list[(i + 1) % list.length];
          const ang = ((a2.angle - a1.angle) / DEG + 360) % 360;
          if (Math.abs(ang - 90) > 1) continue;
          const K = add(add(node.p, scale(a1.dir, a2.road.hw)), scale(a2.dir, a1.road.hw));
          this.surfaces.fillets.push({ K, d1: a1.dir, d2: a2.dir, R: node.filletR, node });
        }
      }
      if (node.type === 'corner') {
        const hw = Math.max(...node.armList.map((a) => a.road.hw));
        this.surfaces.curves.push({ pts: node.centerCurve, hw, node });
      }
      if (node.type === 'roundabout' || node.type === 'culdesac') {
        this.surfaces.rings.push({ c: node.p, r0: node.Ri, r1: node.Ro, node });
        this.islands.push({ c: node.p, r: node.Ri - 0.2, node });
      }
    }
  }

  // Sidewalk graph for pedestrians: nodes = points, edges = polylines (sidewalk or crossing).
  _buildSidewalkGraph() {
    const SW = this.SW;
    const g = { nodes: [], edges: [] };
    const key = (p) => `${Math.round(p.x * 2)}:${Math.round(p.z * 2)}`;
    const map = new Map();
    const gnode = (p) => {
      const k = key(p);
      if (map.has(k)) return map.get(k);
      const n = { id: g.nodes.length, p: { x: p.x, z: p.z }, edges: [] };
      g.nodes.push(n); map.set(k, n); return n;
    };
    const edge = (pa, pb, pts, type, crossing = null) => {
      const a = gnode(pa), b = gnode(pb);
      if (a === b) return null;
      const e = { id: g.edges.length, a, b, poly: new Polyline(pts), type, crossing };
      g.edges.push(e); a.edges.push(e); b.edges.push(e);
      return e;
    };
    const swLat = (arm) => arm.road.hw + SW / 2;
    // point on an arm's sidewalk: side 'L' (left of outward dir) or 'R'
    const armPoint = (arm, side, along) => {
      const lat = swLat(arm) * (side === 'L' ? -1 : 1);
      return add(add(arm.node.p, scale(arm.dir, along)), scale(rightOf(arm.dir), lat));
    };
    // along-distance where each arm side's sidewalk begins at its node
    const startAlong = (arm, side) => {
      const n = arm.node;
      const list = n.armList, idx = list.indexOf(arm);
      if (isBoxNode(n)) {
        const nb = side === 'L' ? list[(idx + 1) % list.length] : list[(idx - 1 + list.length) % list.length];
        const ang = Math.abs(((nb.angle - arm.angle) / DEG + 360) % 360);
        const perpendicular = Math.abs(ang - 90) < 1 || Math.abs(ang - 270) < 1;
        return perpendicular ? nb.road.hw + n.filletR : 0;
      }
      if (n.type === 'corner') return arm.off;
      if (n.type === 'roundabout' || n.type === 'culdesac') {
        const R = n.Ro + SW / 2, l = swLat(arm);
        return Math.sqrt(Math.max(1, R * R - l * l));
      }
      return 0;
    };
    // 1) sidewalks along each road, split at crossings
    for (const r of Object.values(this.roads)) {
      for (const side of ['L', 'R']) {
        // describe along road from A: side relative to armA outward dir (= road dir)
        const s0 = startAlong(r.armA, side);
        const sideB = side === 'L' ? 'R' : 'L';
        const s1 = r.length - startAlong(r.armB, sideB);
        const stations = [s0, s1];
        for (const cr of r.crossingsList) stations.push(dot(sub(cr.center, r.A.p), r.dir));
        stations.sort((a, b) => a - b);
        for (let i = 0; i < stations.length - 1; i++) {
          if (stations[i + 1] - stations[i] < 0.5) continue;
          const pa = armPoint(r.armA, side, stations[i]), pb = armPoint(r.armA, side, stations[i + 1]);
          edge(pa, pb, [pa, pb], 'sidewalk');
        }
      }
      for (const cr of r.crossingsList) {
        edge(cr.a, cr.b, [cr.a, cr.b], 'crossing', cr);
      }
    }
    // 2) junction corners
    for (const n of Object.values(this.nodes)) {
      const list = n.armList;
      if (isBoxNode(n)) {
        for (let i = 0; i < list.length; i++) {
          const a1 = list[i], a2 = list[(i + 1) % list.length];
          const p1 = armPoint(a1, 'L', startAlong(a1, 'L')), p2 = armPoint(a2, 'R', startAlong(a2, 'R'));
          const ang = ((a2.angle - a1.angle) / DEG + 360) % 360;
          if (Math.abs(ang - 90) < 1) {
            // walk round the kerb radius (fillet) on an arc
            const R = n.filletR;
            const K = add(add(n.p, scale(a1.dir, a2.road.hw)), scale(a2.dir, a1.road.hw));
            const C = add(add(K, scale(a1.dir, R)), scale(a2.dir, R));
            const rr = R - SW / 2;
            const pts = [];
            for (let s2 = 0; s2 <= 6; s2++) {
              const t = (s2 / 6) * Math.PI / 2;
              // from direction -d2 (towards a1's sidewalk) to direction -d1
              const dx = -a2.dir.x * Math.cos(t) - a1.dir.x * Math.sin(t), dz = -a2.dir.z * Math.cos(t) - a1.dir.z * Math.sin(t);
              pts.push({ x: C.x + dx * rr, z: C.z + dz * rr });
            }
            pts[0] = p1; pts[pts.length - 1] = p2;
            edge(p1, p2, pts, 'sidewalk');
          } else if (dist(p1, p2) > 0.6) edge(p1, p2, [p1, p2], 'sidewalk');
        }
      } else if (n.type === 'corner') {
        const [a1, a2] = list;
        const ccw = ((a2.angle - a1.angle) / DEG + 360) % 360 < 180;
        const first = ccw ? a1 : a2, second = ccw ? a2 : a1;
        const curve = new Polyline(n.centerCurve);
        const P1 = n.centerCurve[0];
        const startsAtFirst = dist(P1, add(n.p, scale(first.dir, n.cornerR))) < 1;
        const lat = Math.max(swLat(a1), swLat(a2));
        const offL = curve.offset(lat), offR = curve.offset(-lat);
        const fixEnds = (pts, pa, pb) => {
          const pp = pts.slice();
          if (dist(pp[0], pa) > dist(pp[0], pb)) pp.reverse();
          pp[0] = pa; pp[pp.length - 1] = pb; return pp;
        };
        // each pavement follows whichever offset curve actually starts at its end points
        // (the corner vertex lies on the OUTSIDE of the bend, so "nearest the node" is not a safe test)
        const near = (pts, pa) => Math.min(dist(pts[0], pa), dist(pts[pts.length - 1], pa));
        const p1 = armPoint(first, 'L', n.cornerR), p2 = armPoint(second, 'R', n.cornerR);
        const q1 = armPoint(first, 'R', n.cornerR), q2 = armPoint(second, 'L', n.cornerR);
        const forP = near(offL, p1) + near(offL, p2) < near(offR, p1) + near(offR, p2) ? offL : offR;
        edge(p1, p2, fixEnds(forP, p1, p2), 'sidewalk');
        edge(q1, q2, fixEnds(forP === offL ? offR : offL, q1, q2), 'sidewalk');
        void startsAtFirst;
      } else if (n.type === 'roundabout' || n.type === 'culdesac') {
        const R = n.Ro + SW / 2;
        for (let i = 0; i < list.length; i++) {
          const a1 = list[i], a2 = list[(i + 1) % list.length];
          const p1 = armPoint(a1, 'L', startAlong(a1, 'L')), p2 = armPoint(a2, 'R', startAlong(a2, 'R'));
          let t1 = ringAngleOf(n.p, p1), t2 = ringAngleOf(n.p, p2);
          while (t2 <= t1 + 0.01) t2 += TAU;
          const pts = []; const steps = Math.max(3, Math.ceil(R * (t2 - t1) / 2));
          for (let s = 0; s <= steps; s++) pts.push(ringPoint(n.p, R, t1 + (t2 - t1) * s / steps));
          pts[0] = p1; pts[pts.length - 1] = p2;
          edge(p1, p2, pts, 'sidewalk');
        }
      }
    }
    this.sidewalkGraph = g;
  }

  _buildRaster() {
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (const n of Object.values(this.nodes)) { minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x); minZ = Math.min(minZ, n.z); maxZ = Math.max(maxZ, n.z); }
    const pad = 70;
    this.bounds = { minX: minX - pad, minZ: minZ - pad, maxX: maxX + pad, maxZ: maxZ + pad };
    const R = new Raster(this.bounds.minX, this.bounds.minZ, this.bounds.maxX, this.bounds.maxZ, 0.5);
    const S = this.surfaces, SW = this.SW;
    // pass 1: sidewalks
    for (const r of S.sidewalkRects) R.fillOrientedRect(r.center, r.dir, r.halfLen, r.halfW, SURF.SIDEWALK);
    for (const c of S.curves) R.fillStroke(c.pts, c.hw + SW, SURF.SIDEWALK);
    for (const g of S.rings) R.fillAnnulus(g.c, 0, g.r1 + SW, SURF.SIDEWALK);
    // pass 2: roads
    for (const r of S.roadRects) R.fillOrientedRect(r.center, r.dir, r.halfLen, r.halfW, SURF.ROAD);
    for (const c of S.curves) R.fillStroke(c.pts, c.hw, SURF.ROAD);
    for (const g of S.rings) R.fillAnnulus(g.c, g.r0, g.r1, SURF.ROAD);
    for (const f of S.fillets) R.fillFillet(f.K, f.d1, f.d2, f.R, SURF.ROAD);
    // pass 3: raised medians and islands
    for (const m of this.medians) R.fillOrientedRect(m.center, m.dir, m.halfLen, m.halfW, SURF.ISLAND);
    for (const i of this.islands) R.fillAnnulus(i.c, 0, i.r, SURF.ISLAND);
    this.raster = R;
  }

  _buildIndex() {
    const cell = 12;
    this.indexCell = cell;
    this.index = new Map();
    const addTo = (k, p) => { let a = this.index.get(k); if (!a) { a = []; this.index.set(k, a); } if (!a.includes(p)) a.push(p); };
    for (const p of this.paths) {
      const pts = p.poly.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const x0 = Math.min(a.x, b.x) - 4, x1 = Math.max(a.x, b.x) + 4, z0 = Math.min(a.z, b.z) - 4, z1 = Math.max(a.z, b.z) + 4;
        for (let gx = Math.floor(x0 / cell); gx <= Math.floor(x1 / cell); gx++)
          for (let gz = Math.floor(z0 / cell); gz <= Math.floor(z1 / cell); gz++) addTo(gx + ',' + gz, p);
      }
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Queries
  surfaceAt(x, z) { return this.raster.get(x, z); }

  pathsNear(x, z) {
    const c = this.indexCell;
    return this.index.get(Math.floor(x / c) + ',' + Math.floor(z / c)) || [];
  }

  // Best matching path for a vehicle at (x,z) with heading yaw. Returns {path, s, lat, d, align}
  localize(x, z, yaw, prefer = null) {
    const cands = this.pathsNear(x, z);
    const fwd = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
    let best = null, nearest = null;
    for (const p of cands) {
      const pr = p.poly.project(x, z);
      const d = Math.sqrt(pr.d2);
      const dir = p.poly.dirs[pr.seg];
      const align = dot(dir, fwd);
      const cand = { path: p, s: pr.s, lat: pr.lat, d, align };
      if (!nearest || d < nearest.d) nearest = cand;
      let score = d + (align < 0.3 ? 6 : 0) + (1 - align) * 2;
      if (prefer && (p === prefer || prefer.next.includes(p))) score -= 0.8;
      if (!best || score < best.score) { best = cand; best.score = score; }
    }
    return { best, nearest };
  }

  nodeZoneAt(x, z) {
    for (const n of Object.values(this.nodes)) {
      const dx = x - n.x, dz = z - n.z;
      if (isBoxNode(n)) {
        if (Math.abs(dx) <= n.box.hx + 0.5 && Math.abs(dz) <= n.box.hz + 0.5) return n;
      } else if (n.type === 'roundabout' || n.type === 'culdesac') {
        if (dx * dx + dz * dz <= (n.Ro + 1.2) ** 2) return n;
      }
    }
    return null;
  }

  // For a road direction: lane index whose centre is closest to lateral position (signed offset to the right of travel from centreline)
  laneIndexFromOffset(road, offset) {
    if (road.oneway) return Math.floor(road.lanes / 2 - offset / this.LW);
    const k = (offset - road.median / 2) / this.LW; // 0 at median edge
    const fromCenter = Math.floor(k);
    return road.lanes - 1 - fromCenter; // may be out of range (<0 = hard shoulder side, >=lanes = median side)
  }

  spawnPose(spawn) {
    const road = this.roads[spawn.road];
    const lanes = spawn.dir === 'AB' ? road.lanesAB : road.lanesBA;
    const lane = lanes[Math.min(spawn.lane, lanes.length - 1)];
    const p = lane.poly.pointAt(spawn.s);
    return { x: p.x, z: p.z, yaw: dirToHeading(lane.dir), lane };
  }
}
