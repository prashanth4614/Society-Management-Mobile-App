import React, { useEffect, useState, useRef } from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, TouchableOpacity, Modal, FlatList, Animated, ActivityIndicator } from 'react-native';
import { Text, TextInput, HelperText } from 'react-native-paper';
import { router } from 'expo-router';
import { useSociety } from '../../../src/providers/SocietyProvider';
import { expenseService } from '../../../src/services/expense.service';
import { COLORS, EXPENSE_CATEGORIES } from '../../../src/lib/constants';
import type { SocietyEvent } from '../../../src/types';

const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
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

export default function AddExpenseScreen() {
  const { currentSociety } = useSociety();
  const [events, setEvents] = useState<SocietyEvent[]>([]);
  const [error, setError] = useState('');

  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [event, setEvent] = useState('');
  const [description, setDescription] = useState('');

  // Date
  const today = new Date();
  const [dateDay, setDateDay] = useState(today.getDate());
  const [dateMonth, setDateMonth] = useState(today.getMonth() + 1);
  const [dateYear, setDateYear] = useState(today.getFullYear());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const daysInMonth = new Date(dateYear, dateMonth, 0).getDate();

  // Modals
  const [showCatPicker, setShowCatPicker] = useState(false);
  const [showEventPicker, setShowEventPicker] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const checkScale = useRef(new Animated.Value(0)).current;
  const checkOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (currentSociety) expenseService.getEvents(currentSociety.id).then(setEvents);
  }, [currentSociety]);

  const dateStr = `${dateYear}-${String(dateMonth).padStart(2, '0')}-${String(dateDay).padStart(2, '0')}`;
  const amt = Number(amount) || 0;
  const cc = CAT_COLORS[category] || COLORS.textLight;
  const isValid = !!category && amt > 0;

  function handleSave() {
    if (!category) { setError('Select a category'); return; }
    if (amt <= 0) { setError('Enter amount'); return; }
    setError(''); setShowConfirm(true);
  }

  async function confirmSave() {
    if (!currentSociety) return;
    setSaving(true);
    const { error: e } = await expenseService.addExpense(currentSociety.id, {
      date: dateStr, category, amount: amt,
      event: event || undefined, description: description.trim() || undefined,
    });
    if (e) { setSaving(false); setShowConfirm(false); setError(e); return; }
    setSaving(false); setSaved(true);
    Animated.parallel([
      Animated.spring(checkScale, { toValue: 1, tension: 60, friction: 6, useNativeDriver: true }),
      Animated.timing(checkOpacity, { toValue: 1, duration: 250, useNativeDriver: true }),
    ]).start(() => { setTimeout(() => { setShowConfirm(false); router.back(); }, 800); });
  }

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">

        {/* ── Amount ── */}
        <View style={s.amountCard}>
          <Text style={s.amountLabel}>EXPENSE AMOUNT</Text>
          <View style={s.amountRow}>
            <Text style={s.amountRupee}>₹</Text>
            <TextInput
              value={amount}
              onChangeText={(v) => setAmount(v.replace(/[^0-9]/g, ''))}
              mode="flat"
              keyboardType="numeric"
              placeholder="0"
              style={s.amountInput}
              underlineColor="transparent"
              activeUnderlineColor="transparent"
              placeholderTextColor={COLORS.border}
            />
          </View>
        </View>

        {/* ── Category ── */}
        <Text style={[s.label, !category && s.labelRequired]}>Category *</Text>
        <TouchableOpacity style={[s.field, category && { borderColor: cc + '40' }]} onPress={() => setShowCatPicker(true)} activeOpacity={0.7}>
          {category ? (
            <View style={s.catSelected}>
              <View style={[s.catIcon, { backgroundColor: cc + '12' }]}><Text style={{ fontSize: 16 }}>{CAT_ICONS[category] || '📦'}</Text></View>
              <Text style={[s.fieldValue, { color: cc }]}>{category}</Text>
            </View>
          ) : (
            <Text style={s.placeholder}>Select category</Text>
          )}
          <Text style={s.chevron}>▾</Text>
        </TouchableOpacity>

        {/* ── Date ── */}
        <Text style={s.label}>Date</Text>
        <TouchableOpacity style={s.field} onPress={() => setShowDatePicker(true)} activeOpacity={0.7}>
          <Text style={{ fontSize: 16, marginRight: 10 }}>📅</Text>
          <Text style={s.fieldValue}>{dateDay} {MN[dateMonth - 1]} {dateYear}</Text>
          <Text style={s.chevron}>▾</Text>
        </TouchableOpacity>

        {/* ── Event ── */}
        <Text style={s.label}>Event <Text style={s.optional}>(optional)</Text></Text>
        <TouchableOpacity style={s.field} onPress={() => setShowEventPicker(true)} activeOpacity={0.7}>
          <Text style={event ? s.fieldValue : s.placeholder}>{event || 'Select event'}</Text>
          {event ? (
            <TouchableOpacity onPress={() => setEvent('')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Text style={s.clearBtn}>✕</Text>
            </TouchableOpacity>
          ) : <Text style={s.chevron}>▾</Text>}
        </TouchableOpacity>

        {/* ── Description ── */}
        <Text style={s.label}>Description <Text style={s.optional}>(optional)</Text></Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          mode="outlined"
          multiline
          numberOfLines={3}
          placeholder="What was this expense for?"
          style={s.descInput}
          outlineStyle={{ borderRadius: 12 }}
        />

        {error ? <HelperText type="error" visible style={{ marginTop: 4 }}>{error}</HelperText> : null}

        <TouchableOpacity
          style={[s.saveBtn, { backgroundColor: isValid ? (cc || COLORS.primary) : COLORS.border }]}
          onPress={handleSave} disabled={!isValid} activeOpacity={0.8}>
          <Text style={[s.saveBtnText, !isValid && { color: COLORS.textLight }]}>Review & Add Expense</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* ── Category Picker ── */}
      <Modal visible={showCatPicker} transparent animationType="slide">
        <View style={mp.overlay}>
          <View style={mp.sheet}>
            <View style={mp.sheetHeader}>
              <Text style={mp.sheetTitle}>Select Category</Text>
              <TouchableOpacity onPress={() => setShowCatPicker(false)}><Text style={mp.done}>Cancel</Text></TouchableOpacity>
            </View>
            <View style={mp.catGrid}>
              {EXPENSE_CATEGORIES.map(c => {
                const sel = category === c;
                const clr = CAT_COLORS[c] || '#7f8c8d';
                return (
                  <TouchableOpacity key={c}
                    style={[mp.catCell, sel && { backgroundColor: clr, borderColor: clr }]}
                    onPress={() => { setCategory(c); setShowCatPicker(false); }} activeOpacity={0.7}>
                    <Text style={{ fontSize: 20, marginBottom: 4 }}>{CAT_ICONS[c] || '📦'}</Text>
                    <Text style={[mp.catCellText, sel && { color: '#fff', fontWeight: '800' }]} numberOfLines={1}>{c}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Date Picker ── */}
      <Modal visible={showDatePicker} transparent animationType="slide">
        <View style={mp.overlay}>
          <View style={mp.sheet}>
            <View style={mp.sheetHeader}>
              <Text style={mp.sheetTitle}>Select Date</Text>
              <TouchableOpacity onPress={() => setShowDatePicker(false)}><Text style={mp.done}>Done</Text></TouchableOpacity>
            </View>
            {/* Month/Year nav */}
            <View style={mp.dateNav}>
              <TouchableOpacity onPress={() => { let m = dateMonth - 1, y = dateYear; if (m < 1) { m = 12; y--; } setDateMonth(m); setDateYear(y); }} style={mp.navBtn}><Text style={mp.navBtnText}>◄</Text></TouchableOpacity>
              <Text style={mp.dateNavTitle}>{MN[dateMonth - 1]} {dateYear}</Text>
              <TouchableOpacity onPress={() => { let m = dateMonth + 1, y = dateYear; if (m > 12) { m = 1; y++; } setDateMonth(m); setDateYear(y); }} style={mp.navBtn}><Text style={mp.navBtnText}>►</Text></TouchableOpacity>
            </View>
            <View style={mp.dayGrid}>
              {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(d => (
                <TouchableOpacity key={d}
                  style={[mp.dayCell, d === dateDay && { backgroundColor: cc || COLORS.primary, borderColor: cc || COLORS.primary }]}
                  onPress={() => setDateDay(d)} activeOpacity={0.7}>
                  <Text style={[mp.dayCellText, d === dateDay && { color: '#fff', fontWeight: '800' }]}>{d}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={mp.previewText}>{dateDay} {MN[dateMonth - 1]} {dateYear}</Text>
          </View>
        </View>
      </Modal>

      {/* ── Event Picker ── */}
      <Modal visible={showEventPicker} transparent animationType="slide">
        <View style={mp.overlay}>
          <View style={mp.sheet}>
            <View style={mp.sheetHeader}>
              <Text style={mp.sheetTitle}>Select Event</Text>
              <TouchableOpacity onPress={() => setShowEventPicker(false)}><Text style={mp.done}>Cancel</Text></TouchableOpacity>
            </View>
            <FlatList
              data={events}
              keyExtractor={e => e.id}
              style={{ maxHeight: 300 }}
              renderItem={({ item }) => (
                <TouchableOpacity style={[mp.eventItem, event === item.name && { backgroundColor: COLORS.primary + '08' }]}
                  onPress={() => { setEvent(item.name); setShowEventPicker(false); }} activeOpacity={0.7}>
                  <Text style={[mp.eventText, event === item.name && { color: COLORS.primary, fontWeight: '700' }]}>{item.name}</Text>
                  {event === item.name && <Text style={{ color: COLORS.primary, fontWeight: '800' }}>✓</Text>}
                </TouchableOpacity>
              )}
              ListEmptyComponent={<Text style={{ textAlign: 'center', color: COLORS.textLight, padding: 30 }}>No events created yet</Text>}
            />
          </View>
        </View>
      </Modal>

      {/* ── Confirmation ── */}
      <Modal visible={showConfirm} transparent animationType="fade">
        <View style={cf.overlay}>
          <View style={cf.card}>
            {saved ? (
              <Animated.View style={[cf.successWrap, { opacity: checkOpacity, transform: [{ scale: checkScale }] }]}>
                <View style={[cf.successCircle, { backgroundColor: COLORS.success }]}><Text style={cf.successCheck}>✓</Text></View>
                <Text style={cf.successText}>Expense Added!</Text>
              </Animated.View>
            ) : saving ? (
              <View style={cf.loadingWrap}>
                <ActivityIndicator size="large" color={cc} />
                <Text style={cf.loadingText}>Adding expense...</Text>
              </View>
            ) : (
              <>
                <View style={[cf.topIcon, { backgroundColor: cc + '12' }]}><Text style={{ fontSize: 28 }}>{CAT_ICONS[category] || '📦'}</Text></View>
                <Text style={cf.title}>Confirm Expense</Text>
                <Text style={[cf.amount, { color: cc }]}>₹{amt.toLocaleString('en-IN')}</Text>
                <View style={cf.rows}>
                  <CfRow label="Category" value={category} />
                  <CfRow label="Date" value={`${dateDay} ${MN[dateMonth - 1]} ${dateYear}`} />
                  {event && <CfRow label="Event" value={event} />}
                  {description.trim() && <CfRow label="Description" value={description.trim()} />}
                </View>
                <View style={cf.actions}>
                  <TouchableOpacity style={cf.cancelBtn} onPress={() => setShowConfirm(false)} activeOpacity={0.7}>
                    <Text style={cf.cancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[cf.confirmBtn, { backgroundColor: cc }]} onPress={confirmSave} activeOpacity={0.8}>
                    <Text style={cf.confirmText}>Confirm</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

    </KeyboardAvoidingView>
  );
}

function CfRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={cf.row}>
      <Text style={cf.rowLabel}>{label}</Text>
      <Text style={cf.rowValue} numberOfLines={2}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 20, paddingBottom: 40 },

  // Amount
  amountCard: {
    backgroundColor: COLORS.card, borderRadius: 20, padding: 20, marginBottom: 16, alignItems: 'center',
    elevation: 3, shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.08, shadowRadius: 10,
  },
  amountLabel: { fontSize: 10, fontWeight: '700', color: COLORS.textLight, letterSpacing: 1 },
  amountRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  amountRupee: { fontSize: 28, fontWeight: '300', color: COLORS.textLight, marginRight: 2 },
  amountInput: { fontSize: 36, fontWeight: '900', color: COLORS.text, backgroundColor: 'transparent', textAlign: 'center', minWidth: 120 },

  label: { fontSize: 12, fontWeight: '700', color: COLORS.textLight, marginBottom: 6, marginTop: 14 },
  labelRequired: { color: COLORS.text },
  optional: { fontWeight: '400', fontSize: 11 },

  field: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: COLORS.card, borderRadius: 12, padding: 14, borderWidth: 1.5, borderColor: COLORS.border,
  },
  catSelected: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  catIcon: { width: 32, height: 32, borderRadius: 8, justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  fieldValue: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  placeholder: { fontSize: 14, color: COLORS.textLight },
  chevron: { fontSize: 14, color: COLORS.textLight },
  clearBtn: { fontSize: 14, color: COLORS.danger, fontWeight: '600' },

  descInput: { backgroundColor: COLORS.card },

  saveBtn: { borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 22, elevation: 3, shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.12, shadowRadius: 6 },
  saveBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});

const mp = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: COLORS.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 30 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  done: { fontSize: 15, fontWeight: '700', color: COLORS.secondary },

  catGrid: { flexDirection: 'row', flexWrap: 'wrap', padding: 16, gap: 10, justifyContent: 'center' },
  catCell: {
    width: 90, height: 80, borderRadius: 14, justifyContent: 'center', alignItems: 'center',
    backgroundColor: COLORS.background, borderWidth: 1.5, borderColor: COLORS.border,
  },
  catCellText: { fontSize: 11, fontWeight: '600', color: COLORS.text },

  dateNav: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 14, gap: 20 },
  navBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.background, justifyContent: 'center', alignItems: 'center' },
  navBtnText: { fontSize: 14, color: COLORS.primary, fontWeight: '700' },
  dateNavTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text },

  dayGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 20, gap: 8, justifyContent: 'center' },
  dayCell: {
    width: 42, height: 42, borderRadius: 21, justifyContent: 'center', alignItems: 'center',
    backgroundColor: COLORS.background, borderWidth: 1.5, borderColor: COLORS.border,
  },
  dayCellText: { fontSize: 14, fontWeight: '600', color: COLORS.text },

  previewText: { fontSize: 16, fontWeight: '800', color: COLORS.primary, textAlign: 'center', paddingTop: 16 },

  eventItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.border + '40' },
  eventText: { fontSize: 15, color: COLORS.text },
});

