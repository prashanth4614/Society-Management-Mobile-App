import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, Alert, TouchableOpacity } from 'react-native';
import { Text, Divider } from 'react-native-paper';
import { useLocalSearchParams, router } from 'expo-router';
import { useSociety } from '../../../src/providers/SocietyProvider';
import { expenseService } from '../../../src/services/expense.service';
import { supabase } from '../../../src/lib/supabase';
import { COLORS } from '../../../src/lib/constants';
import type { Expense } from '../../../src/types';

const MN = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const CAT_ICONS: Record<string, string> = {
  Decoration: '🎨', Food: '🍽️', Pooja: '🪔', Maintenance: '🔧',
  Utilities: '💡', Repairs: '🛠️', Cleaning: '🧹', Security: '🛡️',
  Garden: '🌿', Staff: '👷', Miscellaneous: '📦',
};
const CAT_COLORS: Record<string, string> = {
  Decoration: '#e74c3c', Food: '#e67e22', Pooja: '#9b59b6', Maintenance: '#3498db',
  Utilities: '#1abc9c', Repairs: '#f39c12', Cleaning: '#2ecc71', Security: '#34495e',
  Garden: '#27ae60', Staff: '#8e44ad', Miscellaneous: '#7f8c8d',
};

function fmtDate(d: string) { try { const dt = new Date(d); return `${dt.getDate()} ${MN[dt.getMonth() + 1]} ${dt.getFullYear()}`; } catch { return d; } }

export default function ExpenseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isAdmin } = useSociety();
  const [expense, setExpense] = useState<Expense | null>(null);

  useEffect(() => {
    if (id) supabase.from('expenses').select('*').eq('id', id).single().then(({ data }) => setExpense(data));
  }, [id]);

  function handleDelete() {
    if (!expense) return;
    Alert.alert('Delete Expense', `Delete this ${expense.category} expense of ₹${Number(expense.amount).toLocaleString('en-IN')}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await expenseService.deleteExpense(expense.id); router.back(); }},
    ]);
  }

  if (!expense) return <View style={s.center}><Text style={{ color: COLORS.textLight }}>Loading...</Text></View>;

  const cc = CAT_COLORS[expense.category] || '#7f8c8d';
  const icon = CAT_ICONS[expense.category] || '📦';

  return (
    <ScrollView style={s.container} contentContainerStyle={s.scroll}>
      {/* Hero */}
      <View style={[s.hero, { borderColor: cc + '20' }]}>
        <View style={[s.heroAccent, { backgroundColor: cc }]} />
        <View style={s.heroBody}>
          <View style={s.heroTop}>
            <View style={[s.heroIcon, { backgroundColor: cc + '12' }]}>
              <Text style={{ fontSize: 28 }}>{icon}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.heroCat}>{expense.category}</Text>
              {expense.event && (
                <View style={[s.eventPill, { backgroundColor: '#9b59b6' + '12' }]}>
                  <Text style={[s.eventText, { color: '#9b59b6' }]}>{expense.event}</Text>
                </View>
              )}
            </View>
          </View>

          <View style={s.amountWrap}>
            <Text style={s.amountLabel}>AMOUNT</Text>
            <Text style={[s.amountValue, { color: cc }]}>₹{Number(expense.amount).toLocaleString('en-IN')}</Text>
          </View>

          <Divider style={{ marginVertical: 14, backgroundColor: COLORS.border + '40' }} />

          <DetailRow icon="📅" label="Date" value={fmtDate(expense.date)} />
          {expense.event && <DetailRow icon="🎉" label="Event" value={expense.event} />}
          {expense.description && <DetailRow icon="📝" label="Description" value={expense.description} />}
          <DetailRow icon="🕐" label="Added" value={fmtDate(expense.created_at)} />
        </View>
      </View>

      {/* Delete */}
      {isAdmin && (
        <TouchableOpacity style={s.deleteBtn} onPress={handleDelete} activeOpacity={0.7}>
          <Text style={s.deleteBtnText}>Delete Expense</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

function DetailRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={s.detailRow}>
      <Text style={s.detailIcon}>{icon}</Text>
      <Text style={s.detailLabel}>{label}</Text>
      <Text style={s.detailValue} numberOfLines={3}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  scroll: { padding: 16, paddingBottom: 40 },

  hero: {
    backgroundColor: COLORS.card, borderRadius: 20, overflow: 'hidden', borderWidth: 1,
    elevation: 3, shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.08, shadowRadius: 10,
  },
  heroAccent: { height: 4 },
  heroBody: { padding: 20 },
  heroTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  heroIcon: { width: 56, height: 56, borderRadius: 16, justifyContent: 'center', alignItems: 'center', marginRight: 14 },
  heroCat: { fontSize: 22, fontWeight: '800', color: COLORS.text },
  eventPill: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start', marginTop: 6 },
  eventText: { fontSize: 12, fontWeight: '700' },

  amountWrap: { alignItems: 'center' },
  amountLabel: { fontSize: 10, fontWeight: '700', color: COLORS.textLight, letterSpacing: 1 },
  amountValue: { fontSize: 36, fontWeight: '900', marginTop: 4 },

  detailRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 10 },
  detailIcon: { fontSize: 14, marginRight: 10, marginTop: 2 },
  detailLabel: { width: 80, fontSize: 13, color: COLORS.textLight, fontWeight: '600' },
  detailValue: { flex: 1, fontSize: 14, fontWeight: '600', color: COLORS.text, textAlign: 'right' },

  deleteBtn: {
    backgroundColor: COLORS.danger + '0A', borderRadius: 14, paddingVertical: 14,
    alignItems: 'center', borderWidth: 1.5, borderColor: COLORS.danger + '25', marginTop: 16,
  },
  deleteBtnText: { fontSize: 15, fontWeight: '700', color: COLORS.danger },
});
