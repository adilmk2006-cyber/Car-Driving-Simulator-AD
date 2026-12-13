// Learn library (handbook lessons, road signs, road markings, calculators) and the quizzes.
// Rendered into the menu overlay through the Menus helper (menus._show / _on / back).
import { CHAPTERS, LESSONS, MARKINGS, QUIZ } from './learnContent.js';
import { SIGN_GROUPS, SIGN_TYPES, librarySigns, signImg } from '../world/signCatalog.js';
import { markingDataURL } from './markingsArt.js';
import { esc } from './toasts.js';
import { loadProgress, recordQuiz } from '../core/settings.js';

const HANDBOOK = 'EDC Light Vehicle Handbook v1.3';
const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

export class Learn {
  constructor(menus, db) { this.m = menus; this.db = db; this.tab = 'lessons'; this.signGroup = 'warning'; }

  _tabs(active) {
    const t = [['lessons', '📘 Lessons'], ['signs', '🛑 Road signs'], ['markings', '〰️ Road markings'], ['quiz', '❓ Quizzes']];
    return `<div class="tabs">${t.map(([k, l]) => `<button class="tab ${k === active ? 'active' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>`;
  }
  _bindTabs(r) { this.m._on(r, '[data-tab]', (e, el) => this.open(el.dataset.tab, true)); this.m._on(r, '[data-a=back]', () => this.m.back()); }

  open(tab = this.tab, replace = false) {
    this.tab = tab;
    if (replace && this.m.current) this.m.current = null; // switching tabs does not grow the back stack
    if (tab === 'signs') return this.signs();
    if (tab === 'markings') return this.markings();
    if (tab === 'quiz') return this.quizHub();
    return this.lessons();
  }

  _head(sub) {
    return `<h1>📖 Learn the rules of the road</h1>
      <div class="sub">${sub}</div>`;
  }

  // ------------------------------------------------------------------ lessons
  lessons() {
    const byCh = CHAPTERS.map((ch) => {
      const items = LESSONS.filter((l) => l.ch === ch.id).map((l) => `<div class="lesson-card" data-lesson="${l.id}">
          <div class="lc-title">${esc(l.title)}</div><div class="lc-ref">${esc(l.ref)}</div>
          <div class="lc-first">${esc(l.points[0])}</div></div>`).join('');
      return `<h2>${esc(ch.book)}: ${esc(ch.title)}</h2><div class="lesson-grid">${items}</div>`;
    }).join('');
    const html = `${this._head(`Short lessons summarising the ${HANDBOOK} (Emirates Driving Company, Abu Dhabi). Each lesson shows the handbook section (§) and the simulator rules it relates to. Text is paraphrased; read the handbook for the full version.`)}
      ${this._tabs('lessons')}${byCh}
      <div class="btn-row"><button class="btn big primary" data-a="back">Back</button></div>`;
    this.m._show(html, (r) => { this._bindTabs(r); this.m._on(r, '[data-lesson]', (e, el) => this.lesson(el.dataset.lesson)); });
  }

  lesson(id) {
    const i = LESSONS.findIndex((l) => l.id === id), l = LESSONS[i];
    if (!l) return;
    const ch = CHAPTERS.find((c) => c.id === l.ch);
    const signs = (l.signs || []).filter((s) => SIGN_TYPES[s]).map((s) => `<div class="mini-sign" data-sign="${s}">${signImg(s, 72)}<div>${esc(SIGN_TYPES[s].name)}</div></div>`).join('');
    const rules = (l.rules || []).map((rid) => this.db.get(rid)).filter(Boolean);
    const prev = LESSONS[i - 1], next = LESSONS[i + 1];
    const html = `<div class="crumb">${esc(ch.book)} · ${esc(ch.title)}</div>
      <h1>${esc(l.title)}</h1>
      <div class="sub">Handbook ${esc(l.ref)} · ${HANDBOOK}</div>
      ${signs ? `<div class="sign-row">${signs}</div>` : ''}
      <ul class="lesson-points">${l.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
      ${l.tool ? `<div id="lesson-tool">${this._tool(l.tool)}</div>` : ''}
      ${rules.length ? `<h2>What the simulator checks</h2><div class="rule-links">${rules.map((r) => `<div class="rule-link"><b>${esc(r.title)}</b><div>${esc(r.correct_behaviour)}</div></div>`).join('')}</div>` : ''}
      <div class="btn-row">
        ${prev ? `<button class="btn big" data-go="${prev.id}">◀ ${esc(prev.title)}</button>` : ''}
        ${next ? `<button class="btn big" data-go="${next.id}">${esc(next.title)} ▶</button>` : ''}
        <button class="btn big primary" data-a="back">Back</button></div>`;
    this.m._show(html, (r) => {
      this.m._on(r, '[data-a=back]', () => this.m.back());
      this.m._on(r, '[data-go]', (e, el) => { this.m.current = null; this.lesson(el.dataset.go); });
      this.m._on(r, '[data-sign]', (e, el) => this.signDetail(el.dataset.sign));
      if (l.tool) this._bindTool(r, l.tool);
    });
  }

