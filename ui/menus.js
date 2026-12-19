// Menus and full-screen panels: main menu, pre-drive checklist, pause, settings, controls,
// rules library (with VERIFY status and sources), progress and the drive report.
import { CONTROLS_HELP } from '../core/input.js';
import { DEFAULT_SETTINGS, loadProgress, resetProgress } from '../core/settings.js';
import { esc, violationHtml, ruleIconHtml } from './toasts.js';
import { reportHtml, fmtTime, CATEGORY_NAMES } from './report.js';
import { Learn } from './learn.js';
import { lessonForRule } from './learnContent.js';

const SEV_LABEL = { severe: 'SEVERE', major: 'MAJOR', minor: 'MINOR', advice: 'ADVICE' };

export class Menus {
  constructor(overlay, db, settings, cb) {
    this.o = overlay; this.db = db; this.settings = settings; this.cb = cb;
    this.stack = [];
    this.learn = new Learn(this, db);
  }

  get isOpen() { return !this.o.classList.contains('hidden'); }
  hide() { this.o.classList.add('hidden'); this.o.innerHTML = ''; this.stack = []; }
  _show(html, bind, push = true) {
    if (push && this.current) this.stack.push(this.current);
    this.current = { html, bind };
    this.o.innerHTML = `<div class="panel">${html}</div>`;
    this.o.classList.remove('hidden');
    this.o.scrollTop = 0;
    for (const b of this.o.querySelectorAll('button, .menu-card')) b.addEventListener('mousedown', (e) => { if (e.target.tagName !== 'SELECT') e.preventDefault(); });
    bind && bind(this.o);
  }
  back() {
    const prev = this.stack.pop();
    if (prev) { this.current = null; this._show(prev.html, prev.bind, false); this.current = prev; } else if (this.cb.onBack) this.cb.onBack();
  }
  _on(root, sel, fn) { for (const el of root.querySelectorAll(sel)) el.addEventListener('click', (e) => fn(e, el)); }

  // ------------------------------------------------------------------ main menu
  main() {
    this.stack = []; this.current = null;
    const html = `
      <div class="ar">محاكي مدرسة القيادة — أبوظبي</div>
      <h1>Abu Dhabi Driving School Simulator</h1>
      <div class="sub">Learn to drive safely and legally in Abu Dhabi, following the Emirates Driving Company <b>Light Vehicle Handbook</b>. Traffic drives on the <b>right</b>; you sit on the <b>left</b>. Every mistake is explained: what happened, the rule, and what to do instead.</div>
      <div class="menu-grid">
        <div class="menu-card featured" data-go="free"><h3>🚗 Free Drive</h3><p>Drive the city: traffic lights with a yellow box, a 2-lane roundabout, STOP and GIVE WAY junctions, an unmarked crossroads (left-hand rule), a one-way street, speed humps, a school zone, AI traffic and pedestrians.</p></div>
        <div class="menu-card" data-go="learn"><h3>📖 Learn the rules</h3><p>Short lessons from every chapter of the handbook, all the road signs and road markings with their meanings, and stopping-distance tools.</p></div>
        <div class="menu-card" data-go="quiz"><h3>❓ Sign & rules quizzes</h3><p>Test yourself on the road signs and the rules of the road; mistakes are explained.</p></div>
        <div class="menu-card" data-go="rules"><h3>📋 Rules checked in the drive</h3><p>Every rule the simulator checks: what it means, the handbook section, the correct behaviour and the penalty status.</p></div>
        <div class="menu-card" data-go="progress"><h3>📈 My progress</h3><p>Past drives, quiz scores and the mistakes you make most.</p></div>
        <div class="menu-card" data-go="settings"><h3>⚙️ Settings</h3><p>Text size, explanations, graphics, mirrors, traffic and penalty display.</p></div>
        <div class="menu-card" data-go="help"><h3>⌨️ Controls</h3><p>Keyboard, mouse and gamepad controls; how mirror and blind-spot checks work.</p></div>
        <div class="menu-card disabled"><h3>🎯 Scenario Training</h3><p>Guided lessons (roundabout lanes, merging, school buses, emergency vehicles...).</p><span class="tag">COMING IN PHASE 3</span></div>
        <div class="menu-card disabled"><h3>⚡ Hazard Perception</h3><p>Spot developing hazards early.</p><span class="tag">COMING IN PHASE 3</span></div>
      </div>
      <p class="muted" style="margin-top:16px">Training tool only, not legal advice. Fines and black points are shown as <span class="verify">VERIFY</span> until confirmed from official sources (Abu Dhabi Police, Abu Dhabi Mobility, UAE Ministry of Interior, Federal Decree-Law No. 14 of 2024). Press-reported figures are labelled as unverified. Emergency: Police 999 · Ambulance 998 · Civil Defence 997.</p>`;
    this._show(html, (r) => this._on(r, '[data-go]', (e, el) => {
      const g = el.dataset.go;
      if (g === 'free') this.checklist();
      else if (g === 'learn') this.learn.open('lessons');
      else if (g === 'quiz') this.learn.open('quiz');
      else if (g === 'rules') this.rules();
      else if (g === 'progress') this.progress();
      else if (g === 'settings') this.settingsPanel();
      else if (g === 'help') this.help();
    }));
  }

