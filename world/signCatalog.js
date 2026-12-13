// Road-sign catalogue following the EDC Light Vehicle Handbook v1.3 appendix "Road traffic signs"
// (book numbers 1-54 warning, 100-140 prohibitive, 200-222 mandatory, 300-342 information,
// 400-410 supplementary, 500-517 temporary). Each sign is drawn on a canvas, so the same artwork is used
// in the 3D world, in the Learn library, in the sign quiz and in feedback messages.
// Meanings are paraphrased from the handbook; 'book' is the handbook's sign number.

export const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const toArabicDigits = (s) => String(s).replace(/[0-9]/g, (d) => AR_DIGITS[+d]);

const RED = '#cf1f2e', BLUE = '#0b5cad', GREEN = '#0a6e3f', BLACK = '#141414', WHITE = '#ffffff';
const ORANGE = '#f4961e', YELLOW = '#ffd200', BROWN = '#7b4b22', NAVY = '#1d2a6b', GREY = '#8a8f96';

export const SIGN_GROUPS = [
  { id: 'warning', name: 'Warning signs', ar: 'إشارات التحذير', range: '1-54',
    about: 'Red triangle pointing up, black symbol on white (sometimes yellow). They warn of a hazard ahead and are normally placed 150-250 m before it (closer inside the city).' },
  { id: 'prohibitive', name: 'Prohibitive signs', ar: 'إشارات المنع', range: '100-140',
    about: 'Round with a red border. They forbid or restrict something from the sign until the next crossroads, unless the sign says otherwise. Failure to obey a prohibitive sign is an offence punishable by law.' },
  { id: 'mandatory', name: 'Mandatory signs', ar: 'الإشارات الإلزامية', range: '200-222',
    about: 'Round, blue with a white border. They give a positive instruction: what you must do or where you must go. An instruction for one vehicle type or manoeuvre is at the same time a ban on all others.' },
  { id: 'information', name: 'Information signs', ar: 'الإشارات الإرشادية', range: '300-342',
    about: 'Various shapes and colours (mostly blue rectangles). They help you find your way and tell you about the road, services and places.' },
  { id: 'supplementary', name: 'Supplementary plates', ar: 'اللوحات الإضافية', range: '400-410',
    about: 'Only found together with another sign, usually in the same colour. They give a distance, a length, a time or the vehicles the main sign applies to.' },
  { id: 'temporary', name: 'Temporary (road works) signs', ar: 'إشارات مؤقتة', range: '500-517',
    about: 'Orange background, used at road works. Temporary signs and orange/yellow markings take precedence over the normal ones.' }
];

export const SIGN_TYPES = {};
export const SIGN_LIST = [];
function def(id, group, book, shape, name, meaning, painter, extra = {}) {
  const s = { id, group, book, shape, name, meaning, painter, ...extra };
  SIGN_TYPES[id] = s; SIGN_LIST.push(s);
  return s;
}

// ---------------------------------------------------------------------------------------- drawing helpers
// All painters draw in a 100 x 100 unit box.
function shapePath(ctx, shape) {
  ctx.beginPath();
  if (shape === 'circle') ctx.arc(50, 50, 48, 0, Math.PI * 2);
  else if (shape === 'octagon') { for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; ctx.lineTo(50 + 48 * Math.cos(a), 50 + 48 * Math.sin(a)); } ctx.closePath(); }
  else if (shape === 'triangle') { ctx.moveTo(50, 5); ctx.lineTo(97, 88); ctx.lineTo(3, 88); ctx.closePath(); }
  else if (shape === 'triangle_down') { ctx.moveTo(3, 12); ctx.lineTo(97, 12); ctx.lineTo(50, 95); ctx.closePath(); }
  else if (shape === 'square') rr(ctx, 4, 4, 92, 92, 9);
  else if (shape === 'rect') rr(ctx, 16, 3, 68, 94, 7);
  else if (shape === 'wide') rr(ctx, 2, 22, 96, 56, 7);
  else if (shape === 'diamond') { ctx.moveTo(50, 2); ctx.lineTo(98, 50); ctx.lineTo(50, 98); ctx.lineTo(2, 50); ctx.closePath(); }
}
function rr(ctx, x, y, w, h, r) {
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
function txt(ctx, s, x, y, size, color = BLACK, weight = 'bold') {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px Arial, Tahoma, "Noto Sans Arabic", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
}
function poly(ctx, pts, color = BLACK) { ctx.fillStyle = color; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill(); }
function stroke(ctx, pts, w = 6, color = BLACK, cap = 'butt') {
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = cap; ctx.lineJoin = 'round';
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); ctx.lineCap = 'butt';
}
function disc(ctx, x, y, r, color = BLACK) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
function rect(ctx, x, y, w, h, color = BLACK) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }
// straight arrow from (x,y) along angle a (0 = up), total length len
function arrow(ctx, x, y, len, a, w = 8, color = WHITE, head = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = color;
  const hh = w * 1.7 * head, hw = w * 1.45 * head;
  ctx.fillRect(-w / 2, -len / 2 + hh - 0.5, w, len - hh + 0.5);
  ctx.beginPath(); ctx.moveTo(0, -len / 2); ctx.lineTo(hw, -len / 2 + hh); ctx.lineTo(-hw, -len / 2 + hh); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function arrowHead(ctx, x, y, a, size = 9, color = WHITE) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(0, -size); ctx.lineTo(size * 0.95, size * 0.55); ctx.lineTo(-size * 0.95, size * 0.55); ctx.closePath(); ctx.fill(); ctx.restore();
}
// bent arrow: up from the bottom then turning towards side (-1 left, +1 right)
function bentArrow(ctx, side, color = WHITE, w = 9, x0 = 50, yb = 80, yt = 38, reach = 24) {
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(x0, yb); ctx.lineTo(x0, yt + 10); ctx.quadraticCurveTo(x0, yt, x0 + side * 10, yt); ctx.lineTo(x0 + side * (reach - 6), yt); ctx.stroke();
  arrowHead(ctx, x0 + side * reach, yt, side * Math.PI / 2, w * 1.25, color);
}

// ---- background painters ----
const P = {
  warn(ctx, sym, bg = WHITE) { shapePath(ctx, 'triangle'); ctx.fillStyle = bg; ctx.fill(); ctx.save(); shapePath(ctx, 'triangle'); ctx.clip(); sym && sym(); ctx.restore(); shapePath(ctx, 'triangle'); ctx.lineWidth = 8.5; ctx.strokeStyle = RED; ctx.lineJoin = 'round'; ctx.stroke(); },
  prohib(ctx, sym, bg = WHITE) { shapePath(ctx, 'circle'); ctx.fillStyle = bg; ctx.fill(); ctx.save(); sym && sym(); ctx.restore(); ctx.lineWidth = 10; ctx.strokeStyle = RED; ctx.beginPath(); ctx.arc(50, 50, 43, 0, Math.PI * 2); ctx.stroke(); },
  slash(ctx, color = RED, w = 8) { stroke(ctx, [[20, 20], [80, 80]], w, color); },
  mand(ctx, sym) { shapePath(ctx, 'circle'); ctx.fillStyle = BLUE; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = WHITE; ctx.beginPath(); ctx.arc(50, 50, 46, 0, Math.PI * 2); ctx.stroke(); ctx.save(); sym && sym(); ctx.restore(); },
  blueRect(ctx, sym, shape = 'rect', color = BLUE) { shapePath(ctx, shape); ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = WHITE; ctx.save(); shapePath(ctx, shape); ctx.clip(); ctx.restore(); ctx.save(); sym && sym(); ctx.restore(); },
  orangeDiamond(ctx, sym) { shapePath(ctx, 'diamond'); ctx.fillStyle = ORANGE; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = BLACK; ctx.stroke(); ctx.save(); sym && sym(); ctx.restore(); },
  orangeRect(ctx, sym) { shapePath(ctx, 'wide'); ctx.fillStyle = ORANGE; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = BLACK; ctx.stroke(); ctx.save(); sym && sym(); ctx.restore(); },
  plate(ctx, sym) { shapePath(ctx, 'wide'); ctx.fillStyle = WHITE; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = RED; ctx.stroke(); ctx.save(); sym && sym(); ctx.restore(); }
};

