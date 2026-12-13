// Rules engine: watches the learner's driving every frame and reports violations.
// Every report explains (1) what you did - generated here from the actual situation,
// (2) the rule - rule.description from uae_rules.json, and (3) the correct action - rule.correct_behaviour.
// Thresholds come from uae_rules.json "parameters". Penalties are never computed here, only looked up.
import { dist, dot, sub, rightOf, ringAngleOf, ringTangent, DEG, wrap360 } from '../core/math2d.js';
import { classifyMovement, SURF } from '../world/roadNetwork.js';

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
    this.boxT = 0; this.boxNode = null; this.boxReported = false;
    this.lastLaneChange = null;
    this.checklist = null; this.checklistDone = false;
    this.prevRFront = null;
    this.tip = '';
    this.goodShown = new Map();
    this.distance = 0;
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
      superseded: false, replay: null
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
          const v = this.report(rid, what, { key: 'speed', cooldown: 0, correct: { note: `Keep at or below ${this.limit} km/h.` } });
          if (v) { if (upgrade) ep.last.superseded = true; ep.last = v; ep.lastAt = c.now; ep.maxExcess = excess; }
        }
      }
    } else if (this.speedEp) {
      this.speedEp.underT += c.dt;
      if (this.speedEp.underT > 1.5) this.speedEp = null;
    }
  }

  _wrongWay(c) {
    let wrong = false;
    const ph = this.player.phys;
    if (c.v > 1 && ph.gear === 'D') {
      const n = this.nearest;
      if (n && n.d < 1.3 && n.path.kind === 'lane' && n.align < -0.3) wrong = true;
      const zn = this.net.nodeZoneAt(c.pos.x, c.pos.z);
      if (zn && (zn.type === 'roundabout' || zn.type === 'culdesac')) {
        const r = dist(c.pos, zn.p);
        if (r > zn.Ri && r < zn.Ro) {
          const t = ringTangent(ringAngleOf(zn.p, c.pos));
          if (dot(t, c.fwd) < -0.3) wrong = true;
        }
      }
    }
    this.wrongT = wrong ? this.wrongT + c.dt : 0;
    if (this.wrongT > this.db.param('wrong_way_duration_seconds', 1.2)) {
      const n = this.nearest;
      const onRing = !(n && n.path.kind === 'lane' && n.align < -0.3);
      this.report('WRONG_WAY', onRing ? 'You drove clockwise around the roundabout, against the flow of traffic.' : `You were driving on the wrong side of ${n.path.road.name ? n.path.road.name.en : 'the road'}, against oncoming traffic.`, { cooldown: 20 });
    }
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
      this.report('TAILGATING', `You followed the vehicle ahead with only a ${this.gap.timeGap.toFixed(1)}-second gap (${Math.max(0, Math.round(this.gap.gap))} m at ${Math.round(c.kmh)} km/h). You need at least 2 seconds.`, { cooldown: 15 });
      this.tailT = 0;
    }
  }

  // ------------------------------------------------------------------------------------------- junctions
  _approach(c) {
    if (this.onLane) {
      const lane = this.lane, node = lane.to;
      if (node.type === 'signal' || node.type === 'tjunction') {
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
    if (!j || j.snap || j.node.type !== 'tjunction') return;
    // take the snapshot when the car's front reaches the edge of the main road (or enters the junction box) while moving
    const L = j.inLane, end = L.poly.pts[L.poly.pts.length - 1];
    const past = (c.front.x - end.x) * L.dir.x + (c.front.z - end.z) * L.dir.z;
    const edge = Math.max(0, (j.inArm.off ?? 0) - (j.inArm.boxEdge ?? 0)) - 0.5;
    if (c.kmh < 5 || (past < edge && this.net.nodeZoneAt(c.front.x, c.front.z) !== j.node)) return;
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
    if (use && use[idx] && !use[idx].has(m)) {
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
      // the entry curve from the left approach lane crosses the outer-lane band on its way to the inner
      // lane, so only count a lane change once the car has settled (40 degrees round from where it entered)
      const turned = wrap360((ringAngleOf(ctr, c.pos) - R.phiEntry) / DEG);
      if (R.ringLane === 0 && lane === 1 && c.now - R.tEntry > 1.5 && turned > 40 && turned < 350) this.report('RBT_LANE_CHANGE_INSIDE', 'You moved from the outer lane into the inner lane while going round the roundabout.', { cooldown: 10 });
      R.ringLane = lane;
      if (lane === 1) R.lastInner = c.now;
      if (rC > node.Ro + 0.6 && inward < -0.2) this._ringExit(node, c);
      else if (c.now - R.tEntry > 90 || rC > node.Ro + 25) this.ring = null;
    }
    this.prevRFront = rF;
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
    if (c.now - R.lastInner < 1.2) { bad = true; this.report('RBT_EXIT_FROM_INNER_LANE', 'You left the roundabout straight from the inner lane, cutting across the outer lane.'); }
    const lead = this.db.param('indicator_min_lead_seconds', 0.8);
    const ind = this.player.indicatorActiveDuring('right', c.now - 6, c.now);
    if (!ind.active || ind.since > c.now - lead) { bad = true; this.report('NO_INDICATOR_ROUNDABOUT', `You left the roundabout at the ${ORD[exitNumber]} exit without signalling right before your exit.`); }
    if (!bad) this.good('roundabout', `Good roundabout: right lane choice, gave way, signalled right to leave at the ${ORD[exitNumber]} exit.`);
  }

  _yellowBox(c) {
    const zn = this.net.nodeZoneAt(c.pos.x, c.pos.z);
    if (zn && zn.yellowBox) {
      if (this.boxNode !== zn) { this.boxNode = zn; this.boxT = 0; this.boxReported = false; }
      if (c.kmh < 1) this.boxT += c.dt;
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
        if (cr.pedsOn > 0 && (cr.type !== 'zebra' || !zw || zw.canStop)) this.report('PEDESTRIAN_CROSSING', `You drove over the ${kind} at ${Math.round(c.kmh)} km/h while a pedestrian was on it.`, { key: 'ped_' + cr.id, cooldown: 10 });
        else if (cr.type === 'zebra' && cr.waiting > 0 && zw && zw.canStop) this.report('PEDESTRIAN_CROSSING', `A pedestrian was waiting at the zebra crossing and you drove on at ${Math.round(c.kmh)} km/h instead of stopping.`, { key: 'ped_' + cr.id, cooldown: 10 });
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

  // ------------------------------------------------------------------------------------------- coaching tips (HUD)
  _coach(c) {
    if (this.settings.coachTips === false) { this.tip = ''; return; }
    let tip = '';
    const lane = this.onLane ? this.lane : null;
    if (lane) {
      const toEnd = lane.poly.length - this.laneS;
      const n = lane.to;
      if (n.type === 'roundabout' && toEnd < 110) {
        tip = lane.count >= 2
          ? (lane.index === 0 ? 'Roundabout ahead. You are in the RIGHT lane: 1st exit (right) or straight on. Give way to traffic from your LEFT.' : 'Roundabout ahead. You are in the LEFT lane: straight on, left (3rd exit) or U-turn. Give way to traffic from your LEFT.')
          : 'Roundabout ahead: slow down and give way to traffic already on it (from your left).';
        tip += ' Signal right before your exit.';
      } else if (n.type === 'signal' && toEnd < 110) {
        const st = this.signals.stateForArm(n, lane.toArm.name);
        const use = lane.toArm.laneUse && lane.toArm.laneUse[lane.index];
        tip = `Traffic lights ahead (${st.toUpperCase()}).` + (use ? ` Your lane: ${useList(use)}.` : '') + (n.yellowBox ? ' Yellow box: do not enter unless your exit is clear.' : '');
      } else if (n.type === 'tjunction' && lane.toArm.name === n.minorArm && toEnd < 80) {
        tip = n.control === 'stop' ? 'STOP sign ahead: stop completely at the line, look left and right, go only when clear.' : 'GIVE WAY ahead: slow down, let main-road traffic pass, then go.';
      } else if (n.type === 'tjunction' && toEnd < 70) {
        tip = 'Junction ahead: watch for cars pulling out. Turning left? Give way to oncoming traffic.';
      }
      for (const lc of lane.crossings) {
        const d = lc.s - this.laneS;
        if (d > 0 && d < 70) {
          const cr = lc.crossing;
          if (cr.type === 'zebra') tip = (cr.waiting > 0 || cr.pedsOn > 0) ? 'Pedestrian at the zebra crossing ahead: be ready to STOP and let them cross.' : 'Zebra crossing ahead: check the pavements for people about to cross.';
          break;
        }
      }
    } else if (this.ring) tip = this.ring.ringLane === 1 ? 'Inner lane: move to the outer lane (mirror, signal right) before your exit.' : 'On the roundabout: signal right after passing the exit before yours.';
    if (this.gap && this.gap.timeGap < this.db.param('tailgating_safe_gap_seconds', 2.0) && c.kmh > 20) tip = `Too close: ${this.gap.timeGap.toFixed(1)} s gap. Drop back to at least 2 seconds.`;
    if (this.surfaceIssue) tip = `You are on ${this.surfaceIssue}. Steer back onto the road.`;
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
