import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Button } from 'react-native-paper';
import { router } from 'expo-router';
import { COLORS } from '../../src/lib/constants';

export default function SetupCompleteScreen() {
  return (
    <View style={s.container}>
      <View style={s.card}>
        <View style={s.circle}><Text style={s.check}>✓</Text></View>
        <Text variant="headlineMedium" style={s.title}>Setup Complete!</Text>
        <Text style={s.desc}>Your society has been created. You can now manage members, billing, loans, and more.</Text>
        <Button mode="contained" onPress={() => router.replace('/(main)/(dashboard)')} style={s.btn} contentStyle={s.btnC}>Go to Dashboard</Button>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: { backgroundColor: COLORS.card, borderRadius: 20, padding: 40, alignItems: 'center', width: '100%', elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 12 },
  circle: { width: 80, height: 80, borderRadius: 40, backgroundColor: COLORS.success, justifyContent: 'center', alignItems: 'center', marginBottom: 24 },
  check: { fontSize: 40, color: '#fff', fontWeight: 'bold' },
  title: { color: COLORS.text, marginBottom: 12, textAlign: 'center' },
  desc: { color: COLORS.textLight, textAlign: 'center', lineHeight: 22, marginBottom: 32, fontSize: 15 },
  btn: { borderRadius: 8, width: '100%' },
  btnC: { paddingVertical: 8 },
});