// ---- pictograms (unit space, roughly centred on (x,y), size s ~ width) ----
const pic = {
  person(ctx, x, y, h, color = BLACK, walking = true) {
    disc(ctx, x + h * 0.03, y - h * 0.4, h * 0.1, color);
    stroke(ctx, [[x, y - h * 0.27], [x - h * 0.03, y + h * 0.05]], h * 0.12, color, 'round');
    if (walking) {
      stroke(ctx, [[x - h * 0.03, y + h * 0.05], [x - h * 0.18, y + h * 0.27], [x - h * 0.24, y + h * 0.45]], h * 0.1, color, 'round');
      stroke(ctx, [[x - h * 0.03, y + h * 0.05], [x + h * 0.12, y + h * 0.25], [x + h * 0.2, y + h * 0.45]], h * 0.1, color, 'round');
      stroke(ctx, [[x, y - h * 0.22], [x - h * 0.15, y - h * 0.05], [x - h * 0.2, y + h * 0.08]], h * 0.08, color, 'round');
      stroke(ctx, [[x, y - h * 0.22], [x + h * 0.14, y - h * 0.08], [x + h * 0.2, y + h * 0.05]], h * 0.08, color, 'round');
    } else {
      stroke(ctx, [[x - h * 0.03, y + h * 0.05], [x - h * 0.08, y + h * 0.45]], h * 0.1, color, 'round');
      stroke(ctx, [[x - h * 0.03, y + h * 0.05], [x + h * 0.06, y + h * 0.45]], h * 0.1, color, 'round');
      stroke(ctx, [[x, y - h * 0.22], [x - h * 0.12, y + h * 0.05]], h * 0.08, color, 'round');
      stroke(ctx, [[x, y - h * 0.22], [x + h * 0.12, y + h * 0.05]], h * 0.08, color, 'round');
    }
  },
  carFront(ctx, x, y, w, color = BLACK) { // front view
    const h = w * 0.62;
    ctx.fillStyle = color; ctx.beginPath(); rr(ctx, x - w / 2, y - h * 0.15, w, h * 0.55, w * 0.08); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - w * 0.36, y - h * 0.12); ctx.lineTo(x - w * 0.27, y - h * 0.55); ctx.lineTo(x + w * 0.27, y - h * 0.55); ctx.lineTo(x + w * 0.36, y - h * 0.12); ctx.closePath(); ctx.fill();
    rect(ctx, x - w * 0.22, y - h * 0.47, w * 0.44, h * 0.26, WHITE);
    disc(ctx, x - w * 0.32, y + h * 0.08, w * 0.07, WHITE); disc(ctx, x + w * 0.32, y + h * 0.08, w * 0.07, WHITE);
    rect(ctx, x - w * 0.45, y + h * 0.38, w * 0.18, h * 0.2, color); rect(ctx, x + w * 0.27, y + h * 0.38, w * 0.18, h * 0.2, color);
  },
  carSide(ctx, x, y, w, color = BLACK) {
    const h = w * 0.42;
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(x - w / 2, y + h * 0.25); ctx.lineTo(x - w / 2, y - h * 0.05); ctx.lineTo(x - w * 0.3, y - h * 0.15); ctx.lineTo(x - w * 0.15, y - h * 0.55);
    ctx.lineTo(x + w * 0.2, y - h * 0.55); ctx.lineTo(x + w * 0.33, y - h * 0.15); ctx.lineTo(x + w / 2, y - h * 0.08); ctx.lineTo(x + w / 2, y + h * 0.25); ctx.closePath(); ctx.fill();
    disc(ctx, x - w * 0.28, y + h * 0.3, h * 0.28, color); disc(ctx, x + w * 0.28, y + h * 0.3, h * 0.28, color);
    disc(ctx, x - w * 0.28, y + h * 0.3, h * 0.12, WHITE); disc(ctx, x + w * 0.28, y + h * 0.3, h * 0.12, WHITE);
  },
  truck(ctx, x, y, w, color = BLACK) {
    const h = w * 0.5;
    rect(ctx, x - w / 2, y - h * 0.6, w * 0.68, h * 0.85, color);
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x + w * 0.2, y + h * 0.25); ctx.lineTo(x + w * 0.2, y - h * 0.35); ctx.lineTo(x + w * 0.38, y - h * 0.35); ctx.lineTo(x + w / 2, y - h * 0.05); ctx.lineTo(x + w / 2, y + h * 0.25); ctx.closePath(); ctx.fill();
    rect(ctx, x + w * 0.25, y - h * 0.28, w * 0.1, h * 0.2, WHITE);
    for (const k of [-0.34, -0.12, 0.36]) { disc(ctx, x + w * k, y + h * 0.32, h * 0.18, color); disc(ctx, x + w * k, y + h * 0.32, h * 0.07, WHITE); }
  },
  bus(ctx, x, y, w, color = BLACK) {
    const h = w * 0.42;
    ctx.fillStyle = color; ctx.beginPath(); rr(ctx, x - w / 2, y - h * 0.6, w, h * 0.95, 3); ctx.fill();
    for (let i = 0; i < 5; i++) rect(ctx, x - w * 0.45 + i * w * 0.17, y - h * 0.45, w * 0.13, h * 0.3, WHITE);
    for (const k of [-0.3, 0.3]) { disc(ctx, x + w * k, y + h * 0.38, h * 0.2, color); disc(ctx, x + w * k, y + h * 0.38, h * 0.08, WHITE); }
  },
  bicycle(ctx, x, y, w, color = BLACK, rider = false) {
    const r = w * 0.22; ctx.strokeStyle = color; ctx.lineWidth = w * 0.06;
    ctx.beginPath(); ctx.arc(x - w * 0.28, y + r * 0.6, r, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + w * 0.28, y + r * 0.6, r, 0, 7); ctx.stroke();
    stroke(ctx, [[x - w * 0.28, y + r * 0.6], [x - w * 0.05, y - r * 0.4], [x + w * 0.2, y - r * 0.4], [x + w * 0.28, y + r * 0.6]], w * 0.06, color);
    stroke(ctx, [[x - w * 0.05, y - r * 0.4], [x, y + r * 0.6], [x + w * 0.2, y - r * 0.4]], w * 0.06, color);
    stroke(ctx, [[x + w * 0.18, y - r * 0.4], [x + w * 0.16, y - r * 0.85]], w * 0.06, color);
    if (rider) { disc(ctx, x + w * 0.05, y - w * 0.52, w * 0.08, color); stroke(ctx, [[x + w * 0.02, y - w * 0.42], [x - w * 0.05, y - w * 0.12], [x + w * 0.02, y + r * 0.3]], w * 0.09, color, 'round'); stroke(ctx, [[x + w * 0.02, y - w * 0.36], [x + w * 0.16, y - r * 0.85]], w * 0.07, color, 'round'); }
  },
  motorbike(ctx, x, y, w, color = BLACK, rider = true) {
    const r = w * 0.17;
    disc(ctx, x - w * 0.3, y + r, r, color); disc(ctx, x + w * 0.3, y + r, r, color);
    disc(ctx, x - w * 0.3, y + r, r * 0.45, WHITE); disc(ctx, x + w * 0.3, y + r, r * 0.45, WHITE);
    poly(ctx, [[x - w * 0.25, y + r * 0.6], [x - w * 0.1, y - r * 0.5], [x + w * 0.18, y - r * 0.6], [x + w * 0.3, y + r], [x + w * 0.05, y + r * 0.8]], color);
    if (rider) { disc(ctx, x + w * 0.02, y - w * 0.48, w * 0.09, color); poly(ctx, [[x - w * 0.12, y - r * 0.4], [x - w * 0.06, y - w * 0.38], [x + w * 0.1, y - w * 0.38], [x + w * 0.2, y - r * 0.3]], color); }
  },
  tractor(ctx, x, y, w, color = BLACK) {
    disc(ctx, x - w * 0.22, y + w * 0.08, w * 0.24, color); disc(ctx, x - w * 0.22, y + w * 0.08, w * 0.09, WHITE);
    disc(ctx, x + w * 0.3, y + w * 0.17, w * 0.14, color); disc(ctx, x + w * 0.3, y + w * 0.17, w * 0.05, WHITE);
    rect(ctx, x - w * 0.12, y - w * 0.1, w * 0.55, w * 0.2, color); rect(ctx, x - w * 0.35, y - w * 0.4, w * 0.3, w * 0.32, color); rect(ctx, x - w * 0.29, y - w * 0.34, w * 0.18, w * 0.15, WHITE);
  },
  horse(ctx, x, y, w, color = BLACK, rider = false) {
    poly(ctx, [[x - w * 0.35, y - w * 0.1], [x + w * 0.2, y - w * 0.12], [x + w * 0.32, y - w * 0.38], [x + w * 0.5, y - w * 0.3], [x + w * 0.42, y - w * 0.22], [x + w * 0.3, y + w * 0.05], [x - w * 0.3, y + w * 0.08], [x - w * 0.45, y - w * 0.02]], color);
    for (const [a, b] of [[-0.3, -0.38], [-0.22, -0.1], [0.18, 0.28], [0.26, 0.4]]) stroke(ctx, [[x + w * a, y + w * 0.05], [x + w * b, y + w * 0.35]], w * 0.07, color);
    if (rider) { disc(ctx, x - w * 0.04, y - w * 0.5, w * 0.08, color); poly(ctx, [[x - w * 0.12, y - w * 0.14], [x - w * 0.08, y - w * 0.42], [x + w * 0.04, y - w * 0.42], [x + w * 0.04, y - w * 0.14]], color); }
  },
  camel(ctx, x, y, w, color = BLACK) {
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(x - w * 0.4, y); ctx.quadraticCurveTo(x - w * 0.3, y - w * 0.42, x - w * 0.12, y - w * 0.12);
    ctx.quadraticCurveTo(x, y - w * 0.38, x + w * 0.15, y - w * 0.1); ctx.lineTo(x + w * 0.28, y - w * 0.28); ctx.lineTo(x + w * 0.32, y - w * 0.42);
    ctx.lineTo(x + w * 0.46, y - w * 0.4); ctx.lineTo(x + w * 0.4, y - w * 0.32); ctx.lineTo(x + w * 0.24, y + w * 0.02); ctx.lineTo(x - w * 0.3, y + w * 0.08); ctx.closePath(); ctx.fill();
    for (const [a, b] of [[-0.32, -0.36], [-0.22, -0.2], [0.08, 0.1], [0.18, 0.24]]) stroke(ctx, [[x + w * a, y + w * 0.04], [x + w * b, y + w * 0.42]], w * 0.06, color);
  },
  train(ctx, x, y, w, color = BLACK) {
    rect(ctx, x - w * 0.45, y - w * 0.12, w * 0.7, w * 0.26, color); rect(ctx, x + w * 0.1, y - w * 0.38, w * 0.3, w * 0.52, color);
    rect(ctx, x - w * 0.38, y - w * 0.3, w * 0.1, w * 0.2, color);
    for (const k of [-0.32, -0.08, 0.18]) { disc(ctx, x + w * k, y + w * 0.2, w * 0.1, color); }
  },
  plane(ctx, x, y, w, color = BLACK) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.5);
    poly(ctx, [[-w * 0.06, -w * 0.45], [w * 0.06, -w * 0.45], [w * 0.06, -w * 0.08], [w * 0.45, w * 0.1], [w * 0.45, w * 0.18], [w * 0.06, w * 0.08], [w * 0.05, w * 0.32], [w * 0.16, w * 0.42], [-w * 0.16, w * 0.42], [-w * 0.05, w * 0.32], [-w * 0.06, w * 0.08], [-w * 0.45, w * 0.18], [-w * 0.45, w * 0.1], [-w * 0.06, -w * 0.08]], color);
    ctx.restore();
  },
  worker(ctx, x, y, h, color = BLACK) {
    disc(ctx, x - h * 0.05, y - h * 0.38, h * 0.1, color);
    poly(ctx, [[x - h * 0.2, y - h * 0.26], [x + h * 0.05, y - h * 0.26], [x + h * 0.12, y + h * 0.08], [x - h * 0.12, y + h * 0.08]], color);
    stroke(ctx, [[x - h * 0.08, y + h * 0.06], [x - h * 0.22, y + h * 0.42]], h * 0.1, color); stroke(ctx, [[x + h * 0.06, y + h * 0.06], [x + h * 0.18, y + h * 0.42]], h * 0.1, color);
    stroke(ctx, [[x + h * 0.02, y - h * 0.15], [x + h * 0.34, y + h * 0.18]], h * 0.06, color); poly(ctx, [[x + h * 0.3, y + h * 0.16], [x + h * 0.45, y + h * 0.2], [x + h * 0.4, y + h * 0.34]], color);
    poly(ctx, [[x - h * 0.55, y + h * 0.45], [x - h * 0.35, y + h * 0.18], [x - h * 0.2, y + h * 0.45]], color);
  },
  children(ctx, x, y, h, color = BLACK) {
    pic.person(ctx, x - h * 0.18, y - h * 0.02, h * 0.95, color);
    pic.person(ctx, x + h * 0.22, y + h * 0.08, h * 0.72, color);
  },
  hospitalH(ctx, x, y, s, color = WHITE) { txt(ctx, 'H', x, y, s, color); }
};

