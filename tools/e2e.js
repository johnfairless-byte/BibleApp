// End-to-end walk of every step of every passage, the review schedule, the newer exercises,
// mixed review, tester practice, and feedback. Run: node tools/e2e.js (serves app/ on :8765)
const {chromium} = require('playwright');
const {spawn} = require('child_process');
const fs = require('fs'), path = require('path');
// APP_DIR lets the test run against a preview copy (for example, with draft passages included).
const APP = process.env.APP_DIR || path.resolve(__dirname, '../app');
const data = JSON.parse(fs.readFileSync(APP + '/passages.json'));
const byId = Object.fromEntries(data.passages.map(p => [p.id, p]));
const srv = spawn('python3', ['-m', 'http.server', '8765', '--bind', '127.0.0.1'], {cwd: APP, stdio: 'ignore'});
const BASE = 'http://127.0.0.1:8765/';
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('  FAIL', m); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clean = w => w.toLowerCase().replace(/[^a-z0-9]/g, '');

// The rotation rules, taken from the app itself so the test checks the app follows them.
const src = fs.readFileSync(APP + '/app.js', 'utf8');
const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
const rules = new Function(cut('const shuffle', 'const plural') + cut('// Lines without', '// Dates are') +
  cut('// ---------- Exercise material', '// Where the learner') + 'return {pairsOf, recallStep, orderStep};')();
const plan = (p, n) => ['settle', 'read', 'learn', 'check', rules.recallStep(p, n), rules.orderStep(p, n), 'carry'];

// No clock anywhere: no m:ss readout (scripture references like "Matthew 5:1–2" excepted).
async function noClock(page, where) {
  const text = (await page.locator('#app').innerText()).replace(/[A-Za-z]+\.? \d+:\d+/g, '');
  ok(!/\b\d{1,2}:\d{2}\b/.test(text), `${where}: no time readout`);
}
const state = page => page.evaluate(() => JSON.parse(localStorage.getItem('sevenminutes.v1')).active);

