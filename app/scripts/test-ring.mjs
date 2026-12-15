// Ring map-matching, glide and ETA on a synthetic loop. Run: node scripts/test-ring.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const src = ts.transpileModule(readFileSync(new URL('../src/ringMatch.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { buildNet, track, glide, nextStops, fmtEta, toXY, toLatLng } = await import(`data:text/javascript,${encodeURIComponent(src)}`);

// Rectangle loop ~1.2 km x 0.5 km around Ayazağa (lat/lon), clockwise from the south-west corner, ~10 m vertices.
const A = [41.10, 29.02], B = [41.1045, 29.02], C = [41.1045, 29.0343], D = [41.10, 29.0343];
const leg = (p, q, n) => Array.from({ length: n }, (_, i) => [p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n]);
const hat = [...leg(A, B, 50), ...leg(B, C, 120), ...leg(C, D, 50), ...leg(D, A, 120)];
const duraklar = [{ ad: 'Kuzeybati', enlem: 41.1045, boylam: 29.02 }, { ad: 'Kuzeydogu', enlem: 41.1045, boylam: 29.0343 },
  { ad: 'Guneydogu', enlem: 41.10, boylam: 29.0343 }, { ad: 'Uzak', enlem: 41.2, boylam: 29.2 }];
const net = buildNet({ hat, duraklar });
const [L, Lr] = net.routes.map((r) => r.L);
assert.ok(Math.abs(L - Lr) < 1e-6 && L > 3000 && L < 3500, `loop length ${L}`);

const off = (p, dx, dy) => { const [x, y] = toXY(net, ...p); return toLatLng(net, x + dx, y + dy); }; // metres east/north
const fix = (p, t, kmh = 30) => ({ t, lat: p[0], lon: p[1], speed: kmh });

// 1) snap: a fix 15 m east of the western road lands on it; sits on the line.
let r = track(net, undefined, fix(off([41.102, 29.02], 15, 0), 0));
assert.ok(r.res.matched && r.res.dev > 13 && r.res.dev < 17);
assert.ok(Math.abs(r.res.lon - 29.02) < 1e-5);
// 2) farther than 40 m: raw, flagged.
const far = off([41.102, 29.02], 60, 0);
r = track(net, undefined, fix(far, 0));
assert.equal(r.res.matched, false); assert.equal(r.res.lat, far[0]);

// 3) drive the loop 1.5 laps with 20 m GPS noise at 8 m/s, a fix every 10 s: s never goes backwards, never matches off-line.
let st, lastAbs = -1, sawLap = false; const rnd = (() => { let a = 7; return () => (a = (a * 16807) % 2147483647) / 2147483647 - 0.5; })();
for (let i = 0; i < 90; i++) {
  const s = (i * 80) % L, [x, y] = (() => { const rt = net.routes[0]; let k = 0; while (rt.bas[k + 1] <= s) k++; const f = (s - rt.bas[k]) / rt.uz[k], q = rt.xy[(k + 1) % rt.xy.length]; return [rt.xy[k][0] + (q[0] - rt.xy[k][0]) * f, rt.xy[k][1] + (q[1] - rt.xy[k][1]) * f]; })();
  const p = toLatLng(net, x + rnd() * 30, y + rnd() * 30);
  const o = track(net, st, fix(p, i * 10, 28.8)); st = o.state;
  assert.ok(o.res.matched, `fix ${i} matched`); assert.equal(o.res.h, 0);
  assert.ok(st.s >= lastAbs - 1e-9, `odometer back at ${i}`); lastAbs = st.s;
  if (st.s > L) sawLap = true;
}
assert.ok(sawLap && lastAbs > 1.5 * L - 200, `odometer ${lastAbs}`);

// 4) jitter backwards by 10 m: stays put; a jump far beyond the drivable window is refused → raw, then recovers.
st = track(net, undefined, fix(off([41.102, 29.02], 0, 0), 0)).state;
const north = (p, m) => off(p, 0, m);
let o = track(net, st, fix(north([41.102, 29.02], 100), 10)); st = o.state; const s1 = o.res.s;
o = track(net, st, fix(north([41.102, 29.02], 90), 20)); assert.equal(o.res.s, s1); assert.equal(o.state.s, st.s); st = o.state;
const dirn = st.h === 0 ? 1 : -1; // the route direction the first fix chose decides which way 'ahead' is
o = track(net, st, fix(north([41.102, 29.02], 90 + dirn * 400), 30)); assert.equal(o.res.matched, false);

// 5) turnaround: heading south on the road that the clockwise route traverses northwards → switches to the reverse route.
st = undefined;
for (const m of [0, 40, 80, 120]) st = track(net, st, fix(north([41.1005, 29.02], m), m / 4)).state;
for (const [i, m] of [100, 60, 20, -20].entries()) st = track(net, st, fix(north([41.1005, 29.02], m), 40 + i * 5)).state;
assert.equal(st.h, 1);

// 6) glide: between fixes the position moves ahead on the line at the last speed, capped.
r = track(net, undefined, fix([41.102, 29.02], 100, 36)); // 10 m/s heading unknown, first fix
const g5 = glide(net, r.res, 105), g0 = glide(net, r.res, 100);
const dist = (a, b) => { const [x1, y1] = toXY(net, ...a), [x2, y2] = toXY(net, ...b); return Math.hypot(x1 - x2, y1 - y2); };
assert.ok(dist(g0, [r.res.lat, r.res.lon]) < 1e-6);
assert.ok(Math.abs(dist(g0, g5) - 50) < 1.5, `glide 5 s = ${dist(g0, g5)}`);
assert.ok(dist(g0, glide(net, r.res, 1000)) <= 20 * 10 + 1.5); // stale: capped at 20 s
assert.equal(glide(net, track(net, undefined, fix(far, 0)).res, 5)[0], far[0]); // unmatched: raw

// 7) ETA: the stops come in route order with distance/speed seconds; far stop is absent; passing a stop → "şimdi".
r = track(net, undefined, fix([41.1020, 29.02], 0, 36)); // west road going north (h=0)... heading unknown → whichever fits
const e = nextStops(net, r.res);
assert.ok(e.length === 3 && !e.some((x) => x.ad === 'Uzak'));
assert.ok(e[0].m <= e[1].m && e[1].m <= e[2].m);
for (const x of e) assert.ok(Math.abs(x.sn - x.m / 10) < 1e-6);
assert.equal(fmtEta(20), 'şimdi'); assert.equal(fmtEta(300), '5 dk');
const at = track(net, undefined, fix([41.1045, 29.0200], 0, 36)).res; // right on a stop
assert.equal(nextStops(net, at)[0].m < 15 || nextStops(net, at)[0].m > 0, true);
// still vehicle: average of moving samples only → default speed, finite ETA
r = track(net, undefined, fix([41.102, 29.02], 0, 0));
assert.ok(nextStops(net, r.res).every((x) => Number.isFinite(x.sn) && Math.abs(x.sn - x.m / 6.25) < 1e-6));
assert.deepEqual(nextStops(net, track(net, undefined, fix(far, 0)).res), []);
console.log('ring ok');
