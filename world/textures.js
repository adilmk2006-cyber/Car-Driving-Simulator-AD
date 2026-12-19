// Procedural canvas textures (no external image files needed).
import * as THREE from 'three';
import { makeRng } from '../core/math2d.js';
import { GFX } from '../core/gfx.js';

const cache = new Map();

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function finish(c, repeat = true, aniso = 8) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = aniso;
  return t;
}

function noise(ctx, w, h, rng, base, spread, count, size = 1) {
  for (let i = 0; i < count; i++) {
    const v = base + (rng() - 0.5) * spread;
    ctx.fillStyle = `rgb(${v | 0},${v | 0},${(v * 0.98) | 0})`;
    ctx.fillRect(rng() * w, rng() * h, size, size);
  }
}

// ---- detail helpers (seamless: anything that crosses an edge is drawn again on the opposite side) ----
function wrapped(w, h, x, y, r, draw) {
  for (const dx of [0, -w, w]) for (const dy of [0, -h, h]) {
    const X = x + dx, Y = y + dy;
    if (X + r < 0 || X - r > w || Y + r < 0 || Y - r > h) continue;
    draw(X, Y);
  }
}
function blotches(ctx, w, h, rng, n, rMin, rMax, colours, alpha) {
  ctx.save(); ctx.globalAlpha = alpha;
  for (let i = 0; i < n; i++) {
    const x = rng() * w, y = rng() * h, rx = rMin + rng() * (rMax - rMin), ry = rx * (0.4 + rng() * 0.6), a = rng() * 3;
    ctx.fillStyle = colours[Math.floor(rng() * colours.length)];
    wrapped(w, h, x, y, rx, (X, Y) => { ctx.beginPath(); ctx.ellipse(X, Y, rx, ry, a, 0, 7); ctx.fill(); });
  }
  ctx.restore();
}
function speckle(ctx, w, h, rng, n, size, pick) {
  for (let i = 0; i < n; i++) { ctx.fillStyle = pick(rng()); ctx.fillRect(rng() * w, rng() * h, size, size); }
}
const hi = () => GFX.pbr; // higher-resolution textures with physically based shading

