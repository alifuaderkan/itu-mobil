// Self-check for src/api/ituhelper.ts pure parts (empty rooms, prerequisite text). Run: node scripts/test-ituhelper.mjs [--live]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const src = ts.transpileModule(readFileSync(new URL('../src/api/ituhelper.ts', import.meta.url), 'utf8')
  .replace(/^import AsyncStorage.*$/m, 'const AsyncStorage = {};'), // RN-only import; the pure functions don't touch it
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { freeRooms, prettyPrereq, prereqGroups } = await import(`data:text/javascript,${encodeURIComponent(src)}`);

// Rows shaped like lessons.psv: crn|code|title|instructor|building|day|time|room|…
const L = (bld, day, time, room) => ['1', 'X 101', 't', 'i', bld, day, time, room];
const lessons = [
  L('EEB', 'Monday', '08:30/10:29', '5104'), L('EEB', 'Monday', '13:30/15:29', '5104'),
  L('EEB', 'Monday', '09:30/11:29', '4104'), L('EEB', 'Monday', '08:30/09:29', '1101'),
  L('EEB', 'Tuesday', '10:30/12:29', '2202'), L('EEB', 'Monday', '10:30/12:29', '--'), L('MED', 'Monday', '08:30/17:29', 'A1'),
];
const mon = (h, m) => new Date(2026, 11, 14, h, m); // 2026-12-14 is a Monday
assert.deepEqual(freeRooms(lessons, 'EEB', mon(11, 45)), [{ room: '1101', freeUntil: null }, { room: '4104', freeUntil: null }, { room: '5104', freeUntil: '13:30' }]);
assert.deepEqual(freeRooms(lessons, 'EEB', mon(10, 29)).map((r) => r.room), ['1101']); // 10:29 is still inside 08:30/10:29
assert.deepEqual(freeRooms(lessons, 'XXX', mon(10, 0)), []);

assert.equal(prettyPrereq(' (MAT 102 MIN DDveya MAT 102E MIN DD)veya (MAT 104 MIN DDveya MAT 104E MIN DD) '),
  '(MAT 102 (min DD) veya MAT 102E (min DD)) veya (MAT 104 (min DD) veya MAT 104E (min DD))');

const R = (code, min = 'DD') => ({ code, min });
assert.deepEqual(prereqGroups(' (MAT 102 MIN DDveya MAT 102E MIN DD)veya (MAT 104 MIN DDveya MAT 104E MIN DD) '),
  [[R('MAT 102'), R('MAT 102E'), R('MAT 104'), R('MAT 104E')]]);
assert.deepEqual(prereqGroups('BES 210E MIN DD ve CMP 103 MIN CC'), [[R('BES 210E')], [R('CMP 103', 'CC')]]);
assert.deepEqual(prereqGroups('((MIM 212 MIN DDveya MIM 212E MIN DD)veya ARC 212E MIN DD)ve (TES 113 MIN DDveya TES 113E MIN DD)'),
  [[R('MIM 212'), R('MIM 212E'), R('ARC 212E')], [R('TES 113'), R('TES 113E')]]);
assert.deepEqual(prereqGroups('Yok'), []);

if (process.argv.includes('--live')) { // real data: every row parses, some EEB room shows up on a weekday morning
  const get = (f) => fetch(`https://raw.githubusercontent.com/itu-helper/data/refs/heads/main/${f}`).then((r) => r.text())
    .then((t) => t.split('\n').filter(Boolean).map((l) => l.split('|').map((c) => c.trim())));
  const live = await get('lessons.psv');
  console.log('lessons', live.length, 'EEB free Mon 12:45:', freeRooms(live, 'EEB', mon(12, 45)).length);
  const odd = (await get('courses.psv')).map((r) => r[5]).filter((p) => p && p !== 'Yok' && /MIN [A-F]{2}\S/.test(prettyPrereq(p)));
  console.log('unpretty prereqs:', odd.length, odd.slice(0, 3));
  const all = (await get('courses.psv')).map((r) => r[5]).filter((p) => p && p !== 'Yok');
  const empty = all.filter((p) => !prereqGroups(p).length);
  console.log('prereqs with no parsed course:', empty.length, 'of', all.length, [...new Set(empty)].slice(0, 4));
}
console.log('ituhelper ok');
