// End-of-drive report: score /100, violations, black points (24 = suspension), fines, weakest areas.
import { esc, violationHtml } from './toasts.js';

export const CATEGORY_NAMES = {
  speed: 'Speed control', lanes: 'Lane discipline', following: 'Following distance', indicators: 'Signalling (indicators)',
  observation: 'Observation (mirrors & blind spots)', signals: 'Traffic lights & signs', junctions: 'Junctions & priority',
  roundabouts: 'Roundabouts', pedestrians: 'Pedestrians', accidents: 'Collisions', behaviour: 'Driver behaviour',
  emergency: 'Emergency vehicles', pre_drive: 'Pre-drive checks', weather: 'Weather & lights',
  signs: 'Obeying road signs', stopping: 'Stopping & parking', overtaking: 'Overtaking'
};
export const CATEGORY_TIPS = {
  speed: 'Check the speedometer after every speed-limit sign. In Abu Dhabi there is no buffer: the number on the sign is the maximum.',
  lanes: 'Stay in your lane, keep right unless overtaking, and never cross solid white lines.',
  following: 'Three-second rule: when the car ahead passes a fixed point, count "one hundred and one, one hundred and two, one hundred and three". You should not reach it before you finish.',
  indicators: 'Signal early: mirror, signal, then manoeuvre. Signal right before leaving a roundabout.',
  observation: 'Before every lane change or turn: rear-view mirror (hold R), side mirror (tap Z / X), then a shoulder check (hold Z / X).',
  signals: 'Approaching lights, ask: "has this been green for a while?" Be ready to stop on amber if you can do so safely.',
  junctions: 'At STOP signs stop completely. At GIVE WAY lines, wait for a safe gap. With no signs or lights, give way to traffic from your LEFT. Use the lane marked for your direction.',
  roundabouts: 'Right lane: 1st exit or straight on (stay in the outer lane). Left lane: straight on, left or U-turn (stay in the inner lane, check right before leaving). Give way to traffic from the left. Signal right to exit.',
  pedestrians: 'Scan the pavements near crossings. Stop for anyone on or waiting at a zebra crossing.',
  accidents: 'Leave more space, slow down earlier and look further ahead.',
  behaviour: 'Use hazard lights only when stopped or as a brief warning; cancel indicators after use.',
  emergency: 'Move right and slow down to let emergency vehicles pass.',
  pre_drive: 'Seatbelt, child seat, phone away, seat and mirrors adjusted: every time, before moving off.',
  weather: 'Slow down and double your following gap in bad weather. Headlights on at night.',
  signs: 'Look for red circles (prohibitions) before every junction: No Entry, No Left/Right Turn, No U-turn. Check the Road signs tab in Learn.',
  stopping: 'Never stop in a traffic lane without a reason, and never within 15 m of a junction or crossing. Yellow kerb line = no stopping.',
  overtaking: 'Overtake only where the centre line is broken and you can see far enough; never near junctions or crossings. Return when you see the overtaken car in your mirror.'
};

const fmtAed = (n) => `AED ${Number(n).toLocaleString('en-US')}`;

export function reportHtml(sum, db, settings, extra = {}) {
  const sc = sum.score;
  const cls = sc >= 85 ? 'score-good' : sc >= 60 ? 'score-mid' : 'score-bad';
  const showRep = settings.showReportedPenalties !== false;
  const thr = sum.threshold || 24;
  let h = `<h1>Drive report</h1><div class="sub">${extra.modeLabel || 'Free Drive'} · ${sum.distanceKm.toFixed(2)} km · ${extra.duration || ''}</div>`;
  h += `<div class="stat-row"><div class="stat"><div class="v score-big ${cls}">${sc}</div><div class="l">Score / 100</div></div>`;
  h += `<div class="stat"><div class="v">${sum.violations.length}</div><div class="l">Violations & advice</div></div>`;
  h += `<div class="stat"><div class="v">${sum.confirmed.points}</div><div class="l">Black points (officially confirmed)<br/><span class="verify">all rule values: VERIFY</span></div></div>`;
  if (showRep) {
    h += `<div class="stat"><div class="v">${sum.reported.points} / ${thr}</div><div class="l">Black points if press-reported figures are right (unverified)</div></div>`;
    h += `<div class="stat"><div class="v">${fmtAed(sum.reported.fine)}</div><div class="l">Fines, press-reported (unverified)</div></div>`;
  }
  h += '</div>';
  if (showRep && sum.reported.points >= thr) h += `<div class="warn-box">⚠ With ${sum.reported.points} black points your licence would be <b>suspended</b> (the threshold is ${thr} points within 12 months). Points are based on press-reported figures, not yet confirmed.</div>`;
  else if (showRep && sum.reported.impound > 0) h += `<div class="warn-box">⚠ At least one violation is reported to carry vehicle impoundment (${sum.reported.impound} days, press-reported, unverified).</div>`;
  h += `<div class="info-box">Official penalties in this simulator are shown as <span class="verify">VERIFY</span> until they are confirmed against Abu Dhabi Police, Abu Dhabi Mobility, the UAE Ministry of Interior or Federal Decree-Law No. 14 of 2024. ${showRep ? 'Press-reported figures are labelled as unverified.' : 'Press-reported figures are hidden (Settings).'}</div>`;
  if (sum.weakest.length) {
    h += '<h2>Weakest areas</h2><table class="tbl"><tr><th>Area</th><th>Points lost</th><th>How to improve</th></tr>';
    for (const [cat, pts] of sum.weakest) h += `<tr><td>${esc(CATEGORY_NAMES[cat] || cat)}</td><td>−${pts}</td><td>${esc(CATEGORY_TIPS[cat] || '')}</td></tr>`;
    h += '</table>';
  } else h += '<h2>No violations recorded. Excellent, safe driving!</h2>';
  if (sum.violations.length) {
    h += '<h2>All violations</h2><div class="report-list">';
    sum.violations.forEach((v, i) => {
      h += `<div class="rule-card"><h4>${esc(fmtTime(v.t - (extra.t0 || 0)))} · ${esc(v.rule.title)} <span class="sev ${v.severity}">${v.severity.toUpperCase()} −${v.deduction}</span></h4>
        <div class="muted">${esc(v.where)} · ${v.speedKmh} km/h (limit ${v.limit})</div>${violationHtml(v, db, settings, { source: false, handbookPoint: true })}
        ${v.replay && v.replay.frames.length > 3 ? `<div class="btn-row" style="margin-top:6px"><button class="btn" data-replay="${i}">▶ Replay this moment</button></div>` : ''}</div>`;
    });
    h += '</div>';
  }
  return h;
}

export function fmtTime(s) {
  s = Math.max(0, s);
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}
