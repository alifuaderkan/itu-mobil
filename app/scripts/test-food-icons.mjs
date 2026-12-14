// Every dish seen on the ITU menu must hit a keyword rule (not the type fallback), with a sane icon for its type.
// Run: node scripts/test-food-icons.mjs   (prints the full table with --print)
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const src = ts.transpileModule(readFileSync(new URL('../src/foodIcons.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { FOOD_RULES, foodIcon } = await import(`data:text/javascript,${encodeURIComponent(src)}`);
const foods = JSON.parse(readFileSync(new URL('./fixtures/foods.json', import.meta.url), 'utf8'));
const norm = (s) => s.toLocaleLowerCase('tr').replace(/\s+/g, ' ').replace(/\(.*?\)/g, '').trim();
const unmatched = Object.keys(foods).filter((n) => !FOOD_RULES.some(([re]) => re.test(norm(n))));
assert.deepStrictEqual(unmatched, [], `no keyword rule for: ${unmatched.join(', ')}`);
// Spot checks for the tricky orderings.
const cases = { 'Garnitür Elma Dilim Patates Kızartması': 'french-fries', 'Elma': 'food-apple', 'Portakallı Pelte': 'spoon-sugar',
  'Yoğurtlu Etli Mantı': 'noodles', 'Etli Kuru Fasulye': 'pot-mix', 'Etsiz Kuru Fasulye': 'seed-outline', 'Falafel Köfte': 'seed',
  'Tavuklu Patates': 'food-drumstick', 'Patatesli Gül Böreği (vegan)': 'food-croissant', 'Mantarlı Makarna': 'pasta',
  'Kremalı Mantar Çorbası': 'pot-steam', 'Yoğurtlu Yeşil Mercimek Salatası': 'leaf', 'Meyve Suyu': 'bottle-tonic-outline', 'Browni': 'cookie', 'Tiramisu': 'spoon-sugar', 'Mozaik Pasta': 'cookie', 'Kakaolu Kek': 'muffin', 'Ankara Tava': 'food-steak', 'Fındıklı Krem Şokola': 'spoon-sugar', 'Kola': 'bottle-soda-classic' };
for (const [n, icon] of Object.entries(cases)) assert.strictEqual(foodIcon(foods[n] ?? '', n), icon, n);
if (process.argv.includes('--print')) for (const n of Object.keys(foods).sort()) console.log(`${foodIcon(foods[n], n).padEnd(20)} ${n}`);
console.log(`food icons ok (${Object.keys(foods).length} dishes)`);
