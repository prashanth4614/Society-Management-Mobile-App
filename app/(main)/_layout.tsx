import { Tabs } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../../src/lib/constants';

export default function MainLayout() {
  return (
    <Tabs screenOptions={{
      tabBarActiveTintColor: COLORS.primary,
      tabBarInactiveTintColor: COLORS.textLight,
      tabBarStyle: { backgroundColor: COLORS.card, borderTopColor: COLORS.border, height: 60, paddingBottom: 8, paddingTop: 4 },
      tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      headerStyle: { backgroundColor: COLORS.primary },
      headerTintColor: '#fff',
      headerTitleStyle: { fontWeight: 'bold' },
    }}>
      <Tabs.Screen name="(dashboard)" options={{ title: 'Dashboard', headerShown: false, tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="view-dashboard" size={size} color={color} /> }} />
      <Tabs.Screen name="(members)" options={{ title: 'Members', headerShown: false, tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="account-group" size={size} color={color} /> }} />
      <Tabs.Screen name="(loans)" options={{ title: 'Loans', headerShown: false, tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="bank" size={size} color={color} /> }} />
      <Tabs.Screen name="(billing)" options={{ title: 'Billing', headerShown: false, tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="table-large" size={size} color={color} /> }} />
      <Tabs.Screen name="(expenses)" options={{ href: null, headerShown: false }} />
      <Tabs.Screen name="(more)" options={{ title: 'More', headerShown: false, tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="dots-horizontal" size={size} color={color} /> }} />
    </Tabs>
  );
}
