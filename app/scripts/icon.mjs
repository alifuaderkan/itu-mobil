import { Resvg } from '@resvg/resvg-js'; // npm i --no-save @resvg/resvg-js && node scripts/icon.mjs assets
import { writeFileSync } from 'fs';
// The app mark: our own bee, drawn from the side (not İTÜ's emblem: this app is unofficial). Shapes run back to front; `halo`
// cuts a gap into everything behind a shape, so it stays readable in one colour (themed icons) and at small sizes.
const BG = ['#1259B5', '#06264F'], GOLD = ['#FFD766', '#FFC93F', '#FFB923', '#FAA51A', '#F08C12'];
const HEAD = '#FFC93F', THORAX = '#FFF4DA', WING = '#FFFFFF', WING2 = '#A8CBF7', LEG = '#FFFFFF', LEG2 = '#7FB0EE';

const ellipse = (cx, cy, rx, ry, a) => {
  const r = a * Math.PI / 180, x = rx * Math.cos(r), y = rx * Math.sin(r);
  return `M${cx - x} ${cy - y}A${rx} ${ry} ${a} 1 1 ${cx + x} ${cy + y}A${rx} ${ry} ${a} 1 1 ${cx - x} ${cy - y}Z`;
};
// Abdomen: n bands along a cubic curve, wide near the body, the last one ending in the sting.
function bands([p0, p1, p2, p3], width, n, gap, peak = 0.32) {
  const at = (t, i) => (1 - t) ** 3 * p0[i] + 3 * (1 - t) ** 2 * t * p1[i] + 3 * (1 - t) * t * t * p2[i] + t ** 3 * p3[i];
  const w = (t) => width * (t < peak ? 0.62 + 0.38 * Math.sin(t / peak * Math.PI / 2) : Math.max(0, Math.cos((t - peak) / (1 - peak) * Math.PI / 2)) ** 0.8);
  const edge = (t, k) => {
    const a = Math.max(0, t - 0.001), b = Math.min(1, t + 0.001), dx = at(b, 0) - at(a, 0), dy = at(b, 1) - at(a, 1), l = Math.hypot(dx, dy);
    return `${(at(t, 0) - k * w(t) * dy / l).toFixed(2)} ${(at(t, 1) + k * w(t) * dx / l).toFixed(2)}`;
  };
  const mid = (t) => `${at(Math.min(1, t), 0).toFixed(2)} ${at(Math.min(1, t), 1).toFixed(2)}`;
  return Array.from({ length: n }, (_, i) => {
    const a = i / n, b = (i + 1) / n - (i < n - 1 ? gap : 0), ts = Array.from({ length: 15 }, (_, j) => j / 14);
    const side = (k) => ts.map((s) => edge(a + (b - a) * s, k * (1 + 0.06 * Math.sin(s * Math.PI))));
    const L = side(1), R = side(-1).reverse();
    return `M${L.join('L')}Q${mid(b + 0.035)} ${R[0]}L${R.join('L')}Q${mid(a + 0.035)} ${L[0]}Z`;
  });
}
const BEE = [
  { d: 'M18 -22C-6 -44 -14 -74 -2 -100C26 -84 38 -54 28 -22Z', fill: WING2, halo: 5, t: 'rotate(8 18 -22)' },
  { d: 'M8 -18C-34 -30 -62 -58 -66 -92C-28 -92 10 -62 20 -22Z', fill: WING, halo: 5, vein: 'M8 -26C-12 -42 -32 -60 -48 -78' },
  // six legs: the three far ones, then the three near ones
  { d: 'M15 18L13 45L21 65M33 16L46 38L59 54M42 6L64 17L83 19', fill: LEG2, line: 5.5 },
  { d: 'M5 16L-5 45L1 73M24 18L30 47L42 71M38 11L57 29L74 38', fill: LEG, line: 6, halo: 3.5 },
  ...bands([[-2, 4], [-58, 8], [-66, 58], [-14, 92]], 31, 5, 0.035).map((d, i) => ({ d, fill: GOLD[i], halo: 5, group: 'abdomen' })),
  { d: ellipse(20, -2, 27, 23, -14), fill: THORAX, halo: 5 },
  { d: 'M60 -28Q62 -48 78 -56M68 -22Q78 -38 94 -38', fill: LEG, line: 5.5 },
  { d: ellipse(58, -12, 19, 17, 20), fill: HEAD, halo: 5, hole: ellipse(64, -15, 5.5, 5.5, 0) },
];
const CENTRE = [5, -9], RADIUS = 114; // the bee's enclosing circle

const shape = (s, color, grow = 0) => `<path d="${s.d}" ${s.t ? `transform="${s.t}"` : ''} stroke-linecap="round" stroke-linejoin="round" ` +
  (s.line ? `fill="none" stroke="${color}" stroke-width="${s.line + grow * 2}"/>` : `fill="${color}"${grow ? ` stroke="${color}" stroke-width="${grow * 2}"` : ''}/>`);
// `r` = the bee's radius as a share of the canvas.
function bee(r, mono) {
  const k = 1024 * r / RADIUS, area = 'x="-200" y="-200" width="400" height="400"';
  return `<g transform="translate(512 512) scale(${k}) translate(${-CENTRE[0]} ${-CENTRE[1]})">` + BEE.map((s, i) => {
    const cut = BEE.slice(i + 1).filter((o) => o.halo && !(o.group && o.group === s.group)).map((o) => shape(o, '#000', o.halo)).join('')
      + (s.hole ? `<path d="${s.hole}" fill="#000"/>` : '') + (s.vein ? `<path d="${s.vein}" fill="none" stroke="#000" stroke-width="4.5" stroke-linecap="round"/>` : '');
    return `<mask id="m${i}" maskUnits="userSpaceOnUse" ${area}><rect ${area} fill="#fff"/>${cut}</mask><g mask="url(#m${i})">${shape(s, mono ? '#fff' : s.fill)}</g>`;
  }).join('') + '</g>';
}
const bg = `<defs><radialGradient id="g" cx=".34" cy=".26" r=".95"><stop offset="0" stop-color="${BG[0]}"/><stop offset="1" stop-color="${BG[1]}"/></radialGradient></defs><rect width="1024" height="1024" fill="url(#g)"/>`;
const dir = process.argv[2] ?? '.';
const out = (name, px, body) => writeFileSync(`${dir}/${name}.png`, new Resvg(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${body}</svg>`, { fitTo: { mode: 'width', value: px } }).render().asPng());
// Android shows only the middle of an adaptive icon: a circle of radius 1/3 is visible in every launcher shape, .306 is guaranteed.
out('android-icon-foreground', 512, bee(0.29));
out('android-icon-background', 512, bg);
out('android-icon-monochrome', 432, bee(0.29, true));
out('icon', 1024, bg + bee(0.4));
out('splash-icon', 1024, bee(0.3)); // Android 12+ masks the splash icon to a circle too
out('favicon', 48, bg + bee(0.46));
