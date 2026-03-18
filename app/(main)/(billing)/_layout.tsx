import { Stack } from 'expo-router';
import { COLORS } from '../../../src/lib/constants';
export default function BillingLayout() {
  return <Stack screenOptions={{ headerStyle: { backgroundColor: COLORS.primary }, headerTintColor: '#fff', headerTitleStyle: { fontWeight: 'bold' } }}>
    <Stack.Screen name="index" options={{ title: 'Monthly Billing' }} />
  </Stack>;
}
