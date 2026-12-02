'use strict';
(() => {
// Every kind of step a session can contain. A session is a list of these keys.
const STEP = {
  settle:  {n: 'Settle',           sub: 'Arrive and breathe'},
  read:    {n: 'Read',             sub: 'The whole passage, slowly'},
  learn:   {n: 'Understand',       sub: 'Six phrases, six notes'},
  check:   {n: 'Check',            sub: 'Two quick questions'},
  blanks:  {n: 'Recall',           sub: 'Fill the missing word'},
  spot:    {n: 'Spot the change',  sub: 'One word in each line is wrong'},
  letters: {n: 'First letters',    sub: 'Say each line from its first letters'},
  order:   {n: 'Order',            sub: 'Rebuild the passage'},
  match:   {n: 'Match the halves', sub: 'Join each line to its ending'},
  which:   {n: 'Which passage?',   sub: 'Name where each line comes from'},
  carry:   {n: 'Carry',            sub: 'One line for today'}
};
const STORE = 'sevenminutes.v1';
// Days until the next session after the 1st, 2nd, 3rd, and later sessions: day 1, day 3, day 7, then refreshers.
const INTERVALS = [2, 4, 21, 60];
const LABELS = ['First reading', 'Day 3 review', 'Day 7 review', 'Refresher'];
const BLANKS_MODE = ['Choose the missing word', 'Choose from five', 'Type the missing word'];
const FEELINGS = ['Fresh', 'Fine', 'Same as last week'];
const MIX_AFTER = 6;   // suggest a mixed review after this many passage sessions
// Spells out counts ("thirty-three passages") up to ninety-nine.
const ONES = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const count_words = n => n < 20 ? ONES[n] : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '') : String(n);

let DATA = null, P = {};
let store = load();
let s = store.active || null;
let view = 'home';
let installEvt = null, confirmReset = false, shareMsg = '';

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
const pickOne = a => a[Math.floor(Math.random() * a.length)];
const clean = w => w.toLowerCase().replace(/[^a-z0-9]/g, '');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
// Lines without their quotation marks; apostrophes inside words stay.
const tidy = t => t.replace(/[‘“”]/g, '').replace(/([.,;:?!])’/g, '$1').replace(/^’|’$/g, '').trim();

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
function started() { return DATA.passages.filter(p => count(p.id)); }
function pickToday() {
  const t = today();
  const due = DATA.passages.filter(p => count(p.id) && nextDue(p.id) <= t && last(p.id) !== t)
    .sort((a, b) => nextDue(a.id) < nextDue(b.id) ? -1 : 1);
  return due[0] || DATA.passages.find(p => !count(p.id)) || null;
}

// ---------- Exercise material, built from the passage text and its approved quiz items ----------
function lines(p) { return p.verses.flatMap(v => v.lines.map(([ind, t]) => [ind, tidy(t)])); }
// Poetic couplets: a line followed by its indented second half. Ecclesiastes-style "a time to … and a time to …" splits in two.
function pairsOf(p) {
  const out = [], seen = new Set();
  const ls = lines(p);
  ls.forEach(([ind, t], i) => {
    const m = t.match(/^(a time .+?) (and a time .+)$/);
    if (m) out.push({a: m[1], b: m[2]});
    else if (ind === 1 && ls[i + 1] && ls[i + 1][0] === 2) out.push({a: t, b: ls[i + 1][1]});
  });
  return out.filter(x => !seen.has(x.b) && seen.add(x.b));
}
// Lines short enough to say from their first letters: long prose lines are cut at a comma or period,
// and anything still over 14 words at a natural joint ("and", "but", "with"…) near its middle.
const JOINTS = /^(and|but|so|for|or|with|that|who|when|where|because|to)$/i;
function splitLong(t) {
  const words = t.split(/\s+/);
  if (words.length <= 14) return [t];
  const mid = words.length / 2;
  let at = -1;
  words.forEach((w, i) => { if (i >= 4 && i <= words.length - 4 && JOINTS.test(w) && (at < 0 || Math.abs(i - mid) < Math.abs(at - mid))) at = i; });
  if (at < 0) at = Math.round(mid);
  return [...splitLong(words.slice(0, at).join(' ')), ...splitLong(words.slice(at).join(' '))];
}
function chunks(p) {
  const out = [];
  lines(p).forEach(([, t]) => {
    const words = t.split(/\s+/);
    if (words.length <= 12) { out.push(t); return; }
    const parts = [];
    let cur = [];
    words.forEach(w => { cur.push(w); if (cur.length >= 5 && /[,;:.?!]$/.test(w)) { parts.push(cur.join(' ')); cur = []; } });
    if (cur.length) { if (cur.length < 3 && parts.length) parts[parts.length - 1] += ' ' + cur.join(' '); else parts.push(cur.join(' ')); }
    parts.forEach(x => out.push(...splitLong(x)));
  });
  return out;
}
const initials = t => t.split(/\s+/).map(w => {
  const m = w.match(/^[^A-Za-z0-9]*([A-Za-z0-9])\S*?([,.;:?!]*)$/);
  return m ? m[1] + m[2] : w;
}).join(' ');
function windowOf(a, size) { if (a.length <= size) return a; const i = Math.floor(Math.random() * (a.length - size + 1)); return a.slice(i, i + size); }
// Spot the change: an approved fill-in item, shown in its full line with one of its approved wrong words swapped in.
function spotItem(p, c) {
  const wrong = pickOne(c.distractors);
  const right = tidy(c.text.replace('___', c.answer)), altered = tidy(c.text.replace('___', wrong));
  // Show the shortest stretch of text that holds the line: one first-letters chunk if it fits, else the fewest
  // neighboring chunks that hold it (a blank can straddle a chunk break), else the whole line.
  const ch = chunks(p);
  let host = null;
  for (let n = 1; n <= 3 && !host; n++) {
    for (let i = 0; i + n <= ch.length && !host; i++) { const t = ch.slice(i, i + n).join(' '); if (t.includes(right)) host = t; }
  }
  host = host || lines(p).map(l => l[1]).find(l => l.includes(right));
  return {pid: p.id, line: host ? host.replace(right, altered) : altered, wrong, right: c.answer};
}
function matchSet(p, n = 4) {
  const all = pairsOf(p);
  const keep = shuffle(all.map((_, i) => i)).slice(0, n).sort((a, b) => a - b).map(i => all[i]);
  return {pairs: keep, right: shuffle(keep.map((_, i) => i)), done: [], sel: null, miss: 0};
}

// Which exercises a session uses. Varies by week and by review, so the shape changes from session to session.
function recallStep(p, n) { return n === 2 ? 'letters' : n >= 3 ? ['blanks', 'spot', 'letters'][n % 3] : (p.week + n) % 2 ? 'blanks' : 'spot'; }
function orderStep(p, n) { return pairsOf(p).length >= 3 && (p.week + n) % 2 === 0 ? 'match' : 'order'; }

// Where the learner is in the session. It moves only when they move on; there is no clock.
function steps(current, total) {
  return `<ol class="steps" aria-label="Step ${Math.min(current + 1, total)} of ${total}">${Array.from({length: total}, (_, i) =>
    `<li class="${i < current ? 'done' : i === current ? 'now' : ''}"></li>`).join('')}</ol>`;
}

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
  const all = p.verses.flatMap(v => v.lines.map(l => l[1])).join(' ').replace(/[‘’“”]/g, '');
  const cut = all.length > 90 ? all.slice(0, all.lastIndexOf(' ', 90)) + '…' : all;
  return esc(cut);
}

