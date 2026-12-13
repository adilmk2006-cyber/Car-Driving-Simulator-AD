// UAE-style bilingual (Arabic / English) traffic signs drawn on canvases, plus Phase 1 placement.
// Sign faces are rendered with instancing: one InstancedMesh per sign type.
import * as THREE from 'three';
import { add, scale, rightOf, leftOf, dirToHeading } from '../core/math2d.js';

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const toArabicDigits = (s) => String(s).replace(/[0-9]/g, (d) => AR_DIGITS[+d]);
const RED = '#c8102e', BLUE = '#0b4ea2', GREEN = '#0a6b3d', BLACK = '#111', WHITE = '#fff';

// Sign catalogue: shape + painter. Used by the world, the HUD and (Phase 3) the sign quiz.
export const SIGN_TYPES = {};
function def(id, shape, meaning, painter, extra = {}) { SIGN_TYPES[id] = { id, shape, meaning, painter, ...extra }; }

function shapePath(ctx, shape, S) {
  const c = S / 2;
  ctx.beginPath();
  if (shape === 'circle') ctx.arc(c, c, c - 2, 0, Math.PI * 2);
  else if (shape === 'octagon') { for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; ctx.lineTo(c + (c - 2) * Math.cos(a), c + (c - 2) * Math.sin(a)); } ctx.closePath(); }
  else if (shape === 'triangle') { ctx.moveTo(c, 6); ctx.lineTo(S - 4, S - 18); ctx.lineTo(4, S - 18); ctx.closePath(); }
  else if (shape === 'triangle_down') { ctx.moveTo(4, 18); ctx.lineTo(S - 4, 18); ctx.lineTo(c, S - 6); ctx.closePath(); }
  else if (shape === 'square') { roundRect(ctx, 4, 4, S - 8, S - 8, 18); }
  else if (shape === 'rect') { roundRect(ctx, 4, S * 0.18, S - 8, S * 0.64, 14); }
  else if (shape === 'diamond') { ctx.moveTo(c, 4); ctx.lineTo(S - 4, c); ctx.lineTo(c, S - 4); ctx.lineTo(4, c); ctx.closePath(); }
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
function txt(ctx, s, x, y, size, color = BLACK, weight = 'bold', font = 'Arial') {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px ${font}, Tahoma, "Noto Sans Arabic", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
}
function arrow(ctx, x, y, len, ang, w = 22, color = WHITE) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.fillStyle = color;
  ctx.fillRect(-w / 2, -len / 2 + w, w, len - w);
  ctx.beginPath(); ctx.moveTo(0, -len / 2 - 6); ctx.lineTo(w * 1.3, -len / 2 + w * 1.4); ctx.lineTo(-w * 1.3, -len / 2 + w * 1.4); ctx.closePath(); ctx.fill();
  ctx.restore();
}
const prohib = (ctx, S, painter) => { // white disc, red ring, symbol, red slash
  const c = S / 2; ctx.fillStyle = WHITE; ctx.fill(); painter();
  ctx.lineWidth = S * 0.1; ctx.strokeStyle = RED; ctx.beginPath(); ctx.arc(c, c, c - S * 0.07, 0, 7); ctx.stroke();
};
const slash = (ctx, S) => { const c = S / 2; ctx.strokeStyle = RED; ctx.lineWidth = S * 0.08; ctx.beginPath(); ctx.moveTo(c - c * 0.62, c - c * 0.62); ctx.lineTo(c + c * 0.62, c + c * 0.62); ctx.stroke(); };
const warning = (ctx, S, painter) => {
  ctx.fillStyle = WHITE; ctx.fill(); ctx.lineWidth = S * 0.075; ctx.strokeStyle = RED; ctx.lineJoin = 'round'; ctx.stroke();
  painter();
};
const mandatory = (ctx, S, painter) => { ctx.fillStyle = BLUE; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = WHITE; ctx.stroke(); painter(); };

