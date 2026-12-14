// GPA simulator math. Run: node scripts/test-gpa.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import ts from 'typescript';
const src = ts.transpileModule(readFileSync(new URL('../src/gpa.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { simulate, GRADE_POINTS } = await import(`data:text/javascript,${encodeURIComponent(src)}`);

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
close(simulate(3, 30, []), 3);                                   // nothing planned: unchanged
close(simulate(0, 0, [{ credit: 3, grade: 'AA' }]), 4);          // first course
close(simulate(3, 30, [{ credit: 30, grade: 'AA' }]), 3.5);      // equal weight average of 3 and 4
close(simulate(2, 10, [{ credit: 4, grade: 'BA+' }]), (20 + 15) / 14);
close(simulate(3, 30, [{ credit: 0, grade: 'AA' }, { credit: 3, grade: 'XX' }]), 3); // bad rows ignored
assert.equal(GRADE_POINTS.FF, 0);
assert.equal(simulate(0, 0, []), 0);                             // no credits: no divide-by-zero
console.log('gpa ok');
