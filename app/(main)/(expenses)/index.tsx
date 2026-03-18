import React, { useState, useCallback, useRef, useEffect } from 'react';
import { View, StyleSheet, FlatList, RefreshControl, TouchableOpacity, Animated } from 'react-native';
import { Text, FAB } from 'react-native-paper';
import { router, useFocusEffect } from 'expo-router';
import { useSociety } from '../../../src/providers/SocietyProvider';
import { expenseService } from '../../../src/services/expense.service';
import { COLORS, EXPENSE_CATEGORIES } from '../../../src/lib/constants';
import type { Expense } from '../../../src/types';

const CAT_COLORS: Record<string, string> = {
  Decoration: '#e74c3c', Food: '#e67e22', Pooja: '#9b59b6', Maintenance: '#3498db',
  Utilities: '#1abc9c', Repairs: '#f39c12', Cleaning: '#2ecc71', Security: '#34495e',
  Garden: '#27ae60', Staff: '#8e44ad', Miscellaneous: '#7f8c8d',
};
const CAT_ICONS: Record<string, string> = {
  Decoration: '🎨', Food: '🍽️', Pooja: '🪔', Maintenance: '🔧',
  Utilities: '💡', Repairs: '🛠️', Cleaning: '🧹', Security: '🛡️',
  Garden: '🌿', Staff: '👷', Miscellaneous: '📦',
};
const MN = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function catColor(c: string) { return CAT_COLORS[c] || '#7f8c8d'; }
function catIcon(c: string) { return CAT_ICONS[c] || '📦'; }
function fmtDate(d: string) { try { const dt = new Date(d); return `${dt.getDate()} ${MN[dt.getMonth() + 1]} ${dt.getFullYear()}`; } catch { return d; } }

function AnimCard({ children, index, onPress }: { children: React.ReactNode; index: number; onPress: () => void }) {
  const f = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(16)).current;
  useEffect(() => {
    const d = Math.min(index * 40, 300);
    Animated.parallel([
      Animated.timing(f, { toValue: 1, duration: 280, delay: d, useNativeDriver: true }),
      Animated.timing(y, { toValue: 0, duration: 280, delay: d, useNativeDriver: true }),
    ]).start();
  }, []);
  return (
    <Animated.View style={{ opacity: f, transform: [{ translateY: y }] }}>
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}>{children}</TouchableOpacity>
    </Animated.View>
  );
}

