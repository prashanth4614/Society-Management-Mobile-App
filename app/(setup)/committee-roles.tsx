import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { Text, TextInput, Button, IconButton, Card, HelperText } from 'react-native-paper';
import { router } from 'expo-router';
import { societyService } from '../../src/services/society.service';
import { useSociety } from '../../src/providers/SocietyProvider';
import { COLORS } from '../../src/lib/constants';
import type { CommitteeRole } from '../../src/types';

export default function CommitteeRolesScreen() {
  const { currentSociety } = useSociety();
  const [roles, setRoles] = useState<CommitteeRole[]>([]);
  const [name, setName] = useState('');
  const [level, setLevel] = useState('');
  const [error, setError] = useState('');

  useEffect(() => { if (currentSociety) loadRoles(); }, [currentSociety]);

  async function loadRoles() {
    if (!currentSociety) return;
    setRoles(await societyService.getCommitteeRoles(currentSociety.id));
  }

  async function handleAdd() {
    if (!currentSociety || !name.trim()) { setError('Role name is required'); return; }
    const l = parseInt(level, 10);
    if (!l || l < 1) { setError('Valid level (1+) is required'); return; }
    setError('');
    const { error: e } = await societyService.addCommitteeRole(currentSociety.id, name.trim(), l);
    if (e) { setError(e); return; }
    setName(''); setLevel(''); loadRoles();
  }

  async function handleDelete(id: string) {
    await societyService.deleteCommitteeRole(id);
    loadRoles();
  }

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content}>
      <Text style={s.step}>Step 2 of 3</Text>
      <Text variant="headlineSmall" style={s.heading}>Committee Roles</Text>
      <Text style={s.sub}>Default roles have been created. Customize as needed.</Text>

      {roles.map((r) => (
        <Card key={r.id} style={s.roleCard}>
          <Card.Content style={s.roleRow}>
            <View style={{ flex: 1 }}>
              <Text variant="titleMedium">{r.role_name}</Text>
              <Text style={s.roleLevel}>Level {r.role_level}</Text>
            </View>
            <IconButton icon="delete" iconColor={COLORS.danger} size={20} onPress={() => handleDelete(r.id)} />
          </Card.Content>
        </Card>
      ))}

      <View style={s.addBox}>
        <Text variant="titleMedium" style={{ color: COLORS.text, marginBottom: 12 }}>Add New Role</Text>
        <View style={s.addRow}>
          <TextInput label="Role Name" value={name} onChangeText={setName} mode="outlined" style={[s.input, { flex: 2 }]} />
          <TextInput label="Level" value={level} onChangeText={(v) => setLevel(v.replace(/\D/g, ''))} mode="outlined" keyboardType="numeric" style={[s.input, { flex: 1 }]} />
          <IconButton icon="plus" mode="contained" containerColor={COLORS.success} iconColor="#fff" size={24} onPress={handleAdd} style={{ marginTop: 6 }} />
        </View>
        {error ? <HelperText type="error" visible>{error}</HelperText> : null}
      </View>

      <Button mode="contained" onPress={() => router.replace('/(setup)/complete')} style={s.btn} contentStyle={s.btnC}>Finish Setup</Button>
      <Button mode="text" onPress={() => router.replace('/(setup)/complete')}>Skip for now</Button>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 20, paddingBottom: 40 },
  step: { color: COLORS.secondary, fontWeight: '600', fontSize: 14, marginBottom: 8 },
  heading: { color: COLORS.text, marginBottom: 4 },
  sub: { color: COLORS.textLight, marginBottom: 20 },
  roleCard: { marginBottom: 8, backgroundColor: COLORS.card },
  roleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  roleLevel: { color: COLORS.textLight, fontSize: 12, marginTop: 2 },
  addBox: { backgroundColor: COLORS.card, borderRadius: 12, padding: 16, marginVertical: 16 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { backgroundColor: COLORS.card },
  btn: { borderRadius: 8 },
  btnC: { paddingVertical: 6 },
});
