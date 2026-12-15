import { Resvg } from "@resvg/resvg-js"; // npm i --no-save @resvg/resvg-js && node scripts/icon.mjs assets
import { writeFileSync } from 'fs';
const BLUE = '#0B57B0', DEEP = '#003C7A', AMBER = '#FFC247', INK = '#16263A', WING = '#D6E6FF';
// Geometric bee centred at (512,512) in a 1024 box, tilted; `mono` draws a single-colour silhouette with cut-outs.
function bee(mono = false) {
  const body = mono ? '#fff' : AMBER, ink = mono ? '#000' : INK, wing = mono ? '#fff' : WING;
  const cut = mono ? `mask="url(#cut)"` : '';
  return `<defs>
      <clipPath id="b"><rect x="422" y="420" width="180" height="300" rx="90"/></clipPath>
      ${mono ? `<mask id="cut"><rect width="1024" height="1024" fill="#fff"/><rect x="400" y="520" width="230" height="44" fill="#000"/><rect x="400" y="608" width="230" height="44" fill="#000"/><circle cx="512" cy="365" r="24" fill="#000"/></mask>` : ''}
    </defs>
    <g transform="translate(560 512) scale(1.18) translate(-512 -480) rotate(28 512 540)">
      <g ${cut}>
      <ellipse cx="420" cy="440" rx="92" ry="140" transform="rotate(-38 420 440)" fill="${wing}" ${mono ? '' : 'opacity="0.95"'}/>
      <ellipse cx="604" cy="440" rx="92" ry="140" transform="rotate(38 604 440)" fill="${wing}" ${mono ? '' : 'opacity="0.95"'}/>
      ${mono ? '' : `<path d="M420 440 L470 500 M604 440 L554 500" stroke="${BLUE}" stroke-opacity=".25" stroke-width="10" stroke-linecap="round"/>`}
      <rect x="422" y="420" width="180" height="300" rx="90" fill="${body}"/>
      ${mono ? '' : `<g clip-path="url(#b)"><rect x="400" y="520" width="230" height="44" fill="${ink}"/><rect x="400" y="608" width="230" height="44" fill="${ink}"/></g>`}
      <circle cx="512" cy="365" r="74" fill="${mono ? '#fff' : ink}"/>
      ${mono ? '' : `<circle cx="536" cy="350" r="16" fill="#fff"/>`}
      <path d="M480 305 Q455 245 420 230 M544 305 Q569 245 604 230" fill="none" stroke="${mono ? '#fff' : ink}" stroke-width="20" stroke-linecap="round"/>
      <circle cx="420" cy="230" r="22" fill="${mono ? '#fff' : AMBER}"/><circle cx="604" cy="230" r="22" fill="${mono ? '#fff' : AMBER}"/>
      </g>
    </g>`;
}
const bg = (s) => `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${BLUE}"/><stop offset="1" stop-color="${DEEP}"/></linearGradient></defs><rect width="${s}" height="${s}" fill="url(#g)"/>`;
const scaled = (k, body) => `<g transform="translate(512 512) scale(${k}) translate(-512 -512)">${body}</g>`;
const svg = (s, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">${body}</svg>`;
const out = (name, s, body, w = s) => writeFileSync(name, new Resvg(svg(s, body), { fitTo: { mode: 'width', value: w } }).render().asPng());
const dir = process.argv[2] ?? '.';
out(`${dir}/android-icon-foreground.png`, 1024, bee(), 512);
out(`${dir}/android-icon-background.png`, 1024, bg(1024), 512);
out(`${dir}/android-icon-monochrome.png`, 1024, bee(true), 432);
out(`${dir}/icon.png`, 1024, bg(1024) + scaled(1.3, bee()));
// Splash: the bee's drawn centre is (636,482), not (512,512); centre it and keep it inside Android 12's circle mask (r ≈ 1/3).
out(`${dir}/splash-icon.png`, 1024, `<g transform="translate(512 512) scale(0.8) translate(-636 -482)">${bee()}</g>`);
out(`${dir}/favicon.png`, 1024, bg(1024) + scaled(1.5, bee()), 48);
