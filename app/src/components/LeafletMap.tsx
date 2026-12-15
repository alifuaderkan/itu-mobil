import { useEffect, useMemo, useRef } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { useTheme } from 'react-native-paper';
import { WebView } from 'react-native-webview';

// OpenStreetMap via Leaflet in a WebView: no Google Maps API key needed in the release APK (react-native-maps needs one).
export type Pin = { lat: number; lng: number; title: string; subtitle?: string; color?: string };

const html = (dark: boolean, center: [number, number], zoom: number, accent: string) => `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>html,body,#m{height:100%;margin:0;background:${dark ? '#1c1b1f' : '#eee'}}
${dark ? '.leaflet-tile{filter:invert(1) hue-rotate(180deg) brightness(.9) contrast(.9)}' : ''}
.pin{width:14px;height:14px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 3px #0008}
.leaflet-popup-content{font:14px sans-serif}.go{color:${accent};margin-top:4px}</style></head>
<body><div id="m"></div><script>
var map = L.map('m', { zoomControl: false }).setView(${JSON.stringify(center)}, ${zoom});
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
var layer = L.layerGroup().addTo(map), line = null, marks = [];
window.setLine = function (pts) {
  if (line) line.remove();
  line = L.polyline(pts, { color: '${accent}', weight: 4, opacity: 0.45, interactive: false }).addTo(map);
};
window.setPins = function (pins) {
  // same pin count: move the markers in place (keeps an open popup through the 2 s glide updates)
  if (marks.length === pins.length) {
    pins.forEach(function (p, i) {
      marks[i].setLatLng([p.lat, p.lng]);
      var c = marks[i].getPopup().getContent(); c.children[0].textContent = p.title; c.children[1].textContent = p.subtitle || '';
    });
    return;
  }
  layer.clearLayers(); marks = [];
  pins.forEach(function (p, i) {
    var icon = L.divIcon({ className: '', html: '<div class="pin" style="background:' + (p.color || '${accent}') + '"></div>', iconSize: [18, 18] });
    var el = document.createElement('div');
    el.innerHTML = '<b></b><div></div><div class="go">Yol tarifi ›</div>';
    el.children[0].textContent = p.title; el.children[1].textContent = p.subtitle || '';
    el.querySelector('.go').onclick = function () { window.ReactNativeWebView.postMessage(String(i)); };
    marks.push(L.marker([p.lat, p.lng], { icon: icon }).bindPopup(el).addTo(layer));
  });
};
window.ReactNativeWebView.postMessage('ready');
</script></body></html>`;

export default function LeafletMap({ pins, line, center, zoom = 15, style, onOpen }: {
  pins: Pin[]; line?: [number, number][]; center: [number, number]; zoom?: number; style?: StyleProp<ViewStyle>; onOpen?: (p: Pin) => void;
}) {
  const ref = useRef<any>(null); // WebView's generic ref type doesn't resolve here
  const { dark, colors } = useTheme();
  const source = useMemo(() => ({ html: html(dark, center, zoom, colors.primary), baseUrl: 'https://localhost/' }), [dark, colors.primary]);
  const push = () => ref.current?.injectJavaScript(`window.setPins && window.setPins(${JSON.stringify(pins)}); true;`);
  const pushLine = () => line && ref.current?.injectJavaScript(`window.setLine && window.setLine(${JSON.stringify(line)}); true;`);
  useEffect(push, [pins]);
  useEffect(pushLine, [line]);
  return (
    <WebView ref={ref} style={style} source={source} originWhitelist={['*']}
      onMessage={(e) => { const d = e.nativeEvent.data; if (d === 'ready') { pushLine(); push(); } else onOpen?.(pins[+d]); }} />
  );
}
