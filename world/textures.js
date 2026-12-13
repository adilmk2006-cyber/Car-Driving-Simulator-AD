// Procedural canvas textures (no external image files needed).
import * as THREE from 'three';
import { makeRng } from '../core/math2d.js';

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

export function asphaltTexture() {
  if (cache.has('asphalt')) return cache.get('asphalt');
  const c = canvas(512, 512), ctx = c.getContext('2d'), rng = makeRng(7);
  ctx.fillStyle = '#4a4b4e'; ctx.fillRect(0, 0, 512, 512);
  noise(ctx, 512, 512, rng, 74, 40, 26000, 2);
  noise(ctx, 512, 512, rng, 60, 30, 9000, 1);
  // a few patches / cracks
  ctx.globalAlpha = 0.08;
  for (let i = 0; i < 18; i++) { ctx.fillStyle = rng() > 0.5 ? '#2b2b2b' : '#6a6a6a'; ctx.beginPath(); ctx.ellipse(rng() * 512, rng() * 512, 20 + rng() * 60, 10 + rng() * 40, rng() * 3, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  const t = finish(c); cache.set('asphalt', t); return t;
}

export function paverTexture() {
  if (cache.has('paver')) return cache.get('paver');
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

export function sandTexture() {
  if (cache.has('sand')) return cache.get('sand');
  const c = canvas(512, 512), ctx = c.getContext('2d'), rng = makeRng(3);
  ctx.fillStyle = '#d8c39a'; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 30000; i++) {
    const v = rng();
    ctx.fillStyle = v > 0.5 ? 'rgba(160,130,90,0.25)' : 'rgba(250,235,200,0.25)';
    ctx.fillRect(rng() * 512, rng() * 512, 2, 2);
  }
  ctx.globalAlpha = 0.07;
  for (let i = 0; i < 40; i++) { ctx.fillStyle = rng() > 0.5 ? '#a08060' : '#f3e2c0'; ctx.beginPath(); ctx.ellipse(rng() * 512, rng() * 512, 40 + rng() * 80, 15 + rng() * 30, rng() * 3, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  const t = finish(c); cache.set('sand', t); return t;
}

export function grassTexture() {
  if (cache.has('grass')) return cache.get('grass');
  const c = canvas(256, 256), ctx = c.getContext('2d'), rng = makeRng(5);
  ctx.fillStyle = '#5f8f3a'; ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 12000; i++) {
    const g = 110 + rng() * 70;
    ctx.fillStyle = `rgba(${(g * 0.5) | 0},${g | 0},${(g * 0.3) | 0},0.6)`;
    ctx.fillRect(rng() * 256, rng() * 256, 1, 2 + rng() * 2);
  }
  const t = finish(c); cache.set('grass', t); return t;
}

// Building facade: window grid. Each texture tile = 1 floor (3.5 m) x 1 bay (4 m).
export function facadeTexture(style = 0) {
  const key = 'facade' + style;
  if (cache.has(key)) return cache.get(key);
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
