import React from 'react';
import { View } from 'react-native';
import { List, Divider } from 'react-native-paper';
import { router } from 'expo-router';
import { useAuth } from '../../../src/providers/AuthProvider';
import { useSociety } from '../../../src/providers/SocietyProvider';
import { COLORS } from '../../../src/lib/constants';

export default function MoreScreen() {
  const { signOut } = useAuth();
  const { isAdmin } = useSociety();
  return (
    <View style={{ flex: 1, backgroundColor: COLORS.card }}>
      <List.Section>
        <List.Item title="Expenses" description="Track society expenses" left={(p) => <List.Icon {...p} icon="receipt" />} onPress={() => router.push('/(main)/(expenses)')} />
        <Divider />
        <List.Item title="Financial Overview" description="Yearly financial summary" left={(p) => <List.Icon {...p} icon="chart-bar" />} onPress={() => router.push('/(main)/(more)/financial-overview')} />
        <Divider />
        {isAdmin && <><List.Item title="Society Settings" description="Edit society information" left={(p) => <List.Icon {...p} icon="cog" />} onPress={() => router.push('/(main)/(more)/settings')} /><Divider /></>}
        <List.Item title="Switch Society" description="Manage multiple societies" left={(p) => <List.Icon {...p} icon="swap-horizontal" />} onPress={() => router.push('/(main)/(more)/society-select')} />
        <Divider />
        <List.Item title="Sign Out" left={(p) => <List.Icon {...p} icon="logout" color={COLORS.danger} />} titleStyle={{ color: COLORS.danger }} onPress={signOut} />
      </List.Section>
    </View>
  );
}
