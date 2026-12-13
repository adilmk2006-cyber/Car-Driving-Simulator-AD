// Rules engine: watches the learner's driving every frame and reports violations.
// Every report explains (1) what you did - generated here from the actual situation,
// (2) the rule - rule.description from uae_rules.json, and (3) the correct action - rule.correct_behaviour.
// Thresholds come from uae_rules.json "parameters". Penalties are never computed here, only looked up.
import { dist, dot, sub, rightOf, ringAngleOf, ringTangent, DEG, wrap360 } from '../core/math2d.js';
import { classifyMovement, SURF, isBoxNode } from '../world/roadNetwork.js';
import { SIGN_TYPES } from '../world/signCatalog.js';

const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'];
const MOVE_NAME = { right: 'right', left: 'left', uturn: 'a U-turn', straight: 'straight on' };
const SPEED_RANK = ['SPEED_OVER_UP_TO_20', 'SPEED_OVER_UP_TO_30', 'SPEED_OVER_UP_TO_40', 'SPEED_OVER_UP_TO_50', 'SPEED_OVER_UP_TO_60', 'SPEED_OVER_MORE_THAN_60', 'SPEED_OVER_MORE_THAN_80'];

function laneName(idx, count) {
  if (count <= 1) return 'only';
  if (idx === 0) return 'right-hand';
  if (idx === count - 1) return 'left-hand';
  return 'middle';
}
function useList(set) {
  const order = ['straight', 'right', 'left', 'uturn'];
  return order.filter((m) => set.has(m)).map((m) => (m === 'uturn' ? 'U-turn' : m)).join(' / ') || 'nothing';
}

export class RulesEngine {
  constructor({ net, db, player, traffic, peds, signals, settings, recorder, scenery }) {
    Object.assign(this, { net, db, player, traffic, peds, signals, settings, recorder, scenery });
    this.listeners = []; this.goodListeners = [];
    this.HL = player.phys.length / 2;
    this.reset(0);
  }

  onViolation(fn) { this.listeners.push(fn); }
  onGood(fn) { this.goodListeners.push(fn); }

  reset(now) {
    this.now = now;
    this.violations = [];
    this.cooldowns = new Map();
    this.loc = null; this.lane = null; this.onLane = false; this.laneS = 0;
    this.limit = 60; this.limitGraceUntil = 0;
    this.speedEp = null;
    this.wrongT = 0; this.paveT = 0; this.swerveT = 0; this.fastT = 0; this.fastReported = false;
    this.hazardT = 0; this.indOnT = 0; this.indLastState = 'off';
    this.tailT = 0; this.gap = null;
    this.appr = null; this.junction = null; this.ring = null; this.ringApproach = null;
    this.crossA = new Map(); this.passRel = new Map(); this.zebraWait = new Map();
    this.boxT = 0; this.boxNode = null; this.boxReported = false; this.rbtExit = null;
    this.lastLaneChange = null;
    this.checklist = null; this.checklistDone = false;
    this.prevRFront = null;
    this.tip = '';
    this.goodShown = new Map();
    this.distance = 0;
    // phase 2 (handbook) state
    this.followT = 0; this.stopT = 0; this.stopReported = false; this.emergencyInfoShown = false;
    this.wrongSide = null; this.hornT = 0; this.hornPresses = [];
    this.offLaneT = 0; this.joinFrom = null; this.joinPending = null; this.humpHit = new Map();
    this.signSeenAt = new Map(); this.signNow = null; this.signFeed = [];
    this.emT = 0; this.emNear = null; this.emSeen = new Set(); this.emFollowed = null; this.emBlocked = new Set();
  }

  setChecklist(cl) { this.checklist = cl; this.checklistDone = false; }

  // ------------------------------------------------------------------------------------------- reporting
  report(ruleId, what, opts = {}) {
    const rule = this.db.get(ruleId);
    if (!rule) return null;
    const key = opts.key || ruleId;
    const cd = opts.cooldown ?? 8;
    if ((this.cooldowns.get(key) || -1) > this.now) return null;
    this.cooldowns.set(key, this.now + cd);
    const v = {
      n: this.violations.length + 1, t: this.now, ruleId, rule, what,
      where: this.locationText(), speedKmh: Math.round(this.player.speedKmh), limit: this.limit,
      severity: this.db.severityOf(rule), deduction: this.db.deductionOf(rule),
      penalty: this.db.penaltyInfo(rule, this.settings), correct: opts.correct || null,
      sign: opts.sign || null, superseded: false, replay: null
    };
    if (this.recorder) v.replay = this.recorder.capture(this.now, v.correct);
    this.violations.push(v);
    for (const fn of this.listeners) fn(v);
    return v;
  }

  good(key, text, cooldown = 90) {
    if (this.settings.positiveFeedback === false) return;
    const t = this.goodShown.get(key);
    if (t !== undefined && this.now - t < cooldown) return;
    this.goodShown.set(key, this.now);
    for (const fn of this.goodListeners) fn(text);
  }

  onInfo(fn) { (this.infoListeners ||= []).push(fn); }
  info(text) { for (const fn of this.infoListeners || []) fn(text); }

  // collisions are detected by the physics step in main.js and reported here
  reportCollision(kind, info = {}) {
    const kmh = Math.round(this.player.speedKmh);
    if (kind === 'vehicle') this.report('COLLISION_VEHICLE', `You collided with another vehicle at ${kmh} km/h.`, { key: 'col_v_' + (info.id ?? ''), cooldown: 12 });
    else if (kind === 'pedestrian') this.report('COLLISION_PEDESTRIAN', `You hit a pedestrian at ${kmh} km/h.`, { key: 'col_p_' + (info.id ?? ''), cooldown: 30 });
    else this.report('COLLISION_OBJECT', `You hit ${info.what || 'an object'} at ${kmh} km/h.`, { key: 'col_o', cooldown: 6 });
  }

  locationText() {
    const p = this.loc && this.loc.path;
    if (!p) return 'off-road';
    if (p.kind === 'lane') return p.road.name ? p.road.name.en : p.road.id;
    const n = p.node;
    if (n.name) return n.name.en;
    if (n.type === 'corner') return (p.inLane.road.name ? p.inLane.road.name.en : '') + ' (bend)';
    return `${p.inLane.road.name ? p.inLane.road.name.en : ''} junction`;
  }

  // ------------------------------------------------------------------------------------------- per frame
  update(dt, now, input) {
    this.now = now;
    const P = this.player, ph = P.phys;
    const kmh = ph.speedKmh, v = ph.v;
    this.distance += Math.abs(v) * dt;
    const fwd = { x: -Math.sin(ph.yaw), z: -Math.cos(ph.yaw) };
    const pos = { x: ph.x, z: ph.z };
    const front = { x: pos.x + fwd.x * this.HL, z: pos.z + fwd.z * this.HL };
    const L = this.net.localize(pos.x, pos.z, ph.yaw, this.loc ? this.loc.path : null);
    this.loc = L.best && L.best.d < 3.2 ? L.best : null;
    this.nearest = L.nearest;
    const ctx = { dt, now, kmh, v, fwd, pos, front, input };

    this._laneTracking(ctx);
    this._speedLimit(ctx);
    this._speeding(ctx);
    this._wrongWay(ctx);
    this._pavement(ctx);
    this._tailgating(ctx);
    this._approach(ctx);
    this._junctionExit(ctx);
    this._roundabout(ctx);
    this._yellowBox(ctx);
    this._crossings(ctx);
    this._jaywalkers(ctx);
    this._laneDiscipline(ctx);
    this._lights(ctx);
    this._predrive(ctx);
    this._stopping(ctx);
    this._humps(ctx);
    this._horn(ctx);
    this._joining(ctx);
    this._signsAhead(ctx);
    this._emergency(ctx);
    this._coach(ctx);
  }

  // ------------------------------------------------------------------------------------------- lanes
  _laneTracking(c) {
    const loc = this.loc;
    let lane = null;
    if (loc && loc.path.kind === 'lane' && loc.align > 0.5) {
      const p = loc.path, road = p.road;
      const off = p.offset + loc.lat; // lateral offset from the road centre line (right of travel)
      let idx = this.net.laneIndexFromOffset(road, off);
      const cur = this.lane;
      // hysteresis: stay in the current lane until clearly over the line
      if (cur && cur.road === road && cur.dirKey === p.dirKey && idx !== cur.index && Math.abs(off - cur.offset) < this.net.LW / 2 + 0.45) idx = cur.index;
      if (idx >= 0 && idx < road.lanes) lane = p.siblings[idx];
    }
    this.onLane = !!lane;
    if (lane) {
      const prev = this.lane;
      if (prev && lane !== prev && lane.siblings === prev.siblings && Math.abs(c.v) > 2) this._onLaneChange(prev, lane, loc.s, c);
      this.lane = lane; this.laneS = loc.s;
    }
  }

