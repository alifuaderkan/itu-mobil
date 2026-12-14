import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Banner, Card, Chip, List, SegmentedButtons, Text, useTheme } from 'react-native-paper';
import Header, { BarSpace } from '../components/Header';
import { ituLive, type Besin, type DailyMenu } from '../api/client';
import { foodIcon } from '../foodIcons';
import { Accordion } from '../components/Motion';

const DAYS = 14;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const days = Array.from({ length: DAYS }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d; });
const dayLabel = (d: Date, i: number) => i === 0 ? 'Bugün' : i === 1 ? 'Yarın'
  : d.toLocaleDateString('tr-TR', { weekday: 'short', day: 'numeric', month: 'short' });
// "Enerji (kcal)" → ["Enerji", "kcal"]
const unit = (b: Besin) => { const m = /^(.*?)\s*\((.*)\)$/.exec(b.ValueName); return m ? [m[1], m[2]] : [b.ValueName, '']; };
const besinLine = (l: Besin[] | null) => (l ?? []).map((b) => { const [n, u] = unit(b); return `${n} ${b.Amount}${u === 'kcal' ? ' kcal' : u}`; }).join(' · ');

type Food = NonNullable<DailyMenu['FoodList']>[number];
// "Tatlı-Salata-Meyve-İçecek Çeşitleri": you take only ONE of these, so the server's TotalBesinList (sum of all) over-counts.
const isChoice = (f: Food) => /tatlı|salata|meyve|içecek/i.test(f.FoodType ?? '');
const typeLabel = (t: string) => t.replace(/\s*çeşitleri\s*$/i, '');
const num = (s: string) => parseFloat(s.replace(/\./g, '').replace(',', '.')) || 0;
// Per-nutrient sums over the dishes actually on your tray, in the server's "1234,56" format.
function totals(foods: Food[]): Besin[] {
  const sums = new Map<string, number>();
  for (const f of foods) for (const b of f.FoodBesinList ?? []) sums.set(b.ValueName, (sums.get(b.ValueName) ?? 0) + num(b.Amount));
  return [...sums].map(([ValueName, v]) => ({ ValueName, Amount: v.toFixed(2).replace('.', ',') }));
}

export default function FoodScreen() {
  const theme = useTheme();
  const [day, setDay] = useState(0);
  // Default to dinner after 14:00, like the cafeteria switches over.
  const [meal, setMeal] = useState<'0' | '1'>(new Date().getHours() >= 14 ? '1' : '0');
  const [vegan, setVegan] = useState(false);
  const [menu, setMenu] = useState<DailyMenu | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { setMenu(await ituLive.getDailyMenu(iso(days[day]), (+meal + (vegan ? 2 : 0)) as 0 | 1 | 2 | 3)); }
    catch (e: any) { setMenu(null); setError(e?.message ?? 'Menü yüklenemedi'); }
    setLoading(false);
  }, [day, meal, vegan]);

  useEffect(() => { load(); }, [load]);

  const foods = menu?.FoodList ?? [];
  const choices = foods.filter(isChoice);
  const [pick, setPick] = useState(0);
  useEffect(() => setPick(0), [menu]);
  const tray = [...foods.filter((f) => !isChoice(f)), ...(choices.length ? [choices[Math.min(pick, choices.length - 1)]] : [])];
  const sum = totals(tray);
  return (
    <View style={styles.flex}>
      <Header title="Yemekhane" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.daysRow} contentContainerStyle={styles.days}>
        {days.map((d, i) => <Chip key={i} selected={i === day} showSelectedOverlay onPress={() => setDay(i)}>{dayLabel(d, i)}</Chip>)}
      </ScrollView>
      <View style={styles.controls}>
        <SegmentedButtons style={styles.flex} value={meal} onValueChange={(v) => setMeal(v as '0' | '1')} buttons={[
          { value: '0', label: 'Öğle', icon: 'weather-sunny' },
          { value: '1', label: 'Akşam', icon: 'weather-night' },
        ]} />
        <Chip selected={vegan} showSelectedOverlay icon="leaf" onPress={() => setVegan(!vegan)}>Vegan</Chip>
      </View>
      <ScrollView refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
        {error && <Banner visible actions={[{ label: 'Tekrar dene', onPress: load }]}>{error}</Banner>}
        {!!foods.length && (
          <Card style={styles.card} mode="contained"
            theme={{ colors: { surfaceVariant: theme.colors.secondaryContainer, onSurface: theme.colors.onSecondaryContainer } }}>
            <Card.Content>
              <Text variant="labelMedium">Toplam{choices.length > 1 ? ' · seçtiğin tatlı/salata/meyve/içecekle' : ''}</Text>
              <Text variant="headlineMedium">{sum.find((b) => /kcal/.test(b.ValueName))?.Amount ?? '—'} kcal</Text>
              <Text variant="bodySmall">{besinLine(sum.filter((b) => !/kcal/.test(b.ValueName)))}</Text>
              {/* Only one dessert/salad/fruit/drink can be taken: pick it here (rows below only expand). */}
              {choices.length > 1 && (
                <View style={styles.picks}>
                  {choices.map((c, i) => (
                    <Chip key={i} compact selected={i === pick} showSelectedOverlay icon={foodIcon(c.FoodType ?? '', c.FoodName)} onPress={() => setPick(i)}>{c.FoodName}</Chip>
                  ))}
                </View>
              )}
            </Card.Content>
          </Card>
        )}
        {foods.map((f, i) => {
          const kcal = f.FoodBesinList?.find((b) => /kcal/.test(b.ValueName))?.Amount;
          return (
            <Accordion key={i} title={f.FoodName} description={[typeLabel(f.FoodType ?? ''), kcal && `${kcal} kcal`].filter(Boolean).join(' · ')}
              left={(p) => <List.Icon {...p} icon={foodIcon(f.FoodType ?? '', f.FoodName)} />}
              titleStyle={choices.length > 1 && isChoice(f) && choices[pick] !== f ? styles.unpicked : undefined}>
              <View style={styles.body}>
                <Text variant="bodySmall">{besinLine(f.FoodBesinList)}</Text>
                {!!f.FoodSideEffects?.length && (
                  <View style={styles.chips}>
                    {[...new Set(f.FoodSideEffects.map((a) => a.trim()))].map((a) => <Chip key={a} compact icon="alert-circle-outline">{a}</Chip>)}
                  </View>
                )}
              </View>
            </Accordion>
          );
        })}
        {!foods.length && !error && <Text style={styles.pad}>{loading ? 'Yükleniyor…' : 'Bu öğün için menü yok.'}</Text>}
        <BarSpace />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  daysRow: { flexGrow: 0, flexShrink: 0 },
  days: { gap: 8, paddingHorizontal: 12, paddingTop: 12 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  card: { marginHorizontal: 12, marginBottom: 8 },
  body: { paddingHorizontal: 24, paddingBottom: 16, gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  picks: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  unpicked: { opacity: 0.5 },
  pad: { padding: 24, textAlign: 'center', opacity: 0.7 },
});
