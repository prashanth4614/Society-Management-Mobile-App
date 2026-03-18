import React from 'react';
import { View, StyleSheet, FlatList } from 'react-native';
import { Text, Card, Button, Chip } from 'react-native-paper';
import { router } from 'expo-router';
import { useSociety } from '../../../src/providers/SocietyProvider';
import { COLORS } from '../../../src/lib/constants';

export default function SocietySelectScreen() {
  const { memberships, currentSociety, selectSociety } = useSociety();
  function handleSelect(id: string) {
    selectSociety(id);
    if (router.canGoBack()) router.back();
    else router.replace('/(main)/(dashboard)');
  }

  return (
    <View style={s.container}>
      <Text style={s.header}>Your Societies</Text>
      <FlatList data={memberships} keyExtractor={(i) => i.id} contentContainerStyle={{ paddingBottom: 16 }}
        renderItem={({ item }) => {
          const active = item.society_id === currentSociety?.id;
          return (
            <Card style={[s.card, active && s.activeCard]} onPress={() => handleSelect(item.society_id)}>
              <Card.Content style={s.row}>
                <View style={{ flex: 1 }}>
                  <Text variant="titleMedium" style={{ color: COLORS.text, fontWeight: '600' }}>{item.society?.name || 'Unknown'}</Text>
                  <Text style={{ color: COLORS.textLight, fontSize: 13, marginTop: 2, textTransform: 'capitalize' }}>Role: {item.role}</Text>
                </View>
                {active && <Chip mode="flat" style={{ backgroundColor: COLORS.success + '20' }} textStyle={{ color: COLORS.success, fontSize: 12 }}>Active</Chip>}
              </Card.Content>
            </Card>
          );
        }}
        ListEmptyComponent={<View style={{ padding: 40, alignItems: 'center' }}><Text style={{ color: COLORS.textLight }}>No societies found</Text></View>}
      />
      <Button mode="contained" icon="plus" onPress={() => router.push('/(setup)/society-info')} style={s.addBtn}>Create New Society</Button>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, padding: 16 },
  header: { fontSize: 16, fontWeight: '600', color: COLORS.text, marginBottom: 16 },
  card: { marginBottom: 10, backgroundColor: COLORS.card, borderRadius: 12 },
  activeCard: { borderWidth: 2, borderColor: COLORS.secondary },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addBtn: { borderRadius: 8, marginTop: 8 },
});
