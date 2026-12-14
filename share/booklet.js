// Builds the printed study booklets: half-letter pages (5.5 x 8.5 in), four pages (two spreads) per week.
//   booklet.html + app/passages.json -> biblelearn-booklet-<section>[-sample].pdf
// First spread: the passage facing its six notes ("Reading with care" set apart). Second spread: day 1
// (two questions) and day 3 (fill in the blanks from a word bank), facing day 7 (say it from the first
// letters) and the carry lines. Answers at the back. Every exercise comes from the passage's
// reviewed items; nothing new is written for the booklet except its introduction.
// Checks: every page fits; the page count is a multiple of four, so it folds into a booklet.
// Run from the repo root: node share/booklet.js [section] [--weeks 1,2]   (needs: playwright)
//   --weeks builds a sample with only those weeks. FIT=all measures every passage's four pages and reports
//   any that would not fit, without writing a PDF. SHOTS=<dir> also saves a PNG of each page.
const fs = require('fs'), path = require('path');
const {chromium} = require('playwright');
const {esc, spell, cap, passageHtml, lettersHtml} = require('./print-common');

const DIR = __dirname, ROOT = path.join(DIR, '..');
const live = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/passages.json'), 'utf8')).passages;
const template = fs.readFileSync(path.join(DIR, 'booklet.html'), 'utf8');
const SECTIONS = {foundations: [1, 14, 'Foundations'], 'god-and-israel': [15, 21, 'God and Israel'],
  'psalms-and-wisdom': [22, 28, 'Psalms and wisdom'], 'prophets-hope': [29, 35, 'The prophets’ hope'],
  gospels: [36, 44, 'The Gospels'], 'church-and-hope': [45, 52, 'The church and the hope ahead']};

