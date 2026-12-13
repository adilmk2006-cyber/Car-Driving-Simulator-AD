// Loads /rules/uae_rules.json, the single source of truth for rules, penalties, limits and thresholds.
// No rule text, fine or black-point value is hard-coded anywhere else in the simulator.

export class RulesDb {
  static async load(url = './rules/uae_rules.json') {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
    return new RulesDb(await res.json());
  }

  constructor(data) {
    this.data = data;
    this.meta = data.meta;
    this.params = data.parameters;
    this.limits = data.speed_limits;
    this.rules = data.rules;
    this.byId = new Map(this.rules.map((r) => [r.id, r]));
  }

  get(id) {
    const r = this.byId.get(id);
    if (!r) console.warn('Unknown rule id', id);
    return r;
  }

  param(name, fallback) {
    const v = this.params[name];
    return v === undefined || v === null ? fallback : v;
  }

  // Speeding rule id for an excess over the limit (km/h, > 0)
  speedRuleFor(excess) {
    if (excess > 80) return 'SPEED_OVER_MORE_THAN_80';
    if (excess > 60) return 'SPEED_OVER_MORE_THAN_60';
    if (excess > 50) return 'SPEED_OVER_UP_TO_60';
    if (excess > 40) return 'SPEED_OVER_UP_TO_50';
    if (excess > 30) return 'SPEED_OVER_UP_TO_40';
    if (excess > 20) return 'SPEED_OVER_UP_TO_30';
    return 'SPEED_OVER_UP_TO_20';
  }

  // Penalty information for display and totals.
  //   official: values from rule.penalty (null unless confirmed from an official source)
  //   reported: press-reported values (only if the setting allows showing them)
  //   counted:  what goes into the end-of-drive totals, with a flag saying whether it is confirmed
  penaltyInfo(rule, settings = {}) {
    const p = rule.penalty || {};
    const confirmed = p.status === 'CONFIRMED' || (p.status !== 'VERIFY' && p.status !== 'NO_SPECIFIC_FINE' && (p.fine_aed != null || p.black_points != null));
    const rp = rule.reported_penalty;
    const showReported = settings.showReportedPenalties !== false;
    const reported = rp && showReported && (rp.fine_aed != null || rp.black_points != null) ? rp : null;
    const counted = { fine: 0, points: 0, impound: 0, confirmed: false, source: 'none' };
    if (confirmed) {
      counted.fine = p.fine_aed || 0; counted.points = p.black_points || 0; counted.impound = p.impound_days || 0;
      counted.confirmed = true; counted.source = 'official';
    } else if (reported) {
      counted.fine = reported.fine_aed || 0; counted.points = reported.black_points || 0; counted.impound = reported.impound_days || 0;
      counted.source = 'reported';
    }
    return { status: p.status || 'VERIFY', confirmed, official: p, reported, counted, rawReported: rp };
  }

  // Short text for a penalty (used in toasts, reports and the rules library)
  penaltyText(rule, settings) {
    const info = this.penaltyInfo(rule, settings);
    const fmt = (o) => {
      const parts = [];
      if (o.fine_aed != null) parts.push(`AED ${o.fine_aed.toLocaleString('en-US')}`);
      if (o.black_points != null) parts.push(`${o.black_points} black point${o.black_points === 1 ? '' : 's'}`);
      if (o.impound_days) parts.push(`${o.impound_days}-day impound`);
      return parts.join(', ');
    };
    let official;
    if (info.confirmed) official = fmt(info.official);
    else if (info.status === 'NO_SPECIFIC_FINE') official = rule.type === 'best_practice' ? 'Safe-driving practice (no specific fine)' : 'No specific fine listed (VERIFY)';
    else official = 'VERIFY (not yet confirmed from an official source)';
    const reported = info.reported ? fmt(info.reported) : null;
    return { official, reported, info };
  }

  severityOf(rule) { return (rule.training && rule.training.severity) || 'minor'; }
  deductionOf(rule) { return (rule.training && rule.training.score_deduction) || 0; }
}
