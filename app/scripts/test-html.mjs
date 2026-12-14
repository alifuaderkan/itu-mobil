// Self-check for src/api/html.ts parsers (fixtures shaped like live Ninova HTML, 12-13). Run: node scripts/test-html.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const src = ts.transpileModule(readFileSync(new URL('../src/api/html.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { parseCourses, parseFiles, hiddenFields, parseKart, parseBoard, parseThread, trDate, splitLinks, parseTL, parseTables, parseCalendar } = await import(`data:text/javascript,${encodeURIComponent(src)}`);
const k = `<li><strong>BLG 223E</strong><ul><li><a id="x" href="/Sinif/19940.120016"><span id="e">CRN: 12472</span></a><script>var t='CRN'</script></li><li><a href="/Sinif/19940.120017">CRN: 12473</a></li></ul></li><li><strong>TUR 101</strong><ul><li><a href="/Sinif/31184.121329">CRN: 10129</a></li></ul></li><a href="/Sinif/31184.121329">dup</a>`;
assert.deepStrictEqual(parseCourses(k), [
  { path: '/Sinif/19940.120016', code: 'BLG 223E', label: 'CRN: 12472' },
  { path: '/Sinif/19940.120017', code: 'BLG 223E', label: 'CRN: 12473' },
  { path: '/Sinif/31184.121329', code: 'TUR 101', label: 'CRN: 10129' }]);
const f = `<table><tr><th>Dosyalar</th></tr><tr> <td> <img src='/images/ds/ikon-pdf.png' /> <a href="/Sinif/31184.121329/DersDosyalari?g6361214">Ali_İhsan_T&#252;rk.pdf</a> </td> <td align="right" style="width: 50px;"> 6 MB </td> <td align="right" style="width: 130px;"> 05 Ekim 2023 18:41 </td> </tr></table>`;
assert.deepStrictEqual(parseFiles(f), [{ href: '/Sinif/31184.121329/DersDosyalari?g6361214', name: 'Ali_İhsan_Türk.pdf', size: '6 MB', date: '05 Ekim 2023 18:41', kind: 'pdf' }]);

assert.deepStrictEqual(hiddenFields('<input type="hidden" name="hfAppName" value="&#214;&#287;renci&#32;Bilgi" />'), { hfAppName: 'Öğrenci Bilgi' });
const kk = `<span class="text_red"><em class="fa fa-id-card"></em>&nbsp;KART NO&nbsp;&nbsp;5******E</span>
<table><tr><td nowrap style="text-align:right">
  YEMEKHANE BAKİYE:
</td><td width="100%">
  12,50 &#x20BA;
</td></tr><tr><td nowrap>BAKİYE BEKLEYEN:</td><td>0,00 &#x20BA;</td></tr></table>
<form id="FORM_PARA_YUKLEME" method="post" action="/Kart/Odeme"><input type="hidden" name="ID" value="56182,0" /><input type="hidden" name="ID_HASH" value="XkI6IP2FB&#x2B;Y=" />
<input type="text" name="TUTAR" value="0.00" /><input name="__RequestVerificationToken" type="hidden" value="tok" /></form>`;
assert.deepStrictEqual(parseKart(kk), { cardNo: '5******E', rows: [['YEMEKHANE BAKİYE', '12,50 ₺'], ['BAKİYE BEKLEYEN', '0,00 ₺']],
  form: { ID: '56182,0', ID_HASH: 'XkI6IP2FB+Y=', __RequestVerificationToken: 'tok' } });
// Message board / thread (shape from live Ninova, 12-14; names and text made up).
const board = `<table cellspacing="0" rules="all" border="1" id="ctl00_ContentPlaceHolder1_gvMesajPanosuBasliklari" style="width:100%;">
<tr><th align="left" scope="col">Mesaj Başlığı</th><th align="left" scope="col">Son Mesaj</th></tr><tr>
<td> <strong><a href='/Sinif/1.2/MesajPanosu/145906'> DERS SINIFI</a></strong><br /> Dersimiz 203&#39;te... </td><td style="width:140px;">\r\n <strong>Ayşe Yılmaz </strong><br />\r\n 30 Eylül 2026 19:16\r\n </td>
</tr><tr><td> <strong><a href='/Sinif/1.2/MesajPanosu/147603'> whatsapp grubu</a></strong><br /> https://chat.whatsapp.com/X?a=1&amp;b=2 </td><td style="width:140px;"> <strong>Ali Veli </strong><br /> 20 Ekim 2026 12:12 </td></tr></table>`;
assert.deepStrictEqual(parseBoard(board), [
  { href: '/Sinif/1.2/MesajPanosu/145906', title: 'DERS SINIFI', preview: "Dersimiz 203'te...", author: 'Ayşe Yılmaz', date: '30 Eylül 2026 19:16' },
  { href: '/Sinif/1.2/MesajPanosu/147603', title: 'whatsapp grubu', preview: 'https://chat.whatsapp.com/X?a=1&b=2', author: 'Ali Veli', date: '20 Ekim 2026 12:12' }]);
