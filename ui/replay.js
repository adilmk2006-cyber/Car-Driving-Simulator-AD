// Top-down replay of the last 10 seconds: your path (blue -> red), the correct path (green dashed),
// other vehicles, pedestrians and the traffic lights as they were.
import { drawMap, SIG_COLORS, signalMarkers } from './mapRender.js';
import { esc } from './toasts.js';

export class ReplayViewer {
  constructor(overlay, net, map) {
    this.overlay = overlay; this.net = net; this.map = map;
    this.markers = signalMarkers(net);
    this.raf = null;
  }

  open(rep, { title = 'Replay: last 10 seconds', note = '', onClose } = {}) {
    const frames = rep.frames;
    if (!frames || frames.length < 2) { onClose && onClose(); return; }
    this.close(false);
    this.onClose = onClose;
    const correct = rep.correct || null;
    this.overlay.innerHTML = `<div class="panel replay-wrap">
      <h1>${esc(title)}</h1>
      ${note ? `<div class="sub">${esc(note)}</div>` : ''}
      <canvas id="replay-canvas" width="1000" height="620"></canvas>
      <div class="replay-legend">
        <span style="--c:#2f9bff">Your path</span>
        ${correct && (correct.path || correct.stopAt) ? '<span style="--c:#2bd95a">Correct path / stop position</span>' : ''}
        <span style="--c:#e8eef7">Other vehicles</span>
        <span style="--c:#ffe14d">Pedestrians</span>
        <span style="--c:#ff3b30">Moment of the violation</span>
      </div>
      ${correct && correct.note ? `<div class="info-box">${esc(correct.note)}</div>` : ''}
      <div class="replay-controls">
        <button class="btn" data-a="play">⏸ Pause</button>
        <input type="range" min="0" max="1000" value="0" id="replay-scrub" />
        <span id="replay-time" class="muted" style="min-width:110px"></span>
        <select id="replay-speed" class="btn"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select>
        <button class="btn primary" data-a="close">Close (Esc)</button>
      </div></div>`;
    this.overlay.classList.remove('hidden');
    const cv = this.overlay.querySelector('#replay-canvas');
    const ctx = cv.getContext('2d');
    const scrub = this.overlay.querySelector('#replay-scrub');
    const tLabel = this.overlay.querySelector('#replay-time');
    const speedSel = this.overlay.querySelector('#replay-speed');
    const playBtn = this.overlay.querySelector('[data-a=play]');
    const t0 = frames[0].t, t1 = frames[frames.length - 1].t, tEv = rep.tEvent ?? t1;
    // view box
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    const ext = (p) => { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); };
    frames.forEach(ext);
    if (correct && correct.path) correct.path.forEach(ext);
    if (correct && correct.stopAt) ext(correct.stopAt);
    const pad = 22;
    minX -= pad; minZ -= pad; maxX += pad; maxZ += pad;
    const span = Math.max(maxX - minX, (maxZ - minZ) * cv.width / cv.height, 70);
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    const s = cv.width / span;
    let t = t0, playing = true, last = performance.now();
    const frameAt = (tt) => {
      let i = 0;
      while (i < frames.length - 1 && frames[i + 1].t <= tt) i++;
      return i;
    };
    const draw = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#b9a67f'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.setTransform(s, 0, 0, s, cv.width / 2 - cx * s, cv.height / 2 - cz * s);
      drawMap(ctx, this.map);
      const i = frameAt(t), f = frames[i];
      // signals
      for (const m of this.markers) {
        const st = f.sig[m.node] && f.sig[m.node][m.arm];
        if (!st) continue;
        ctx.fillStyle = SIG_COLORS[st]; ctx.beginPath(); ctx.arc(m.x, m.z, 1.6, 0, Math.PI * 2); ctx.fill();
      }
      // correct path
      if (correct && correct.path && correct.path.length > 1) {
        ctx.strokeStyle = '#2bd95a'; ctx.lineWidth = 1.4; ctx.setLineDash([2.5, 1.8]);
        ctx.beginPath(); correct.path.forEach((p, k) => (k ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z))); ctx.stroke(); ctx.setLineDash([]);
      }
      if (correct && correct.stopAt) {
        ctx.fillStyle = '#2bd95a'; ctx.beginPath(); ctx.arc(correct.stopAt.x, correct.stopAt.z, 1.6, 0, Math.PI * 2); ctx.fill();
        ctx.font = `${12 / s}px system-ui, sans-serif`; ctx.fillText('STOP HERE', correct.stopAt.x + 2, correct.stopAt.z - 2);
      }
      // player trail up to now
      ctx.lineWidth = 1.1;
      for (let k = 1; k <= i; k++) {
        const a = frames[k - 1], b = frames[k];
        ctx.strokeStyle = b.t > tEv - 0.05 ? '#ff3b30' : '#2f9bff';
        ctx.beginPath(); ctx.moveTo(a.x, a.z); ctx.lineTo(b.x, b.z); ctx.stroke();
      }
      // event marker
      const fe = frames[frameAt(tEv)];
      ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(fe.x, fe.z, 4, 0, Math.PI * 2); ctx.stroke();
      // pedestrians and vehicles
      for (const p of f.peds) { ctx.fillStyle = p.hit ? '#ff3b30' : p.j ? '#ff9f1c' : '#ffe14d'; ctx.beginPath(); ctx.arc(p.x, p.z, 0.6, 0, Math.PI * 2); ctx.fill(); }
      for (const c of f.cars) this._car(ctx, c.x, c.z, c.yaw, c.w, c.l, '#e8eef7', c.ind, f.t);
      this._car(ctx, f.x, f.z, f.yaw, 1.82, 4.6, '#2f9bff', f.ind, f.t, true);
      // label
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(8, 8, 270, 30);
      ctx.fillStyle = '#fff'; ctx.font = '15px system-ui, sans-serif';
      ctx.fillText(`${Math.round(f.v)} km/h · ${f.gear} · indicator: ${f.ind}`, 16, 28);
      tLabel.textContent = `${(f.t - tEv).toFixed(1)} s ${f.t - tEv < -0.05 ? 'before' : 'after'} event`;
      scrub.value = String(Math.round(((t - t0) / Math.max(0.01, t1 - t0)) * 1000));
    };
    const loop = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (playing) { t += dt * parseFloat(speedSel.value); if (t > t1) { t = t1; playing = false; playBtn.textContent = '▶ Play'; } }
      draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
    scrub.addEventListener('input', () => { t = t0 + (t1 - t0) * (scrub.value / 1000); playing = false; playBtn.textContent = '▶ Play'; });
    playBtn.addEventListener('click', () => { if (!playing && t >= t1) t = t0; playing = !playing; playBtn.textContent = playing ? '⏸ Pause' : '▶ Play'; });
    this.overlay.querySelector('[data-a=close]').addEventListener('click', () => this.close());
    this._key = (e) => { if (e.code === 'Escape' || e.code === 'KeyT') { e.stopPropagation(); this.close(); } };
    window.addEventListener('keydown', this._key, true);
  }

  _car(ctx, x, z, yaw, w, l, color, ind, t, player = false) {
    ctx.save(); ctx.translate(x, z); ctx.rotate(-yaw);
    ctx.fillStyle = color; ctx.fillRect(-w / 2, -l / 2, w, l);
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(-w / 2 + 0.2, -l / 2 + 0.7, w - 0.4, 0.9); // windscreen
    const blink = (t % 0.72) < 0.36;
    if (blink && ind && ind !== 'off') {
      ctx.fillStyle = '#ffa000';
      if (ind === 'left' || ind === 'hazard') { ctx.fillRect(-w / 2 - 0.25, -l / 2, 0.5, 0.6); ctx.fillRect(-w / 2 - 0.25, l / 2 - 0.6, 0.5, 0.6); }
      if (ind === 'right' || ind === 'hazard') { ctx.fillRect(w / 2 - 0.25, -l / 2, 0.5, 0.6); ctx.fillRect(w / 2 - 0.25, l / 2 - 0.6, 0.5, 0.6); }
    }
    if (player) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.25; ctx.strokeRect(-w / 2, -l / 2, w, l); }
    ctx.restore();
  }

  get isOpen() { return !!this.raf; }

  close(callback = true) {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
    if (this._key) window.removeEventListener('keydown', this._key, true);
    this._key = null;
    if (callback) {
      this.overlay.classList.add('hidden'); this.overlay.innerHTML = '';
      const cb = this.onClose; this.onClose = null; cb && cb();
    }
  }
}
