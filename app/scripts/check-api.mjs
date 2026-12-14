// Zero-dep self-check: proves the reverse-engineered contract against the LIVE API.
// Run: node scripts/check-api.mjs            (direct)
//      ITU_PROXY=socks5h://host:port node scripts/check-api.mjs   (optional SOCKS proxy if ITU resets your IP)
import assert from 'node:assert';
import { execFileSync } from 'node:child_process';

const BASE = 'https://mobil.itu.edu.tr/v2/service/service.aspx';
const PUBLIC = { Token: 'public@itu.edu.tr', SecurityId: 'public' };

const buildQuery = (p) =>
  Object.keys(p).filter((k) => p[k] !== undefined).sort()
    .map((k) => `${k}=${encodeURIComponent(String(p[k]))}`).join('&');

// unit: sorted, encoded, filtered
assert.equal(buildQuery({ b: 1, a: 2, c: undefined }), 'a=2&b=1');
assert.ok(buildQuery({ Token: 'x@y' }).includes('x%40y'));

// integration: hit the live endpoint (curl so we can route through a proxy if needed)
function get(method, extra = {}) {
  const url = `${BASE}?${buildQuery({ method, ...PUBLIC, Locale: 'tr', ...extra })}`;
  const args = ['-sS', '-m', '30', '-A', 'ITUMobil/4.2.0'];
  if (process.env.ITU_PROXY) args.push('--proxy', process.env.ITU_PROXY);
  args.push(url);
  return JSON.parse(execFileSync('curl', args, { encoding: 'utf8' }));
}

const food = get('GetFoodMenus');
assert.equal(food.StatusCode, 0, 'GetFoodMenus StatusCode');
assert.ok(Array.isArray(food.Yemek) && food.Yemek.length > 0, 'food list');
console.log(`✓ GetFoodMenus: ${food.Baslik} (${food.Tarih}) — ${food.Yemek.length} items`);

const markers = get('GetMarkerList');
assert.ok(Array.isArray(markers.MarkerTypeList) && markers.MarkerTypeList.length > 0, 'marker types');
console.log(`✓ GetMarkerList: ${markers.MarkerTypeList.length} marker types`);

console.log('All checks passed.');
