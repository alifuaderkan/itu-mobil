// Multi-file upload planning + OdevGonder row parsing. Run: node scripts/test-upload.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const load = async (p) => import(`data:text/javascript,${encodeURIComponent(ts.transpileModule(readFileSync(new URL(p, import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText.replace(/^import .*$/gm, ''))}`);
const { parseUploadRows } = await load('../src/api/html.ts');
const { planUpload, isPdfHead, pdfHeadError, extOf } = await load('../src/uploadCheck.ts');

const row = (n, label, ext) => `<tr><td>${label}</td><td><input type="file" name="ctl00$ContentPlaceHolder1$gvOdevDosyaTipleri$ctl0${n}$fuUpload" id="x${n}" /></td><td>*.${ext}</td></tr>`;
const html = `<table>${row(2, 'Rapor', 'pdf')}${row(3, 'Kaynak kod', 'zip')}</table><tr><td>başka</td></tr>`;
const rows = parseUploadRows(html);
assert.deepEqual(rows.map((r) => [r.field.slice(-26), r.exts]), [['gvOdevDosyaTipleri$ctl02$fuUpload'.slice(-26), ['pdf']], ['gvOdevDosyaTipleri$ctl03$fuUpload'.slice(-26), ['zip']]]);
assert.equal(rows[0].label, 'Rapor');
assert.deepEqual(parseUploadRows('<p>kapalı</p>'), []);
// attribute order: name before type
assert.equal(parseUploadRows('<tr><td><input name="a$fuUpload" type="file"></td></tr>')[0].field, 'a$fuUpload');

const f = (name, size = 10) => ({ uri: 'file:///' + name, name, size });
// single file keeps working (one row filled)
assert.deepEqual(planUpload(rows, [f('rapor.pdf')]).map((p) => p.row.field === rows[0].field), [true]);
// several files land on rows in order
const two = planUpload(rows, [f('rapor.PDF'), f('kod.zip')]);
assert.deepEqual(two.map((p) => p.row), [rows[0], rows[1]]);
assert.throws(() => planUpload(rows, [f('a.pdf'), f('b.zip'), f('c.pdf')]), /en çok 2 dosya/);
assert.throws(() => planUpload(rows, [f('kod.zip')]), /yalnız \.pdf/);
assert.throws(() => planUpload(rows, [f('a.pdf', 0)]), /boş/);
assert.throws(() => planUpload(rows, [f('a.pdf', 30e6), f('b.zip', 30e6)]), /50 MB/);
assert.throws(() => planUpload([], [f('a.pdf')]), /kapalı/);
assert.throws(() => planUpload(rows, []), /seçilmedi/);
// a row that lists no extensions accepts anything
assert.equal(planUpload([{ field: 'x', label: '', exts: [] }], [f('a.xyz')]).length, 1);

const enc = (s) => new TextEncoder().encode(s);
assert.ok(isPdfHead(enc('%PDF-1.7')));
assert.ok(!isPdfHead(enc('<html>')));
assert.ok(!isPdfHead(enc('%PD')));
assert.equal(pdfHeadError('a.pdf', enc('%PDF-1.4')), null);
assert.match(pdfHeadError('a.pdf', enc('<html>')), /geçerli bir PDF değil/);
assert.equal(pdfHeadError('a.zip', enc('PK')), null); // only .pdf names are signature-checked
assert.equal(extOf('Rapor.Final.PDF'), 'pdf');
assert.equal(extOf('noext'), '');
console.log('upload ok');
