import React, { useEffect, useState, useMemo, useRef } from 'react';
import {
  View, StyleSheet, ScrollView, Alert, TextInput, TouchableOpacity,
  RefreshControl, Animated, NativeSyntheticEvent, NativeScrollEvent,
} from 'react-native';
import { Text, Button, IconButton } from 'react-native-paper';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useSociety } from '../../../src/providers/SocietyProvider';
import { memberService } from '../../../src/services/member.service';
import { monthlyDataService } from '../../../src/services/monthly-data.service';
import { pdfService } from '../../../src/services/pdf.service';
import { MonthSelector } from '../../../src/components/common/MonthSelector';
import { COLORS } from '../../../src/lib/constants';
import type { Member, MonthlyData } from '../../../src/types';

const MONTH_NAMES = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ID_W = 32;
const NAME_W = 120;

interface RowData {
  member: Member;
  md: MonthlyData | null;
  share: number;
  normLoan: number;
  normInt: number;
  specLoan: number;
  specInt: number;
  fine: number;
  extra: number;
  other: number;
  otherItems: { name: string; amount: number }[];
  total: number;
  paidMonths: number;
  remMonths: number;
  outNormal: number;
  outSpecial: number;
  hasLoan: boolean;
}

export default function BillingScreen() {
  const { currentSociety } = useSociety();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [members, setMembers] = useState<Member[]>([]);
  const [monthlyData, setMonthlyData] = useState<MonthlyData[]>([]);
  const [exporting, setExporting] = useState(false);
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const headerScrollRef = useRef<ScrollView>(null);
  const bodyScrollRef = useRef<ScrollView>(null);

  function onBodyHScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    headerScrollRef.current?.scrollTo({ x: e.nativeEvent.contentOffset.x, animated: false });
  }

  useEffect(() => { loadData(); }, [currentSociety, year, month]);

  async function loadData() {
    if (!currentSociety) return;
    const [m, d] = await Promise.all([
      memberService.getMembers(currentSociety.id),
      monthlyDataService.getAllMembersMonthlyData(currentSociety.id, year, month),
    ]);
    setMembers(m);
    setMonthlyData(d);
  }

  async function onRefresh() {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }

  // Build rows
  const dataMap = useMemo(() => new Map(monthlyData.map(d => [d.member_id, d])), [monthlyData]);

  const allRows: RowData[] = useMemo(() => members.map(m => {
    const d = dataMap.get(m.id) || null;
    const share = Number(d?.share_amount || m.share_amount || 0);
    const normLoan = Number(d?.normal_loan_payment || 0);
    const normInt = Number(d?.normal_loan_interest || 0);
    const specLoan = Number(d?.special_loan_payment || 0);
    const specInt = Number(d?.special_loan_interest || 0);
    const fine = Number(d?.fine_amount || 0);
    const extra = Number(d?.extra_payments || 0);
    const other = Number(d?.other_payments || 0);
    const total = Number(d?.total_amount || 0) || share;
    const paidMonths = Number(d?.paid_months || 0);
    const totalTenure = Number(d?.total_tenure || 0);
    const remMonths = Math.max(totalTenure - paidMonths, 0);
    const outNormal = Number(d?.outstanding_normal_balance || 0);
    const outSpecial = Number(d?.outstanding_special_balance || 0);
    const hasLoan = normLoan > 0 || specLoan > 0 || outNormal > 0 || outSpecial > 0;

    let otherItems: { name: string; amount: number }[] = [];
    if (d?.other_payments_data) {
      try {
        const parsed = typeof d.other_payments_data === 'string'
          ? JSON.parse(d.other_payments_data) : d.other_payments_data;
        if (Array.isArray(parsed)) otherItems = parsed;
      } catch {}
    }

    return { member: m, md: d, share, normLoan, normInt, specLoan, specInt, fine, extra, other, otherItems, total, paidMonths, remMonths, outNormal, outSpecial, hasLoan };
  }), [members, dataMap]);

  // Collect dynamic other payment columns
  const otherColNames = useMemo(() => {
    const names = new Set<string>();
    allRows.forEach(r => r.otherItems.forEach(i => names.add(i.name)));
    return [...names].sort();
  }, [allRows]);

  // Filter by search
  const rows = useMemo(() => {
    if (!search.trim()) return allRows;
    const q = search.toLowerCase().trim();
    return allRows.filter(r =>
      r.member.name.toLowerCase().includes(q) ||
      (r.member.phone && r.member.phone.includes(q))
    );
  }, [allRows, search]);

  // Totals
  const totals = useMemo(() => {
    const t = { share: 0, normLoan: 0, normInt: 0, specLoan: 0, specInt: 0, fine: 0, extra: 0, other: 0, total: 0, outNormal: 0, outSpecial: 0, otherCols: {} as Record<string, number> };
    rows.forEach(r => {
      t.share += r.share; t.normLoan += r.normLoan; t.normInt += r.normInt;
      t.specLoan += r.specLoan; t.specInt += r.specInt; t.fine += r.fine;
      t.extra += r.extra; t.other += r.other; t.total += r.total;
      t.outNormal += r.outNormal; t.outSpecial += r.outSpecial;
      r.otherItems.forEach(i => { t.otherCols[i.name] = (t.otherCols[i.name] || 0) + i.amount; });
    });
    return t;
  }, [rows]);

  // Summary stats
  const billedCount = rows.filter(r => r.md !== null).length;
  const loanCount = rows.filter(r => r.hasLoan).length;
  const totalOutstanding = totals.outNormal + totals.outSpecial;

  const fmt = (n: number) => n ? n.toLocaleString('en-IN') : '–';
  const fmtK = (n: number) => n >= 100000 ? `₹${(n / 100000).toFixed(1)}L` : n >= 1000 ? `₹${(n / 1000).toFixed(1)}K` : `₹${n}`;

  function handleReport() {
    if (!currentSociety) return;
    Alert.alert('Billing Report', 'Generate metrics report for filtered members', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Print Preview', onPress: () => doReport('print') },
      { text: 'Share PDF', onPress: () => doReport('share') },
    ]);
  }

  async function doReport(mode: 'print' | 'share') {
    if (!currentSociety) return;
    setExporting(true);
    try {
      const filteredMembers = rows.map(r => r.member);
      const filteredData = monthlyData.filter(d => filteredMembers.some(m => m.id === d.member_id));
      const html = pdfService.generateMetricsHTML(currentSociety, filteredMembers, filteredData, year, month);
      if (mode === 'print') {
        await Print.printAsync({ html, orientation: Print.Orientation.landscape });
      } else {
        const { uri } = await Print.printToFileAsync({ html, width: 842, height: 595 });
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Share Billing Report' });
      }
    } catch (err: any) {
      Alert.alert('Error', err.message);
    }
    setExporting(false);
  }

  // Cell renderer helpers
  function Cell({ val, style }: { val: number; style?: any }) {
    return <View style={[s.cell, s.numCell]}><Text style={[s.cellText, val === 0 && s.zeroText, style]}>{fmt(val)}</Text></View>;
  }

  function HeadCell({ label, width }: { label: string; width?: number }) {
    return <View style={[s.headCell, width ? { width } : {}]}><Text style={s.headText}>{label}</Text></View>;
  }

  return (
    <View style={s.container}>
      {/* ── Month Selector ────────────────────────── */}
      <View style={s.topBar}>
        <MonthSelector year={year} month={month} onChange={(y, m) => { setYear(y); setMonth(m); }} />
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={s.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}>

        {/* ── Summary Cards ─────────────────────────── */}
        <View style={s.summaryRow}>
          <View style={[s.summaryCard, { backgroundColor: '#eaf4fd' }]}>
            <Text style={[s.summaryVal, { color: COLORS.secondary }]}>{fmtK(totals.total)}</Text>
            <Text style={s.summaryLabel}>Total Billing</Text>
          </View>
          <View style={[s.summaryCard, { backgroundColor: '#e8f8f0' }]}>
            <Text style={[s.summaryVal, { color: COLORS.success }]}>{billedCount}/{members.length}</Text>
            <Text style={s.summaryLabel}>Billed</Text>
          </View>
          <View style={[s.summaryCard, { backgroundColor: '#fff8e6' }]}>
            <Text style={[s.summaryVal, { color: COLORS.warning }]}>{fmtK(totalOutstanding)}</Text>
            <Text style={s.summaryLabel}>Outstanding</Text>
          </View>
        </View>

        {/* ── Search + Export ────────────────────────── */}
        <View style={s.searchRow}>
          <View style={s.searchBox}>
            <IconButton icon="magnify" size={18} iconColor={COLORS.textLight} style={{ margin: 0 }} />
            <TextInput
              style={s.searchInput}
              placeholder="Search by name or phone..."
              placeholderTextColor={COLORS.textLight}
              value={search}
              onChangeText={setSearch}
              autoCapitalize="none"
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch('')}>
                <IconButton icon="close-circle" size={16} iconColor={COLORS.textLight} style={{ margin: 0 }} />
              </TouchableOpacity>
            )}
          </View>
          <Button mode="contained" icon="chart-bar" onPress={handleReport}
            loading={exporting} disabled={exporting} compact
            style={s.actionBtn} labelStyle={s.actionLabel}>Report</Button>
        </View>

        {search.trim() !== '' && (
          <Text style={s.filterInfo}>{rows.length} of {allRows.length} members shown</Text>
        )}

        {/* ── Data Table (frozen ID+Name cols, frozen header row) */}
        <View style={s.tableCard}>
          {/* ── Frozen Header Row ── */}
          <View style={s.tableWrap}>
            {/* Frozen header: ID + Name */}
            <View style={s.frozenCol}>
              <View style={s.frozenHeadRow}>
                <View style={[s.frozenHeadId]}><Text style={s.headText}>#</Text></View>
                <View style={[s.frozenHeadName]}><Text style={s.headText}>Name</Text></View>
              </View>
            </View>
            {/* Scrollable header */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} scrollEnabled={false} ref={headerScrollRef}>
              <View style={[s.tableRow, s.headerRow]}>
                <HeadCell label="Share" />
                <HeadCell label="Paid" width={45} />
                <HeadCell label="Rem" width={45} />
                <HeadCell label="Normal" />
                <HeadCell label="N.Int" />
                <HeadCell label="Special" />
                <HeadCell label="S.Int" />
                <HeadCell label="Fine" />
                <HeadCell label="Extra" />
                {otherColNames.map(n => <HeadCell key={n} label={n} width={70} />)}
                {otherColNames.length === 0 && <HeadCell label="Other" />}
                <HeadCell label="Total" width={80} />
                <HeadCell label="Out.N" />
                <HeadCell label="Out.S" />
              </View>
            </ScrollView>
          </View>

          {/* ── Scrollable Body ── */}
          <ScrollView style={{ maxHeight: 400 }} nestedScrollEnabled>
            <View style={s.tableWrap}>
              {/* Frozen body: ID + Name */}
              <View style={s.frozenCol}>
                {rows.map((r, i) => (
                  <View key={r.member.id} style={[s.frozenDataRow, i % 2 === 0 ? s.rowEven : s.rowOdd, r.hasLoan && s.rowLoan]}>
                    <View style={s.frozenIdCell}><Text style={s.idText}>{i + 1}</Text></View>
                    <View style={s.frozenNameCell}><Text numberOfLines={1} style={s.nameText}>{r.member.name || [r.member.first_name, r.member.last_name].filter(Boolean).join(' ') || '—'}</Text></View>
                  </View>
                ))}
                <View style={[s.frozenDataRow, s.totalsRow]}>
                  <View style={s.frozenIdCell} />
                  <View style={s.frozenNameCell}><Text style={s.totalsText}>TOTAL ({rows.length})</Text></View>
                </View>
              </View>

              {/* Scrollable data columns */}
              <ScrollView horizontal showsHorizontalScrollIndicator ref={bodyScrollRef} onScroll={onBodyHScroll} scrollEventThrottle={16}>
                <View>
                  {rows.map((r, i) => (
                    <View key={r.member.id} style={[s.tableRow, i % 2 === 0 ? s.rowEven : s.rowOdd, r.hasLoan && s.rowLoan]}>
                      <Cell val={r.share} />
                      <View style={[s.cell, s.numCell, { width: 45 }]}><Text style={[s.cellText, s.tenureText]}>{r.paidMonths || '–'}</Text></View>
                      <View style={[s.cell, s.numCell, { width: 45 }]}><Text style={[s.cellText, s.tenureText, r.remMonths > 0 && r.remMonths <= 3 && { color: COLORS.danger, fontWeight: '700' }]}>{r.remMonths || '–'}</Text></View>
                      <Cell val={r.normLoan} />
                      <Cell val={r.normInt} />
                      <Cell val={r.specLoan} />
                      <Cell val={r.specInt} />
                      <Cell val={r.fine} style={r.fine > 0 ? { color: COLORS.danger } : undefined} />
                      <Cell val={r.extra} style={r.extra > 0 ? { color: COLORS.success } : undefined} />
                      {otherColNames.map(n => {
                        const item = r.otherItems.find(x => x.name === n);
                        return <Cell key={n} val={item?.amount || 0} />;
                      })}
                      {otherColNames.length === 0 && <Cell val={r.other} />}
                      <View style={[s.cell, s.numCell, { width: 80 }]}><Text style={[s.cellText, s.totalCellText]}>{fmt(r.total)}</Text></View>
                      <Cell val={r.outNormal} style={r.outNormal > 0 ? { color: COLORS.warning } : undefined} />
                      <Cell val={r.outSpecial} style={r.outSpecial > 0 ? { color: COLORS.warning } : undefined} />
                    </View>
                  ))}

                  {/* Totals row */}
                  <View style={[s.tableRow, s.totalsRow]}>
                    <View style={[s.cell, s.numCell]}><Text style={s.totalsText}>{fmt(totals.share)}</Text></View>
                    <View style={[s.cell, s.numCell, { width: 45 }]} />
                    <View style={[s.cell, s.numCell, { width: 45 }]} />
                    <View style={[s.cell, s.numCell]}><Text style={s.totalsText}>{fmt(totals.normLoan)}</Text></View>
                    <View style={[s.cell, s.numCell]}><Text style={s.totalsText}>{fmt(totals.normInt)}</Text></View>
                    <View style={[s.cell, s.numCell]}><Text style={s.totalsText}>{fmt(totals.specLoan)}</Text></View>
                    <View style={[s.cell, s.numCell]}><Text style={s.totalsText}>{fmt(totals.specInt)}</Text></View>
                    <View style={[s.cell, s.numCell]}><Text style={s.totalsText}>{fmt(totals.fine)}</Text></View>
                    <View style={[s.cell, s.numCell]}><Text style={s.totalsText}>{fmt(totals.extra)}</Text></View>
                    {otherColNames.map(n => (
                      <View key={n} style={[s.cell, s.numCell, { width: 70 }]}><Text style={s.totalsText}>{fmt(totals.otherCols[n] || 0)}</Text></View>
                    ))}
                    {otherColNames.length === 0 && <View style={[s.cell, s.numCell]}><Text style={s.totalsText}>{fmt(totals.other)}</Text></View>}
                    <View style={[s.cell, s.numCell, { width: 80 }]}><Text style={[s.totalsText, { color: COLORS.primary }]}>₹{totals.total.toLocaleString('en-IN')}</Text></View>
                    <View style={[s.cell, s.numCell]}><Text style={[s.totalsText, { color: COLORS.warning }]}>{fmt(totals.outNormal)}</Text></View>
                    <View style={[s.cell, s.numCell]}><Text style={[s.totalsText, { color: COLORS.warning }]}>{fmt(totals.outSpecial)}</Text></View>
                  </View>
                </View>
              </ScrollView>
            </View>
          </ScrollView>
        </View>

        {/* ── Legend ───────────────────────────────── */}
        <View style={s.legendRow}>
          <View style={s.legendItem}><View style={[s.legendDot, { backgroundColor: '#ebf5ff' }]} /><Text style={s.legendText}>Has active loan</Text></View>
          <View style={s.legendItem}><Text style={[s.legendText, { color: COLORS.danger }]}>●</Text><Text style={s.legendText}> Fine/≤3 mo left</Text></View>
          <View style={s.legendItem}><Text style={[s.legendText, { color: COLORS.success }]}>●</Text><Text style={s.legendText}> Extra payment</Text></View>
        </View>

      </ScrollView>
    </View>
  );
}

