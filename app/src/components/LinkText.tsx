import { Linking, StyleProp, TextStyle } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

// Body text with tappable links: [label](url) (from parsed HTML anchors), http(s) URLs, bare www./chat.whatsapp.com-style hosts and e-mail addresses.
const LINK = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+|[\w.+-]+@[\w-]+\.[\w.-]+)/gi;
const TRAIL = /[.,;:!?)\]}'"»]+$/; // punctuation that ends a sentence, not the URL

export function splitLinks(text: string): { text: string; href?: string }[] {
  const out: { text: string; href?: string }[] = [];
  let last = 0;
  for (const m of text.matchAll(LINK)) {
    if (m[1]) { // [label](url)
      if (m.index! > last) out.push({ text: text.slice(last, m.index) });
      out.push({ text: m[1], href: m[2] });
      last = m.index! + m[0].length;
      continue;
    }
    let raw = m[0];
    const trail = TRAIL.exec(raw)?.[0] ?? '';
    raw = raw.slice(0, raw.length - trail.length);
    if (m.index! > last) out.push({ text: text.slice(last, m.index) });
    const href = raw.includes('@') && !raw.includes('/') ? `mailto:${raw}` : /^https?:/i.test(raw) ? raw : `https://${raw}`;
    out.push({ text: raw, href });
    last = m.index! + raw.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

export default function LinkText({ children, style }: { children: string; style?: StyleProp<TextStyle> }) {
  const theme = useTheme();
  return (
    <Text selectable style={style}>
      {splitLinks(children).map((p, i) => p.href
        ? <Text key={i} style={{ color: theme.colors.primary, textDecorationLine: 'underline' }} onPress={() => Linking.openURL(p.href!)}>{p.text}</Text>
        : p.text)}
    </Text>
  );
}