export default function ExpensesScreen() {
  const { currentSociety, isAdmin } = useSociety();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categoryData, setCategoryData] = useState<{ category: string; total: number }[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [filterCategory, setFilterCategory] = useState('');
  const [showFilter, setShowFilter] = useState(false);

  async function loadData() {
    if (!currentSociety) return;
    const [exp, cats] = await Promise.all([
      expenseService.getExpenses(currentSociety.id),
      expenseService.getExpensesByCategory(currentSociety.id),
    ]);
    setExpenses(exp); setCategoryData(cats);
  }

  useFocusEffect(useCallback(() => { loadData(); }, [currentSociety]));
  async function onRefresh() { setRefreshing(true); await loadData(); setRefreshing(false); }

  const filtered = filterCategory ? expenses.filter(e => e.category === filterCategory) : expenses;
  const grandTotal = categoryData.reduce((s, c) => s + c.total, 0);

  // Group by month
  const grouped = new Map<string, Expense[]>();
  for (const e of filtered) {
    const key = e.date.substring(0, 7); // YYYY-MM
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(e);
  }
  const sections = Array.from(grouped.entries()).map(([key, items]) => {
    const [y, m] = key.split('-').map(Number);
    return { key, label: `${MN[m]} ${y}`, items, total: items.reduce((s, e) => s + Number(e.amount), 0) };
  });

  // Flatten for FlatList: section headers + items
  type ListItem = { type: 'header'; label: string; total: number; key: string } | { type: 'expense'; data: Expense; index: number };
  const listData: ListItem[] = [];
  let idx = 0;
  for (const sec of sections) {
    listData.push({ type: 'header', label: sec.label, total: sec.total, key: sec.key });
    for (const e of sec.items) { listData.push({ type: 'expense', data: e, index: idx++ }); }
  }

  function renderItem({ item }: { item: ListItem }) {
    if (item.type === 'header') {
      return (
        <View style={s.sectionHeader}>
          <Text style={s.sectionLabel}>{item.label}</Text>
          <Text style={s.sectionTotal}>₹{item.total.toLocaleString('en-IN')}</Text>
        </View>
      );
    }
    const e = item.data;
    const cc = catColor(e.category);
    return (
      <AnimCard index={item.index} onPress={() => router.push(`/(main)/(expenses)/${e.id}`)}>
        <View style={s.card}>
          <View style={[s.cardIcon, { backgroundColor: cc + '12' }]}>
            <Text style={{ fontSize: 18 }}>{catIcon(e.category)}</Text>
          </View>
          <View style={s.cardBody}>
            <View style={s.cardTop}>
              <Text style={s.cardCategory} numberOfLines={1}>{e.category}</Text>
              <Text style={[s.cardAmount, { color: cc }]}>-₹{Number(e.amount).toLocaleString('en-IN')}</Text>
            </View>
            {e.description && <Text style={s.cardDesc} numberOfLines={1}>{e.description}</Text>}
            <View style={s.cardMeta}>
              <Text style={s.cardDate}>{fmtDate(e.date)}</Text>
              {e.event && (
                <View style={s.eventPill}><Text style={s.eventText}>{e.event}</Text></View>
              )}
            </View>
          </View>
          <Text style={s.cardArrow}>›</Text>
        </View>
      </AnimCard>
    );
  }

  return (
    <View style={s.container}>
      <FlatList
        data={listData}
        keyExtractor={(item, i) => item.type === 'header' ? `h-${item.key}` : `e-${item.data.id}`}
        renderItem={renderItem}
        contentContainerStyle={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListHeaderComponent={
          <>
            {/* ── Summary Card ── */}
            {categoryData.length > 0 && (
              <View style={s.summaryCard}>
                <View style={s.summaryTop}>
                  <View>
                    <Text style={s.summaryLabel}>TOTAL EXPENSES</Text>
                    <Text style={s.summaryAmount}>₹{grandTotal.toLocaleString('en-IN')}</Text>
                  </View>
                  <View style={s.summaryCount}>
                    <Text style={s.summaryCountNum}>{expenses.length}</Text>
                    <Text style={s.summaryCountLabel}>entries</Text>
                  </View>
                </View>

                {/* Category bars */}
                <View style={s.barsWrap}>
                  {categoryData.slice(0, 5).map(item => {
                    const pct = grandTotal > 0 ? (item.total / grandTotal) * 100 : 0;
                    const cc = catColor(item.category);
                    return (
                      <TouchableOpacity key={item.category} style={s.barRow}
                        onPress={() => setFilterCategory(filterCategory === item.category ? '' : item.category)} activeOpacity={0.7}>
                        <View style={[s.barDot, { backgroundColor: cc }]} />
                        <Text style={[s.barLabel, filterCategory === item.category && { color: cc, fontWeight: '700' }]} numberOfLines={1}>{item.category}</Text>
                        <View style={s.barTrack}>
                          <Animated.View style={[s.barFill, { width: `${Math.max(pct, 2)}%`, backgroundColor: cc }]} />
                        </View>
                        <Text style={s.barPct}>{Math.round(pct)}%</Text>
                        <Text style={[s.barVal, { color: cc }]}>₹{item.total.toLocaleString('en-IN')}</Text>
                      </TouchableOpacity>
                    );
                  })}
                  {categoryData.length > 5 && (
                    <Text style={s.barsMore}>+{categoryData.length - 5} more categories</Text>
                  )}
                </View>
              </View>
            )}

            {/* ── Filter chips ── */}
            <View style={s.filterRow}>
              <TouchableOpacity style={[s.filterChip, !filterCategory && s.filterChipActive]}
                onPress={() => setFilterCategory('')} activeOpacity={0.7}>
                <Text style={[s.filterChipText, !filterCategory && s.filterChipTextActive]}>All</Text>
              </TouchableOpacity>
              {categoryData.slice(0, 4).map(c => (
                <TouchableOpacity key={c.category}
                  style={[s.filterChip, filterCategory === c.category && { backgroundColor: catColor(c.category), borderColor: catColor(c.category) }]}
                  onPress={() => setFilterCategory(filterCategory === c.category ? '' : c.category)} activeOpacity={0.7}>
                  <Text style={[s.filterChipText, filterCategory === c.category && { color: '#fff' }]}>{c.category}</Text>
                </TouchableOpacity>
              ))}
              {categoryData.length > 4 && (
                <TouchableOpacity style={s.filterChip} onPress={() => setShowFilter(!showFilter)} activeOpacity={0.7}>
                  <Text style={s.filterChipText}>+{categoryData.length - 4}</Text>
                </TouchableOpacity>
              )}
            </View>
            {showFilter && (
              <View style={s.filterExpanded}>
                {categoryData.slice(4).map(c => (
                  <TouchableOpacity key={c.category}
                    style={[s.filterChip, filterCategory === c.category && { backgroundColor: catColor(c.category), borderColor: catColor(c.category) }]}
                    onPress={() => { setFilterCategory(filterCategory === c.category ? '' : c.category); setShowFilter(false); }} activeOpacity={0.7}>
                    <Text style={[s.filterChipText, filterCategory === c.category && { color: '#fff' }]}>{c.category}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* Documents link */}
            <TouchableOpacity style={s.docsBtn} onPress={() => router.push('/(main)/(expenses)/documents')} activeOpacity={0.7}>
              <Text style={{ fontSize: 14 }}>📄</Text>
              <Text style={s.docsBtnText}>Documents</Text>
              <Text style={s.docsArrow}>›</Text>
            </TouchableOpacity>
          </>
        }
        ListEmptyComponent={
          <View style={s.empty}>
            <View style={s.emptyCircle}><Text style={{ fontSize: 32 }}>📊</Text></View>
            <Text style={s.emptyTitle}>{filterCategory ? `No ${filterCategory} expenses` : 'No expenses yet'}</Text>
            <Text style={s.emptyHint}>{isAdmin ? 'Tap + to add the first expense' : ''}</Text>
          </View>
        }
      />
      {isAdmin && <FAB icon="plus" style={s.fab} onPress={() => router.push('/(main)/(expenses)/add')} color="#fff" />}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  list: { padding: 16, paddingBottom: 80 },

  // Summary
  summaryCard: {
    backgroundColor: COLORS.card, borderRadius: 20, padding: 18, marginBottom: 14,
    elevation: 3, shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.08, shadowRadius: 10,
  },
  summaryTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  summaryLabel: { fontSize: 10, fontWeight: '700', color: COLORS.textLight, letterSpacing: 1 },
  summaryAmount: { fontSize: 28, fontWeight: '900', color: COLORS.danger, marginTop: 4 },
  summaryCount: { alignItems: 'center', backgroundColor: COLORS.background, borderRadius: 12, padding: 10 },
  summaryCountNum: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  summaryCountLabel: { fontSize: 10, color: COLORS.textLight },

  // Bars
  barsWrap: {},
  barRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  barDot: { width: 6, height: 6, borderRadius: 3, marginRight: 8 },
  barLabel: { width: 75, fontSize: 12, color: COLORS.text },
  barTrack: { flex: 1, height: 8, backgroundColor: COLORS.background, borderRadius: 4, marginHorizontal: 8, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4 },
  barPct: { width: 28, fontSize: 10, color: COLORS.textLight, textAlign: 'right', fontWeight: '600' },
  barVal: { width: 70, fontSize: 11, textAlign: 'right', fontWeight: '700' },
  barsMore: { fontSize: 11, color: COLORS.textLight, marginTop: 4, fontStyle: 'italic' },

  // Filter
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  filterExpanded: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  filterChip: {
    borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6,
    borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.card,
  },
  filterChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  filterChipText: { fontSize: 12, fontWeight: '600', color: COLORS.text },
  filterChipTextActive: { color: '#fff' },

  // Documents
  docsBtn: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card,
    borderRadius: 12, padding: 12, marginBottom: 14,
    borderWidth: 1, borderColor: COLORS.border,
  },
  docsBtnText: { flex: 1, fontSize: 14, fontWeight: '600', color: COLORS.text, marginLeft: 10 },
  docsArrow: { fontSize: 18, color: COLORS.border },

  // Section headers
  sectionHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 8, marginTop: 4,
  },
  sectionLabel: { fontSize: 13, fontWeight: '800', color: COLORS.textLight, letterSpacing: 0.3 },
  sectionTotal: { fontSize: 13, fontWeight: '700', color: COLORS.danger },

  // Card
  card: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card,
    borderRadius: 14, padding: 14, marginBottom: 8,
    elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4,
  },
  cardIcon: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  cardBody: { flex: 1 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardCategory: { fontSize: 15, fontWeight: '700', color: COLORS.text, flex: 1, marginRight: 8 },
  cardAmount: { fontSize: 16, fontWeight: '800' },
  cardDesc: { fontSize: 12, color: COLORS.textLight, marginTop: 3 },
  cardMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 5, gap: 8 },
  cardDate: { fontSize: 11, color: COLORS.textLight, fontWeight: '500' },
  eventPill: { backgroundColor: '#9b59b6' + '12', borderRadius: 5, paddingHorizontal: 6, paddingVertical: 1 },
  eventText: { fontSize: 10, fontWeight: '600', color: '#9b59b6' },
  cardArrow: { fontSize: 18, color: COLORS.border, marginLeft: 6 },

  // Empty
  empty: { alignItems: 'center', paddingTop: 60 },
  emptyCircle: { width: 72, height: 72, borderRadius: 36, backgroundColor: COLORS.danger + '0A', justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: COLORS.text, marginBottom: 4 },
  emptyHint: { fontSize: 13, color: COLORS.textLight },

  fab: { position: 'absolute', right: 20, bottom: 20, backgroundColor: COLORS.primary, borderRadius: 16 },
});