const thread = `<table class="data" style="width: 760px;"><tbody><tr><th>Gönderen </th><th>Mesaj </th></tr>
<tr><td style="width: 135px;"> Ayşe Yılmaz <br /> 30 Eylül 2026 19:16 </td><td> <p>Merhaba arkadaşlar,</p> <p>Dersimiz 203&#39;te.</p> </td></tr>
<tr><td valign="top"> <br /> <strong>Mesaj &nbsp;</strong> </td><td> <textarea name="ctl00$ContentPlaceHolder1$txtMesaj"></textarea> </td></tr></tbody></table>`;
assert.deepStrictEqual(parseThread(thread), [{ author: 'Ayşe Yılmaz', date: '30 Eylül 2026 19:16', text: "Merhaba arkadaşlar,\nDersimiz 203'te." }]);
// Embedded links survive any label/URL; unsafe schemes and stray control chars don't become links.
const body = (html) => splitLinks(parseThread(thread.replace('<p>Dersimiz 203&#39;te.</p>', html))[0].text);
assert.deepStrictEqual(body(`<p><a href="https://x.sharepoint.com/:v:/a?b=c d&amp;e=1">Kayıt [26-30] (final).mp4</a> ve <a href='https://en.wikipedia.org/wiki/Foo_(bar)'>wiki]</a>.</p>`), [
  { text: 'Merhaba arkadaşlar,\n' }, { text: 'Kayıt [26-30] (final).mp4', href: 'https://x.sharepoint.com/:v:/a?b=cd&e=1' },
  { text: ' ve ' }, { text: 'wiki]', href: 'https://en.wikipedia.org/wiki/Foo_(bar)' }, { text: '.' }]);
assert.deepStrictEqual(body(`<p><a href="javascript:alert(1)">tıkla</a> <a href="https://a.com/x"></a> \u0001x\u0002y\u0003</p>`), [
  { text: 'Merhaba arkadaşlar,\ntıkla ' }, { text: 'https://a.com/x', href: 'https://a.com/x' }, { text: ' xy' }]);
assert.deepStrictEqual(splitLinks('bkz. https://en.wikipedia.org/wiki/Foo_(bar). ve (https://a.com/b) mail: a.b@itu.edu.tr'), [
  { text: 'bkz. ' }, { text: 'https://en.wikipedia.org/wiki/Foo_(bar)', href: 'https://en.wikipedia.org/wiki/Foo_(bar)' }, { text: '. ve (' },
  { text: 'https://a.com/b', href: 'https://a.com/b' }, { text: ') mail: ' }, { text: 'a.b@itu.edu.tr', href: 'mailto:a.b@itu.edu.tr' }]);
assert.strictEqual(trDate('30 Eylül 2026 19:16'), new Date(2026, 8, 30, 19, 16).getTime());
assert.deepStrictEqual(['150', '150,5', '150.50', ' 50 ', '1.000', '1.000,50', '50abc', '', ',5'].map(parseTL), [150, 150.5, 150.5, 50, NaN, NaN, NaN, NaN, NaN]);
// parseTables: portal yurt debt table (fake data, shaped like the ASP.NET repeater). Tags stripped, &nbsp; → space.
const yurt = `<table><tr><th>Dekont Y&#252;kleme</th><th>Bor&#231; Tipi</th><th>Kalan</th><th>Durum</th></tr>
  <tr><td><a href="x">Belge Detay&#305;</a></td><td>Ayl&#305;k &#214;deme</td><td>100,00&nbsp;TL</td><td><span>&#214;denmedi</span></td></tr>
  <tr><td></td><td></td><td></td><td></td></tr></table>`;
assert.deepStrictEqual(parseTables(yurt), [{
  headers: ['Dekont Yükleme', 'Borç Tipi', 'Kalan', 'Durum'],
  rows: [['Belge Detayı', 'Aylık Ödeme', '100,00 TL', 'Ödenmedi']],
}]);
// Academic calendar: h4 per table, section rows ("…", "Tarih", "Kalan Gün"), past = "geçti". Shape from takvim.sis 12-14.
const cal = `<h4>2026-2027 Lisans Akademik Takvimi</h4><table><tr><td class="tablo-baslik" >Güz Dönemi</td><td class="tablo-baslik" >Tarih</td><td class="tablo-baslik" >Kalan Gün</td></tr><tr><td>Ara Tatil</td><td>16  - 20 Kasım 2026 </td><td>24 gün geçti</td></tr><tr><td>Final Sınavları</td><td>21  - 25 Aralık 2026 </td><td><font color="#FF0000">7 gün kaldı</font></td></tr></table><h4>Boş</h4><table><tr><td class="tablo-baslik">X</td><td class="tablo-baslik">Tarih</td><td>Kalan Gün</td></tr></table>`;
assert.deepStrictEqual(parseCalendar(cal), [{ title: '2026-2027 Lisans Akademik Takvimi', rows: [
  { section: 'Güz Dönemi', event: 'Ara Tatil', date: '16 - 20 Kasım 2026', left: '24 gün geçti', past: true },
  { section: 'Güz Dönemi', event: 'Final Sınavları', date: '21 - 25 Aralık 2026', left: '7 gün kaldı', past: false }] }]);
console.log('html parsers ok');
