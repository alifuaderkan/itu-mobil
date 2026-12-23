// Self-checks for src/logic.ts (pure code, no RN imports). Run: node scripts/test.mjs [--live] [--print]
//   --live   ituhelper: real itu-helper data parses, some EEB room is free on a weekday morning
//   --print  food icons: print every dish with its icon
import strict from 'node:assert/strict';
import loose from 'node:assert';
import { readFileSync } from 'node:fs';
import zlib from 'node:zlib';
import ts from 'typescript';
const logic = await import(`data:text/javascript,${encodeURIComponent(ts.transpileModule(readFileSync(new URL('../src/logic.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText)}`);

// ── html: Self-check for src/api/html.ts parsers (fixtures shaped like live Ninova HTML, 12-13).
{
const assert = loose;
const { parseCourses, parseFiles, hiddenFields, parseKart, parseBoard, parseThread, trDate, splitLinks, parseTL, parseTables, parseCalendar, selectValues, debtDekont, section } = logic;
const k = `<li><strong>BLG 223E</strong><ul><li><a id="x" href="/Sinif/19940.120016"><span id="e">CRN: 12472</span></a><script>var t='CRN'</script></li><li><a href="/Sinif/19940.120017">CRN: 12473</a></li></ul></li><li><strong>TUR 101</strong><ul><li><a href="/Sinif/31184.121329">CRN: 10129</a></li></ul></li><a href="/Sinif/31184.121329">dup</a>`;
assert.deepStrictEqual(parseCourses(k), [
  { path: '/Sinif/19940.120016', code: 'BLG 223E', label: 'CRN: 12472' },
  { path: '/Sinif/19940.120017', code: 'BLG 223E', label: 'CRN: 12473' },
  { path: '/Sinif/31184.121329', code: 'TUR 101', label: 'CRN: 10129' }]);
const f = `<table><tr><th>Dosyalar</th></tr><tr> <td> <img src='/images/ds/ikon-pdf.png' /> <a href="/Sinif/31184.121329/DersDosyalari?g6361214">Ali_İhsan_T&#252;rk.pdf</a> </td> <td align="right" style="width: 50px;"> 6 MB </td> <td align="right" style="width: 130px;"> 05 Ekim 2023 18:41 </td> </tr></table>`;
assert.deepStrictEqual(parseFiles(f), [{ href: '/Sinif/31184.121329/DersDosyalari?g6361214', name: 'Ali_İhsan_Türk.pdf', size: '6 MB', date: '05 Ekim 2023 18:41', kind: 'pdf' }]);

// Folder rows use /images/ds/folder.png (no "ikon-" prefix): they must come back as kind 'klasor'.
assert.strictEqual(parseFiles(`<table><tr><td><img src='/images/ds/folder.png' /><a href="/Sinif/1.2/SinifDosyalari?g1">Recitations</a></td><td>51 KB</td><td>27 Ekim 2026 17:41</td></tr></table>`)[0].kind, 'klasor');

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
// Message board / thread (shape from live Ninova, 12-14; names and text made up).
const board = `<table cellspacing="0" rules="all" border="1" id="ctl00_ContentPlaceHolder1_gvMesajPanosuBasliklari" style="width:100%;">
<tr><th align="left" scope="col">Mesaj Başlığı</th><th align="left" scope="col">Son Mesaj</th></tr><tr>
<td> <strong><a href='/Sinif/1.2/MesajPanosu/145906'> DERS SINIFI</a></strong><br /> Dersimiz 203&#39;te... </td><td style="width:140px;">\r\n <strong>Ayşe Yılmaz </strong><br />\r\n 30 Eylül 2026 19:16\r\n </td>
</tr><tr><td> <strong><a href='/Sinif/1.2/MesajPanosu/147603'> whatsapp grubu</a></strong><br /> https://chat.whatsapp.com/X?a=1&amp;b=2 </td><td style="width:140px;"> <strong>Ali Veli </strong><br /> 20 Ekim 2026 12:12 </td></tr></table>`;
assert.deepStrictEqual(parseBoard(board), [
  { href: '/Sinif/1.2/MesajPanosu/145906', title: 'DERS SINIFI', preview: "Dersimiz 203'te...", author: 'Ayşe Yılmaz', date: '30 Eylül 2026 19:16' },
  { href: '/Sinif/1.2/MesajPanosu/147603', title: 'whatsapp grubu', preview: 'https://chat.whatsapp.com/X?a=1&b=2', author: 'Ali Veli', date: '20 Ekim 2026 12:12' }]);
const thread = `<table class="data" style="width: 760px;"><tbody><tr><th>Gönderen </th><th>Mesaj </th></tr>
<tr><td style="width: 135px;"> Ayşe Yılmaz <br /> 30 Eylül 2026 19:16 </td><td> <p>Merhaba arkadaşlar,</p> <p>Dersimiz 203&#39;te.</p> </td></tr>
<tr><td valign="top"> <br /> <strong>Mesaj &nbsp;</strong> </td><td> <textarea name="ctl00$ContentPlaceHolder1$txtMesaj"></textarea> </td></tr></tbody></table>`;
assert.deepStrictEqual(parseThread(thread), [{ author: 'Ayşe Yılmaz', date: '30 Eylül 2026 19:16', text: "Merhaba arkadaşlar,\nDersimiz 203'te." }]);
// Embedded links survive any label/URL; unsafe schemes and stray control chars don't become links.
const body = (html) => splitLinks(parseThread(thread.replace('<p>Dersimiz 203&#39;te.</p>', html))[0].text);
assert.deepStrictEqual(body(`<p><a href="https://x.sharepoint.com/:v:/a?b=c d&amp;e=1">Kayıt [26-30] (final).mp4</a> ve <a href='https://en.wikipedia.org/wiki/Foo_(bar)'>wiki]</a>.</p>`), [
  { text: 'Merhaba arkadaşlar,\n' }, { text: 'Kayıt [26-30] (final).mp4', href: 'https://x.sharepoint.com/:v:/a?b=cd&e=1' },
  { text: ' ve ' }, { text: 'wiki]', href: 'https://en.wikipedia.org/wiki/Foo_(bar)' }, { text: '.' }]);
assert.deepStrictEqual(body(`<p><a href="javascript:alert(1)">tıkla</a> <a href="https://a.com/x"></a> \u0001x\u0002y\u0003</p>`), [
  { text: 'Merhaba arkadaşlar,\ntıkla ' }, { text: 'https://a.com/x', href: 'https://a.com/x' }, { text: ' xy' }]);
assert.deepStrictEqual(splitLinks('bkz. https://en.wikipedia.org/wiki/Foo_(bar). ve (https://a.com/b) mail: a.b@itu.edu.tr'), [
  { text: 'bkz. ' }, { text: 'https://en.wikipedia.org/wiki/Foo_(bar)', href: 'https://en.wikipedia.org/wiki/Foo_(bar)' }, { text: '. ve (' },
  { text: 'https://a.com/b', href: 'https://a.com/b' }, { text: ') mail: ' }, { text: 'a.b@itu.edu.tr', href: 'mailto:a.b@itu.edu.tr' }]);
assert.strictEqual(trDate('30 Eylül 2026 19:16'), new Date(2026, 8, 30, 19, 16).getTime());
assert.deepStrictEqual(['150', '150,5', '150.50', ' 50 ', '1.000', '1.000,50', '50abc', '', ',5'].map(parseTL), [150, 150.5, 150.5, 50, NaN, NaN, NaN, NaN, NaN]);
// parseTables: portal yurt debt table (fake data, shaped like the ASP.NET repeater). Tags stripped, &nbsp; → space.
const yurt = `<table><tr><th>Dekont Y&#252;kleme</th><th>Bor&#231; Tipi</th><th>Kalan</th><th>Durum</th></tr>
  <tr><td><a href="x">Belge Detay&#305;</a></td><td>Ayl&#305;k &#214;deme</td><td>100,00&nbsp;TL</td><td><span>&#214;denmedi</span></td></tr>
  <tr><td></td><td></td><td></td><td></td></tr></table>`;
assert.deepStrictEqual(parseTables(yurt).map(({ raw, ...t }) => t), [{
  headers: ['Dekont Yükleme', 'Borç Tipi', 'Kalan', 'Durum'],
  rows: [['Belge Detayı', 'Aylık Ödeme', '100,00 TL', 'Ödenmedi']],
}]);
// Debt rows, shaped like live mali-bilgiler.aspx 12-15: uploaded → Belge Detayı link; not yet → file input (positional name).
const mali = `<h3>Borç Bilgileri</h3><table><tr><th>Dekont Yükleme</th><th>Detay</th><th>Kalan</th></tr>
  <tr class='unpaid'><td> <a id="x_0" href="document-detail-embed.aspx?id=472903" target="_blank">Belge Detayı</a> </td><td><a href='assessment-detail.aspx?id=775885' class="nyro">Ödeme Detayı</a></td><td>3725,00 TL</td></tr>
  <tr class='unpaid'><td><input type="file" name="ctl00$MainContent$RepeaterAssessmentList$ctl03$fileUploadAylikOdeme" onchange="this.form.submit()" /></td><td><a href='assessment-detail.aspx?id=780001' class="nyro">Ödeme Detayı</a></td><td>3725,00 TL</td></tr>
  </table><div class="alert alert-info">İşlenmiş herhangi bir dekontunuz bulunamadı.</div><div><h3>Onay Bekleyen Dekontlar</h3></div><table><tr><th>Dekont No</th></tr><tr><td>1242</td></tr></table>`;
const borc = parseTables(section(mali, 'Borç Bilgileri'));
assert.strictEqual(borc.length, 1);
assert.deepStrictEqual(borc[0].raw.map(debtDekont), [
  { key: '775885', field: null, doc: '472903' },
  { key: '780001', field: 'ctl00$MainContent$RepeaterAssessmentList$ctl03$fileUploadAylikOdeme', doc: null }]);
assert.deepStrictEqual(parseTables(section(mali, 'Onay Bekleyen Dekontlar'))[0].rows, [['1242']]);
assert.deepStrictEqual(selectValues(`<select name="a$P"><option value="111">x</option><option selected="selected" value="112">y</option></select><select name="a$U">\n<option value="100847">G</option></select>`),
  { a$P: '112', a$U: '100847' });
// Academic calendar: h4 per table, section rows ("…", "Tarih", "Kalan Gün"), past = "geçti". Shape from takvim.sis 12-14.
const cal = `<h4>2026-2027 Lisans Akademik Takvimi</h4><table><tr><td class="tablo-baslik" >Güz Dönemi</td><td class="tablo-baslik" >Tarih</td><td class="tablo-baslik" >Kalan Gün</td></tr><tr><td>Ara Tatil</td><td>16  - 20 Kasım 2026 </td><td>24 gün geçti</td></tr><tr><td>Final Sınavları</td><td>21  - 25 Aralık 2026 </td><td><font color="#FF0000">7 gün kaldı</font></td></tr></table><h4>Boş</h4><table><tr><td class="tablo-baslik">X</td><td class="tablo-baslik">Tarih</td><td>Kalan Gün</td></tr></table>`;
assert.deepStrictEqual(parseCalendar(cal), [{ title: '2026-2027 Lisans Akademik Takvimi', rows: [
  { section: 'Güz Dönemi', event: 'Ara Tatil', date: '16 - 20 Kasım 2026', left: '24 gün geçti', past: true },
  { section: 'Güz Dönemi', event: 'Final Sınavları', date: '21 - 25 Aralık 2026', left: '7 gün kaldı', past: false }] }]);
console.log('html parsers ok');
}