const cf = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: { backgroundColor: COLORS.card, borderRadius: 24, padding: 24, width: '100%', maxWidth: 360, alignItems: 'center', elevation: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.2, shadowRadius: 20 },
  topIcon: { width: 56, height: 56, borderRadius: 18, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  title: { fontSize: 18, fontWeight: '800', color: COLORS.text, marginBottom: 4 },
  amount: { fontSize: 28, fontWeight: '900', marginBottom: 16 },
  rows: { width: '100%', borderTopWidth: 1, borderTopColor: COLORS.border + '60' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: COLORS.border + '30' },
  rowLabel: { fontSize: 13, color: COLORS.textLight },
  rowValue: { fontSize: 14, fontWeight: '600', color: COLORS.text, maxWidth: '60%', textAlign: 'right' },
  actions: { flexDirection: 'row', gap: 12, marginTop: 20, width: '100%' },
  cancelBtn: { flex: 1, borderRadius: 12, paddingVertical: 14, alignItems: 'center', borderWidth: 1.5, borderColor: COLORS.border },
  cancelText: { fontSize: 15, fontWeight: '700', color: COLORS.textLight },
  confirmBtn: { flex: 1, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  confirmText: { fontSize: 15, fontWeight: '800', color: '#fff' },
  successWrap: { alignItems: 'center', paddingVertical: 20 },
  successCircle: { width: 64, height: 64, borderRadius: 32, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  successCheck: { color: '#fff', fontSize: 30, fontWeight: '800' },
  successText: { fontSize: 18, fontWeight: '800', color: COLORS.success },
  loadingWrap: { alignItems: 'center', paddingVertical: 30 },
  loadingText: { fontSize: 14, fontWeight: '600', color: COLORS.textLight, marginTop: 14 },
});
