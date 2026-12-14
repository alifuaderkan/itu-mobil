// Dish → MaterialCommunityIcons name. Built from every dish on the ITU menu from 2026-12-14 on (162 dishes,
// scripts/fixtures/foods.json); `node scripts/test-food-icons.mjs` checks each one hits a keyword rule.
// Order matters: first match wins, so specific dishes come before broad words (kızartma before elma, mantı before etli…).
export const FOOD_RULES: [RegExp, string][] = [
  // drinks
  [/ayran/, 'cup'],
  [/(^|\s)kola(\s|$)|soda|gazoz/, 'bottle-soda-classic'],
  [/limonata/, 'cup-water'],
  [/şalgam|meyve suyu|suyu$/, 'bottle-tonic-outline'],
  // soups
  [/çorba/, 'pot-steam'],
  // garnish
  [/kızartma/, 'french-fries'],
  [/püre/, 'bowl-outline'],
  [/risotto/, 'rice'],
  // desserts
  [/kek/, 'muffin'],
  // No cake-* icons: every MDI cake glyph carries a birthday candle.
  [/browni|pasta(sı)?$/, 'cookie'],
  [/tiramisu/, 'spoon-sugar'],
  [/muhallebi|sütlaç|zerde|pelte|krem şokola|puding|kazandibi/, 'spoon-sugar'],
  [/helva/, 'peanut-outline'],
  [/tulumba|lokma|şekerpare|kadayıf|burma|şöbiyet|kıbrıs|pembe sultan|baklava|revani|tatlı/, 'cupcake'],
  // fruit
  [/^elma$/, 'food-apple'],
  [/armut/, 'fruit-pear'],
  [/mandalina|portakal|greyfurt/, 'fruit-citrus'],
  [/üzüm/, 'fruit-grapes'],
  [/karpuz|kavun|muz|meyve/, 'fruit-cherries'],
  // cold sides
  [/turşu/, 'chili-mild'],
  [/salata|tarator|piyaz|kereviz|söğüş/, 'leaf'],
  [/^yoğurt$|mısırlı yoğurt|cacık|haydari/, 'bowl-outline'],
  // mains & sides
  [/mantı/, 'noodles'],
  [/makarna|erişte|spagetti|noodle/, 'pasta'],
  [/pilav|bulgur|pirinç$/, 'rice'],
  [/börek|böreğ|milföy|poğaça/, 'food-croissant'],
  [/graten|fırın peynir/, 'cheese'],
  [/hamburger/, 'hamburger'],
  [/dürüm|tantuni|döner|wrap/, 'taco'],
  [/falafel/, 'seed'],
  [/piliç|tavuk|hindi/, 'food-drumstick'],
  [/balık|hamsi|levrek|somon/, 'fish'],
  [/köfte|kebab|kebap|tava$|strogonof|şinitzel|biftek|kavurma|rosto/, 'food-steak'],
  [/kıymalı|etli/, 'pot-mix'],
  [/mantar/, 'mushroom-outline'],
  [/pilaki|fasulye|nohut|barbunya|börülce|mercimek|maş|bezelye/, 'seed-outline'],
  [/ıspanak|kabak|pırasa|lahana|karnabahar|bamya|enginar|türlü|güveç|sebze|patates|brokoli|patlıcan|dolma|sarma/, 'carrot'],
];

const BY_TYPE: [RegExp, string][] = [
  [/çorba/, 'pot-steam'], [/vegan|vejetaryen/, 'sprout'], [/ana yemek/, 'food-variant'],
  [/garnitür/, 'bowl-outline'], [/yan yemek/, 'bowl-mix-outline'], [/tatlı|salata|meyve|içecek/, 'cupcake'],
];

const norm = (s: string) => s.toLocaleLowerCase('tr').replace(/\s+/g, ' ').replace(/\(.*?\)/g, '').trim();

export function foodIcon(type: string, name: string): string {
  const n = norm(name), t = norm(type);
  return FOOD_RULES.find(([re]) => re.test(n))?.[1] ?? BY_TYPE.find(([re]) => re.test(t))?.[1] ?? 'food-outline';
}