  _onLaneChange(from, to, s, c) {
    const P = this.player, now = c.now;
    const side = to.index > from.index ? 'left' : 'right';
    this.lastLaneChange = { t: now, side, from, to };
    const lead = this.db.param('indicator_min_lead_seconds', 0.8);
    const mw = this.db.param('mirror_check_window_seconds', 6), bw = this.db.param('blind_spot_check_window_seconds', 6);
    const correct = { path: from.poly.slice(Math.max(0, s - 45), Math.min(from.poly.length, s + 35), 2), note: 'Stay in your lane until you have checked, signalled and it is safe.' };
    let bad = false;
    if (s > from.solidFrom && s < from.poly.length + 0.5) {
      bad = true;
      this.report('SOLID_LINE_LANE_CHANGE', `You moved from the ${laneName(from.index, from.count)} lane to the ${laneName(to.index, to.count)} lane ${Math.max(0, Math.round(from.poly.length - s))} m before the junction, where the lane line is solid white.`, { correct, cooldown: 4 });
    }
    const ind = P.indicatorActiveDuring(side, now - 10, now);
    if (!ind.active) { bad = true; this.report('NO_INDICATOR_LANE_CHANGE', `You moved ${side} into the next lane without signalling ${side}.`, { correct, cooldown: 4 }); }
    else if (ind.since > now - lead) { bad = true; this.report('NO_INDICATOR_LANE_CHANGE', `You switched on the ${side} indicator only ${(now - ind.since).toFixed(1)} s before moving across. Signal first, give others time to see it, then move.`, { correct, cooldown: 4 }); }
    const mirrorT = Math.max(P.checks[side + 'Mirror'], P.checks.rearMirror);
    if (mirrorT < now - mw) { bad = true; this.report('NO_MIRROR_CHECK', `You changed lanes to the ${side} without checking your mirrors first (tap ${side === 'left' ? 'Z' : 'X'} for the ${side} mirror, hold R for the rear-view mirror).`, { correct, cooldown: 4 }); }
    if (P.checks[side + 'Shoulder'] < now - bw) { bad = true; this.report('NO_BLIND_SPOT_CHECK', `You moved ${side} without a blind-spot check over your ${side} shoulder (hold ${side === 'left' ? 'Z' : 'X'}).`, { correct, cooldown: 4 }); }
    if (!bad) this.good('lanechange', 'Good lane change: mirrors, signal and blind-spot check done.');
  }

  _speedLimit(c) {
    const p = this.loc && this.loc.path;
    if (!p) return;
    const lim = p.limit;
    if (lim && lim !== this.limit) {
      if (lim < this.limit) this.limitGraceUntil = c.now + 2.5; // time to slow down after passing the new limit sign
      this.limit = lim;
    }
  }

  _speeding(c) {
    const shown = Math.round(c.kmh);
    const excess = shown - this.limit; // no buffer in Abu Dhabi: displayed speed above the posted limit
    const grace = this.db.param('speeding_grace_seconds', 1.0), repeat = this.db.param('speeding_repeat_seconds', 10);
    if (excess > 0 && c.now > this.limitGraceUntil && this.player.phys.gear === 'D') {
      const ep = this.speedEp || (this.speedEp = { overT: 0, maxExcess: 0, last: null, lastAt: -99, underT: 0 });
      ep.overT += c.dt; ep.underT = 0;
      ep.maxExcess = Math.max(ep.maxExcess, excess);
      if (ep.overT > grace) {
        const rid = this.db.speedRuleFor(ep.maxExcess);
        const rank = SPEED_RANK.indexOf(rid);
        const lastRank = ep.last ? SPEED_RANK.indexOf(ep.last.ruleId) : -1;
        if (!ep.last || rank > lastRank || c.now - ep.lastAt > repeat) {
          const what = `You were doing ${shown} km/h in a ${this.limit} km/h zone: ${ep.maxExcess} km/h over the limit. Abu Dhabi has no speed buffer, so any speed above the sign counts.`;
          const upgrade = ep.last && rank > lastRank && c.now - ep.lastAt <= repeat;
          const v = this.report(rid, what, { key: 'speed', cooldown: 0, correct: { note: `Keep at or below ${this.limit} km/h.` }, sign: SIGN_TYPES['speed_' + this.limit] ? 'speed_' + this.limit : null });
          if (v) { if (upgrade) ep.last.superseded = true; ep.last = v; ep.lastAt = c.now; ep.maxExcess = excess; }
        }
      }
    } else if (this.speedEp) {
      this.speedEp.underT += c.dt;
      if (this.speedEp.underT > 1.5) this.speedEp = null;
    }
  }

  _wrongWay(c) {
    let wrong = false, onRing = false, lane = null;
    const ph = this.player.phys;
    if (c.v > 1 && ph.gear === 'D') {
      const n = this.nearest;
      if (n && n.d < 1.3 && n.path.kind === 'lane' && n.align < -0.3) { wrong = true; lane = n.path; }
      const zn = this.net.nodeZoneAt(c.pos.x, c.pos.z);
      if (zn && (zn.type === 'roundabout' || zn.type === 'culdesac')) {
        const r = dist(c.pos, zn.p);
        if (r > zn.Ri && r < zn.Ro) {
          const t = ringTangent(ringAngleOf(zn.p, c.pos));
          if (dot(t, c.fwd) < -0.3) { wrong = true; onRing = true; lane = null; }
        }
      }
    }
    const road = lane && lane.road;
    // on a two-way road with a painted centre line, crossing it is overtaking, not automatically wrong
    const singleTwoWay = road && !road.oneway && road.median < 1.5;
    if (wrong && singleTwoWay && !onRing) { this.wrongT = 0; this._wrongSide(c, lane); return; }
    if (this.wrongSide) this._wrongSideEnd(c);
    this.wrongT = wrong ? this.wrongT + c.dt : 0;
    if (this.wrongT > this.db.param('wrong_way_duration_seconds', 1.2)) {
      const name = road && road.name ? road.name.en : 'the road';
      if (road && road.oneway) this.report('NO_ENTRY', `You drove the wrong way along ${name}, a one-way street (No Entry signs at this end).`, { cooldown: 20, sign: 'no_entry' });
      else this.report('WRONG_WAY', onRing ? 'You drove clockwise around the roundabout, against the flow of traffic.' : `You were driving on the wrong side of ${name}, against oncoming traffic.`, { cooldown: 20 });
    }
  }

  // Player is left of the centre line of a two-way road (lane = the oncoming lane they are in).
  // Handbook §3.3.2-3.3.4: overtaking is allowed only where the line is broken, not near junctions or
  // crossings, and only with no oncoming traffic; signal, mirror and blind spot first.
  _wrongSide(c, lane) {
    const P = this.player, now = c.now;
    let W = this.wrongSide;
    // my own lane: the sibling running my way on the same road
    const own = lane.dirKey === 'AB' ? lane.road.lanesBA[0] : lane.road.lanesAB[0];
    if (!own) return;
    const pr = own.poly.project(c.pos.x, c.pos.z), sOwn = pr.s, L = own.poly.length;
    if (!W) {
      W = this.wrongSide = { t: now, reported: new Set(), sStart: sOwn, own };
      const correct = { path: own.poly.slice(Math.max(0, sOwn - 30), Math.min(L, sOwn + 40), 2), note: 'Stay behind in your own lane until overtaking is allowed and the road ahead is clear.' };
      const ind = P.indicatorActiveDuring('left', now - 10, now + 0.1);
      if (!ind.active) this.report('NO_INDICATOR_LANE_CHANGE', 'You pulled out across the centre line (to overtake) without signalling left.', { correct, cooldown: 6 });
      if (Math.max(P.checks.leftMirror, P.checks.rearMirror) < now - this.db.param('mirror_check_window_seconds', 6)) this.report('NO_MIRROR_CHECK', 'You pulled out to overtake without checking your mirrors first (hold R, tap Z).', { correct, cooldown: 6, key: 'mirror_overtake' });
      const nearJ = this.db.param('overtake_near_junction_metres', 30);
      const toEnd = L - sOwn, fromStart = sOwn;
      let place = null;
      if (toEnd < 20 || fromStart < 20) place = 'across the solid centre line near a junction';
      else if (toEnd < nearJ) place = `only ${Math.round(toEnd)} m before a junction`;
      for (const lc of own.crossings) { const d = lc.s - sOwn; if (d > -6 && d < nearJ) { place = place || `${Math.max(0, Math.round(d))} m before a pedestrian crossing`; } }
      if (place) this.report('OVERTAKE_PROHIBITED_PLACE', `You crossed into the oncoming lane ${place}. Overtaking is not allowed there.`, { correct, cooldown: 10 });
      W.correct = correct;
    }
    W.dur = now - W.t;
    // oncoming traffic while on the wrong side
    if (!W.reported.has('oncoming')) {
      for (const o of this.traffic.vehicles) {
        if (o.path !== lane && !(o.path.kind === 'connector' && o.path.outLane === lane)) continue;
        const rx = o.x - c.pos.x, rz = o.z - c.pos.z;
        const along = rx * c.fwd.x + rz * c.fwd.z;
        if (along < 0) continue;
        const closing = Math.max(0.1, c.v + o.v);
        const tta = (along - this.HL - o.halfLen) / closing;
        if (tta < this.db.param('overtake_oncoming_min_seconds', 4)) {
          W.reported.add('oncoming');
          this.report('UNSAFE_OVERTAKE', `You were on the wrong side of the road with an oncoming vehicle only ${Math.max(0, tta).toFixed(1)} s away (closing at ${Math.round(closing * 3.6)} km/h).`, { correct: W.correct, cooldown: 10 });
          break;
        }
      }
    }
    // something to overtake? (a vehicle in my own lane just ahead or alongside)
    let passing = false;
    for (const o of this.traffic.vehicles) {
      if (o.path !== own) continue;
      const d = o.s - sOwn;
      if (d > -8 && d < 40) passing = true;
    }
    if (passing) W.passing = true; // once overtaking, the overtaken car soon falls behind: keep the longer limit
    const maxT = W.passing ? this.db.param('wrong_side_max_seconds', 8) : 2.5;
    if (W.dur > maxT && !W.reported.has('long')) {
      W.reported.add('long');
      this.report('WRONG_WAY', passing ? `You stayed on the wrong side of the road for ${W.dur.toFixed(0)} s while overtaking.` : 'You drove on the wrong side of the road (left of the centre line) with nothing to overtake.', { correct: W.correct, cooldown: 15 });
    }
  }
  _wrongSideEnd() {
    const W = this.wrongSide; this.wrongSide = null;
    void W;
  }