// ---- regulatory ----
for (const v of [20, 40, 60, 80, 100, 120, 140]) {
  def('speed_' + v, 'circle', `Maximum speed ${v} km/h`, (ctx, S) => prohib(ctx, S, () => {
    txt(ctx, String(v), S / 2, S * 0.43, v >= 100 ? S * 0.3 : S * 0.38);
    txt(ctx, toArabicDigits(v), S / 2, S * 0.72, S * 0.17);
  }), { speed: v });
}
def('stop', 'octagon', 'STOP: come to a complete stop at the line, then give way', (ctx, S) => {
  ctx.fillStyle = RED; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = WHITE; ctx.stroke();
  txt(ctx, 'قف', S / 2, S * 0.36, S * 0.24, WHITE); txt(ctx, 'STOP', S / 2, S * 0.64, S * 0.22, WHITE);
});
def('give_way', 'triangle_down', 'GIVE WAY to traffic on the main road / roundabout', (ctx, S) => {
  ctx.fillStyle = WHITE; ctx.fill(); ctx.lineWidth = S * 0.08; ctx.strokeStyle = RED; ctx.lineJoin = 'round'; ctx.stroke();
  txt(ctx, 'أفسح الطريق', S / 2, S * 0.33, S * 0.1); txt(ctx, 'GIVE WAY', S / 2, S * 0.45, S * 0.1);
});
def('no_entry', 'circle', 'No entry for all vehicles', (ctx, S) => { ctx.fillStyle = RED; ctx.fill(); ctx.fillStyle = WHITE; ctx.fillRect(S * 0.18, S * 0.42, S * 0.64, S * 0.16); });
def('no_uturn', 'circle', 'No U-turn', (ctx, S) => prohib(ctx, S, () => {
  ctx.strokeStyle = BLACK; ctx.lineWidth = S * 0.07; ctx.beginPath(); ctx.arc(S * 0.5, S * 0.45, S * 0.13, Math.PI, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(S * 0.63, S * 0.45); ctx.lineTo(S * 0.63, S * 0.72); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(S * 0.37, S * 0.45); ctx.lineTo(S * 0.37, S * 0.62); ctx.stroke();
  ctx.fillStyle = BLACK; ctx.beginPath(); ctx.moveTo(S * 0.37, S * 0.72); ctx.lineTo(S * 0.29, S * 0.6); ctx.lineTo(S * 0.45, S * 0.6); ctx.fill();
  slash(ctx, S);
}));
const turnSym = (ctx, S, side) => {
  ctx.strokeStyle = BLACK; ctx.lineWidth = S * 0.08;
  ctx.beginPath(); ctx.moveTo(S * 0.5, S * 0.75); ctx.lineTo(S * 0.5, S * 0.48); ctx.quadraticCurveTo(S * 0.5, S * 0.36, S * (0.5 + side * 0.12), S * 0.36); ctx.stroke();
  ctx.fillStyle = BLACK; ctx.beginPath(); ctx.moveTo(S * (0.5 + side * 0.26), S * 0.36); ctx.lineTo(S * (0.5 + side * 0.12), S * 0.26); ctx.lineTo(S * (0.5 + side * 0.12), S * 0.46); ctx.fill();
};
def('no_left', 'circle', 'No left turn', (ctx, S) => prohib(ctx, S, () => { turnSym(ctx, S, -1); slash(ctx, S); }));
def('no_right', 'circle', 'No right turn', (ctx, S) => prohib(ctx, S, () => { turnSym(ctx, S, 1); slash(ctx, S); }));
def('no_overtaking', 'circle', 'No overtaking', (ctx, S) => prohib(ctx, S, () => {
  ctx.fillStyle = RED; ctx.fillRect(S * 0.28, S * 0.38, S * 0.18, S * 0.26); ctx.fillStyle = BLACK; ctx.fillRect(S * 0.54, S * 0.38, S * 0.18, S * 0.26);
}));
def('no_parking', 'circle', 'No parking', (ctx, S) => { ctx.fillStyle = BLUE; ctx.fill(); ctx.lineWidth = S * 0.1; ctx.strokeStyle = RED; ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - S * 0.07, 0, 7); ctx.stroke(); slash(ctx, S); });
def('no_stopping', 'circle', 'No stopping (clearway)', (ctx, S) => { ctx.fillStyle = BLUE; ctx.fill(); ctx.lineWidth = S * 0.1; ctx.strokeStyle = RED; ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - S * 0.07, 0, 7); ctx.stroke(); slash(ctx, S); ctx.save(); ctx.translate(S, 0); ctx.scale(-1, 1); slash(ctx, S); ctx.restore(); });
def('keep_right', 'circle', 'Keep right of the island', (ctx, S) => mandatory(ctx, S, () => arrow(ctx, S / 2, S / 2, S * 0.55, Math.PI * 0.75, S * 0.1)));
def('keep_left', 'circle', 'Keep left of the island', (ctx, S) => mandatory(ctx, S, () => arrow(ctx, S / 2, S / 2, S * 0.55, -Math.PI * 0.75, S * 0.1)));
def('roundabout', 'circle', 'Roundabout: give way to traffic from the left, circulate anticlockwise', (ctx, S) => mandatory(ctx, S, () => {
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + i * (Math.PI * 2 / 3);
    ctx.strokeStyle = WHITE; ctx.lineWidth = S * 0.08; ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.24, a - 1.6, a, true); ctx.stroke();
    const hx = S / 2 + S * 0.24 * Math.cos(a - 1.75), hz = S / 2 + S * 0.24 * Math.sin(a - 1.75);
    ctx.fillStyle = WHITE; ctx.beginPath(); ctx.arc(hx, hz, S * 0.07, 0, 7); ctx.fill();
  }
}));
def('min_speed_60', 'circle', 'Minimum speed 60 km/h', (ctx, S) => mandatory(ctx, S, () => { txt(ctx, '60', S / 2, S * 0.45, S * 0.36, WHITE); txt(ctx, toArabicDigits(60), S / 2, S * 0.72, S * 0.15, WHITE); }));
def('end_restriction', 'circle', 'End of all restrictions', (ctx, S) => { ctx.fillStyle = WHITE; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#555'; ctx.stroke(); ctx.strokeStyle = '#333'; ctx.lineWidth = S * 0.04; for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(S * 0.2 + k * 8, S * 0.2 - k * 8); ctx.lineTo(S * 0.8 + k * 8, S * 0.8 - k * 8); ctx.stroke(); } });
def('trucks_right', 'rect', 'Heavy vehicles must use the right lane', (ctx, S) => { ctx.fillStyle = BLUE; ctx.fill(); txt(ctx, 'الشاحنات المسار الأيمن', S / 2, S * 0.38, S * 0.08, WHITE); txt(ctx, 'TRUCKS RIGHT LANE', S / 2, S * 0.6, S * 0.09, WHITE); });
def('one_way', 'rect', 'One-way street', (ctx, S) => { ctx.fillStyle = BLUE; ctx.fill(); arrow(ctx, S / 2, S / 2, S * 0.7, Math.PI / 2, S * 0.1); txt(ctx, 'ONE WAY', S * 0.5, S * 0.3, S * 0.07, WHITE); });

// ---- warning ----
const warn = (id, meaning, ar, en, sym) => def(id, 'triangle', meaning, (ctx, S) => warning(ctx, S, () => { sym && sym(ctx, S); }), { ar, en });
warn('w_roundabout', 'Roundabout ahead: slow down, choose your lane, give way to traffic from the left', 'دوار', 'Roundabout', (ctx, S) => {
  ctx.strokeStyle = BLACK; ctx.lineWidth = S * 0.05;
  for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * 2.094; ctx.beginPath(); ctx.arc(S / 2, S * 0.56, S * 0.14, a - 1.5, a, true); ctx.stroke(); }
});
warn('w_signals', 'Traffic signals ahead', 'إشارات ضوئية', 'Signals', (ctx, S) => {
  ctx.fillStyle = BLACK; roundRect(ctx, S * 0.43, S * 0.32, S * 0.14, S * 0.42, 6); ctx.fill();
  [[RED, 0.39], ['#f5a300', 0.53], ['#1fae4b', 0.67]].forEach(([c, y]) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(S / 2, S * y, S * 0.045, 0, 7); ctx.fill(); });
});
warn('w_pedestrian', 'Pedestrian crossing ahead', 'عبور مشاة', 'Pedestrians', (ctx, S) => personSym(ctx, S * 0.5, S * 0.55, S * 0.3));
warn('w_school', 'School zone: children crossing', 'مدرسة', 'School', (ctx, S) => { personSym(ctx, S * 0.42, S * 0.58, S * 0.3); personSym(ctx, S * 0.6, S * 0.62, S * 0.22); });
warn('w_bump', 'Speed bump ahead', 'مطب', 'Bump', (ctx, S) => { ctx.fillStyle = BLACK; ctx.beginPath(); ctx.moveTo(S * 0.25, S * 0.68); ctx.quadraticCurveTo(S * 0.5, S * 0.4, S * 0.75, S * 0.68); ctx.fill(); });
warn('w_camel', 'Camels may cross: slow down', 'جمال', 'Camels', (ctx, S) => { txt(ctx, '🐪', S / 2, S * 0.58, S * 0.32, BLACK, 'normal'); });
warn('w_sand', 'Sand may drift onto the road', 'رمال', 'Sand', (ctx, S) => { ctx.fillStyle = '#b07a2a'; ctx.beginPath(); ctx.moveTo(S * 0.22, S * 0.72); ctx.quadraticCurveTo(S * 0.4, S * 0.45, S * 0.55, S * 0.6); ctx.quadraticCurveTo(S * 0.68, S * 0.5, S * 0.8, S * 0.72); ctx.fill(); });
warn('w_roadworks', 'Road works ahead', 'أعمال طرق', 'Road works', (ctx, S) => { personSym(ctx, S * 0.45, S * 0.56, S * 0.28); ctx.fillStyle = BLACK; ctx.fillRect(S * 0.55, S * 0.62, S * 0.16, S * 0.06); });
warn('w_merge', 'Traffic merging from the right', 'اندماج', 'Merge', (ctx, S) => { ctx.fillStyle = BLACK; ctx.fillRect(S * 0.45, S * 0.36, S * 0.08, S * 0.4); ctx.save(); ctx.translate(S * 0.6, S * 0.62); ctx.rotate(-0.6); ctx.fillRect(-S * 0.03, -S * 0.12, S * 0.06, S * 0.2); ctx.restore(); });
warn('w_lane_ends', 'Lane ends: merge in turn', 'نهاية المسار', 'Lane ends', (ctx, S) => { ctx.fillStyle = BLACK; ctx.fillRect(S * 0.36, S * 0.36, S * 0.07, S * 0.4); ctx.beginPath(); ctx.moveTo(S * 0.58, S * 0.76); ctx.lineTo(S * 0.66, S * 0.76); ctx.lineTo(S * 0.52, S * 0.4); ctx.lineTo(S * 0.5, S * 0.4); ctx.fill(); });
warn('w_slippery', 'Slippery road', 'طريق زلق', 'Slippery', (ctx, S) => { ctx.strokeStyle = BLACK; ctx.lineWidth = S * 0.035; ctx.beginPath(); ctx.moveTo(S * 0.4, S * 0.75); ctx.bezierCurveTo(S * 0.2, S * 0.6, S * 0.7, S * 0.55, S * 0.55, S * 0.38); ctx.stroke(); });
warn('w_rocks', 'Falling rocks', 'تساقط صخور', 'Rocks', (ctx, S) => { ctx.fillStyle = BLACK; [[0.42, 0.5, 0.06], [0.56, 0.62, 0.05], [0.47, 0.7, 0.04]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(S * x, S * y, S * r, 0, 7); ctx.fill(); }); });
warn('w_bend_right', 'Sharp bend to the right', 'منعطف', 'Bend', (ctx, S) => { ctx.strokeStyle = BLACK; ctx.lineWidth = S * 0.06; ctx.beginPath(); ctx.moveTo(S * 0.45, S * 0.76); ctx.lineTo(S * 0.45, S * 0.52); ctx.quadraticCurveTo(S * 0.45, S * 0.42, S * 0.6, S * 0.42); ctx.stroke(); });
warn('w_bend_left', 'Sharp bend to the left', 'منعطف', 'Bend', (ctx, S) => { ctx.strokeStyle = BLACK; ctx.lineWidth = S * 0.06; ctx.beginPath(); ctx.moveTo(S * 0.55, S * 0.76); ctx.lineTo(S * 0.55, S * 0.52); ctx.quadraticCurveTo(S * 0.55, S * 0.42, S * 0.4, S * 0.42); ctx.stroke(); });

