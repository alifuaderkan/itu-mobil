// Hall-list PDF search on a synthetic PDF (no real data). Run: node scripts/test-exam-seat.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { zlibSync } from 'fflate';
const src = ts.transpileModule(readFileSync(new URL('../src/examSeat.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  .replace(/from 'fflate'/, `from ${JSON.stringify(import.meta.resolve('fflate'))}`);
const { pdfPages, findSeats, hasDigits, validNo, allowedUrl, pdfLinks, contentText } = await import(`data:text/javascript,${encodeURIComponent(src)}`);

const enc = (s) => new TextEncoder().encode(s);
const cat = (...p) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
const stream = (content, flate) => { const body = flate ? zlibSync(enc(content)) : enc(content);
  return cat(enc(`<< /Length ${body.length}${flate ? ' /Filter /FlateDecode' : ''} >>\nstream\n`), body, enc('\nendstream\n')); };
const row = (y, n, no, name) => `BT 1 0 0 1 40 ${y} Tm (${n}) Tj 1 0 0 1 80 ${y} Tm (${no}) Tj 1 0 0 1 160 ${y} Tm [(${name.slice(0, 2)}) -300 (${name.slice(2)})] TJ ET\n`;
const p1 = 'BT (Building: Muhendislik \\(MED\\)) Tj 0 -14 Td (Classroom: A14) Tj ET\n' + row(700, 1, '110200001', 'Ali Veli') + row(686, 2, '110200002', 'Ayse Can') + row(672, 37, '110200037', 'Can Yildiz');
const p2 = 'BT (Building: Insaat \\(INS\\)) Tj ET BT (Classroom: B2) Tj ET\n' + row(700, 5, '110200005', 'Zeynep Su');
const p3 = row(700, 6, '110200006', 'Devam Eden'); // continuation page, no header → inherits B2
const pdf = cat(enc('%PDF-1.4\n1 0 obj\n'), stream(p1, true), enc('2 0 obj\n'), stream(p2, true), enc('3 0 obj\n'), stream(p3, false), enc('%%EOF'));

const pages = pdfPages(pdf);
assert.equal(pages.length, 3);
assert.ok(hasDigits(pages));
assert.deepEqual(findSeats(pages, '110200037'), [{ page: 1, building: 'Muhendislik (MED)', room: 'A14', order: 37 }]);
assert.deepEqual(findSeats(pages, '110200005'), [{ page: 2, building: 'Insaat (INS)', room: 'B2', order: 5 }]);
assert.deepEqual(findSeats(pages, '110200006'), [{ page: 3, building: 'Insaat (INS)', room: 'B2', order: 6 }]); // inherited header
assert.deepEqual(findSeats(pages, '999999999'), []);
assert.equal(contentText('[(Ab) -300 (cd) 10 (e)] TJ').trim(), 'Ab cde');
assert.equal(contentText('<4142> Tj').trim(), 'AB');
assert.equal(contentText('(a\\051\\n) Tj').trim(), 'a)');
// image-only / glyph-id PDFs: nothing readable → hasDigits false
assert.ok(!hasDigits(pdfPages(cat(enc('%PDF-1.4\n'), stream('BT <0001 0002 0003> Tj ET', true)))));
assert.deepEqual(pdfPages(enc('%PDF-1.4 not really')), []);

assert.ok(validNo('110200037') && !validNo('1102') && !validNo('11020003x'));
assert.ok(allowedUrl('https://econ.itu.edu.tr/x.pdf') && allowedUrl('https://itu.edu.tr/a'));
for (const bad of ['http://econ.itu.edu.tr/x.pdf', 'https://evil.com/itu.edu.tr', 'https://itu.edu.tr.evil.com/x', 'https://ninova.itu.edu.tr/x', 'file:///etc/passwd', 'junk'])
  assert.equal(allowedUrl(bad), null, bad);
assert.deepEqual(pdfLinks('<a href="/a/b.pdf?x=1&amp;y=2">1</a><a href="https://evil.com/c.pdf">2</a><a href="d.html">3</a><a href="/a/b.pdf?x=1&y=2">dup</a>', 'https://econ.itu.edu.tr/duyuru/s1'),
  ['https://econ.itu.edu.tr/a/b.pdf?x=1&y=2']);
console.log('exam seat ok');