// ---------- Home ----------
function sessionTitle(x) { return x.kind === 'mix' ? 'Mixed review' : x.kind === 'sample' ? `Practice: ${STEP[x.steps[0]].n}` : P[x.pid].title; }
function homeView() {
  const t = today();
  const doneToday = store.today && store.today.date === t && P[store.today.pid];
  const resumable = s && s.date === t && s.stage < s.steps.length;
  const pick = pickToday();
  let card;
  if (resumable) {
    const p = s.kind === 'passage' ? P[s.pid] : null;
    card = `<div><div class="kicker">${s.kind === 'passage' ? label(s.n) : 'In progress'} · stopped at ${STEP[s.steps[s.stage]].n}</div><h1 class="ptitle">${esc(sessionTitle(s))}</h1>${p ? `<div class="pref">${esc(p.ref)}</div>` : ''}</div>
      ${steps(s.stage, s.steps.length)}
      <button class="btn wide" data-a="resume">Pick up where you left off</button>`;
  } else if (doneToday) {
    const p = P[store.today.pid];
    card = `<div><div class="kicker">Done for today</div><h1 class="ptitle">${esc(p.title)}</h1><div class="pref">${esc(p.ref)}</div></div>
      <div class="carryline"><q>${esc(store.today.line)}</q><p>${esc(store.today.question)}</p></div>` +
      (pick ? `<button class="ghost" data-a="start" data-p="${pick.id}">Another session: ${esc(pick.title)}</button>` : '');
  } else if (pick) {
    card = `<div><div class="kicker">${label(count(pick.id))} · about 7 minutes</div><h1 class="ptitle">${esc(pick.title)}</h1><div class="pref">${esc(pick.ref)}</div></div>
      <p class="preview">${preview(pick)}</p>
      <button class="btn wide" data-a="start" data-p="${pick.id}">Begin</button>`;
  } else {
    const next = DATA.passages.map(p => nextDue(p.id)).filter(Boolean).sort()[0];
    card = `<div><div class="kicker">All caught up</div><h1 class="ptitle">Nothing due today</h1><div class="pref">Next review ${next ? when(next) : 'soon'}. Any passage below can be practiced anytime.</div></div>`;
  }
  const suggested = (store.sinceMix || 0) >= MIX_AFTER;
  const mix = started().length >= 2 && !resumable
    ? `<section class="mixcard${suggested ? ' suggested' : ''}"><div><div class="kicker">${suggested ? 'Suggested today' : 'Anytime'} · about 5 minutes</div><h2>Mixed review</h2><p>Lines from the passages you’ve started, all mixed together.</p></div><button class="${suggested ? 'btn' : 'ghost'}" data-a="mix">Start</button></section>` : '';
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
  if (!standalone && installEvt) install = `<div class="install"><p>Install BibleLearn on your home screen. It works offline.</p><button class="btn" data-a="install">Install</button></div>`;
  else if (!standalone && ios) install = `<div class="install"><p>To install, tap <b>Share</b>, then <b>Add to Home Screen</b>. It works offline.</p></div>`;
  return `<div class="bar"><div class="brand"><i>7</i>BibleLearn</div><button class="link" data-a="about">About</button></div>
    <section class="today">${card}</section>
    ${mix}${install}
    <h2>${(w => w[0].toUpperCase() + w.slice(1))(count_words(DATA.passages.length))} passages</h2><ul class="track">${rows}</ul>
    <p class="foot-note">Each passage is practiced on day 1, day 3, and day 7, with a different exercise each time. Progress stays on this device.</p>`;
}