// ---- informational ----
def('i_pedestrian', 'square', 'Pedestrian crossing here: give way to pedestrians', (ctx, S) => {
  ctx.fillStyle = BLUE; ctx.fill(); ctx.fillStyle = WHITE; ctx.beginPath(); ctx.moveTo(S * 0.5, S * 0.12); ctx.lineTo(S * 0.88, S * 0.82); ctx.lineTo(S * 0.12, S * 0.82); ctx.closePath(); ctx.fill();
  ctx.fillStyle = BLACK; for (let i = 0; i < 4; i++) ctx.fillRect(S * (0.28 + i * 0.12), S * 0.72, S * 0.07, S * 0.07);
  personSym(ctx, S * 0.5, S * 0.52, S * 0.3);
});
def('i_uturn_ahead', 'square', 'U-turn ahead', (ctx, S) => { ctx.fillStyle = BLUE; ctx.fill(); ctx.strokeStyle = WHITE; ctx.lineWidth = S * 0.08; ctx.beginPath(); ctx.arc(S * 0.5, S * 0.42, S * 0.16, Math.PI, 0); ctx.stroke(); ctx.beginPath(); ctx.moveTo(S * 0.66, S * 0.42); ctx.lineTo(S * 0.66, S * 0.8); ctx.stroke(); ctx.fillStyle = WHITE; ctx.beginPath(); ctx.moveTo(S * 0.34, S * 0.72); ctx.lineTo(S * 0.24, S * 0.56); ctx.lineTo(S * 0.44, S * 0.56); ctx.fill(); ctx.fillRect(S * 0.3, S * 0.42, S * 0.08, S * 0.16); });
def('i_toll', 'square', 'Darb toll gantry ahead', (ctx, S) => { ctx.fillStyle = BLUE; ctx.fill(); txt(ctx, 'درب', S / 2, S * 0.38, S * 0.2, WHITE); txt(ctx, 'DARB TOLL', S / 2, S * 0.66, S * 0.12, WHITE); });
def('i_layby', 'square', 'Emergency lay-by', (ctx, S) => { ctx.fillStyle = BLUE; ctx.fill(); txt(ctx, 'SOS', S / 2, S * 0.5, S * 0.3, WHITE); });