  // ------------------------------------------------------------------ interactive tools
  _tool(kind) {
    if (kind === 'stopping') return `<h2>Stopping distance calculator</h2>
      <div class="tool"><label>Speed <input type="range" min="20" max="160" step="10" value="60" data-t="v"/> <b data-o="v">60</b> km/h</label>
      <label>Road <select data-t="road"><option value="dry">dry</option><option value="wet">wet / dusty</option></select></label>
      <label>Reaction <select data-t="react"><option value="1">1 s (alert driver)</option><option value="1.5">1.5 s (beginner / tired)</option></select></label>
      <div class="bars"><div class="bar think" data-o="tb"></div><div class="bar brake" data-o="bb"></div></div>
      <div data-o="txt" class="tool-out"></div>
      <div class="muted">Approximation tuned to the handbook figures (about 35 m from 60 km/h and 110 m from 120 km/h on a dry road). Real distances depend on tyres, brakes, load and slope.</div></div>`;
    if (kind === 'gap') return `<h2>Following distance calculator</h2>
      <div class="tool"><label>Speed <input type="range" min="20" max="140" step="10" value="80" data-t="v"/> <b data-o="v">80</b> km/h</label>
      <div data-o="txt" class="tool-out"></div></div>`;
    return '';
  }
  _bindTool(r, kind) {
    const $ = (k) => r.querySelector(`[data-t="${k}"]`), o = (k) => r.querySelector(`[data-o="${k}"]`);
    const upd = () => {
      const kmh = +$('v').value, v = kmh / 3.6;
      o('v').textContent = kmh;
      if (kind === 'stopping') {
        const dec = $('road').value === 'dry' ? 7.4 : 4.4, react = +$('react').value;
        const think = v * react, brake = (v * v) / (2 * dec), total = think + brake;
        const scale = 100 / 260;
        o('tb').style.width = (think * scale) + '%'; o('bb').style.width = (brake * scale) + '%';
        o('txt').innerHTML = `Thinking distance <b>${Math.round(think)} m</b> + braking distance <b>${Math.round(brake)} m</b> = stopping distance <b>${Math.round(total)} m</b> (about ${Math.round(total / 4.6)} car lengths).`;
      } else {
        o('txt').innerHTML = `In 3 seconds you travel <b>${Math.round(v * 3)} m</b> (the three-second rule). In one second (your reaction time) <b>${Math.round(v)} m</b>. Motorway guide: one metre per km/h = <b>${kmh} m</b>.`;
      }
    };
    for (const el of r.querySelectorAll('[data-t]')) el.addEventListener('input', upd);
    upd();
  }

  // ------------------------------------------------------------------ road signs
  signs() {
    const g = this.signGroup;
    const grp = SIGN_GROUPS.find((x) => x.id === g) || SIGN_GROUPS[0];
    const list = librarySigns(grp.id);
    const cards = list.map((s) => `<div class="sign-card" data-sign="${s.id}" data-search="${esc((s.name + ' ' + s.meaning + ' ' + s.book).toLowerCase())}">${signImg(s.id, 84)}<div class="sc-num">${s.book}</div><div class="sc-name">${esc(s.name)}</div></div>`).join('');
    const html = `${this._head('All the road signs in the handbook appendix, grouped by shape and colour. Click a sign for its meaning.')}
      ${this._tabs('signs')}
      <div class="chips">${SIGN_GROUPS.map((x) => `<button class="chip ${x.id === grp.id ? 'active' : ''}" data-group="${x.id}">${esc(x.name)} <span class="muted">${x.range}</span></button>`).join('')}</div>
      <div class="info-box"><b>${esc(grp.name)}</b> <span class="ar">${esc(grp.ar)}</span><br/>${esc(grp.about)}</div>
      <input class="search" placeholder="Search signs (e.g. camel, U-turn, parking)..."/>
      <div class="sign-grid">${cards}</div>
      <div class="btn-row"><button class="btn big primary" data-a="back">Back</button></div>`;
    this.m._show(html, (r) => {
      this._bindTabs(r);
      this.m._on(r, '[data-group]', (e, el) => { this.signGroup = el.dataset.group; this.m.current = null; this.signs(); });
      this.m._on(r, '[data-sign]', (e, el) => this.signDetail(el.dataset.sign));
      const inp = r.querySelector('input.search');
      inp.addEventListener('keydown', (e) => e.stopPropagation());
      inp.addEventListener('input', () => {
        const q = inp.value.trim().toLowerCase();
        if (q.length >= 2) { // search across all groups
          const all = librarySigns().filter((s) => (s.name + ' ' + s.meaning + ' ' + s.book).toLowerCase().includes(q));
          r.querySelector('.sign-grid').innerHTML = all.map((s) => `<div class="sign-card" data-sign="${s.id}">${signImg(s.id, 84)}<div class="sc-num">${s.book}</div><div class="sc-name">${esc(s.name)}</div></div>`).join('') || '<p class="muted">No sign found.</p>';
          this.m._on(r.querySelector('.sign-grid'), '[data-sign]', (e, el) => this.signDetail(el.dataset.sign));
        } else if (!q) { this.m.current = null; this.signs(); }
      });
    });
  }