// Drives the open session to its finish screen, answering from the passage data and the session state.
async function drive(page, opts = {}) {
  const seen = [];
  const has = async sel => (await page.locator(sel).count()) > 0;
  for (let guard = 0; guard < 400; guard++) {
    if (await has('.body.done')) break;
    const step = await page.locator('.body').getAttribute('data-step');
    if (seen.at(-1) !== step) {
      seen.push(step);
      await noClock(page, step);
      ok(await page.locator('.steps li.now').count() === 1, `${step}: step bar marks the current step`);
      if (opts.width) { const sw = await page.evaluate(() => document.documentElement.scrollWidth); ok(sw <= opts.width, `${step}: no sideways scroll at ${opts.width}px (${sw})`); }
    }
    const s = await state(page), p = s.pid ? byId[s.pid] : null;
    switch (step) {
      case 'settle': case 'read': await page.locator('.foot .btn').click(); break;
      case 'learn': await page.locator((await has('[data-a=card]')) ? '[data-a=card]' : '[data-a=next]').click(); break;
      case 'check':
        if (s.ckPick !== null) await page.click('[data-a=cknext]');
        else { await page.click(`[data-ck="${p.check[s.ck].answer}"]`); ok(await has('.explain'), 'check: explanation shown'); }
        break;
      case 'blanks':
        if (s.cl >= p.cloze.length) { await page.click('[data-a=next]'); break; }
        if (await has('#cloze-in')) {
          if (opts.missFirst && s.cl === 0 && !s.clTries) {
            await page.fill('#cloze-in', 'wrongword'); await page.press('#cloze-in', 'Enter'); await sleep(80);
            ok(await has('[data-a=reveal]'), 'blanks: show-me offered after a typed miss'); break;
          }
          await page.fill('#cloze-in', p.cloze[s.cl].answer.toUpperCase()); await page.press('#cloze-in', 'Enter'); await sleep(480);
        } else {
          if (opts.choices) ok(await page.locator('[data-w]').count() === opts.choices, `blanks: ${opts.choices} choices`);
          await page.click(`[data-w="${p.cloze[s.cl].answer}"]`); await sleep(580);
        }
        break;
      case 'spot': {
        if (s.spDone) { await page.click('[data-a=sp-next]'); break; }
        const it = s.spItems[s.sp], words = await page.locator('[data-sw]').allTextContents();
        const i = words.findIndex(w => clean(w) === clean(it.wrong));
        ok(i >= 0, `spot: the changed word "${it.wrong}" is on screen`);
        if (opts.missFirst && s.sp === 0 && !s.spTries) {
          const j = words.findIndex(w => clean(w) !== clean(it.wrong));
          await page.click(`[data-sw="${j}"]`);
          ok(await has('[data-a=sp-show]'), 'spot: show-me offered after a miss'); break;
        }
        await page.click(`[data-sw="${i}"]`);
        ok((await page.locator('.explain').innerText()).includes(it.right), 'spot: the correction names the right word');
        break;
      }
      case 'letters':
        if (await has('[data-a=lt-show]')) {
          const shown = await page.locator('.initials').innerText(), line = s.ltChunks[s.lt];
          ok(shown.split(' ').length === line.split(/\s+/).length, `letters: one letter per word for "${line}"`);
          await page.click('[data-a=lt-show]');
        } else await page.click('[data-a=lt-got]');
        break;
      case 'order': {
        if (s.ord.length === p.order.phrases.length) await page.click('[data-a=next]');
        else await page.click(`[data-o="${s.ord.length}"]`);
        break;
      }
      case 'match': {
        const m = s.mt;
        if (m.done.length === m.pairs.length) { await page.click('[data-a=next]'); break; }
        const i = m.pairs.findIndex((_, k) => !m.done.includes(k));
        await page.click(`[data-ma="${i}"]`);
        if (opts.missFirst && !m.miss && m.done.length === 0) {
          const wrong = m.pairs.findIndex((_, k) => k !== i);
          await page.click(`[data-mb="${wrong}"]`);
          const after = await state(page); ok(after.mt.miss === 1 && after.mt.done.length === 0, 'match: a wrong ending is counted, not accepted'); break;
        }
        await page.click(`[data-mb="${i}"]`);
        break;
      }
      case 'which': {
        const it = s.which[s.wi];
        if (s.whPick !== null) await page.click('[data-a=wh-next]');
        else await page.click(`[data-wh="${it.options.indexOf(it.pid)}"]`);
        break;
      }
      case 'carry':
        if (s.pick < 0) await page.click('[data-pick="0"]'); else await page.click('[data-a=finish]');
        break;
      default: throw new Error('unknown step ' + step);
    }
  }
  return {seen, results: await page.locator('.results').innerText()};
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  await sleep(600);
  const b = await chromium.launch();
  const ctx = await b.newContext({viewport: {width: 375, height: 812}});
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], {origin: BASE});
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  // 0. A session saved by an older version of the app is set aside, not crashed on.
  await page.goto(BASE + '?today=2026-12-01');
  await page.evaluate(() => localStorage.setItem('sevenminutes.v1', JSON.stringify({progress: {}, active: {pid: 'psalm-23', n: 0, date: '2026-12-01', stage: 2}})));
  await page.reload(); await page.waitForSelector('.track li');
  ok(await page.locator('[data-a=resume]').count() === 0, 'old saved session is set aside');
  await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('.track li');

  // 1. Every passage, first reading: the steps follow the rotation, and every answer lands.
  for (const p of data.passages) {
    await page.locator(`.track [data-p="${p.id}"]`).click();
    const r = await drive(page);
    ok(same(r.seen, plan(p, 0)), `${p.id}: steps ${r.seen.join(',')} vs ${plan(p, 0).join(',')}`);
    ok(!/\b[0-4] of 5\b/.test(r.results) && r.results.includes('2 of 2 questions') && !/slip|mismatch/.test(r.results), `${p.id}: results ${r.results.replace(/\n/g, '; ')}`);
    console.log(`ok  ${p.id.padEnd(24)} ${r.seen.slice(4, 6).join(' + ').padEnd(16)} ${r.results.replace(/\n/g, ' · ')}`);
    if (p === data.passages[0]) {
      await page.click('[data-feel="Fresh"]');
      await page.fill('#fb-note', 'Loved the breathing step.');
      await page.click('#noteform button');
      ok(await page.locator('.feedback').innerText().then(t => t.includes('Note saved')), 'feedback: note saved');
      // A calendar reminder for the next session, made on the device: day 1 is Dec 1, so day 3 is Dec 3.
      ok((await page.locator('#remindform').innerText()).includes('December 3'), 'reminder offered for the day 3 date');
      await page.fill('#remind-at', '07:30');
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#remindform button')]);
      const ics = fs.readFileSync(await dl.path(), 'utf8');
      ok(dl.suggestedFilename() === `biblelearn-${p.id}-2026-12-03.ics`, 'reminder file name: ' + dl.suggestedFilename());
      ok(ics.includes('DTSTART:20261203T073000\r\n') && ics.includes(`SUMMARY:BibleLearn: ${p.title.replace(/,/g, '\\,')}\r\n`) && ics.includes('BEGIN:VALARM'), 'reminder file: date, time, title, and alert');
      ok(ics.split('\r\n').every(l => Buffer.byteLength(l) <= 75), 'reminder file: lines folded to 75 bytes');
      ok((await page.locator('#remindform').innerText()).includes('Open the calendar file'), 'reminder: tells how to finish');
      ok(await page.evaluate(() => JSON.parse(localStorage.getItem('sevenminutes.v1')).remindAt) === '07:30', 'reminder time remembered');
    }
    if (p === data.passages[1]) {
      ok(await page.inputValue('#remind-at') === '07:30', 'next reminder starts at the remembered time');
    }
    await page.locator('[data-a=home]').click();
  }
  ok((await page.locator('.kicker').first().textContent()).includes('Done for today'), 'home shows done for today');
  ok(!(await page.locator('.today').textContent()).includes('Another session'), 'no extra session when nothing is due');

  // 2. Mixed review: offered once two passages are started, suggested after six sessions.
  ok(await page.locator('.mixcard.suggested').count() === 1, 'mixed review suggested after many sessions');
  await page.click('.mixcard [data-a=mix]');
  const mix = await drive(page);
  ok(same(mix.seen, ['which', 'spot', 'letters', 'carry']), 'mixed review steps: ' + mix.seen.join(','));
  ok(mix.results.includes('4 of 4 passages named') && mix.results.includes('3 of 3 changes'), 'mixed review results: ' + mix.results.replace(/\n/g, '; '));
  console.log('ok  mixed review             ' + mix.results.replace(/\n/g, ' · '));
  await page.click('[data-feel="Same as last week"]');
  await page.locator('[data-a=home]').click();
  ok(await page.locator('.mixcard').count() === 1 && await page.locator('.mixcard.suggested').count() === 0, 'mixed review no longer suggested right after one');

  // 3. Review schedule: each return uses a different exercise.
  const p1 = data.passages[0];
  await page.goto(BASE + '?today=2026-12-02');
  ok((await page.locator('.today').textContent()).includes('Nothing due today'), 'day 2: nothing due');
  await page.goto(BASE + '?today=2026-12-03');
  ok((await page.locator('.kicker').first().textContent()).includes('Day 3 review'), 'day 3: review due');
  await page.locator('.today [data-a=start]').click();
  const r3 = await drive(page, {missFirst: true});
  ok(same(r3.seen, plan(p1, 1)), 'day 3 steps: ' + r3.seen.join(','));
  ok(/\b4 of 5 changes spotted\b/.test(r3.results) || /\b4 of 5 words\b/.test(r3.results), 'day 3: a miss is not counted as first try: ' + r3.results.replace(/\n/g, '; '));
  ok(/mismatch/.test(r3.results) || !r3.seen.includes('match'), 'day 3: a wrong match is counted');
  console.log('ok  day 3 review             ' + r3.seen.slice(4, 6).join(' + ') + '  ' + r3.results.replace(/\n/g, ' · '));
  await page.locator('[data-a=home]').click();
  await page.goto(BASE + '?today=2026-12-07');
  ok((await page.locator(`.track [data-p="${p1.id}"] .status`).textContent()) === 'Due today', 'day 7: review due');
  await page.locator(`.track [data-p="${p1.id}"]`).click();
  const r7 = await drive(page);
  ok(same(r7.seen, plan(p1, 2)) && r7.seen.includes('letters'), 'day 7 uses first letters: ' + r7.seen.join(','));
  console.log('ok  day 7 review             ' + r7.seen.slice(4, 6).join(' + ') + '  ' + r7.results.replace(/\n/g, ' · '));
  await page.locator('[data-a=home]').click();
  ok((await page.locator(`.track [data-p="${p1.id}"] .status`).textContent()) === 'Learned', 'after 3 sessions: learned');
  await page.goto(BASE + '?today=2026-12-28');
  ok((await page.locator(`.track [data-p="${p1.id}"] .status`).textContent()) === 'Refresh due', 'three weeks later: refresher due');
  await page.locator(`.track [data-p="${p1.id}"]`).click();
  const r28 = await drive(page, {missFirst: true});
  ok(same(r28.seen, plan(p1, 3)), 'refresher steps: ' + r28.seen.join(','));
  ok(/\b4 of 5 words\b/.test(r28.results), 'refresher: typed recall, a miss is not first try: ' + r28.results.replace(/\n/g, '; '));
  console.log('ok  refresher                ' + r28.seen.slice(4, 6).join(' + ') + '  ' + r28.results.replace(/\n/g, ' · '));
  await page.locator('[data-a=home]').click();

  // 4. Tester practice from the About screen, at the narrowest phone width; progress is untouched.
  const before = await page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('sevenminutes.v1')).progress));
  await page.setViewportSize({width: 320, height: 700});
  for (const x of ['letters', 'spot', 'match']) {
    await page.click('[data-a=about]');
    await page.click(`[data-a=sample][data-x=${x}]`);
    const r = await drive(page, {width: 320});
    ok(same(r.seen, [x]), `practice ${x}: steps ${r.seen.join(',')}`);
    ok(await page.locator('#remindform').count() === 0, `practice ${x}: no reminder offered`);
    ok((await page.locator('.stage-sub').innerText()).includes('Practice complete'), `practice ${x}: finish screen`);
    console.log(`ok  practice ${x.padEnd(15)} ${r.results.replace(/\n/g, ' · ')}`);
    await page.click('[data-feel="Fine"]');
    await page.locator('[data-a=home]').click();
  }
  await page.click('[data-a=about]');
  await page.click('[data-a=mix]');
  await drive(page, {width: 320});
  await page.locator('[data-a=home]').click();
  const after = await page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('sevenminutes.v1')).progress));
  ok(before === after, 'practice and mixed review leave passage progress unchanged');
  await page.setViewportSize({width: 375, height: 812});

  // 5. Feedback: kept on the device, shown before sharing, shared on request.
  await page.click('[data-a=about]');
  const fbText = await page.locator('pre.fbtext').textContent();
  ok(/Felt: Fresh/.test(fbText) && fbText.includes('Loved the breathing step.') && /Felt: Same as last week/.test(fbText) && /Felt: Fine/.test(fbText), 'feedback text holds every answer and the note');
  ok((await page.locator('.about').innerText()).includes('five times'), 'feedback count shown');
  await page.click('[data-a=share-fb]'); await sleep(200);
  ok(await page.locator('#share-msg').count() === 1, 'share gives a result message: ' + (await page.locator('#share-msg').count() ? await page.locator('#share-msg').innerText() : 'none'));
  await page.click('[data-a=home]');

  // 6. Resume after reload, at the same step.
  await page.goto(BASE + '?today=2026-12-29');
  await page.locator(`.track [data-p="${data.passages[1].id}"]`).click();
  await page.locator('[data-a=next]').click();
  await page.reload();
  ok((await page.locator('[data-a=resume]').textContent()).includes('Pick up'), 'reload offers resume');
  await noClock(page, 'home with resume');
  await page.locator('[data-a=resume]').click();
  ok((await page.locator('.stage-name').textContent()) === 'Read', 'resumes at the same step');

  // 7. Installability: manifest, icons, service worker, offline start.
  const man = await (await page.request.get(BASE + 'manifest.webmanifest')).json();
  for (const ic of man.icons) ok((await page.request.get(BASE + ic.src)).ok(), 'icon ' + ic.src);
  const sw = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
  ok(sw, 'service worker active');
  await page.reload(); await sleep(300);
  await ctx.setOffline(true);
  await page.goto(BASE + '?today=2026-12-29');
  ok(await page.locator('.track li').count() === data.passages.length, 'starts offline with all passages');
  await ctx.setOffline(false);

  ok(errors.length === 0, 'console errors: ' + errors.join(' | '));
  await b.close(); srv.kill();
  console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); srv.kill(); process.exit(1); });
