// End-to-end walk of every stage of every passage. Run: node tools/e2e.js (serves app/ on :8765)
const {chromium} = require('playwright');
const {spawn} = require('child_process');
const fs = require('fs'), path = require('path');
// APP_DIR lets the test run against a preview copy (for example, with draft passages included).
const APP = process.env.APP_DIR || path.resolve(__dirname, '../app');
const data = JSON.parse(fs.readFileSync(APP + '/passages.json'));
const srv = spawn('python3', ['-m', 'http.server', '8765', '--bind', '127.0.0.1'], {cwd: APP, stdio: 'ignore'});
const BASE = 'http://127.0.0.1:8765/';
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('  FAIL', m); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// No clock anywhere: no m:ss readout, and the step bar marks the current step.
async function noClock(page, where) {
  // Scripture references like "Matthew 5:1–2" are not times; drop them before looking for m:ss.
  const text = (await page.locator('#app').innerText()).replace(/[A-Za-z]+\.? \d+:\d+/g, '');
  ok(!/\b\d{1,2}:\d{2}\b/.test(text), `${where}: no time readout`);
  ok(await page.locator('.dial').count() === 0, `${where}: no dial`);
}
async function stepIs(page, n, where) {
  ok(await page.locator('.steps li.done').count() === n - 1 && await page.locator('.steps li.now').count() === 1, `${where}: step bar shows step ${n}`);
}
async function walk(page, p, mode) {
  const click = sel => page.locator(sel).first().click();
  await stepIs(page, 1, p.id); await noClock(page, p.id + ' settle');
  await click('[data-a=next]');                       // settle
  ok(await page.locator('.scr').count() === 1, `${p.id}: read shows text`);
  await click('[data-a=next]');                       // read
  await stepIs(page, 3, p.id);
  for (let i = 0; i < p.notes.length - 1; i++) {
    ok((await page.locator('.card .ph').textContent()) === p.notes[i].phrase, `${p.id}: note ${i + 1}`);
    await click('[data-a=card]');
  }
  ok(await page.locator('.card.care').count() === (p.notes[5].kind === 'care' ? 1 : 0), `${p.id}: care card styled`);
  await click('[data-a=next]');                       // learn -> check
  for (const c of p.check) {
    await page.locator(`[data-ck="${c.answer}"]`).click();
    ok(await page.locator('.explain').count() === 1, `${p.id}: explanation shown`);
    await click('[data-a=cknext]');
  }
  for (const [i, c] of p.cloze.entries()) {
    if (mode === 'type') {
      if (i === 0) { await page.fill('#cloze-in', 'wrongword'); await page.press('#cloze-in', 'Enter'); await sleep(50);
        ok(await page.locator('[data-a=reveal]').count() === 1, `${p.id}: show-me offered after a miss`); }
      await page.fill('#cloze-in', c.answer.toUpperCase()); await page.press('#cloze-in', 'Enter');
    } else {
      const n = await page.locator('[data-w]').count();
      ok(n === (mode === 'five' ? 5 : 3), `${p.id}: cloze ${i + 1} has ${n} options in ${mode} mode`);
      await page.locator(`[data-w="${c.answer}"]`).click();
    }
    await sleep(mode === 'type' ? 480 : 580);
  }
  await click('[data-a=next]');                       // recall summary -> order
  for (let i = 0; i < p.order.phrases.length; i++) await page.locator(`[data-o="${i}"]`).click();
  await click('[data-a=next]');
  await page.locator('[data-pick="0"]').click();
  await click('[data-a=finish]');
  const big = await page.locator('.big').textContent();
  const score = await page.locator('.done .score').textContent();
  return {big, score};
}