function personSym(ctx, x, y, h) {
  ctx.fillStyle = BLACK;
  ctx.beginPath(); ctx.arc(x, y - h * 0.42, h * 0.1, 0, 7); ctx.fill();
  ctx.lineWidth = h * 0.11; ctx.strokeStyle = BLACK; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y - h * 0.3); ctx.lineTo(x, y + h * 0.05); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y + h * 0.05); ctx.lineTo(x - h * 0.16, y + h * 0.36); ctx.moveTo(x, y + h * 0.05); ctx.lineTo(x + h * 0.18, y + h * 0.34); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - h * 0.17, y - h * 0.08); ctx.lineTo(x, y - h * 0.24); ctx.lineTo(x + h * 0.17, y - h * 0.05); ctx.stroke();
  ctx.lineCap = 'butt';
}

const texCache = new Map();
export function signCanvas(type, S = 256) {
  const t = SIGN_TYPES[type];
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  shapePath(ctx, t.shape, S);
  ctx.save(); t.painter(ctx, S); ctx.restore();
  // bilingual caption under warning triangles
  if (t.shape === 'triangle' && t.en) {
    ctx.fillStyle = WHITE; roundRect(ctx, S * 0.12, S * 0.84, S * 0.76, S * 0.15, 8); ctx.fill();
    txt(ctx, `${t.ar} · ${t.en}`, S / 2, S * 0.915, S * 0.065);
  }
  return c;
}
function signTextures(type) {
  if (texCache.has(type)) return texCache.get(type);
  const S = 256;
  const front = signCanvas(type, S);
  const back = document.createElement('canvas'); back.width = S; back.height = S;
  const b = back.getContext('2d'); shapePath(b, SIGN_TYPES[type].shape, S); b.fillStyle = '#9aa0a6'; b.fill();
  if (SIGN_TYPES[type].shape === 'triangle' && SIGN_TYPES[type].en) { roundRect(b, S * 0.12, S * 0.84, S * 0.76, S * 0.15, 8); b.fill(); }
  const mk = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const r = { front: mk(front), back: mk(back) };
  texCache.set(type, r);
  return r;
}

