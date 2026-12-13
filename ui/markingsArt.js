// Small top-down illustrations of the handbook's road markings (600-634) for the Learn library.
// Each picture is a patch of asphalt seen from above; traffic in your lane drives UP the picture.
const ASPH = '#4a4d52', WHITE = '#f4f4f0', YELLOW = '#f2c200', ORANGE = '#f08a00', KERB = '#d9d2c3', GREEN = '#7fa651';

function base(ctx, W, H) { ctx.fillStyle = ASPH; ctx.fillRect(0, 0, W, H); }
function line(ctx, x0, y0, x1, y1, w, color = WHITE, dash = null) {
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]);
}
function vdash(ctx, x, w, color, dash, gap, H, off = 0) { line(ctx, x, H, x, 0, w, color, [dash, gap]); void off; }
function kerbs(ctx, W, H, left = true, right = true) { ctx.fillStyle = KERB; if (left) ctx.fillRect(0, 0, 14, H); if (right) ctx.fillRect(W - 14, 0, 14, H); }
function arrowUp(ctx, x, y, h, color = WHITE) { ctx.fillStyle = color; ctx.fillRect(x - 3, y - h / 2 + 10, 6, h - 10); ctx.beginPath(); ctx.moveTo(x, y - h / 2); ctx.lineTo(x + 9, y - h / 2 + 12); ctx.lineTo(x - 9, y - h / 2 + 12); ctx.closePath(); ctx.fill(); }
function car(ctx, x, y, color = '#3d7bd9') { ctx.fillStyle = color; ctx.fillRect(x - 9, y - 16, 18, 32); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(x - 7, y - 11, 14, 7); }

