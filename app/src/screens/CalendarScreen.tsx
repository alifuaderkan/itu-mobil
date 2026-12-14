import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Appbar, Card, List, Text, useTheme } from 'react-native-paper';
import Header from '../components/Header';
import { LoadScroll, useLoad } from '../components/useLoad';
import { Hero, Pill, type Tone } from '../components/Tone';
import { page } from '../api/web';
import { parseCalendar, type CalRow } from '../api/html';
import { Accordion } from '../components/Motion';

const URL = 'https://www.takvim.sis.itu.edu.tr/AkademikTakvim/TR/akademik-takvim/AkademikTakvimTablo.php';

// "12 gün kaldı" → 12, "Devam ediyor. Bitmesine 3 gün" → 'now', past → null.
const daysLeft = (r: CalRow): number | 'now' | null => (r.past ? null : /^Devam/.test(r.left) ? 'now' : +(/(\d+) gün kaldı/.exec(r.left)?.[1] ?? NaN) || 0);
const label = (d: number | 'now' | null, r: CalRow) => (d === 'now' ? 'Sürüyor' : d === null ? r.left.replace(/ gün geçti/, ' gün önce') : d === 0 ? 'Bugün' : `${d} gün`);
const toneOf = (d: number | 'now' | null): Tone => (d === null ? 'muted' : d === 'now' ? 'ok' : d <= 3 ? 'bad' : d <= 14 ? 'warn' : 'info');
const shortTitle = (s: string) => s.replace(/^\d{4}-\d{4} Eğitim - Öğretim Yılı /, '').replace(/ Akademik Takvimi$| Takvimi$/, '');

// Public academic calendar (no login). Next date up top; each calendar is an accordion, past rows hidden unless toggled.
export default function CalendarScreen() {
  const state = useLoad(async () => parseCalendar(await (await page(URL)).res.text()));
  const [past, setPast] = useState(false);
  const [open, setOpen] = useState<number | null>(0);
  const t = useTheme();
  const cals = state.data ?? [];
  const next = cals[0]?.rows.find((r) => !r.past);
  const nd = next ? daysLeft(next) : null;

  return (
    <View style={styles.flex}>
      <Header title="Akademik Takvim" subtitle={cals[0]?.title.match(/^\d{4}-\d{4}/)?.[0]}>
        <Appbar.Action icon={past ? 'history' : 'calendar-arrow-right'} onPress={() => setPast((p) => !p)}
          accessibilityLabel={past ? 'Geçmiş tarihleri gizle' : 'Geçmiş tarihleri göster'} />
      </Header>
      <LoadScroll state={state} empty={!cals.length && 'Takvim bulunamadı.'}>
        <View style={styles.body}>
          {next && (
            <Hero icon="calendar-star" title="Sıradaki tarih" value={nd === 'now' ? 'Şimdi' : nd === 0 ? 'Bugün' : String(nd)}
              suffix={typeof nd === 'number' && nd > 0 ? 'gün' : undefined}>
              <Text variant="titleMedium" style={{ color: t.colors.onSecondaryContainer }}>{next.event}</Text>
              <Text variant="bodyMedium" style={{ color: t.colors.onSecondaryContainer, opacity: 0.8 }}>{next.date}</Text>
            </Hero>
          )}
          {cals.map((c, i) => {
            const rows = past ? c.rows : c.rows.filter((r) => !r.past);
            return (
              <Card key={i} mode="elevated" style={styles.clip}>
                <Accordion title={shortTitle(c.title)} titleNumberOfLines={2} expanded={open === i} onPress={() => setOpen(open === i ? null : i)}
                  description={`${rows.length} tarih`} left={(p) => <List.Icon {...p} icon={i === 0 ? 'school-outline' : 'calendar-month-outline'} />}
                  style={styles.acc} theme={{ colors: { background: 'transparent' } }}>
                  {rows.map((r, j) => {
                    const d = daysLeft(r);
                    const showSection = r.section && r.section !== rows[j - 1]?.section;
                    return (
                      <View key={j}>
                        {showSection && <List.Subheader>{r.section}</List.Subheader>}
                        <List.Item title={r.event} titleNumberOfLines={4} description={r.date} style={[styles.item, r.past && styles.dim]}
                          right={() => <View style={styles.pill}><Pill tone={toneOf(d)}>{label(d, r)}</Pill></View>} />
                      </View>
                    );
                  })}
                  {!rows.length && <Text style={styles.pad}>Yaklaşan tarih yok.</Text>}
                </Accordion>
              </Card>
            );
          })}
        </View>
      </LoadScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 12, gap: 12 },
  clip: { overflow: 'hidden' },
  acc: { backgroundColor: 'transparent' },
  item: { paddingRight: 16 },
  pill: { justifyContent: 'center', marginLeft: 8 },
  dim: { opacity: 0.5 },
  pad: { padding: 16, textAlign: 'center', opacity: 0.7 },
});