// ------------------------------------------------------------------------------------------- WARNING 1-54
const W = (id, book, name, meaning, sym, extra) => def(id, 'warning', book, 'triangle', name, meaning, (ctx) => P.warn(ctx, () => sym(ctx)), extra);
const bend = (ctx, side) => { ctx.strokeStyle = BLACK; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(50 - side * 6, 78); ctx.lineTo(50 - side * 6, 56); ctx.quadraticCurveTo(50 - side * 6, 42, 50 + side * 10, 42); ctx.stroke(); arrowHead(ctx, 50 + side * 16, 42, side * Math.PI / 2, 8, BLACK); };
W('w_bend_right', 1, 'Right-hand bend', 'Sharp bend to the right ahead. Expect oncoming traffic; adapt your speed to the visibility and the sharpness of the bend. Do not stop where visibility is restricted.', (c) => bend(c, 1));
W('w_bend_left', 2, 'Left-hand bend', 'Sharp bend to the left ahead. Slow down before the bend, not in it, and keep to your side of the road.', (c) => bend(c, -1));
const dbl = (ctx, side) => { ctx.strokeStyle = BLACK; ctx.lineWidth = 6.5; ctx.beginPath(); ctx.moveTo(50 - side * 10, 80); ctx.lineTo(50 - side * 10, 68); ctx.bezierCurveTo(50 - side * 10, 58, 50 + side * 10, 62, 50 + side * 10, 52); ctx.bezierCurveTo(50 + side * 10, 44, 50 - side * 4, 42, 50 - side * 4, 36); ctx.stroke(); arrowHead(ctx, 50 - side * 4, 32, 0, 7, BLACK); };
W('w_double_bend_right', 3, 'Double bend, first to the right', 'Two bends ahead, the first to the right. If there are more than two, a plate shows the length of the dangerous stretch.', (c) => dbl(c, 1));
W('w_double_bend_left', 4, 'Double bend, first to the left', 'Two bends ahead, the first to the left. Slow down and do not overtake.', (c) => dbl(c, -1));
W('w_steep_down', 5, 'Steep hill downwards', 'Steep descent (the gradient is shown in %). Your braking distance is longer and your speed builds up: use a lower gear and let the engine help braking.', (c) => { poly(c, [[16, 80], [84, 80], [84, 64], [16, 46]], BLACK); txt(c, '10%', 64, 61, 10, WHITE); });
W('w_steep_up', 6, 'Steep hill upwards', 'Steep climb (the gradient is shown in %). Overtaking takes longer and the engine is weaker; you cannot see over the brow.', (c) => { poly(c, [[16, 80], [84, 80], [84, 46], [16, 64]], BLACK); txt(c, '10%', 40, 64, 10, WHITE); });
W('w_narrows_both', 7, 'Road narrows on both sides', 'The road gets narrower ahead. Slow down and be ready to let oncoming traffic pass.', (c) => { stroke(c, [[38, 80], [38, 64], [44, 52], [44, 34]], 6); stroke(c, [[62, 80], [62, 64], [56, 52], [56, 34]], 6); });
W('w_narrows_right', 8, 'Road narrows from the right', 'The road narrows on the right side ahead.', (c) => { stroke(c, [[40, 80], [40, 34]], 6); stroke(c, [[62, 80], [62, 64], [52, 52], [52, 34]], 6); });
W('w_narrows_left', 9, 'Road narrows from the left', 'The road narrows on the left side ahead.', (c) => { stroke(c, [[60, 80], [60, 34]], 6); stroke(c, [[38, 80], [38, 64], [48, 52], [48, 34]], 6); });
W('w_carriageway_closed', 10, 'Right carriageway closed', 'One carriageway is closed ahead: traffic is diverted. Get into the open lane in good time.', (c) => { arrow(c, 42, 56, 40, 0, 6, BLACK); stroke(c, [[60, 78], [60, 46]], 6); arrowHead(c, 60, 40, Math.PI, 0.1, BLACK); rect(c, 54, 46, 12, 4, BLACK); });
W('w_dual_ends', 11, 'Dual carriageway ends', 'The central reservation ends: you will soon meet oncoming traffic on the same carriageway. Keep right.', (c) => { stroke(c, [[42, 80], [42, 62], [48, 54], [48, 34]], 6); stroke(c, [[58, 80], [58, 62], [52, 54]], 6); });
W('w_diversion', 12, 'Diversion', 'Traffic is moved onto another part of the road. Expect oncoming traffic, finish overtaking well before the sign and adapt your speed and position.', (c) => { stroke(c, [[42, 80], [42, 64], [58, 52], [58, 40]], 6); arrowHead(c, 58, 34, 0, 7, BLACK); stroke(c, [[58, 80], [58, 66]], 6); });
W('w_swing_bridge', 13, 'Opening or swing bridge ahead', 'There may be a traffic light: be prepared to stop.', (c) => { rect(c, 16, 74, 30, 6, BLACK); stroke(c, [[50, 76], [74, 52]], 6); rect(c, 74, 74, 10, 6, BLACK); });
W('w_quayside', 14, 'Quayside or river bank', 'The road ends at the water ahead. Slow down.', (c) => { poly(c, [[20, 58], [50, 58], [62, 78], [20, 78]], BLACK); pic.carSide(c, 58, 50, 22); c.strokeStyle = BLUE; c.lineWidth = 3; c.beginPath(); c.moveTo(60, 80); c.quadraticCurveTo(68, 74, 76, 80); c.stroke(); });
W('w_tunnel', 15, 'Tunnel ahead', 'Do not stop in the tunnel and switch on your headlights.', (c) => { c.fillStyle = BLACK; c.beginPath(); c.moveTo(24, 80); c.lineTo(24, 58); c.arc(50, 58, 26, Math.PI, 0); c.lineTo(76, 80); c.closePath(); c.fill(); c.fillStyle = WHITE; c.beginPath(); c.moveTo(36, 80); c.lineTo(36, 60); c.arc(50, 60, 14, Math.PI, 0); c.lineTo(64, 80); c.closePath(); c.fill(); });
W('w_max_height', 16, 'Height limit ahead', 'Headroom is limited ahead (height shown). Tall vehicles must not continue.', (c) => { txt(c, '4.5 m', 50, 64, 15); arrowHead(c, 50, 48, Math.PI, 5, BLACK); arrowHead(c, 50, 80, 0, 5, BLACK); });
W('w_uneven', 17, 'Uneven road', 'Bumpy road surface. Grip is poorer and braking distances longer: slow down.', (c) => { c.fillStyle = BLACK; c.beginPath(); c.moveTo(18, 80); c.quadraticCurveTo(30, 58, 42, 80); c.quadraticCurveTo(54, 58, 66, 80); c.quadraticCurveTo(76, 62, 84, 80); c.closePath(); c.fill(); });
W('w_roadworks', 18, 'Road works ahead / men at work', 'Drive carefully: the road may be narrow and in poor condition with loose stones. Slow down and keep well clear of workers.', (c) => pic.worker(c, 54, 58, 38));
W('w_bridge', 19, 'Bridge ahead (humped)', 'A humped bridge ahead limits your view of oncoming traffic. Slow down and keep right.', (c) => { c.fillStyle = BLACK; c.beginPath(); c.moveTo(16, 80); c.quadraticCurveTo(50, 46, 84, 80); c.closePath(); c.fill(); });
W('w_ford', 20, 'Ford / flooding', 'The road may be flooded in the rainy season. Check the depth before driving through, slowly in first gear; test your brakes afterwards.', (c) => { stroke(c, [[38, 40], [38, 80]], 5); stroke(c, [[62, 40], [62, 80]], 5); c.strokeStyle = BLUE; c.lineWidth = 3.5; for (const y of [62, 72]) { c.beginPath(); c.moveTo(30, y); c.quadraticCurveTo(40, y - 6, 50, y); c.quadraticCurveTo(60, y + 6, 70, y); c.stroke(); } });
W('w_dip', 21, 'Dip ahead', 'A dip in the road can hide oncoming vehicles. Finish overtaking well before it and slow down.', (c) => { c.fillStyle = BLACK; c.beginPath(); c.moveTo(14, 66); c.lineTo(34, 66); c.quadraticCurveTo(50, 84, 66, 66); c.lineTo(86, 66); c.lineTo(86, 80); c.lineTo(14, 80); c.closePath(); c.fill(); });
W('w_bump', 22, 'Hump ahead', 'Speed hump ahead: slow down to a crawl so you do not lose control or damage the car.', (c) => { c.fillStyle = BLACK; c.beginPath(); c.moveTo(14, 80); c.lineTo(32, 80); c.quadraticCurveTo(50, 58, 68, 80); c.lineTo(86, 80); c.lineTo(86, 84); c.lineTo(14, 84); c.closePath(); c.fill(); });
W('w_slippery', 23, 'Slippery road', 'The road may be slippery, even in good weather (oil, sand, rain after a dry spell). Slow down, brake gently and keep your distance.', (c) => { pic.carSide(c, 50, 48, 30); stroke(c, [[34, 78], [42, 66], [36, 62], [44, 54]], 3.5); stroke(c, [[64, 78], [56, 66], [62, 62], [54, 54]], 3.5); });
W('w_rocks', 24, 'Falling rocks', 'Rocks may fall or lie on the road ahead. Be ready to meet boulders on the road.', (c) => { poly(c, [[20, 80], [20, 34], [40, 52], [46, 80]], BLACK); for (const [x, y, r] of [[56, 52, 5], [66, 64, 6], [58, 74, 4.5], [74, 76, 4]]) disc(c, x, y, r, BLACK); });
W('w_gravel', 25, 'Loose gravel or chippings', 'Loose stones on the road: slow down for oncoming traffic, keep your distance and do not overtake.', (c) => { pic.carSide(c, 58, 56, 30); for (const [x, y] of [[26, 62], [32, 54], [24, 70], [34, 66], [30, 76], [38, 74]]) disc(c, x, y, 2.4, BLACK); });
W('w_junction', 26, 'Junction ahead (left-hand rule)', 'Junction or crossroads ahead where no road has priority. Slow down and give way to vehicles approaching from your LEFT (handbook §1.4.1).', (c) => { stroke(c, [[34, 40], [66, 78]], 8); stroke(c, [[66, 40], [34, 78]], 8); });
W('w_t_junction', 27, 'T-junction ahead', 'The road ends at a T-junction. Look early: you will have to give way to vehicles approaching from both sides.', (c) => { rect(c, 26, 40, 48, 8, BLACK); rect(c, 46, 40, 8, 40, BLACK); });
W('w_t_main_left', 29, 'T-junction, main road turning left', 'The main (priority) road bends left at the junction ahead; a side road continues. Shown with a thick line for the main road.', (c) => { rect(c, 44, 40, 12, 40, BLACK); rect(c, 26, 40, 24, 12, BLACK); rect(c, 56, 44, 20, 5, BLACK); });
W('w_minor_right', 30, 'Minor road joining from the right', 'A side road joins from the right ahead. Vehicles may pull out: be ready.', (c) => { rect(c, 41, 36, 10, 46, BLACK); stroke(c, [[51, 62], [68, 80]], 5); });
W('w_minor_left', 31, 'Minor road joining from the left', 'A side road joins from the left ahead. Vehicles may pull out: be ready.', (c) => { rect(c, 49, 36, 10, 46, BLACK); stroke(c, [[49, 62], [32, 80]], 5); });
W('w_staggered', 32, 'Staggered junction', 'Side roads join from both sides, one after the other. Watch for vehicles pulling out on either side.', (c) => { rect(c, 46, 36, 8, 46, BLACK); rect(c, 30, 66, 16, 5, BLACK); rect(c, 54, 48, 16, 5, BLACK); });
W('w_side_left', 33, 'Side road on the left', 'A side road joins on the left ahead.', (c) => { rect(c, 46, 36, 9, 46, BLACK); rect(c, 28, 56, 18, 6, BLACK); });
W('w_side_right', 34, 'Side road on the right', 'A side road joins on the right ahead.', (c) => { rect(c, 45, 36, 9, 46, BLACK); rect(c, 54, 56, 18, 6, BLACK); });
W('w_merge_left', 35, 'Traffic merging from the left', 'Traffic joins your road from the left ahead. Adjust your speed to let it merge (zip principle).', (c) => { stroke(c, [[56, 80], [56, 36]], 7); stroke(c, [[34, 78], [54, 52]], 6); });
W('w_merge', 36, 'Traffic merging from the right', 'Traffic joins your road from the right ahead. Help it merge: leave space and do not race it.', (c) => { stroke(c, [[44, 80], [44, 36]], 7); stroke(c, [[66, 78], [46, 52]], 6); });
W('w_roundabout', 37, 'Roundabout ahead', 'Roundabout ahead: slow down, choose your lane early and give way to traffic already on the roundabout, coming from your left.', (c) => { c.strokeStyle = BLACK; c.lineWidth = 5.5; for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * 2.094; c.beginPath(); c.arc(50, 60, 15, a + 1.65, a + 0.25, true); c.stroke(); arrowHead(c, 50 + 15 * Math.cos(a + 0.25), 60 + 15 * Math.sin(a + 0.25), a + 0.25 - Math.PI, 5.5, BLACK); } });
W('w_signals', 38, 'Traffic lights ahead', 'Traffic signals ahead: be ready to obey them and to stop.', (c) => { c.fillStyle = BLACK; c.beginPath(); rr(c, 42, 34, 16, 46, 4); c.fill(); disc(c, 50, 43, 5, RED); disc(c, 50, 57, 5, '#f2a900'); disc(c, 50, 71, 5, '#1aa34a'); });
W('w_level_crossing_gate', 39, 'Level crossing with barrier ahead', 'Railway crossing with a barrier or gate ahead (not in use in the UAE).', (c) => { rect(c, 22, 58, 56, 12, BLACK); for (let x = 26; x < 76; x += 8) rect(c, x, 52, 3, 24, BLACK); });
W('w_level_crossing', 40, 'Level crossing without barrier ahead', 'Railway crossing without barrier ahead (not in use in the UAE). Trains are the danger: look and listen.', (c) => pic.train(c, 50, 62, 46));
W('w_aircraft', 41, 'Low-flying aircraft', 'Low-flying aircraft and sudden aircraft noise near an airport. Do not be startled.', (c) => pic.plane(c, 50, 62, 40));
W('w_crosswind', 42, 'Strong cross winds', 'Strong side winds (the windsock shows the direction). Hold the steering firmly and give cyclists and high vehicles extra room.', (c) => { stroke(c, [[24, 80], [24, 46]], 4); poly(c, [[24, 48], [74, 54], [74, 66], [24, 62]], RED); rect(c, 38, 50, 8, 13, WHITE); rect(c, 56, 52, 8, 12, WHITE); });
W('w_electric', 43, 'Overhead electric cable', 'Overhead electric cables ahead. Take care with tall loads.', (c) => { poly(c, [[56, 34], [40, 62], [52, 62], [42, 84], [64, 54], [52, 54], [62, 34]], BLACK); });
W('w_horses', 44, 'Horses or ponies crossing', 'Unaccompanied horses or ponies may cross the road. Slow down and pass them wide and quietly.', (c) => pic.horse(c, 50, 62, 44));
W('w_animal_grid', 45, 'Animal grid', 'Cattle grid (metal bars across the road that stop animals). Slow down.', (c) => { txt(c, 'شبك', 50, 50, 11); txt(c, 'حيوانات', 50, 62, 10); txt(c, 'Animal Grid', 50, 75, 8.5); });
W('w_camel', 46, 'Wild animals (camels)', 'Camels or other animals may be on the road, especially at dawn and dusk. Slow right down to a crawl when you see them and stay behind a camel on the road.', (c) => pic.camel(c, 50, 62, 46));
W('w_cyclists', 47, 'Cyclists on the carriageway', 'Cyclists may be on the road. Do not overtake them at junctions and give plenty of space: they can wobble.', (c) => pic.bicycle(c, 50, 66, 44, BLACK, true));
W('w_pedestrian', 48, 'Pedestrian crossing ahead', 'You are approaching a pedestrian crossing: slow down, watch both pavements and be ready to stop.', (c) => { pic.person(c, 50, 58, 38); for (let x = 22; x < 80; x += 9) rect(c, x, 80, 5, 4, BLACK); });
W('w_school', 49, 'Children', 'Children nearby (school, playground). They are hard to see, cannot judge speed and may run out suddenly. Slow down.', (c) => pic.children(c, 50, 60, 36));
W('w_two_way', 50, 'Two-way traffic ahead', 'A one-way road becomes two-way ahead. Get ready to meet oncoming traffic.', (c) => { arrow(c, 42, 60, 38, Math.PI, 6, BLACK); arrow(c, 58, 60, 38, 0, 6, BLACK); });
W('w_two_way_crosses', 51, 'Two-way traffic crosses a one-way road', 'A two-way road crosses the one-way road ahead: traffic from both directions.', (c) => { arrow(c, 50, 54, 36, -Math.PI / 2, 5, BLACK); arrow(c, 50, 70, 36, Math.PI / 2, 5, BLACK); });
W('w_uturn', 52, 'U-turn ahead', 'Vehicles may be making U-turns from the left lane ahead. Expect slow, turning vehicles.', (c) => { c.strokeStyle = BLACK; c.lineWidth = 6.5; c.beginPath(); c.moveTo(58, 82); c.lineTo(58, 54); c.arc(48, 54, 10, 0, Math.PI, true); c.lineTo(38, 64); c.stroke(); arrowHead(c, 38, 70, Math.PI, 7, BLACK); });
W('w_danger', 53, 'Other danger', 'A hazard not covered by another sign; a plate below may say what it is. Slow down and look for it.', (c) => { rect(c, 45, 34, 10, 32, BLACK); disc(c, 50, 76, 5.5, BLACK); });
W('w_crossroad', 54, 'Crossroads ahead', 'Crossroads ahead where your road has priority over the side roads. Still watch for vehicles pulling out.', (c) => { rect(c, 45, 34, 10, 48, BLACK); rect(c, 26, 52, 48, 8, BLACK); });

