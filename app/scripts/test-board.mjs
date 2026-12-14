// Self-check for src/boardView.ts. Run: node scripts/test-board.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const src = ts.transpileModule(readFileSync(new URL('../src/boardView.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { organize, courseCounts, seedSeen, pruneSeen, fold } = await import(`data:text/javascript,${encodeURIComponent(src)}`);
const th = [
  { href: 'a', title: 'Ödev teslimi', author: 'Ayşe Işık', code: 'MAT 281E', ts: 300 },
  { href: 'b', title: 'Final yeri', author: 'Ali Veli', code: 'BLG 223E', ts: 500 },
  { href: 'c', title: 'çalışma grubu', author: 'Can', code: 'MAT 281E', ts: 100 },
  { href: 'd', title: 'Bitirme', author: 'Deniz', code: 'ATA 121', ts: 500 },
];
const o = { q: '', course: null, unread: false, sort: 'new' };
const hrefs = (g) => g.map((x) => [x.title, x.items.map((i) => i.href).join('')]);
assert.deepStrictEqual(hrefs(organize(th, {}, o)), [[null, 'dbac']]); // ties broken by title
assert.deepStrictEqual(hrefs(organize(th, {}, { ...o, sort: 'old' })), [[null, 'cadb']]);
assert.deepStrictEqual(hrefs(organize(th, {}, { ...o, sort: 'title' })), [[null, 'dcba']]); // B, ç, F, Ö (Turkish order)
assert.deepStrictEqual(hrefs(organize(th, {}, { ...o, sort: 'course' })), [['ATA 121', 'd'], ['BLG 223E', 'b'], ['MAT 281E', 'ac']]);
assert.deepStrictEqual(hrefs(organize(th, {}, { ...o, course: 'MAT 281E' })), [[null, 'ac']]);
assert.deepStrictEqual(hrefs(organize(th, {}, { ...o, q: 'odev ISIK' })), [[null, 'a']]); // accent/case-insensitive, all words
assert.deepStrictEqual(hrefs(organize(th, {}, { ...o, q: 'blg' })), [[null, 'b']]);
const seen = seedSeen(th, null);
assert.deepStrictEqual(organize(th, seen, o)[0].items.filter((i) => i.isNew), []);
const later = [...th.slice(1), { ...th[0], ts: 900 }, { href: 'e', title: 'Yeni konu', author: 'X', code: 'ATA 121', ts: 950 }];
assert.deepStrictEqual(hrefs(organize(later, seen, { ...o, unread: true })), [[null, 'ea']]);
assert.deepStrictEqual(courseCounts(later, seen), [
  { code: 'ATA 121', total: 2, unread: 1 }, { code: 'BLG 223E', total: 1, unread: 0 }, { code: 'MAT 281E', total: 2, unread: 1 }]);
assert.strictEqual(seedSeen(th, { a: 1 }).a, 1);
assert.strictEqual(fold('İSTANBUL Işık'), 'istanbul isik');
// pruneSeen: drops gone threads only after a full, non-empty load.
const rec = { a: 1, b: 2, gone: 3 };
assert.deepStrictEqual(pruneSeen(rec, th, []), { a: 1, b: 2 });
assert.strictEqual(pruneSeen(rec, th, ['BLG 223E']), rec);
assert.strictEqual(pruneSeen(rec, [], []), rec);
console.log('board view ok');
