// Builds the install handout PDF from handout.html, with the QR code inlined,
// then checks that the QR code on the printed page decodes to the app's address.
// Run from the repo root: node share/build.js   (needs: npm i qrcode jsqr pngjs)
const fs = require('fs'), path = require('path');
const QR = require('qrcode'), jsQR = require('jsqr'), {PNG} = require('pngjs');
const {chromium} = require('playwright');

const URL = 'https://johnfairless-byte.github.io/BibleApp/';
const DIR = __dirname;

(async () => {
  const svg = await QR.toString(URL, {type: 'svg', errorCorrectionLevel: 'Q', margin: 0, color: {dark: '#141a33', light: '#ffffff'}});
  const html = fs.readFileSync(path.join(DIR, 'handout.html'), 'utf8').replace('<!--QR-->', svg);
  const tmp = path.join(DIR, '.handout-built.html');
  fs.writeFileSync(tmp, html);

  const browser = await chromium.launch();
  const page = await browser.newPage({viewport: {width: 816, height: 1056}, deviceScaleFactor: 2});
  await page.goto('file://' + tmp);
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({path: path.join(DIR, 'seven-minutes-handout.pdf'), format: 'Letter', printBackground: true, preferCSSPageSize: true});
  await page.screenshot({path: path.join(DIR, 'seven-minutes-handout.png')});

  // Overflow check: the page must hold everything.
  const over = await page.evaluate(() => document.querySelector('.page').scrollHeight > document.querySelector('.page').clientHeight + 1);
  // Scan check, as a phone would see the printed page.
  const img = PNG.sync.read(fs.readFileSync(path.join(DIR, 'seven-minutes-handout.png')));
  const hit = jsQR(new Uint8ClampedArray(img.data), img.width, img.height);
  await browser.close();
  fs.unlinkSync(tmp);

  console.log('fits on one page:', !over);
  console.log('QR on the page decodes to:', hit && hit.data, hit && hit.data === URL ? '(matches)' : '(MISMATCH)');
  if (over || !hit || hit.data !== URL) process.exit(1);
})();