const ART = {
  stop(ctx, W, H) { kerbs(ctx, W, H); line(ctx, W / 2, H, W / 2, 0, 3, WHITE, [14, 10]); line(ctx, W / 2 + 2, 60, W - 14, 60, 9); car(ctx, W * 0.72, 96); ctx.fillStyle = WHITE; ctx.font = 'bold 15px Arial'; ctx.textAlign = 'center'; ctx.fillText('STOP', W * 0.72, 40); },
  giveway(ctx, W, H) { kerbs(ctx, W, H); line(ctx, W / 2, H, W / 2, 0, 3, WHITE, [14, 10]); line(ctx, W / 2 + 2, 60, W - 14, 60, 5, WHITE, [8, 6]); line(ctx, W / 2 + 2, 68, W - 14, 68, 5, WHITE, [8, 6]); triangle(ctx, W * 0.72, 100, 22); },
  zebra(ctx, W, H) { kerbs(ctx, W, H, false, false); for (let x = 12; x < W - 10; x += 22) { ctx.fillStyle = WHITE; ctx.fillRect(x, 40, 12, 60); } },
  cycle(ctx, W, H) { for (const y of [48, 92]) line(ctx, 0, y, W, y, 3, WHITE, [8, 8]); ctx.strokeStyle = WHITE; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(W / 2 - 12, 74, 8, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(W / 2 + 12, 74, 8, 0, 7); ctx.stroke(); line(ctx, W / 2 - 12, 74, W / 2, 62, 2.5); line(ctx, W / 2, 62, W / 2 + 12, 74, 2.5); },
  triangle(ctx, W, H) { kerbs(ctx, W, H); line(ctx, W / 2, H, W / 2, 0, 3, WHITE, [14, 10]); triangle(ctx, W * 0.72, 70, 40); },
  centre(ctx, W, H) { kerbs(ctx, W, H); line(ctx, W / 2, H, W / 2, 0, 3, WHITE, [12, 36]); car(ctx, W * 0.72, 90); car(ctx, W * 0.28, 50, '#c94a3a'); },
  lanes(ctx, W, H) { kerbs(ctx, W, H); line(ctx, W / 2, H, W / 2, 0, 3, WHITE, [12, 20]); arrowUp(ctx, W * 0.3, 80, 50); arrowUp(ctx, W * 0.7, 80, 50); },
  solid(ctx, W, H) { kerbs(ctx, W, H); line(ctx, W / 2, H, W / 2, 0, 4); car(ctx, W * 0.72, 90); car(ctx, W * 0.28, 50, '#c94a3a'); },
  warning(ctx, W, H) { kerbs(ctx, W, H); line(ctx, W / 2, H, W / 2, 0, 3, WHITE, [36, 12]); },
  double(ctx, W, H) { kerbs(ctx, W, H); line(ctx, W / 2 - 4, H, W / 2 - 4, 0, 3); line(ctx, W / 2 + 4, H, W / 2 + 4, 0, 3); },
  direction(ctx, W, H) { kerbs(ctx, W, H); ctx.strokeStyle = WHITE; ctx.lineWidth = 2; ctx.setLineDash([4, 6]); ctx.beginPath(); ctx.moveTo(W * 0.55, H); ctx.quadraticCurveTo(W * 0.55, H * 0.3, W - 14, H * 0.25); ctx.stroke(); ctx.setLineDash([]); },
  edge_broken(ctx, W, H) { kerbs(ctx, W, H, false, true); line(ctx, W - 30, H, W - 30, 0, 3, WHITE, [16, 10]); line(ctx, W / 2, H, W / 2, 0, 3, WHITE, [12, 36]); },
  edge_solid(ctx, W, H) { kerbs(ctx, W, H, false, true); line(ctx, W - 30, H, W - 30, 0, 4); line(ctx, W / 2, H, W / 2, 0, 3, WHITE, [12, 20]); },
  restricted(ctx, W, H) { kerbs(ctx, W, H); ctx.fillStyle = WHITE; ctx.beginPath(); ctx.moveTo(W / 2 - 4, H); ctx.lineTo(W / 2 + 18, H); ctx.lineTo(W / 2 + 2, 30); ctx.closePath(); ctx.fill(); },
  combo_solid(ctx, W, H) { kerbs(ctx, W, H); line(ctx, W / 2 - 4, H, W / 2 - 4, 0, 3, WHITE, [12, 20]); line(ctx, W / 2 + 4, H, W / 2 + 4, 0, 3); car(ctx, W * 0.72, 90); },
  combo_warning(ctx, W, H) { kerbs(ctx, W, H); line(ctx, W / 2 - 4, H, W / 2 - 4, 0, 3, WHITE, [12, 20]); line(ctx, W / 2 + 4, H, W / 2 + 4, 0, 3, WHITE, [30, 10]); },
  combo_warn_solid(ctx, W, H) { kerbs(ctx, W, H); line(ctx, W / 2 - 4, H, W / 2 - 4, 0, 3); line(ctx, W / 2 + 4, H, W / 2 + 4, 0, 3, WHITE, [30, 10]); },
  studs(ctx, W, H) { kerbs(ctx, W, H); for (let y = 8; y < H; y += 24) { ctx.fillStyle = WHITE; ctx.fillRect(W / 2 - 3, y, 6, 6); } for (const x of [40, 64, 88, 112, 136, 160, 184]) { ctx.fillStyle = ORANGE; ctx.fillRect(x, 118, 6, 6); } },
  bus(ctx, W, H) { kerbs(ctx, W, H); line(ctx, W - 70, H, W - 70, 0, 5, WHITE, [20, 10]); ctx.fillStyle = WHITE; ctx.font = 'bold 15px Arial'; ctx.textAlign = 'center'; ctx.fillText('BUS', W - 42, 70); ctx.fillText('ONLY', W - 42, 88); },
  cycle_lane(ctx, W, H) { kerbs(ctx, W, H); ctx.fillStyle = '#2d7d46'; ctx.fillRect(W - 50, 0, 36, H); line(ctx, W - 50, H, W - 50, 0, 3); },
  text(ctx, W, H) { kerbs(ctx, W, H); ctx.fillStyle = WHITE; ctx.font = 'bold 22px Arial'; ctx.textAlign = 'center'; ctx.fillText('SLOW', W / 2, 60); ctx.fillText('KEEP CLEAR', W / 2, 100); },
  arrows(ctx, W, H) { kerbs(ctx, W, H); for (const x of [W / 3, 2 * W / 3]) line(ctx, x, H, x, 0, 3); bentArrow(ctx, W / 6, 100, -1); arrowUp(ctx, W / 2, 85, 60); bentArrow(ctx, 5 * W / 6, 100, 1); },
  merge_arrow(ctx, W, H) { kerbs(ctx, W, H); line(ctx, W / 2, H, W / 2, 0, 3, WHITE, [12, 20]); ctx.strokeStyle = WHITE; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(W * 0.72, H - 10); ctx.quadraticCurveTo(W * 0.72, 50, W * 0.32, 30); ctx.stroke(); ctx.fillStyle = WHITE; ctx.beginPath(); ctx.moveTo(W * 0.27, 26); ctx.lineTo(W * 0.38, 18); ctx.lineTo(W * 0.37, 38); ctx.closePath(); ctx.fill(); },
  speed_lines(ctx, W, H) { kerbs(ctx, W, H); for (let y = 20; y < H - 10; y += 16) line(ctx, 20, y, W - 20, y, 6, YELLOW); },
  temporary(ctx, W, H) { kerbs(ctx, W, H); line(ctx, W / 2, H, W / 2, 0, 3, 'rgba(255,255,255,0.25)', [12, 20]); line(ctx, W * 0.4, H, W * 0.6, 0, 4, ORANGE); for (let y = 6; y < H; y += 20) { ctx.fillStyle = YELLOW; ctx.fillRect(W * 0.4 + (y / H) * W * 0.2 + 10, H - y, 5, 5); } },
  bays(ctx, W, H) { ctx.fillStyle = KERB; ctx.fillRect(0, 0, W, 14); for (let x = 20; x < W; x += 40) line(ctx, x, 14, x, 80, 3); line(ctx, 20, 80, W - 20, 80, 3); car(ctx, 80, 48); },
  disabled(ctx, W, H) { ctx.fillStyle = '#2f62b0'; ctx.fillRect(W / 2 - 40, 20, 80, 100); line(ctx, W / 2 - 40, 20, W / 2 - 40, 120, 3); line(ctx, W / 2 + 40, 20, W / 2 + 40, 120, 3); ctx.strokeStyle = WHITE; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(W / 2, 80, 16, 0.4, 3.6); ctx.stroke(); ctx.fillStyle = WHITE; ctx.beginPath(); ctx.arc(W / 2, 44, 6, 0, 7); ctx.fill(); line(ctx, W / 2, 50, W / 2, 72, 4); line(ctx, W / 2, 72, W / 2 + 16, 72, 4); },
  yellow_broken(ctx, W, H) { kerbs(ctx, W, H, false, true); line(ctx, W - 20, H, W - 20, 0, 5, YELLOW, [14, 10]); },
  yellow_solid(ctx, W, H) { kerbs(ctx, W, H, false, true); line(ctx, W - 20, H, W - 20, 0, 5, YELLOW); ctx.strokeStyle = YELLOW; ctx.lineWidth = 3; ctx.beginPath(); for (let y = 0; y <= H; y += 20) ctx.lineTo(W - 50 + ((y / 20) % 2) * 18, y); ctx.stroke(); },
  box(ctx, W, H) { ctx.fillStyle = KERB; ctx.fillRect(0, 0, 40, 30); ctx.fillRect(W - 40, 0, 40, 30); ctx.fillRect(0, H - 30, 40, 30); ctx.fillRect(W - 40, H - 30, 40, 30); ctx.strokeStyle = YELLOW; ctx.lineWidth = 3; ctx.strokeRect(46, 34, W - 92, H - 68); ctx.save(); ctx.beginPath(); ctx.rect(46, 34, W - 92, H - 68); ctx.clip(); for (let k = -200; k < 400; k += 18) { line(ctx, 46 + k, 34, 46 + k + 140, 174, 2, YELLOW); line(ctx, 46 + k, 174, 46 + k + 140, 34, 2, YELLOW); } ctx.restore(); }
};
function triangle(ctx, x, y, s) { ctx.strokeStyle = WHITE; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - s / 2, y - s * 0.4); ctx.lineTo(x + s / 2, y - s * 0.4); ctx.lineTo(x, y + s * 0.5); ctx.closePath(); ctx.stroke(); }
function bentArrow(ctx, x, y, side) { ctx.strokeStyle = WHITE; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x, y + 20); ctx.lineTo(x, y - 14); ctx.quadraticCurveTo(x, y - 26, x + side * 12, y - 26); ctx.stroke(); ctx.fillStyle = WHITE; ctx.beginPath(); ctx.moveTo(x + side * 22, y - 26); ctx.lineTo(x + side * 11, y - 35); ctx.lineTo(x + side * 11, y - 17); ctx.closePath(); ctx.fill(); }

const cache = new Map();
export function markingDataURL(key, W = 220, H = 140) {
  const k = key + W + 'x' + H;
  if (cache.has(k)) return cache.get(k);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  base(ctx, W, H);
  (ART[key] || (() => {}))(ctx, W, H);
  void vdash; void GREEN;
  const url = c.toDataURL();
  cache.set(k, url);
  return url;
}
