import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { Text, TextInput, Button, HelperText, Switch, SegmentedButtons } from 'react-native-paper';
import { router } from 'expo-router';
import { useSociety } from '../../../src/providers/SocietyProvider';
import { memberService } from '../../../src/services/member.service';
import { societyService } from '../../../src/services/society.service';
import { COLORS } from '../../../src/lib/constants';
import type { CommitteeRole } from '../../../src/types';

export default function AddMemberScreen() {
  const { currentSociety } = useSociety();
  const [roles, setRoles] = useState<CommitteeRole[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [shareAmount, setShareAmount] = useState('1000');
  const [isCommittee, setIsCommittee] = useState(false);
  const [selectedRoleId, setSelectedRoleId] = useState('');

  useEffect(() => {
    if (currentSociety) {
      societyService.getCommitteeRoles(currentSociety.id).then(setRoles);
    }
  }, [currentSociety]);

  async function handleSave() {
    if (!currentSociety) return;
    if (!name.trim()) { setError('Name is required'); return; }
    if (!phone.trim() || !/^\d{10}$/.test(phone.trim())) { setError('Valid 10-digit phone is required'); return; }

    setError(''); setLoading(true);
    const selectedRole = roles.find(r => r.id === selectedRoleId);
    const { error: e } = await memberService.addMember(currentSociety.id, {
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim() || undefined,
      share_amount: parseInt(shareAmount, 10) || 1000,
      is_committee_member: isCommittee,
      member_type: isCommittee && selectedRole ? selectedRole.role_name : 'Member',
      committee_role_id: isCommittee ? selectedRoleId || undefined : undefined,
    });
    setLoading(false);
    if (e) { setError(e); return; }
    router.back();
  }

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <TextInput label="Full Name *" value={name} onChangeText={setName} mode="outlined" autoCapitalize="words" left={<TextInput.Icon icon="account" />} style={s.input} />
        <TextInput label="Phone (10 digits) *" value={phone} onChangeText={(v) => setPhone(v.replace(/\D/g, '').slice(0, 10))} mode="outlined" keyboardType="phone-pad" maxLength={10} left={<TextInput.Icon icon="phone" />} style={s.input} />
        <TextInput label="Email" value={email} onChangeText={setEmail} mode="outlined" keyboardType="email-address" autoCapitalize="none" left={<TextInput.Icon icon="email" />} style={s.input} />
        <TextInput label="Share Amount (₹)" value={shareAmount} onChangeText={(v) => setShareAmount(v.replace(/\D/g, ''))} mode="outlined" keyboardType="numeric" left={<TextInput.Icon icon="currency-inr" />} style={s.input} />

        <View style={s.switchRow}>
          <Text style={s.switchLabel}>Committee Member</Text>
          <Switch value={isCommittee} onValueChange={setIsCommittee} color={COLORS.primary} />
        </View>

        {isCommittee && roles.length > 0 && (
          <View style={s.rolesSection}>
            <Text style={s.rolesLabel}>Select Role</Text>
            {roles.map(r => (
              <Button
                key={r.id}
                mode={selectedRoleId === r.id ? 'contained' : 'outlined'}
                onPress={() => setSelectedRoleId(r.id)}
                style={s.roleBtn}
                compact
              >
                {r.role_name}
              </Button>
            ))}
          </View>
        )}

        {error ? <HelperText type="error" visible>{error}</HelperText> : null}

        <Button mode="contained" onPress={handleSave} loading={loading} disabled={loading} style={s.saveBtn} contentStyle={s.saveBtnC}>
          Add Member
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 20, paddingBottom: 40 },
  input: { marginBottom: 12, backgroundColor: COLORS.card },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: COLORS.card, padding: 16, borderRadius: 12, marginBottom: 12 },
  switchLabel: { fontSize: 15, color: COLORS.text },
  rolesSection: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  rolesLabel: { width: '100%', fontSize: 13, color: COLORS.textLight, marginBottom: 4 },
  roleBtn: { borderRadius: 8 },
  saveBtn: { marginTop: 8, borderRadius: 8 },
  saveBtnC: { paddingVertical: 6 },
});