// ------------------------------------------------------------------------------------------- PROHIBITIVE 100-140
const PR = (id, book, name, meaning, sym, extra) => def(id, 'prohibitive', book, 'circle', name, meaning, (ctx) => P.prohib(ctx, () => sym && sym(ctx)), extra);
PR('no_vehicles', 100, 'Closed to all vehicles', 'No motor vehicles in either direction (a plate may say e.g. "no through road"). Cyclists may push their bikes.', null);
def('no_entry', 'prohibitive', 101, 'circle', 'No entry', 'No entry for all vehicles facing the sign. It stops traffic going the wrong way into a one-way street.', (ctx) => { shapePath(ctx, 'circle'); ctx.fillStyle = RED; ctx.fill(); rect(ctx, 18, 41, 64, 18, WHITE); });
PR('no_motor_vehicles', 102, 'No motor vehicles', 'No cars or motorcycles (scheduled buses may be exempt).', (c) => { pic.motorbike(c, 50, 34, 30); pic.carFront(c, 50, 64, 30); });
PR('no_cars', 103, 'No motor vehicles with more than two wheels', 'Cars and other vehicles with more than two wheels may not enter; two-wheeled motorcycles may.', (c) => pic.carFront(c, 50, 54, 44));
PR('no_buses', 104, 'No buses (more than 12 seats)', 'No buses with more than 12 seats, except scheduled, school and work buses.', (c) => pic.bus(c, 50, 54, 52));
PR('no_motorcycles', 105, 'No motorcycles', 'Motorcycles may not enter.', (c) => pic.motorbike(c, 50, 56, 50));
PR('no_trailers', 106, 'No vehicles pulling a trailer', 'Motor vehicles towing a trailer may not enter (a plate may give a weight).', (c) => { pic.carSide(c, 34, 54, 32); rect(c, 52, 46, 22, 14, BLACK); disc(c, 64, 62, 4, BLACK); stroke(c, [[49, 56], [53, 56]], 2); });
PR('no_goods', 107, 'No goods vehicles', 'Lorries and goods vehicles may not enter (a plate may give a weight).', (c) => pic.truck(c, 50, 54, 50));
PR('no_tractors', 108, 'No tractors or construction vehicles', 'Tractors and slow construction vehicles may not enter.', (c) => pic.tractor(c, 50, 54, 46));
PR('no_cycling', 109, 'No cycling', 'No cycling: cyclists must dismount.', (c) => pic.bicycle(c, 50, 54, 50));
PR('no_horse_drawn', 110, 'No horse-drawn vehicles', 'Horse-drawn carts may not enter.', (c) => { pic.horse(c, 36, 54, 30); rect(c, 52, 44, 22, 14, BLACK); disc(c, 64, 62, 5, BLACK); });
PR('no_horse_riding', 111, 'No horse riding', 'Riding horses is not allowed.', (c) => pic.horse(c, 50, 58, 46, BLACK, true));
PR('no_pedestrians', 112, 'No pedestrians', 'Pedestrians may not walk here.', (c) => pic.person(c, 50, 52, 44));
PR('max_width', 113, 'Width limit', 'No vehicles wider than shown.', (c) => { txt(c, '3 m', 50, 52, 20); arrowHead(c, 22, 52, Math.PI / 2, 6, BLACK); arrowHead(c, 78, 52, -Math.PI / 2, 6, BLACK); });
PR('max_height', 114, 'Height limit', 'No vehicles taller than shown (used where headroom is under 5 m).', (c) => { txt(c, '5 m', 50, 52, 22); arrowHead(c, 50, 24, Math.PI, 6, BLACK); arrowHead(c, 50, 78, 0, 6, BLACK); });
PR('max_weight', 115, 'Weight limit', 'No vehicles heavier than the gross weight shown (vehicle plus load).', (c) => txt(c, '20 T', 50, 52, 24));
PR('max_axle', 116, 'Axle weight limit', 'No vehicles with an axle load above the weight shown.', (c) => { txt(c, '20 t', 50, 38, 16); stroke(c, [[34, 64], [66, 64]], 4); disc(c, 34, 64, 5, BLACK); disc(c, 66, 64, 5, BLACK); });
PR('max_weight_train', 117, 'Vehicle combination weight limit', 'No vehicles or vehicle combinations heavier than shown.', (c) => { pic.truck(c, 50, 42, 40); txt(c, '30 t', 50, 68, 15); });
PR('max_bogie', 118, 'Bogie weight limit', 'No vehicles with a bogie (two axles less than 2 m apart) heavier than shown.', (c) => { txt(c, '10 t', 50, 38, 16); disc(c, 40, 64, 7, BLACK); disc(c, 60, 64, 7, BLACK); });
PR('max_length', 119, 'Length limit', 'No vehicles or combinations longer than shown.', (c) => { pic.truck(c, 50, 42, 40); txt(c, '← 10 m →', 50, 68, 11); });
PR('no_explosives', 120, 'No vehicles carrying explosives', 'Vehicles carrying explosives or dangerous goods may not use this road.', (c) => { pic.carFront(c, 50, 60, 36); poly(c, [[50, 22], [60, 34], [56, 34], [58, 42], [42, 42], [44, 34], [40, 34]], ORANGE); });
PR('min_gap_hgv', 121, 'Minimum distance between lorries', 'Heavy vehicles must keep at least the distance shown between them (bridges, temporary roads).', (c) => { txt(c, '70 m', 50, 36, 16); pic.truck(c, 34, 62, 22); pic.truck(c, 66, 62, 22); });
def('no_parking', 'prohibitive', 123, 'circle', 'No parking (no waiting)', 'No parking on this side of the road until the next junction (a plate may give times). You may stop briefly to let passengers in or out or to load, without delay.', (ctx) => { shapePath(ctx, 'circle'); ctx.fillStyle = BLUE; ctx.fill(); ctx.lineWidth = 10; ctx.strokeStyle = RED; ctx.beginPath(); ctx.arc(50, 50, 43, 0, 7); ctx.stroke(); P.slash(ctx); });
def('no_stopping', 'prohibitive', 124, 'circle', 'No stopping (clearway)', 'No stopping at all on this side of the road, not even to drop someone off.', (ctx) => { shapePath(ctx, 'circle'); ctx.fillStyle = BLUE; ctx.fill(); ctx.lineWidth = 10; ctx.strokeStyle = RED; ctx.beginPath(); ctx.arc(50, 50, 43, 0, 7); ctx.stroke(); P.slash(ctx); stroke(ctx, [[80, 20], [20, 80]], 8, RED); });
def('stop', 'prohibitive', 125, 'octagon', 'STOP', 'Stop completely at the line (or before the sign if there is no line) and give way to traffic on the road you are entering. Go only when it is clear.', (ctx) => { shapePath(ctx, 'octagon'); ctx.fillStyle = RED; ctx.fill(); ctx.lineWidth = 3.5; ctx.strokeStyle = WHITE; ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; ctx.lineTo(50 + 44 * Math.cos(a), 50 + 44 * Math.sin(a)); } ctx.closePath(); ctx.stroke(); txt(ctx, 'قف', 50, 35, 22, WHITE); txt(ctx, 'STOP', 50, 64, 22, WHITE); });
PR('stop_customs', 126, 'Stop for customs', 'Stop at the customs post.', (c) => { rect(c, 14, 40, 72, 20, WHITE); txt(c, 'قف STOP', 50, 34, 9); txt(c, 'جمارك CUSTOMS', 50, 68, 8.5); stroke(c, [[16, 50], [84, 50]], 3); });
PR('priority_oncoming', 127, 'Give priority to oncoming traffic', 'Narrow section: give way to vehicles coming towards you (the red arrow is your direction).', (c) => { arrow(c, 40, 50, 46, Math.PI, 8, BLACK); arrow(c, 60, 50, 46, 0, 8, RED); });
const turnBan = (side) => (c) => { c.strokeStyle = BLACK; c.lineWidth = 8; c.beginPath(); c.moveTo(50 - side * 6, 78); c.lineTo(50 - side * 6, 46); c.quadraticCurveTo(50 - side * 6, 34, 50 + side * 8, 34); c.lineTo(50 + side * 12, 34); c.stroke(); arrowHead(c, 50 + side * 20, 34, side * Math.PI / 2, 9, BLACK); P.slash(c); };
PR('no_right', 128, 'No right turn', 'You must not turn right at the next junction.', turnBan(1));
PR('no_left', 129, 'No left turn', 'You must not turn left at the next junction.', turnBan(-1));
PR('no_uturn', 130, 'No U-turn', 'No U-turns until the next junction, or at the crossing where the sign stands.', (c) => { c.strokeStyle = BLACK; c.lineWidth = 7.5; c.beginPath(); c.moveTo(60, 78); c.lineTo(60, 46); c.arc(49, 46, 11, 0, Math.PI, true); c.lineTo(38, 58); c.stroke(); arrowHead(c, 38, 66, Math.PI, 9, BLACK); P.slash(c); });
PR('no_overtaking', 131, 'No overtaking', 'You must not overtake motor vehicles (except two-wheeled ones) until the end-of-restriction sign.', (c) => { pic.carFront(c, 33, 52, 26, RED); pic.carFront(c, 67, 52, 26, BLACK); });
def('end_no_overtaking', 'prohibitive', 132, 'circle', 'End of no-overtaking', 'The overtaking ban ends here. Overtake only when it is safe.', (ctx) => { shapePath(ctx, 'circle'); ctx.fillStyle = WHITE; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = GREY; ctx.stroke(); pic.carFront(ctx, 33, 52, 26, GREY); pic.carFront(ctx, 67, 52, 26, GREY); for (let k = -2; k <= 2; k++) stroke(ctx, [[24 + k * 5, 24 - k * 5 + 5], [76 + k * 5, 76 - k * 5 + 5]], 2, BLACK); });
PR('no_overtaking_trucks', 133, 'No overtaking by lorries', 'Heavy goods vehicles must not overtake (a plate may give the weight).', (c) => { pic.truck(c, 32, 52, 30, RED); pic.carFront(c, 68, 52, 24); });
def('end_no_overtaking_trucks', 'prohibitive', 134, 'circle', 'End of no-overtaking for lorries', 'The overtaking ban for heavy goods vehicles ends here.', (ctx) => { shapePath(ctx, 'circle'); ctx.fillStyle = WHITE; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = GREY; ctx.stroke(); pic.truck(ctx, 32, 52, 30, GREY); pic.carFront(ctx, 68, 52, 24, GREY); for (let k = -2; k <= 2; k++) stroke(ctx, [[24 + k * 5, 24 - k * 5 + 5], [76 + k * 5, 76 - k * 5 + 5]], 2, BLACK); });
for (const v of [20, 30, 40, 60, 80, 100, 120, 140]) {
  PR('speed_' + v, 135, `Maximum speed ${v} km/h`, `Maximum speed ${v} km/h until another speed sign. In Abu Dhabi there is no buffer: ${v} is the limit. Check your speedometer; speed blindness makes you feel slower than you are.`, (c) => { txt(c, String(v), 50, 44, v >= 100 ? 30 : 38); txt(c, toArabicDigits(v), 50, 72, 16); }, { speed: v, variant: v !== 60 });
}
def('end_speed_60', 'prohibitive', 136, 'circle', 'End of speed restriction', 'The lower speed limit ends here; the general limit for the road applies again.', (ctx) => { shapePath(ctx, 'circle'); ctx.fillStyle = WHITE; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = GREY; ctx.stroke(); txt(ctx, '60', 50, 50, 36, GREY); for (let k = -2; k <= 2; k++) stroke(ctx, [[24 + k * 5, 24 - k * 5 + 5], [76 + k * 5, 76 - k * 5 + 5]], 2, BLACK); });
PR('no_horn', 137, 'No horn', 'Do not sound the horn (for example outside a school or hospital).', (c) => { poly(c, [[26, 44], [40, 44], [58, 32], [58, 68], [40, 56], [26, 56]], BLACK); c.strokeStyle = BLACK; c.lineWidth = 3.5; for (const r of [8, 14]) { c.beginPath(); c.arc(60, 50, r, -0.7, 0.7); c.stroke(); } P.slash(c); });
def('end_restriction', 'prohibitive', 138, 'circle', 'End of all restrictions', 'Cancels the prohibitions that applied before (speed, overtaking...).', (ctx) => { shapePath(ctx, 'circle'); ctx.fillStyle = WHITE; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = GREY; ctx.stroke(); for (let k = -2; k <= 2; k++) stroke(ctx, [[20 + k * 6, 24 - k * 6 + 6], [76 + k * 6, 80 - k * 6 - 6]], 2.4, BLACK); });
def('taxi_zone', 'prohibitive', 139, 'rect', 'Taxi zone', 'Only taxis may stop or wait in this zone.', (ctx) => { shapePath(ctx, 'rect'); ctx.fillStyle = WHITE; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = RED; ctx.stroke(); txt(ctx, 'TAXI', 50, 18, 12); txt(ctx, 'ZONE', 50, 31, 12); shapePath2(ctx, 50, 64, 22, 'parking'); });
def('loading_zone', 'prohibitive', 140, 'rect', 'Loading zone', 'Only vehicles that are loading or unloading may stop here.', (ctx) => { shapePath(ctx, 'rect'); ctx.fillStyle = WHITE; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = RED; ctx.stroke(); txt(ctx, 'LOADING', 50, 18, 10); txt(ctx, 'ZONE', 50, 31, 12); shapePath2(ctx, 50, 64, 22, 'stopping'); });
function shapePath2(ctx, x, y, r, kind) { // small no-parking / no-stopping disc
  disc(ctx, x, y, r, BLUE); ctx.lineWidth = 5; ctx.strokeStyle = RED; ctx.beginPath(); ctx.arc(x, y, r - 2.5, 0, 7); ctx.stroke();
  stroke(ctx, [[x - r * 0.65, y - r * 0.65], [x + r * 0.65, y + r * 0.65]], 4.5, RED);
  if (kind === 'stopping') stroke(ctx, [[x + r * 0.65, y - r * 0.65], [x - r * 0.65, y + r * 0.65]], 4.5, RED);
}

