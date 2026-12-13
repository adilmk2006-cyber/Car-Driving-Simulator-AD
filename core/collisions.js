// 2D collision tests (separating axis theorem) between the player's car, AI cars, pedestrians and scenery.
export function obb(x, z, yaw, hl, hw) {
  return { x, z, f: { x: -Math.sin(yaw), z: -Math.cos(yaw) }, r: { x: Math.cos(yaw), z: -Math.sin(yaw) }, hl, hw };
}
export function aabbAsObb(b) {
  return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, f: { x: 0, z: -1 }, r: { x: 1, z: 0 }, hl: (b.z1 - b.z0) / 2, hw: (b.x1 - b.x0) / 2 };
}
const rad = (o, n) => o.hl * Math.abs(o.f.x * n.x + o.f.z * n.z) + o.hw * Math.abs(o.r.x * n.x + o.r.z * n.z);

// Minimum translation vector that pushes A out of B, or null
export function obbOverlap(A, B) {
  const dx = B.x - A.x, dz = B.z - A.z;
  let best = null;
  for (const n of [A.f, A.r, B.f, B.r]) {
    const d = dx * n.x + dz * n.z;
    const o = rad(A, n) + rad(B, n) - Math.abs(d);
    if (o <= 0) return null;
    if (!best || o < best.depth) best = { depth: o, x: n.x * (d > 0 ? -1 : 1), z: n.z * (d > 0 ? -1 : 1) };
  }
  return best;
}

// Circle (centre c, radius r) vs OBB A: MTV pushing A out of the circle, or null
export function obbCircle(A, c, r) {
  const dx = c.x - A.x, dz = c.z - A.z;
  const lf = dx * A.f.x + dz * A.f.z, lr = dx * A.r.x + dz * A.r.z;
  const cf = Math.max(-A.hl, Math.min(A.hl, lf)), cr = Math.max(-A.hw, Math.min(A.hw, lr));
  const px = A.x + A.f.x * cf + A.r.x * cr, pz = A.z + A.f.z * cf + A.r.z * cr;
  let nx = px - c.x, nz = pz - c.z;
  const d = Math.hypot(nx, nz);
  if (d >= r) return null;
  if (d > 1e-4) return { depth: r - d, x: nx / d, z: nz / d };
  // centre inside the box: push out along the shallowest axis
  const of = A.hl - Math.abs(lf), orr = A.hw - Math.abs(lr);
  if (of < orr) { const s = lf > 0 ? -1 : 1; return { depth: of + r, x: A.f.x * s, z: A.f.z * s }; }
  const s = lr > 0 ? -1 : 1; return { depth: orr + r, x: A.r.x * s, z: A.r.z * s };
}