  _pavement(c) {
    const corners = this.player.phys.corners(-0.25);
    let on = null;
    for (const p of corners) {
      if (this.scenery && this.scenery.isDriveway && this.scenery.isDriveway(p.x, p.z)) continue;
      const sf = this.net.surfaceAt(p.x, p.z);
      if (sf === SURF.SIDEWALK) on = on || 'the pavement';
      if (sf === SURF.ISLAND) on = 'a kerbed median / island';
    }
    this.surfaceIssue = on;
    this.paveT = on && Math.abs(c.v) > 0.4 ? this.paveT + c.dt : 0;
    if (this.paveT > this.db.param('pavement_duration_seconds', 0.6)) this.report('DRIVING_ON_PAVEMENT', `You drove onto ${on}.`, { cooldown: 15 });
  }

  // 2-second rule: find the vehicle directly ahead in our lane
  _tailgating(c) {
    const ph = this.player.phys;
    let best = null;
    for (const o of this.traffic.vehicles) {
      const rx = o.x - c.pos.x, rz = o.z - c.pos.z;
      const along = rx * c.fwd.x + rz * c.fwd.z;
      if (along < 0 || along > 120) continue;
      const lat = Math.abs(rx * c.fwd.z - rz * c.fwd.x);
      if (lat > 1.7) continue;
      if (o.dir.x * c.fwd.x + o.dir.z * c.fwd.z < 0.7) continue;
      const gap = along - this.HL - o.halfLen;
      if (!best || gap < best.gap) best = { gap, o };
    }
    const v = Math.max(0, ph.v);
    if (best && v > 1) {
      best.timeGap = best.gap / v;
      this.gap = best;
    } else this.gap = best ? { gap: best.gap, timeGap: Infinity, o: best.o } : null;
    const thr = this.db.param('tailgating_violation_gap_seconds', 1.0), minK = this.db.param('tailgating_min_speed_kmh', 25), dur = this.db.param('tailgating_violation_duration_seconds', 3);
    if (this.gap && this.gap.timeGap < thr && c.kmh > minK && this.gap.gap > -1) this.tailT += c.dt; else this.tailT = Math.max(0, this.tailT - c.dt * 2);
    if (this.tailT > dur) {
      this.report('TAILGATING', `You followed the vehicle ahead with only a ${this.gap.timeGap.toFixed(1)}-second gap (${Math.max(0, Math.round(this.gap.gap))} m at ${Math.round(c.kmh)} km/h). The handbook's three-second rule asks for 3 seconds.`, { cooldown: 15 });
      this.tailT = 0; this.followT = 0;
    }
    // three-second rule (advice): a gap under 2 s kept for a while at speed
    const advGap = this.db.param('following_advice_gap_seconds', 2.0), advK = this.db.param('following_advice_min_speed_kmh', 45);
    if (this.gap && this.gap.timeGap < advGap && this.gap.timeGap >= thr && c.kmh > advK && this.gap.gap > 0) this.followT += c.dt; else this.followT = Math.max(0, this.followT - c.dt);
    if (this.followT > this.db.param('following_advice_duration_seconds', 10)) {
      this.followT = 0;
      this.report('FOLLOWING_DISTANCE', `For more than ${this.db.param('following_advice_duration_seconds', 10)} s you kept only about ${this.gap.timeGap.toFixed(1)} s behind the vehicle ahead at ${Math.round(c.kmh)} km/h.`, { cooldown: 60 });
    }
  }

  // ------------------------------------------------------------------------------------------- junctions
  _approach(c) {
    if (this.onLane) {
      const lane = this.lane, node = lane.to;
      if (isBoxNode(node)) {
        if (!this.appr || this.appr.lane.siblings !== lane.siblings) {
          // only start tracking an approach while the car's front is still before the line
          const e0 = lane.poly.pts[lane.poly.pts.length - 1];
          const past0 = (c.front.x - e0.x) * lane.dir.x + (c.front.z - e0.z) * lane.dir.z;
          if (past0 < -0.5) this.appr = { node, arm: lane.toArm, lane, minKmh: Infinity, prevPast: past0, amber: null, lastState: null, stopT: 0 };
        }
        if (this.appr && this.appr.lane.siblings === lane.siblings) this.appr.lane = lane;
      }
    }
    const a = this.appr;
    if (!a) return;
    const end = a.lane.poly.pts[a.lane.poly.pts.length - 1], d = a.lane.dir;
    const past = (c.front.x - end.x) * d.x + (c.front.z - end.z) * d.z;
    const lat = Math.abs((c.pos.x - end.x) * d.z - (c.pos.z - end.z) * d.x);
    if (a.node.type === 'signal') {
      const st = this.signals.stateForArm(a.node, a.arm.name);
      if (st === 'amber' && a.lastState === 'green' && past < 0) a.amber = { dist: -past, v: Math.max(0, c.v), t: c.now };
      if (st === 'green') a.amber = null;
      a.lastState = st;
    }
    if (past > -this.db.param('stop_sign_check_zone_metres', 8) && past < 0.6) a.minKmh = Math.min(a.minKmh, c.kmh);
    if (past < 0 && c.kmh < 0.5) a.stopT += c.dt;
    if (a.prevPast < 0 && past >= 0 && lat < a.lane.road.hw + 2) this._onLineCrossed(a, c);
    a.prevPast = past;
    if (past > 30 || past < -160 || lat > a.lane.road.hw + 12) this.appr = null;
  }

  _stopLineMid(arm) {
    const sl = arm.stopLine; if (!sl) return null;
    const pts = sl.pts; const m = pts[Math.floor(pts.length / 2)];
    return pts.length === 2 ? { x: (pts[0].x + pts[1].x) / 2, z: (pts[0].z + pts[1].z) / 2 } : { x: m.x, z: m.z };
  }

  _onLineCrossed(a, c) {
    const node = a.node, arm = a.arm, now = c.now;
    this.appr = null;
    const j = this.junction = { node, inArm: arm, inLane: a.lane, tEnter: now, stopT: a.stopT, snap: null, minKmh: a.minKmh };
    const approachPath = a.lane.poly.slice(Math.max(0, a.lane.poly.length - 50), a.lane.poly.length, 2);
    const correctStop = { path: approachPath, stopAt: this._stopLineMid(arm) };
    if (node.type === 'signal') {
      const ctrl = this.signals.controllerFor(node);
      const st = ctrl.stateFor(arm.name);
      if (st === 'red' && ctrl.timeInState(arm.name) > 0.15) {
        this.report('RED_LIGHT', `The light had been red for ${ctrl.timeInState(arm.name).toFixed(1)} s when you crossed the stop line at ${Math.round(c.kmh)} km/h.`, { correct: { ...correctStop, note: 'Stop behind the white line and wait for green.' }, cooldown: 3 });
      } else if (st === 'amber' && a.amber) {
        const react = this.db.param('amber_reaction_time_seconds', 1.0), dec = this.db.param('amber_comfortable_decel_ms2', 4.0);
        const vv = a.amber.v, need = vv * react + (vv * vv) / (2 * dec);
        if (a.amber.dist > need + 2) this.report('AMBER_COULD_STOP', `The light turned amber when you were ${Math.round(a.amber.dist)} m from the line at ${Math.round(vv * 3.6)} km/h. You needed only about ${Math.round(need)} m to stop comfortably, so you should have stopped.`, { correct: { ...correctStop, note: 'You had room to stop safely: stop on amber unless stopping would be dangerous.' } });
      } else if (st === 'green' || st === 'amber') this.good('signal', 'Good: you crossed the junction on a green light.', 300);
    } else if (node.type === 'tjunction' && arm.name === node.minorArm) {
      if (node.control === 'stop' && a.minKmh > this.db.param('stop_sign_full_stop_kmh', 1)) {
        this.report('STOP_SIGN', `You crossed the STOP line without stopping completely (your slowest speed was ${Math.round(a.minKmh)} km/h).`, { correct: { ...correctStop, note: 'Stop completely at the line, look both ways, then go when clear.' } });
      } else if (node.control === 'stop') this.good('stopsign', 'Good: full stop at the STOP sign.', 300);
    } else if (node.type === 'uncontrolled') {
      // at a junction without markings the decision point is the end of the lane, before the drivers from
      // the other arms react to us, so judge the traffic now
      if (c.kmh > 3) this._takeSnapshot(j);
      this._leftRuleCheck(j);
      const maxK = this.db.param('uncontrolled_junction_max_kmh', 30);
      if (c.kmh > maxK) this.report('JUNCTION_TOO_FAST', `You drove into a junction without signs or lights at ${Math.round(c.kmh)} km/h. At that speed you cannot give way to traffic from the left.`, { correct: { ...correctStop, note: `Slow to ${maxK} km/h or less, look left and right, give way to the left.` }, sign: 'w_junction' });
    }
  }

  // time-to-arrival of traffic approaching node on the given arm (on lanes towards the node or already in it)
  _armTraffic(node, armName) {
    let min = Infinity, veh = null;
    for (const o of this.traffic.vehicles) {
      const p = o.path;
      if (p.kind === 'lane' && p.to === node && p.toArm && p.toArm.name === armName) {
        const d = p.poly.length - o.s;
        if (d > 90 || o.v < 1.5) continue;
        const tta = d / o.v;
        if (tta < min) { min = tta; veh = o; }
      } else if (p.kind === 'connector' && p.node === node && p.inArm && p.inArm.name === armName && o.s < p.poly.length * 0.6) {
        const tta = Math.max(0, dist(o, this.player) - 8) / Math.max(o.v, 1);
        if (tta < min) { min = tta; veh = o; }
      }
    }
    return { tta: min, veh };
  }

