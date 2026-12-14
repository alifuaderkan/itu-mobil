// Self-check for src/api/html.ts parsers (fixtures shaped like live Ninova HTML, 12-13). Run: node scripts/test-html.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const src = ts.transpileModule(readFileSync(new URL('../src/api/html.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { parseCourses, parseFiles, hiddenFields, parseKart } = await import(`data:text/javascript,${encodeURIComponent(src)}`);
const k = `<li><strong>BLG 223E</strong><ul><li><a id="x" href="/Sinif/19940.120016"><span id="e">CRN: 12472</span></a><script>var t='CRN'</script></li><li><a href="/Sinif/19940.120017">CRN: 12473</a></li></ul></li><li><strong>TUR 101</strong><ul><li><a href="/Sinif/31184.121329">CRN: 10129</a></li></ul></li><a href="/Sinif/31184.121329">dup</a>`;
assert.deepStrictEqual(parseCourses(k), [
  { path: '/Sinif/19940.120016', code: 'BLG 223E', label: 'CRN: 12472' },
  { path: '/Sinif/19940.120017', code: 'BLG 223E', label: 'CRN: 12473' },
  { path: '/Sinif/31184.121329', code: 'TUR 101', label: 'CRN: 10129' }]);
const f = `<table><tr><th>Dosyalar</th></tr><tr> <td> <img src='/images/ds/ikon-pdf.png' /> <a href="/Sinif/31184.121329/DersDosyalari?g6361214">Ali_İhsan_T&#252;rk.pdf</a> </td> <td align="right" style="width: 50px;"> 6 MB </td> <td align="right" style="width: 130px;"> 05 Ekim 2023 18:41 </td> </tr></table>`;
assert.deepStrictEqual(parseFiles(f), [{ href: '/Sinif/31184.121329/DersDosyalari?g6361214', name: 'Ali_İhsan_Türk.pdf', size: '6 MB', date: '05 Ekim 2023 18:41' }]);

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
console.log('html parsers ok');
