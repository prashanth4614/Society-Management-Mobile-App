import React, { useState } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import { Text, TextInput, Button, HelperText } from 'react-native-paper';
import { Link } from 'expo-router';
import { useAuth } from '../../src/providers/AuthProvider';
import { COLORS } from '../../src/lib/constants';

export default function ForgotPasswordScreen() {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleReset() {
    if (!email.trim()) { setError('Please enter your email'); return; }
    setError(''); setLoading(true);
    const { error: e } = await resetPassword(email.trim());
    setLoading(false);
    if (e) setError(e); else setSent(true);
  }

  if (sent) {
    return (
      <View style={[s.container, s.center]}>
        <View style={s.card}>
          <Text style={{ fontSize: 48, textAlign: 'center', marginBottom: 16 }}>✉</Text>
          <Text variant="headlineSmall" style={s.title}>Check Your Email</Text>
          <Text style={s.desc}>We sent a password reset link to {email}</Text>
          <Link href="/(auth)/login" asChild><Button mode="contained" style={s.btn}>Back to Sign In</Button></Link>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={s.center}>
        <View style={s.card}>
          <Text variant="headlineMedium" style={s.title}>Reset Password</Text>
          <Text style={s.desc}>Enter your email and we'll send you a reset link.</Text>
          <TextInput label="Email" value={email} onChangeText={setEmail} mode="outlined" keyboardType="email-address" autoCapitalize="none" left={<TextInput.Icon icon="email" />} style={s.input} />
          {error ? <HelperText type="error" visible>{error}</HelperText> : null}
          <Button mode="contained" onPress={handleReset} loading={loading} disabled={loading} style={s.btn} contentStyle={s.btnC}>Send Reset Link</Button>
          <Link href="/(auth)/login" asChild><Button mode="text">Back to Sign In</Button></Link>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, justifyContent: 'center', padding: 24 },
  card: { backgroundColor: COLORS.card, borderRadius: 16, padding: 24, elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 8 },
  title: { textAlign: 'center', marginBottom: 8, color: COLORS.text },
  desc: { textAlign: 'center', color: COLORS.textLight, marginBottom: 24, lineHeight: 22 },
  input: { marginBottom: 12 },
  btn: { marginTop: 8, borderRadius: 8 },
  btnC: { paddingVertical: 6 },
});
