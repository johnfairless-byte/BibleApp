// Renders app icons with the bundled EB Garamond. Run: node tools/icons.js
const {chromium} = require('playwright');
const path = require('path');
const font = 'file://' + path.resolve(__dirname, '../app/fonts/eb-garamond-latin-600-normal.woff2');
function svg(size, pad) {
  const c = size / 2, r = (size / 2 - pad) * 0.78, w = r * 0.13, C = 2 * Math.PI * r, seg = C / 7, gap = seg * 0.12;
  let arcs = '';
  for (let i = 0; i < 7; i++) arcs += `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${i < 5 ? '#e3b94a' : 'rgba(255,255,255,.28)'}" stroke-width="${w}" stroke-dasharray="${seg - gap} ${C}" stroke-dashoffset="${-i * seg}" transform="rotate(-90 ${c} ${c})"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" fill="#2445c9"/>${arcs}
  <text x="${c}" y="${c + r * 0.36}" text-anchor="middle" font-family="G" font-weight="600" font-size="${r * 1.15}" fill="#ffffff">7</text></svg>`;
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const jobs = [['icon-192.png', 192, 10], ['icon-512.png', 512, 26], ['maskable-512.png', 512, 70], ['apple-touch-icon.png', 180, 10]];
  for (const [name, size, pad] of jobs) {
    await p.setViewportSize({width: size, height: size});
    await p.setContent(`<style>@font-face{font-family:G;src:url(${font})}body{margin:0}</style>${svg(size, pad)}`);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(150);
    await p.screenshot({path: path.resolve(__dirname, '../app/icons/' + name), clip: {x: 0, y: 0, width: size, height: size}});
  }
  await b.close();
})();