  _junctionSnapshot(c) {
    const j = this.junction;
    if (!j || j.snap || (j.node.type !== 'tjunction' && j.node.type !== 'uncontrolled')) return;
    // take the snapshot when the car's front reaches the edge of the main road (or enters the junction box) while moving
    const L = j.inLane, end = L.poly.pts[L.poly.pts.length - 1];
    const past = (c.front.x - end.x) * L.dir.x + (c.front.z - end.z) * L.dir.z;
    const edge = Math.max(0, (j.inArm.off ?? 0) - (j.inArm.boxEdge ?? 0)) - 0.5;
    if (c.kmh < 5 || (past < edge && this.net.nodeZoneAt(c.front.x, c.front.z) !== j.node)) return;
    this._takeSnapshot(j);
    if (j.node.type === 'uncontrolled') this._leftRuleCheck(j);
  }

  // left-hand rule (handbook §1.4.1): reported as soon as we commit, because a collision may follow
  _leftRuleCheck(j) {
    if (!j.snap || j.leftChecked) return;
    j.leftChecked = true;
    const gw = this.db.param('give_way_min_time_gap_seconds', 3.0);
    if (j.snap.fromLeft < gw) {
      j.leftBad = true;
      const correct = { stopAt: j.inLane.poly.pointAt(j.inLane.poly.length), note: 'Slow down at the junction and let the vehicle from your left go first.' };
      this.report('FAIL_GIVE_WAY_LEFT', `A vehicle approaching from your LEFT was only ${j.snap.fromLeft.toFixed(1)} s away when you drove into the junction. With no signs, lights or markings, the vehicle from the left has priority.`, { correct, sign: 'w_junction' });
    }
  }

  // traffic around the junction at the moment we commit: time-to-arrival from the left, right and ahead
  _takeSnapshot(j) {
    const dIn = { x: -j.inArm.dir.x, z: -j.inArm.dir.z };
    const leftDir = { x: dIn.z, z: -dIn.x }; // left of travel
    let leftArm = null, rightArm = null, oppArm = null;
    for (const arm of j.node.armList) {
      if (arm === j.inArm) continue;
      const dl = dot(arm.dir, leftDir), dd = dot(arm.dir, dIn);
      if (dl > 0.7) leftArm = arm; else if (dl < -0.7) rightArm = arm; else if (dd > 0.7) oppArm = arm;
    }
    j.snap = {
      fromLeft: leftArm ? this._armTraffic(j.node, leftArm.name).tta : Infinity,
      fromRight: rightArm ? this._armTraffic(j.node, rightArm.name).tta : Infinity,
      oncoming: oppArm ? this._armTraffic(j.node, oppArm.name).tta : Infinity
    };
  }

  _junctionExit(c) {
    const j = this.junction;
    if (!j) return;
    this._junctionSnapshot(c);
    if (c.now - j.tEnter > 60) { this.junction = null; return; }
    if (!this.onLane || this.lane.from !== j.node) return;
    this.junction = null;
    const P = this.player, now = c.now, node = j.node, inArm = j.inArm, outArm = this.lane.fromArm;
    const dIn = { x: -inArm.dir.x, z: -inArm.dir.z };
    const m = outArm === inArm ? 'uturn' : classifyMovement(dIn, outArm.dir);
    const idx = j.inLane.index, count = j.inLane.count;
    const use = inArm.laneUse;
    let bad = false;
    const banned = node.banned && node.banned[inArm.name] && node.banned[inArm.name].includes(m);
    if (banned) {
      bad = true;
      const signId = m === 'left' ? 'no_left' : m === 'right' ? 'no_right' : 'no_uturn';
      this.report('PROHIBITED_TURN', `You ${m === 'uturn' ? 'made a U-turn' : 'turned ' + m} at ${this.locationText()} although a "${SIGN_TYPES[signId].name}" sign prohibits it.`, { correct: { note: 'Carry on and use the next junction, roundabout or U-turn point instead.' }, sign: signId });
    } else if (use && use[idx] && !use[idx].has(m)) {
      bad = true;
      // correct path: from an allowed lane through the matching connector
      let correct = null;
      for (let i = 0; i < count; i++) {
        if (!use[i].has(m)) continue;
        const conn = inArm.inLanes[i].next.find((cn) => cn.outArm === outArm);
        if (conn) {
          const inL = inArm.inLanes[i];
          correct = { path: [...inL.poly.slice(Math.max(0, inL.poly.length - 45), inL.poly.length, 2), ...conn.poly.slice(0, conn.poly.length, 2), ...conn.outLane.poly.slice(0, Math.min(25, conn.outLane.poly.length), 2)], note: `Use the ${laneName(i, count)} lane to go ${MOVE_NAME[m]}.` };
          break;
        }
      }
      this.report('WRONG_LANE_FOR_TURN', `You went ${MOVE_NAME[m]} from the ${laneName(idx, count)} lane, which is marked ${useList(use[idx])} only.`, { correct });
    }
    if (m === 'left' || m === 'right' || m === 'uturn') {
      const side = m === 'right' ? 'right' : 'left';
      const lead = this.db.param('indicator_min_lead_seconds', 0.8);
      const ind = P.indicatorActiveDuring(side, j.tEnter - 15 - j.stopT, j.tEnter + 0.3);
      if (!ind.active) { bad = true; this.report('NO_INDICATOR_TURN', `You turned ${m === 'uturn' ? 'round (U-turn)' : m} without signalling ${side}.`); }
      else if (ind.since > j.tEnter - lead) { bad = true; this.report('NO_INDICATOR_TURN', `You signalled ${side} only as you entered the junction. Signal well before you reach it (about ${this.db.param('indicator_turn_window_metres', 40)} m).`); }
      const mw = this.db.param('mirror_check_window_seconds', 6) + j.stopT;
      if (Math.max(P.checks[side + 'Mirror'], P.checks.rearMirror) < j.tEnter - mw) { bad = true; this.report('NO_MIRROR_CHECK', `You turned ${side === 'left' && m === 'uturn' ? 'round' : side} without checking your mirrors on the approach (tap ${side === 'left' ? 'Z' : 'X'}, hold R).`, { key: 'mirror_turn' }); }
    }
    if (node.type === 'tjunction' && j.snap) {
      const gw = this.db.param('give_way_min_time_gap_seconds', 3.0);
      if (inArm.name === node.minorArm) {
        const tta = m === 'right' ? j.snap.fromLeft : Math.min(j.snap.fromLeft, j.snap.fromRight);
        if (tta < gw) { bad = true; this.report('FAIL_GIVE_WAY_JUNCTION', `You pulled out of the side road in front of a vehicle on the main road that was only ${tta.toFixed(1)} s away.`, { correct: { stopAt: this._stopLineMid(inArm), note: 'Wait at the line until there is a safe gap.' } }); }
      } else if (m === 'left' && j.snap.oncoming < gw) {
        bad = true; this.report('FAIL_GIVE_WAY_ONCOMING', `You turned left across an oncoming vehicle that was only ${j.snap.oncoming.toFixed(1)} s away.`);
      }
    }
    if (node.type === 'uncontrolled' && j.snap) {
      const gw = this.db.param('give_way_min_time_gap_seconds', 3.0);
      this._leftRuleCheck(j);
      if (j.leftBad) bad = true;
      else if ((m === 'left' || m === 'uturn') && j.snap.oncoming < gw) { bad = true; this.report('FAIL_GIVE_WAY_ONCOMING', `You turned left across an oncoming vehicle that was only ${j.snap.oncoming.toFixed(1)} s away (turning rule).`); }
      else if (!bad) this.good('leftrule', 'Good: you checked the junction and gave way to the left (left-hand rule).', 200);
    }
    if (!bad && m !== 'straight') this.good('turn_' + m, `Good ${m === 'uturn' ? 'U-turn' : m + ' turn'}: correct lane, signal and observation.`);
  }