function feedbackText() {
  return 'BibleLearn tester feedback\n\n' + (store.feedback || []).map(f =>
    `${f.date} · ${f.title} · ${f.session}\n  Exercises: ${f.steps.join(', ')}\n  Felt: ${f.feel}${f.note ? `\n  Note: ${f.note}` : ''}`).join('\n\n');
}
function aboutView() {
  const fb = store.feedback || [];
  return `<div class="bar"><button class="link" data-a="home">‹ Back</button></div>
  <div class="about"><h1 class="ptitle">About BibleLearn</h1>
  <p>Seven-minute sessions for learning key passages of scripture by heart: settle, read, understand, check, practice, and carry one line into the day. The practice exercises change from session to session.</p>
  <h2>For testers</h2><p>Try any exercise now on a passage chosen at random, without waiting for a review day. Practice runs don’t change your progress.</p>
  <div class="chips"><button class="chip" data-a="sample" data-x="letters">First letters</button><button class="chip" data-a="sample" data-x="spot">Spot the change</button><button class="chip" data-a="sample" data-x="match">Match the halves</button><button class="chip" data-a="mix">Mixed review</button></div>
  <h2>Your feedback</h2>${fb.length
    ? `<p>You’ve answered “How did today feel?” ${fb.length === 1 ? 'once' : count_words(fb.length) + ' times'}. Your answers stay on this phone until you share them.</p>
       <button class="btn" data-a="share-fb">Share my feedback</button>${shareMsg ? `<p class="explain" id="share-msg">${esc(shareMsg)}</p>` : ''}
       <details class="fn"><summary>Show what will be shared</summary><pre class="fbtext">${esc(feedbackText())}</pre></details>`
    : '<p>After each session, BibleLearn asks how it felt. Your answers stay on this phone until you choose to share them.</p>'}
  <h2>The text</h2><p>Scripture quotations are from the Berean Standard Bible (BSB), which has been dedicated to the public domain. Notes draw on the BSB footnotes and on word data from STEPBible.org (CC BY 4.0).</p>
  <h2>The approach</h2><p>The notes are written to be useful across Christian traditions. Where the original is ambiguous, they say so. Where a passage has been used to harm, they name that.</p>
  <h2>Your privacy</h2><p>There are no accounts and no tracking. Your progress and feedback are stored only on this device.</p>
  <h2>Start over</h2>${confirmReset
    ? `<p>This clears your progress for all ${count_words(DATA.passages.length)} passages on this device.</p><div class="confirm"><button class="btn" data-a="reset-yes">Clear progress</button><button class="ghost" data-a="reset-no">Keep it</button></div>`
    : `<button class="ghost" data-a="reset">Clear my progress…</button>`}
  <p class="foot-note">Fonts: EB Garamond and Figtree, SIL Open Font License.</p></div>`;
}