// ------------------------------------------------------------------------------------------- MANDATORY 200-222
const M = (id, book, name, meaning, sym, extra) => def(id, 'mandatory', book, 'circle', name, meaning, (ctx) => P.mand(ctx, () => sym && sym(ctx)), extra);
M('m_turn_right', 200, 'Turn right ahead', 'You must turn right at the junction ahead.', (c) => bentArrow(c, 1));
M('m_turn_left', 201, 'Turn left ahead', 'You must turn left at the junction ahead.', (c) => bentArrow(c, -1));
M('m_ahead', 202, 'Ahead only', 'You must go straight on.', (c) => arrow(c, 50, 50, 60, 0, 10));
M('m_right', 203, 'Right only', 'You must turn right (the arrow points the way you must go).', (c) => arrow(c, 50, 50, 60, Math.PI / 2, 10));
M('m_left', 204, 'Left only', 'You must turn left.', (c) => arrow(c, 50, 50, 60, -Math.PI / 2, 10));
M('m_ahead_right', 205, 'Turn right or go straight on', 'You may only go straight on or turn right.', (c) => { arrow(c, 42, 52, 54, 0, 8); bentArrow(c, 1, WHITE, 8, 42, 78, 48, 30); });
M('m_ahead_left', 206, 'Turn left or go straight on', 'You may only go straight on or turn left.', (c) => { arrow(c, 58, 52, 54, 0, 8); bentArrow(c, -1, WHITE, 8, 58, 78, 48, 30); });
M('m_left_right', 207, 'Turn left or right', 'You may only turn left or right (no straight on).', (c) => { stroke(c, [[50, 80], [50, 54]], 9, WHITE); stroke(c, [[50, 56], [32, 38]], 8, WHITE); stroke(c, [[50, 56], [68, 38]], 8, WHITE); arrowHead(c, 27, 33, -Math.PI / 4, 10); arrowHead(c, 73, 33, Math.PI / 4, 10); });
M('keep_right', 208, 'Keep right (pass on the right)', 'Pass on the right side of the sign / island.', (c) => arrow(c, 50, 50, 58, Math.PI * 0.75, 10));
M('keep_left', 209, 'Keep left (pass on the left)', 'Pass on the left side of the sign / island.', (c) => arrow(c, 50, 50, 58, -Math.PI * 0.75, 10));
M('keep_either', 210, 'Pass either side', 'You may pass on either side of the sign.', (c) => { arrow(c, 38, 54, 40, -Math.PI * 0.8, 8); arrow(c, 62, 54, 40, Math.PI * 0.8, 8); });
M('m_uturn', 211, 'U-turn permitted', 'You may make a U-turn at this junction (from the left lane, giving way to all oncoming traffic).', (c) => { c.strokeStyle = WHITE; c.lineWidth = 9; c.beginPath(); c.moveTo(60, 80); c.lineTo(60, 46); c.arc(49, 46, 11, 0, Math.PI, true); c.lineTo(38, 56); c.stroke(); arrowHead(c, 38, 66, Math.PI, 10); });
M('roundabout', 212, 'Roundabout (mandatory direction)', 'Roundabout: drive round anticlockwise and give way to traffic already on it, coming from your left.', (c) => { c.strokeStyle = WHITE; c.lineWidth = 7; for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * 2.094; c.beginPath(); c.arc(50, 50, 22, a + 1.75, a + 0.35, true); c.stroke(); arrowHead(c, 50 + 22 * Math.cos(a + 0.35), 50 + 22 * Math.sin(a + 0.35), a + 0.35 - Math.PI, 8); } });
M('m_pedestrians', 213, 'Pedestrians only', 'Path for pedestrians only.', (c) => { pic.person(c, 44, 50, 46, WHITE, false); pic.person(c, 62, 60, 26, WHITE, false); });
M('m_cycle', 214, 'Cycle route', 'Track reserved for cyclists.', (c) => pic.bicycle(c, 50, 56, 52, WHITE, true));
M('m_shared', 216, 'Shared path: pedestrians and cyclists', 'Shared track for pedestrians and cyclists, closed to other traffic.', (c) => { pic.person(c, 50, 34, 26, WHITE, false); pic.bicycle(c, 50, 70, 34, WHITE); });
M('m_horse', 217, 'Horse riders', 'Track for horse riders (pedestrians may also use it).', (c) => pic.horse(c, 50, 58, 50, WHITE, true));
M('m_ped_stairs', 218, 'Pedestrian stairs', 'Stairs to a pedestrian subway.', (c) => { stroke(c, [[24, 76], [36, 76], [36, 66], [48, 66], [48, 56], [60, 56], [60, 46], [74, 46]], 5, WHITE); pic.person(c, 52, 38, 26, WHITE); });
M('bus_lane', 219, 'Bus lane', 'Start of a lane reserved for scheduled buses (and sometimes taxis or bicycles). Others may not drive, stop or park in it.', (c) => pic.bus(c, 50, 52, 58, WHITE));
def('end_bus_lane', 'mandatory', 220, 'circle', 'End of bus lane', 'The reserved bus lane ends here.', (ctx) => { P.mand(ctx, () => pic.bus(ctx, 50, 52, 58, WHITE)); P.slash(ctx); });
M('min_speed_60', 221, 'Minimum speed 60 km/h', 'You must drive at least 60 km/h (when conditions allow). Used on motorways.', (c) => { txt(c, '60', 50, 46, 38, WHITE); txt(c, toArabicDigits(60), 50, 74, 15, WHITE); });
def('end_min_speed_60', 'mandatory', 222, 'circle', 'End of minimum speed', 'The minimum speed requirement ends here.', (ctx) => { P.mand(ctx, () => txt(ctx, '60', 50, 50, 38, WHITE)); P.slash(ctx); });