  // ------------------------------------------------------------------------------------------- roundabouts
  _roundabout(c) {
    let node = null;
    for (const n of Object.values(this.net.nodes)) if (n.type === 'roundabout' && dist(n.p, c.pos) < n.Ro + 30) node = n;
    if (!node) { this.ring = null; this.prevRFront = null; return; }
    const ctr = node.p;
    const rF = dist(c.front, ctr), rC = dist(c.pos, ctr);
    const gl = node.Ro + 1.2;
    if (this.onLane && this.lane.to === node) this.ringApproach = { lane: this.lane, t: c.now };
    const toC = { x: ctr.x - c.pos.x, z: ctr.z - c.pos.z };
    const inward = dot(c.fwd, toC) / (rC || 1);
    if (!this.ring) {
      if (this.prevRFront !== null && this.prevRFront > gl && rF <= gl && inward > 0.15 && c.v > 0.3) this._ringEntry(node, c);
    } else {
      const R = this.ring;
      const mid = node.Ri + node.ringLaneWidth;
      const lane = rC < mid - 0.4 ? 1 : rC > mid + 0.4 ? 0 : R.ringLane;
      const phiNow = ringAngleOf(ctr, c.pos);
      // the entry curve from the left approach lane crosses the outer-lane band on its way to the inner
      // lane, so only count a lane change once the car has settled (40 degrees round from where it entered)
      const turned = wrap360((phiNow - R.phiEntry) / DEG);
      if (R.ringLane === 0 && lane === 1 && c.now - R.tEntry > 1.5 && turned > 40 && turned < 350) this.report('RBT_LANE_CHANGE_INSIDE', 'You moved from the outer lane into the inner lane while going round the roundabout.', { cooldown: 10, sign: 'roundabout' });
      // inner -> outer: either the start of leaving (fine, checked at the exit) or a lane change inside
      if (R.ringLane === 1 && lane === 0) R.toOuter = { t: c.now, phi: phiNow, cut: this._outerLaneConflict(node, c, phiNow), reported: false };
      if (lane === 1) { R.lastInner = c.now; R.toOuter = null; }
      if (R.toOuter && !R.toOuter.reported && wrap360((phiNow - R.toOuter.phi) / DEG) > 75 && wrap360((phiNow - R.toOuter.phi) / DEG) < 300) {
        R.toOuter.reported = true;
        this.report('RBT_LANE_CHANGE_INSIDE', 'You moved from the inner lane to the outer lane and carried on round the roundabout. Keep the lane you entered in.', { cooldown: 10, sign: 'roundabout' });
      }
      R.ringLane = lane;
      if (rC > node.Ro + 0.6 && inward < -0.2) this._ringExit(node, c);
      else if (c.now - R.tEntry > 90 || rC > node.Ro + 25) this.ring = null;
    }
    // after leaving from the inner lane: which lane of the exit road did we end up in?
    const X = this.rbtExit;
    if (X && !this.ring && c.now - X.t > 1.8) {
      this.rbtExit = null;
      if (this.onLane && this.lane.road === X.road && this.lane.count >= 2 && this.lane.index !== this.lane.count - 1)
        this.report('RBT_EXIT_FROM_INNER_LANE', 'You left from the inner lane into the RIGHT-hand lane of the exit road, cutting across the path of the outer lane. Leave into the left-hand lane.', { sign: 'roundabout', key: 'rbt_exit_lane' });
    }
    this.prevRFront = rF;
  }

  // an AI vehicle in the outer lane, beside or just behind us, that is not leaving at our exit
  _outerLaneConflict(node, c, phiNow) {
    const ahead = { x: c.pos.x + c.fwd.x * 8, z: c.pos.z + c.fwd.z * 8 };
    const exitArm = this._nearestArm(node, ahead);
    const mid = node.Ri + node.ringLaneWidth, r0 = node.ringRadius(0);
    for (const o of this.traffic.vehicles) {
      const r = dist(o, node.p);
      if (r < mid || r > node.Ro + 0.5 || o.v < 1) continue;
      const op = o.path;
      if (op && op.kind === 'connector' && op.node === node && op.outArm === exitArm && op.ringLane === 0) continue;
      let d = ((ringAngleOf(node.p, o) - phiNow) / DEG) % 360; if (d > 180) d -= 360; if (d < -180) d += 360;
      const arc = d * DEG * r0; // > 0 ahead of us
      if (arc < 3 && arc > -(10 + Math.max(0, o.v - this.player.phys.v) * 1.6)) return { id: o.id, arc };
    }
    return null;
  }

  _nearestArm(node, p) {
    const ang = ringAngleOf(node.p, p);
    let best = null, bd = Infinity;
    for (const arm of node.armList) {
      let d = Math.abs(((ang - arm.angle) / DEG) % 360); if (d > 180) d = 360 - d;
      if (d < bd) { bd = d; best = arm; }
    }
    return best;
  }

  _ringEntry(node, c) {
    const ap = this.ringApproach && this.ringApproach.lane.to === node && c.now - this.ringApproach.t < 8 ? this.ringApproach.lane : null;
    const entryArm = ap ? ap.toArm : this._nearestArm(node, c.pos);
    const idx = ap ? ap.index : 0, count = ap ? ap.count : 1;
    this.ring = { node, entryArm, idx, count, tEntry: c.now, ringLane: null, lastInner: -99, lane: ap, phiEntry: ringAngleOf(node.p, c.pos) };
    // give way to traffic already on the roundabout (coming from the left)
    const phiC = entryArm.angle + 12 * DEG;
    let min = Infinity;
    for (const o of this.traffic.vehicles) {
      const p = o.path;
      if (!(p.kind === 'connector' && p.node === node && p.control.type === 'roundabout' && o.s > p.sYield - 1)) continue;
      if (p.outArm === entryArm) continue;
      const psi = ringAngleOf(node.p, o);
      const delta = wrap360((phiC - psi) / DEG);
      if (delta > 120) continue;
      const arc = delta * DEG * Math.max(dist(o, node.p), 6);
      const tta = arc < 7 ? 0 : arc / Math.max(o.v, 0.5);
      min = Math.min(min, tta);
    }
    const gw = this.db.param('give_way_min_time_gap_seconds', 3.0);
    if (min < gw) {
      const sl = entryArm.stopLine;
      this.report('RBT_FAIL_GIVE_WAY', `You entered the roundabout only ${min.toFixed(1)} s ahead of a vehicle already going round from your left.`, { correct: { stopAt: sl ? sl.pts[Math.floor(sl.pts.length / 2)] : null, note: 'Wait at the give-way line until the traffic from your left has passed.' } });
      this.ring.badEntry = true;
    }
  }

  _ringExit(node, c) {
    const R = this.ring; this.ring = null;
    const exitArm = this._nearestArm(node, c.pos);
    const N = node.armList.length;
    const ei = node.armList.indexOf(R.entryArm), xi = node.armList.indexOf(exitArm);
    const exitNumber = ((xi - ei + N) % N) || N;
    let delta = wrap360((exitArm.angle - R.entryArm.angle) / DEG); if (delta < 1) delta = 360;
    const mv = delta < 135 ? 'right (1st exit)' : delta < 225 ? 'straight on' : delta < 315 ? 'left' : 'a U-turn';
    let bad = !!R.badEntry;
    if (R.count >= 2) {
      const ok = R.idx === 0 ? delta <= 200 : R.idx === R.count - 1 ? delta >= 160 : true;
      if (!ok) {
        bad = true;
        const goodIdx = R.idx === 0 ? R.count - 1 : 0;
        const inL = R.entryArm.inLanes[goodIdx];
        const conn = inL && inL.next.find((cn) => cn.outArm === exitArm);
        const correct = conn ? { path: [...inL.poly.slice(Math.max(0, inL.poly.length - 40), inL.poly.length, 2), ...conn.poly.slice(0, conn.poly.length, 2)], note: `Approach in the ${laneName(goodIdx, R.count)} lane for this exit.` } : null;
        this.report('RBT_WRONG_ENTRY_LANE', R.idx === 0
          ? `You approached in the right-hand lane but went ${mv} (${ORD[exitNumber]} exit). The right-hand lane is for the 1st exit (right) and straight on.`
          : `You approached in the left-hand lane but took the 1st exit (right), cutting across the right-hand lane.`, { correct });
      }
    }
    // leaving from the inner lane (handbook §2.2.3): allowed, but check right and give way to the outer lane
    const fromInner = (R.toOuter && !R.toOuter.reported) || c.now - R.lastInner < 1.2;
    if (fromInner) {
      const tCross = R.toOuter ? R.toOuter.t : c.now;
      const win = this.db.param('rbt_exit_check_window_seconds', 6);
      const P = this.player;
      if (R.toOuter && R.toOuter.cut) { bad = true; this.report('RBT_EXIT_FROM_INNER_LANE', 'You left from the inner lane and cut across a vehicle that was coming up in the outer lane on your right.', { sign: 'roundabout' }); }
      else if (Math.max(P.checks.rightMirror, P.checks.rightShoulder) < tCross - win) { bad = true; this.report('RBT_EXIT_FROM_INNER_LANE', 'You left from the inner lane without checking the outer lane on your right (tap X for the right mirror, hold X to look over your right shoulder).', { sign: 'roundabout' }); }
      this.rbtExit = { t: c.now, road: exitArm.road, node };
    }
    const lead = this.db.param('indicator_min_lead_seconds', 0.8);
    const ind = this.player.indicatorActiveDuring('right', c.now - 6, c.now);
    if (!ind.active || ind.since > c.now - lead) { bad = true; this.report('NO_INDICATOR_ROUNDABOUT', `You left the roundabout at the ${ORD[exitNumber]} exit without signalling right before your exit.`); }
    if (!bad) this.good('roundabout', `Good roundabout: right lane choice, gave way, kept your lane and signalled right to leave at the ${ORD[exitNumber]} exit.`);
  }

  _yellowBox(c) {
    const zn = this.net.nodeZoneAt(c.pos.x, c.pos.z);
    if (zn && zn.yellowBox) {
      if (this.boxNode !== zn) { this.boxNode = zn; this.boxT = 0; this.boxReported = false; this.boxLeftTurner = !!(this.lane && this.lane.toArm && this.lane.toArm.laneUse && this.lane.toArm.laneUse[this.lane.index] && (this.lane.toArm.laneUse[this.lane.index].has('left') || this.lane.toArm.laneUse[this.lane.index].has('uturn'))); }
      // handbook marking 634: you may wait in the box to turn left when only oncoming traffic stops you
      let waitingToTurnLeft = false;
      if (this.boxLeftTurner && this.player.indicator === 'left') {
        for (const o of this.traffic.vehicles) {
          if (o.v < 1.5) continue;
          const rx = o.x - c.pos.x, rz = o.z - c.pos.z;
          if (rx * rx + rz * rz > 45 * 45) continue;
          if (o.dir.x * c.fwd.x + o.dir.z * c.fwd.z < -0.6) { waitingToTurnLeft = true; break; }
        }
      }
      if (c.kmh < 1 && !waitingToTurnLeft) this.boxT += c.dt;
      if (this.boxT > this.db.param('yellow_box_stop_seconds', 1.5) && !this.boxReported) {
        this.boxReported = true;
        this.report('YELLOW_BOX', 'You stopped inside the yellow box junction, blocking it.');
      }
    } else { this.boxNode = null; this.boxT = 0; }
  }