// ---------- Sessions ----------
function fresh(extra) {
  return {date: today(), stage: 0, card: 0, ck: 0, ckPick: null, ckOk: 0, cl: 0, clOk: 0, clTries: 0, ord: [], ordMiss: 0,
          sp: 0, spOk: 0, spTries: 0, spDone: false, lt: 0, ltOk: 0, ltShown: false, wi: 0, whOk: 0, whPick: null, pick: -1, ...extra};
}
function setupSteps(x, p) {
  if (x.steps.includes('blanks')) {
    const answers = p.cloze.map(c => c.answer);
    x.opts = p.cloze.map((c, i) => {
      if (x.n === 0) return shuffle([c.answer, ...c.distractors]);
      const others = shuffle(answers.filter((a, j) => j !== i && a !== c.answer && !c.distractors.includes(a))).slice(0, 2);
      return shuffle([c.answer, ...c.distractors, ...others]);
    });
  }
  if (x.steps.includes('order')) x.shuffled = shuffle(p.order.phrases.map((_, i) => i));
  if (x.steps.includes('spot')) x.spItems = p.cloze.map(c => spotItem(p, c));
  if (x.steps.includes('letters')) x.ltChunks = windowOf(chunks(p), 10);
  if (x.steps.includes('match')) x.mt = matchSet(p);
  return x;
}
function begin(pid) {
  const p = P[pid], n = count(pid);
  s = setupSteps(fresh({kind: 'passage', pid, n, steps: ['settle', 'read', 'learn', 'check', recallStep(p, n), orderStep(p, n), 'carry']}), p);
  view = 'session'; save(); render();
}
function beginSample(kind) {
  const pool = kind === 'match' ? DATA.passages.filter(p => pairsOf(p).length >= 3) : DATA.passages;
  const p = pickOne(pool);
  s = setupSteps(fresh({kind: 'sample', pid: p.id, n: 1, steps: [kind]}), p);
  view = 'session'; save(); render();
}
function beginMix() {
  const learned = started().length >= 2 ? started() : DATA.passages;
  const others = pid => shuffle(learned.filter(q => q.id !== pid)).concat(shuffle(DATA.passages.filter(q => q.id !== pid && !learned.includes(q))));
  const which = Array.from({length: 4}, () => {
    const p = pickOne(learned), cs = chunks(p), good = cs.filter(c => c.split(' ').length >= 4), line = pickOne(good.length ? good : cs);
    return {pid: p.id, line, options: shuffle([p.id, ...others(p.id).slice(0, 2).map(q => q.id)])};
  });
  const spItems = shuffle(learned.flatMap(p => p.cloze.map(c => [p, c]))).slice(0, 3).map(([p, c]) => spotItem(p, c));
  const lp = pickOne(learned);
  const carry = shuffle(learned.flatMap(p => p.carry.map(c => ({...c, pid: p.id})))).slice(0, 3);
  s = fresh({kind: 'mix', pid: null, n: 0, steps: ['which', 'spot', 'letters', 'carry'], which, spItems, ltPid: lp.id, ltChunks: windowOf(chunks(lp), 4), mixCarry: carry});
  view = 'session'; save(); render();
}
function header() {
  const key = s.steps[s.stage], x = STEP[key];
  const where = s.kind === 'mix' ? 'Mixed review · ' : s.kind === 'sample' ? `Practice · ${esc(P[s.pid].title)} · ` : '';
  return `${steps(s.stage, s.steps.length)}<div class="top"><div><div class="stage-sub">${where}Step ${s.stage + 1} of ${s.steps.length} · ${x.sub}</div><div class="stage-name">${x.n}</div></div></div>`;
}
function foot(lbl, canNext = true, action = 'next') {
  return `<div class="foot"><span></span>` + (canNext ? `<button class="btn" data-a="${action}">${lbl || 'Next'}</button>` : '') + '</div>';
}
function lastStep() { return s.stage === s.steps.length - 1; }
function sessionView() {
  const p = s.pid ? P[s.pid] : null, k = s.steps[s.stage];
  let b = '';
  if (k === 'settle') b = `<p class="hint">Hold the phone in one hand. Let your shoulders drop.</p><div class="breath" aria-hidden="true">breathe</div><p class="settle">${esc(p.settle)}</p>` + foot();
  if (k === 'read') b = `<p class="hint">Read it once, slowly. Aloud if you can.</p>${textHTML(p)}` + foot();
  if (k === 'learn') {
    const note = p.notes[s.card], care = note.kind === 'care';
    b = `<div class="card${care ? ' care' : ''}">${care ? '<p class="tag">Reading with care</p>' : ''}<p class="ph">${esc(note.phrase)}</p><p>${esc(note.text)}</p>${note.sources && note.sources.length ? `<p class="src">${note.sources.map(esc).join(' · ')}</p>` : ''}</div>
      <div class="dots">${p.notes.map((_, i) => `<i class="${i === s.card ? 'on' : ''}"></i>`).join('')}</div>
      <div class="foot"><button class="ghost" data-a="prev" ${s.card ? '' : 'disabled'}>Back</button><button class="btn" data-a="${s.card < p.notes.length - 1 ? 'card' : 'next'}">${s.card < p.notes.length - 1 ? 'Next phrase' : 'Continue'}</button></div>`;
  }
  if (k === 'check') {
    const c = p.check[s.ck], answered = s.ckPick !== null;
    b = `<p class="hint">${s.ck + 1} of ${p.check.length}</p><p class="q">${esc(c.q)}</p>` +
      c.options.map((o, i) => `<button class="chip opt${!answered ? '' : i === c.answer ? ' good' : i === s.ckPick ? ' bad' : ''}" data-ck="${i}" ${answered ? 'disabled' : ''}>${esc(o)}</button>`).join('') +
      (answered ? `<p class="explain">${esc(c.explain)}</p>` : '') + foot(s.ck < p.check.length - 1 ? 'Next question' : 'Continue', answered, 'cknext');
  }
  if (k === 'blanks') {
    const mode = Math.min(s.n, 2);
    if (s.cl < p.cloze.length) {
      const c = p.cloze[s.cl], parts = c.text.split('___');
      const blank = `<span class="blank">${mode === 2 ? esc(c.answer[0]) + '…' : '&nbsp;'}</span>`;
      b = `<p class="hint">${s.cl + 1} of ${p.cloze.length} · ${BLANKS_MODE[mode]}</p><p class="cloze">${esc(parts[0])}${blank}${esc(parts[1])}</p>` +
        (mode < 2
          ? `<div class="chips">${s.opts[s.cl].map(w => `<button class="chip" data-w="${esc(w)}">${esc(w)}</button>`).join('')}</div>`
          : `<form class="type" id="typeform" autocomplete="off"><input id="cloze-in" aria-label="Missing word" autocapitalize="off" spellcheck="false" enterkeyhint="done"><button class="btn" type="submit">Check</button></form>` +
            (s.clTries ? `<p class="explain">Not quite. <button class="link" data-a="reveal">Show me</button></p>` : '')) + foot('Skip');
    } else b = `<p class="q">All ${p.cloze.length} words recalled.</p><p class="score">${s.clOk} of ${p.cloze.length} on the first try</p>` + foot();
  }
  if (k === 'spot') {
    const it = s.spItems[s.sp], words = it.line.split(/\s+/);
    b = `<p class="hint">${s.sp + 1} of ${s.spItems.length} · Tap the word that doesn’t belong</p>` +
      (s.kind === 'mix' ? `<p class="score">From ${esc(P[it.pid].title)}</p>` : '') +
      `<div class="wordchips">${words.map((w, i) => {
        const hit = s.spDone && clean(w) === clean(it.wrong);
        return `<button class="chip word${hit ? ' bad' : ''}" data-sw="${i}" ${s.spDone ? 'disabled' : ''}>${esc(w)}</button>`;
      }).join('')}</div>` +
      (s.spDone ? `<p class="explain">“${esc(it.wrong)}” should be <b>“${esc(it.right)}.”</b></p>` + foot(s.sp < s.spItems.length - 1 ? 'Next line' : 'Continue', true, 'sp-next')
                : (s.spTries ? `<p class="explain">Not that one. <button class="link" data-a="sp-show">Show me</button></p>` : '') + foot('Skip', true, 'sp-show'));
  }
  if (k === 'letters') {
    const chunk = s.ltChunks[s.lt], src = s.kind === 'mix' ? P[s.ltPid] : p;
    b = `<p class="hint">${s.lt + 1} of ${s.ltChunks.length} · Say the line from its first letters, then check yourself</p>` +
      (s.kind === 'mix' ? `<p class="score">${esc(src.title)}, ${esc(src.ref)}</p>` : '') +
      `<div class="revealed">${s.ltChunks.slice(0, s.lt).map(c => `<p>${esc(c)}</p>`).join('')}</div>` +
      `<p class="initials" aria-label="First letters">${esc(initials(chunk))}</p>` +
      (s.ltShown ? `<p class="cloze">${esc(chunk)}</p><div class="foot"><button class="ghost" data-a="lt-not">Not yet</button><button class="btn" data-a="lt-got">Got it</button></div>`
                 : foot('Show the line', true, 'lt-show'));
  }
  if (k === 'order') {
    const left = s.shuffled.filter(i => !s.ord.includes(i));
    b = `<p class="hint">Tap the phrases in order.</p><div class="built">${s.ord.map(i => `<span>${esc(p.order.phrases[i])}</span>`).join('') || '<span class="score">Begin with the opening words…</span>'}</div>
      <div class="chips">${left.map(i => `<button class="chip" data-o="${i}">${esc(p.order.phrases[i])}</button>`).join('')}</div>` + foot(left.length ? 'Skip' : 'Next');
  }
  if (k === 'match') {
    const m = s.mt, complete = m.done.length === m.pairs.length;
    b = `<p class="hint">${complete ? 'All matched.' : m.sel === null ? 'Tap a line, then its ending.' : 'Now tap its ending.'}</p>
      <div class="match">${m.pairs.map((x, i) => {
        const done = m.done.includes(i);
        return `<button class="chip opt${done ? ' good' : m.sel === i ? ' sel' : ''}" data-ma="${i}" ${done ? 'disabled' : ''}>${esc(x.a)}${done ? `<span class="ending">${esc(x.b)}</span>` : ''}</button>`;
      }).join('')}</div>
      ${complete ? '' : `<p class="hint" style="margin-top:12px">Endings</p><div class="chips">${m.right.filter(i => !m.done.includes(i)).map(i => `<button class="chip" data-mb="${i}">${esc(m.pairs[i].b)}</button>`).join('')}</div>`}` +
      foot(complete ? 'Next' : 'Skip');
  }
  if (k === 'which') {
    const it = s.which[s.wi], answered = s.whPick !== null;
    b = `<p class="hint">${s.wi + 1} of ${s.which.length} · Which passage is this line from?</p><p class="cloze">${esc(it.line)}</p>` +
      it.options.map((pid, i) => `<button class="chip opt${!answered ? '' : pid === it.pid ? ' good' : i === s.whPick ? ' bad' : ''}" data-wh="${i}" ${answered ? 'disabled' : ''}>${esc(P[pid].title)}<span class="ending">${esc(P[pid].ref)}</span></button>`).join('') +
      foot(s.wi < s.which.length - 1 ? 'Next line' : 'Continue', answered, 'wh-next');
  }
  if (k === 'carry') {
    const options = s.kind === 'mix' ? s.mixCarry : p.carry;
    b = `<p class="hint">Which line will you carry into the rest of today?</p>` +
      options.map((c, i) => `<button class="chip opt${s.pick === i ? ' sel' : ''}" data-pick="${i}">${esc(c.line)}${s.kind === 'mix' ? `<span class="ending">${esc(P[c.pid].title)}</span>` : ''}</button>`).join('') +
      (s.pick >= 0 ? `<p class="settle" style="margin-top:8px">${esc(options[s.pick].question)}</p>` : '') + foot('Finish', s.pick >= 0, 'finish');
  }
  return header() + `<div class="body" data-step="${k}">${b}</div>`;
}
function resultsOf(x) {
  const out = [];
  x.steps.forEach(k => {
    if (k === 'check') out.push(`${x.ckOk} of ${P[x.pid].check.length} questions right`);
    if (k === 'blanks') out.push(`${x.clOk} of ${P[x.pid].cloze.length} words on the first try`);
    if (k === 'spot') out.push(`${x.spOk} of ${x.spItems.length} changes spotted on the first try`);
    if (k === 'letters') out.push(`${x.ltOk} of ${x.ltChunks.length} lines from first letters`);
    if (k === 'order') out.push(x.ordMiss ? `${plural(x.ordMiss, 'ordering slip')}` : 'Order perfect');
    if (k === 'match') out.push(!x.mt.miss ? 'Every half matched' : x.mt.miss === 1 ? '1 mismatch' : `${x.mt.miss} mismatches`);
    if (k === 'which') out.push(`${x.whOk} of ${x.which.length} passages named`);
  });
  return out;
}
function doneView() {
  const r = store.lastResult;
  const p = r.pid ? P[r.pid] : null, nd = r.kind === 'passage' ? nextDue(r.pid) : null;
  const top = r.kind === 'passage' ? `${label(r.n)} complete` : r.kind === 'mix' ? 'Mixed review complete' : 'Practice complete';
  const feel = r.feel
    ? `<p class="hint">Thanks. You said: <b>${esc(r.feel)}</b>.</p>` + (r.noted ? '<p class="hint">Note saved.</p>'
      : `<form class="note" id="noteform"><label for="fb-note" class="hint">Anything else? (optional)</label><textarea id="fb-note" rows="3"></textarea><button class="ghost" type="submit">Save note</button></form>`)
    : `<p class="hint">How did today feel?</p><div class="chips feel">${FEELINGS.map(f => `<button class="chip" data-feel="${esc(f)}">${esc(f)}</button>`).join('')}</div>`;
  return `${steps(r.total, r.total)}<div class="top"><div><div class="stage-sub">${top}</div><div class="stage-name">${esc(r.title)}</div></div></div>
  <div class="body done"><ul class="results">${r.results.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
  ${r.line ? `<div class="takeaway">“${esc(r.line)}”</div><p class="hint">Your line for today.${nd ? ` Next session with this passage ${when(nd)}.` : ''}</p>` : ''}
  ${nd ? `<form class="remind" id="remindform"><label for="remind-at" class="hint">${r.reminded ? 'Open the calendar file to add the reminder.' : `Add a reminder for ${esc(longDay(nd))}:`}</label>
    <div class="type"><input type="time" id="remind-at" value="${esc(store.remindAt || '08:00')}" required><button class="ghost" type="submit">${r.reminded ? 'Make it again' : 'Add to my calendar'}</button></div></form>` : ''}
  <div class="feedback">${feel}</div>
  <div class="foot" style="justify-content:center"><button class="btn" data-a="home">Done</button></div></div>`;
}

