import { Stack } from 'expo-router';
import { COLORS } from '../../src/lib/constants';
export default function SetupLayout() {
  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: COLORS.primary }, headerTintColor: '#fff', headerTitleStyle: { fontWeight: 'bold' } }}>
      <Stack.Screen name="society-info" options={{ title: 'Society Information' }} />
      <Stack.Screen name="committee-roles" options={{ title: 'Committee Roles' }} />
      <Stack.Screen name="complete" options={{ title: 'Setup Complete', headerShown: false }} />
    </Stack>
  );
}