  // ------------------------------------------------------------------------------------------- pedestrians
  _crossings(c) {
    const P = this.player;
    for (const cr of this.net.crossings) {
      const rx = c.pos.x - cr.center.x, rz = c.pos.z - cr.center.z;
      if (rx * rx + rz * rz > 60 * 60) { this.crossA.delete(cr.id); this.zebraWait.delete(cr.id); continue; }
      const a = rx * cr.roadDir.x + rz * cr.roadDir.z;
      const r = rightOf(cr.roadDir);
      const lat = rx * r.x + rz * r.z;
      // zebra: remember whether we could have stopped when a pedestrian started waiting
      if (cr.type === 'zebra') {
        const approaching = -a * Math.sign(dot(c.fwd, cr.roadDir) || 1);
        if ((cr.waiting > 0 || cr.pedsOn > 0) && !this.zebraWait.has(cr.id)) {
          const v = Math.max(0, c.v);
          const d = approaching - this.HL - cr.width / 2;
          this.zebraWait.set(cr.id, { t: c.now, canStop: d > v * 1.0 + (v * v) / (2 * 4.5) + 1 });
        } else if (cr.waiting === 0 && cr.pedsOn === 0) this.zebraWait.delete(cr.id);
      }
      const prev = this.crossA.get(cr.id);
      this.crossA.set(cr.id, a);
      if (prev === undefined || Math.abs(lat) > cr.halfRoad + 0.5) continue;
      if (prev * a < 0 && c.kmh > 3) {
        const zw = this.zebraWait.get(cr.id);
        const kind = cr.type === 'zebra' ? 'zebra crossing' : 'pedestrian crossing';
        if (cr.pedsOn > 0 && (cr.type !== 'zebra' || !zw || zw.canStop)) this.report('PEDESTRIAN_CROSSING', `You drove over the ${kind} at ${Math.round(c.kmh)} km/h while a pedestrian was on it.`, { key: 'ped_' + cr.id, cooldown: 10, sign: 'w_pedestrian' });
        else if (cr.type === 'zebra' && cr.waiting > 0 && zw && zw.canStop) this.report('PEDESTRIAN_CROSSING', `A pedestrian was waiting at the zebra crossing and you drove on at ${Math.round(c.kmh)} km/h instead of stopping.`, { key: 'ped_' + cr.id, cooldown: 10, sign: 'w_pedestrian' });
        // handbook §1.6.1 / §5.2.7: passing a vehicle that has stopped (or nearly) just before the crossing
        if (cr.type === 'zebra') {
          for (const o of this.traffic.vehicles) {
            if (o.v > 2.0 || o.dir.x * c.fwd.x + o.dir.z * c.fwd.z < 0.7) continue;
            const ox = o.x - cr.center.x, oz = o.z - cr.center.z;
            const oa = (ox * cr.roadDir.x + oz * cr.roadDir.z) * Math.sign(dot(c.fwd, cr.roadDir) || 1); // >0 = beyond the crossing
            const olat = ox * r.x + oz * r.z; // signed, same axis as the player's 'lat'
            if (oa > -(o.halfLen + cr.width / 2 + 9) && oa < -(cr.width / 2) && Math.abs(olat) < cr.halfRoad && Math.abs(olat - lat) > 1.8) {
              this.report('OVERTAKE_STOPPED_FOR_PEDESTRIAN', `You drove over the zebra crossing past a vehicle that had stopped in front of it in the next lane (it was doing ${Math.round(o.v * 3.6)} km/h). It had probably stopped for a pedestrian.`, { key: 'ovp_' + cr.id, cooldown: 10, sign: 'w_pedestrian' });
              break;
            }
          }
        }
      }
      void P;
    }
  }

  _jaywalkers(c) {
    if (c.v < 4) return;
    for (const p of this.peds.list) {
      if (!p.jaywalking || p.hit) continue;
      const rx = p.x - c.pos.x, rz = p.z - c.pos.z;
      const along = rx * c.fwd.x + rz * c.fwd.z;
      if (along < 2 || along > 30) continue;
      const lat = Math.abs(rx * c.fwd.z - rz * c.fwd.x);
      if (lat > 2.2) continue;
      const ttc = (along - this.HL) / c.v;
      if (ttc < 1.6) this.report('JAYWALKER_AWARENESS', `A pedestrian was crossing the road ahead (not at a crossing) and you were only ${ttc.toFixed(1)} s away at ${Math.round(c.kmh)} km/h.`, { key: 'jay', cooldown: 20 });
    }
  }

  // ------------------------------------------------------------------------------------------- lane discipline
  _laneDiscipline(c) {
    const ph = this.player.phys;
    // sudden swerve: large sideways acceleration on a straight road
    if (this.onLane && c.kmh > 45 && Math.abs(ph.latAccel) > 4.0) this.swerveT += c.dt; else this.swerveT = 0;
    if (this.swerveT > 0.3) { this.report('SUDDEN_SWERVE', `You swerved sharply at ${Math.round(c.kmh)} km/h (sideways acceleration ${Math.abs(ph.latAccel).toFixed(1)} m/s²).`, { cooldown: 15 }); this.swerveT = 0; }
    // staying in the left lane / slow in the fast lane
    const lane = this.lane;
    if (this.onLane && lane.count >= 2 && lane.index === lane.count - 1 && c.kmh > 10) {
      this.fastT += c.dt;
      const toEnd = lane.poly.length - this.laneS;
      if (this.fastT > this.db.param('slow_fast_lane_duration_seconds', 10) && toEnd > 110 && !this.fastReported) {
        const right = lane.siblings[lane.index - 1];
        let rightFree = true, aheadInLane = false;
        for (const o of this.traffic.vehicles) {
          if (o.path === right && Math.abs(o.s - this.laneS) < 35) rightFree = false;
          if (o.path === lane && o.s > this.laneS && o.s - this.laneS < 70) aheadInLane = true;
        }
        if (c.kmh < this.limit - this.db.param('slow_fast_lane_margin_kmh', 20)) { this.fastReported = true; this.report('SLOW_IN_FAST_LANE', `You drove at ${Math.round(c.kmh)} km/h in the left (fast) lane of a ${this.limit} km/h road.`); }
        else if (rightFree && !aheadInLane) { this.fastReported = true; this.report('KEEP_RIGHT', 'You stayed in the left-hand lane although the lane to your right was free.'); }
      }
    } else if (!(this.onLane && lane.index === lane.count - 1)) { this.fastT = 0; this.fastReported = false; }
    // overtaking from the right: moved right, then passed a vehicle on its right side
    const llc = this.lastLaneChange;
    if (this.onLane && lane.count >= 2 && llc && llc.side === 'right' && c.now - llc.t < 15) {
      for (const o of this.traffic.vehicles) {
        if (o.path.kind !== 'lane' || o.path.siblings !== lane.siblings || o.path.index <= lane.index) { this.passRel.delete(o.id); continue; }
        const rel = this.laneS - o.s;
        const prev = this.passRel.get(o.id);
        this.passRel.set(o.id, rel);
        if (prev !== undefined && prev < 0 && rel >= 0 && o.v > 5 && c.v > o.v + 0.5) this.report('OVERTAKE_FROM_RIGHT', `You moved to the right-hand lane and then passed a car doing ${Math.round(o.v * 3.6)} km/h on its right side.`, { cooldown: 20 });
      }
    } else this.passRel.clear();
  }

  _lights(c) {
    const P = this.player;
    // hazards while moving
    if (P.hazard && c.kmh > this.db.param('hazard_moving_kmh', 5)) this.hazardT += c.dt; else this.hazardT = 0;
    if (this.hazardT > this.db.param('hazard_moving_duration_seconds', 5)) { this.report('HAZARD_LIGHTS_MOVING', `You drove at ${Math.round(c.kmh)} km/h with the hazard lights on.`, { cooldown: 30 }); this.hazardT = 0; }
    // indicator left on
    if (P.indicator !== this.indLastState) { this.indOnT = 0; this.indLastState = P.indicator; this.indReported = false; }
    if (P.indicator !== 'off' && c.kmh > 15) this.indOnT += c.dt;
    if (this.indOnT > 25 && !this.indReported) { this.indReported = true; this.report('INDICATOR_LEFT_ON', `Your ${P.indicator} indicator has been flashing for ${Math.round(this.indOnT)} s without a turn or lane change.`); }
  }

  _predrive(c) {
    if (this.checklistDone || !this.checklist || c.kmh < 5) return;
    this.checklistDone = true;
    const cl = this.checklist;
    if (!cl.seatbelt) this.report('SEATBELT', 'You started driving without fastening your seatbelt (pre-drive checklist).');
    if (cl.hasChild && !cl.childSeat) this.report('CHILD_SEAT', 'You started driving with a young child who was not in a suitable child seat (pre-drive checklist).');
    if (!cl.phone) this.report('PHONE_USE', 'Your phone was not put away / in a hands-free holder before driving (pre-drive checklist).');
    if (!cl.adjust) this.report('PRE_DRIVE_ADJUST', 'You did not adjust your seat, steering and mirrors before moving off (pre-drive checklist).');
  }

