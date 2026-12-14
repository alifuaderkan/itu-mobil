// Kampüs Kart (kampuskart.itu.edu.tr, Utarit). Login: /User/LoginITU → girisv3 → back (same SSO walker as Ninova/OBS).
// Top-up is a form POST to /Kart/Odeme that lands on Akbank's 3D page; we hand that POST to a WebView and never touch card data.
import { parseKart } from './html';
import { formBody, page, webLogin } from './web';

export const KK = 'https://kampuskart.itu.edu.tr';

export async function kartHome() {
  let p = await page(`${KK}/`);
  if (/\/User\/Log/i.test(p.url)) {
    await webLogin(`${KK}/User/LoginITU`, 'kampuskart.itu.edu.tr');
    p = await page(`${KK}/`);
  }
  const k = parseKart(await p.res.text());
  if (!k.form.__RequestVerificationToken) throw new Error('Kampüs Kart oturumu açılamadı');
  return k;
}

// WebView source for "Yemekhane Karta Para Yükleme" with a fresh antiforgery token. amount in TL.
export async function topUpRequest(amount: number) {
  const { form } = await kartHome();
  const min = parseFloat(form.YUKLEME_MIN || '0');
  if (!(amount > 0) || amount < min) throw new Error(`En az ${min.toFixed(2)} ₺ yüklenebilir`);
  return {
    uri: `${KK}/Kart/Odeme`, method: 'POST' as const,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formBody({ ...form, ISLEM: 'ParaYukle', TALEP_NEDEN_ID: '', TUTAR: amount.toFixed(2) }),
  };
}