function render() {
  const app = $('#app');
  if (!DATA) return;
  if (view === 'session' && !s) view = 'home';
  app.innerHTML = view === 'session' ? sessionView() : view === 'done' ? doneView() : view === 'about' ? aboutView() : homeView();
  const inp = $('#cloze-in');
  if (inp) inp.focus({preventScroll: true});
}
function advance() {
  if (lastStep() && s.kind !== 'passage' && s.steps.at(-1) !== 'carry') { finish(); return; }
  s.stage++; s.card = 0; save(); render(); window.scrollTo(0, 0);
}
function finish() {
  const t = today();
  const r = {kind: s.kind, pid: s.pid, n: s.n, title: sessionTitle(s), session: s.kind === 'passage' ? label(s.n) : s.kind === 'mix' ? 'Mixed review' : 'Practice',
             steps: s.steps.map(k => STEP[k].n), total: s.steps.length, results: resultsOf(s)};
  if (s.kind === 'passage') {
    const pr = store.progress[s.pid] || {done: []};
    if (pr.done[pr.done.length - 1] !== t) pr.done.push(t);
    store.progress[s.pid] = pr;
    store.sinceMix = (store.sinceMix || 0) + 1;
  }
  if (s.kind === 'mix') store.sinceMix = 0;
  if (s.steps.includes('carry')) {
    const c = s.kind === 'mix' ? s.mixCarry[s.pick] : P[s.pid].carry[s.pick];
    store.today = {date: t, pid: c.pid || s.pid, line: c.line, question: c.question};
    r.line = c.line;
  }
  store.lastResult = r;
  s = null; view = 'done'; save(); render(); window.scrollTo(0, 0);
}
function shake(el) { el.classList.remove('bad'); void el.offsetWidth; el.classList.add('bad'); }
function nextSpot() { s.sp++; s.spDone = false; s.spTries = 0; if (s.sp >= s.spItems.length) advance(); else { save(); render(); } }
function nextLetters(got) { if (got) s.ltOk++; s.lt++; s.ltShown = false; if (s.lt >= s.ltChunks.length) advance(); else { save(); render(); } }
async function shareFeedback() {
  const text = feedbackText();
  try {
    if (navigator.share) { await navigator.share({title: 'BibleLearn feedback', text}); shareMsg = 'Shared.'; }
    else { await navigator.clipboard.writeText(text); shareMsg = 'Copied. Paste it into an email or message.'; }
  } catch (e) {
    shareMsg = e && e.name === 'AbortError' ? '' : 'Couldn’t share from here. Open “Show what will be shared” and copy the text.';
  }
  render();
}

