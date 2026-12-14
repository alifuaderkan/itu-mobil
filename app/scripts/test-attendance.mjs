// Attendance string math. Run: node scripts/test-attendance.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const src = ts.transpileModule(readFileSync(new URL('../src/attendance.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { attendance } = await import(`data:text/javascript,${encodeURIComponent(src)}`);

// Live shape 12-14: 6 of 7 held hours attended, 21 hours in the term → 1 absent, floor(21*0.3)=6 allowed → 5 left.
assert.deepEqual(attendance('%85.714', '6 / 21 (%28.6)'), { rate: 85.714, attended: 6, total: 21, held: 7, absent: 1, left: 5 });
assert.deepEqual(attendance('%100', '12 / 42 (%28.6)'), { rate: 100, attended: 12, total: 42, held: 12, absent: 0, left: 12 });
assert.equal(attendance('%50', '3 / 14 (%21.4)').left, 4 - 3);                 // over the limit soon
assert.equal(attendance('%0', '0 / 28 (%0)').held, 0);                           // nothing held yet: no divide-by-zero
assert.equal(attendance(null, '6 / 21'), null);
assert.equal(attendance('%85', ''), null);
console.log('attendance ok');
