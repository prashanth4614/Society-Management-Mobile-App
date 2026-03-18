import { Stack } from 'expo-router';
import { COLORS } from '../../../src/lib/constants';
export default function MoreLayout() {
  return <Stack screenOptions={{ headerStyle: { backgroundColor: COLORS.primary }, headerTintColor: '#fff', headerTitleStyle: { fontWeight: 'bold' } }}>
    <Stack.Screen name="index" options={{ title: 'More' }} />
    <Stack.Screen name="financial-overview" options={{ title: 'Financial Overview' }} />
    <Stack.Screen name="settings" options={{ title: 'Society Settings' }} />
    <Stack.Screen name="society-select" options={{ title: 'Select Society' }} />
  </Stack>;
}
