import { Linking, StyleProp, TextStyle } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { splitLinks } from '../api/html';

// Body text with tappable links (see splitLinks).

export default function LinkText({ children, style }: { children: string; style?: StyleProp<TextStyle> }) {
  const theme = useTheme();
  return (
    <Text selectable style={style}>
      {splitLinks(children).map((p, i) => p.href
        ? <Text key={i} style={{ color: theme.colors.primary, textDecorationLine: 'underline' }} onPress={() => Linking.openURL(p.href!).catch(() => {})}>{p.text}</Text>
        : p.text)}
    </Text>
  );
}