// The app shuffles answer choices each time; print needs one fixed order that doesn't always put the
// right answer first. A shuffle seeded by the item's id gives the same order on every build.
function seeded(id) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
const order = (id, n) => { const r = seeded(id), a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const LETTERS = 'abcde';
const checkOrder = c => order(c.id, c.options.length);
const bank = p => [...new Set(p.cloze.flatMap(c => [c.answer, ...c.distractors]))].sort((a, b) => a.localeCompare(b, 'en', {sensitivity: 'base'}));

// Ends a phrase as a sentence, US style: nothing added after . ? or !, and a period goes inside a
// closing quotation mark ("with me." not "with me".).
const sentence = s => /[.?!…]["”’]?$/.test(s) ? s : /["”’]$/.test(s) ? s.slice(0, -1) + '.' + s.slice(-1) : s + '.';
const foot = (n, label) => `<footer><span>${n}</span><span>${label}</span></footer>`;
const pageClass = n => `page${n % 2 ? '' : ' even'}`;

// Each week takes four pages, two spreads: the passage facing its notes, then the practice for day 1
// and day 3 facing day 7 and the carry lines. A week always starts on a left-hand (even) page.
function weekPages(p, sec, n) {
  const care = p.notes.find(x => x.kind === 'care');
  const label = 'BibleLearn · ' + esc(sec);
  const qs = p.check.map((c, i) => {
    const o = checkOrder(c);
    return `<div class="q"><b>${i + 1}.</b> ${esc(c.q)}<div class="opts">${o.map((k, j) => `<span>${LETTERS[j]}) ${esc(c.options[k])}</span>`).join('')}</div></div>`;
  }).join('');
  const blanks = p.cloze.map(c => `<li>${esc(c.text).replace('___', '<span class="gap"></span>')}</li>`).join('');
  const carry = p.carry.map(c => `<li><b>${esc(c.line)}</b><br><span>${esc(c.question)}</span></li>`).join('');
  const head = `<div class="rh"><span class="t">Week ${p.week} · ${esc(p.title)}</span><span class="ticks"><span>Day 1</span><span>Day 3</span><span>Day 7</span></span></div>`;
  return [
    `<div class="${pageClass(n)}">
  <div class="wh"><div><div class="wk">Week ${p.week} · ${esc(sec)}</div><h2>${esc(p.title)}</h2></div><div class="ref">${esc(p.ref)}</div></div>
  <p class="settle">${esc(p.settle)}</p>
  <div class="text">${passageHtml(p)}</div>
  <div class="listen"><div class="qrph">Audio<br>QR code<br>to come</div><p>Listen first, if you like: the passage read slowly, then phrase by phrase so you can say it along.</p></div>
  ${foot(n, label)}
</div>`,
    `<div class="${pageClass(n + 1)}">
  <div class="rh"><span class="t">Understand</span><span class="ref2">${esc(p.ref)}</span></div>
  <div class="notes">${p.notes.filter(x => x !== care).map(x => `<p class="note"><i>${esc(sentence(x.phrase))}</i> ${esc(x.text)}</p>`).join('')}
    <div class="care"><h4>Reading with care</h4><p><i>${esc(sentence(care.phrase))}</i> ${esc(care.text)}</p></div></div>
  ${foot(n + 1, label)}
</div>`,
    `<div class="${pageClass(n + 2)}">
  ${head}
  <section class="day"><h4>Day 1 · First reading</h4>
    <p class="how">Read the passage aloud, slowly, then the notes. Then answer these two.</p>${qs}
  </section>
  <section class="day"><h4>Day 3 · Fill in the blanks</h4>
    <p class="how">Without looking back, fill in the missing words. Each comes from this list:</p>
    <p class="bank">${bank(p).map(esc).join(' · ')}</p>
    <ol class="blanks">${blanks}</ol>
  </section>
  ${foot(n + 2, `Answers on page <!--ANS-${p.week}-->`)}
</div>`,
    `<div class="${pageClass(n + 3)}">
  ${head}
  <section class="day"><h4>Day 7 · From the first letters</h4>
    <p class="how">Cover the passage and say it aloud from its first letters. Then turn back and check yourself.</p>
    <p class="ltxt">${lettersHtml(p)}</p>
  </section>
  <section class="day"><h4>Carry a line</h4>
    <p class="how">Choose one line to carry through the day.</p><ul class="carry">${carry}</ul>
    <div class="write">Where did your line show up this week?<i></i><i></i><i></i></div>
  </section>
  ${foot(n + 3, label)}
</div>`];
}

// Answers, a few weeks to a page; the credits close the last answers page.
const ANSWER_WEEKS_PER_PAGE = 5;
function answers(ps, n, first, last) {
  return `<div class="${pageClass(n)} ans">
  ${first ? '<h2>Answers</h2>' : '<h2>Answers, continued</h2>'}
  ${ps.map(p => `<h3>Week ${p.week} · ${esc(p.title)}</h3>
    ${p.check.map((c, i) => { const j = checkOrder(c).indexOf(c.answer); return `<p><b>Day 1, question ${i + 1}:</b> ${LETTERS[j]}) ${esc(sentence(c.options[c.answer]))} <span class="ex">${esc(c.explain)}</span></p>`; }).join('')}
    <p><b>Day 3:</b> ${p.cloze.map((c, i) => `${i + 1}. ${esc(c.answer)}`).join(' · ')}</p>`).join('')}
  ${last ? `<div class="credits">
    <p>Scripture quotations are from the Berean Standard Bible (BSB), dedicated to the public domain.</p>
    <p>Notes on Greek and Hebrew words draw on STEPBible.org data (Tyndale House, Cambridge), CC BY 4.0.</p>
    <p>BibleLearn.pro · free, with no account, no ads, and no tracking.</p>
  </div>` : ''}
  ${foot(n, 'BibleLearn · Answers')}
</div>`;
}
// Ruled pages for notes fill out the booklet to a multiple of four pages, so it folds.
const notesPage = n => `<div class="${pageClass(n)} lined"><h2>Notes</h2><div class="rules">${'<i></i>'.repeat(22)}</div>${foot(n, 'BibleLearn · Notes')}</div>`;

