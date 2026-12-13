// AI driver archetypes. Most drivers follow the rules; some are realistically bad so the learner must react safely.
export const PROFILES = {
  normal:       { weight: 0.70, label: 'Careful driver', speed: [0.86, 1.0], headway: [1.7, 2.3], indicates: 0.97, laneChangeTime: [2.6, 3.6], laneGap: 9, amberGo: 0.15, overtake: 0.6 },
  tailgater:    { weight: 0.07, label: 'Tailgater', speed: [0.98, 1.05], headway: [0.55, 0.8], indicates: 0.8, laneChangeTime: [2.0, 2.6], laneGap: 6, amberGo: 0.5, overtake: 0.9 },
  no_indicator: { weight: 0.07, label: 'Never indicates', speed: [0.9, 1.0], headway: [1.4, 1.9], indicates: 0.0, laneChangeTime: [2.0, 3.0], laneGap: 8, amberGo: 0.3, overtake: 0.6 },
  sudden:       { weight: 0.05, label: 'Sudden lane changer', speed: [0.95, 1.05], headway: [1.0, 1.4], indicates: 0.3, laneChangeTime: [0.9, 1.3], laneGap: 3.5, amberGo: 0.4, overtake: 1.0, randomLaneChange: 0.06 },
  slow_left:    { weight: 0.05, label: 'Slow driver in the fast lane', speed: [0.55, 0.68], headway: [2.0, 2.6], indicates: 0.9, laneChangeTime: [3.0, 4.0], laneGap: 12, amberGo: 0.0, overtake: 0.0, prefersLeft: true },
  speeder:      { weight: 0.06, label: 'Speeder', speed: [1.08, 1.2], headway: [0.9, 1.2], indicates: 0.6, laneChangeTime: [1.6, 2.2], laneGap: 6, amberGo: 0.7, overtake: 1.0 }
};

export function pickProfile(rng) {
  let r = rng(), acc = 0;
  for (const [k, p] of Object.entries(PROFILES)) { acc += p.weight; if (r <= acc) return k; }
  return 'normal';
}
export const range = (rng, [a, b]) => a + (b - a) * rng();
