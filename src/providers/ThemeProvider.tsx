import React from 'react';
import { PaperProvider, MD3LightTheme } from 'react-native-paper';
import { COLORS } from '../lib/constants';

const theme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: COLORS.primary,
    secondary: COLORS.secondary,
    error: COLORS.danger,
    background: COLORS.background,
    surface: COLORS.card,
    onSurface: COLORS.text,
    outline: COLORS.border,
  },
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return <PaperProvider theme={theme}>{children}</PaperProvider>;
}