function intro(ps, sec, all, sample) {
  const days = [
    ['Day 1', 'First reading', 'Read the passage aloud, slowly. Read the notes, then answer two questions.'],
    ['Day 3', 'Fill in the blanks', 'Without looking back, fill in five missing words from a word bank.'],
    ['Day 7', 'From the first letters', 'Cover the passage and say it aloud from the first letter of each word.'],
    ['Every day', 'Carry a line', 'Choose one line and take it with you into the day.'],
  ];
  const cover = `<div class="page cover">
  <div class="brand"><img src="../app/icons/icon-192.png" alt=""><b>BibleLearn</b></div>
  <h1>${esc(sec)}</h1>
  <p class="sub">A study booklet · Weeks ${all[0].week}–${all.at(-1).week}</p>
  <div class="rule"></div>
  <p class="tag">${cap(spell(all.length))} passages of Scripture to learn by heart, one a week, a few minutes at a time.</p>
  ${sample ? `<p class="sample"><b>Sample.</b> This sample holds the introduction, weeks ${ps.map(p => p.week).join(' and ')}, and their answers. The full booklet has all ${spell(all.length)} weeks.</p>` : ''}
  <footer class="foot"><span>Scripture: Berean Standard Bible (public domain) · BibleLearn.pro</span></footer>
</div>`;
  const how = `<div class="page even intro">
  <h2>How to use this booklet</h2>
  <p class="lede">Each week brings one passage to learn by heart. You spend three short times with it, on day 1, day 3, and day 7. Coming back after a few days is what helps the words stay.</p>
  <ul class="days">${days.map(([d, t, s]) => `<li><b>${d}</b><span><b>${t}.</b> ${s}</span></li>`).join('')}</ul>
  <h3>Listen</h3>
  <p>Each week has a QR code for an audio reading: the passage read slowly, then phrase by phrase so you can say it along.</p>
  <h3>Check yourself</h3>
  <p>The answers to the questions and the missing words are at the back of the booklet.</p>
  ${foot(2, 'BibleLearn · ' + esc(sec))}
</div>`;
  const more = `<div class="page intro">
  <h3 style="margin-top:0">Reading with care</h3>
  <p>Every passage has one note marked “Reading with care.” It names a way the passage has been misused, or a place where it may touch something tender, and how to read it well.</p>
  <h3>With others</h3>
  <p>A group guide for this booklet helps a few people meet to say the passage together, talk about the notes, and pray. Meet weekly, every other week, or monthly.</p>
  <h3>On your phone</h3>
  <p>The same passages are in the free BibleLearn app at BibleLearn.pro, which brings each one back on day 3 and day 7 for you.</p>
  <h3>The passages</h3>
  <table class="contents">${all.map(p => `<tr><td>${p.week}</td><td class="t">${esc(p.title)}</td><td class="r">${esc(p.ref)}</td></tr>`).join('')}</table>
  ${foot(3, 'BibleLearn · ' + esc(sec))}
</div>`;
  return [cover, how, more];
}

async function measure(page) {
  return page.$$eval('.page', pages => pages.map(pg => {
    // Content that runs long pushes the footer past the page's bottom margin: that overflow, as a negative
    // number. Otherwise the space left between the content and the footer.
    const inner = pg.getBoundingClientRect().bottom - parseFloat(getComputedStyle(pg).paddingBottom);
    const f = pg.querySelector('footer'), fr = f.getBoundingClientRect();
    if (fr.bottom > inner + 0.5) return -Math.round(fr.bottom - inner);
    let low = 0;
    pg.querySelectorAll('*').forEach(e => { if (!e.closest('footer')) low = Math.max(low, e.getBoundingClientRect().bottom); });
    return Math.round(fr.top - low);
  }));
}
async function render(browser, html, name) {
  const tmp = path.join(DIR, `.built-${name}.html`);
  fs.writeFileSync(tmp, html);
  const page = await browser.newPage({viewport: {width: 528, height: 816}});
  await page.goto('file://' + tmp);
  await page.evaluate(() => document.fonts.ready);
  return {page, done: async () => { await page.close(); fs.unlinkSync(tmp); }};
}

