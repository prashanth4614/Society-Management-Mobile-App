import { Stack } from 'expo-router';
import { COLORS } from '../../../src/lib/constants';
export default function ExpensesLayout() {
  return <Stack screenOptions={{ headerStyle: { backgroundColor: COLORS.primary }, headerTintColor: '#fff', headerTitleStyle: { fontWeight: 'bold' } }}>
    <Stack.Screen name="index" options={{ title: 'Expenses' }} />
    <Stack.Screen name="add" options={{ title: 'Add Expense' }} />
    <Stack.Screen name="[id]" options={{ title: 'Expense Details' }} />
    <Stack.Screen name="documents" options={{ title: 'Documents' }} />
  </Stack>;
}