  // ------------------------------------------------------------------ pre-drive checklist
  checklist() {
    const html = `<h1>Before you drive</h1>
      <div class="sub">A real driving test starts before the engine does. Tick what you have done. Anything left unticked is recorded when you move off.</div>
      <div class="checklist">
        <label><input type="checkbox" data-k="seatbelt"/> <div><b>Seatbelt fastened</b>, and every passenger wears theirs.<div class="why">Required for everyone in the car, front and back.</div></div></label>
        <label><input type="checkbox" data-k="hasChild"/> <div><b>A young child is travelling with me today</b> (optional scenario)<div class="why">Tick this to practise the child-seat rule.</div></div></label>
        <label><input type="checkbox" data-k="childSeat"/> <div><b>Child is in a suitable child seat</b> in the back<div class="why">UAE law (handbook §8.1.5): children under ten sit in the rear seat, in a child seat or with a seat belt. Never on a lap, never rear-facing in front of an airbag.</div></div></label>
        <label><input type="checkbox" data-k="phone"/> <div><b>Phone put away</b> or in a hands-free holder, not in my hand<div class="why">Federal law (handbook §6.7): only hands-free use is allowed. Do not read or type messages.</div></div></label>
        <label><input type="checkbox" data-k="adjust"/> <div><b>Seat, steering wheel and all three mirrors adjusted</b><div class="why">You must be able to reach the pedals and see behind you in the rear-view and both side mirrors.</div></div></label>
      </div>
      <div class="info-box">Quick controls: <span class="kbd">W</span>/<span class="kbd">S</span> accelerate/brake · <span class="kbd">A</span>/<span class="kbd">D</span> steer · <span class="kbd">Q</span>/<span class="kbd">E</span> indicators · tap <span class="kbd">Z</span>/<span class="kbd">X</span> side mirrors · hold <span class="kbd">Z</span>/<span class="kbd">X</span> shoulder check · hold <span class="kbd">R</span> rear-view mirror · <span class="kbd">C</span> camera · <span class="kbd">Esc</span> menu. The car is an automatic and starts in D with auto-hold: release the brake and press <span class="kbd">W</span> to go.</div>
      <div class="btn-row"><button class="btn big primary" data-a="go">Start driving</button><button class="btn big" data-a="back">Back</button></div>`;
    this._show(html, (r) => {
      this._on(r, '[data-a=back]', () => this.back());
      this._on(r, '[data-a=go]', () => {
        const cl = {};
        for (const i of r.querySelectorAll('input[data-k]')) cl[i.dataset.k] = i.checked;
        this.hide();
        this.cb.onStartFree(cl);
      });
    });
  }