// A reminder for the next session with a passage: a calendar file made on the device and handed to the
// phone's calendar. Nothing is sent anywhere. The chosen time is remembered for next time.
function longDay(day) { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, {weekday: 'long', month: 'long', day: 'numeric'}); }
const icsText = t => String(t).replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
// Calendar lines longer than 75 bytes continue on the next line after a space.
function icsFold(line) {
  const enc = new TextEncoder();
  let out = '', cur = '', n = 0;
  for (const ch of line) { const b = enc.encode(ch).length; if (n + b > 74) { out += cur + '\r\n '; cur = ''; n = 1; } cur += ch; n += b; }
  return out + cur;
}
function calendarFile(p, day, time) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const title = `BibleLearn: ${p.title}`;
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BibleLearn//Session reminder//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${p.id}-${day}@biblelearn.pro`, `DTSTAMP:${stamp}`,
    // A floating local time: the reminder comes at that time wherever the phone is.
    `DTSTART:${day.replace(/-/g, '')}T${time.replace(':', '')}00`, 'DURATION:PT10M',
    `SUMMARY:${icsText(title)}`, `DESCRIPTION:${icsText(`About seven minutes with ${p.ref}. Open BibleLearn from your home screen.`)}`,
    'URL:https://biblelearn.pro/',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(title)}`, 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].map(icsFold).join('\r\n') + '\r\n';
}
function addReminder(time) {
  const r = store.lastResult, p = r && P[r.pid], day = p && nextDue(p.id);
  if (!day) return;
  if (!/^\d{2}:\d{2}$/.test(time)) time = '08:00';
  store.remindAt = time;
  const url = URL.createObjectURL(new Blob([calendarFile(p, day, time)], {type: 'text/calendar;charset=utf-8'}));
  const a = document.createElement('a');
  a.href = url; a.download = `biblelearn-${p.id}-${day}.ics`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  r.reminded = true; save(); render();
}

document.addEventListener('click', e => {
  const t = e.target.closest('button');
  if (!t || !DATA) return;
  const a = t.dataset.a;
  if (a === 'start') { begin(t.dataset.p); return; }
  if (a === 'sample') { beginSample(t.dataset.x); return; }
  if (a === 'mix') { beginMix(); return; }
  if (a === 'resume') { view = 'session'; render(); return; }
  if (a === 'home') { view = 'home'; confirmReset = false; shareMsg = ''; render(); return; }
  if (a === 'about') { view = 'about'; render(); return; }
  if (a === 'reset') { confirmReset = true; render(); return; }
  if (a === 'reset-no') { confirmReset = false; render(); return; }
  if (a === 'reset-yes') { store = {progress: {}, feedback: store.feedback || []}; s = null; confirmReset = false; save(); view = 'home'; render(); return; }
  if (a === 'share-fb') { shareFeedback(); return; }
  if (a === 'install' && installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; render(); }); return; }
  if (t.dataset.feel !== undefined && view === 'done') {
    const r = store.lastResult;
    store.feedback = store.feedback || [];
    store.feedback.push({date: today(), title: r.title, session: r.session, steps: r.steps, feel: t.dataset.feel});
    r.feel = t.dataset.feel; r.fbIndex = store.feedback.length - 1; save(); render(); return;
  }
  if (!s) return;
  const p = s.pid ? P[s.pid] : null, k = s.steps[s.stage];
  if (a === 'next') {
    if (k === 'blanks' && s.cl < p.cloze.length) { s.cl++; s.clTries = 0; save(); render(); return; }
    if (k === 'order' && s.ord.length < p.order.phrases.length) { s.ordMiss += p.order.phrases.length - s.ord.length; s.ord = p.order.phrases.map((_, i) => i); save(); render(); return; }
    if (k === 'match' && s.mt.done.length < s.mt.pairs.length) { s.mt.miss += s.mt.pairs.length - s.mt.done.length; s.mt.done = s.mt.pairs.map((_, i) => i); s.mt.sel = null; save(); render(); return; }
    advance(); return;
  }
  if (a === 'card') { s.card++; save(); render(); return; }
  if (a === 'prev') { s.card = Math.max(0, s.card - 1); render(); return; }
  if (a === 'cknext') { if (s.ck < p.check.length - 1) { s.ck++; s.ckPick = null; save(); render(); } else advance(); return; }
  if (a === 'finish') { finish(); return; }
  if (a === 'reveal') { const c = p.cloze[s.cl]; const inp = $('#cloze-in'); if (inp) { inp.value = c.answer; inp.disabled = true; } setTimeout(() => { s.cl++; s.clTries = 0; save(); render(); }, 900); return; }
  if (a === 'sp-show') { s.spDone = true; save(); render(); return; }
  if (a === 'sp-next') { nextSpot(); return; }
  if (a === 'lt-show') { s.ltShown = true; save(); render(); return; }
  if (a === 'lt-got' || a === 'lt-not') { nextLetters(a === 'lt-got'); return; }
  if (a === 'wh-next') { s.wi++; s.whPick = null; if (s.wi >= s.which.length) advance(); else { save(); render(); } return; }
  if (t.dataset.ck !== undefined) { s.ckPick = +t.dataset.ck; if (s.ckPick === p.check[s.ck].answer) s.ckOk++; save(); render(); return; }
  if (t.dataset.w !== undefined) {
    const c = p.cloze[s.cl];
    if (t.dataset.w === c.answer) { t.classList.add('good'); if (!s.clTries) s.clOk++; setTimeout(() => { s.cl++; s.clTries = 0; save(); render(); }, 500); }
    else { s.clTries++; save(); shake(t); }
    return;
  }
  if (t.dataset.sw !== undefined) {
    const it = s.spItems[s.sp];
    if (clean(t.textContent) === clean(it.wrong)) { if (!s.spTries) s.spOk++; s.spDone = true; save(); render(); }
    else { const i = t.dataset.sw; s.spTries++; save(); render(); const again = $(`[data-sw="${i}"]`); if (again) shake(again); }
    return;
  }
  if (t.dataset.o !== undefined) {
    const i = +t.dataset.o;
    if (i === s.ord.length) { s.ord.push(i); save(); render(); } else { s.ordMiss++; save(); shake(t); }
    return;
  }
  if (t.dataset.ma !== undefined) { s.mt.sel = +t.dataset.ma; save(); render(); return; }
  if (t.dataset.mb !== undefined) {
    const i = +t.dataset.mb;
    if (s.mt.sel === null) { shake(t); return; }
    if (i === s.mt.sel) { s.mt.done.push(i); s.mt.sel = null; save(); render(); } else { s.mt.miss++; save(); shake(t); }
    return;
  }
  if (t.dataset.wh !== undefined) { const it = s.which[s.wi]; s.whPick = +t.dataset.wh; if (it.options[s.whPick] === it.pid) s.whOk++; save(); render(); return; }
  if (t.dataset.pick !== undefined) { s.pick = +t.dataset.pick; save(); render(); }
});
document.addEventListener('submit', e => {
  if (e.target.id === 'remindform') { e.preventDefault(); addReminder($('#remind-at').value); return; }
  if (e.target.id === 'noteform') {
    e.preventDefault();
    const r = store.lastResult, note = $('#fb-note').value.trim();
    if (note && store.feedback && store.feedback[r.fbIndex]) store.feedback[r.fbIndex].note = note;
    r.noted = true; save(); render(); return;
  }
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
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (view === 'home') render(); });

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
fetch('passages.json').then(r => r.json()).then(d => {
  DATA = d; d.passages.forEach(p => { P[p.id] = p; });
  // A session saved by an older version of the app, from another day, or for a passage no longer offered starts over.
  if (s && (!Array.isArray(s.steps) || s.date !== today() || (s.pid && !P[s.pid]))) s = null;
  render();
}).catch(() => { $('#app').innerHTML = '<p class="loading">Couldn’t load the passages. Check your connection and reopen the app.</p>'; });
})();