  signDetail(id) {
    const s = SIGN_TYPES[id]; if (!s) return;
    const grp = SIGN_GROUPS.find((g) => g.id === s.group);
    const html = `<div class="sign-detail">${signImg(id, 220, 'sign-big')}
      <div><div class="crumb">${esc(grp ? grp.name : '')} · handbook sign ${s.book}</div>
      <h1>${esc(s.name)}</h1>
      <p class="big-text">${esc(s.meaning)}</p>
      ${grp ? `<div class="info-box">${esc(grp.about)}</div>` : ''}</div></div>
      <div class="btn-row"><button class="btn big primary" data-a="back">Back</button></div>`;
    this.m._show(html, (r) => this.m._on(r, '[data-a=back]', () => this.m.back()));
  }

  // ------------------------------------------------------------------ road markings
  markings() {
    const cards = MARKINGS.map((mk) => `<div class="mark-card"><img src="${markingDataURL(mk.draw)}" width="220" height="140" alt=""/>
      <div class="mk-text"><div class="sc-num">${mk.book}</div><b>${esc(mk.name)}</b><div>${esc(mk.meaning)}</div></div></div>`).join('');
    const html = `${this._head('Road markings from the handbook appendix (600-634). In the pictures your lane runs up the page. Broken lines guide or warn; continuous lines prohibit; yellow kerb lines control stopping.')}
      ${this._tabs('markings')}<div class="mark-grid">${cards}</div>
      <div class="btn-row"><button class="btn big primary" data-a="back">Back</button></div>`;
    this.m._show(html, (r) => this._bindTabs(r));
  }

  // ------------------------------------------------------------------ quizzes
  quizHub() {
    const p = loadProgress(); const q = p.quiz || {};
    const best = (k) => (q[k] && q[k].best != null ? `Best: <b>${q[k].best}/${q[k].total}</b> · played ${q[k].plays}×` : 'Not played yet');
    const html = `${this._head('Test yourself. Each round has 10 questions; wrong answers are explained with the handbook section.')}
      ${this._tabs('quiz')}
      <div class="menu-grid">
        <div class="menu-card" data-quiz="signs"><h3>🛑 Road sign quiz</h3><p>See a sign, choose its meaning. ${librarySigns().length} signs from the handbook.</p><p class="muted">${best('signs')}</p></div>
        <div class="menu-card" data-quiz="rules"><h3>📘 Rules of the road quiz</h3><p>${QUIZ.length} questions about priority, roundabouts, lanes, speed, overtaking, parking, night driving, emergencies and safety.</p><p class="muted">${best('rules')}</p></div>
      </div>
      <div class="btn-row"><button class="btn big primary" data-a="back">Back</button></div>`;
    this.m._show(html, (r) => { this._bindTabs(r); this.m._on(r, '[data-quiz]', (e, el) => this.startQuiz(el.dataset.quiz)); });
  }

  startQuiz(kind) {
    let qs;
    if (kind === 'signs') {
      const pool = librarySigns();
      qs = shuffle(pool).slice(0, 10).map((s) => {
        const same = pool.filter((x) => x.group === s.group && x.id !== s.id && x.name !== s.name);
        const other = pool.filter((x) => x.group !== s.group);
        const wrong = shuffle(same).slice(0, 2).concat(shuffle(other).slice(0, 1));
        const opts = shuffle([s, ...wrong]);
        return { sign: s.id, q: 'What does this sign mean?', a: opts.map((o) => o.name), ok: opts.indexOf(s), why: s.meaning, ref: `handbook sign ${s.book}` };
      });
    } else {
      qs = shuffle(QUIZ).slice(0, 10).map((x) => { const order = shuffle(x.a.map((_, i) => i)); return { q: x.q, a: order.map((i) => x.a[i]), ok: order.indexOf(x.ok), why: x.why, ref: x.ref }; });
    }
    this.quiz = { kind, qs, i: 0, score: 0, wrong: [] };
    this.m.current = null;
    this._question();
  }

