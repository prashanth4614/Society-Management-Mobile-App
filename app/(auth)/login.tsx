import React, { useState } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { Text, TextInput, Button, HelperText } from 'react-native-paper';
import { Link, router } from 'expo-router';
import { useAuth } from '../../src/providers/AuthProvider';
import { COLORS } from '../../src/lib/constants';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    if (!email.trim() || !password.trim()) { setError('Please fill in all fields'); return; }
    setError(''); setLoading(true);
    const { error: e } = await signIn(email.trim(), password);
    setLoading(false);
    if (e) setError(e); else router.replace('/');
  }

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <View style={s.header}>
          <Text style={s.appName}>Society Billing</Text>
          <Text style={s.subtitle}>Manage your society finances</Text>
        </View>
        <View style={s.form}>
          <Text variant="headlineMedium" style={s.title}>Welcome Back</Text>
          <TextInput label="Email" value={email} onChangeText={setEmail} mode="outlined" keyboardType="email-address" autoCapitalize="none" left={<TextInput.Icon icon="email" />} style={s.input} />
          <TextInput label="Password" value={password} onChangeText={setPassword} mode="outlined" secureTextEntry={!showPw} left={<TextInput.Icon icon="lock" />} right={<TextInput.Icon icon={showPw ? 'eye-off' : 'eye'} onPress={() => setShowPw(!showPw)} />} style={s.input} />
          {error ? <HelperText type="error" visible>{error}</HelperText> : null}
          <Button mode="contained" onPress={handleLogin} loading={loading} disabled={loading} style={s.btn} contentStyle={s.btnC}>Sign In</Button>
          <Link href="/(auth)/forgot-password" asChild><Button mode="text">Forgot Password?</Button></Link>
          <View style={s.divider}><View style={s.line} /><Text style={s.or}>OR</Text><View style={s.line} /></View>
          <Link href="/(auth)/register" asChild><Button mode="outlined" style={s.btn} contentStyle={s.btnC}>Create Account</Button></Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  header: { alignItems: 'center', marginBottom: 40 },
  appName: { fontSize: 32, fontWeight: 'bold', color: COLORS.primary },
  subtitle: { fontSize: 16, color: COLORS.textLight, marginTop: 4 },
  form: { backgroundColor: COLORS.card, borderRadius: 16, padding: 24, elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 8 },
  title: { textAlign: 'center', marginBottom: 24, color: COLORS.text },
  input: { marginBottom: 12 },
  btn: { marginTop: 8, borderRadius: 8 },
  btnC: { paddingVertical: 6 },
  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 16 },
  line: { flex: 1, height: 1, backgroundColor: COLORS.border },
  or: { marginHorizontal: 12, color: COLORS.textLight, fontSize: 12 },
});