(async () => {
  await sleep(600);
  const b = await chromium.launch();
  const ctx = await b.newContext({viewport: {width: 375, height: 812}});
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  // 1. Every passage, first reading.
  await page.goto(BASE + '?today=2026-12-01');
  for (const p of data.passages) {
    await page.locator(`.track [data-p="${p.id}"]`).click();
    const r = await walk(page, p, 'three');
    ok(r.big === '5/5' && r.score.includes('2/2') && r.score.includes('order perfect'), `${p.id}: result ${r.big} ${r.score}`);
    console.log(`ok  ${p.id.padEnd(18)} ${r.big}  ${r.score}`);
    await page.locator('[data-a=home]').click();
  }
  ok((await page.locator('.kicker').first().textContent()).includes('Done for today'), 'home shows done for today');
  ok(!(await page.locator('.today').textContent()).includes('Another session'), 'no extra session when nothing is due');

  // 2. Review schedule: day 3 uses five choices, day 7 uses typing.
  await page.goto(BASE + '?today=2026-12-02');
  ok((await page.locator('.today').textContent()).includes('Nothing due today'), 'day 2: nothing due');
  await page.goto(BASE + '?today=2026-12-03');
  ok((await page.locator('.kicker').first().textContent()).includes('Day 3 review'), 'day 3: review due');
  const p1 = data.passages[0];
  await page.locator('.today [data-a=start]').click();
  console.log('ok  day 3 review     ', Object.values(await walk(page, p1, 'five')).join('  '));
  await page.locator('[data-a=home]').click();
  await page.goto(BASE + '?today=2026-12-07');
  ok((await page.locator(`.track [data-p="${p1.id}"] .status`).textContent()) === 'Due today', 'day 7: review due');
  ok((await page.locator('.kicker').first().textContent()).includes('Day 3 review'), 'day 7: most overdue review offered first');
  await page.locator(`.track [data-p="${p1.id}"]`).click();
  const r7 = await walk(page, p1, 'type');
  ok(r7.big === '4/5', `day 7: a miss is not counted as first try (${r7.big})`);
  console.log('ok  day 7 typed       ', r7.big, r7.score);
  await page.locator('[data-a=home]').click();
  ok((await page.locator(`.track [data-p="${p1.id}"] .status`).textContent()) === 'Learned', 'after 3 sessions: learned');

  // 3. Pause on leaving, resume after reload.
  await page.goto(BASE + '?today=2026-12-08');
  await page.locator('.today [data-a=start]').click();
  await page.locator('[data-a=next]').click();
  await sleep(2200);
  await page.reload();
  ok((await page.locator('[data-a=resume]').textContent()).includes('Pick up'), 'reload offers resume');
  await noClock(page, 'home with resume');
  await page.locator('[data-a=resume]').click();
  ok((await page.locator('.stage-name').textContent()) === 'Read', 'resumes at the same step');

  // 4. Layout at the narrowest phone width.
  for (const w of [320, 360, 414]) {
    await page.setViewportSize({width: w, height: 740});
    for (const sel of [null, '.foot .btn', '.foot .btn']) {
      if (sel) await page.locator(sel).first().click();
      const sw = await page.evaluate(() => document.documentElement.scrollWidth);
      ok(sw <= w, `no sideways scroll at ${w}px (${sw})`);
    }
    await page.goto(BASE + '?today=2026-12-08');
    await page.locator('[data-a=resume]').click().catch(() => {});
  }

  // 5. Installability: manifest, icons, service worker, offline start.
  const man = await (await page.request.get(BASE + 'manifest.webmanifest')).json();
  for (const ic of man.icons) ok((await page.request.get(BASE + ic.src)).ok(), 'icon ' + ic.src);
  const sw = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
  ok(sw, 'service worker active');
  await page.reload(); await sleep(300);
  await ctx.setOffline(true);
  await page.goto(BASE + '?today=2026-12-08');
  ok(await page.locator('.track li').count() === data.passages.length, 'starts offline with all passages');
  await ctx.setOffline(false);

  ok(errors.length === 0, 'console errors: ' + errors.join(' | '));
  await b.close(); srv.kill();
  console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); srv.kill(); process.exit(1); });
