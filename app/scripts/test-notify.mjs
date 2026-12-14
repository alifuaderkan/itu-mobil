// Self-check for src/notifyState.ts (what the background check announces). Run: node scripts/test-notify.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const src = ts.transpileModule(readFileSync(new URL('../src/notifyState.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { diff } = await import(`data:text/javascript,${encodeURIComponent(src)}`);
const keys = (r) => r.say.map(([k]) => k);
const n1 = ['n:1', 't', 'b'], o1 = ['o:1', 't', 'b'], g1 = ['g:5:1', 't', 'b'], g2 = ['g:5:2', 't', 'b'], o2 = ['o:2', 't', 'b'];

// First run: nothing fires; Kepler failed, so it has no baseline yet.
let r = diff(null, [n1, o1], ['n', 'o']);
assert.deepStrictEqual(keys(r), []);
assert.deepStrictEqual(r.next.base, ['n', 'o']);
// Kepler loads later: its existing grades are only recorded, a new assignment fires.
r = diff(r.next, [n1, o1, o2, g1], ['n', 'o', 'g']);
assert.deepStrictEqual(keys(r), ['o:2']);
// Next new grade fires, already seen ones don't.
r = diff(r.next, [n1, o1, o2, g1, g2], ['n', 'o', 'g']);
assert.deepStrictEqual(keys(r), ['g:5:2']);
// Old saved state (no base): sources with recorded keys count as baselined.
r = diff({ seen: ['n:1', 'o:1'] }, [['n:9', 't', 'b'], g1], ['n', 'g']);
assert.deepStrictEqual(keys(r), ['n:9']);
// seen is capped.
r = diff({ seen: Array.from({ length: 2000 }, (_, i) => `n:${i}`), base: ['n'] }, [['n:x', 't', 'b']], ['n']);
assert.strictEqual(r.next.seen.length, 2000); assert.strictEqual(r.next.seen.at(-1), 'n:x');
console.log('notify diff ok');
