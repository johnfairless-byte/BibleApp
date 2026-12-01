'use strict';
(() => {
const STAGES = [
  {k: 'settle', n: 'Settle',     s: 30,  sub: 'Arrive and breathe'},
  {k: 'read',   n: 'Read',       s: 60,  sub: 'The whole passage, slowly'},
  {k: 'learn',  n: 'Understand', s: 105, sub: 'Six phrases, six notes'},
  {k: 'check',  n: 'Check',      s: 45,  sub: 'Two quick questions'},
  {k: 'recall', n: 'Recall',     s: 75,  sub: 'Fill the missing word'},
  {k: 'order',  n: 'Order',      s: 45,  sub: 'Rebuild the passage'},
  {k: 'carry',  n: 'Carry',      s: 60,  sub: 'One line for today'}
];
const TOTAL = STAGES.reduce((a, x) => a + x.s, 0);
const STORE = 'sevenminutes.v1';
// Days until the next session after the 1st, 2nd, 3rd and later sessions: day 1, day 3, day 7, then refreshers.
const INTERVALS = [2, 4, 21, 60];
const LABELS = ['First reading', 'Day 3 review', 'Day 7 review', 'Refresher'];
const RECALL_MODE = ['Choose the missing word', 'Choose from five', 'Type the missing word'];

let DATA = null, P = {};
let store = load();
let s = store.active || null;
let view = 'home';
let tick = null, installEvt = null, confirmReset = false;

function load() {
  try { return JSON.parse(localStorage.getItem(STORE)) || {progress: {}}; } catch (e) { return {progress: {}}; }
}
function save() {
  store.active = s;
  try { localStorage.setItem(STORE, JSON.stringify(store)); } catch (e) { /* private mode: progress lasts this visit */ }
}
const esc = t => String(t).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const $ = sel => document.querySelector(sel);
const shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

// Dates are local calendar days, as YYYY-MM-DD.
const override = (new URLSearchParams(location.search).get('today') || '').match(/^\d{4}-\d{2}-\d{2}$/);
function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function today() { return override ? override[0] : iso(new Date()); }
function addDays(day, n) { const [y, m, d] = day.split('-').map(Number); return iso(new Date(y, m - 1, d + n)); }
function between(a, b) { const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number); return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 864e5); }
function when(day) {
  const n = between(today(), day);
  if (n <= 0) return 'today';
  if (n === 1) return 'tomorrow';
  const [y, m, d] = day.split('-').map(Number);
  const wd = new Date(y, m - 1, d).toLocaleDateString(undefined, {weekday: 'long'});
  return n < 7 ? wd : `in ${n} days`;
}

function prog(pid) { return store.progress[pid] || {done: []}; }
function count(pid) { return prog(pid).done.length; }
function last(pid) { const d = prog(pid).done; return d[d.length - 1]; }
function nextDue(pid) { const n = count(pid); return n ? addDays(last(pid), INTERVALS[Math.min(n, INTERVALS.length) - 1]) : null; }
function label(n) { return LABELS[Math.min(n, LABELS.length - 1)]; }
function pickToday() {
  const t = today();
  const due = DATA.passages.filter(p => count(p.id) && nextDue(p.id) <= t && last(p.id) !== t)
    .sort((a, b) => nextDue(a.id) < nextDue(b.id) ? -1 : 1);
  return due[0] || DATA.passages.find(p => !count(p.id)) || null;
}

