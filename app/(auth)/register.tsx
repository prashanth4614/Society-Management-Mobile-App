import React, { useState } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { Text, TextInput, Button, HelperText } from 'react-native-paper';
import { Link, router } from 'expo-router';
import { useAuth } from '../../src/providers/AuthProvider';
import { COLORS } from '../../src/lib/constants';

export default function RegisterScreen() {
  const { signUp } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  function getStrength() {
    if (password.length < 6) return { label: 'Too short', color: COLORS.danger };
    let s = 0;
    if (/[A-Z]/.test(password)) s++;
    if (/[a-z]/.test(password)) s++;
    if (/[0-9]/.test(password)) s++;
    if (/[^A-Za-z0-9]/.test(password)) s++;
    if (s <= 1) return { label: 'Weak', color: COLORS.danger };
    if (s <= 2) return { label: 'Fair', color: COLORS.warning };
    if (s <= 3) return { label: 'Good', color: COLORS.secondary };
    return { label: 'Strong', color: COLORS.success };
  }

  async function handleRegister() {
    setError('');
    if (!fullName.trim() || !email.trim() || !password || !confirmPassword) { setError('Please fill in all fields'); return; }
    if (password.length < 6) { setError('Password must be at least 6 characters'); return; }
    if (password !== confirmPassword) { setError('Passwords do not match'); return; }
    setLoading(true);
    const { error: e } = await signUp(email.trim(), password, fullName.trim());
    setLoading(false);
    if (e) setError(e); else setSuccess(true);
  }

  if (success) {
    return (
      <View style={[s.container, { justifyContent: 'center', alignItems: 'center', padding: 24 }]}>
        <View style={s.form}>
          <Text style={{ fontSize: 48, color: COLORS.success, textAlign: 'center' }}>✓</Text>
          <Text variant="headlineSmall" style={[s.title, { marginTop: 16 }]}>Account Created!</Text>
          <Text style={{ color: COLORS.textLight, textAlign: 'center', marginBottom: 24 }}>Check your email to verify, then sign in.</Text>
          <Button mode="contained" onPress={() => router.replace('/(auth)/login')} style={s.btn}>Go to Sign In</Button>
        </View>
      </View>
    );
  }

  const strength = password.length > 0 ? getStrength() : null;

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <View style={s.form}>
          <Text variant="headlineMedium" style={s.title}>Create Account</Text>
          <TextInput label="Full Name" value={fullName} onChangeText={setFullName} mode="outlined" autoCapitalize="words" left={<TextInput.Icon icon="account" />} style={s.input} />
          <TextInput label="Email" value={email} onChangeText={setEmail} mode="outlined" keyboardType="email-address" autoCapitalize="none" left={<TextInput.Icon icon="email" />} style={s.input} />
          <TextInput label="Password" value={password} onChangeText={setPassword} mode="outlined" secureTextEntry={!showPw} left={<TextInput.Icon icon="lock" />} right={<TextInput.Icon icon={showPw ? 'eye-off' : 'eye'} onPress={() => setShowPw(!showPw)} />} style={s.input} />
          {strength && <Text style={{ fontSize: 12, color: strength.color, marginBottom: 8, marginLeft: 4 }}>Strength: {strength.label}</Text>}
          <TextInput label="Confirm Password" value={confirmPassword} onChangeText={setConfirmPassword} mode="outlined" secureTextEntry={!showPw} left={<TextInput.Icon icon="lock-check" />} style={s.input} />
          {confirmPassword.length > 0 && password !== confirmPassword && <HelperText type="error" visible>Passwords do not match</HelperText>}
          {error ? <HelperText type="error" visible>{error}</HelperText> : null}
          <Button mode="contained" onPress={handleRegister} loading={loading} disabled={loading} style={s.btn} contentStyle={s.btnC}>Create Account</Button>
          <Link href="/(auth)/login" asChild><Button mode="text">Already have an account? Sign In</Button></Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  form: { backgroundColor: COLORS.card, borderRadius: 16, padding: 24, elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 8 },
  title: { textAlign: 'center', marginBottom: 24, color: COLORS.text },
  input: { marginBottom: 8 },
  btn: { marginTop: 12, borderRadius: 8 },
  btnC: { paddingVertical: 6 },
});