export function asphaltTexture() {
  if (cache.has('asphalt')) return cache.get('asphalt');
  const S = hi() ? 1024 : 512, k = S / 512;
  const c = canvas(S, S), ctx = c.getContext('2d'), rng = makeRng(7);
  if (!hi()) {
    ctx.fillStyle = '#4a4b4e'; ctx.fillRect(0, 0, 512, 512);
    noise(ctx, 512, 512, rng, 74, 40, 26000, 2);
    noise(ctx, 512, 512, rng, 60, 30, 9000, 1);
    ctx.globalAlpha = 0.08;
    for (let i = 0; i < 18; i++) { ctx.fillStyle = rng() > 0.5 ? '#2b2b2b' : '#6a6a6a'; ctx.beginPath(); ctx.ellipse(rng() * 512, rng() * 512, 20 + rng() * 60, 10 + rng() * 40, rng() * 3, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    const t = finish(c); cache.set('asphalt', t); return t;
  }
  // sun-bleached asphalt: grey binder, light aggregate, darker patches and a few sealed cracks
  ctx.fillStyle = '#505155'; ctx.fillRect(0, 0, S, S);
  blotches(ctx, S, S, rng, 26, 60 * k, 180 * k, ['#45464a', '#5b5c5f', '#4c4b4b'], 0.35);
  speckle(ctx, S, S, rng, 90000, 2, (v) => { const g = 62 + v * 46; return `rgb(${g | 0},${g | 0},${(g + 2) | 0})`; });
  speckle(ctx, S, S, rng, 60000, 1, (v) => { const g = 40 + v * 70; return `rgb(${g | 0},${g | 0},${g | 0})`; });
  speckle(ctx, S, S, rng, 9000, 2, (v) => (v > 0.5 ? 'rgba(150,147,140,0.7)' : 'rgba(118,116,112,0.7)'));
  blotches(ctx, S, S, rng, 10, 8 * k, 26 * k, ['#2c2d30'], 0.22); // oil / tar spots
  ctx.save(); ctx.strokeStyle = 'rgba(30,30,32,0.28)'; ctx.lineWidth = 1.3 * k; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) { // sealed cracks (faint: the texture repeats every few metres)
    let x = rng() * S, y = rng() * S; ctx.beginPath(); ctx.moveTo(x, y);
    for (let j = 0; j < 9; j++) { x += (rng() - 0.5) * 50 * k; y += (rng() - 0.3) * 40 * k; ctx.lineTo(Math.max(4, Math.min(S - 4, x)), Math.max(4, Math.min(S - 4, y))); }
    ctx.stroke();
  }
  ctx.restore();
  const t = finish(c, true, GFX.aniso); cache.set('asphalt', t); return t;
}
// roughness map for the asphalt (worn aggregate is a little smoother, tar spots smoother still)
export function asphaltSurface() {
  if (!hi()) return { roughness: 0.92 };
  if (!cache.has('asphaltR')) {
    const S = 512, c = canvas(S, S), ctx = c.getContext('2d'), rng = makeRng(8);
    ctx.fillStyle = 'rgb(232,232,232)'; ctx.fillRect(0, 0, S, S);
    speckle(ctx, S, S, rng, 30000, 2, (v) => { const g = 190 + v * 65; return `rgb(${g | 0},${g | 0},${g | 0})`; });
    blotches(ctx, S, S, rng, 14, 30, 90, ['rgb(205,205,205)'], 0.5);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = GFX.aniso;
    cache.set('asphaltR', t);
  }
  return { roughness: 1.0, roughnessMap: cache.get('asphaltR') };
}

export function paverTexture() {
  if (cache.has('paver')) return cache.get('paver');
  if (!hi()) {
    const c = canvas(256, 256), ctx = c.getContext('2d'), rng = makeRng(11);
    ctx.fillStyle = '#c9b99a'; ctx.fillRect(0, 0, 256, 256);
    const s = 32;
    for (let y = 0; y < 256; y += s) for (let x = 0; x < 256; x += s) {
      const v = 190 + (rng() - 0.5) * 30;
      ctx.fillStyle = `rgb(${v | 0},${(v * 0.93) | 0},${(v * 0.78) | 0})`;
      ctx.fillRect(x + 1, y + 1, s - 2, s - 2);
    }
    noise(ctx, 256, 256, rng, 170, 50, 3000, 1);
    const t = finish(c); cache.set('paver', t); return t;
  }
  // interlocking rectangular pavers in a herringbone-like running bond, two tones, sandy joints
  const S = 512, c = canvas(S, S), ctx = c.getContext('2d'), rng = makeRng(11);
  ctx.fillStyle = '#a89a80'; ctx.fillRect(0, 0, S, S); // joint colour
  const bw = 64, bh = 32;
  for (let row = 0; row < S / bh; row++) {
    const off = (row % 2) * bw / 2;
    for (let x = -bw; x < S + bw; x += bw) {
      const v = 196 + (rng() - 0.5) * 26, tone = rng() < 0.18 ? 0.9 : 1;
      ctx.fillStyle = `rgb(${(v * tone) | 0},${(v * 0.92 * tone) | 0},${(v * 0.8 * tone) | 0})`;
      const X = x + off, Y = row * bh;
      ctx.fillRect(X + 1.5, Y + 1.5, bw - 3, bh - 3);
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(X + 1.5, Y + 1.5, bw - 3, 3); // bevel highlight
      ctx.fillStyle = 'rgba(0,0,0,0.07)'; ctx.fillRect(X + 1.5, Y + bh - 4.5, bw - 3, 3);
    }
  }
  speckle(ctx, S, S, rng, 14000, 1, (v) => `rgba(${(140 + v * 80) | 0},${(130 + v * 70) | 0},${(105 + v * 60) | 0},0.5)`);
  blotches(ctx, S, S, rng, 12, 20, 60, ['#8f826c', '#e2d6bd'], 0.08);
  const t = finish(c, true, GFX.aniso); cache.set('paver', t); return t;
}

export function sandTexture() {
  if (cache.has('sand')) return cache.get('sand');
  const S = hi() ? 1024 : 512, k = S / 512;
  const c = canvas(S, S), ctx = c.getContext('2d'), rng = makeRng(3);
  ctx.fillStyle = '#d8c39a'; ctx.fillRect(0, 0, S, S);
  if (hi()) blotches(ctx, S, S, rng, 30, 70 * k, 200 * k, ['#cdb68b', '#e2cfa8', '#c9ae84'], 0.35);
  for (let i = 0; i < 30000 * k * k; i++) {
    const v = rng();
    ctx.fillStyle = v > 0.5 ? 'rgba(160,130,90,0.25)' : 'rgba(250,235,200,0.25)';
    ctx.fillRect(rng() * S, rng() * S, 2, 2);
  }
  ctx.globalAlpha = 0.07;
  for (let i = 0; i < 40; i++) { ctx.fillStyle = rng() > 0.5 ? '#a08060' : '#f3e2c0'; const x = rng() * S, y = rng() * S, rx = (40 + rng() * 80) * k, ry = (15 + rng() * 30) * k, a = rng() * 3; wrapped(S, S, x, y, rx, (X, Y) => { ctx.beginPath(); ctx.ellipse(X, Y, rx, ry, a, 0, 7); ctx.fill(); }); }
  ctx.globalAlpha = 1;
  if (hi()) { // faint wind ripples
    ctx.save(); ctx.strokeStyle = 'rgba(150,120,80,0.10)'; ctx.lineWidth = 2 * k;
    for (let y = 0; y < S; y += 9 * k) { ctx.beginPath(); for (let x = 0; x <= S; x += 16) ctx.lineTo(x, y + Math.sin(x / S * Math.PI * 4 + y * 0.05) * 4 * k); ctx.stroke(); }
    ctx.restore();
  }
  const t = finish(c, true, GFX.aniso); cache.set('sand', t); return t;
}

export function grassTexture() {
  if (cache.has('grass')) return cache.get('grass');
  const S = hi() ? 512 : 256;
  const c = canvas(S, S), ctx = c.getContext('2d'), rng = makeRng(5);
  ctx.fillStyle = hi() ? '#567f34' : '#5f8f3a'; ctx.fillRect(0, 0, S, S);
  if (hi()) blotches(ctx, S, S, rng, 30, 20, 70, ['#4b7330', '#6a9540', '#7a8f45'], 0.35);
  for (let i = 0; i < 12000 * (S / 256) ** 2; i++) {
    const g = 110 + rng() * 70;
    ctx.fillStyle = `rgba(${(g * 0.5) | 0},${g | 0},${(g * 0.3) | 0},0.6)`;
    ctx.fillRect(rng() * S, rng() * S, 1, 2 + rng() * 2);
  }
  const t = finish(c, true, GFX.aniso); cache.set('grass', t); return t;
}

// Building facade: window grid. Each texture tile = 1 floor (3.5 m) x 1 bay (4 m).
export function facadeTexture(style = 0) {
  const key = 'facade' + style;
  if (cache.has(key)) return cache.get(key);
  if (hi()) { const t = facadeHi(style); cache.set(key, t); return t; }
  const c = canvas(128, 112), ctx = c.getContext('2d'), rng = makeRng(20 + style);
  const walls = ['#e8dcc4', '#d9c9a8', '#f1ede4', '#c8c2b8', '#bfd3dc'];
  ctx.fillStyle = walls[style % walls.length]; ctx.fillRect(0, 0, 128, 112);
  if (style === 4) {
    // glass curtain wall
    const g = ctx.createLinearGradient(0, 0, 128, 112); g.addColorStop(0, '#6f97ad'); g.addColorStop(1, '#3d6074');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 112);
    ctx.strokeStyle = 'rgba(220,230,235,0.7)'; ctx.lineWidth = 3; ctx.strokeRect(0, 0, 128, 112);
    ctx.beginPath(); ctx.moveTo(64, 0); ctx.lineTo(64, 112); ctx.stroke();
  } else {
    const win = ['#3d5564', '#2f4450', '#4b6573'][style % 3];
    ctx.fillStyle = win;
    if (style === 1) { // mashrabiya-like screens
      ctx.fillRect(18, 18, 92, 66);
      ctx.strokeStyle = 'rgba(210,190,150,0.9)'; ctx.lineWidth = 2;
      for (let i = 18; i < 110; i += 9) { ctx.beginPath(); ctx.moveTo(i, 18); ctx.lineTo(i + 20, 84); ctx.stroke(); ctx.beginPath(); ctx.moveTo(i + 20, 18); ctx.lineTo(i, 84); ctx.stroke(); }
    } else {
      ctx.fillRect(14, 22, 44, 60); ctx.fillRect(70, 22, 44, 60);
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(14, 22, 44, 10); ctx.fillRect(70, 22, 44, 10);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0, 100, 128, 12);
  }
  noise(ctx, 128, 112, rng, 128, 60, 400, 1);
  const t = finish(c); cache.set(key, t); return t;
}

