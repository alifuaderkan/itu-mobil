// Self-checks for src/logic.ts (pure code, no RN imports). Run: node scripts/test.mjs [--live] [--print]
//   --live   ituhelper: real itu-helper data parses, some EEB room is free on a weekday morning
//   --print  food icons: print every dish with its icon
import strict from 'node:assert/strict';
import loose from 'node:assert';
import { readFileSync } from 'node:fs';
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

// Live shape 12-14: 6 of 7 held hours attended, 21 hours in the term → 1 absent, floor(21*0.3)=6 allowed → 5 left.
assert.deepEqual(attendance('%85.714', '6 / 21 (%28.6)'), { rate: 85.714, attended: 6, total: 21, held: 7, absent: 1, left: 5 });
assert.deepEqual(attendance('%100', '12 / 42 (%28.6)'), { rate: 100, attended: 12, total: 42, held: 12, absent: 0, left: 12 });
assert.equal(attendance('%50', '3 / 14 (%21.4)').left, 4 - 3);                 // over the limit soon
assert.equal(attendance('%0', '0 / 28 (%0)').held, 0);                           // nothing held yet: no divide-by-zero
assert.equal(attendance(null, '6 / 21'), null);
assert.equal(attendance('%85', ''), null);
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

strict.equal(logic.gradedCredits([{ kredisiDec: 3, harfNotu: 'AA' }, { kredisiDec: 4, harfNotu: 'FF' }, { kredisiDec: 3, harfNotu: null }, { kredisiDec: 2, harfNotu: 'BL' }]), 7);
strict.equal(logic.simulate(0, 0, [{ credit: 3, grade: 'AA' }, { credit: 3, grade: 'CC' }]), 3);
strict.equal(logic.hash32(''), 0x811c9dc5); strict.equal(logic.hash32('a'), 0xe40c292c);

console.log('all logic tests passed');