const COL_W = 65;

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  topBar: { backgroundColor: COLORS.card, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  scroll: { padding: 16, paddingBottom: 40 },

  // Summary
  summaryRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  summaryCard: { flex: 1, borderRadius: 12, padding: 10, alignItems: 'center' },
  summaryVal: { fontSize: 16, fontWeight: '800' },
  summaryLabel: { fontSize: 10, color: COLORS.textLight, fontWeight: '600', marginTop: 2 },

  // Search
  searchRow: { flexDirection: 'row', gap: 8, marginBottom: 10, alignItems: 'center' },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, paddingRight: 4, height: 40 },
  searchInput: { flex: 1, fontSize: 13, color: COLORS.text, paddingVertical: 0 },
  actionBtn: { borderRadius: 10, height: 40, justifyContent: 'center', paddingHorizontal: 4 },
  actionLabel: { fontSize: 11, marginHorizontal: 4 },
  filterInfo: { fontSize: 11, color: COLORS.secondary, marginBottom: 8 },

  // Table
  tableCard: { backgroundColor: COLORS.card, borderRadius: 14, overflow: 'hidden', elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8, marginBottom: 12 },
  tableWrap: { flexDirection: 'row' },

  // Frozen ID + Name columns
  frozenCol: { width: ID_W + NAME_W, borderRightWidth: 2, borderRightColor: COLORS.border, zIndex: 1 },
  frozenHeadRow: { flexDirection: 'row', backgroundColor: COLORS.primary, height: 36 },
  frozenHeadId: { width: ID_W, height: 36, justifyContent: 'center', alignItems: 'center', borderRightWidth: 1, borderRightColor: 'rgba(255,255,255,0.2)' },
  frozenHeadName: { width: NAME_W, height: 36, justifyContent: 'center', paddingHorizontal: 8 },
  frozenDataRow: { flexDirection: 'row', height: 36, borderBottomWidth: 1, borderBottomColor: COLORS.border + '60' },
  frozenIdCell: { width: ID_W, height: 36, justifyContent: 'center', alignItems: 'center', borderRightWidth: 1, borderRightColor: COLORS.border + '40' },
  frozenNameCell: { width: NAME_W, height: 36, justifyContent: 'center', paddingHorizontal: 8 },
  idText: { fontSize: 10, color: COLORS.textLight, fontWeight: '600' },

  tableRow: { flexDirection: 'row', height: 36, borderBottomWidth: 1, borderBottomColor: COLORS.border + '60' },
  headerRow: { backgroundColor: COLORS.primary },
  rowEven: { backgroundColor: '#fff' },
  rowOdd: { backgroundColor: '#fafbfc' },
  rowLoan: { backgroundColor: '#ebf5ff' },
  totalsRow: { backgroundColor: COLORS.primary + '12', borderBottomWidth: 0 },

  // Cells
  cell: { width: COL_W, paddingHorizontal: 4, height: 36, justifyContent: 'center' },
  numCell: { alignItems: 'flex-end' },
  headCell: { width: COL_W, paddingHorizontal: 4, height: 36, justifyContent: 'center', alignItems: 'flex-end' },
  headText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  cellText: { fontSize: 11, color: COLORS.text },
  zeroText: { color: COLORS.border },
  nameText: { fontSize: 13, color: COLORS.text, fontWeight: '700' },
  tenureText: { fontSize: 11, color: COLORS.textLight },
  totalCellText: { fontWeight: '800', color: COLORS.text, fontSize: 11 },
  totalsText: { fontSize: 11, fontWeight: '800', color: COLORS.text },

  // Legend
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingTop: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDot: { width: 12, height: 12, borderRadius: 3, borderWidth: 1, borderColor: COLORS.border },
  legendText: { fontSize: 10, color: COLORS.textLight },
});