// Road-marking atlas: 16 cells of 128x256 (portrait: long axis = driving direction, top = far end).
export const MARK_CELLS = { straight: 0, right: 1, left: 2, uturn: 3, straight_right: 4, left_uturn: 5, straight_left: 6, STOP: 7, sp40: 8, sp60: 9, sp80: 10, sp100: 11, sp120: 12, sp140: 13, KEEP: 14, triangle: 15 };
export function markingAtlas() {
  if (cache.has('atlas')) return cache.get('atlas');
  const CW = 128, CH = 256, c = canvas(CW * 16, CH), ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  const white = '#f4f4f0';
  const arrow = (cx, kind) => {
    ctx.save(); ctx.translate(cx, 0); ctx.fillStyle = white; ctx.strokeStyle = white; ctx.lineCap = 'butt';
    const shaft = (x, y0, y1) => { ctx.fillRect(x - 9, y1, 18, y0 - y1); };
    const head = (x, y, dir) => { // dir: up / left / right / down
      ctx.beginPath();
      if (dir === 'up') { ctx.moveTo(x, y - 46); ctx.lineTo(x - 30, y); ctx.lineTo(x + 30, y); }
      if (dir === 'right') { ctx.moveTo(x + 40, y); ctx.lineTo(x, y - 26); ctx.lineTo(x, y + 26); }
      if (dir === 'left') { ctx.moveTo(x - 40, y); ctx.lineTo(x, y - 26); ctx.lineTo(x, y + 26); }
      if (dir === 'down') { ctx.moveTo(x, y + 40); ctx.lineTo(x - 26, y); ctx.lineTo(x + 26, y); }
      ctx.closePath(); ctx.fill();
    };
    const turn = (side) => { // side=1 right, -1 left
      shaft(64, 250, 120);
      ctx.lineWidth = 18; ctx.beginPath(); ctx.moveTo(64, 128); ctx.quadraticCurveTo(64, 92, 64 + side * 26, 92); ctx.stroke();
      head(64 + side * 24, 92, side > 0 ? 'right' : 'left');
    };
    if (kind === 'straight') { shaft(64, 250, 60); head(64, 64, 'up'); }
    if (kind === 'right') turn(1);
    if (kind === 'left') turn(-1);
    if (kind === 'uturn') {
      shaft(84, 250, 110); ctx.lineWidth = 18; ctx.beginPath(); ctx.arc(64, 110, 20, 0, Math.PI, true); ctx.stroke();
      ctx.fillRect(35, 110, 18, 40); head(44, 150, 'down');
    }
    if (kind === 'straight_right') { shaft(52, 250, 60); head(52, 64, 'up'); ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(52, 170); ctx.quadraticCurveTo(52, 140, 84, 140); ctx.stroke(); head(84, 140, 'right'); }
    if (kind === 'straight_left') { shaft(76, 250, 60); head(76, 64, 'up'); ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(76, 170); ctx.quadraticCurveTo(76, 140, 44, 140); ctx.stroke(); head(44, 140, 'left'); }
    if (kind === 'left_uturn') {
      shaft(80, 250, 120); ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(80, 128); ctx.quadraticCurveTo(80, 96, 54, 96); ctx.stroke(); head(54, 96, 'left');
      ctx.beginPath(); ctx.arc(64, 190, 16, 0, Math.PI, true); ctx.stroke(); ctx.fillRect(40, 190, 16, 26); head(48, 214, 'down');
    }
    ctx.restore();
  };
  ['straight', 'right', 'left', 'uturn', 'straight_right', 'left_uturn', 'straight_left'].forEach((k, i) => arrow(i * CW, k));
  // STOP text (stretched vertically so it reads correctly when seen at a shallow angle)
  const text = (cell, txt, color = white, bg = null) => {
    ctx.save(); ctx.translate(cell * CW + CW / 2, CH / 2);
    if (bg) { ctx.fillStyle = bg; ctx.fillRect(-56, -110, 112, 220); }
    ctx.scale(1, 2.6); ctx.fillStyle = color; ctx.font = 'bold 46px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(txt, 0, 0); ctx.restore();
  };
  text(MARK_CELLS.STOP, 'STOP');
  // red speed-limit markings painted on the road
  [['sp40', '40'], ['sp60', '60'], ['sp80', '80'], ['sp100', '100'], ['sp120', '120'], ['sp140', '140']].forEach(([k, v]) => {
    const cell = MARK_CELLS[k];
    ctx.save(); ctx.translate(cell * CW + CW / 2, CH / 2);
    ctx.fillStyle = '#c8102e'; ctx.fillRect(-58, -120, 116, 240);
    ctx.strokeStyle = white; ctx.lineWidth = 6; ctx.strokeRect(-50, -112, 100, 224);
    ctx.scale(1, 2.4); ctx.fillStyle = white; ctx.font = `bold ${v.length > 2 ? 40 : 52}px Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(v, 0, 0); ctx.restore();
  });
  text(MARK_CELLS.KEEP, 'KEEP');
  // give-way triangle (point towards the driver = bottom)
  ctx.save(); ctx.translate(MARK_CELLS.triangle * CW + CW / 2, 0); ctx.strokeStyle = white; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.moveTo(-44, 20); ctx.lineTo(44, 20); ctx.lineTo(0, 236); ctx.closePath(); ctx.stroke(); ctx.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  cache.set('atlas', t); return t;
}

// ---------------------------------------------------------------- detailed facades (medium / high quality)
// Each style is drawn twice on the same layout: a colour texture and a surface texture whose green channel is
// roughness and blue channel metalness (three.js reads them from those channels), so the windows are glossy and
// reflect the sky while the walls stay matte.
const FW = 256, FH = 224; // 4 m x 3.5 m
function facadeLayers(style, colour) {
  const c = canvas(FW, FH), ctx = c.getContext('2d'), rng = makeRng(40 + style);
  // surface helper: paint the same rectangles into the roughness/metalness canvas
  const sc = colour ? null : ctx;
  const R = (rough, metal) => `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`;
  const fill = (col, sur, x, y, w, h) => { ctx.fillStyle = colour ? col : sur; ctx.fillRect(x, y, w, h); };
  const glass = (x, y, w, h) => {
    if (colour) {
      const g = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
      g.addColorStop(0, '#8aa4b2'); g.addColorStop(0.45, '#56707f'); g.addColorStop(1, '#2f4350');
      ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.beginPath(); ctx.moveTo(x + w * 0.15, y); ctx.lineTo(x + w * 0.45, y); ctx.lineTo(x + w * 0.1, y + h); ctx.lineTo(x, y + h * 0.8); ctx.closePath(); ctx.fill();
    } else { ctx.fillStyle = R(0.06, 0.85); ctx.fillRect(x, y, w, h); }
  };
  const walls = ['#e6d9bf', '#d8c6a2', '#f0ebe1', '#c9c3b9', '#b9ccd6'];
  fill(walls[style], R(0.88, 0), 0, 0, FW, FH);
  if (colour) { // plaster / stone variation
    speckle(ctx, FW, FH, rng, 2600, 1, (v) => (v > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(90,70,40,0.08)'));
  }
  if (style === 0) {
    // stone facade, two punched windows per bay with light surrounds, sills and an aluminium mullion
    for (const x0 of [26, 142]) {
      fill('#f2e8d4', R(0.8, 0), x0 - 8, 32, 104, 158);           // surround
      fill('rgba(60,45,25,0.35)', R(0.8, 0), x0, 40, 88, 6);       // recess shadow (top)
      glass(x0, 46, 88, 136);
      fill('#a7adb2', R(0.4, 0.8), x0 + 42, 46, 4, 136);           // mullion
      fill('#a7adb2', R(0.4, 0.8), x0, 100, 88, 3);                // transom
      fill('#f7efe0', R(0.75, 0), x0 - 12, 184, 112, 8);           // sill
      fill('rgba(60,45,25,0.25)', R(0.85, 0), x0 - 12, 192, 112, 4);
    }
    fill('rgba(0,0,0,0.10)', R(0.9, 0), 0, FH - 12, FW, 12);         // floor band
  } else if (style === 1) {
    // sand-coloured wall with mashrabiya screens over the windows
    fill('#c7b38c', R(0.85, 0), 14, 24, 228, 170);
    glass(20, 30, 216, 158);
    if (colour) {
      ctx.strokeStyle = '#d9c59c'; ctx.lineWidth = 4;
      for (let i = -160; i < 260; i += 18) { ctx.beginPath(); ctx.moveTo(20 + i, 30); ctx.lineTo(20 + i + 158, 188); ctx.stroke(); ctx.beginPath(); ctx.moveTo(20 + i + 158, 30); ctx.lineTo(20 + i, 188); ctx.stroke(); }
      ctx.fillStyle = '#d9c59c'; ctx.fillRect(20, 30, 216, 5); ctx.fillRect(20, 183, 216, 5); ctx.fillRect(126, 30, 5, 158);
    } else {
      ctx.strokeStyle = R(0.8, 0); ctx.lineWidth = 4;
      for (let i = -160; i < 260; i += 18) { ctx.beginPath(); ctx.moveTo(20 + i, 30); ctx.lineTo(20 + i + 158, 188); ctx.stroke(); ctx.beginPath(); ctx.moveTo(20 + i + 158, 30); ctx.lineTo(20 + i, 188); ctx.stroke(); }
    }
    fill('rgba(0,0,0,0.12)', R(0.9, 0), 0, FH - 10, FW, 10);
  } else if (style === 2) {
    // white modern block with continuous ribbon windows
    glass(0, 52, FW, 116);
    for (let x = 0; x < FW; x += 64) fill('#cfd3d6', R(0.35, 0.8), x, 52, 4, 116);
    fill('#ffffff', R(0.7, 0), 0, 168, FW, 6);
    fill('rgba(0,0,0,0.08)', R(0.8, 0), 0, 174, FW, 4);
  } else if (style === 3) {
    // grey stone tower: floor-to-ceiling glass and a balcony slab with glass balustrade
    glass(18, 14, 220, 178);
    fill('#8e969c', R(0.35, 0.8), 18, 14, 220, 4); fill('#8e969c', R(0.35, 0.8), 92, 14, 4, 178); fill('#8e969c', R(0.35, 0.8), 164, 14, 4, 178);
    fill('#dcd6cc', R(0.8, 0), 0, 192, FW, 12);                    // balcony slab
    fill('rgba(40,40,40,0.25)', R(0.85, 0), 0, 204, FW, 5);
    if (colour) { ctx.fillStyle = 'rgba(200,225,235,0.35)'; ctx.fillRect(8, 160, 240, 32); ctx.fillStyle = '#9aa1a6'; ctx.fillRect(8, 158, 240, 3); }
    else { ctx.fillStyle = R(0.1, 0.5); ctx.fillRect(8, 160, 240, 32); }
  } else {
    // glass curtain wall with spandrel panels and mullions
    glass(0, 0, FW, FH - 30);
    fill('#3b5260', R(0.3, 0.75), 0, FH - 30, FW, 30);             // spandrel
    for (let x = 0; x < FW; x += 64) fill('#c4ccd1', R(0.3, 0.85), x, 0, 3, FH);
    fill('#c4ccd1', R(0.3, 0.85), 0, FH - 31, FW, 3);
  }
  return c;
}
function facadeHi(style) {
  const t = finish(facadeLayers(style, true), true, GFX.aniso);
  return t;
}
export function facadeSurface(style = 0) {
  if (!hi()) return { roughness: 0.9 };
  const key = 'facadeS' + style;
  if (!cache.has(key)) { const t = new THREE.CanvasTexture(facadeLayers(style, false)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = GFX.aniso; cache.set(key, t); }
  const t = cache.get(key);
  return { roughness: 1, metalness: 1, roughnessMap: t, metalnessMap: t };
}

// Ground-floor shopfronts: an atlas of 8 bays (4 m x 3.5 m each), six shops and two building lobbies.
export const SHOP_VARIANTS = 8;
const SHOPS = [
  ['SUPERMARKET', 'سوبر ماركت', '#1f7a3a'], ['PHARMACY', 'صيدلية', '#0f7f86'], ['CAFE', 'مقهى', '#6b3d22'],
  null, ['BAKERY', 'مخبز', '#b4512a'], ['LAUNDRY', 'مغسلة', '#2a5ea8'], null, ['MOBILE PHONES', 'هواتف', '#c23a33']
];
function shopLayers(colour) {
  const W = FW * SHOP_VARIANTS, c = canvas(W, FH), ctx = c.getContext('2d'), rng = makeRng(91);
  const R = (rough, metal) => `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`;
  const fill = (col, sur, x, y, w, h) => { ctx.fillStyle = colour ? col : sur; ctx.fillRect(x, y, w, h); };
  SHOPS.forEach((shop, i) => {
    const x0 = i * FW;
    fill('#d9cdb4', R(0.85, 0), x0, 0, FW, FH);
    if (!shop) { // lobby: stone cladding, glass doors, canopy
      fill('#cbbd9f', R(0.8, 0), x0, 0, FW, FH);
      for (let y = 0; y < FH; y += 28) fill('rgba(0,0,0,0.06)', R(0.8, 0), x0, y, FW, 2);
      fill('#3a4650', R(0.08, 0.85), x0 + 70, 70, 116, 154);
      fill('#b8bec2', R(0.3, 0.9), x0 + 126, 70, 4, 154);
      fill('#b8bec2', R(0.3, 0.9), x0 + 66, 66, 124, 5);
      fill('#5b5f63', R(0.4, 0.7), x0 + 50, 52, 156, 12);              // canopy
      if (colour) { ctx.fillStyle = '#f4f1ea'; ctx.font = 'bold 15px Arial, Tahoma, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(i === 3 ? 'RESIDENCE  سكن' : 'OFFICES  مكاتب', x0 + 128, 44); }
      return;
    }
    const [en, ar, col] = shop;
    fill(col, R(0.45, 0), x0, 8, FW, 46);                               // sign board
    if (colour) {
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 18px Arial, Tahoma, sans-serif'; ctx.fillText(ar, x0 + 128, 21);
      ctx.font = 'bold 15px Arial, sans-serif'; ctx.fillText(en, x0 + 128, 42);
    }
    fill('#9aa1a6', R(0.35, 0.9), x0 + 6, 60, FW - 12, 164);           // aluminium frame
    // storefront glass with a hint of shelves / tables behind
    if (colour) {
      const g = ctx.createLinearGradient(0, 64, 0, 220); g.addColorStop(0, '#4b5a63'); g.addColorStop(1, '#25303a');
      ctx.fillStyle = g; ctx.fillRect(x0 + 12, 66, FW - 24, 152);
      for (let k = 0; k < 4; k++) { ctx.fillStyle = `rgba(${150 + rng() * 80 | 0},${120 + rng() * 80 | 0},${80 + rng() * 60 | 0},0.35)`; ctx.fillRect(x0 + 20 + k * 56, 120 + rng() * 30, 40, 50); }
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.moveTo(x0 + 40, 66); ctx.lineTo(x0 + 90, 66); ctx.lineTo(x0 + 40, 218); ctx.lineTo(x0 + 12, 218); ctx.closePath(); ctx.fill();
    } else fill('', R(0.06, 0.85), x0 + 12, 66, FW - 24, 152);
    fill('#9aa1a6', R(0.35, 0.9), x0 + 150, 66, 4, 152);               // door frame
    fill('#9aa1a6', R(0.35, 0.9), x0 + 12, 140, FW - 24, 3);
    fill('#6f7478', R(0.6, 0.3), x0 + 6, FH - 8, FW - 12, 8);          // kick plate
  });
  return c;
}
export function shopTexture() {
  if (cache.has('shops')) return cache.get('shops');
  const t = finish(shopLayers(true), false, GFX.aniso); cache.set('shops', t); return t;
}
export function shopSurface() {
  if (!cache.has('shopsS')) { const t = new THREE.CanvasTexture(shopLayers(false)); t.anisotropy = GFX.aniso; cache.set('shopsS', t); }
  const t = cache.get('shopsS');
  return { roughness: 1, metalness: 1, roughnessMap: t, metalnessMap: t };
}

// flat roofs: light concrete with bitumen patches and joints (world-space UVs, 1 tile = 8 m)
export function roofTexture() {
  if (cache.has('roof')) return cache.get('roof');
  const S = 256, c = canvas(S, S), ctx = c.getContext('2d'), rng = makeRng(13);
  ctx.fillStyle = '#cfc8bb'; ctx.fillRect(0, 0, S, S);
  blotches(ctx, S, S, rng, 16, 14, 40, ['#b9b2a6', '#ddd6ca', '#a9a296'], 0.35);
  speckle(ctx, S, S, rng, 6000, 1, (v) => `rgba(${(120 + v * 100) | 0},${(115 + v * 95) | 0},${(105 + v * 90) | 0},0.5)`);
  ctx.fillStyle = 'rgba(0,0,0,0.10)'; for (let i = 0; i < S; i += 64) { ctx.fillRect(i, 0, 2, S); ctx.fillRect(0, i, S, 2); }
  const t = finish(c, true, GFX.aniso); cache.set('roof', t); return t;
}

// distant towers: a dense grid of windows that reads as a city skyline in the haze (one texture per face, stretched)
export function skylineTexture() {
  if (cache.has('skyline')) return cache.get('skyline');
  const c = canvas(128, 512), ctx = c.getContext('2d'), rng = makeRng(17);
  ctx.fillStyle = '#d6d2ca'; ctx.fillRect(0, 0, 128, 512);
  for (let y = 4; y < 512; y += 10) for (let x = 4; x < 128; x += 12) {
    const v = 70 + rng() * 50; ctx.fillStyle = `rgb(${v | 0},${(v + 14) | 0},${(v + 26) | 0})`; ctx.fillRect(x, y, 8, 6);
  }
  const t = finish(c, false, GFX.aniso); cache.set('skyline', t); return t;
}

// palm frond atlas (RGBA): left 3/4 a frond with leaflets on a transparent background, right 1/4 solid green-brown
// for the crown's core. V runs from the frond base (0) to the tip (1).
export function frondTexture() {
  if (cache.has('frond')) return cache.get('frond');
  const W = 128, H = 256, c = canvas(W, H), ctx = c.getContext('2d'), rng = makeRng(31);
  ctx.clearRect(0, 0, W, H);
  const FW2 = 96, cx = FW2 / 2;
  // leaflets: pairs of thin blades angled towards the tip, shorter near the tip
  for (let y = H - 10; y > 6; y -= 4) {
    const t = 1 - y / H; // 0 at base (bottom of canvas = v 0) .. 1 at tip
    const len = (FW2 / 2 - 4) * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95)) * (0.85 + rng() * 0.15);
    for (const s of [-1, 1]) {
      const g = 95 + rng() * 45;
      ctx.strokeStyle = `rgb(${(g * 0.45) | 0},${g | 0},${(g * 0.32) | 0})`; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(cx + s * len, y - len * 0.55); ctx.stroke();
    }
  }
  ctx.strokeStyle = '#b5b66a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, H); ctx.lineTo(cx, 4); ctx.stroke(); // rib
  // solid core
  const g = ctx.createLinearGradient(FW2, 0, W, H); g.addColorStop(0, '#5a5a2e'); g.addColorStop(1, '#6e5634');
  ctx.fillStyle = g; ctx.fillRect(FW2, 0, W - FW2, H);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = GFX.aniso;
  cache.set('frond', t); return t;
}
// date-palm trunk: grey-brown with the diamond pattern left by old leaf bases
export function trunkTexture() {
  if (cache.has('trunk')) return cache.get('trunk');
  const c = canvas(64, 64), ctx = c.getContext('2d'), rng = makeRng(33);
  ctx.fillStyle = '#7d6446'; ctx.fillRect(0, 0, 64, 64);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 5; col++) {
    const x = col * 16 + (row % 2) * 8, y = row * 16;
    const v = 100 + rng() * 40;
    ctx.fillStyle = `rgb(${v | 0},${(v * 0.8) | 0},${(v * 0.58) | 0})`;
    ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.lineTo(x + 7, y + 9); ctx.lineTo(x, y + 15); ctx.lineTo(x - 7, y + 9); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(40,28,15,0.5)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  const t = finish(c, true, GFX.aniso); t.repeat.set(3, 26); cache.set('trunk', t); return t;
}