// ------------------------------------------------------------------------------------------- INFORMATION 300-342
const I = (id, book, name, meaning, sym, shape = 'rect', color = BLUE, extra) => def(id, 'information', book, shape, name, meaning, (ctx) => P.blueRect(ctx, () => sym && sym(ctx), shape, color), extra);
const motorway = (c) => { poly(c, [[30, 92], [46, 26], [54, 26], [70, 92]], WHITE); rect(c, 48, 40, 4, 52, BLUE); rect(c, 26, 22, 48, 6, WHITE); };
I('motorway', 300, 'Motorway begins', 'Start of a motorway: no stopping, parking, reversing, U-turns, pedestrians or cyclists; minimum speed 60 km/h.', motorway);
I('end_motorway', 301, 'End of motorway', 'The motorway ends: the road you join has different rules and you may meet oncoming traffic.', (c) => { motorway(c); stroke(c, [[22, 90], [78, 14]], 6, RED); });
I('motor_only', 302, 'Motor vehicles only', 'Road for motor vehicles only (not in use in the UAE).', (c) => pic.carFront(c, 50, 52, 40, WHITE));
I('end_motor_only', 303, 'End of motor vehicles only', 'End of the motor-vehicles-only road (not in use in the UAE).', (c) => { pic.carFront(c, 50, 52, 40, WHITE); stroke(c, [[22, 90], [78, 14]], 6, RED); });
def('priority_road', 'information', 304, 'diamond', 'Priority road', 'You are on a priority (main) road: traffic joining from side roads must give way to you. Still watch for drivers who pull out.', (ctx) => { shapePath(ctx, 'diamond'); ctx.fillStyle = WHITE; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = BLACK; ctx.stroke(); poly(ctx, [[50, 20], [80, 50], [50, 80], [20, 50]], YELLOW); ctx.lineWidth = 2; ctx.strokeStyle = BLACK; ctx.beginPath(); ctx.moveTo(50, 14); ctx.lineTo(86, 50); ctx.lineTo(50, 86); ctx.lineTo(14, 50); ctx.closePath(); ctx.stroke(); });
def('end_priority_road', 'information', 305, 'diamond', 'End of priority road', 'Your road no longer has priority: the normal rules (give way to the left at unmarked junctions) apply again.', (ctx) => { SIGN_TYPES.priority_road.painter(ctx); for (let k = -2; k <= 2; k++) stroke(ctx, [[30 + k * 5, 30 - k * 5 + 4], [70 + k * 5, 70 - k * 5 + 4]], 2.4, BLACK); });
I('one_way', 306, 'One-way traffic', 'One-way street: traffic may only go in the direction of the arrow. To turn left from a one-way street keep as far left as possible.', (c) => arrow(c, 50, 50, 78, 0, 14));
I('no_through_road', 307, 'No through road', 'Dead end: the road does not lead anywhere (cul-de-sac).', (c) => { rect(c, 44, 34, 12, 54, WHITE); rect(c, 26, 18, 48, 14, RED); });
I('parking', 309, 'Parking', 'Parking place. Park completely inside the bay lines.', (c) => txt(c, 'P', 50, 52, 66, WHITE));
def('signpost', 'information', 310, 'wide', 'Direction signpost', 'Points the way to a place (names in Arabic and English).', (ctx) => { shapePath(ctx, 'wide'); ctx.fillStyle = WHITE; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = BLACK; ctx.stroke(); txt(ctx, 'أبوظبي', 40, 42, 12); txt(ctx, 'Abu Dhabi', 40, 58, 12); stroke(ctx, [[78, 34], [90, 50], [78, 66]], 6); });
def('humps_ahead', 'information', 311, 'rect', 'Speed humps ahead', 'Reduce speed: humped road surface ahead.', (ctx) => { shapePath(ctx, 'rect'); ctx.fillStyle = ORANGE; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = BLACK; ctx.stroke(); txt(ctx, 'هدئ السرعة', 50, 16, 9, WHITE); txt(ctx, 'أمامك مطبات', 50, 28, 9, WHITE); txt(ctx, 'REDUCE SPEED', 50, 46, 7.4, WHITE); txt(ctx, 'HUMPS AHEAD', 50, 58, 7.4, WHITE); c2Humps(ctx); });
function c2Humps(ctx) { ctx.fillStyle = BLACK; ctx.beginPath(); ctx.moveTo(22, 86); ctx.quadraticCurveTo(34, 68, 46, 86); ctx.quadraticCurveTo(58, 68, 70, 86); ctx.lineTo(78, 86); ctx.lineTo(78, 90); ctx.lineTo(22, 90); ctx.closePath(); ctx.fill(); }
def('protect_environment', 'information', 314, 'wide', 'Protect our natural environment', 'Keep the environment clean: no littering.', (ctx) => { shapePath(ctx, 'wide'); ctx.fillStyle = GREEN; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = WHITE; ctx.stroke(); txt(ctx, 'حافظ على البيئة', 50, 38, 11, WHITE); txt(ctx, 'PROTECT OUR ENVIRONMENT', 50, 60, 6.2, WHITE); });
const svc = (sym) => (c) => { rect(c, 26, 22, 48, 48, WHITE); sym(c); };
I('mosque', 315, 'Mosque', 'Mosque nearby.', svc((c) => { rect(c, 34, 46, 32, 20, BLUE); c.fillStyle = BLUE; c.beginPath(); c.arc(50, 46, 11, Math.PI, 0); c.fill(); rect(c, 30, 32, 3, 34, BLUE); rect(c, 67, 32, 3, 34, BLUE); }));
I('emergency_phone', 316, 'Emergency telephone', 'Emergency telephone.', svc((c) => { c.strokeStyle = BLUE; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.arc(54, 46, 15, 2.1, 4.2); c.stroke(); c.lineCap = 'butt'; rect(c, 34, 30, 10, 7, BLUE); rect(c, 34, 55, 10, 7, BLUE); }));
I('information_i', 317, 'Information', 'Tourist or traveller information.', svc((c) => { txt(c, 'i', 50, 48, 40, BLUE, '900'); }));
I('repair', 318, 'Repair shop / garage', 'Vehicle repair workshop.', svc((c) => { c.save(); c.translate(50, 46); c.rotate(-0.7); rect(c, -3.5, -4, 7, 26, BLUE); disc(c, 0, -10, 9, BLUE); rect(c, -3, -20, 6, 9, WHITE); c.restore(); }));
I('fuel', 319, 'Filling station', 'Petrol station. Coming out of it, give way to all traffic (Exit and Entering rule).', svc((c) => { rect(c, 38, 30, 18, 32, BLUE); rect(c, 41, 34, 12, 8, WHITE); stroke(c, [[56, 36], [62, 40], [62, 56]], 3, BLUE); }));
I('police', 320, 'Police station', 'Police station.', svc((c) => { txt(c, 'شرطة', 50, 40, 12, BLUE); txt(c, 'POLICE', 50, 56, 10, BLUE); }));
I('refreshments', 321, 'Refreshments', 'Café or refreshments.', svc((c) => { c.fillStyle = BLUE; c.beginPath(); c.moveTo(36, 40); c.lineTo(60, 40); c.lineTo(56, 58); c.lineTo(40, 58); c.closePath(); c.fill(); stroke(c, [[60, 44], [66, 48], [58, 52]], 3, BLUE); }));
I('restaurant', 322, 'Restaurant', 'Restaurant.', svc((c) => { stroke(c, [[40, 30], [40, 62]], 4, BLUE); stroke(c, [[60, 30], [60, 62]], 4, BLUE); stroke(c, [[36, 30], [36, 40], [44, 40], [44, 30]], 3, BLUE); }));
I('hotel', 323, 'Hotel', 'Hotel.', svc((c) => { rect(c, 32, 50, 36, 8, BLUE); rect(c, 32, 40, 6, 22, BLUE); disc(c, 46, 45, 4, BLUE); rect(c, 52, 42, 16, 8, BLUE); }));
I('picnic', 324, 'Picnic area', 'Picnic area.', svc((c) => { rect(c, 32, 44, 36, 5, BLUE); stroke(c, [[38, 49], [34, 62]], 3, BLUE); stroke(c, [[62, 49], [66, 62]], 3, BLUE); disc(c, 60, 32, 6, BLUE); }));
I('clinic', 325, 'Clinic', 'Medical clinic.', svc((c) => { disc(c, 50, 46, 16, RED); disc(c, 56, 46, 13, WHITE); }));
I('hospital', 326, 'Hospital', 'Hospital nearby. Avoid using the horn.', (c) => { txt(c, 'مستشفى', 50, 16, 10, WHITE); rect(c, 26, 26, 48, 48, WHITE); pic.hospitalH(c, 50, 51, 42, BLUE); txt(c, 'Hospital', 50, 86, 10, WHITE); });
def('brown_tourist', 'information', 328, 'square', 'Tourist / heritage site', 'Tourist attractions and national heritage sites use brown signs with white symbols.', (ctx) => { shapePath(ctx, 'square'); ctx.fillStyle = BROWN; ctx.fill(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; disc(ctx, 50 + 15 * Math.cos(a), 50 + 15 * Math.sin(a), 10, WHITE); } disc(ctx, 50, 50, 8, BROWN); });
const countdown = (n) => (c) => { for (let i = 0; i < n; i++) { const y = 30 + i * 18 - (n - 1) * 9; stroke(c, [[28, y + 14], [72, y - 6]], 8, WHITE); } };
I('countdown_300', 329, 'Countdown marker 300 m', 'About 300 m to the roundabout or exit ahead (three bars).', countdown(3));
I('countdown_200', 330, 'Countdown marker 200 m', 'About 200 m to go (two bars).', countdown(2));
I('countdown_100', 331, 'Countdown marker 100 m', 'About 100 m to go (one bar): be in the right lane and at the right speed.', countdown(1));
def('route_sign', 'information', 333, 'wide', 'Route / multiple route sign', 'Shows which lanes or turns lead to which destinations. Get into the right lane early.', (ctx) => { shapePath(ctx, 'wide'); ctx.fillStyle = NAVY; ctx.fill(); arrow(ctx, 14, 38, 14, 0, 4); txt(ctx, 'Al Khatim الختم', 58, 38, 9, WHITE); bentArrow(ctx, -1, WHITE, 3.5, 16, 70, 60, 8); txt(ctx, 'Al Ain العين', 58, 62, 9, WHITE); });
def('bypass', 'information', 338, 'rect', 'Bypass for heavy vehicles', 'Route for heavy, high, long or wide vehicles.', (ctx) => { P.blueRect(ctx, () => { rect(ctx, 24, 14, 52, 32, WHITE); pic.truck(ctx, 50, 30, 30, BLUE); bentArrow(ctx, 1, WHITE, 6, 42, 86, 62, 22); }); });
def('lane_directions', 'information', 339, 'rect', 'Lane directions', 'Shows the direction each lane leads to (here: left lane left, others ahead / right).', (ctx) => { P.blueRect(ctx, () => { arrow(ctx, 50, 52, 70, 0, 6); bentArrow(ctx, -1, WHITE, 6, 34, 86, 34, 14); bentArrow(ctx, 1, WHITE, 6, 66, 86, 52, 14); }); });
def('lanes_merge', 'information', 340, 'rect', 'Lanes merge ahead', 'Two lanes become one ahead: get in lane in good time and merge in turn (zip principle).', (ctx) => { shapePath(ctx, 'rect'); ctx.fillStyle = WHITE; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = BLACK; ctx.stroke(); stroke(ctx, [[34, 90], [34, 70], [50, 46], [50, 28]], 6); stroke(ctx, [[66, 90], [66, 70], [50, 46]], 6); arrowHead(ctx, 50, 18, 0, 7, BLACK); });
def('bus_stop', 'information', 341, 'wide', 'Bus stop', 'Bus stop: no parking. Buses pulling away from the stop have priority inside the city (Bus rule).', (ctx) => { shapePath(ctx, 'wide'); ctx.fillStyle = WHITE; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = BLACK; ctx.stroke(); txt(ctx, 'موقف الحافلات', 50, 32, 9); pic.bus(ctx, 50, 50, 34); txt(ctx, 'Bus Stop', 50, 70, 9); });
def('i_pedestrian', 'information', 342, 'square', 'Pedestrian crossing (international sign)', 'Pedestrian crossing here. This blue sign is common abroad but, according to the handbook, it is not used in the UAE (the red triangle sign 48 is used instead).', (ctx) => { shapePath(ctx, 'square'); ctx.fillStyle = BLUE; ctx.fill(); poly(ctx, [[50, 12], [90, 84], [10, 84]], WHITE); for (let i = 0; i < 4; i++) rect(ctx, 28 + i * 12, 74, 7, 7, BLACK); pic.person(ctx, 50, 54, 32); });

