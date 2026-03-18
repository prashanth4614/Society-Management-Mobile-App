import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { Text, TextInput, Button, HelperText } from 'react-native-paper';
import { router } from 'expo-router';
import { societyService, CreateSocietyInput } from '../../src/services/society.service';
import { useSociety } from '../../src/providers/SocietyProvider';
import { COLORS } from '../../src/lib/constants';

export default function SocietyInfoScreen() {
  const { refreshMemberships } = useSociety();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', address: '', city: '', state: '', pincode: '', contact: '', email: '', registration_number: '', established_date: '' });

  const set = (f: string, v: string) => setForm((p) => ({ ...p, [f]: v }));

  function validate(): string | null {
    if (!form.name.trim()) return 'Society name is required';
    if (!form.address.trim()) return 'Address is required';
    if (!form.city.trim()) return 'City is required';
    if (!form.state.trim()) return 'State is required';
    if (!/^\d{6}$/.test(form.pincode.trim())) return 'Valid 6-digit pincode is required';
    if (!/^\d{10,15}$/.test(form.contact.trim())) return 'Valid contact number (10-15 digits) is required';
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return 'Invalid email format';
    return null;
  }

  async function handleNext() {
    const v = validate();
    if (v) { setError(v); return; }
    setError(''); setLoading(true);
    const input: CreateSocietyInput = {
      name: form.name.trim(), address: form.address.trim(), city: form.city.trim(),
      state: form.state.trim(), pincode: form.pincode.trim(), contact: form.contact.trim(),
      email: form.email.trim() || undefined, registration_number: form.registration_number.trim() || undefined,
      established_date: form.established_date.trim() || undefined,
    };
    const { error: e } = await societyService.createSociety(input);
    if (e) { setError(e); setLoading(false); return; }
    await refreshMemberships();
    setLoading(false);
    router.push('/(setup)/committee-roles');
  }

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <Text style={s.step}>Step 1 of 3</Text>
        <Text variant="headlineSmall" style={s.heading}>Tell us about your society</Text>
        <Text style={s.sub}>This information will appear on receipts and reports.</Text>
        <TextInput label="Society Name *" value={form.name} onChangeText={(v) => set('name', v)} mode="outlined" style={s.input} />
        <TextInput label="Registration Number" value={form.registration_number} onChangeText={(v) => set('registration_number', v)} mode="outlined" style={s.input} />
        <TextInput label="Address *" value={form.address} onChangeText={(v) => set('address', v)} mode="outlined" multiline numberOfLines={3} style={s.input} />
        <View style={s.row}>
          <TextInput label="City *" value={form.city} onChangeText={(v) => set('city', v)} mode="outlined" style={[s.input, s.half]} />
          <TextInput label="State *" value={form.state} onChangeText={(v) => set('state', v)} mode="outlined" style={[s.input, s.half]} />
        </View>
        <View style={s.row}>
          <TextInput label="Pincode *" value={form.pincode} onChangeText={(v) => set('pincode', v.replace(/\D/g, '').slice(0, 6))} mode="outlined" keyboardType="numeric" maxLength={6} style={[s.input, s.half]} />
          <TextInput label="Contact *" value={form.contact} onChangeText={(v) => set('contact', v.replace(/\D/g, '').slice(0, 15))} mode="outlined" keyboardType="phone-pad" maxLength={15} style={[s.input, s.half]} />
        </View>
        <TextInput label="Email" value={form.email} onChangeText={(v) => set('email', v)} mode="outlined" keyboardType="email-address" autoCapitalize="none" style={s.input} />
        <TextInput label="Established Date (YYYY-MM-DD)" value={form.established_date} onChangeText={(v) => set('established_date', v)} mode="outlined" placeholder="2020-01-15" style={s.input} />
        {error ? <HelperText type="error" visible>{error}</HelperText> : null}
        <Button mode="contained" onPress={handleNext} loading={loading} disabled={loading} style={s.btn} contentStyle={s.btnC}>Create Society & Continue</Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 20, paddingBottom: 40 },
  step: { color: COLORS.secondary, fontWeight: '600', fontSize: 14, marginBottom: 8 },
  heading: { color: COLORS.text, marginBottom: 4 },
  sub: { color: COLORS.textLight, marginBottom: 24 },
  input: { marginBottom: 12, backgroundColor: COLORS.card },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  btn: { marginTop: 16, borderRadius: 8 },
  btnC: { paddingVertical: 6 },
});
