// Ring tracking math: snap GPS fixes to the campus loop, glide between fixes, ETA to the next stops. Pure, no React.
// Route data: src/ringRoute.json (OpenStreetMap contributors, ODbL, simplified). Algorithm tested in scripts/test-ring.mjs.
export type LatLng = [number, number];
export type Stop = { ad: string; enlem: number; boylam: number };
export type RouteData = { hat: LatLng[]; duraklar: Stop[] };
export type Route = { xy: [number, number][]; bas: number[]; uz: number[]; yon: number[]; L: number };
export type Net = { routes: Route[]; stopS: Record<string, number[]>[]; stops: Stop[]; cos: number };
type Cand = { d: number; s: number; k: number };
export type Fix = { t: number; lat: number; lon: number; speed: number }; // t seconds, speed km/h
export type Tracked = {
  matched: boolean; h: number; s: number; dev: number; lat: number; lon: number; // s: metres along the loop (mod L)
  t: number; speed: number; avg: number; // speed: last reported m/s, avg: moving average of moving samples
};
export type TrackState = { h: number; s: number; t: number; lost: number; heading: number | null; hist: { t: number; x: number; y: number }[]; speeds: number[] };
export type Eta = { ad: string; m: number; sn: number };

export const LIMIT = 40;        // farther than this from the line: show the raw fix
export const BACK = 30;         // GPS jitter this far backwards is ignored (position stays)
export const AHEAD_FIXED = 60;  // allowed progress between fixes: this + AHEAD_SPEED * dt
export const AHEAD_SPEED = 16;
export const FORGET = 240;      // seconds without a fix: search the whole loop again
export const LOST_MAX = 3;
export const DIR_PENALTY = 30;  // metres added for a segment against the vehicle's heading
export const DEFAULT_SPEED = 6.25; // m/s (0.16 s/m)
const M = 111320;

const rad = (d: number) => (d * Math.PI) / 180;
const angDiff = (a: number, b: number) => Math.abs(((a - b + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);

function makeRoute(xy: [number, number][]): Route {
  const N = xy.length, uz: number[] = [], yon: number[] = [], bas = [0];
  for (let k = 0; k < N; k++) {
    const [x1, y1] = xy[k], [x2, y2] = xy[(k + 1) % N];
    uz.push(Math.hypot(x2 - x1, y2 - y1)); yon.push(Math.atan2(x2 - x1, y2 - y1)); bas.push(bas[k] + uz[k]);
  }
  return { xy, uz, yon, bas, L: bas[N] };
}

export const toXY = (net: Pick<Net, 'cos'>, lat: number, lon: number): [number, number] => [lon * M * net.cos, lat * M];
export const toLatLng = (net: Pick<Net, 'cos'>, x: number, y: number): LatLng => [y / M, x / (M * net.cos)];

// Local minima of the distance to the line = one candidate per pass of the road (far segments are no candidates).
export function candidates(r: Route, x: number, y: number, limit = LIMIT): Cand[] {
  const N = r.xy.length, D: (Cand | null)[] = new Array(N).fill(null);
  for (let k = 0; k < N; k++) {
    const [x1, y1] = r.xy[k], [x2, y2] = r.xy[(k + 1) % N];
    if (x < Math.min(x1, x2) - limit || x > Math.max(x1, x2) + limit || y < Math.min(y1, y2) - limit || y > Math.max(y1, y2) + limit) continue;
    const dx = x2 - x1, dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1e-9)));
    const d = Math.hypot(x1 + t * dx - x, y1 + t * dy - y);
    if (d <= limit) D[k] = { d, s: r.bas[k] + t * r.uz[k], k };
  }
  const out: Cand[] = [];
  for (let k = 0; k < N; k++) {
    const c = D[k]; if (!c) continue;
    const p = D[(k + N - 1) % N], n = D[(k + 1) % N];
    if ((!p || c.d <= p.d + 1e-9) && (!n || c.d < n.d - 1e-9)) out.push(c);
  }
  return out;
}

export function pointAt(r: Route, s: number): [number, number] {
  s = ((s % r.L) + r.L) % r.L;
  let lo = 0, hi = r.uz.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (r.bas[m] <= s) lo = m; else hi = m - 1; }
  const [x1, y1] = r.xy[lo], [x2, y2] = r.xy[(lo + 1) % r.xy.length], f = Math.min(s - r.bas[lo], r.uz[lo]) / (r.uz[lo] || 1);
  return [x1 + (x2 - x1) * f, y1 + (y2 - y1) * f];
}

// Both travel directions of the loop (the ring runs it both ways) + each stop's position(s) along each.
export function buildNet(data: RouteData): Net {
  const cos = Math.cos(rad(data.hat.reduce((a, p) => a + p[0], 0) / data.hat.length));
  const pts = data.hat.map(([la, lo]) => toXY({ cos }, la, lo));
  const routes = [makeRoute(pts), makeRoute([...pts].reverse())];
  const stopS = routes.map((r) => {
    const o: Record<string, number[]> = {};
    for (const st of data.duraklar) {
      const [x, y] = toXY({ cos }, st.enlem, st.boylam);
      const ss: number[] = [];
      for (const c of candidates(r, x, y, 60).sort((a, b) => a.d - b.d)) // nearest first; passes within 80 m count as one
        if (ss.every((s) => Math.min(Math.abs(s - c.s), r.L - Math.abs(s - c.s)) > 80)) ss.push(c.s);
      o[st.ad] = ss;
    }
    return o;
  });
  return { routes, stopS, stops: data.duraklar, cos };
}