  _question() {
    const Q = this.quiz, q = Q.qs[Q.i];
    const html = `<div class="crumb">${Q.kind === 'signs' ? 'Road sign quiz' : 'Rules of the road quiz'} · question ${Q.i + 1} of ${Q.qs.length} · score ${Q.score}</div>
      <div class="quiz-q">${q.sign ? signImg(q.sign, 180, 'sign-big') : ''}<h1>${esc(q.q)}</h1></div>
      <div class="quiz-options">${q.a.map((t, i) => `<button class="btn quiz-opt" data-opt="${i}"><span class="kbd">${i + 1}</span> ${esc(t)}</button>`).join('')}</div>
      <div class="quiz-feedback hidden"></div>
      <div class="btn-row"><button class="btn big primary hidden" data-a="next">${Q.i + 1 < Q.qs.length ? 'Next question ▶' : 'See my result'}</button><button class="btn big" data-a="quit">Stop quiz</button></div>`;
    this.m._show(html, (r) => {
      let answered = false;
      const choose = (i) => {
        if (answered) return; answered = true;
        const right = i === q.ok;
        if (right) Q.score++; else Q.wrong.push({ ...q, chosen: i });
        r.querySelectorAll('[data-opt]').forEach((b) => { const k = +b.dataset.opt; b.classList.add(k === q.ok ? 'right' : k === i ? 'wrong' : 'dim'); b.disabled = true; });
        const fb = r.querySelector('.quiz-feedback');
        fb.innerHTML = `<b>${right ? '✅ Correct.' : '❌ Not quite. The answer is: ' + esc(q.a[q.ok])}</b><div>${esc(q.why)}</div><div class="muted">${esc(q.ref)} · ${HANDBOOK}</div>`;
        fb.classList.remove('hidden'); fb.classList.toggle('right', right);
        r.querySelector('[data-a=next]').classList.remove('hidden');
      };
      this.m._on(r, '[data-opt]', (e, el) => choose(+el.dataset.opt));
      this.m._on(r, '[data-a=next]', () => { Q.i++; this.m.current = null; if (Q.i < Q.qs.length) this._question(); else this._result(); });
      this.m._on(r, '[data-a=quit]', () => { this.m.current = null; this.quizHub(); });
      // number keys 1-4 answer, Enter goes on
      const key = (e) => {
        if (!r.isConnected || !r.querySelector('.quiz-options')) { window.removeEventListener('keydown', key, true); return; }
        const n = +e.key;
        if (n >= 1 && n <= q.a.length) { e.stopPropagation(); choose(n - 1); }
        else if (e.key === 'Enter' && answered) { e.stopPropagation(); r.querySelector('[data-a=next]').click(); }
      };
      window.addEventListener('keydown', key, true);
    }, false);
  }

  _result() {
    const Q = this.quiz;
    recordQuiz(Q.kind, Q.score, Q.qs.length);
    const pct = Math.round(100 * Q.score / Q.qs.length);
    const review = Q.wrong.map((w) => `<div class="rule-card">${w.sign ? signImg(w.sign, 56) : ''}<b>${esc(w.q)}</b><div>Your answer: <span class="bad">${esc(w.a[w.chosen])}</span></div><div>Correct: <span class="good">${esc(w.a[w.ok])}</span></div><div>${esc(w.why)}</div><div class="muted">${esc(w.ref)}</div></div>`).join('');
    const html = `<h1>Quiz result</h1>
      <div class="score-big ${pct >= 80 ? 'score-good' : pct >= 60 ? 'score-mid' : 'score-bad'}">${Q.score} / ${Q.qs.length}</div>
      <p class="big-text">${pct >= 90 ? 'Excellent!' : pct >= 70 ? 'Good. Review the ones you missed below.' : 'Keep practising: read the lessons and try again.'}</p>
      ${review ? `<h2>Review your mistakes</h2>${review}` : ''}
      <div class="btn-row"><button class="btn big primary" data-a="again">Play again</button><button class="btn big" data-a="hub">Quizzes</button><button class="btn big" data-a="lessons">Lessons</button></div>`;
    this.m._show(html, (r) => {
      this.m._on(r, '[data-a=again]', () => this.startQuiz(Q.kind));
      this.m._on(r, '[data-a=hub]', () => { this.m.current = null; this.quizHub(); });
      this.m._on(r, '[data-a=lessons]', () => { this.m.current = null; this.lessons(); });
    }, false);
  }
}
