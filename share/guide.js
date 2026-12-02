// Builds the printable group guides, one per section of the year:
//   guide.html + content/group-guide.json + app/passages.json -> biblelearn-group-guide-<id>.pdf
// Two pages of introduction, then one US Letter page per passage: the BSB text, first letters for
// saying it together, the note phrases, the "Reading with care" note, carry lines, discussion
// questions, and a prayer suggestion.
// Checks: every passage in the section has questions; anything quoted in a question or prayer
// matches the passage or its reviewed notes; every page fits.
// Run from the repo root: node share/guide.js [guide-id ...]   (needs: playwright)
// Optional: SHOTS=<dir> also saves a PNG of each page for checking.
const fs = require('fs'), path = require('path');
const {chromium} = require('playwright');

const DIR = __dirname, ROOT = path.join(DIR, '..');
const passages = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/all-passages.json'), 'utf8')).passages;
const live = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'app/passages.json'), 'utf8')).passages.map(p => p.id));
const {guides} = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/group-guide.json'), 'utf8'));
const template = fs.readFileSync(path.join(DIR, 'guide.html'), 'utf8');

const esc = t => String(t).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty'];
const spell = n => n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
const cap = s => s[0].toUpperCase() + s.slice(1);
// Same first-letters rule as the app (app/app.js: tidy, then initials).
const initials = t => t.replace(/[‘“”]/g, '').replace(/([.,;:?!])’/g, '$1').replace(/^’|’$/g, '').split(/\s+/).map(w => {
  const m = w.match(/^[^A-Za-z0-9]*([A-Za-z0-9])\S*?([,.;:?!—]*)$/);
  return m ? m[1] + m[2] : w;
}).join(' ');
const norm = s => s.toLowerCase().replace(/[ʼ']/g, '’').replace(/[“”‘]/g, '').replace(/\s+/g, ' ').trim();

function passageHtml(p) {
  let h = '';
  if (p.leadIn) h += `<p class="lead">${esc(p.leadIn)}</p>`;
  if (p.superscription) h += `<p class="sup2">${esc(p.superscription)}</p>`;
  let para = null;
  const flush = () => { if (para) { h += `<p>${para}</p>`; para = null; } };
  p.verses.forEach(v => v.lines.forEach(([ind, t], i) => {
    const sup = i === 0 ? `<sup>${v.v}</sup>` : '';
    if (ind === 0) { para = (para ? para + ' ' : '') + sup + esc(t); return; }
    flush();
    h += `<p class="po${ind > 1 ? ' i2' : ''}">${sup}${esc(t)}</p>`;
  }));
  flush();
  return h;
}

function pageHtml(p, g, q, n) {
  const care = p.notes.find(x => x.kind === 'care');
  const tag = g.draft ? '<span class="tagd">Draft</span>' : '';
  // First letters flow verse by verse; a slash marks each line break in poetry.
  const letters = p.verses.map(v => `<sup>${v.v}</sup>` + v.lines.map(([, t]) => esc(initials(t))).join(' <i>/</i> ')).join(' ');
  return `<div class="page">
  <div class="ph"><div><div class="wk">Week ${p.week} · ${esc(g.name)}</div><h2>${esc(p.title)}</h2></div><div class="ref">${esc(p.ref)}</div></div>
  <div class="cols">
    <div>
      <div class="text">${passageHtml(p)}</div>
      <div class="letters"><h4>Say it together</h4><p class="hint">First letters, once you have read it aloud</p><p class="ltxt">${letters}</p></div>
    </div>
    <div class="side">
      <section><h4>What stuck</h4><p class="hint">This week’s notes looked at:</p><ul class="phr">${p.notes.filter(x => x !== care).map(x => `<li>${esc(x.phrase)}</li>`).join('')}</ul></section>
      <section><h4>Reading with care</h4><p class="care"><i>${esc(care.phrase)}${/[.?!…]$/.test(care.phrase) ? '' : '.'}</i> ${esc(care.text)}</p></section>
      <section><h4>Talk about it${tag}</h4><ol class="talk">${q.talk.map(t => `<li>${esc(t)}</li>`).join('')}</ol></section>
      <section><h4>Carry stories</h4><p class="hint">Where did your line show up this week?</p><ul class="carry">${p.carry.map(c => `<li><b>${esc(c.line)}</b><br><span>${esc(c.question)}</span></li>`).join('')}</ul></section>
      <section><h4>Pray${tag}</h4><p>${esc(q.pray)}</p></section>
    </div>
  </div>
  <footer><span>BibleLearn.pro · Scripture: Berean Standard Bible (public domain)</span><span>${n}</span></footer>
</div>`;
}

(async () => {
  const want = process.argv.slice(2);
  const browser = await chromium.launch();
  let failed = false;
  for (const g of guides.filter(g => !want.length || want.includes(g.id))) {
    const ps = passages.filter(p => p.week >= g.weeks[0] && p.week <= g.weeks[1]);
    const errors = [];
    ps.filter(p => !live.has(p.id)).forEach(p => errors.push(`${p.id} is not live in the app yet`));
    ps.filter(p => !g.passages[p.id]).forEach(p => errors.push(`${p.id} has no questions`));
    Object.keys(g.passages).filter(id => !ps.some(p => p.id === id)).forEach(id => errors.push(`${id} is not in weeks ${g.weeks.join('–')}`));
    // Quoted words must come from the passage or its reviewed material.
    ps.filter(p => g.passages[p.id]).forEach(p => {
      const hay = norm([p.leadIn || '', p.settle, ...p.verses.flatMap(v => v.lines.map(l => l[1])),
        ...p.notes.flatMap(x => [x.phrase, x.text]), ...p.carry.map(c => c.line)].join(' '));
      const q = g.passages[p.id];
      [...q.talk, q.pray].forEach(t => (t.match(/“[^”]+”/g) || []).forEach(m => {
        const s = norm(m.slice(1, -1).replace(/[,.;:?!]+$/, ''));
        if (!hay.includes(s)) errors.push(`${p.id}: quote not in the passage or its notes: ${m}`);
      }));
      if (q.talk.length !== 3) errors.push(`${p.id}: expected 3 questions`);
    });
    if (errors.length) { console.log(`${g.id}: FAILED\n  ` + errors.join('\n  ')); failed = true; continue; }

    const n0 = 3;
    const plan = [
      ['Weekly', 'One passage', `${cap(spell(ps.length))} meetings`],
      ['Every other week', 'Two passages', `${cap(spell(Math.ceil(ps.length / 2)))} meetings`],
      ['Monthly', 'Three or four passages', `${cap(spell(Math.ceil(ps.length / 3.5)))} meetings`],
    ].map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
    const contents = ps.map((p, i) => `<tr><td>${p.week}</td><td class="t">${esc(p.title)}</td><td class="r">${esc(p.ref)}</td><td class="pg">${n0 + i}</td></tr>`).join('');
    const draft = g.draft ? `<p class="draft"><b>Draft for review.</b> The passages, notes, and carry lines are already approved in the app. The discussion questions, prayer suggestions, and leader notes in this guide are new and not yet approved.</p>` : '';
    const html = template.replaceAll('<!--NAME-->', esc(g.name))
      .replace('<!--SPAN-->', `Weeks ${g.weeks[0]}–${g.weeks[1]} · ${cap(spell(ps.length))} passages`)
      .replace('<!--DRAFT-->', draft).replace('<!--PLAN-->', plan).replace('<!--CONTENTS-->', contents)
      .replace('<!--PAGES-->', ps.map((p, i) => pageHtml(p, g, g.passages[p.id], n0 + i)).join('\n'));

    const tmp = path.join(DIR, `.built-guide-${g.id}.html`);
    fs.writeFileSync(tmp, html);
    const page = await browser.newPage({viewport: {width: 816, height: 1056}});
    await page.goto('file://' + tmp);
    await page.evaluate(() => document.fonts.ready);
    const out = path.join(DIR, `biblelearn-group-guide-${g.id}.pdf`);
    await page.pdf({path: out, printBackground: true, preferCSSPageSize: true, format: 'Letter'});
    // A page fits when nothing reaches past the top of its footer.
    const fits = await page.$$eval('.page', pages => pages.map(pg => {
      const foot = pg.querySelector('footer').getBoundingClientRect().top;
      let low = 0;
      pg.querySelectorAll('*').forEach(e => { if (!e.closest('footer') && !e.matches('.cols, .cols > div')) low = Math.max(low, e.getBoundingClientRect().bottom); });
      return {room: Math.round(foot - low)};
    }));
    if (process.env.SHOTS) {
      const els = await page.$$('.page');
      for (let i = 0; i < els.length; i++) await els[i].screenshot({path: path.join(process.env.SHOTS, `${g.id}-${i + 1}.png`)});
    }
    await page.close();
    fs.unlinkSync(tmp);
    const tight = fits.map((f, i) => ({...f, n: i + 1})).filter(f => f.room < 0);
    if (tight.length) failed = true;
    console.log(`${path.basename(out)}: ${fits.length} pages, ${tight.length ? 'OVERFLOWS on page ' + tight.map(f => `${f.n} (${f.room}px)`).join(', ') : 'every page fits'}` +
      ` (least room: ${Math.min(...fits.map(f => f.room))}px)`);
  }
  await browser.close();
  if (failed) process.exit(1);
})();