  // ------------------------------------------------------------------ pause
  pause(violations, t0) {
    const rows = violations.filter((v) => !v.superseded).map((v, i) => `<tr><td>${fmtTime(v.t - t0)}</td><td>${esc(v.rule.title)}</td><td>${esc(v.what)}</td><td>−${v.deduction}</td><td>${v.replay && v.replay.frames.length > 3 ? `<button class="btn" data-replay="${i}">▶</button>` : ''}</td></tr>`).join('');
    const html = `<h1>Paused</h1>
      <div class="btn-row"><button class="btn big primary" data-a="resume">Resume (Esc)</button><button class="btn big" data-a="end">End drive & see report</button>
      <button class="btn big" data-a="help">Controls</button><button class="btn big" data-a="settings">Settings</button><button class="btn big" data-a="learn">📖 Learn</button><button class="btn big" data-a="rules">Rules checked</button><button class="btn big danger" data-a="menu">Quit to main menu</button></div>
      <h2>Violation log (this drive)</h2>
      ${rows ? `<table class="tbl"><tr><th>Time</th><th>Rule</th><th>What you did</th><th>Score</th><th>Replay</th></tr>${rows}</table>` : '<p class="muted">No violations so far. Keep it up!</p>'}`;
    const list = violations.filter((v) => !v.superseded);
    this._show(html, (r) => {
      this._on(r, '[data-a=resume]', () => { this.hide(); this.cb.onResume(); });
      this._on(r, '[data-a=end]', () => this.cb.onEndDrive());
      this._on(r, '[data-a=help]', () => this.help());
      this._on(r, '[data-a=settings]', () => this.settingsPanel());
      this._on(r, '[data-a=rules]', () => this.rules());
      this._on(r, '[data-a=learn]', () => this.learn.open('lessons'));
      this._on(r, '[data-a=menu]', () => { if (confirm('Quit this drive without a report?')) this.cb.onQuit(); });
      this._on(r, '[data-replay]', (e, el) => this.cb.onReplay(list[+el.dataset.replay], () => this.pause(violations, t0)));
    }, false);
  }

