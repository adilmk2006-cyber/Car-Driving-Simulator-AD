// Renders the road network into a 2D canvas once (2 px per metre). Used by the mini-map and the replay view.
import { SURF } from '../world/roadNetwork.js';
import { rightOf, add, scale } from '../core/math2d.js';

const COLORS = { [SURF.NONE]: [196, 178, 138], [SURF.SIDEWALK]: [160, 160, 158], [SURF.ROAD]: [58, 61, 67], [SURF.ISLAND]: [92, 136, 74] };

export function buildMapImage(net, scenery) {
  const R = net.raster;
  const W = R.w, H = R.h, cell = R.cell;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const c = COLORS[R.data[j * W + i]] || COLORS[0];
      const k = (j * W + i) * 4;
      img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tx = (x) => (x - R.minX) / cell, tz = (z) => (z - R.minZ) / cell;
  ctx.lineCap = 'butt';
  // buildings / car park
  if (scenery) {
    ctx.fillStyle = 'rgb(118,104,88)';
    for (const b of scenery.colliders.boxes) ctx.fillRect(tx(b.x0), tz(b.z0), (b.x1 - b.x0) / cell, (b.z1 - b.z0) / cell);
    if (scenery.carPark) { const c = scenery.carPark; ctx.fillStyle = 'rgb(80,82,86)'; ctx.fillRect(tx(c.x0), tz(c.z0), (c.x1 - c.x0) / cell, (c.z1 - c.z0) / cell); }
    for (const d of scenery.driveways || []) { ctx.fillStyle = 'rgb(70,72,76)'; ctx.fillRect(tx(d.x0), tz(d.z0), (d.x1 - d.x0) / cell, (d.z1 - d.z0) / cell); }
  }
  const line = (a, b, color, w, dash = null) => {
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.setLineDash(dash || []);
    ctx.beginPath(); ctx.moveTo(tx(a.x), tz(a.z)); ctx.lineTo(tx(b.x), tz(b.z)); ctx.stroke();
  };
  // lane dividers and centre lines
  for (const road of Object.values(net.roads)) {
    for (const lanes of [road.lanesAB, road.lanesBA]) {
      for (let i = 0; i < lanes.length - 1; i++) {
        const l = lanes[i];
        const r = rightOf(l.dir);
        const off = -net.LW / 2; // boundary between lane i and i+1 (to the left of lane i)
        const a = add(l.poly.pts[0], scale(r, off)), b = add(l.poly.pts[l.poly.pts.length - 1], scale(r, off));
        line(a, b, 'rgba(255,255,255,0.75)', 1, [6, 8]);
      }
    }
    if (road.oneway) {
      // one-way street: arrows showing the direction of travel
      const d = road.dir, r = rightOf(d);
      for (let s = 25; s < road.length - 20; s += 30) {
        const p = add(road.A.p, scale(d, s));
        const tip = add(p, scale(d, 4)), b1 = add(add(p, scale(d, -1)), scale(r, 2)), b2 = add(add(p, scale(d, -1)), scale(r, -2));
        ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath();
        ctx.moveTo(tx(tip.x), tz(tip.z)); ctx.lineTo(tx(b1.x), tz(b1.z)); ctx.lineTo(tx(b2.x), tz(b2.z)); ctx.closePath(); ctx.fill();
      }
    } else if (road.median === 0 && road.lanesAB.length) {
      const l = road.lanesAB[0];
      const r = rightOf(l.dir);
      const off = -road.lanesAB.length * net.LW + net.LW / 2;
      line(add(l.poly.pts[0], scale(r, off)), add(l.poly.pts[l.poly.pts.length - 1], scale(r, off)), 'rgba(255,255,255,0.8)', 1, [6, 8]);
    }
  }
  ctx.setLineDash([]);
  // stop lines
  for (const sl of net.stopLines) {
    ctx.strokeStyle = sl.type === 'roundabout' || sl.type === 'giveway' ? 'rgba(255,255,255,0.9)' : '#fff';
    ctx.lineWidth = sl.type === 'roundabout' || sl.type === 'giveway' ? 1.2 : 2;
    ctx.setLineDash(sl.type === 'roundabout' || sl.type === 'giveway' ? [2, 2] : []);
    ctx.beginPath(); sl.pts.forEach((p, i) => (i ? ctx.lineTo(tx(p.x), tz(p.z)) : ctx.moveTo(tx(p.x), tz(p.z)))); ctx.stroke();
  }
  ctx.setLineDash([]);
  // crossings
  for (const cr of net.crossings) {
    const r = rightOf(cr.roadDir);
    const n = Math.floor((cr.halfRoad * 2) / 1.2);
    for (let k = 0; k < n; k++) {
      const lat = -cr.halfRoad + 0.6 + k * 1.2;
      const c = add(cr.center, scale(r, lat));
      line(add(c, scale(cr.roadDir, -cr.width / 2)), add(c, scale(cr.roadDir, cr.width / 2)), cr.type === 'zebra' ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.6)', 1.1);
    }
  }
  // speed humps
  for (const h of net.humps || []) {
    const r = rightOf(h.dir);
    line(add(h.center, scale(r, -h.halfW)), add(h.center, scale(r, h.halfW)), 'rgba(255,200,0,0.95)', 2.2);
  }
  // yellow box
  for (const n of Object.values(net.nodes)) {
    if (!n.yellowBox) continue;
    ctx.strokeStyle = 'rgba(255,210,0,0.75)'; ctx.lineWidth = 1;
    ctx.strokeRect(tx(n.x - n.box.hx), tz(n.z - n.box.hz), (2 * n.box.hx) / cell, (2 * n.box.hz) / cell);
  }
  return { canvas: cv, x0: R.minX, z0: R.minZ, cell };
}

// Draw a portion of the map image: world -> screen with the current ctx transform in metres.
export function drawMap(ctx, map) {
  ctx.save();
  ctx.translate(map.x0, map.z0);
  ctx.scale(map.cell, map.cell);
  ctx.drawImage(map.canvas, 0, 0);
  ctx.restore();
}

export const SIG_COLORS = { red: '#ff3b30', amber: '#ffb000', green: '#2bd95a' };

// Signal lamp positions (stop-line midpoints) for drawing on 2D maps
export function signalMarkers(net) {
  return net.stopLines.filter((s) => s.type === 'signal').map((s) => {
    const a = s.pts[0], b = s.pts[s.pts.length - 1];
    return { node: s.node.id, arm: s.arm.name, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  });
}