  // ------------------------------------------------------------------------------------------- stopping (handbook §2.6)
  _distToJunctions(lane, s) {
    // distance from the car's front to the junction edge ahead, and from its rear to the junction behind
    const edgeOff = (node, arm) => {
      if (!arm) return 0;
      if (isBoxNode(node)) return arm.off - (arm.boxEdge ?? 0);
      if (node.type === 'roundabout') return arm.off - (node.Ro + 1.2);
      return null; // bends and cul-de-sacs are not junctions
    };
    const ea = edgeOff(lane.to, lane.toArm), eb = edgeOff(lane.from, lane.fromArm);
    return {
      ahead: ea === null ? Infinity : lane.poly.length - s - this.HL + ea,
      behind: eb === null ? Infinity : s - this.HL + eb
    };
  }

  _stopping(c) {
    const P = this.player, ph = P.phys;
    const lane = this.onLane ? this.lane : null;
    const stopped = Math.abs(c.v) < 0.3; void ph;
    if (!stopped || !lane || this.net.nodeZoneAt(c.pos.x, c.pos.z)) { this.stopT = 0; this.stopReported = false; return; }
    this.stopT += c.dt;
    if (this.stopReported || this.stopT < this.db.param('stopped_on_road_seconds', 6)) return;
    // legitimate reasons to stand still in a traffic lane
    if (this.gap && this.gap.gap < 25) return;                                   // queueing
    const toEnd = lane.poly.length - this.laneS - this.HL, n = lane.to;
    if (toEnd < 14 && (isBoxNode(n) || n.type === 'roundabout')) return;          // waiting at a line / to turn
    if (n.type === 'signal' && toEnd < 70 && this.signals.stateForArm(n, lane.toArm.name) !== 'green') return;
    for (const lc of lane.crossings) { const d = lc.s - this.laneS; if (d > -3 && d < 22 && (lc.crossing.pedsOn > 0 || lc.crossing.waiting > 0)) return; }
    for (const p of this.peds.list) { const rx = p.x - c.pos.x, rz = p.z - c.pos.z, al = rx * c.fwd.x + rz * c.fwd.z; if (al > 0 && al < 15 && Math.abs(rx * c.fwd.z - rz * c.fwd.x) < 3) return; }
    this.stopReported = true;
    if (P.hazard) {
      if (!this.emergencyInfoShown) { this.emergencyInfoShown = true; this.info('Stopped in the road with hazard lights on. Only do this in a real emergency: pull as far right as you can, get passengers out behind the barrier, put out the warning triangle and call 999 (handbook §5.5).'); }
      return;
    }
    const lim = this.db.param('stop_near_junction_metres', 15);
    const dj = this._distToJunctions(lane, this.laneS);
    let crossD = Infinity; for (const lc of lane.crossings) crossD = Math.min(crossD, Math.abs(lc.s - this.laneS) - this.HL - lc.crossing.width / 2);
    const name = lane.road.name ? lane.road.name.en : 'the road';
    const correct = { note: 'Only stop where stopping is allowed: a parking bay, lay-by or side road, at least 15 m from junctions and crossings.' };
    if (Math.min(dj.ahead, dj.behind) < lim || crossD < lim) {
      const what = crossD < lim ? `${Math.max(0, Math.round(crossD))} m from a pedestrian crossing` : `${Math.max(0, Math.round(Math.min(dj.ahead, dj.behind)))} m from a junction`;
      this.report('STOP_NEAR_JUNCTION', `You stopped in the lane on ${name}, only ${what}, for no traffic reason.`, { correct, sign: 'no_stopping' });
    } else if (lane.road.noStopping) {
      this.report('NO_STOPPING_ZONE', `You stopped on ${name}, which is a no-stopping road (No Stopping signs and a continuous yellow line at the kerb).`, { correct, sign: 'no_stopping' });
    } else {
      this.report('STOPPING_ON_ROAD', `You stopped in the traffic lane on ${name} for ${Math.round(this.stopT)} s with no queue, light, sign or pedestrian ahead.`, { correct });
    }
  }

  // ------------------------------------------------------------------------------------------- speed humps
  _humps(c) {
    if (!this.net.humps || !this.net.humps.length) return;
    const h = this.net.humpAt(c.front.x, c.front.z);
    if (!h) return;
    const last = this.humpHit.get(h.hump.id) ?? -99;
    if (c.now - last < 4) return;
    this.humpHit.set(h.hump.id, c.now);
    const maxK = this.db.param('hump_max_kmh', 25);
    if (c.kmh > maxK) this.report('HUMP_TOO_FAST', `You drove over a speed hump at ${Math.round(c.kmh)} km/h.`, { key: 'hump', cooldown: 8, sign: 'w_bump', correct: { note: `Slow down to under ${maxK} km/h before the hump.` } });
    else if (c.kmh > 3) this.good('hump', 'Good: you slowed right down for the speed hump.', 240);
  }

  // ------------------------------------------------------------------------------------------- horn (handbook §1.9.2)
  _horn(c) {
    const on = !!(c.input && c.input.horn);
    if (!on) { this.hornT = 0; this.hornWas = false; return; }
    this.hornT += c.dt;
    // sounding the horn to avert a danger right in front of you is what it is for
    let danger = !!(this.gap && this.gap.gap < 10 && c.v > 1);
    for (const p of this.peds.list) { const rx = p.x - c.pos.x, rz = p.z - c.pos.z, al = rx * c.fwd.x + rz * c.fwd.z; if (al > 0 && al < 20 && Math.abs(rx * c.fwd.z - rz * c.fwd.x) < 4) danger = true; }
    const road = this.lane && this.lane.road;
    if (!this.hornWas && road && road.school && !danger) this.report('HORN_MISUSE', `You used the horn on ${road.name ? road.name.en : 'this road'}, next to the school, where a No Horn sign is posted.`, { key: 'horn_zone', cooldown: 20, sign: 'no_horn' });
    if (this.hornT > this.db.param('horn_max_seconds', 2.0) && !danger) { this.report('HORN_MISUSE', `You held the horn for more than ${this.db.param('horn_max_seconds', 2.0)} s with no danger to warn about.`, { key: 'horn_long', cooldown: 15, sign: 'no_horn' }); this.hornT = -30; }
    this.hornWas = true;
  }

  // ------------------------------------------------------------------------------------------- Exit and Entering rule (§1.4.3)
  _joining(c) {
    // the car's FRONT reaching a lane counts as entering the road (the centre is still on the kerb then)
    let frontAtLane = false;
    if (!this.loc) for (const p of this.net.pathsNear(c.front.x, c.front.z)) { if (p.kind === 'lane' && p.poly.project(c.front.x, c.front.z).d2 < 3.2 * 3.2) { frontAtLane = true; break; } }
    if (!this.loc && !frontAtLane) {
      this.offLaneT += c.dt;
      if (this.scenery && this.scenery.isPaved && this.scenery.isPaved(c.pos.x, c.pos.z)) this.joinFrom = 'car park';
      else if (!this.joinFrom && this.offLaneT > 2) this.joinFrom = 'off-road area';
      return;
    }
    // back at the road edge after a while off it: judge the gap NOW (drivers on the road react to us within
    // a second, so waiting until we are straight in the lane would hide the danger), report once in a lane
    const tta = (lane, s) => {
      let worst = Infinity;
      for (const o of this.traffic.vehicles) {
        let ds;
        if (o.path === lane) ds = s - o.s;
        else if (o.path.kind === 'connector' && o.path.outLane === lane) ds = s + (o.path.poly.length - o.s);
        else continue;
        if (ds < 0 || ds > 90 || o.v < 1) continue;
        worst = Math.min(worst, (ds - this.HL - o.halfLen) / o.v);
      }
      return worst;
    };
    if (this.offLaneT > 2.5) {
      let worst = Infinity;
      for (const p of this.net.pathsNear(c.front.x, c.front.z)) {
        if (p.kind !== 'lane') continue;
        const pr = p.poly.project(c.front.x, c.front.z);
        if (pr.d2 < 36) worst = Math.min(worst, tta(p, pr.s));
      }
      this.joinPending = { t: c.now, from: this.joinFrom, worst };
      if (worst < 3.0 && Math.abs(c.v) > 0.5) {
        this.joinPending = null;
        this.report('ENTERING_ROAD_DANGEROUSLY', `You came out of the ${this.joinFrom || 'side of the road'} into the road only ${Math.max(0, worst).toFixed(1)} s in front of a vehicle already on it.`, { cooldown: 15 });
      }
    }
    this.offLaneT = 0; this.joinFrom = null;
    const JP = this.joinPending;
    if (JP && c.now - JP.t > 6) this.joinPending = null;
    if (JP && this.onLane && Math.abs(c.v) > 0.5) {
      this.joinPending = null;
      const lane = this.lane;
      const worst = Math.min(JP.worst, tta(lane, this.laneS));
      const from = JP.from || 'side of the road';
      if (worst < 3.0) this.report('ENTERING_ROAD_DANGEROUSLY', `You came out of the ${from} onto ${lane.road.name ? lane.road.name.en : 'the road'} only ${Math.max(0, worst).toFixed(1)} s in front of a vehicle already on it.`, { cooldown: 15 });
      else this.good('joinroad', 'Good: you waited for a safe gap before joining the road (Exit and Entering rule).', 200);
    }
  }