  // ------------------------------------------------------------------ settings
  settingsPanel() {
    const s = this.settings;
    const sel = (k, opts) => `<select data-k="${k}">${opts.map(([v, l]) => `<option value="${v}" ${String(s[k]) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    const chk = (k) => `<input type="checkbox" data-k="${k}" ${s[k] ? 'checked' : ''}/>`;
    const rng = (k, a, b, st) => `<input type="range" data-k="${k}" min="${a}" max="${b}" step="${st}" value="${s[k]}"/> <span class="muted" data-v="${k}">${s[k]}</span>`;
    const html = `<h1>Settings</h1>
      <div class="setting-row"><div>Text size<div class="muted">Size of all text: menus, messages, lessons and the HUD.</div></div>${sel('textSize', [['normal', 'Normal'], ['large', 'Large'], ['xlarge', 'Extra large']])}</div>
      <div class="setting-row"><div>Stop and explain my mistakes<div class="muted">Pauses the drive and shows a big, easy-to-read card with what happened, the rule and what to do instead.</div></div>${sel('explainMistakes', [['off', 'Off (messages only)'], ['serious', 'Serious mistakes (major and severe)'], ['all', 'Every mistake']])}</div>
      <div class="setting-row"><div>Show the road signs I pass<div class="muted">The sign and its meaning appear at the top left as you drive past it.</div></div>${chk('signFeed')}</div>
      <div class="setting-row"><div>Mirrors on screen<div class="muted">In a left-hand-drive car the right door mirror is at the very edge of the view, so its picture is also shown at the right edge of the screen. You still check mirrors with Z / X / R: the game cannot see your eyes.</div></div>${sel('mirrorInsets', [['right', 'Right mirror'], ['all', 'All three mirrors'], ['off', 'Off (real mirrors only)']])}</div>
      <div class="setting-row"><div>Show the traffic light for my lane<div class="muted">A small traffic light next to the speed-limit sign shows your lane's light as you approach a junction, also when you are stopped right at the line and the real one is above you.</div></div>${chk('signalRepeater')}</div>
      <div class="setting-row"><div>Emergency vehicles<div class="muted">Now and then an ambulance with its siren on comes up behind you on a two-lane road. Practise moving right to let it pass.</div></div>${chk('emergencyVehicles')}</div>
      <div class="setting-row"><div>Graphics quality<div class="muted">High: sharpest textures and shadows. Medium: realistic lighting and reflections, lighter on the computer. Low: simple lighting, no shadows, mirrors updated less often (for slow computers). Switching between Low and Medium/High lighting takes effect the next time you open the page.</div></div>${sel('quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}</div>
      <div class="setting-row"><div>Shadows</div>${chk('shadows')}</div>
      <div class="setting-row"><div>Live mirrors (rear-view + both side mirrors)</div>${chk('mirrors')}</div>
      <div class="setting-row"><div>Show press-reported (unverified) fines and black points<div class="muted">Official values stay "VERIFY" until confirmed. Turn this off to hide unconfirmed figures completely.</div></div>${chk('showReportedPenalties')}</div>
      <div class="setting-row"><div>Coaching tips at the top of the screen</div>${chk('coachTips')}</div>
      <div class="setting-row"><div>Positive feedback messages</div>${chk('positiveFeedback')}</div>
      <div class="setting-row"><div>Message display time (seconds)</div><div>${rng('toastSeconds', 4, 20, 1)}</div></div>
      <div class="setting-row"><div>Traffic density<div class="muted">Applies to the next drive.</div></div><div>${rng('trafficDensity', 0.3, 1.6, 0.1)}</div></div>
      <div class="setting-row"><div>Pedestrian density<div class="muted">Applies to the next drive.</div></div><div>${rng('pedestrianDensity', 0.3, 1.6, 0.1)}</div></div>
      <div class="setting-row"><div>Cockpit field of view</div><div>${rng('fov', 55, 95, 1)}</div></div>
      <div class="setting-row"><div>Auto-hold (car holds itself after you stop with the brake)</div>${chk('autoHold')}</div>
      <div class="setting-row"><div>Mini-map</div>${chk('minimap')}</div>
      <div class="btn-row"><button class="btn big primary" data-a="back">Done</button><button class="btn big" data-a="reset">Restore defaults</button></div>`;
    this._show(html, (r) => {
      for (const el of r.querySelectorAll('[data-k]')) {
        el.addEventListener(el.type === 'range' ? 'input' : 'change', () => {
          const k = el.dataset.k;
          let v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? parseFloat(el.value) : el.value;
          s[k] = v;
          const lab = r.querySelector(`[data-v="${k}"]`); if (lab) lab.textContent = v;
          this.cb.onSettingsChanged(k);
        });
      }
      this._on(r, '[data-a=back]', () => this.back());
      this._on(r, '[data-a=reset]', () => { Object.assign(s, DEFAULT_SETTINGS); this.cb.onSettingsChanged('*'); this.current = null; this.stack.length && this.stack.pop(); this.settingsPanel(); });
    });
  }

  // ------------------------------------------------------------------ help
  help() {
    const rows = CONTROLS_HELP.map(([k, d]) => `<tr><td><span class="kbd">${esc(k)}</span></td><td>${esc(d)}</td></tr>`).join('');
    const html = `<h1>Controls</h1><table class="tbl">${rows}</table>
      <h2>Mirror and blind-spot checks</h2>
      <p>The simulator tracks where you look. Before changing lanes or turning, check the <b>rear-view mirror</b> (hold <span class="kbd">R</span>), the <b>side mirror</b> on that side (tap <span class="kbd">Z</span> left / <span class="kbd">X</span> right) and do a <b>shoulder check</b> into the blind spot (hold <span class="kbd">Z</span> / <span class="kbd">X</span> for more than a third of a second). You can also hold the right mouse button and look around freely. Checks light up in the HUD ("Checks: ◤L L REAR R R◥"). A check counts for ${this.db.param('mirror_check_window_seconds', 6)} seconds.</p>
      <h2>Driving in Abu Dhabi (handbook essentials)</h2>
      <ul class="lesson-points"><li>Traffic drives on the <b>right</b>. Overtake on the <b>left</b>. Keep right unless overtaking.</li>
      <li>There is <b>no speed buffer</b> in Abu Dhabi: the limit on the sign is the maximum.</li>
      <li>Junction with no lights, signs or markings: give way to traffic from your <b>left</b> (left-hand rule).</li>
      <li>Roundabouts: give way to traffic already on it (from your <b>left</b>). Right lane = 1st exit or straight on; left lane = straight on, left or U-turn. Keep your lane and signal right to leave.</li>
      <li>Keep a <b>three-second</b> gap to the car ahead.</li>
      <li>Never stop within 15 m of a junction or crossing. Do not enter a yellow box unless your exit is clear.</li>
      <li>No turning right on red unless a separate slip lane or sign allows it.</li></ul>
      <div class="btn-row"><button class="btn big primary" data-a="back">Back</button></div>`;
    this._show(html, (r) => this._on(r, '[data-a=back]', () => this.back()));
  }

  // ------------------------------------------------------------------ rules library
  rules() {
    const db = this.db, s = this.settings;
    const card = (r) => {
      const pen = db.penaltyText(r, s);
      const rp = r.reported_penalty;
      const srcs = rp && rp.sources ? rp.sources.map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.publisher)}: ${esc(x.title)}</a>`).join('<br/>') : '';
      return `<div class="rule-card" data-search="${esc((r.title + ' ' + r.description + ' ' + r.category + ' ' + r.id).toLowerCase())}">
        <div class="cat">${esc(CATEGORY_NAMES[r.category] || r.category)} · ${r.type === 'law' ? 'Traffic law' : 'Safe-driving practice'} · Phase ${r.training ? r.training.phase : '?'} · ${esc(r.id)}</div>
        ${ruleIconHtml({ rule: r, ruleId: r.id }, 48)}<h4>${esc(r.title)}</h4>
        <div><b>What it means:</b> ${esc(r.description)}</div>
        <div><b>Do this:</b> ${esc(r.correct_behaviour)}</div>
        ${r.handbook ? `<div class="hb"><b>Handbook ${esc(r.handbook.ref)}</b> (p. ${esc(r.handbook.pages)}): ${esc(r.handbook.point)}</div>` : ''}
        <div><b>Official penalty:</b> ${pen.info.status === 'VERIFY' ? `<span class="verify">${esc(pen.official)}</span>` : esc(pen.official)}</div>
        ${s.showReportedPenalties !== false && rp ? `<div class="unv" style="color:#bbb"><i>Press-reported, unverified: ${pen.reported ? esc(pen.reported) : 'no reliable figure'}${rp.note ? ' · ' + esc(rp.note) : ''}</i>${srcs ? `<div class="muted">${srcs}</div>` : ''}</div>` : ''}
        <div class="muted">Source to verify: ${esc(r.source)} · Last verified: ${r.last_verified ? esc(r.last_verified) : '<span class="verify">not yet</span>'}</div></div>`;
    };
    const html = `<h1>Rules checked in the drive</h1>
      <div class="sub">${db.rules.length} rules. Each one cites the section of the ${esc(db.meta.handbook ? db.meta.handbook.title : 'handbook')} that teaches it. Use the search box to find one.</div>
      <div class="info-box">${esc(db.meta.verification_policy)}<br/><br/>${esc(db.meta.verification_status_note)}<br/><br/><b>Speed buffer:</b> ${esc(db.meta.speed_buffer_note)}</div>
      <input class="search" placeholder="Search rules (e.g. roundabout, indicator, speed)..." />
      <div id="rules-list">${db.rules.map(card).join('')}</div>
      <div class="btn-row"><button class="btn big primary" data-a="back">Back</button></div>`;
    this._show(html, (r) => {
      this._on(r, '[data-a=back]', () => this.back());
      const inp = r.querySelector('input.search');
      inp.addEventListener('keydown', (e) => e.stopPropagation());
      inp.addEventListener('input', () => {
        const q = inp.value.trim().toLowerCase();
        for (const c of r.querySelectorAll('#rules-list .rule-card')) c.style.display = !q || c.dataset.search.includes(q) ? '' : 'none';
      });
    });
  }

  // ------------------------------------------------------------------ progress
  progress() {
    const p = loadProgress();
    const top = Object.entries(p.ruleCounts).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const rows = p.drives.slice().reverse().slice(0, 15).map((d) => `<tr><td>${esc(new Date(d.date).toLocaleString())}</td><td>${d.km} km</td><td>${d.violations}</td><td><b>${d.score}</b></td></tr>`).join('');
    const html = `<h1>My progress</h1>
      <div class="stat-row"><div class="stat"><div class="v">${p.drives.length}</div><div class="l">Drives</div></div>
      <div class="stat"><div class="v">${p.bestScore ?? '–'}</div><div class="l">Best score</div></div>
      <div class="stat"><div class="v">${p.totalKm.toFixed(1)}</div><div class="l">Kilometres driven</div></div>
      <div class="stat"><div class="v">${p.quiz && p.quiz.signs ? `${p.quiz.signs.best}/${p.quiz.signs.total}` : '–'}</div><div class="l">Best road-sign quiz</div></div>
      <div class="stat"><div class="v">${p.quiz && p.quiz.rules ? `${p.quiz.rules.best}/${p.quiz.rules.total}` : '–'}</div><div class="l">Best rules quiz</div></div></div>
      <h2>Your most frequent mistakes</h2>
      ${top.length ? `<table class="tbl">${top.map(([id, n]) => { const r = this.db.get(id); return `<tr><td>${esc(r ? r.title : id)}</td><td>${n}×</td></tr>`; }).join('')}</table>` : '<p class="muted">None yet.</p>'}
      <h2>Recent drives</h2>
      ${rows ? `<table class="tbl"><tr><th>Date</th><th>Distance</th><th>Violations</th><th>Score</th></tr>${rows}</table>` : '<p class="muted">No drives recorded yet.</p>'}
      <p class="muted">Progress is stored only in this browser (localStorage).</p>
      <div class="btn-row"><button class="btn big primary" data-a="back">Back</button><button class="btn big danger" data-a="reset">Reset progress</button></div>`;
    this._show(html, (r) => {
      this._on(r, '[data-a=back]', () => this.back());
      this._on(r, '[data-a=reset]', () => { if (confirm('Delete all saved progress?')) { resetProgress(); this.current = null; this.stack.pop(); this.progress(); } });
    });
  }

  // ------------------------------------------------------------------ report
  report(sum, extra) {
    this.stack = []; this.current = null;
    const html = reportHtml(sum, this.db, this.settings, extra) +
      '<div class="btn-row"><button class="btn big primary" data-a="again">Drive again</button><button class="btn big" data-a="menu">Main menu</button></div>';
    this._show(html, (r) => {
      this._on(r, '[data-a=again]', () => { this.hide(); this.cb.onDriveAgain(); });
      this._on(r, '[data-a=menu]', () => this.main());
      this._on(r, '[data-replay]', (e, el) => this.cb.onReplay(sum.violations[+el.dataset.replay], () => this.report(sum, extra)));
    });
  }

  // ------------------------------------------------------------------ mistake explanation card (pauses the drive)
  explain(list, { onContinue, onReplay } = {}) {
    this.stack = []; this.current = null;
    const items = list.map((v, i) => `<div class="ex-item ${v.severity}">
        <div class="ex-head">${ruleIconHtml(v, 76)}<div><div class="crumb">${SEV_LABEL[v.severity] || ''} · −${v.deduction} points · ${esc(v.where)} · ${v.speedKmh} km/h</div><div class="ex-title">${esc(v.rule.title)}</div></div></div>
        ${violationHtml(v, this.db, this.settings, { source: false, handbookPoint: true })}
        ${v.replay && v.replay.frames.length > 3 ? `<div class="btn-row" style="margin-top:6px"><button class="btn" data-replay="${i}">▶ Watch the replay (top-down)</button></div>` : ''}</div>`).join('');
    const lesson = lessonForRule(list[0].ruleId);
    const lessonHtml = lesson ? `<div class="ex-lesson"><b>📘 From the handbook: ${esc(lesson.title)}</b> <span class="muted">${esc(lesson.ref)}</span>
        <ul class="lesson-points">${lesson.points.slice(0, 4).map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>` : '';
    const html = `<div class="explain"><h1>${list.length > 1 ? `${list.length} things to learn from that moment` : 'Let\'s look at that moment'}</h1>
      <div class="sub">The drive is paused. Read it calmly, then continue. (Settings → "Stop and explain my mistakes" changes when this card appears.)</div>
      ${items}${lessonHtml}
      <div class="btn-row"><button class="btn big primary" data-a="continue">Continue driving (Enter)</button>${lesson ? '<button class="btn big" data-a="lesson">Open the full lesson</button>' : ''}</div></div>`;
    this._show(html, (r) => {
      const cont = () => { window.removeEventListener('keydown', key, true); this.hide(); onContinue && onContinue(); };
      const key = (e) => { if (!r.isConnected) { window.removeEventListener('keydown', key, true); return; } if (e.key === 'Enter' || e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); cont(); } };
      window.addEventListener('keydown', key, true);
      this._on(r, '[data-a=continue]', cont);
      this._on(r, '[data-replay]', (e, el) => { window.removeEventListener('keydown', key, true); onReplay && onReplay(list[+el.dataset.replay], () => this.explain(list, { onContinue, onReplay })); });
      this._on(r, '[data-a=lesson]', () => { window.removeEventListener('keydown', key, true); this.learn.lesson(lesson.id); });
    });
  }

  // "Explain more" from a message: open the lesson that teaches this rule
  learnRule(v) {
    const lesson = lessonForRule(v.ruleId);
    if (lesson) this.learn.lesson(lesson.id); else this.rules();
  }

  fileProtocolWarning() {
    this._show(`<div class="file-warning"><h1>Please run from a local web server</h1>
      <p>Browsers block ES modules and the rules file when a page is opened directly from disk (<code>file://</code>). Start a tiny local server in the project folder and open it in your browser:</p>
      <pre>python3 -m http.server 8000</pre><p>then open <b>http://localhost:8000</b>.</p>
      <p class="muted">Alternatives: <code>npx serve</code> or VS Code's "Live Server" extension.</p></div>`, null);
  }
}
