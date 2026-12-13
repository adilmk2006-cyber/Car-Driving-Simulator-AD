// Heads-up display: speedometer (km/h), current speed limit, indicators, gear / auto-hold / handbrake,
// following-gap indicator, mirror-check lights, location and coaching tip.
const $ = (id) => document.getElementById(id);

export class Hud {
  constructor() {
    this.el = $('hud');
    this.speedo = $('hud-speedo'); this.sctx = this.speedo.getContext('2d');
    this.speedVal = $('hud-speed-val'); this.speedBox = $('hud-speed');
    this.limitEl = $('hud-limit'); this.limitSpan = this.limitEl.querySelector('span');
    this.indL = $('ind-left'); this.indR = $('ind-right'); this.indH = $('ind-hazard');
    this.gear = $('hud-gear'); this.hold = $('hud-hold'); this.hb = $('hud-hb'); this.gapEl = $('hud-gap');
    this.gaze = $('hud-gaze'); this.loc = $('hud-location'); this.tip = $('hud-tip'); this.mode = $('hud-mode');
    this.gaze.innerHTML = '<span>Checks:</span> <b data-k="leftShoulder">◤L</b><b data-k="leftMirror">L</b><b data-k="rearMirror">REAR</b><b data-k="rightMirror">R</b><b data-k="rightShoulder">R◥</b>';
    this.gazeEls = [...this.gaze.querySelectorAll('b')];
    this._limit = null; this._speed = -1; this._lastLoc = '';
  }
  show(v) { this.el.classList.toggle('hidden', !v); }
  setMode(t) { this.mode.textContent = t; }

  update(player, engine, now) {
    const kmh = Math.round(player.speedKmh);
    const limit = engine.limit;
    if (kmh !== this._speed || limit !== this._limit) { this._drawSpeedo(player.speedKmh, limit); this.speedVal.textContent = kmh; this._speed = kmh; }
    this.speedBox.classList.toggle('over', kmh > limit);
    if (limit !== this._limit) {
      this.limitSpan.textContent = limit;
      if (this._limit !== null) { this.limitEl.classList.remove('flash'); void this.limitEl.offsetWidth; this.limitEl.classList.add('flash'); }
      this._limit = limit;
    }
    const blink = player.blink;
    this.indL.classList.toggle('on', blink && (player.indicator === 'left' || player.hazard));
    this.indR.classList.toggle('on', blink && (player.indicator === 'right' || player.hazard));
    this.indH.classList.toggle('on', player.hazard);
    this.gear.textContent = player.phys.gear;
    this.hold.classList.toggle('show', player.phys.autoHold);
    this.hb.classList.toggle('show', player.handbrake);
    const g = engine.gap;
    if (g && g.timeGap < 6 && player.speedKmh > 12 && g.gap < 90) {
      this.gapEl.textContent = `GAP ${g.timeGap.toFixed(1)} s`;
      this.gapEl.className = 'pill show ' + (g.timeGap < 1 ? 'red' : g.timeGap < 2 ? 'warn' : '');
    } else this.gapEl.className = 'pill';
    for (const b of this.gazeEls) { const t = player.checks[b.dataset.k]; b.classList.toggle('on', now - t < 2.0); }
    const locText = engine.locationText();
    if (locText !== this._lastLoc) {
      this._lastLoc = locText;
      const p = engine.loc && engine.loc.path;
      const ar = p && p.kind === 'lane' && p.road.name ? p.road.name.ar : p && p.kind === 'connector' && p.node.name ? p.node.name.ar : '';
      this.loc.innerHTML = `${locText}${ar ? ` <span class="ar">${ar}</span>` : ''}`;
    }
    if (this.tip.textContent !== engine.tip) { this.tip.textContent = engine.tip; this.tip.style.display = engine.tip ? '' : 'none'; }
  }

  _drawSpeedo(kmh, limit) {
    const c = this.sctx, W = 200, cx = 100, cy = 104, R = 88;
    const max = 200, a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    const ang = (v) => a0 + (a1 - a0) * Math.min(v, max) / max;
    c.clearRect(0, 0, W, W);
    c.lineCap = 'round';
    c.lineWidth = 10; c.strokeStyle = 'rgba(255,255,255,0.12)';
    c.beginPath(); c.arc(cx, cy, R, a0, a1); c.stroke();
    c.strokeStyle = kmh > limit ? '#ff4b3e' : '#3fb5ff';
    c.beginPath(); c.arc(cx, cy, R, a0, ang(Math.max(0.5, kmh))); c.stroke();
    // limit mark
    c.strokeStyle = '#ff2a1a'; c.lineWidth = 4;
    const la = ang(limit);
    c.beginPath(); c.moveTo(cx + Math.cos(la) * (R - 12), cy + Math.sin(la) * (R - 12)); c.lineTo(cx + Math.cos(la) * (R + 6), cy + Math.sin(la) * (R + 6)); c.stroke();
    // ticks
    c.fillStyle = '#cfd6df'; c.font = '11px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 2; c.strokeStyle = 'rgba(255,255,255,0.5)';
    for (let v = 0; v <= max; v += 20) {
      const a = ang(v);
      c.beginPath(); c.moveTo(cx + Math.cos(a) * (R - 8), cy + Math.sin(a) * (R - 8)); c.lineTo(cx + Math.cos(a) * (R - 16), cy + Math.sin(a) * (R - 16)); c.stroke();
      c.fillText(v, cx + Math.cos(a) * (R - 28), cy + Math.sin(a) * (R - 28));
    }
    // needle
    const na = ang(kmh);
    c.strokeStyle = '#fff'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(cx - Math.cos(na) * 10, cy - Math.sin(na) * 10); c.lineTo(cx + Math.cos(na) * (R - 18), cy + Math.sin(na) * (R - 18)); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(cx, cy, 5, 0, Math.PI * 2); c.fill();
  }
}
