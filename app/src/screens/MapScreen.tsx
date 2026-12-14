import { useMemo, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { Chip, List, SegmentedButtons } from 'react-native-paper';
import { ituLive, type Marker as M } from '../api/client';
import Header from '../components/Header';
import LeafletMap from '../components/LeafletMap';
import { LoadScroll, useLoad } from '../components/useLoad';

const AYAZAGA: [number, number] = [41.1042, 29.0228];
export const openInMaps = (lat: number, lng: number, label: string) =>
  Linking.openURL(`geo:${lat},${lng}?q=${lat},${lng}(${encodeURIComponent(label)})`);

export default function MapScreen() {
  const state = useLoad(() => ituLive.getMarkerList());
  const [type, setType] = useState<string | null>(null);
  const [view, setView] = useState<'map' | 'list'>('map');
  const markers = useMemo(() => (state.data?.MarkerList ?? []).filter((m) => m.MarkerTypeKey !== 'Kampüs' && (!type || m.MarkerTypeKey === type)), [state.data, type]);

  return (
    <View style={styles.flex}>
      <Header title="Harita" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.row} contentContainerStyle={styles.chips}>
        <Chip selected={!type} showSelectedOverlay onPress={() => setType(null)}>Tümü</Chip>
        {state.data?.MarkerTypeList.map((t) => (
          <Chip key={t.MarkerTypeKey} selected={type === t.MarkerTypeKey} showSelectedOverlay onPress={() => setType(t.MarkerTypeKey)}>{t.MarkerTypeName}</Chip>
        ))}
      </ScrollView>
      <SegmentedButtons style={styles.seg} value={view} onValueChange={(v) => setView(v as 'map' | 'list')} buttons={[
        { value: 'map', label: 'Harita', icon: 'map-outline' }, { value: 'list', label: 'Liste', icon: 'format-list-bulleted' }]} />
      {view === 'map' ? (
        <LeafletMap style={styles.flex} center={AYAZAGA}
          pins={markers.map((m) => ({ lat: m.Latitude, lng: m.Longitude, title: m.MarkerName, subtitle: m.ParentMarkerName }))}
          onOpen={(p) => openInMaps(p.lat, p.lng, p.title)} />
      ) : (
        <LoadScroll state={state} empty={!markers.length && 'Yer yok.'}>
          {markers.map((m, i) => (
            <List.Item key={i} title={m.MarkerName} description={m.ParentMarkerName || m.MarkerDescription}
              left={(p) => <List.Icon {...p} icon="map-marker-outline" />} onPress={() => openInMaps(m.Latitude, m.Longitude, m.MarkerName)} />
          ))}
        </LoadScroll>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexGrow: 0, flexShrink: 0 },
  chips: { gap: 8, paddingHorizontal: 12, paddingTop: 12 },
  seg: { margin: 12 },
});