  // ------------------------------------------------------------------------------------------- signs ahead (HUD learning aid)
  _signsAhead(c) {
    const plan = this.signPlan; if (!plan) return;
    if (!this._signGrid) {
      this._signGrid = new Map();
      for (const s of plan) { const k = Math.floor(s.x / 40) + ',' + Math.floor(s.z / 40); if (!this._signGrid.has(k)) this._signGrid.set(k, []); this._signGrid.get(k).push(s); }
    }
    this._signTick = (this._signTick || 0) + c.dt;
    if (this._signTick < 0.15) return;
    this._signTick = 0;
    const r = { x: -c.fwd.z, z: c.fwd.x };
    const gx = Math.floor(c.pos.x / 40), gz = Math.floor(c.pos.z / 40);
    let best = null;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      for (const s of this._signGrid.get((gx + i) + ',' + (gz + j)) || []) {
        if (s.dir.x * c.fwd.x + s.dir.z * c.fwd.z < 0.75) continue;
        const dx = s.x - c.pos.x, dz = s.z - c.pos.z;
        const along = dx * c.fwd.x + dz * c.fwd.z; if (along < 2 || along > 55) continue;
        const lat = dx * r.x + dz * r.z; if (lat < -14 || lat > 10) continue;
        if (this.signSeenAt.has(s) && c.now - this.signSeenAt.get(s) < 40) continue;
        if (!best || along < best.along) best = { s, along };
      }
    }
    if (best) {
      this.signSeenAt.set(best.s, c.now);
      this.signFeed.unshift({ type: best.s.type, t: c.now });
      if (this.signFeed.length > 3) this.signFeed.length = 3;
    }
    this.signNow = this.signFeed.filter((f) => c.now - f.t < 8);
  }

  // ------------------------------------------------------------------------------------------- coaching tips (HUD)
  // ------------------------------------------------------------------------------------------- emergency vehicles
  // Handbook §1.5.1: give way to emergency vehicles with lights or sirens - slow down, move to the side and stop
  // if necessary. Here: an ambulance close behind you in your lane while there is a lane to your right you could
  // move into counts as blocking it after a few seconds.
  _emergency(c) {
    this.emNear = null;
    const list = this.traffic ? this.traffic.vehicles : [];
    let best = null;
    for (const ev of list) {
      if (!ev.emergency) continue;
      const rx = ev.x - c.pos.x, rz = ev.z - c.pos.z;
      const d = Math.hypot(rx, rz);
      if (d > 150) continue;
      const along = -(rx * c.fwd.x + rz * c.fwd.z);            // > 0: behind us
      const lat = rx * -c.fwd.z + rz * c.fwd.x;                 // > 0: to our right
      const same = ev.dir.x * c.fwd.x + ev.dir.z * c.fwd.z > 0.8;
      if (!best || d < best.d) best = { ev, d, along, lat, same, behind: same && along > 0 };
    }
    if (!best) { this.emT = Math.max(0, this.emT - c.dt * 2); return; }
    this.emNear = best;
    if (!this.emSeen.has(best.ev.id) && best.d < 110) {
      this.emSeen.add(best.ev.id);
      this.info('🚑 Ambulance with siren and flashing lights approaching. Give way: signal right, move to the right lane when safe, slow down and let it pass (handbook §1.5.1).');
    }
    if (best.behind && Math.abs(best.lat) < 1.8 && best.along < 60) this.emFollowed = best.ev.id;
    if (this.emFollowed === best.ev.id && best.same && best.along < -3) {
      // it was behind us in our lane and has now gone past
      if (!this.emBlocked.has(best.ev.id)) this.good('emergency', 'Good: you moved over and let the emergency vehicle pass.', 120);
      this.emFollowed = null;
    }
    const lane = this.onLane ? this.lane : null;
    const blocking = best.behind && best.along > 2 && best.along < 45 && Math.abs(best.lat) < 1.8 && lane && lane.index > 0 && c.kmh > 3;
    if (blocking) {
      this.emT += c.dt;
      const lim = this.db.param('emergency_block_seconds', 6);
      if (this.emT > lim) {
        this.emBlocked.add(best.ev.id);
        this.report('EMERGENCY_VEHICLE', `An ambulance with its siren on was ${Math.round(best.along)} m behind you in your lane for ${Math.round(this.emT)} s and you did not move to the right to let it pass.`, { key: 'emergency_' + best.ev.id, cooldown: 60 });
      }
    } else {
      this.emT = Math.max(0, this.emT - c.dt * 2);
    }
  }

  _coach(c) {
    if (this.settings.coachTips === false) { this.tip = ''; return; }
    let tip = '';
    const lane = this.onLane ? this.lane : null;
    if (lane) {
      const toEnd = lane.poly.length - this.laneS;
      const n = lane.to;
      if (n.type === 'roundabout' && toEnd < 110) {
        tip = lane.count >= 2
          ? (lane.index === 0 ? 'Roundabout ahead. RIGHT lane: 1st exit (right) or straight on, and stay in the outer lane. Give way to traffic from your LEFT.' : 'Roundabout ahead. LEFT lane: straight on, left or U-turn, and stay in the inner lane. Give way to traffic from your LEFT.')
          : 'Roundabout ahead: slow down and give way to traffic already on it (from your left).';
        tip += ' Signal right before your exit.';
      } else if (n.type === 'uncontrolled' && toEnd < 70) {
        tip = 'Junction with no signs or lights: slow down and give way to traffic from your LEFT (left-hand rule).';
        if (this.player.indicator === 'left') tip += ' Turning left: also give way to oncoming traffic.';
      } else if (n.type === 'signal' && toEnd < 110) {
        const st = this.signals.stateForArm(n, lane.toArm.name);
        const use = lane.toArm.laneUse && lane.toArm.laneUse[lane.index];
        tip = `Traffic lights ahead (${st.toUpperCase()}).` + (use ? ` Your lane: ${useList(use)}.` : '') + (n.yellowBox ? ' Yellow box: do not enter unless your exit is clear.' : '');
      } else if (n.type === 'tjunction' && lane.toArm.name === n.minorArm && toEnd < 80) {
        tip = n.control === 'stop' ? 'STOP sign ahead: stop completely at the line, look left and right, go only when clear.' : 'GIVE WAY ahead: slow down, let main-road traffic pass, then go.';
      } else if (n.type === 'tjunction' && toEnd < 70) {
        tip = 'Junction ahead: watch for cars pulling out. Turning left? Give way to oncoming traffic.';
      }
      if (!tip && lane.road.oneway && toEnd < 80) tip = 'One-way street. To turn left at the end, keep to the left-hand lane; to turn right, keep right.';
      if (!tip && lane.road.school) tip = 'School area: children may run out. Keep your speed down and do not use the horn.';
      for (const h of lane.humps) { const d = h.s - this.laneS; if (d > 0 && d < 60) { tip = `Speed hump in ${Math.round(d)} m: slow to a crawl (under ${this.db.param('hump_max_kmh', 25)} km/h).`; break; } }
      for (const lc of lane.crossings) {
        const d = lc.s - this.laneS;
        if (d > 0 && d < 70) {
          const cr = lc.crossing;
          if (cr.type === 'zebra') tip = (cr.waiting > 0 || cr.pedsOn > 0) ? 'Pedestrian at the zebra crossing ahead: be ready to STOP and let them cross.' : 'Zebra crossing ahead: check the pavements for people about to cross. Never overtake a car that stops here.';
          break;
        }
      }
    } else if (this.ring) tip = this.ring.ringLane === 1 ? 'Inner lane: keep it. Before your exit signal right, check the right mirror and over your right shoulder, let the outer lane pass, then leave into the left-hand lane.' : 'Outer lane: keep it. Signal right after passing the exit before yours.';
    if (this.wrongSide) tip = 'You are on the wrong side of the road. Finish overtaking quickly and return to the right when you see the overtaken car in your rear-view mirror.';
    if (this.gap && this.gap.timeGap < this.db.param('tailgating_safe_gap_seconds', 3.0) && c.kmh > 20) tip = `Gap to the car ahead: ${this.gap.timeGap.toFixed(1)} s. Use the three-second rule: drop back to 3 seconds.`;
    if (this.surfaceIssue) tip = `You are on ${this.surfaceIssue}. Steer back onto the road.`;
    const em = this.emNear;
    if (em && em.behind && em.along < 80) {
      tip = this.onLane && this.lane && this.lane.index > 0
        ? '🚑 Ambulance behind you with siren on: signal right and move to the right lane when it is safe, then let it pass. Do not brake suddenly.'
        : '🚑 Ambulance behind you with siren on: keep right, slow down and let it pass. Stop at the side if needed. Do not brake suddenly.';
    } else if (em && !em.behind && em.d < 40) tip = '🚑 Emergency vehicle nearby: keep clear, do not follow it and do not block junctions.';
    this.tip = tip;
  }

  // ------------------------------------------------------------------------------------------- summary
  summary() {
    const list = this.violations.filter((v) => !v.superseded);
    let score = 100, fineC = 0, ptsC = 0, fineR = 0, ptsR = 0, impR = 0, impC = 0;
    const byCat = new Map(), byRule = new Map();
    for (const v of list) {
      score -= v.deduction;
      const c = v.penalty.counted;
      if (c.confirmed) { fineC += c.fine; ptsC += c.points; impC = Math.max(impC, c.impound); } else if (c.source === 'reported') { fineR += c.fine; ptsR += c.points; impR = Math.max(impR, c.impound); }
      const cat = v.rule.category;
      byCat.set(cat, (byCat.get(cat) || 0) + v.deduction);
      byRule.set(v.ruleId, (byRule.get(v.ruleId) || 0) + 1);
    }
    return {
      violations: list, score: Math.max(0, score),
      confirmed: { fine: fineC, points: ptsC, impound: impC },
      reported: { fine: fineR, points: ptsR, impound: impR },
      threshold: this.db.meta.black_points_suspension_threshold,
      weakest: [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3),
      byRule, distanceKm: this.distance / 1000
    };
  }
}
