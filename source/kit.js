// Drawing helpers + sliders. Loaded BEFORE the figures of a sheet, boot() runs after them.
const FIG = {}, ERR = [];
addEventListener('error', e => ERR.push('JS error: ' + e.message));
const A = 'var(--a)', B = 'var(--b)', C = 'var(--c)', INK = '#17171a', GREY = '#8a8a86';
const pt = p => p.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ');
// svg(height, description, content): the drawing is always 360 units wide (720 for a .wide card: pass w)
const svg = (h, label, s, w = 360) => `<svg class="g" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${s}</svg>`;
// text; cls: 'm' centred (default), 'e' right-aligned, '' left-aligned
const T = (x, y, s, cls = 'm', color = '') => `<text x="${x}" y="${y}" class="${cls}"${color && ` fill="${color}"`}>${s}</text>`;
// subscript / superscript inside T()
const sub = (b, s) => `${b}<tspan dy="4" font-size="10">${s}</tspan><tspan dy="-4">&#8203;</tspan>`;
const sup = (b, s) => `${b}<tspan dy="-5" font-size="10">${s}</tspan><tspan dy="5">&#8203;</tspan>`;
// polyline; k: '' thick, 'thin', 'dash', 'thin dash'
const L = (p, color, k = '') => `<polyline class="ln ${k}" stroke="${color}" points="${pt(p)}"/>`;
const P = (p, color, k = 'fl') => `<polygon class="${k}" fill="${color}" points="${pt(p)}"/>`; // light filled area
const D = (x, y, r, color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const rect = (x, y, w, h, color, op = 1) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${color}" opacity="${op}"/>`;
const axis = d => `<path class="ax" d="${d}"/>`;
// straight arrow with a head at the end (both=true: at both ends)
const arrow = (x1, y1, x2, y2, color = INK, k = 'thin', both = false) => {
  const a = Math.atan2(y2 - y1, x2 - x1), h = (x, y, a) => P([[x, y], [x - 9 * Math.cos(a - .42), y - 9 * Math.sin(a - .42)], [x - 9 * Math.cos(a + .42), y - 9 * Math.sin(a + .42)]], color, 'hd');
  const c = 6 * Math.cos(a), s = 6 * Math.sin(a);
  return L([[x1 + (both ? c : 0), y1 + (both ? s : 0)], [x2 - c, y2 - s]], color, k) + h(x2, y2, a) + (both ? h(x1, y1, a + Math.PI) : '');
};
// block of a diagram: white text on colour; '\n' in the label makes lines
const box = (x, y, w, h, label, color = A, text = '#fff') => {
  const l = label.split('\n');
  return rect(x, y, w, h, color) + l.map((t, i) => T(x + w / 2, y + h / 2 + 4.5 + (i - (l.length - 1) / 2) * 15, t, 'm', text)).join('');
};
// n+1 samples of f on [a, b]; f returns a point [x, y] in drawing units
const seq = (a, b, n, f) => Array.from({ length: n + 1 }, (_, i) => f(a + (b - a) * i / n));
const nf = (x, d = 2) => x.toFixed(d);
// repeatable random numbers, so the picture never changes between two builds
const rng = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = (seed = 7) => { const r = rng(seed); return () => Math.sqrt(-2 * Math.log(r())) * Math.cos(6.28318 * r()); };

function fit() {
  document.querySelectorAll('.eq').forEach(q => {
    const k = q.querySelector('.katex'); if (!k) return;
    k.style.fontSize = '';
    const w = k.getBoundingClientRect().width, a = q.clientWidth - 4;
    if (w > a) {
      const r = a / w; k.style.fontSize = Math.max(.62, 1.12 * r * .985) + 'em';
      if (1.12 * r < .8) ERR.push(`Equation too wide (shrunk to ${Math.round(r * 100)}%), split it: ` + (q.closest('.bl')?.querySelector('h3')?.textContent || ''));
    }
  });
}
function check() {
  document.querySelectorAll('svg.g').forEach(s => {
    const name = s.closest('figure')?.dataset.fig, v = s.viewBox.baseVal, t = [...s.querySelectorAll('text')].filter(e => e.textContent.trim()).map(e => ({ s: e.textContent, b: e.getBBox() }));
    t.forEach(({ s: x, b }) => { if (b.x < -1 || b.y < -1 || b.x + b.width > v.width + 1 || b.y + b.height > v.height + 2) ERR.push(`Figure ${name}: text "${x}" leaves the drawing`); });
    t.forEach((p, i) => t.slice(i + 1).forEach(q => {
      const w = Math.min(p.b.x + p.b.width, q.b.x + q.b.width) - Math.max(p.b.x, q.b.x), h = Math.min(p.b.y + p.b.height, q.b.y + q.b.height) - Math.max(p.b.y, q.b.y);
      if (w > 2 && h > 5) ERR.push(`Figure ${name}: "${p.s}" and "${q.s}" overlap`);
    }));
  });
  document.querySelectorAll('.bl').forEach(b => { if (b.scrollWidth > b.clientWidth + 2) ERR.push('Card content too wide: ' + b.querySelector('h3')?.textContent); });
}
async function boot() {
  const root = document.documentElement;
  if (location.hash === '#print') root.classList.add('print');
  document.querySelectorAll('figure[data-fig]').forEach((f, i) => {
    const d = f.dataset, draw = FIG[d.fig];
    if (!draw) return ERR.push('Unknown figure ' + d.fig);
    const slot = document.createElement('div'); f.prepend(slot);
    const v = d.val === undefined ? undefined : +d.val;
    try { slot.innerHTML = draw(v); } catch (e) { ERR.push(`Figure ${d.fig}: ${e.message}`); }
    if (d.min === undefined) return;
    const out = x => (d.out || '{v}').replace('{v}', x.toFixed(d.dec ?? 1));
    const l = document.createElement('label'); l.className = 'ct';
    l.innerHTML = `<span></span><input type="range" id="fig-${i}" min="${d.min}" max="${d.max}" step="${d.step || 1}" value="${v}"><output></output>`;
    l.firstChild.textContent = d.name || ''; l.lastChild.textContent = out(v);
    l.children[1].addEventListener('input', e => { const x = +e.target.value; slot.innerHTML = draw(x); l.lastChild.textContent = out(x); });
    f.append(l);
  });
  await document.fonts.ready;
  fit();
  if (location.hash === '#print') { check(); const p = document.createElement('script'); p.type = 'application/json'; p.id = 'report'; p.textContent = JSON.stringify(ERR).replace(/</g, '\\u003c'); document.body.append(p); return; }
  addEventListener('resize', fit);
  addEventListener('beforeprint', () => { root.classList.add('print'); fit(); });
  addEventListener('afterprint', () => { root.classList.remove('print'); fit(); });
}