// Street name plate: separate texture per name (bilingual)
function nameTexture(name) {
  const key = 'name:' + name.en;
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const ctx = c.getContext('2d');
  ctx.fillStyle = BLUE; ctx.fillRect(0, 0, 512, 128); ctx.strokeStyle = WHITE; ctx.lineWidth = 6; ctx.strokeRect(6, 6, 500, 116);
  txt(ctx, name.ar, 256, 42, 40, WHITE); txt(ctx, name.en, 256, 92, 34, WHITE);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t); return t;
}

// ---------------------------------------------------------------------------------------------
// Placement for the Phase 1 map. Each placement: {type, x, z, yaw, size, h, travelDir}
export function planSigns(net) {
  const out = [];
  const LW = net.LW;
  // position at the right-hand verge of a lane group
  const verge = (lane, s, extra = 1.4) => {
    const p = lane.poly.pointAt(s);
    const lane0 = lane.siblings[0];
    const off = lane0.offset - lane.offset + LW / 2 + extra; // from this lane's centre to the verge
    return add(p, scale(rightOf(lane.dir), off));
  };
  const median = (lane, s, extra = 0) => {
    const p = lane.poly.pointAt(s);
    const off = lane.offset - lane.road.median / 2 + extra;
    return add(p, scale(leftOf(lane.dir), off + 0.0));
  };
  const put = (type, pos, dir, size = 0.9, h = 2.2) => out.push({ type, x: pos.x, z: pos.z, yaw: dirToHeading(dir), size, h, dir });

  for (const road of Object.values(net.roads)) {
    for (const lanes of [road.lanesAB, road.lanesBA]) {
      if (!lanes.length) continue;
      const l0 = lanes[0], L = l0.poly.length;
      // speed limit after each junction
      if (L > 40) {
        put('speed_' + road.limit, verge(l0, Math.min(10, L * 0.2)), l0.dir, 0.9);
        if (road.median >= 4) put('speed_' + road.limit, median(lanes[lanes.length - 1], Math.min(10, L * 0.2)), l0.dir, 0.8);
      }
      const to = l0.to;
      if (to.type === 'signal' && L > 90) put('w_signals', verge(l0, L - 70), l0.dir, 1.1);
      if (to.type === 'roundabout' && L > 80) put('w_roundabout', verge(l0, L - 60), l0.dir, 1.1);
      // crossings ahead warning (zebras on roads)
      for (const c of l0.crossings) if (c.crossing.type === 'zebra' && !c.crossing.node && c.s > 45) put('w_pedestrian', verge(l0, c.s - 40), l0.dir, 1.0);
    }
    // blue pedestrian crossing signs at each zebra (both sides, both directions)
    for (const cr of road.crossingsList) {
      if (cr.type !== 'zebra') continue;
      const r = rightOf(cr.roadDir);
      put('i_pedestrian', add(add(cr.center, scale(r, cr.halfRoad + 1.0)), scale(cr.roadDir, -2.6)), cr.roadDir, 0.75);
      put('i_pedestrian', add(add(cr.center, scale(r, -cr.halfRoad - 1.0)), scale(cr.roadDir, 2.6)), scale(cr.roadDir, -1), 0.75);
    }
  }
  for (const node of Object.values(net.nodes)) {
    for (const arm of node.armList) {
      const ins = arm.inLanes || []; if (!ins.length) continue;
      const l0 = ins[0], L = l0.poly.length, road = arm.road;
      if (node.type === 'tjunction' && arm.name === node.minorArm) {
        put(node.control === 'stop' ? 'stop' : 'give_way', verge(l0, L - 0.5, 2.2), l0.dir, 0.95);
      }
      if (node.type === 'roundabout') {
        put('give_way', verge(l0, L, 1.6), l0.dir, 0.95);
        // roundabout mandatory sign + keep-right on the splitter island
        if (road.median >= 1.5) {
          const nose = add(node.p, scale(arm.dir, node.Ro + 4));
          put('roundabout', add(nose, scale(arm.dir, 0.0)), l0.dir, 0.8, 2.6);
          put('keep_right', add(nose, scale(arm.dir, 0.0)), l0.dir, 0.7, 1.3);
        } else {
          put('roundabout', verge(l0, L - 8, 1.6), l0.dir, 0.8);
        }
      }
      if (node.type === 'signal' && road.median >= 1.5) {
        const nose = add(node.p, scale(arm.dir, arm.boxEdge + node.filletR + 5.2));
        put('keep_right', nose, l0.dir, 0.7, 1.3);
      }
    }
  }
  return out;
}

