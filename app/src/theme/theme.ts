import { MD3LightTheme, MD3DarkTheme } from 'react-native-paper';

// ITU brand blue as the Material 3 seed/primary.
const ITU = '#004B93';

export const lightTheme = {
  ...MD3LightTheme,
  colors: { ...MD3LightTheme.colors, primary: ITU, secondary: '#5B6B7B' },
};

export const darkTheme = {
  ...MD3DarkTheme,
  colors: { ...MD3DarkTheme.colors, primary: '#9FCBFF', secondary: '#B9C6D3' },
};
