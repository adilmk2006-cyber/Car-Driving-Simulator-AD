// Violation feedback: what happened, the rule (with the handbook section), what to do instead, and the
// penalty (official value or VERIFY, plus the press-reported figure clearly labelled as unverified).
import { SIGN_TYPES, signDataURL } from '../world/signCatalog.js';

const SEV_LABEL = { severe: 'SEVERE', major: 'MAJOR', minor: 'MINOR', advice: 'ADVICE' };

export function esc(s) { return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

// A road sign that illustrates each rule (used as the message icon); otherwise an emoji by category.
const RULE_SIGN = {
  RED_LIGHT: 'w_signals', AMBER_COULD_STOP: 'w_signals', STOP_SIGN: 'stop',
  FAIL_GIVE_WAY_JUNCTION: 'give_way', FAIL_GIVE_WAY_ONCOMING: 'give_way', FAIL_GIVE_WAY_LEFT: 'w_junction', JUNCTION_TOO_FAST: 'w_junction',
  RBT_FAIL_GIVE_WAY: 'give_way', RBT_WRONG_ENTRY_LANE: 'roundabout', RBT_LANE_CHANGE_INSIDE: 'roundabout', RBT_EXIT_FROM_INNER_LANE: 'roundabout', NO_INDICATOR_ROUNDABOUT: 'roundabout',
  PEDESTRIAN_CROSSING: 'w_pedestrian', PEDESTRIAN_TURNING: 'w_pedestrian', JAYWALKER_AWARENESS: 'w_pedestrian', OVERTAKE_STOPPED_FOR_PEDESTRIAN: 'w_pedestrian',
  OVERTAKE_PROHIBITED_PLACE: 'no_overtaking', UNSAFE_OVERTAKE: 'no_overtaking', OVERTAKE_FROM_RIGHT: 'no_overtaking',
  NO_ENTRY: 'no_entry', PROHIBITED_TURN: 'no_uturn', WRONG_WAY: 'keep_right', KEEP_RIGHT: 'keep_right', SLOW_IN_FAST_LANE: 'min_speed_60',
  STOP_NEAR_JUNCTION: 'no_stopping', NO_STOPPING_ZONE: 'no_stopping', STOPPING_ON_ROAD: 'no_stopping',
  HUMP_TOO_FAST: 'w_bump', HORN_MISUSE: 'no_horn', SCHOOL_BUS_STOP_ARM: 'w_school', ENTERING_ROAD_DANGEROUSLY: 'give_way',
  SPEED_OVER_UP_TO_20: 'speed_60'
};
const CAT_ICON = { speed: '🚀', lanes: '🛣️', following: '↔️', indicators: '↪️', observation: '👀', signals: '🚦', junctions: '✋', roundabouts: '🔄', pedestrians: '🚶', accidents: '💥', behaviour: '⚠️', emergency: '🚑', pre_drive: '🔒', weather: '🌫️', signs: '🛑', stopping: '🅿️', overtaking: '⏩' };

export function ruleIconHtml(v, size = 44) {
  const id = v.sign || RULE_SIGN[v.ruleId] || (v.ruleId && v.ruleId.startsWith('SPEED_') ? 'speed_' + (v.limit || 60) : null);
  if (id && SIGN_TYPES[id]) return `<img src="${signDataURL(id, size * 2)}" width="${size}" height="${size}" alt=""/>`;
  return `<span class="t-icon">${CAT_ICON[v.rule.category] || '⚠️'}</span>`;
}

// HTML block describing a violation (shared by toasts, the explanation card, the pause-menu log and the report)
export function violationHtml(v, db, settings, opts = {}) {
  const r = v.rule;
  const pen = db.penaltyText(r, settings);
  const rp = pen.info.rawReported;
  const hb = r.handbook;
  let html = '';
  html += `<div class="t-row what"><span class="lbl">What happened</span>${esc(v.what)}</div>`;
  html += `<div class="t-row rule"><span class="lbl">The rule</span>${esc(hb && opts.handbookPoint ? hb.point : r.description)}${hb ? ` <span class="ref">Handbook ${esc(hb.ref)}</span>` : ''}</div>`;
  html += `<div class="t-row fix"><span class="lbl">Do this instead</span>${esc(r.correct_behaviour)}</div>`;
  let penHtml = `Official penalty: ${pen.info.status === 'VERIFY' ? `<span class="verify">${esc(pen.official)}</span>` : esc(pen.official)}`;
  if (pen.reported) penHtml += ` <span class="unv">· press-reported, unverified: ${esc(pen.reported)}${rp && rp.sources && rp.sources[0] ? ` <span class="tag-unv">${esc(rp.sources[0].publisher)}</span>` : ''}</span>`;
  else if (rp && rp.note && settings.showReportedPenalties !== false && opts.notes) penHtml += ` <span class="unv">· ${esc(rp.note)}</span>`;
  html += `<div class="t-row pen">${penHtml}</div>`;
  if (opts.source !== false) html += `<div class="src">Legal source to verify: ${esc(r.source)}${r.last_verified ? ` · verified ${esc(r.last_verified)}` : ' · last verified: not yet (VERIFY)'}</div>`;
  return html;
}

export class Toasts {
  constructor(container, db, settings) {
    this.el = container; this.db = db; this.settings = settings;
    this.onReplay = null; this.onLearn = null;
    this.items = [];
  }

  clear() { for (const t of this.items) t.el.remove(); this.items = []; }

  show(v) {
    const sev = v.severity;
    const div = document.createElement('div');
    div.className = `toast ${sev}`;
    const hasReplay = v.replay && v.replay.frames.length > 3;
    div.innerHTML = `<div class="t-head">${ruleIconHtml(v)}<div class="t-title">${esc(v.rule.title)}</div><span class="sev">${SEV_LABEL[sev] || sev.toUpperCase()} · −${v.deduction}</span></div>
      ${violationHtml(v, this.db, this.settings, { source: false })}
      <div class="btns">${hasReplay ? '<button data-a="replay">▶ Replay (top-down)</button>' : ''}${this.onLearn ? '<button data-a="learn">📘 Explain more</button>' : ''}<button data-a="close">Dismiss</button></div>`;
    for (const b of div.querySelectorAll('button')) {
      b.tabIndex = -1;
      b.addEventListener('mousedown', (e) => e.preventDefault()); // keep keyboard focus on the game
      b.addEventListener('click', () => {
        if (b.dataset.a === 'replay' && this.onReplay) this.onReplay(v);
        if (b.dataset.a === 'learn' && this.onLearn) this.onLearn(v);
        this._remove(item);
      });
    }
    const dur = (this.settings.toastSeconds || 12) + (sev === 'severe' ? 5 : sev === 'major' ? 3 : 0);
    const item = { el: div, left: dur, hover: false };
    div.addEventListener('mouseenter', () => (item.hover = true));
    div.addEventListener('mouseleave', () => (item.hover = false));
    this.el.prepend(div);
    this.items.unshift(item);
    while (this.items.length > 2) this._remove(this.items[this.items.length - 1]);
  }

  good(text) { this._note(text, 'good', '✓', 5); }

  // neutral information (not a violation, not praise)
  info(text) { this._note(text, 'info', 'ℹ', 12); }

  _note(text, cls, icon, seconds) {
    const div = document.createElement('div');
    div.className = 'toast ' + cls;
    div.innerHTML = `<div class="${cls}-text">${icon} ${esc(text)}</div>`;
    const item = { el: div, left: seconds, hover: false, good: true };
    this.el.prepend(div); this.items.unshift(item);
    while (this.items.length > 3) this._remove(this.items[this.items.length - 1]);
  }

  _remove(item) {
    const i = this.items.indexOf(item);
    if (i < 0) return;
    this.items.splice(i, 1);
    item.el.classList.add('out');
    setTimeout(() => item.el.remove(), 320);
  }

  update(dt) {
    for (const it of [...this.items]) {
      if (it.hover) continue;
      it.left -= dt;
      if (it.left <= 0) this._remove(it);
    }
  }
}
