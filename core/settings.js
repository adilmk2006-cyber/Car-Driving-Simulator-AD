// User settings and learning progress, saved in localStorage.
const KEY = 'adds.settings.v1';
const PROGRESS_KEY = 'adds.progress.v1';

export const DEFAULT_SETTINGS = {
  quality: 'medium',             // low | medium | high
  mirrors: true,                 // live render-to-texture mirrors
  showReportedPenalties: true,   // show press-reported (unverified) fines/points next to the official VERIFY status
  coachTips: true,               // contextual tips at the top of the screen
  positiveFeedback: true,        // short "good job" messages
  toastSeconds: 9,               // how long violation messages stay (Free Drive)
  trafficDensity: 1.0,           // 0.3 .. 1.6
  pedestrianDensity: 1.0,        // 0.3 .. 1.6
  fov: 72,
  autoHold: true,
  shadows: true,
  minimap: true,
  hudSpeedo: true
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEY);
    return { ...DEFAULT_SETTINGS, ...(raw ? JSON.parse(raw) : {}) };
  } catch { return { ...DEFAULT_SETTINGS }; }
}

export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}

export function loadProgress() {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    const p = raw ? JSON.parse(raw) : null;
    return p && p.version === 1 ? p : { version: 1, drives: [], ruleCounts: {}, bestScore: null, totalKm: 0 };
  } catch { return { version: 1, drives: [], ruleCounts: {}, bestScore: null, totalKm: 0 }; }
}

export function saveProgress(p) {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch { /* storage unavailable */ }
}

// Add a finished drive to the saved progress
export function recordDrive(summary, mode = 'free') {
  const p = loadProgress();
  const counts = {};
  for (const v of summary.violations) counts[v.ruleId] = (counts[v.ruleId] || 0) + 1;
  p.drives.push({
    date: new Date().toISOString(), mode, score: summary.score, km: +summary.distanceKm.toFixed(2),
    violations: summary.violations.length, counts,
    reportedPoints: summary.reported.points, reportedFine: summary.reported.fine
  });
  if (p.drives.length > 50) p.drives.splice(0, p.drives.length - 50);
  for (const [k, n] of Object.entries(counts)) p.ruleCounts[k] = (p.ruleCounts[k] || 0) + n;
  if (summary.distanceKm > 0.3 && (p.bestScore === null || summary.score > p.bestScore)) p.bestScore = summary.score;
  p.totalKm = +(p.totalKm + summary.distanceKm).toFixed(2);
  saveProgress(p);
  return p;
}

export function resetProgress() { try { localStorage.removeItem(PROGRESS_KEY); } catch { /* ignore */ } }