function fmt(sec) { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
function stageStart(i) { return STAGES.slice(0, i).reduce((a, x) => a + x.s, 0); }
function dial(el, stage) {
  const R = 42, C = 2 * Math.PI * R, gap = 1.8;
  let off = 0, h = '';
  STAGES.forEach((x, i) => {
    const len = x.s / TOTAL * C, f = Math.min(1, Math.max(0, (el - stageStart(i)) / x.s));
    h += `<circle cx="50" cy="50" r="${R}" fill="none" stroke="var(--line)" stroke-width="9" stroke-dasharray="${len - gap} ${C}" stroke-dashoffset="${-off}"/>`;
    if (f > 0) h += `<circle cx="50" cy="50" r="${R}" fill="none" stroke="${i === stage ? 'var(--gold)' : 'var(--lap)'}" stroke-width="9" stroke-dasharray="${Math.max(0, (len - gap) * f)} ${C}" stroke-dashoffset="${-off}"/>`;
    off += len;
  });
  return `<div class="dial"><svg viewBox="0 0 100 100" aria-hidden="true">${h}</svg><div class="t" aria-label="${fmt(TOTAL - el)} left">${fmt(TOTAL - el)}</div></div>`;
}
function due() { return s && s.stage < STAGES.length && s.el >= stageStart(s.stage) + STAGES[s.stage].s; }

function textHTML(p) {
  let h = '', prev = null;
  if (p.leadIn) h += `<p class="lead">${esc(p.leadIn)}</p>`;
  if (p.superscription) h += `<p class="sup">${esc(p.superscription)}</p>`;
  p.verses.forEach(v => {
    if (prev !== null && v.v > prev + 1) h += '<p class="prose" aria-label="verses omitted">…</p>';
    prev = v.v;
    v.lines.forEach(([ind, t], i) => {
      h += `<p class="${ind === 0 ? 'prose' : ind >= 2 ? 'i2' : ''}">${i === 0 ? `<sup>${v.v}</sup>` : ''}${esc(t)}</p>`;
    });
  });
  const fns = p.verses.flatMap(v => v.notes.map(n => `<p><b>${v.v}</b> ${esc(n)}</p>`));
  return `<div class="scr">${h}</div><div class="ref">${esc(p.ref)}, Berean Standard Bible</div>` +
    (fns.length ? `<details class="fn"><summary>Translator’s footnotes (${fns.length})</summary>${fns.join('')}</details>` : '');
}
function preview(p) {
  const lines = p.verses.flatMap(v => v.lines.map(l => l[1])).join(' ').replace(/[‘’“”]/g, '');
  const cut = lines.length > 90 ? lines.slice(0, lines.lastIndexOf(' ', 90)) + '…' : lines;
  return esc(cut);
}

// ---------- Home ----------
function homeView() {
  const t = today();
  const doneToday = store.today && store.today.date === t;
  const resumable = s && s.date === t && s.stage < STAGES.length && P[s.pid];
  const pick = pickToday();
  let card;
  if (resumable) {
    const p = P[s.pid];
    card = `<div class="today-top">${dial(s.el, s.stage)}<div><div class="kicker">${label(s.n)} · paused at ${STAGES[s.stage].n}</div><h1 class="ptitle">${esc(p.title)}</h1><div class="pref">${esc(p.ref)}</div></div></div>
      <button class="btn wide" data-a="resume">Resume · ${fmt(TOTAL - s.el)} left</button>`;
  } else if (doneToday) {
    const p = P[store.today.pid];
    card = `<div><div class="kicker">Done for today</div><h1 class="ptitle">${esc(p.title)}</h1><div class="pref">${esc(p.ref)}</div></div>
      <div class="carryline"><q>${esc(store.today.line)}</q><p>${esc(store.today.question)}</p></div>` +
      (pick ? `<button class="ghost" data-a="start" data-p="${pick.id}">Another session: ${esc(pick.title)}</button>` : '');
  } else if (pick) {
    card = `<div class="today-top">${dial(0, -1)}<div><div class="kicker">${label(count(pick.id))} · 7 minutes</div><h1 class="ptitle">${esc(pick.title)}</h1><div class="pref">${esc(pick.ref)}</div></div></div>
      <p class="preview">${preview(pick)}</p>
      <button class="btn wide" data-a="start" data-p="${pick.id}">Begin · 7 min</button>`;
  } else {
    const next = DATA.passages.map(p => nextDue(p.id)).filter(Boolean).sort()[0];
    card = `<div><div class="kicker">All caught up</div><h1 class="ptitle">Nothing due today</h1><div class="pref">Next review ${next ? when(next) : 'soon'}. Any passage below can be practiced anytime.</div></div>`;
  }
  const rows = DATA.passages.map(p => {
    const n = count(p.id), nd = nextDue(p.id);
    const status = !n ? 'New' : n >= 3 ? (nd <= t ? 'Refresh due' : 'Learned') : nd <= t ? 'Due today' : 'Next ' + when(nd);
    const pips = [0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
    return `<li><button data-a="start" data-p="${p.id}" aria-label="${esc(p.title)}, ${status}">
      <span class="wk">${p.week}</span><span><span class="tt">${esc(p.title)}</span><span class="tr">${esc(p.ref)}</span></span>
      <span><span class="pips">${pips}</span><span class="status">${status}</span></span></button></li>`;
  }).join('');
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  let install = '';
  if (!standalone && installEvt) install = `<div class="install"><p>Install Seven Minutes on your home screen. It works offline.</p><button class="btn" data-a="install">Install</button></div>`;
  else if (!standalone && ios) install = `<div class="install"><p>To install, tap <b>Share</b>, then <b>Add to Home Screen</b>. It works offline.</p></div>`;
  return `<div class="bar"><div class="brand"><i>7</i>Seven Minutes</div><button class="link" data-a="about">About</button></div>
    <section class="today">${card}</section>
    ${install}
    <h2>Seven passages</h2><ul class="track">${rows}</ul>
    <p class="foot-note">Each passage is practiced on day 1, day 3 and day 7, with harder recall each time. Progress stays on this device.</p>`;
}

function aboutView() {
  return `<div class="bar"><button class="link" data-a="home">‹ Back</button></div>
  <div class="about"><h1 class="ptitle">About Seven Minutes</h1>
  <p>Seven-minute sessions for learning key passages of scripture by heart: settle, read, understand, check, recall, put in order, and carry one line into the day.</p>
  <h2>The text</h2><p>Scripture quotations are from the Berean Standard Bible (BSB), which has been dedicated to the public domain. Notes draw on the BSB footnotes and on word data from STEPBible.org (CC BY 4.0).</p>
  <h2>The approach</h2><p>The notes are written to be useful across Christian traditions. Where the original is ambiguous, they say so. Where a passage has been used to harm, they name that.</p>
  <h2>Your privacy</h2><p>There are no accounts and no tracking. Your progress is stored only on this device.</p>
  <h2>Start over</h2>${confirmReset
    ? `<p>This clears your progress for all seven passages on this device.</p><div class="confirm"><button class="btn" data-a="reset-yes">Clear progress</button><button class="ghost" data-a="reset-no">Keep it</button></div>`
    : `<button class="ghost" data-a="reset">Clear my progress…</button>`}
  <p class="foot-note">Fonts: EB Garamond and Figtree, SIL Open Font License.</p></div>`;
}

// ---------- Session ----------
function begin(pid) {
  const p = P[pid], n = count(pid);
  const answers = p.cloze.map(c => c.answer);
  const opts = p.cloze.map((c, i) => {
    if (n === 0) return shuffle([c.answer, ...c.distractors]);
    const others = shuffle(answers.filter((a, j) => j !== i && a !== c.answer && !c.distractors.includes(a))).slice(0, 2);
    return shuffle([c.answer, ...c.distractors, ...others]);
  });
  s = {pid, n, date: today(), stage: 0, el: 0, run: true, card: 0, ck: 0, ckPick: null, ckOk: 0,
       cl: 0, clOk: 0, clTries: 0, opts, ord: [], ordMiss: 0, shuffled: shuffle(p.order.phrases.map((_, i) => i)), pick: -1};
  view = 'session'; startClock(); save(); render();
}
function header() {
  const x = STAGES[s.stage];
  return `<div class="top">${dial(s.el, s.stage)}<div><div class="stage-sub">Step ${s.stage + 1} of 7 · ${x.sub}</div><div class="stage-name">${x.n}</div></div></div>`;
}
function foot(label, canNext = true, action = 'next') {
  return `<div class="foot"><button class="ghost" data-a="pause">${s.run ? 'Pause' : 'Resume'}</button>` +
    (canNext ? `<button class="btn${due() ? ' due' : ''}" data-a="${action}">${label || 'Next'}</button>` : '') + '</div>';
}
function sessionView() {
  const p = P[s.pid], k = STAGES[s.stage].k;
  let b = '';
  if (k === 'settle') b = `<p class="hint">Hold the phone in one hand. Let your shoulders drop.</p><div class="breath" aria-hidden="true">breathe</div><p class="settle">${esc(p.settle)}</p>` + foot();
  if (k === 'read') b = `<p class="hint">Read it once, slowly. Aloud if you can.</p>${textHTML(p)}` + foot();
  if (k === 'learn') {
    const note = p.notes[s.card], care = note.kind === 'care';
    b = `<div class="card${care ? ' care' : ''}">${care ? '<p class="tag">Reading with care</p>' : ''}<p class="ph">${esc(note.phrase)}</p><p>${esc(note.text)}</p>${note.sources && note.sources.length ? `<p class="src">${note.sources.map(esc).join(' · ')}</p>` : ''}</div>
      <div class="dots">${p.notes.map((_, i) => `<i class="${i === s.card ? 'on' : ''}"></i>`).join('')}</div>
      <div class="foot"><button class="ghost" data-a="prev" ${s.card ? '' : 'disabled'}>Back</button><button class="btn${due() ? ' due' : ''}" data-a="${s.card < p.notes.length - 1 ? 'card' : 'next'}">${s.card < p.notes.length - 1 ? 'Next phrase' : 'Continue'}</button></div>`;
  }
  if (k === 'check') {
    const c = p.check[s.ck];
    const answered = s.ckPick !== null;
    b = `<p class="hint">${s.ck + 1} of ${p.check.length}</p><p class="q">${esc(c.q)}</p>` +
      c.options.map((o, i) => {
        const cls = !answered ? '' : i === c.answer ? ' good' : i === s.ckPick ? ' bad' : '';
        return `<button class="chip opt${cls}" data-ck="${i}" ${answered ? 'disabled' : ''}>${esc(o)}</button>`;
      }).join('') +
      (answered ? `<p class="explain">${esc(c.explain)}</p>` : '') +
      foot(s.ck < p.check.length - 1 ? 'Next question' : 'Continue', answered, 'cknext');
  }
  if (k === 'recall') {
    const mode = Math.min(s.n, 2);
    if (s.cl < p.cloze.length) {
      const c = p.cloze[s.cl];
      const blank = `<span class="blank">${mode === 2 ? esc(c.answer[0]) + '…' : '&nbsp;'}</span>`;
      const parts = c.text.split('___');
      b = `<p class="hint">${s.cl + 1} of ${p.cloze.length} · ${RECALL_MODE[mode]}</p><p class="cloze">${esc(parts[0])}${blank}${esc(parts[1])}</p>` +
        (mode < 2
          ? `<div class="chips">${s.opts[s.cl].map(w => `<button class="chip" data-w="${esc(w)}">${esc(w)}</button>`).join('')}</div>`
          : `<form class="type" id="typeform" autocomplete="off"><input id="cloze-in" aria-label="Missing word" autocapitalize="off" spellcheck="false" enterkeyhint="done"><button class="btn" type="submit">Check</button></form>` +
            (s.clTries ? `<p class="explain">Not quite. <button class="link" data-a="reveal">Show me</button></p>` : '')) +
        foot('Skip');
    } else {
      b = `<p class="q">All ${p.cloze.length} words recalled.</p><p class="score">${s.clOk} of ${p.cloze.length} on the first try</p>` + foot();
    }
  }
  if (k === 'order') {
    const left = s.shuffled.filter(i => !s.ord.includes(i));
    b = `<p class="hint">Tap the phrases in order.</p><div class="built">${s.ord.map(i => `<span>${esc(p.order.phrases[i])}</span>`).join('') || '<span class="score">Begin with the opening words…</span>'}</div>
      <div class="chips">${left.map(i => `<button class="chip" data-o="${i}">${esc(p.order.phrases[i])}</button>`).join('')}</div>` + foot(left.length ? 'Skip' : 'Next');
  }
  if (k === 'carry') {
    b = `<p class="hint">Which line will you carry into the rest of today?</p>` +
      p.carry.map((c, i) => `<button class="chip opt${s.pick === i ? ' sel' : ''}" data-pick="${i}">${esc(c.line)}</button>`).join('') +
      (s.pick >= 0 ? `<p class="settle" style="margin-top:8px">${esc(p.carry[s.pick].question)}</p>` : '') + foot('Finish', s.pick >= 0, 'finish');
  }
  return header() + `<div class="body">${b}</div>`;
}
function doneView() {
  const r = store.lastResult, p = P[r.pid];
  const nd = nextDue(p.id);
  return `<div class="top">${dial(TOTAL, -1)}<div><div class="stage-sub">${label(r.n)} complete · ${fmt(r.el)}</div><div class="stage-name">${esc(p.title)}</div></div></div>
  <div class="body done"><div class="big">${r.clOk}/${p.cloze.length}</div><div class="score">words recalled first try · ${r.ckOk}/${p.check.length} questions${r.ordMiss ? ` · ${r.ordMiss} ordering slip${r.ordMiss > 1 ? 's' : ''}` : ' · order perfect'}</div>
  <div class="takeaway">“${esc(r.line)}”</div><p class="hint">Your line for today.${nd ? ` Next session with this passage ${when(nd)}.` : ''}</p>
  <div class="foot" style="justify-content:center"><button class="btn" data-a="home">Done</button></div></div>`;
}

function render() {
  const app = $('#app');
  if (!DATA) return;
  if (view === 'session' && (!s || !P[s.pid])) view = 'home';
  app.innerHTML = view === 'session' ? sessionView() : view === 'done' ? doneView() : view === 'about' ? aboutView() : homeView();
  const inp = $('#cloze-in');
  if (inp) inp.focus({preventScroll: true});
}
function advance() { s.stage++; s.card = 0; save(); render(); window.scrollTo(0, 0); }
function startClock() {
  clearInterval(tick);
  tick = setInterval(() => {
    if (!s || !s.run || view !== 'session') return;
    s.el = Math.min(s.el + 1, TOTAL + 900);
    const d = $('.dial'); if (d) d.outerHTML = dial(s.el, s.stage);
    const n = $('.foot .btn'); if (n) n.classList.toggle('due', due());
    if (s.el % 5 === 0) save();
  }, 1000);
}
function finish() {
  const p = P[s.pid], t = today();
  const pr = store.progress[s.pid] || {done: []};
  if (pr.done[pr.done.length - 1] !== t) pr.done.push(t);
  store.progress[s.pid] = pr;
  const c = p.carry[s.pick];
  store.today = {date: t, pid: s.pid, line: c.line, question: c.question};
  store.lastResult = {pid: s.pid, n: s.n, el: s.el, clOk: s.clOk, ckOk: s.ckOk, ordMiss: s.ordMiss, line: c.line};
  s = null; clearInterval(tick); view = 'done'; save(); render();
}
function shake(el) { el.classList.remove('bad'); void el.offsetWidth; el.classList.add('bad'); }
const clean = w => w.toLowerCase().replace(/[^a-z]/g, '');

document.addEventListener('click', e => {
  const t = e.target.closest('button');
  if (!t || !DATA) return;
  const a = t.dataset.a;
  if (a === 'start') { begin(t.dataset.p); return; }
  if (a === 'resume') { view = 'session'; s.run = true; startClock(); save(); render(); return; }
  if (a === 'home') { view = 'home'; confirmReset = false; render(); return; }
  if (a === 'about') { view = 'about'; render(); return; }
  if (a === 'reset') { confirmReset = true; render(); return; }
  if (a === 'reset-no') { confirmReset = false; render(); return; }
  if (a === 'reset-yes') { store = {progress: {}}; s = null; confirmReset = false; save(); view = 'home'; render(); return; }
  if (a === 'install' && installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; render(); }); return; }
  if (!s) return;
  const p = P[s.pid];
  if (a === 'pause') { s.run = !s.run; t.textContent = s.run ? 'Pause' : 'Resume'; save(); return; }
  if (a === 'next') {
    if (STAGES[s.stage].k === 'recall' && s.cl < p.cloze.length) { s.cl++; s.clTries = 0; save(); render(); return; }
    if (STAGES[s.stage].k === 'order' && s.ord.length < p.order.phrases.length) { s.ordMiss += p.order.phrases.length - s.ord.length; s.ord = p.order.phrases.map((_, i) => i); save(); render(); return; }
    advance(); return;
  }
  if (a === 'card') { s.card++; save(); render(); return; }
  if (a === 'prev') { s.card = Math.max(0, s.card - 1); render(); return; }
  if (a === 'cknext') { if (s.ck < p.check.length - 1) { s.ck++; s.ckPick = null; save(); render(); } else advance(); return; }
  if (a === 'finish') { finish(); return; }
  if (a === 'reveal') { const c = p.cloze[s.cl]; const inp = $('#cloze-in'); if (inp) { inp.value = c.answer; inp.disabled = true; } setTimeout(() => { s.cl++; s.clTries = 0; save(); render(); }, 900); return; }
  if (t.dataset.ck !== undefined) { s.ckPick = +t.dataset.ck; if (s.ckPick === p.check[s.ck].answer) s.ckOk++; save(); render(); return; }
  if (t.dataset.w !== undefined) {
    const c = p.cloze[s.cl];
    if (t.dataset.w === c.answer) { t.classList.add('good'); if (!s.clTries) s.clOk++; setTimeout(() => { s.cl++; s.clTries = 0; save(); render(); }, 500); }
    else { s.clTries++; shake(t); }
    return;
  }
  if (t.dataset.o !== undefined) {
    const i = +t.dataset.o;
    if (i === s.ord.length) { s.ord.push(i); save(); render(); } else { s.ordMiss++; shake(t); }
    return;
  }
  if (t.dataset.pick !== undefined) { s.pick = +t.dataset.pick; save(); render(); }
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'typeform') return;
  e.preventDefault();
  const p = P[s.pid], c = p.cloze[s.cl], inp = $('#cloze-in');
  if (clean(inp.value) === clean(c.answer)) {
    if (!s.clTries) s.clOk++;
    inp.disabled = true;
    setTimeout(() => { s.cl++; s.clTries = 0; save(); render(); }, 400);
  } else {
    const first = !s.clTries;
    s.clTries++; save();
    if (first) { const v = inp.value; render(); const n = $('#cloze-in'); n.value = v; shake(n); } else shake(inp);
  }
});
// If the learner's number is called, pause and keep their place.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && s && s.run) { s.run = false; save(); if (view === 'session') render(); }
});
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (view === 'home') render(); });

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
fetch('passages.json').then(r => r.json()).then(d => {
  DATA = d; d.passages.forEach(p => { P[p.id] = p; });
  if (s && (!P[s.pid] || s.date !== today())) s = null;
  if (s) s.run = false;
  render();
}).catch(() => { $('#app').innerHTML = '<p class="loading">Couldn’t load the passages. Check your connection and reopen the app.</p>'; });
})();