(async () => {
  const args = process.argv.slice(2);
  const secId = args.find(a => !a.startsWith('--') && !/^[\d,]+$/.test(a)) || 'foundations';
  const wi = args.indexOf('--weeks'), weeks = wi >= 0 ? args[wi + 1].split(',').map(Number) : null;
  const [a, z, sec] = SECTIONS[secId];
  const all = live.filter(p => p.week >= a && p.week <= z);
  const browser = await chromium.launch();

  if (process.env.FIT === 'all') {
    // Every live passage's spread, measured on its own pages.
    const pages = live.flatMap((p, i) => weekPages(p, sec, 4 + 4 * i));
    const {page, done} = await render(browser, template.replace('<!--PAGES-->', pages.join('\n')), 'booklet-fit');
    const room = await measure(page);
    await done(); await browser.close();
    const rows = live.map((p, i) => ({p, r: room.slice(4 * i, 4 * i + 4)}));
    rows.forEach(({p, r}) => console.log(`${String(p.week).padStart(2)} ${p.id.padEnd(26)} ` + ['passage', 'notes', 'days 1+3', 'day 7'].map((k, j) => `${k} ${String(r.at(j)).padStart(4)}px`).join('  ')));
    const bad = rows.filter(x => x.r.some(v => v < 0));
    console.log(bad.length ? `\n${bad.length} week(s) would not fit: ` + bad.map(x => x.p.id).join(', ') : `\nEvery week fits (least room: ${Math.min(...room)}px).`);
    process.exit(bad.length ? 1 : 0);
  }

  const ps = weeks ? all.filter(p => weeks.includes(p.week)) : all;
  const pages = intro(ps, sec, all, !!weeks);
  ps.forEach(p => pages.push(...weekPages(p, sec, pages.length + 1)));
  const chunks = [];
  for (let i = 0; i < ps.length; i += ANSWER_WEEKS_PER_PAGE) chunks.push(ps.slice(i, i + ANSWER_WEEKS_PER_PAGE));
  const ansPage = {};
  chunks.forEach((c, i) => { const n = pages.length + 1; c.forEach(p => { ansPage[p.week] = n; }); pages.push(answers(c, n, i === 0, i === chunks.length - 1)); });
  while (pages.length % 4) pages.push(notesPage(pages.length + 1));
  const html = template.replace('<!--PAGES-->', pages.join('\n').replace(/<!--ANS-(\d+)-->/g, (_, w) => String(ansPage[w])));
  const out = path.join(DIR, `biblelearn-booklet-${secId}${weeks ? '-sample' : ''}.pdf`);
  const {page, done} = await render(browser, html, 'booklet');
  await page.pdf({path: out, printBackground: true, preferCSSPageSize: true, width: '5.5in', height: '8.5in'});
  const room = await measure(page);
  if (process.env.SHOTS) {
    const els = await page.$$('.page');
    for (let i = 0; i < els.length; i++) await els[i].screenshot({path: path.join(process.env.SHOTS, `booklet-${i + 1}.png`)});
  }
  await done(); await browser.close();
  const tight = room.map((r, i) => ({r, n: i + 1})).filter(x => x.r < 0);
  const fold = room.length % 4 === 0;
  console.log(`${path.basename(out)}: ${room.length} pages${fold ? '' : ' (NOT a multiple of four)'}, ` +
    (tight.length ? 'OVERFLOWS on page ' + tight.map(x => `${x.n} (${x.r}px)`).join(', ') : 'every page fits') + ` (least room: ${Math.min(...room)}px)`);
  if (tight.length || !fold) process.exit(1);
})();
