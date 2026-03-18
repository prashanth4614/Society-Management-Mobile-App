import { useEffect } from 'react';
import { View } from 'react-native';
import { Slot } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '../src/providers/AuthProvider';
import { SocietyProvider } from '../src/providers/SocietyProvider';
import { SyncProvider } from '../src/providers/SyncProvider';
import { ThemeProvider } from '../src/providers/ThemeProvider';
import { OfflineBanner } from '../src/components/common/OfflineBanner';
import { initLocalDatabase } from '../src/lib/database';

export default function RootLayout() {
  useEffect(() => { initLocalDatabase().catch(console.error); }, []);
  return (
    <ThemeProvider>
      <AuthProvider>
        <SocietyProvider>
          <SyncProvider>
            <StatusBar style="light" />
            <View style={{ flex: 1 }}>
              <OfflineBanner />
              <Slot />
            </View>
          </SyncProvider>
        </SocietyProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
