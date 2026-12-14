import { Resvg } from "@resvg/resvg-js"; // npm i --no-save @resvg/resvg-js && node scripts/icon.mjs assets
import { writeFileSync } from 'fs';
const BLUE = '#0B57B0', DEEP = '#003C7A', AMBER = '#FFC247', CREAM = '#EAF1FF';
// Material 3 "cookie": a 9-lobed rounded star.
function cookie(cx, cy, R, n = 9, a = 0.065) {
  const pts = [];
  for (let i = 0; i < 360; i++) { const t = (i / 360) * 2 * Math.PI; const r = R * (1 + a * Math.cos(n * t));
    pts.push(`${(cx + r * Math.sin(t)).toFixed(1)},${(cy - r * Math.cos(t)).toFixed(1)}`); }
  return `M${pts.join('L')}Z`;
}
// Glyph "İ" centred at (cx,cy) scaled by k (1 = foreground size).
const glyph = (cx, cy, k, bar, dot) => `
  <rect x="${cx - 58 * k}" y="${cy - 60 * k}" width="${116 * k}" height="${300 * k}" rx="${30 * k}" fill="${bar}"/>
  <circle cx="${cx}" cy="${cy - 140 * k}" r="${54 * k}" fill="${dot}"/>`;
const mark = (cx, cy, k) => `<path d="${cookie(cx, cy, 300 * k)}" fill="${CREAM}"/>${glyph(cx, cy, k, BLUE, AMBER)}`;
const bg = (s) => `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${BLUE}"/><stop offset="1" stop-color="${DEEP}"/></linearGradient></defs><rect width="${s}" height="${s}" fill="url(#g)"/>`;
const svg = (s, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">${body}</svg>`;
const out = (name, s, body, w = s) => writeFileSync(name, new Resvg(svg(s, body), { fitTo: { mode: 'width', value: w } }).render().asPng());
const dir = process.argv[2] ?? '.';
out(`${dir}/android-icon-foreground.png`, 1024, mark(512, 512, 1), 512);
out(`${dir}/android-icon-background.png`, 1024, bg(1024), 512);
// Monochrome: cookie with the İ cut out (launcher tints by alpha).
out(`${dir}/android-icon-monochrome.png`, 1024, `<defs><mask id="m"><rect width="1024" height="1024" fill="#fff"/>${glyph(512, 512, 1, '#000', '#000')}</mask></defs><path d="${cookie(512, 512, 300)}" fill="#fff" mask="url(#m)"/>`, 432);
out(`${dir}/icon.png`, 1024, bg(1024) + mark(512, 512, 1.25));
out(`${dir}/splash-icon.png`, 1024, mark(512, 512, 1.5));
out(`${dir}/favicon.png`, 1024, bg(1024) + mark(512, 512, 1.4), 48);