const heading = (hist: TrackState['hist'], t: number, x: number, y: number, prev: number | null) => {
  for (let i = hist.length - 1; i >= 0; i--) {
    const p = hist[i];
    if (t - p.t > 60) break;
    if (Math.hypot(x - p.x, y - p.y) >= 15) return Math.atan2(x - p.x, y - p.y);
  }
  return prev;
};

const dirOk = (r: Route, k: number, h: number | null) => h === null || angDiff(r.yon[k], h) <= Math.PI / 2;

// One GPS fix → snapped position. `prev` is the vehicle's state from the last call (undefined for the first fix).
export function track(net: Net, prev: TrackState | undefined, fix: Fix): { state: TrackState; res: Tracked } {
  const [x, y] = toXY(net, fix.lat, fix.lon), v = Math.max(0, fix.speed) / 3.6;
  const hist = (prev?.hist ?? []).filter((p) => fix.t - p.t <= 120);
  const head = heading(hist, fix.t, x, y, prev?.heading ?? null);
  hist.push({ t: fix.t, x, y });
  const speeds = [...(prev?.speeds ?? []), ...(v > 1 ? [v] : [])].slice(-6);
  const avg = speeds.length ? speeds.reduce((a, b) => a + b, 0) / speeds.length : DEFAULT_SPEED;
  const dt = prev ? fix.t - prev.t : -1;
  let h = -1, s = 0, abs = 0, dev = 0, back = false;
  const keep = prev && dt >= 0 && dt <= FORGET && prev.lost < LOST_MAX;
  if (keep) {
    const r = net.routes[prev.h], s0m = ((prev.s % r.L) + r.L) % r.L, far = Math.min(r.L / 2, AHEAD_FIXED + AHEAD_SPEED * dt);
    let best = Infinity;
    for (const c of candidates(r, x, y)) {
      let ds = (((c.s - s0m) % r.L) + r.L) % r.L;
      if (ds > r.L - BACK) ds -= r.L;
      if (ds < -BACK || ds > far) continue; // no jumps backwards, none beyond what the vehicle could drive
      const pen = c.d + 0.005 * Math.max(0, ds);
      if (pen < best) { best = pen; h = prev.h; s = c.s; dev = c.d; back = ds < 0; abs = prev.s + Math.max(0, ds); }
    }
    if (h < 0 && head !== null) { // turned around: the other direction, if its heading agrees
      const h2 = 1 - prev.h, r2 = net.routes[h2];
      for (const c of candidates(r2, x, y)) if (dirOk(r2, c.k, head) && c.d < best) { best = c.d; h = h2; s = c.s; abs = c.s; dev = c.d; back = false; }
    }
  } else {
    let best = Infinity;
    net.routes.forEach((r, hh) => { for (const c of candidates(r, x, y)) {
      const m = c.d + (dirOk(r, c.k, head) ? 0 : DIR_PENALTY);
      if (m < best) { best = m; h = hh; s = c.s; abs = c.s; dev = c.d; }
    } });
  }
  const base = { t: fix.t, heading: head, hist, speeds };
  if (h < 0) { // nothing within LIMIT of the line (or outside the window): raw fix, marked
    return { state: { h: prev?.h ?? 0, s: prev?.s ?? 0, lost: (prev?.lost ?? 0) + 1, ...base, t: prev?.t ?? fix.t },
      res: { matched: false, h: prev?.h ?? 0, s: prev?.s ?? 0, dev: 0, lat: fix.lat, lon: fix.lon, t: fix.t, speed: v, avg } };
  }
  const r = net.routes[h];
  if (back) { s = ((prev!.s % r.L) + r.L) % r.L; abs = prev!.s; } // jitter: stay where we were
  const [px, py] = pointAt(r, s), [lat, lon] = toLatLng(net, px, py);
  if (back) dev = Math.hypot(px - x, py - y);
  return { state: { h, s: abs, t: fix.t, lost: 0, heading: head, hist, speeds }, res: { matched: true, h, s: ((s % r.L) + r.L) % r.L, dev, lat, lon, t: fix.t, speed: v, avg } };
}

// Where the vehicle is `now` seconds: glide along the line at the last reported speed (capped: stale data must not run away).
export function glide(net: Net, res: Tracked, now: number, maxSec = 20, maxM = 250): LatLng {
  if (!res.matched) return [res.lat, res.lon];
  const ds = Math.min(Math.max(0, now - res.t), maxSec) * res.speed;
  const [x, y] = pointAt(net.routes[res.h], res.s + Math.min(ds, maxM));
  return toLatLng(net, x, y);
}

// Next stops ahead on the loop: distance along the route / moving-average speed (a learned tempo table can replace the speed later).
export function nextStops(net: Net, res: Tracked, n = 3, maxM = 4000): Eta[] {
  if (!res.matched) return [];
  const r = net.routes[res.h], v = Math.min(12, Math.max(2, res.avg || DEFAULT_SPEED));
  const out: Eta[] = [];
  for (const st of net.stops) {
    let m = Infinity;
    for (const ds of net.stopS[res.h][st.ad] ?? []) { let a = (((ds - res.s) % r.L) + r.L) % r.L; if (a > r.L - 15) a = 0; m = Math.min(m, a); }
    if (m <= maxM) out.push({ ad: st.ad, m, sn: m / v });
  }
  return out.sort((a, b) => a.m - b.m).slice(0, n);
}

export const fmtEta = (sn: number) => (sn < 45 ? 'şimdi' : `${Math.round(sn / 60)} dk`);