// ------------------------------------------------------------------------------------------- SUPPLEMENTARY 400-410
def('sup_distance', 'supplementary', 402, 'wide', 'Distance plate', 'The hazard or rule on the sign above starts this far ahead.', (ctx) => P.plate(ctx, () => txt(ctx, '100 m', 50, 51, 22)));
def('sup_stop_200', 'supplementary', 403, 'wide', 'STOP ahead plate', 'A STOP sign and line are this far ahead: be ready to stop.', (ctx) => P.plate(ctx, () => { txt(ctx, 'STOP', 50, 40, 15); txt(ctx, '200 m', 50, 60, 15); }));
def('sup_length', 'supplementary', 401, 'wide', 'Length plate', 'The sign above applies for this distance from the sign.', (ctx) => P.plate(ctx, () => txt(ctx, '0-800 m', 50, 51, 18)));
def('sup_both_sides', 'supplementary', 404, 'wide', 'Applies on both sides', 'The restriction (e.g. no parking) applies on both sides of the sign.', (ctx) => P.plate(ctx, () => { arrow(ctx, 38, 50, 30, -Math.PI / 2, 4, BLACK); arrow(ctx, 62, 50, 30, Math.PI / 2, 4, BLACK); }));
def('chevrons', 'supplementary', 409, 'wide', 'Direction chevrons', 'Sharp bend or junction: the chevrons show which way the road goes. Slow down.', (ctx) => { shapePath(ctx, 'wide'); ctx.fillStyle = WHITE; ctx.fill(); for (let i = 0; i < 4; i++) poly(ctx, [[10 + i * 21, 30], [22 + i * 21, 30], [32 + i * 21, 50], [22 + i * 21, 70], [10 + i * 21, 70], [20 + i * 21, 50]], BLUE); });
def('sup_vehicle', 'supplementary', 408, 'wide', 'Vehicle-type plate', 'The sign above applies only to the vehicle or road user shown (e.g. lorries, disabled permit holders).', (ctx) => { shapePath(ctx, 'wide'); ctx.fillStyle = BLUE; ctx.fill(); rect(ctx, 10, 32, 36, 36, WHITE); pic.truck(ctx, 28, 52, 28, BLUE); rect(ctx, 54, 32, 36, 36, WHITE); disc(ctx, 70, 40, 3.5, BLUE); stroke(ctx, [[70, 44], [70, 54], [78, 54], [80, 62]], 3, BLUE); ctx.strokeStyle = BLUE; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(68, 58, 7, 0.3, 3.6); ctx.stroke(); });

