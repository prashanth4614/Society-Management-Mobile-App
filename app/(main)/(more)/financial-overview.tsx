import React, { useEffect, useState, useRef } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl, Animated, Easing } from 'react-native';
import { Text, Card } from 'react-native-paper';
import { useSociety } from '../../../src/providers/SocietyProvider';
import { supabase } from '../../../src/lib/supabase';
import { COLORS } from '../../../src/lib/constants';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const CATEGORY_COLORS: Record<string, string> = {
  Decoration: '#e74c3c', Food: '#e67e22', Pooja: '#f1c40f', Maintenance: '#2ecc71',
  Utilities: '#3498db', Repairs: '#9b59b6', Cleaning: '#1abc9c', Security: '#34495e',
  Garden: '#27ae60', Staff: '#2980b9', Miscellaneous: '#7f8c8d', Other: '#95a5a6',
};

interface MonthData {
  month: number;
  year: number;
  income: number;
  expenses: number;
}

export default function FinancialOverviewScreen() {
  const { currentSociety } = useSociety();
  const [monthlyData, setMonthlyData] = useState<MonthData[]>([]);
  const [expCategories, setExpCategories] = useState<{ category: string; total: number }[]>([]);
  const [memberCount, setMemberCount] = useState(0);
  const [totalShareBase, setTotalShareBase] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => { if (currentSociety) loadData(); }, [currentSociety]);

  function playFade() {
    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();
  }

  async function loadData() {
    if (!currentSociety) return;
    const sid = currentSociety.id;
    const startMonth = currentSociety.financial_year_start_month || 4;
    const now = new Date();
    const currentYear = now.getFullYear();
    const fyStartYear = now.getMonth() + 1 >= startMonth ? currentYear : currentYear - 1;

    // Build 12 month ranges
    const months: { year: number; month: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const totalMonth = startMonth + i;
      const y = fyStartYear + Math.floor((totalMonth - 1) / 12);
      const m = ((totalMonth - 1) % 12) + 1;
      months.push({ year: y, month: m });
    }

    const fyStartDate = `${fyStartYear}-${String(startMonth).padStart(2, '0')}-01`;
    const lastMonth = months[11];
    const fyEndDate = `${lastMonth.year}-${String(lastMonth.month).padStart(2, '0')}-31`;

    const [
      { data: members },
      { data: mdRaw },
      { data: expRaw },
      { data: expCatRaw },
    ] = await Promise.all([
      supabase.from('members').select('id, share_amount').eq('society_id', sid),
      supabase.from('monthly_data').select('year, month, member_id, total_amount')
        .eq('society_id', sid).eq('flag', 'Y').is('effective_to', null),
      supabase.from('expenses').select('date, amount').eq('society_id', sid)
        .gte('date', fyStartDate).lte('date', fyEndDate),
      supabase.from('expenses').select('category, amount').eq('society_id', sid)
        .gte('date', fyStartDate).lte('date', fyEndDate),
    ]);

    const membersList = members || [];
    setMemberCount(membersList.length);
    const shareSum = membersList.reduce((s, m) => s + (Number(m.share_amount) || 0), 0);
    setTotalShareBase(shareSum);

    // Build member share map for fallback
    const memberShareMap = new Map<string, number>();
    for (const m of membersList) memberShareMap.set(m.id, Number(m.share_amount) || 0);

    // Income per month: for each member, use monthly_data total_amount if exists, else share_amount
    const mdByMonth = new Map<string, Map<string, number>>();
    for (const mo of months) mdByMonth.set(`${mo.year}-${mo.month}`, new Map());
    for (const r of (mdRaw || [])) {
      const key = `${r.year}-${r.month}`;
      const mm = mdByMonth.get(key);
      if (mm) mm.set(r.member_id, (mm.get(r.member_id) || 0) + Number(r.total_amount));
    }

    // Expenses per month
    const expByMonth = new Map<string, number>();
    for (const e of (expRaw || [])) {
      const d = new Date(e.date);
      const key = `${d.getFullYear()}-${d.getMonth() + 1}`;
      expByMonth.set(key, (expByMonth.get(key) || 0) + Number(e.amount));
    }

    const result: MonthData[] = months.map(mo => {
      const key = `${mo.year}-${mo.month}`;
      const mm = mdByMonth.get(key)!;
      let income = 0;
      for (const [mid, share] of memberShareMap) {
        income += mm.has(mid) ? mm.get(mid)! : share;
      }
      return { month: mo.month, year: mo.year, income, expenses: expByMonth.get(key) || 0 };
    });
    setMonthlyData(result);

    // Expense categories
    const catMap = new Map<string, number>();
    for (const e of (expCatRaw || [])) {
      const cat = e.category || 'Miscellaneous';
      catMap.set(cat, (catMap.get(cat) || 0) + Number(e.amount));
    }
    const sorted = [...catMap.entries()].sort((a, b) => b[1] - a[1]);
    let cats: { category: string; total: number }[] = [];
    if (sorted.length <= 6) {
      cats = sorted.map(([category, total]) => ({ category, total }));
    } else {
      cats = sorted.slice(0, 5).map(([category, total]) => ({ category, total }));
      const other = sorted.slice(5).reduce((s, [, t]) => s + t, 0);
      if (other > 0) cats.push({ category: 'Other', total: other });
    }
    setExpCategories(cats);
    playFade();
  }

  async function onRefresh() {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }

  // Derived
  const now = new Date();
  const totalIncome = monthlyData.reduce((s, d) => s + d.income, 0);
  const totalExpenses = monthlyData.reduce((s, d) => s + d.expenses, 0);
  const netSavings = totalIncome - totalExpenses;
  const maxBar = Math.max(...monthlyData.map(d => Math.max(d.income, d.expenses)), 1);
  const expCatTotal = expCategories.reduce((s, c) => s + c.total, 0);

  const fmt = (n: number) => `₹${n.toLocaleString('en-IN')}`;
  const fmtK = (n: number) => n >= 100000 ? `₹${(n / 100000).toFixed(1)}L` : n >= 1000 ? `₹${(n / 1000).toFixed(1)}K` : `₹${n}`;

  // Financial year label
  const startMonth = currentSociety?.financial_year_start_month || 4;
  const fyStartYear = now.getMonth() + 1 >= startMonth ? now.getFullYear() : now.getFullYear() - 1;
  const fyLabel = `FY ${fyStartYear}-${(fyStartYear + 1).toString().slice(2)}`;

  return (
    <ScrollView style={s.container} contentContainerStyle={s.scroll}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>

      <Animated.View style={{ opacity: fadeAnim }}>
        {/* ── Summary Cards ─────────────────────────── */}
        <Text style={s.fyLabel}>{fyLabel}</Text>
        <View style={s.summaryRow}>
          <View style={[s.summaryCard, { backgroundColor: '#eaf4fd' }]}>
            <Text style={s.summaryIcon}>💰</Text>
            <Text style={[s.summaryVal, { color: COLORS.secondary }]}>{fmtK(totalIncome)}</Text>
            <Text style={s.summaryLabel}>Total Income</Text>
          </View>
          <View style={[s.summaryCard, { backgroundColor: '#fde8e8' }]}>
            <Text style={s.summaryIcon}>📤</Text>
            <Text style={[s.summaryVal, { color: COLORS.danger }]}>{fmtK(totalExpenses)}</Text>
            <Text style={s.summaryLabel}>Total Expenses</Text>
          </View>
        </View>

        {/* Net Savings */}
        <View style={[s.netCard, { backgroundColor: netSavings >= 0 ? '#e8f8f0' : '#fde8e8' }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 20 }}>{netSavings >= 0 ? '📈' : '📉'}</Text>
            <View>
              <Text style={s.netLabel}>Net Savings</Text>
              <Text style={[s.netVal, { color: netSavings >= 0 ? COLORS.success : COLORS.danger }]}>
                {netSavings >= 0 ? '+' : ''}{fmt(netSavings)}
              </Text>
            </View>
          </View>
          <View style={s.netMeta}>
            <Text style={s.netMetaText}>{memberCount} members</Text>
            <Text style={s.netMetaText}>Base: {fmtK(totalShareBase)}/mo</Text>
          </View>
        </View>

        {/* ── Income vs Expenses Chart ────────────── */}
        <View style={s.chartCard}>
          <Text style={s.cardTitle}>Income vs Expenses</Text>
          <View style={s.legendRow}>
            <View style={s.legendItem}><View style={[s.legendDot, { backgroundColor: COLORS.secondary }]} /><Text style={s.legendText}>Income</Text></View>
            <View style={s.legendItem}><View style={[s.legendDot, { backgroundColor: COLORS.danger }]} /><Text style={s.legendText}>Expenses</Text></View>
          </View>
          {monthlyData.map((item, i) => {
            const incPct = maxBar > 0 ? (item.income / maxBar) * 100 : 0;
            const expPct = maxBar > 0 ? (item.expenses / maxBar) * 100 : 0;
            const isPast = new Date(item.year, item.month - 1) < new Date(now.getFullYear(), now.getMonth());
            const isCurrent = item.year === now.getFullYear() && item.month === now.getMonth() + 1;
            return (
              <View key={i} style={[s.barRow, isCurrent && s.barRowCurrent]}>
                <Text style={[s.barMonth, isCurrent && { fontWeight: '800', color: COLORS.primary }]}>{MONTH_SHORT[item.month - 1]}</Text>
                <View style={s.barGroup}>
                  <View style={s.barTrack}>
                    <View style={[s.barFill, { width: `${Math.max(incPct, 1)}%`, backgroundColor: isCurrent ? COLORS.primary : isPast ? COLORS.secondary : '#bdc3c7' }]} />
                  </View>
                  <View style={s.barTrack}>
                    <View style={[s.barFill, { width: `${Math.max(expPct, 1)}%`, backgroundColor: isCurrent ? '#c0392b' : isPast ? COLORS.danger + '99' : '#e0e0e0' }]} />
                  </View>
                </View>
                <View style={s.barVals}>
                  <Text style={[s.barValText, { color: COLORS.secondary }]}>{fmtK(item.income)}</Text>
                  <Text style={[s.barValText, { color: COLORS.danger }]}>{fmtK(item.expenses)}</Text>
                </View>
              </View>
            );
          })}
        </View>

        {/* ── Monthly Net Position ────────────────── */}
        <View style={s.chartCard}>
          <Text style={s.cardTitle}>Monthly Net Position</Text>
          {monthlyData.map((item, i) => {
            const net = item.income - item.expenses;
            const isCurrent = item.year === now.getFullYear() && item.month === now.getMonth() + 1;
            return (
              <View key={i} style={[s.netRow, isCurrent && { backgroundColor: COLORS.primary + '08' }]}>
                <Text style={[s.netRowMonth, isCurrent && { fontWeight: '800', color: COLORS.primary }]}>{MONTH_SHORT[item.month - 1]} {item.year}</Text>
                <Text style={[s.netRowVal, { color: net >= 0 ? COLORS.success : COLORS.danger }]}>
                  {net >= 0 ? '+' : ''}{fmtK(net)}
                </Text>
                <View style={[s.netDot, { backgroundColor: net >= 0 ? COLORS.success : COLORS.danger }]} />
              </View>
            );
          })}
        </View>

        {/* ── Expense Breakdown ───────────────────── */}
        {expCatTotal > 0 && (
          <View style={s.chartCard}>
            <Text style={s.cardTitle}>Expense Breakdown ({fyLabel})</Text>
            {expCategories.map((c, i) => {
              const pct = (c.total / expCatTotal) * 100;
              return (
                <View key={c.category} style={s.catRow}>
                  <View style={[s.catDot, { backgroundColor: CATEGORY_COLORS[c.category] || CATEGORY_COLORS.Other }]} />
                  <Text style={s.catName}>{c.category}</Text>
                  <View style={s.catBarTrack}>
                    <View style={[s.catBarFill, {
                      width: `${pct}%`,
                      backgroundColor: CATEGORY_COLORS[c.category] || CATEGORY_COLORS.Other,
                    }]} />
                  </View>
                  <Text style={s.catAmt}>{fmtK(c.total)}</Text>
                  <Text style={s.catPct}>{Math.round(pct)}%</Text>
                </View>
              );
            })}
          </View>
        )}
      </Animated.View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 16, paddingBottom: 40 },

  fyLabel: { fontSize: 13, color: COLORS.textLight, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12 },

  // Summary
  summaryRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  summaryCard: { flex: 1, borderRadius: 16, padding: 16, alignItems: 'center' },
  summaryIcon: { fontSize: 22, marginBottom: 4 },
  summaryVal: { fontSize: 22, fontWeight: '800' },
  summaryLabel: { fontSize: 11, color: COLORS.textLight, fontWeight: '600', marginTop: 2 },

  // Net
  netCard: { borderRadius: 16, padding: 16, marginBottom: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  netLabel: { fontSize: 11, color: COLORS.textLight, fontWeight: '600' },
  netVal: { fontSize: 20, fontWeight: '800' },
  netMeta: { alignItems: 'flex-end' },
  netMetaText: { fontSize: 11, color: COLORS.textLight },

  // Chart cards
  chartCard: { backgroundColor: COLORS.card, borderRadius: 16, padding: 16, marginBottom: 20, elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text, marginBottom: 12 },

  // Legend
  legendRow: { flexDirection: 'row', gap: 16, marginBottom: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontSize: 11, color: COLORS.textLight },

  // Income vs Expenses bars
  barRow: { marginBottom: 8, flexDirection: 'row', alignItems: 'center' },
  barRowCurrent: { backgroundColor: COLORS.primary + '06', borderRadius: 8, padding: 4, marginHorizontal: -4 },
  barMonth: { width: 32, fontSize: 11, color: COLORS.textLight, fontWeight: '600' },
  barGroup: { flex: 1, gap: 3, marginHorizontal: 8 },
  barTrack: { height: 10, backgroundColor: COLORS.border + '40', borderRadius: 5, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 5, minWidth: 2 },
  barVals: { width: 55, alignItems: 'flex-end' },
  barValText: { fontSize: 9, fontWeight: '600' },

  // Monthly net
  netRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: COLORS.border + '40' },
  netRowMonth: { width: 70, fontSize: 12, color: COLORS.text },
  netRowVal: { flex: 1, fontSize: 13, fontWeight: '700', textAlign: 'right', marginRight: 8 },
  netDot: { width: 8, height: 8, borderRadius: 4 },

  // Expense categories
  catRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, gap: 6 },
  catDot: { width: 10, height: 10, borderRadius: 5 },
  catName: { width: 80, fontSize: 12, color: COLORS.text },
  catBarTrack: { flex: 1, height: 8, backgroundColor: COLORS.border + '40', borderRadius: 4, overflow: 'hidden' },
  catBarFill: { height: '100%', borderRadius: 4 },
  catAmt: { width: 50, fontSize: 11, color: COLORS.text, fontWeight: '600', textAlign: 'right' },
  catPct: { width: 30, fontSize: 10, color: COLORS.textLight, textAlign: 'right' },
});