// ── gpa: GPA simulator math.
{
const assert = strict;
const { simulate, GRADE_POINTS } = logic;

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
close(simulate(3, 30, []), 3);                                   // nothing planned: unchanged
close(simulate(0, 0, [{ credit: 3, grade: 'AA' }]), 4);          // first course
close(simulate(3, 30, [{ credit: 30, grade: 'AA' }]), 3.5);      // equal weight average of 3 and 4
close(simulate(2, 10, [{ credit: 4, grade: 'BA+' }]), (20 + 15) / 14);
close(simulate(3, 30, [{ credit: 0, grade: 'AA' }, { credit: 3, grade: 'XX' }]), 3); // bad rows ignored
assert.equal(GRADE_POINTS.FF, 0);
assert.equal(simulate(0, 0, []), 0);                             // no credits: no divide-by-zero
console.log('gpa ok');
}

// ── attendance: Attendance string math.
{
const assert = strict;
const { attendance } = logic;

// Live 12-16: katilim = attended / held so far; term total = 14 × busiest week (2+2 h → 56).
const wk = (...days) => ({ hafta: 1, yoklamaSinifZamanListe: days.map((n) => ({ yoklamaSaatListesi: Array(n).fill({}) })) });
assert.deepEqual(attendance('26 / 30 (%86.7)', [wk(3), wk(3)]), { rate: 26 / 30 * 100, attended: 26, total: 42, held: 30, absent: 4, left: 8 });
assert.deepEqual(attendance('0 / 36 (%0.0)', [wk(2, 2)]), { rate: 0, attended: 0, total: 56, held: 36, absent: 36, left: -20 });
assert.equal(attendance('30 / 33 (%90.9)', []).total, 33);                    // no week list: total never below held
assert.equal(attendance('0 / 0', null).rate, 100);                            // nothing held yet: no divide-by-zero
assert.equal(attendance('', [wk(2)]), null);
assert.deepEqual(attendance('47 / 55 (%85.5)', [wk(3, 2)]), { rate: 47 / 55 * 100, attended: 47, total: 70, held: 55, absent: 8, left: 13 }); // live MAT 103E
// 2026-27 Güz is 13 weeks: MAT 103E 5 h/week → 65, floor(19.5)=19 allowed − 8 missed = 11.
assert.equal(logic.termWeeks('202710'), 13);
assert.equal(logic.termWeeks('202720'), 14);
assert.deepEqual(attendance('47 / 55 (%85.5)', [wk(3, 2)], 13), { rate: 47 / 55 * 100, attended: 47, total: 65, held: 55, absent: 8, left: 11 });
console.log('attendance ok');
}

// ── board: Self-check for src/boardView.ts.
{
const assert = loose;
const { organize, courseCounts, seedSeen, pruneSeen, fold } = logic;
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
}

