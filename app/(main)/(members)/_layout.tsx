import { Stack } from 'expo-router';
import { COLORS } from '../../../src/lib/constants';
export default function MembersLayout() {
  return <Stack screenOptions={{ headerStyle: { backgroundColor: COLORS.primary }, headerTintColor: '#fff', headerTitleStyle: { fontWeight: 'bold' } }}>
    <Stack.Screen name="index" options={{ title: 'Members' }} />
    <Stack.Screen name="add" options={{ title: 'Add Member' }} />
    <Stack.Screen name="[id]" options={{ title: 'Member Details' }} />
  </Stack>;
}