export function planStreetNames(net) {
  const out = [];
  for (const node of Object.values(net.nodes)) {
    if (node.type !== 'signal' && node.type !== 'tjunction' && node.type !== 'roundabout') continue;
    for (const arm of node.armList) {
      const ins = arm.inLanes || []; if (!ins.length) continue;
      // name of the road you are turning into is shown on the far side; here: name of this arm road at its corner
      const l0 = ins[0];
      const p = add(l0.poly.pointAt(l0.poly.length), scale(rightOf(l0.dir), 3.8));
      out.push({ name: arm.road.name, x: p.x, z: p.z, yaw: dirToHeading(l0.dir) + Math.PI / 2 });
    }
  }
  return out;
}

export function buildSigns(net) {
  const group = new THREE.Group(); group.name = 'signs';
  const plan = planSigns(net);
  const byType = new Map();
  for (const s of plan) { if (!byType.has(s.type)) byType.set(s.type, []); byType.get(s.type).push(s); }
  const plane = new THREE.PlaneGeometry(1, 1);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
  for (const [type, list] of byType) {
    const tex = signTextures(type);
    const fm = new THREE.MeshLambertMaterial({ map: tex.front, alphaTest: 0.5, side: THREE.FrontSide });
    const bm = new THREE.MeshLambertMaterial({ map: tex.back, alphaTest: 0.5, side: THREE.FrontSide });
    const front = new THREE.InstancedMesh(plane, fm, list.length), back = new THREE.InstancedMesh(plane, bm, list.length);
    list.forEach((s, i) => {
      e.set(0, s.yaw, 0); q.setFromEuler(e);
      pos.set(s.x, s.h, s.z); scl.set(s.size, s.size, 1);
      m4.compose(pos, q, scl); front.setMatrixAt(i, m4);
      e.set(0, s.yaw + Math.PI, 0); q.setFromEuler(e);
      const d = { x: Math.sin(s.yaw), z: Math.cos(s.yaw) };
      pos.set(s.x - d.x * 0.02, s.h, s.z - d.z * 0.02);
      m4.compose(pos, q, scl); back.setMatrixAt(i, m4);
    });
    front.name = 'sign:' + type;
    group.add(front, back);
  }
  // poles (instanced)
  const poleGeo = new THREE.CylinderGeometry(0.04, 0.04, 1, 6); poleGeo.translate(0, 0.5, 0);
  const poles = new THREE.InstancedMesh(poleGeo, new THREE.MeshLambertMaterial({ color: 0x8a8f94 }), plan.length);
  plan.forEach((s, i) => {
    const d = { x: Math.sin(s.yaw), z: Math.cos(s.yaw) };
    m4.compose(pos.set(s.x - d.x * 0.05, 0, s.z - d.z * 0.05), q.identity(), scl.set(1, s.h + s.size * 0.1, 1));
    poles.setMatrixAt(i, m4);
  });
  group.add(poles);
  // street-name plates
  for (const n of planStreetNames(net)) {
    const mat = new THREE.MeshLambertMaterial({ map: nameTexture(n.name), side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.45), mat);
    m.position.set(n.x, 2.9, n.z); m.rotation.y = n.yaw;
    group.add(m);
    const p = new THREE.Mesh(poleGeo, poles.material); p.position.set(n.x, 0, n.z); p.scale.set(1, 3.1, 1); group.add(p);
  }
  group.userData.plan = plan;
  return group;
}