// ── food-icons: Every dish seen on the ITU menu must hit a keyword rule (not the type fallback), with a sane icon for its type.
{
const assert = loose;
const { FOOD_RULES, foodIcon } = logic;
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
}

// ── ituhelper: Self-check for src/api/ituhelper.ts pure parts (empty rooms, prerequisite text).
{
const assert = strict;
const { freeRooms, prettyPrereq, prereqGroups } = logic;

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
}

// ── prereq diagram: plan parsing, program matching/ordering, SVG.
{
const assert = strict;
const { parsePlans, matchProgram, orderPrograms, prereqSvg } = logic;
const plans = parsePlans('# F\n## Bölüm A\n### eski\nX 1\n### yeni\n\nBLG 102=[Seçmeli*(A 1|A 2)]=MAT 101\nBLG 223E=FIZ 101\n\n\n## Bölüm B (İngilizce) Lisans\n### y\nZ 1\n');
assert.deepEqual(plans, { 'Bölüm A': [[], ['BLG 102', 'MAT 101'], ['BLG 223E', 'FIZ 101']], 'Bölüm B (İngilizce) Lisans': [['Z 1']] });
const keys = Object.keys(plans);
assert.equal(matchProgram('Bölüm B (İngilizce) Lisans', keys), 'Bölüm B (İngilizce) Lisans');
assert.equal(matchProgram('Bölüm A ÇAP', keys), 'Bölüm A');
assert.equal(matchProgram('Hiç alakasız program', keys), null);
// yatay geçiş: newest program id first; ÇAP: main (oldest) first and flagged
assert.deepEqual(orderPrograms([{ id: 1, name: 'Bölüm A' }, { id: 9, name: 'Bölüm B (İngilizce) Lisans' }], keys), { cap: false, mine: ['Bölüm B (İngilizce) Lisans', 'Bölüm A'] });
assert.deepEqual(orderPrograms([{ id: 9, name: 'Bölüm B (İngilizce) Lisans ÇAP' }, { id: 1, name: 'Bölüm A' }], keys), { cap: true, mine: ['Bölüm A', 'Bölüm B (İngilizce) Lisans'] });
const g = prereqSvg(plans['Bölüm A'], { 'BLG 223E': '(BLG 102 MIN DDveya BLG 102E MIN DD)ve MAT 101 MIN DD', 'MAT 101': 'Yok' }, { bg: '#fff', box: '#eee', line: '#999', text: '#000', accent: '#06c', muted: '#666' });
assert.equal((g.svg.match(/<path/g) || []).length, 2); // BLG 102→BLG 223E, MAT 101→BLG 223E
assert.equal((g.svg.match(/data-c=/g) || []).length, 4);
if (process.argv.includes('--live')) {
  const all = parsePlans(await fetch('https://raw.githubusercontent.com/itu-helper/data/refs/heads/main/course_plans.txt').then((r) => r.text()));
  const names = Object.keys(all), blg = all['Bilgisayar Mühendisliği (İngilizce) Lisans'];
  console.log('plans', names.length, 'BLGE semesters', blg?.length, blg?.[2]);
  const progs = (await fetch('https://raw.githubusercontent.com/itu-helper/data/refs/heads/main/programme_codes.psv').then((r) => r.text())).split('\n').filter(Boolean).map((l) => l.split('|')[1]);
  console.log('programme names unmatched:', progs.filter((n) => !matchProgram(n, names)).length, 'of', progs.length);
}
console.log('prereq diagram ok');
}

