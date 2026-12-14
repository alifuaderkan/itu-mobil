// ITU web SSO (girisv3) for sites the mobile API doesn't cover (Ninova pages, Kepler/OBS).
// Plain HTTP with the stored creds; the native cookie jar keeps each site's session. See itu-sdk docs/itu-login.md.
import { getCreds } from './auth';
import { hiddenFields, unescapeHtml } from './html';
export { hiddenFields, unescapeHtml };

// A bare/okhttp UA makes ITU sites ignore their auth cookie (login loop). Must look like a real browser.
export const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Mobile Safari/537.36';

export const formBody = (f: Record<string, string>) =>
  Object.entries(f).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');

export async function page(url: string, init: RequestInit = {}) {
  const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, ...(init.headers as object) } });
  return { res, url: res.url };
}

const post = (url: string, f: Record<string, string>) =>
  page(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: formBody(f) });

// Open (or reuse) a session on `host`: GET loginUrl, post the girisv3 form once, follow meta/JS/auto-post hops.
export async function webLogin(loginUrl: string, host: string) {
  let p = await page(loginUrl), posted = false;
  for (let i = 0; i < 8; i++) {
    if (new URL(p.url).host === host) return;
    if (/girisv3.*Error\.aspx/.test(p.url)) throw new Error('ITU girişi hata verdi, tekrar dene');
    const html = await p.res.text();
    const act = /<form[^>]*action="([^"]*)"/.exec(html)?.[1];
    const action = act ? new URL(unescapeHtml(act), p.url).href : p.url;
    if (/tbPassword/.test(html)) {
      if (posted) throw new Error('ITU girişi reddetti (şifre değişmiş olabilir)');
      // The password only ever goes to an ITU host, whatever hops led here.
      if (!/(^|\.)itu\.edu\.tr$/.test(new URL(action).host) || !action.startsWith('https:')) throw new Error('Beklenmeyen giriş adresi, şifre gönderilmedi');
      const creds = await getCreds();
      if (!creds) throw new Error('Tekrar giriş yapmalısın');
      posted = true;
      p = await post(action, { ...hiddenFields(html), ctl00$ContentPlaceHolder1$tbUserName: creds.userName,
        ctl00$ContentPlaceHolder1$tbPassword: creds.password, ctl00$ContentPlaceHolder1$btnLogin: 'Giriş / Login' });
      continue;
    }
    const hop = /http-equiv="refresh"[^>]*url=([^"']+)/i.exec(html) ?? /location(?:\.href)?\s*=\s*['"]([^'"]+)['"]/.exec(html);
    if (hop) { p = await page(new URL(hop[1], p.url).href); continue; }
    if (act && !/type="(text|password)"/i.test(html)) { p = await post(action, hiddenFields(html)); continue; }
    break;
  }
  throw new Error(`${host} girişi tamamlanamadı`);
}
