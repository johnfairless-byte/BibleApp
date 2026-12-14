// Shared helpers for the printed pieces (group guides, study booklets): the passage laid out as the
// BSB prints it, and first letters by the same rule as the app.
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

// The passage: prose lines run together, poetry keeps its lines and indents, verse numbers as superscripts.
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
// First letters flow verse by verse; a slash marks each line break in poetry.
const lettersHtml = p => p.verses.map(v => `<sup>${v.v}</sup>` + v.lines.map(([, t]) => esc(initials(t))).join(' <i>/</i> ')).join(' ');

module.exports = {esc, spell, cap, initials, norm, passageHtml, lettersHtml};