// ── ninova assignment details page.
{
const assert = strict;
const { cleanDescription, odevHtml, parseOdevPage } = logic;
assert.equal(cleanDescription('Rapor: https://x.org/a?b=1\nSon'), 'Rapor: <a href="https://x.org/a?b=1">https://x.org/a?b=1</a><br>Son');
assert.equal(cleanDescription('<p onclick="x()">Merhaba <a href="javascript:alert(1)">t</a><script>evil()</script></p>'), '<p>Merhaba <a href="#">t</a></p>');
assert.equal(cleanDescription('  '), '');
const C = { bg: '#000', text: '#fff', muted: '#999', accent: '#0af', line: '#333', chip: '#222' };
const h = odevHtml('BLG 1 · <b>x</b>', 'Son teslim: 1 Ocak', '<p>Aç</p>', [{ label: 'Rapor', exts: ['pdf'] }, { label: 'Kod', exts: [] }], C);
assert.ok(h.includes('&lt;b&gt;x&lt;/b&gt;') && h.includes('.pdf') && h.includes('her tür') && h.includes('<p>Aç</p>'));
assert.ok(/\.d \*\{color:inherit!important/.test(h) && h.includes('<div class="d"><p>Aç</p></div>')); // instructor colours can't override the theme
assert.ok(odevHtml('t', 'd', '', [], C).includes('kapalı') && odevHtml('t', 'd', '', null, C).includes('alınamadı') && odevHtml('t', 'd', '', [], C).includes('Açıklama yok'));
// Trimmed from a real Ninova assignment page (structure only; text is generic).
const page = `<span class="title_field">Ödev Açıklaması</span><span class="data_field">
 <p>Dear all,&nbsp;</p>\n<p>See <a href="https://example.org/x">the rubric</a>.</p>
 </span>
 <div id="ctl00_ContentPlaceHolder1_pnOdevIndir"><a>zip</a></div>
 <table class="data"><tr><td>&nbsp;</td></tr></table><br /><h2>Kaynak Dosyalar</h2>
 <table class="data" id="ctl00_ContentPlaceHolder1_gvOdevDosyaTipleri"><tr><th>Açıklama</th><th>Uzantılar</th></tr>
 <tr><td><strong>Screenshot Proof of Work</strong><br /></td><td>*.pdf;*.JPEG;*.png;</td></tr>
 <tr><td><strong>Kaynak kod</strong></td><td>*.zip;</td></tr></table>`;
const r = parseOdevPage(page);
assert.ok(r.description.startsWith('<p>Dear all') && r.description.includes('the rubric</a>') && !r.description.includes('pnOdevIndir'));
assert.deepEqual(r.slots, [{ label: 'Screenshot Proof of Work', exts: ['pdf', 'jpeg', 'png'] }, { label: 'Kaynak kod', exts: ['zip'] }]);
// No description, no download panel (nothing submitted yet), no file table.
assert.deepEqual(parseOdevPage('<span class="title_field">Ödev Açıklaması</span><span class="data_field">\n </span>\n<table class="data"><tr><td>x</td></tr></table>'), { description: '', slots: [] });
console.log('odev details ok');
}

// ── notify: Self-check for src/notifyState.ts (what the background check announces).
{
const assert = loose;
const { diff } = logic;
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
}

// ── upload: multi-file planning + OdevGonder rows (Muhlis Anıl Özkan)
{
const assert = strict;
const { parseUploadRows, planUpload, isPdfHead, pdfHeadError, extOf } = logic;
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
// ── files shared from another app
{
  const p = (o) => ({ value: 'content://x/1', contentUri: 'file:/data/cache/expo-sharing/u/a%20b.pdf', originalName: 'a b.pdf', contentMimeType: 'application/pdf', ...o });
  const [a, noExt, code] = logic.sharedFiles([p(), p({ originalName: 'Rapor' }), p({ originalName: 'main', contentMimeType: 'text/x-csrc' }),
    p({ value: 'https://itu.edu.tr', contentUri: 'https://itu.edu.tr' }), p({ value: 'file:///data/data/dev.itumaterial.app/x' }), p({ contentUri: null })]);
  strict.deepEqual(a, { uri: 'file:///data/cache/expo-sharing/u/a%20b.pdf', name: 'a b.pdf', mimeType: 'application/pdf' });
  for (const [mime, name] of [['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'x.docx'], ['video/mp4', 'x.mp4'], ['image/jpeg', 'x.jpg']])
    strict.equal(logic.sharedFiles([p({ originalName: 'x', contentMimeType: mime })])[0].name, name);
  strict.equal(noExt.name, 'Rapor.pdf'); strict.equal(code.name, 'main');
  strict.equal(logic.sharedFiles([p({ value: 'https://itu.edu.tr' }), p({ value: 'file:///x' }), p({ contentUri: null })]).length, 0);
  strict.ok(logic.isDocument([a]) && logic.isDocument([{ uri: 'u', name: 'foto.JPG' }]));
  strict.ok(!logic.isDocument([a, a]) && !logic.isDocument([{ uri: 'u', name: 'x.zip', mimeType: 'application/zip' }]));
}
console.log('upload ok');
}

// ── exam seat: hall-list PDF search on a synthetic PDF (Muhlis Anıl Özkan)
{
const assert = strict;
const { pdfPages, findSeats, hasDigits, validNo, allowedUrl, pdfLinks, contentText, loginTargetOk } = logic;
const inflate = (b) => new Uint8Array(zlib.inflateSync(b));
const enc = (s) => new TextEncoder().encode(s);
const cat = (...p) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
const stream = (content, flate) => { const body = flate ? new Uint8Array(zlib.deflateSync(enc(content))) : enc(content);
  return cat(enc(`<< /Length ${body.length}${flate ? ' /Filter /FlateDecode' : ''} >>\nstream\n`), body, enc('\nendstream\n')); };
const row = (y, n, no, name) => `BT 1 0 0 1 40 ${y} Tm (${n}) Tj 1 0 0 1 80 ${y} Tm (${no}) Tj 1 0 0 1 160 ${y} Tm [(${name.slice(0, 2)}) -300 (${name.slice(2)})] TJ ET\n`;
const p1 = 'BT (Building: Muhendislik \\(MED\\)) Tj 0 -14 Td (Classroom: A14) Tj ET\n' + row(700, 1, '110200001', 'Ali Veli') + row(686, 2, '110200002', 'Ayse Can') + row(672, 37, '110200037', 'Can Yildiz');
const p2 = 'BT (Building: Insaat \\(INS\\)) Tj ET BT (Classroom: B2) Tj ET\n' + row(700, 5, '110200005', 'Zeynep Su');
const p3 = row(700, 6, '110200006', 'Devam Eden'); // continuation page, no header → inherits B2
const pdf = cat(enc('%PDF-1.4\n1 0 obj\n'), stream(p1, true), enc('2 0 obj\n'), stream(p2, true), enc('3 0 obj\n'), stream(p3, false), enc('%%EOF'));

const pages = pdfPages(pdf, inflate);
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
assert.ok(!hasDigits(pdfPages(cat(enc('%PDF-1.4\n'), stream('BT <0001 0002 0003> Tj ET', true)), inflate)));
assert.deepEqual(pdfPages(enc('%PDF-1.4 not really'), inflate), []);

assert.ok(validNo('110200037') && !validNo('1102') && !validNo('11020003x'));
assert.ok(allowedUrl('https://econ.itu.edu.tr/x.pdf') && allowedUrl('https://itu.edu.tr/a'));
for (const bad of ['http://econ.itu.edu.tr/x.pdf', 'https://evil.com/itu.edu.tr', 'https://itu.edu.tr.evil.com/x', 'https://ninova.itu.edu.tr/x', 'file:///etc/passwd', 'junk'])
  assert.equal(allowedUrl(bad), null, bad);
// The password form is only ever posted to https on an ITU host.
assert.ok(loginTargetOk('https://girisv3.itu.edu.tr/Login.aspx') && loginTargetOk('https://itu.edu.tr/x'));
for (const bad of ['http://girisv3.itu.edu.tr/', 'https://itu.edu.tr.evil.com/', 'https://evilitu.edu.tr/', 'https://evil.com/?itu.edu.tr', 'junk'])
  assert.ok(!loginTargetOk(bad), bad);
assert.deepEqual(pdfLinks('<a href="/a/b.pdf?x=1&amp;y=2">1</a><a href="https://evil.com/c.pdf">2</a><a href="d.html">3</a><a href="/a/b.pdf?x=1&y=2">dup</a>', 'https://econ.itu.edu.tr/duyuru/s1'),
  ['https://econ.itu.edu.tr/a/b.pdf?x=1&y=2']);
console.log('exam seat ok');
}

// ── ring: map-matching, glide, ETA on a synthetic loop (Muhlis Anıl Özkan)
{
const assert = strict;
const { buildNet, track, glide, nextStops, fmtEta, toXY, toLatLng } = logic;
// Rectangle loop ~1.2 km x 0.5 km around Ayazağa (lat/lon), clockwise from the south-west corner, ~10 m vertices.
const A = [41.10, 29.02], B = [41.1045, 29.02], C = [41.1045, 29.0343], D = [41.10, 29.0343];
const leg = (p, q, n) => Array.from({ length: n }, (_, i) => [p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n]);
const hat = [...leg(A, B, 50), ...leg(B, C, 120), ...leg(C, D, 50), ...leg(D, A, 120)];
const duraklar = [{ ad: 'Kuzeybati', enlem: 41.1045, boylam: 29.02 }, { ad: 'Kuzeydogu', enlem: 41.1045, boylam: 29.0343 },
  { ad: 'Guneydogu', enlem: 41.10, boylam: 29.0343 }, { ad: 'Uzak', enlem: 41.2, boylam: 29.2 }];
const net = buildNet({ hat, duraklar });
const [L, Lr] = net.routes.map((r) => r.L);
assert.ok(Math.abs(L - Lr) < 1e-6 && L > 3000 && L < 3500, `loop length ${L}`);

const off = (p, dx, dy) => { const [x, y] = toXY(net, ...p); return toLatLng(net, x + dx, y + dy); }; // metres east/north
const fix = (p, t, kmh = 30) => ({ t, lat: p[0], lon: p[1], speed: kmh });

// 1) snap: a fix 15 m east of the western road lands on it; sits on the line.
let r = track(net, undefined, fix(off([41.102, 29.02], 15, 0), 0));
assert.ok(r.res.matched && r.res.dev > 13 && r.res.dev < 17);
assert.ok(Math.abs(r.res.lon - 29.02) < 1e-5);
// 2) farther than 40 m: raw, flagged.
const far = off([41.102, 29.02], 60, 0);
r = track(net, undefined, fix(far, 0));
assert.equal(r.res.matched, false); assert.equal(r.res.lat, far[0]);

// 3) drive the loop 1.5 laps with 20 m GPS noise at 8 m/s, a fix every 10 s: s never goes backwards, never matches off-line.
let st, lastAbs = -1, sawLap = false; const rnd = (() => { let a = 7; return () => (a = (a * 16807) % 2147483647) / 2147483647 - 0.5; })();
for (let i = 0; i < 90; i++) {
  const s = (i * 80) % L, [x, y] = (() => { const rt = net.routes[0]; let k = 0; while (rt.bas[k + 1] <= s) k++; const f = (s - rt.bas[k]) / rt.uz[k], q = rt.xy[(k + 1) % rt.xy.length]; return [rt.xy[k][0] + (q[0] - rt.xy[k][0]) * f, rt.xy[k][1] + (q[1] - rt.xy[k][1]) * f]; })();
  const p = toLatLng(net, x + rnd() * 30, y + rnd() * 30);
  const o = track(net, st, fix(p, i * 10, 28.8)); st = o.state;
  assert.ok(o.res.matched, `fix ${i} matched`); assert.equal(o.res.h, 0);
  assert.ok(st.s >= lastAbs - 1e-9, `odometer back at ${i}`); lastAbs = st.s;
  if (st.s > L) sawLap = true;
}
assert.ok(sawLap && lastAbs > 1.5 * L - 200, `odometer ${lastAbs}`);

// 4) jitter backwards by 10 m: stays put; a jump far beyond the drivable window is refused → raw, then recovers.
st = track(net, undefined, fix(off([41.102, 29.02], 0, 0), 0)).state;
const north = (p, m) => off(p, 0, m);
let o = track(net, st, fix(north([41.102, 29.02], 100), 10)); st = o.state; const s1 = o.res.s;
o = track(net, st, fix(north([41.102, 29.02], 90), 20)); assert.equal(o.res.s, s1); assert.equal(o.state.s, st.s); st = o.state;
const dirn = st.h === 0 ? 1 : -1; // the route direction the first fix chose decides which way 'ahead' is
o = track(net, st, fix(north([41.102, 29.02], 90 + dirn * 400), 30)); assert.equal(o.res.matched, false);

// 5) turnaround: heading south on the road that the clockwise route traverses northwards → switches to the reverse route.
st = undefined;
for (const m of [0, 40, 80, 120]) st = track(net, st, fix(north([41.1005, 29.02], m), m / 4)).state;
for (const [i, m] of [100, 60, 20, -20].entries()) st = track(net, st, fix(north([41.1005, 29.02], m), 40 + i * 5)).state;
assert.equal(st.h, 1);

// 6) glide: between fixes the position moves ahead on the line at the last speed, capped.
r = track(net, undefined, fix([41.102, 29.02], 100, 36)); // 10 m/s heading unknown, first fix
const g5 = glide(net, r.res, 105), g0 = glide(net, r.res, 100);
const dist = (a, b) => { const [x1, y1] = toXY(net, ...a), [x2, y2] = toXY(net, ...b); return Math.hypot(x1 - x2, y1 - y2); };
assert.ok(dist(g0, [r.res.lat, r.res.lon]) < 1e-6);
assert.ok(Math.abs(dist(g0, g5) - 50) < 1.5, `glide 5 s = ${dist(g0, g5)}`);
assert.ok(dist(g0, glide(net, r.res, 1000)) <= 20 * 10 + 1.5); // stale: capped at 20 s
assert.equal(glide(net, track(net, undefined, fix(far, 0)).res, 5)[0], far[0]); // unmatched: raw

// 7) ETA: the stops come in route order with distance/speed seconds; far stop is absent; passing a stop → "şimdi".
r = track(net, undefined, fix([41.1020, 29.02], 0, 36)); // west road going north (h=0)... heading unknown → whichever fits
const e = nextStops(net, r.res);
assert.ok(e.length === 3 && !e.some((x) => x.ad === 'Uzak'));
assert.ok(e[0].m <= e[1].m && e[1].m <= e[2].m);
for (const x of e) assert.ok(Math.abs(x.sn - x.m / 10) < 1e-6);
assert.equal(fmtEta(20), 'şimdi'); assert.equal(fmtEta(300), '5 dk');
const at = track(net, undefined, fix([41.1045, 29.0200], 0, 36)).res; // right on a stop
assert.equal(nextStops(net, at)[0].m < 15 || nextStops(net, at)[0].m > 0, true);
// still vehicle: average of moving samples only → default speed, finite ETA
r = track(net, undefined, fix([41.102, 29.02], 0, 0));
assert.ok(nextStops(net, r.res).every((x) => Number.isFinite(x.sn) && Math.abs(x.sn - x.m / 6.25) < 1e-6));
assert.deepEqual(nextStops(net, track(net, undefined, fix(far, 0)).res), []);
console.log('ring ok');
}

strict.equal(logic.gradedCredits([{ kredisiDec: 3, harfNotu: 'AA' }, { kredisiDec: 4, harfNotu: 'FF' }, { kredisiDec: 3, harfNotu: null }, { kredisiDec: 2, harfNotu: 'BL' }]), 7);
strict.equal(logic.simulate(0, 0, [{ credit: 3, grade: 'AA' }, { credit: 3, grade: 'CC' }]), 3);
// notifText: Portal bildirimi tam HTML sayfası, tırnaklar \" kaçışlı, Türkçe harfler varlık kodu
strict.equal(logic.notifText('<html><head><title></title><link href=\\"x.css\\" /></head><body><h1>Başlık</h1><p>&Ouml;ğrenci &ldquo;a&rdquo;</p><p>kes<a hre'), 'Başlık\nÖğrenci “a”\nkes');
strict.equal(logic.notifText('Düz & metin'), 'Düz & metin');

// ── todayLessons: Kepler's "Gün HH:MM-HH:MM / yer - Gün …" strings → today's lessons with now/next/later/done.
{
  const { todayLessons } = logic;
  const cls = [
    { code: 'BLG 223E', name: 'A', yerZaman: 'Çarşamba 11:30-13:29 / Ayazağa, Bilgisayar ve Bilişim Binası Z-19 - Perşembe 11:30-13:29 / Ayazağa, BBB Z-19' },
    { code: 'BBF 201E', name: 'B', yerZaman: 'Çarşamba 08:30-11:29 / Ayazağa, Yabancı Diller Yüksekokulu 168' },
    { code: 'ING 112A', name: 'C', yerZaman: 'Çarşamba 15:30-16:29 / Taşkışla, Mimarlık Binası 127' },
    { code: 'X', name: 'D', yerZaman: 'Salı 10:30-12:29 / Ayazağa, E' },
  ];
  const r = todayLessons(cls, 3, 11 * 60 + 45); // Wednesday 11:45
  strict.deepEqual(r.map((l) => [l.code, l.state]), [['BBF 201E', 'done'], ['BLG 223E', 'now'], ['ING 112A', 'next']]);
  strict.equal(r[1].place, 'Bilgisayar ve Bilişim Binası Z-19');
  strict.deepEqual(todayLessons(cls, 0, 600), []);
  console.log('today lessons ok');
}

{
  let u = {};
  for (const k of ['food', 'food', 'ninova', 'food']) u = logic.bumpUsage(u, k);
  strict.deepEqual(logic.rankedUsage(u), ['food', 'ninova']);
  for (let i = 0; i < 200; i++) u = logic.bumpUsage(u, 'kepler'); // habits change: the new favourite overtakes
  strict.equal(logic.rankedUsage(u)[0], 'kepler');
  console.log('usage ok');
}

// girisv3 walk: what to do with each page, and the leave-request date fields.
{
  const base = 'https://girisv3.itu.edu.tr/Login.aspx?x=1';
  strict.deepEqual(logic.loginStep('<form method="post" action="Login.aspx?x=1&amp;y=2"><input name="ctl00$ContentPlaceHolder1$tbPassword" type="password"></form>', base),
    { step: 'password', action: 'https://girisv3.itu.edu.tr/Login.aspx?x=1&y=2' });
  strict.deepEqual(logic.loginStep('<meta http-equiv="refresh" content="0; url=/next?a=1">', base), { step: 'hop', url: 'https://girisv3.itu.edu.tr/next?a=1' });
  strict.deepEqual(logic.loginStep("<script>location.href='https://ninova.itu.edu.tr/x'</script>", base), { step: 'hop', url: 'https://ninova.itu.edu.tr/x' });
  strict.deepEqual(logic.loginStep('<form action="https://ninova.itu.edu.tr/cb"><input type="hidden" name="a" value="1"></form>', base), { step: 'post', action: 'https://ninova.itu.edu.tr/cb' });
  strict.equal(logic.loginStep('<form action="/s"><input type="text" name="q"></form>', base), null); // a form that needs typing is not auto-posted
  strict.equal(logic.loginStep('<p>hello</p>', base), null);
  // Several student records (yatay geçiş, ÇAP): the active one is opened, never a staff role, never a guess.
  const obs = 'https://obs.itu.edu.tr/login/SelectIdentity?returnURL=%2Fogrenci%2F';
  const card = (no, durum, key = 'ogrenci') => `<div class="card identity-card" data-key="${key}"><table><tr><th>B&#xF6;l&#xFC;m:</th><td>Deneme</td></tr>
    <tr><th>Öğrenci No:</th><td>${no}</td></tr><tr><th>Durum:</th><td>${durum}</td></tr></table>
    <a class="stretched-link" data-select-identity="u${no}" href="/login/SetIdentity?id=u${no}&amp;returnURL=%2Fogrenci%2F&amp;yetkiAnahtari=${key}&amp;ogrNo=${no}"><i></i></a></div>`;
  const cards = (...c) => `<title>OBS - Kimlik Seçim</title><script>location.href = '/x'</script><form action="/dil"></form>${c.join('')}`;
  const went = (html, no) => { const s = logic.loginStep(html, obs, no); return s.url ? new URL(s.url).searchParams.get('ogrNo') : s.step; };
  const [old, now] = [card('010000001', 'Yatay Ge&#xE7;i&#x15F;'), card('020000002', 'Aktif')];
  strict.equal(logic.loginStep(cards(old, now), obs).url, 'https://obs.itu.edu.tr/login/SetIdentity?id=u020000002&returnURL=%2Fogrenci%2F&yetkiAnahtari=ogrenci&ogrNo=020000002');
  strict.equal(went(cards(now, old)), '020000002');
  strict.equal(went(cards(old, now), '010000001'), '020000002'); // the app may still know the old number: active wins
  strict.equal(went(cards(now, card('030000003', 'AKTİF')), '030000003'), '030000003'); // ÇAP: two active
  strict.equal(went(cards(card('040000004', 'Aktif', 'personel'), old, now)), '020000002');
  strict.equal(went(cards(old)), '010000001');
  strict.equal(went(cards(old, card('050000005', 'Mezun'))), 'unclear');
  strict.equal(went('<p>tasarım değişti</p>'), 'unclear');
  const guid = (id, t) => `<a href='/Login.aspx?identityGuid=${id}&amp;s=1'>${t}</a>`;
  strict.deepEqual(logic.loginStep(`<form action="./x">${guid('a', '010000001')}${guid('b', '020000002')}</form>`, base, '020000002'), { step: 'hop', url: 'https://girisv3.itu.edu.tr/Login.aspx?identityGuid=b&s=1' });
  strict.deepEqual(logic.loginStep(guid('a', 'Bir') + guid('b', 'İki'), base, '020000002'), { step: 'unclear' });
  strict.equal(logic.izinIso('5.1.2026'), '2026-01-05');
  strict.equal(logic.izinIso('25.12.2026'), '2026-12-25');
  const d = logic.izinDates('End', '5.1.2026');
  strict.equal(d.RadDatePickerEndDate, '2026-01-05');
  strict.equal(d['RadDatePickerEndDate$dateInput'], '5.1.2026');
  strict.equal(JSON.parse(d.RadDatePickerEndDate_dateInput_ClientState).valueAsString, '2026-01-05-00-00-00');
  console.log('login steps + izin dates ok');
}
// ── humanError: raw fetch/HTTP errors become Turkish sentences; app-written messages pass through.
{
  const { humanError } = logic;
  strict.match(humanError(new TypeError('Network request failed')), /İnternet/);
  strict.match(humanError(new Error('Aborted')), /yanıt vermedi/);
  strict.match(humanError(new Error('GetX: HTTP 503')), /sunucusunda/);
  strict.match(humanError(new Error('OBS hatası (502)')), /sunucusunda/);
  strict.equal(humanError(new Error('En az 20,00 ₺ yüklenebilir')), 'En az 20,00 ₺ yüklenebilir');
  strict.equal(humanError(undefined), 'Yüklenemedi');
  strict.match(humanError(new TypeError('n.default.getValueWithKeyAsync is not a function')), /Beklenmedik/);
  console.log('humanError ok');
}
// ── yüklenmiş ödev: teslim hatırlatması (uydurma kimlik ve ders)
{
  const { submittedOnPage, odevToCheck, odevOpen, pruneChecked } = logic;
  const form = (inner) => `<html><body><form method="post" action="x">${inner}</form></body></html>`;
  strict.equal(submittedOnPage(form('<a id="ctl00_ContentPlaceHolder1_lbOdevDosyalar" href="javascript:__doPostBack()">indirin</a>')), true);
  strict.equal(submittedOnPage(form('<span>Henüz dosya yüklemediniz</span>')), false);
  strict.equal(submittedOnPage(form('<input name="ctl00$ContentPlaceHolder1$tbPassword" type="password">')), false); // giriş sayfası
  strict.equal(submittedOnPage('<html><body>Bakımdayız</body></html>'), false); // form yok
  strict.equal(submittedOnPage('lbOdevDosyalar'), false); // sayfa değil (düz metin)
  strict.equal(submittedOnPage(''), false);

  const H = 3600e3, now = 1e12, every = 3 * H, ahead = 24 * H;
  const odev = (id, hoursToReminder) => ({ OdevId: id, DersKodu: 'XYZ 101', OdevBaslik: 'Deneme', OdevTeslimBitis: `/Date(${now + (hoursToReminder + 24) * H})/` });
  const near = odev(1, 5), far = odev(2, 40), fired = odev(3, -1), late = odev(4, 23.9);
  const ids = (xs) => xs.map((o) => o.OdevId);
  const all = [near, far, fired, late];
  strict.deepEqual(ids(odevToCheck(all, {}, now, ahead, every)), [1, 4]); // yakın olmayana ve zamanı gelmiş olana bakılmaz
  strict.deepEqual(ids(odevToCheck(all, { 1: { done: true, at: now - 9 * H } }, now, ahead, every)), [4]); // yüklenmiş bir daha sorulmaz
  strict.deepEqual(ids(odevToCheck(all, { 1: { at: now - H }, 4: { at: now - 2 * H } }, now, ahead, every)), []); // aralık dolmadan sorulmaz (hatalı deneme dahil)
  strict.deepEqual(ids(odevToCheck(all, { 1: { at: now - 3 * H }, 4: { at: now - 4 * H } }, now, ahead, every)), [1, 4]); // aralık doldu
  strict.deepEqual(odevToCheck([far, fired], {}, now, ahead, every), []); // bakılacak ödev yoksa oturum açılmaz

  // yüklenmiş olan yeniden kurulmaz; kontrol başarısızsa (kayıt yok ya da done değil) hatırlatma kalır
  strict.deepEqual(ids(odevOpen(all, { 1: { done: true, at: now } })), [2, 3, 4]);
  strict.deepEqual(ids(odevOpen(all, { 1: { at: now }, 4: { at: now } })), [1, 2, 3, 4]);
  // listeden düşen ödevin kaydı silinir
  strict.deepEqual(pruneChecked({ 1: { done: true, at: 1 }, 99: { done: true, at: 1 } }, all), { 1: { done: true, at: 1 } });
  console.log('submitted-odev reminders ok');
}
// ── denetim 12-22: hata sayfaları, dosya parçası, ring tarihi, izin tarihi, tek haneli saat.
{
  const { filePart, humanError, isoDay, isSitePage, izinDay, todayLessons, vehicleFix } = logic;
  const H = 'ninova.itu.edu.tr', ok = '<form id="aspnetForm"></form>';
  strict.equal(isSitePage(ok, `https://${H}/Kampus1`, H), true);
  strict.equal(isSitePage('<h1>Service Unavailable</h1>', `https://${H}/Kampus1`, H), false);
  strict.equal(isSitePage(ok, 'https://girisv3.itu.edu.tr/Login.aspx', H), false);
  strict.equal(isSitePage('<form><input name="tbPassword"></form>', `https://${H}/x`, H), false);
  // Live shape 12-22: "/Date(ms)/", which Date.parse can't read (the ring was never snapped to its route).
  strict.equal(vehicleFix({ LastUpdate: '/Date(1797927665000)/', Latitude: 41.1, Longitude: 29, Speed: 27 }).t, 1797927665);
  strict.equal(vehicleFix({ LastUpdate: null, Latitude: 0, Longitude: 0, Speed: 0 }).t, 0);
  strict.deepEqual(['24.12.2026', '1.1.2027'].map((d) => +new Date(izinDay(d)).getDate()), [24, 1]);
  for (const bad of ['12.24.2026', '31.02.2026', '5.5.26', '']) strict.ok(Number.isNaN(izinDay(bad)), bad);
  strict.equal(isoDay(new Date(2026, 0, 5, 0, 30)), '2026-01-05');
  strict.equal(todayLessons([{ code: 'A 1', name: 'x', yerZaman: 'Salı 9:30-11:29 / Ayazağa, EEB 1' }], 2, 600)[0].state, 'now');
  strict.match(humanError(new Error('fetch failed: Unable to resolve host "mobil.itu.edu.tr"')), /İnternet/);
  strict.match(humanError(new Error('fetch failed: Fetch request has been canceled')), /yanıt vermedi/);
  // The real converter behind Expo's fetch: { uri } parts throw there, ours must go through with its bytes and name.
  const conv = readFileSync(new URL('../node_modules/expo/src/winter/fetch/convertFormData.ts', import.meta.url), 'utf8').replace(/^import .*$/gm, '');
  const { convertFormDataAsync } = await import(`data:text/javascript,${encodeURIComponent(ts.transpileModule(conv, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText)}`);
  const part = filePart({ name: 'rapor.pdf', mimeType: 'application/pdf' }, async () => new TextEncoder().encode('%PDF-1'));
  const { body } = await convertFormDataAsync({ entries: () => [['a$fuUpload', part]] });
  strict.match(new TextDecoder().decode(body), /name="a\$fuUpload"; filename="rapor\.pdf"\r\ncontent-type: application\/pdf\r\n\r\n%PDF-1\r\n/);
  console.log('audit 12-22 ok');
}

// ── api.ts itself, with the native modules faked: cache, sign-out race, error pages, courses.psv.
{
  const store = new Map(), secure = new Map(), files = {};
  let hits = [], reply = () => { throw new Error('no reply set'); };
  const mocks = {
    './logic': logic, fflate: {}, 'expo-sharing': {}, 'expo-file-system': { Directory: class { list() { return []; } }, File: class { constructor(u) { this.u = u; } bytes() { return Promise.resolve(files[this.u]); } }, FileMode: {}, Paths: {} },
    '@react-native-async-storage/async-storage': { __esModule: true, default: {
      getItem: async (k) => { const v = store.get(k) ?? null; if (v && v.length > 2 ** 21) throw new Error('Row too big to fit into CursorWindow'); return v; },
      setItem: async (k, v) => { store.set(k, v); }, getAllKeys: async () => [...store.keys()], removeMany: async (ks) => { ks.forEach((k) => store.delete(k)); } } },
    'expo-secure-store': { getItemAsync: async (k) => secure.get(k) ?? null, setItemAsync: async (k, v) => { secure.set(k, v); }, deleteItemAsync: async (k) => { secure.delete(k); } },
    'expo-crypto': { getRandomBytes: (n) => new Uint8Array(n) },
    'react-native/Libraries/Network/RCTNetworking': { default: { clearCookies: (cb) => cb() } },
  };
  const js = ts.transpileModule(readFileSync(new URL('../src/api.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const api = {};
  const fakeFetch = async (url, init) => { hits.push(url); const r = await reply(url, init); return { ok: (r.status ?? 200) < 400, status: r.status ?? 200, url: r.url ?? url, headers: new Headers(r.headers), text: async () => r.body, json: async () => JSON.parse(r.body) }; };
  new Function('exports', 'require', 'fetch', js)(api, (m) => { if (!(m in mocks)) throw new Error(`unmocked ${m}`); return mocks[m]; }, fakeFetch);
  const tick = () => new Promise((r) => setTimeout(r, 5));

  // cached(): stored copy at once; fetched again only when older than FRESH; listeners see the new copy.
  let n = 0, told = [];
  const get = () => api.cached('x', async () => ++n);
  api.swr.listeners.add(async () => { told.push(store.get('c:x')); });
  strict.equal(await get(), 1); await get(); await tick(); strict.equal(n, 1);
  api.swr.at.clear(); strict.equal(await get(), 1); await tick(); strict.equal(n, 2); strict.deepEqual(told, ['2']);
  strict.equal(await api.fresh(true, get), 3); // pull-to-refresh ignores FRESH
  api.swr.listeners.clear();

  // Background check: a forced feed read returns the new assignment itself (not the stored copy) and tells open screens once.
  const feed = (...ids) => ({ body: JSON.stringify({ StatusCode: 0, NinovaOdevListesi: ids.map((OdevId) => ({ OdevId })) }) });
  const read = async (force) => (await api.fresh(force, () => api.ituLive.getNinovaFeed())).NinovaOdevListesi.length;
  let calls = 0; api.swr.listeners.add(() => { calls++; });
  reply = () => feed(1); strict.equal(await read(true), 1);
  reply = () => feed(1, 2); strict.equal(await read(false), 1); // screens: stored copy first
  strict.equal(await read(true), 2); await tick(); strict.equal(calls, 1);
  await read(true); await tick(); strict.equal(calls, 1); // unchanged: quiet
  reply = () => { throw new Error('offline'); }; strict.equal(await read(true), 2);
  api.swr.listeners.clear();

  // Portal: an error page is an error, never "withdrawn ✓" or an empty dorm record.
  const P = 'https://portal.itu.edu.tr', row = `<form><table><tr><td><a onclick="cancelVacationDemand('7')">x</a></td></tr></table></form>`;
  let posted = false;
  reply = (u, i) => (i?.method === 'POST' ? (posted = true, { body: '<form></form>' }) : /geri-cek/.test(u) ? { body: '<form><input id="btnEvet"></form>' } : posted ? { status: 503, body: '<h1>Service Unavailable</h1>' } : { body: row });
  await strict.rejects(api.cancelIzin('1', '7'), /doğrulanamadı/);
  strict.ok(posted);
  reply = () => ({ body: '<h1>Bakım</h1>' });
  await strict.rejects(api.getYurt(), /Portal sayfası açılmadı/);
  strict.equal(store.has('c:yurt'), false);

  // Ninova: a broken page isn't "upload closed"; a good one gets the file's bytes.
  const o = { OdevId: 9, DetailQuery: '&DersId=1&SinifId=2&OdevId=9' };
  reply = (u) => (/Login\.aspx/.test(u) ? { body: '' } : { status: 503, body: 'x' });
  await strict.rejects(api.uploadSubmission(o, [{ uri: 'u', name: 'a.zip', size: 1 }]), /Ninova sayfası açılmadı/);
  files.u = new Uint8Array([1, 2]);
  let sent;
  const RealFD = globalThis.FormData;
  globalThis.FormData = class { p = []; append(k, v) { this.p.push([k, v]); } };
  reply = (u, i) => (i?.method === 'POST' ? (sent = i.body.p, { body: 'uyari-yesil' }) : { body: '<form><table><tr><td>Kod</td><td><input type="file" name="f1"></td><td>*.zip</td></tr></table></form>' });
  await api.uploadSubmission(o, [{ uri: 'u', name: 'a.zip', size: 2 }]);
  globalThis.FormData = RealFD;
  strict.deepEqual(await sent.find(([k]) => k === 'f1')[1].bytes(), files.u);

  // Boards: the course list comes from the cache, so the session must be opened first.
  store.set('c:ninova:courses', JSON.stringify([{ path: '/Sinif/1.2', code: 'A 1', label: 'x' }]));
  await api.signOut(); store.set('c:ninova:courses', JSON.stringify([{ path: '/Sinif/1.2', code: 'A 1', label: 'x' }])); api.swr.at.set('c:ninova:courses', Date.now());
  hits = []; reply = () => ({ body: '<form></form>' });
  strict.deepEqual(await api.listBoard(), { threads: [], failed: [] });
  strict.match(hits[0], /Login\.aspx/);

  // courses.psv: 16 readers, one download; what is stored can be read back (under Android's 2 MB).
  hits = []; reply = () => ({ body: Array.from({ length: 11000 }, (_, i) => `BLG ${100 + i}|Ders|tr|3|5|${i ? 'BLG 100 MIN DD' : 'Yok'}|t|${'uzun açıklama '.repeat(25)}`).join('\n') });
  const r = await Promise.all([api.searchCourses('BLG100'), ...Array.from({ length: 15 }, () => api.unlocks('BLG 100'))]);
  strict.equal(hits.length, 1); strict.equal(r[1].length, 10999);
  strict.ok(store.get('ituhelper:courses.psv').length < 2 ** 21);

  // Two student records: Kepler (picked on OBS itself) and Kampüs Kart (picked on girisv3) both end up logged in, as the active one.
  secure.set('itu.creds', '{"userName":"a","password":"b"}'); secure.set('itu.session', '{"ITUNumber":"020000002"}');
  const SSO = 'https://girisv3.itu.edu.tr/', OBS = 'https://obs.itu.edu.tr/', KART = 'https://kampuskart.itu.edu.tr/';
  const rec = (href, no, durum) => `<table><tr><th>Öğrenci No:</th><td>${no}</td></tr><tr><th>Durum:</th><td>${durum}</td></tr></table><a href="${href}${no}">Seç</a>`;
  const recs = (href) => rec(href, '010000001', 'Yatay Geçiş') + rec(href, '020000002', 'Aktif');
  const form = { url: `${SSO}Login.aspx`, body: '<form action="./Login.aspx"><input name="tbPassword" type="password"></form>' };
  const server = (as = '', sso = false) => (u, i) => {
    if (u === `${OBS}ogrenci/auth/jwt`) return { body: as ? 'a.b.c' : '<html>' };
    if (u.startsWith(`${OBS}api/`)) return { body: '{"ogrenciProgramBilgiListesi":[]}' };
    if (u.includes('SetIdentity?no=')) { as = u.slice(-9); return { url: `${OBS}ogrenci/`, body: '' }; }
    if (u.includes('identityGuid=')) { as = u.slice(-9); return { url: KART, body: '' }; }
    if (u === KART) return as ? { body: `KART NO ${as}</span><form id="FORM_PARA_YUKLEME"><input type="hidden" name="__RequestVerificationToken" value="t"></form>` } : { url: `${KART}User/Login`, body: '' };
    if (i?.method === 'POST') sso = true; else if (!sso) return form;
    return hits.some((h) => h.startsWith(KART)) ? { url: `${SSO}SelectIdentity.aspx`, body: recs('/Login.aspx?identityGuid=') } : { url: `${OBS}login/SelectIdentity`, body: recs('/login/SetIdentity?no=') };
  };
  api.resetKepler(); hits = []; reply = server();
  strict.deepEqual(await api.kepler.programlar(), []);
  strict.deepEqual(hits.filter((h) => /Identity\?/.test(h)), [`${OBS}login/SetIdentity?no=020000002`]);
  hits = []; reply = server();
  strict.equal((await api.kartHome()).cardNo, '020000002');

  // Sign out while the start-up login is still running: the old session must not come back.
  secure.set('itu.creds', '{"userName":"a","password":"b"}'); secure.set('itu.session', '{"Token":"old"}');
  let answer; reply = () => new Promise((res) => { answer = () => res({ body: '{"StatusCode":0,"Session":{"IsAuthenticated":true,"Token":"new"}}' }); });
  await api.restore(); await tick(); await api.signOut(); answer(); await tick();
  strict.equal(secure.has('itu.session'), false);
  console.log('api (faked natives) ok');
}
console.log('all logic tests passed');