// ------------------------------------------------------------------------------------------- TEMPORARY 500-517
const T = (id, book, name, meaning, en, ar) => def(id, 'temporary', book, 'diamond', name, meaning, (ctx) => P.orangeDiamond(ctx, () => { const lines = en.split('|'); lines.forEach((l, i) => txt(ctx, l, 50, 46 + (i - (lines.length - 1) / 2) * 11, 8.6)); if (ar) txt(ctx, ar, 50, 70, 6.8); }));
T('t_construction', 500, 'Road construction ahead', 'Road works ahead: slow down, follow the temporary signs and orange markings, watch for workers.', 'ROAD|CONSTRUCTION|AHEAD', 'أعمال طريق');
T('t_detour', 501, 'Detour ahead', 'The road is diverted ahead: follow the detour signs.', 'DETOUR|AHEAD', 'تحويلة');
T('t_two_lane', 502, 'Two-lane traffic ahead', 'Two lanes ahead (often with oncoming traffic on the same carriageway).', 'TWO LANE|TRAFFIC|AHEAD', 'مساران');
T('t_single_lane', 503, 'Single lane ahead', 'Only one lane open ahead: merge in turn.', 'SINGLE|LANE|AHEAD', 'مسار واحد');
T('t_left_closed', 504, 'Left lane closed', 'The left lane is closed ahead: move right in good time.', 'LEFT LANE|CLOSED', 'المسار الأيسر مغلق');
T('t_right_closed', 505, 'Right lane closed', 'The right lane is closed ahead: move left in good time.', 'RIGHT LANE|CLOSED', 'المسار الأيمن مغلق');
def('t_keep_right', 'temporary', 506, 'diamond', 'Keep right (road works)', 'Pass the road works on the right.', (ctx) => P.orangeDiamond(ctx, () => { txt(ctx, 'KEEP', 50, 34, 9); txt(ctx, 'RIGHT', 50, 70, 9); arrow(ctx, 50, 52, 36, Math.PI / 2, 6, BLACK); }));
def('t_crossing', 'temporary', 507, 'diamond', 'Crossing ahead (road works)', 'A crossing or junction ahead in the road-works zone.', (ctx) => P.orangeDiamond(ctx, () => { rect(ctx, 46, 24, 8, 52, BLACK); rect(ctx, 24, 46, 52, 8, BLACK); }));
def('t_bend', 'temporary', 509, 'diamond', 'Road shifts right', 'The traffic lane shifts to the right side ahead.', (ctx) => P.orangeDiamond(ctx, () => { stroke(ctx, [[44, 78], [44, 60], [56, 46], [56, 34]], 7); arrowHead(ctx, 56, 26, 0, 8, BLACK); }));
def('t_speed_30', 'temporary', 510, 'rect', 'Speed limit at road works', 'Maximum speed in the road-works zone (here 30 km/h).', (ctx) => { shapePath(ctx, 'rect'); ctx.fillStyle = ORANGE; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = BLACK; ctx.stroke(); rect(ctx, 26, 20, 22, 32, WHITE); rect(ctx, 52, 20, 22, 32, WHITE); txt(ctx, '3', 37, 37, 26); txt(ctx, '0', 63, 37, 26); txt(ctx, 'K.P.H', 50, 72, 14); });
def('t_road_closed', 'temporary', 516, 'wide', 'Road closed', 'The road is closed: follow the diversion.', (ctx) => P.orangeRect(ctx, () => { txt(ctx, 'ROAD CLOSED', 50, 40, 12); txt(ctx, 'الطريق مغلق', 50, 60, 11); }));
def('t_direction', 'temporary', 517, 'wide', 'Direction arrow (road works)', 'Follow the arrow through the road-works zone.', (ctx) => P.orangeRect(ctx, () => arrow(ctx, 50, 50, 70, Math.PI / 2, 12, BLACK)));

// give way (book 28) is a warning-group sign with an inverted triangle
def('give_way', 'warning', 28, 'triangle_down', 'Give way', 'Give way to traffic on the road you are entering or already on the roundabout. Slow down, stop if necessary at the broken line, and go only when it is clear. It cancels the left-hand rule at that junction.', (ctx) => {
  shapePath(ctx, 'triangle_down'); ctx.fillStyle = WHITE; ctx.fill(); ctx.lineWidth = 8.5; ctx.strokeStyle = RED; ctx.lineJoin = 'round'; ctx.stroke();
  txt(ctx, 'أفسح الطريق', 50, 35, 9); txt(ctx, 'GIVE WAY', 50, 48, 9.5);
});

// --------------------------------------------------------------------------------------------- canvas output
export function signCanvas(type, S = 256, opts = {}) {
  const t = SIGN_TYPES[type];
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  if (!t) return c;
  ctx.save(); ctx.scale(S / 100, S / 100);
  if (opts.back) { shapePath(ctx, t.shape); ctx.fillStyle = '#9aa0a6'; ctx.fill(); }
  else t.painter(ctx);
  ctx.restore();
  return c;
}
const urlCache = new Map();
export function signDataURL(type, S = 128) {
  const key = type + '@' + S;
  if (!urlCache.has(key)) urlCache.set(key, signCanvas(type, S).toDataURL());
  return urlCache.get(key);
}
// <img> markup for HTML panels
export function signImg(type, size = 64, cls = 'sign-img') {
  if (!SIGN_TYPES[type]) return '';
  return `<img class="${cls}" src="${signDataURL(type, Math.max(64, size * 2))}" width="${size}" height="${size}" alt="${SIGN_TYPES[type].name.replace(/"/g, '')}"/>`;
}
// Signs for the library and quizzes (speed-limit variants collapsed to one entry)
export function librarySigns(group = null) {
  return SIGN_LIST.filter((s) => !s.variant && (!group || s.group === group)).sort((a, b) => a.book - b.book);
}
