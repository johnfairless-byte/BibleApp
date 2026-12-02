// Builds the install handouts from their HTML sources, with the QR code inlined:
//   handout.html      -> biblelearn-handout.pdf (+ .png)       one US Letter page
//   handout-half.html -> biblelearn-handout-half.pdf (+ .png)  two 5.5 x 8.5 in cards on landscape Letter
// Then checks that every card fits and that each printed QR code decodes to the app's address.
// Run from the repo root: node share/build.js   (needs: npm i qrcode jsqr pngjs)
const fs = require('fs'), path = require('path');
const QR = require('qrcode'), jsQR = require('jsqr'), {PNG} = require('pngjs');
const {chromium} = require('playwright');

const URL = 'https://biblelearn.pro/';
const DIR = __dirname;
const JOBS = [
  {src: 'handout.html', out: 'biblelearn-handout', width: 816, height: 1056, card: '.page', pdf: {format: 'Letter'}},
  {src: 'handout-half.html', out: 'biblelearn-handout-half', width: 1056, height: 816, card: '.card', pdf: {width: '11in', height: '8.5in'}},
];

// Decode the QR code inside one horizontal slice of the page image.
function decodeSlice(img, x0, x1) {
  const w = x1 - x0, data = new Uint8ClampedArray(w * img.height * 4);
  for (let y = 0; y < img.height; y++) {
    img.data.copy(Buffer.from(data.buffer), y * w * 4, (y * img.width + x0) * 4, (y * img.width + x1) * 4);
  }
  const hit = jsQR(data, w, img.height);
  return hit && hit.data;
}

(async () => {
  const svg = await QR.toString(URL, {type: 'svg', errorCorrectionLevel: 'Q', margin: 0, color: {dark: '#141a33', light: '#ffffff'}});
  // The QR code on its own, for bulletins and slides (PNG for screens, SVG for print at any size).
  const qrOpt = {errorCorrectionLevel: 'Q', margin: 4, color: {dark: '#141a33', light: '#ffffff'}};
  await QR.toFile(path.join(DIR, 'biblelearn-qr.png'), URL, {...qrOpt, width: 1200});
  fs.writeFileSync(path.join(DIR, 'biblelearn-qr.svg'), await QR.toString(URL, {...qrOpt, type: 'svg'}));
  const solo = PNG.sync.read(fs.readFileSync(path.join(DIR, 'biblelearn-qr.png')));
  const soloHit = decodeSlice(solo, 0, solo.width);
  console.log(`biblelearn-qr.png: QR ${soloHit === URL ? 'scans to the app' : 'FAILED: ' + soloHit}`);
  let failed = soloHit !== URL;
  // The passage list comes from the live app, so the handouts never drift from it.
  const live = JSON.parse(fs.readFileSync(path.join(DIR, '../app/passages.json'), 'utf8')).passages;
  const esc = t => String(t).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  // Spells out the passage count for the heading ("Thirty-three passages"), up to ninety-nine.
  const ONES = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen',
    'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const spell = n => n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10].toLowerCase() : '');
  // Passages grouped by section of the year: each section's name, its weeks, and its titles in one flowing line.
  const SECTIONS = [[1, 14, 'Foundations'], [15, 21, 'God and Israel'], [22, 28, 'Psalms and wisdom'], [29, 35, 'The prophets’ hope'],
    [36, 44, 'The Gospels'], [45, 52, 'The church and the hope ahead']];
  const groups = SECTIONS.map(([a, z, name]) => {
    const ps = live.filter(p => p.week >= a && p.week <= z);
    if (!ps.length) return '';
    // Week label lists exactly the published weeks, as compact runs: "weeks 29, 32–35".
    const runs = [];
    ps.forEach(p => { const r = runs.at(-1); if (r && p.week === r[1] + 1) r[1] = p.week; else runs.push([p.week, p.week]); });
    const weeks = (ps.length === 1 ? 'week ' : 'weeks ') + runs.map(([x, y]) => x === y ? `${x}` : `${x}–${y}`).join(', ');
    return `<div class="grp"><p class="gh">${esc(name)} <span>· ${weeks}</span></p><p class="gt">${ps.map(p => `<span>${esc(p.title)}</span>`).join('<i>·</i> ')}</p></div>`;
  }).join('');
  const unplaced = live.filter(p => !SECTIONS.some(([a, z]) => p.week >= a && p.week <= z));
  if (unplaced.length) throw new Error('No handout section for week ' + unplaced.map(p => p.week).join(', '));
  const browser = await chromium.launch();
  for (const job of JOBS) {
    const html = fs.readFileSync(path.join(DIR, job.src), 'utf8').replace('<!--QR-->', svg)
      .replace('<!--PASSAGES-->', groups)
      .replace('<!--COUNT-->', spell(live.length));
    const tmp = path.join(DIR, '.built-' + job.src);
    fs.writeFileSync(tmp, html);
    const page = await browser.newPage({viewport: {width: job.width, height: job.height}, deviceScaleFactor: 2});
    await page.goto('file://' + tmp);
    await page.evaluate(() => document.fonts.ready);
    await page.pdf({path: path.join(DIR, job.out + '.pdf'), printBackground: true, preferCSSPageSize: true, ...job.pdf});
    await page.screenshot({path: path.join(DIR, job.out + '.png')});

    const cards = await page.$$eval(job.card, els => els.map(e => ({
      fits: e.scrollHeight <= e.clientHeight + 1, x0: e.getBoundingClientRect().left, x1: e.getBoundingClientRect().right})));
    const img = PNG.sync.read(fs.readFileSync(path.join(DIR, job.out + '.png')));
    cards.forEach((c, i) => {
      const got = decodeSlice(img, Math.round(c.x0 * 2), Math.round(c.x1 * 2));
      const ok = c.fits && got === URL;
      if (!ok) failed = true;
      console.log(`${job.out} card ${i + 1}: ${c.fits ? 'fits' : 'OVERFLOWS'}, QR ${got === URL ? 'scans to the app' : 'FAILED: ' + got}`);
    });
    await page.close();
    fs.unlinkSync(tmp);
  }
  await browser.close();
  if (failed) process.exit(1);
})();
