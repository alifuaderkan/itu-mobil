import { MD3LightTheme, MD3DarkTheme } from 'react-native-paper';

// ITU brand blue as the Material 3 seed/primary (also the fallback for dynamic color).
export const ITU_SEED = '#004B93';
const ITU = ITU_SEED;

export const lightTheme = {
  ...MD3LightTheme,
  colors: { ...MD3LightTheme.colors, primary: ITU, secondary: '#5B6B7B' },
};

export const darkTheme = {
  ...MD3DarkTheme,
  colors: { ...MD3DarkTheme.colors, primary: '#9FCBFF', secondary: '#B9C6D3' },
};
