import { Stack } from 'expo-router';
import { COLORS } from '../../../src/lib/constants';
export default function LoansLayout() {
  return <Stack screenOptions={{ headerStyle: { backgroundColor: COLORS.primary }, headerTintColor: '#fff', headerTitleStyle: { fontWeight: 'bold' } }}>
    <Stack.Screen name="index" options={{ title: 'Loans' }} />
    <Stack.Screen name="add" options={{ title: 'Add Loan' }} />
    <Stack.Screen name="[id]" options={{ title: 'Loan Details' }} />
  </Stack>;
}
