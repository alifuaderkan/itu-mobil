import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Appbar, Banner, Card, SegmentedButtons, Text, useTheme } from 'react-native-paper';
import { ituLive, type ShuttleInfo } from '../api/client';
import Header from '../components/Header';
import LeafletMap from '../components/LeafletMap';
import { openInMaps } from './MapScreen';
import { LoadScroll, useLoad } from '../components/useLoad';
import { fmtDate } from '../util';

// Cells are "06:00", "9:30", "-" (no departure) or free text like "7:30-9:30 arası sürekli ring".
const mins = (t: string) => { const m = /^(\d{1,2}):(\d\d)$/.exec(t.trim()); return m ? +m[1] * 60 + +m[2] : null; };
const range = (t: string) => { const m = /(\d{1,2}:\d\d)\s*-\s*(\d{1,2}:\d\d)/.exec(t); return m ? [mins(m[1])!, mins(m[2])!] : null; };
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
// Index of the next departure (or the running continuous-ring row), -1 if none left today.
export const nextIdx = (cells: string[], now = nowMin()) => cells.findIndex((c) => {
  const r = range(c); if (r) return r[1] >= now;
  const m = mins(c); return m !== null && m >= now;
});

function Column({ title, times }: { title: string; times: string[] }) {
  const i = nextIdx(times);
  const r = i >= 0 ? range(times[i]) : null;
  const running = r && r[0] <= nowMin();
  const later = i >= 0 ? times.slice(i + 1).filter((c) => c !== '-').slice(0, 4) : [];
  return (
    <Card style={styles.col} mode="contained">
      <Card.Content>
        <Text variant="labelMedium" numberOfLines={3}>{title}</Text>
        <Text variant={running || r ? 'titleMedium' : 'headlineSmall'} style={styles.next}>
          {i < 0 ? '—' : running ? 'Şu an sürekli ring' : times[i]}
        </Text>
        <Text variant="bodySmall">{i < 0 ? 'Bugün sefer kalmadı' : later.length ? `Sonra: ${later.join('  ')}` : ''}</Text>
      </Card.Content>
    </Card>
  );
}

// Full timetable like the official app; past rows dimmed, next row highlighted.
function Table({ info }: { info: ShuttleInfo }) {
  const theme = useTheme();
  const [n1, n2] = [nextIdx(info.Rota1), nextIdx(info.Rota2)];
  const cell = (c: string, i: number, n: number) => (
    <Text style={[styles.cell, n >= 0 && i < n && styles.past, i === n && { color: theme.colors.primary, fontWeight: '700' }]}>{c}</Text>
  );
  return (
    <View style={[styles.table, { borderColor: theme.colors.outlineVariant }]}>
      {info.Rota1.map((c, i) => (
        <View key={i} style={[styles.row, { borderColor: theme.colors.outlineVariant }]}>
          {cell(c, i, n1)}{cell(info.Rota2[i] ?? '', i, n2)}
        </View>
      ))}
    </View>
  );
}

export default function ShuttleScreen() {
  const theme = useTheme();
  const [who, setWho] = useState<'student' | 'staff'>('student');
  const [view, setView] = useState<'times' | 'map'>('times');
  const times = useLoad(() => ituLive.getShuttleTimes());
  const pos = useLoad(() => ituLive.getShuttlePositions());
  const info: ShuttleInfo | undefined = who === 'student' ? times.data?.StudentShuttleInformation : times.data?.StaffShuttleInformation;
  const vehicles = pos.data?.VehicleList ?? [];

  return (
    <View style={styles.flex}>
      <Header title="Ring" subtitle={`${vehicles.length} araç takipte`}>
        {view === 'map' && <Appbar.Action icon="refresh" onPress={pos.reload} disabled={pos.loading} accessibilityLabel="Konumları yenile" />}
      </Header>
      <SegmentedButtons style={styles.seg} value={view} onValueChange={(v) => setView(v as 'times' | 'map')} buttons={[
        { value: 'times', label: 'Sefer saatleri', icon: 'clock-outline' }, { value: 'map', label: 'Canlı harita', icon: 'map-marker-radius' }]} />
      {/* The map lives outside the pull-to-refresh scroll: inside it, Android's refresh gesture stole map pans. */}
      {view === 'map' ? (
        <LeafletMap style={styles.map} center={[41.1035, 29.0245]} zoom={14}
          pins={vehicles.map((v) => ({ lat: v.Latitude, lng: v.Longitude, title: v.DeviceNo, color: v.TypeKey === 'staff' ? theme.colors.tertiary : theme.colors.primary,
            subtitle: `${v.TypeKey === 'staff' ? 'Personel' : 'Öğrenci'} · ${v.Speed} km/s · ${fmtDate(v.LastUpdate)}` }))}
          onOpen={(p) => openInMaps(p.lat, p.lng, p.title)} />
      ) : (
      <>
      <SegmentedButtons style={styles.seg} value={who} onValueChange={(v) => setWho(v as 'student' | 'staff')} buttons={[
        { value: 'student', label: 'Öğrenci', icon: 'school-outline' }, { value: 'staff', label: 'Personel', icon: 'briefcase-outline' }]} />
      <LoadScroll state={{ ...times, reload: () => { times.reload(); pos.reload(); } }}>
        {!!info?.AlertStatus && <Banner visible icon="alert">{[info.AlertTitle, info.AlertContent].filter(Boolean).join('\n')}</Banner>}
        {info && (
          <View style={styles.cols}>
            <Column title={info.Rota1Title} times={info.Rota1} />
            <Column title={info.Rota2Title} times={info.Rota2} />
          </View>
        )}
        {info && <Table info={info} />}
      </LoadScroll>
      </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  seg: { margin: 12 },
  cols: { flexDirection: 'row', gap: 8, paddingHorizontal: 12 },
  col: { flex: 1 },
  next: { marginVertical: 4 },
  map: { flex: 1, marginHorizontal: 12, marginBottom: 12 },
  table: { marginHorizontal: 12, marginBottom: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8 },
  row: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  cell: { flex: 1, textAlign: 'center', paddingVertical: 10, paddingHorizontal: 4 },
  past: { opacity: 0.4 },
});
