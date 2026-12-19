// Heads-up display: speedometer (km/h), current speed limit, indicators, gear / auto-hold / handbrake,
// following-gap indicator, mirror-check lights, location, coaching tip and the road signs you pass.
import { SIGN_TYPES, signDataURL } from '../world/signCatalog.js';
import { esc } from './toasts.js';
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
    this.signsEl = $('hud-signs'); this._signKey = ''; this._tip = null;
    this.sig = $('hud-signal'); this.sigText = this.sig.querySelector('span'); this._sigKey = '';
    this.siren = $('hud-siren'); this.sirenText = this.siren.querySelector('span'); this._sirenKey = '';
    this.tip.style.display = 'none';
    this.gaze.innerHTML = '<span>Checks:</span> <b data-k="leftShoulder">◤L</b><b data-k="leftMirror">L</b><b data-k="rearMirror">REAR</b><b data-k="rightMirror">R</b><b data-k="rightShoulder">R◥</b>';
    this.gazeEls = [...this.gaze.querySelectorAll('b')];
    this._limit = null; this._speed = -1; this._lastLoc = '';
  }
  show(v) { this.el.classList.toggle('hidden', !v); }
  // messages sit low in the driver's view (keeping the windscreen clear) and at the top in the outside views
  setCamMode(mode) { if (mode !== this._cam) { this._cam = mode; this.el.classList.toggle('cam-cockpit', mode === 'cockpit'); } }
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
      this.gapEl.textContent = `GAP ${g.timeGap.toFixed(1)} s ${g.timeGap >= 3 ? '✓' : ''}`;
      this.gapEl.className = 'pill show ' + (g.timeGap < 1.2 ? 'red' : g.timeGap < 3 ? 'warn' : '');
    } else this.gapEl.className = 'pill';
    for (const b of this.gazeEls) { const t = player.checks[b.dataset.k]; b.classList.toggle('on', now - t < 2.0); }
    const locText = engine.locationText();
    if (locText !== this._lastLoc) {
      this._lastLoc = locText;
      const p = engine.loc && engine.loc.path;
      const ar = p && p.kind === 'lane' && p.road.name ? p.road.name.ar : p && p.kind === 'connector' && p.node.name ? p.node.name.ar : '';
      this.loc.innerHTML = `${locText}${ar ? ` <span class="ar">${ar}</span>` : ''}`;
    }
    // the traffic light for your lane, while approaching a signalised junction (also when stopped at the line)
    let sig = '';
    if (this.showSignal !== false && engine.onLane && engine.lane) {
      const lane = engine.lane, n = lane.to, toEnd = lane.poly.length - engine.laneS;
      if (n && n.type === 'signal' && lane.toArm && toEnd < 110) sig = engine.signals.stateForArm(n, lane.toArm.name);
    }
    if (sig !== this._sigKey) {
      this._sigKey = sig;
      this.sig.className = sig ? 'show ' + sig : '';
      this.sigText.textContent = sig === 'red' ? 'STOP' : sig === 'amber' ? 'STOP if safe' : sig === 'green' ? 'GO if clear' : '';
    }
    // emergency vehicle warning
    const em = engine.emNear;
    let sk = '';
    if (em && em.behind && em.along < 120) sk = `BEHIND YOU, ${Math.round(em.along)} m — move right and let it pass`;
    else if (em && em.d < 60) sk = `NEARBY, ${Math.round(em.d)} m — keep clear`;
    if (sk !== this._sirenKey) { this._sirenKey = sk; this.sirenText.textContent = sk; this.siren.classList.toggle('show', !!sk); }
    if (this._tip !== engine.tip) { this._tip = engine.tip; this.tip.textContent = engine.tip; this.tip.style.display = engine.tip ? '' : 'none'; }
    // road signs just passed: the newest with its meaning, older ones small
    const feed = this.showSigns === false ? [] : (engine.signNow || []);
    const key = feed.map((f) => f.type + f.t).join('|');
    if (key !== this._signKey) {
      this._signKey = key;
      this.signsEl.innerHTML = feed.slice(0, 2).map((f, i) => {
        const s = SIGN_TYPES[f.type]; if (!s) return '';
        return `<div class="sign-feed ${i ? 'old' : ''}"><img src="${signDataURL(f.type, 104)}" alt=""/><div><div class="sf-name">${esc(s.name)}</div><div class="sf-mean">${esc(s.meaning.split(/(?<=\.) /)[0])}</div></div></div>`;
      }).join('');
    }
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
