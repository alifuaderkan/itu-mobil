import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Appbar, List, Text, useTheme } from 'react-native-paper';
import Header from '../components/Header';
import { LoadScroll, useLoad } from '../components/useLoad';
import { page } from '../api/web';
import { parseCalendar } from '../api/html';

const URL = 'https://www.takvim.sis.itu.edu.tr/AkademikTakvim/TR/akademik-takvim/AkademikTakvimTablo.php';

// Public academic calendar (no login). Each calendar is an accordion; past rows hidden unless toggled.
export default function CalendarScreen() {
  const state = useLoad(async () => parseCalendar(await (await page(URL)).res.text()));
  const [past, setPast] = useState(false);
  const theme = useTheme();
  const cals = state.data ?? [];
  return (
    <View style={styles.flex}>
      <Header title="Akademik Takvim">
        <Appbar.Action icon={past ? 'history' : 'calendar-arrow-right'} onPress={() => setPast((p) => !p)}
          accessibilityLabel={past ? 'Geçmişi gizle' : 'Geçmişi göster'} />
      </Header>
      <LoadScroll state={state} empty={!cals.length && 'Takvim bulunamadı.'}>
        {cals.map((c, i) => {
          const rows = past ? c.rows : c.rows.filter((r) => !r.past);
          return (
            <List.Accordion key={i} title={c.title.replace(/^\d{4}-\d{4} Eğitim - Öğretim Yılı /, '')} titleNumberOfLines={2}
              description={c.title.match(/^\d{4}-\d{4}/)?.[0]} id={i}>
              {rows.map((r, j) => (
                <List.Item key={j} title={r.event} titleNumberOfLines={4} description={`${r.section ? `${r.section} · ` : ''}${r.date}`}
                  descriptionNumberOfLines={2} style={r.past ? styles.dim : undefined}
                  right={() => <Text variant="labelMedium" style={[styles.left, !r.past && /Devam|^[0-7] gün kaldı/.test(r.left) && { color: theme.colors.error }]}>
                    {r.left.replace(/^Devam ediyor\. ?/, 'Devam · ')}</Text>} />
              ))}
              {!rows.length && <Text style={styles.pad}>Yaklaşan tarih yok.</Text>}
            </List.Accordion>
          );
        })}
      </LoadScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  left: { alignSelf: 'center', maxWidth: 110, textAlign: 'right' },
  dim: { opacity: 0.5 },
  pad: { padding: 16, textAlign: 'center', opacity: 0.7 },
});
