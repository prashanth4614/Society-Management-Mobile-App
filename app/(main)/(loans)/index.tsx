import React, { useState, useCallback, useMemo, useRef, memo } from 'react';
import { View, StyleSheet, FlatList, RefreshControl, TouchableOpacity, TextInput, LayoutChangeEvent } from 'react-native';
import { Text, FAB, IconButton } from 'react-native-paper';
import { router, useFocusEffect } from 'expo-router';
import { useSociety } from '../../../src/providers/SocietyProvider';
import { loanService } from '../../../src/services/loan.service';
import { loanCalculationService } from '../../../src/services/loan-calculation.service';
import { memberService } from '../../../src/services/member.service';
import { supabase } from '../../../src/lib/supabase';
import { COLORS } from '../../../src/lib/constants';
import type { LoanDetails, Member } from '../../../src/types';

interface LoanProgress {
  paidMonths: number;
  extraPayments: { year: number; month: number; amount: number; monthsSaved: number }[];
}

const LOAN_COLOR = { normal: '#8e44ad', special: '#e67e22' };
const STATUS_CFG = {
  active: { bg: '#2ecc71', text: '#fff', label: 'Active' },
  upcoming: { bg: '#f39c12', text: '#fff', label: 'Upcoming' },
  completed: { bg: COLORS.border, text: COLORS.textLight, label: 'Completed' },
};
const MONTH_SHORT = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

type Tab = 'all' | 'normal' | 'special';
type StatusFilter = 'all' | 'active' | 'upcoming' | 'completed';

function getLoanStatus(loan: LoanDetails): 'active' | 'upcoming' | 'completed' {
  const now = new Date();
  const nowAbs = now.getFullYear() * 12 + (now.getMonth() + 1);
  const [lsY, lsM] = loan.loan_start_month.split('-').map(Number);
  const startAbs = lsY * 12 + lsM;
  const endAbs = startAbs + loan.modified_total_tenure - 1;
  if (nowAbs < startAbs) return 'upcoming';
  if (nowAbs >= startAbs && nowAbs <= endAbs) return 'active';
  return 'completed';
}

const LoanProgressBar = memo(function LoanProgressBar({ paidMonths, modifiedT, actualT, tenureSaved, typeColor, endMonth, endYear }: {
  paidMonths: number; modifiedT: number; actualT: number; tenureSaved: number;
  typeColor: string; endMonth: number; endYear: number;
}) {
  const [barWidth, setBarWidth] = useState(0);
  const modEndPx = actualT > 0 ? (modifiedT / actualT) * barWidth : barWidth;
  const paidPx = actualT > 0 ? (Math.min(paidMonths, modifiedT) / actualT) * barWidth : 0;
  const progressPct = modifiedT > 0 ? Math.min(paidMonths / modifiedT, 1) : 0;

  return (
    <View style={s.progBarContainer} onLayout={(e: LayoutChangeEvent) => setBarWidth(e.nativeEvent.layout.width)}>
      {barWidth > 0 && (
        <>
          {/* Gray track */}
          <View style={[s.progBarTrack, { width: barWidth }]} />

          {tenureSaved > 0 ? (
            <>
              {/* Light tint up to modified end */}
              <View style={[s.progBarAbsolute, { width: modEndPx, backgroundColor: typeColor + '25', borderTopLeftRadius: 5, borderBottomLeftRadius: 5 }]} />
              {/* Solid fill up to paid */}
              <View style={[s.progBarAbsolute, { width: paidPx, backgroundColor: typeColor, borderTopLeftRadius: 5, borderBottomLeftRadius: 5 }]} />
            </>
          ) : (
            <View style={[s.progBarAbsolute, { width: progressPct * barWidth, backgroundColor: typeColor, borderRadius: 5 }]} />
          )}

          {/* Modified end spike — flip text left when near right edge */}
          {tenureSaved > 0 && (() => {
            const nearRight = modEndPx > barWidth * 0.7;
            return (
              <View style={[s.spikeBelowWrap, nearRight ? { right: barWidth - modEndPx, alignItems: 'flex-end' } : { left: modEndPx }]}>
                <View style={[s.spikeBelowLine, nearRight && { marginLeft: 0, alignSelf: 'flex-end' }]} />
                <View style={[s.spikeBelowArrow, nearRight ? { marginLeft: 0, marginRight: -3, alignSelf: 'flex-end' } : {}]} />
                <Text style={s.spikeBelowLabel}>{MONTH_SHORT[endMonth]} {endYear}</Text>
                <Text style={s.spikeBelowHint}>Ends here</Text>
              </View>
            );
          })()}
        </>
      )}
    </View>
  );
});

export default function LoansScreen() {
  const { currentSociety, isAdmin } = useSociety();
  const [loans, setLoans] = useState<LoanDetails[]>([]);
  const [members, setMembers] = useState<Map<string, Member>>(new Map());
  const [progressMap, setProgressMap] = useState<Map<string, LoanProgress>>(new Map());
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  async function loadData() {
    if (!currentSociety) return;
    const [ld, md] = await Promise.all([
      loanService.getLoans(currentSociety.id),
      memberService.getMembers(currentSociety.id),
    ]);
    setLoans(ld);
    setMembers(new Map(md.map(m => [m.id, m])));

    // Fetch progress for each loan: calculate paid months from current date, + extra payments
    const pMap = new Map<string, LoanProgress>();
    const nowDate = new Date();
    const nowAbs = nowDate.getFullYear() * 12 + (nowDate.getMonth() + 1);

    await Promise.all(ld.map(async (loan) => {
      // Use same calculation as loan detail page
      const currentPos = loanCalculationService.calculateMonthPositionInTenure(
        loan, nowDate.getFullYear(), nowDate.getMonth() + 1
      );
      // If currentPos is 0 (outside tenure), check if completed or upcoming
      let paidMonths: number;
      if (currentPos > 0) {
        paidMonths = currentPos;
      } else {
        const [lsY, lsM] = loan.loan_start_month.split('-').map(Number);
        const startAbs = lsY * 12 + lsM;
        paidMonths = nowAbs >= startAbs + loan.modified_total_tenure
          ? loan.modified_total_tenure  // completed
          : 0;                          // upcoming
      }

      // Fetch extra payments for this loan
      const { data: mdRows } = await supabase
        .from('monthly_data')
        .select('year, month, extra_payments, payment_type')
        .eq('loan_id', loan.id)
        .eq('flag', 'Y')
        .is('effective_to', null)
        .gt('extra_payments', 0)
        .order('year').order('month');

      const extras: LoanProgress['extraPayments'] = [];
      for (const r of (mdRows || [])) {
        const ext = Number(r.extra_payments || 0);
        if (ext > 0 && r.payment_type?.includes('Extra Loan Payment')) {
          const monthsSaved = loan.actual_total_tenure - loan.modified_total_tenure;
          extras.push({ year: r.year, month: r.month, amount: ext, monthsSaved: monthsSaved > 0 ? monthsSaved : 0 });
        }
      }
      pMap.set(loan.id, { paidMonths, extraPayments: extras });
    }));
    setProgressMap(pMap);
  }

  useFocusEffect(useCallback(() => { loadData(); }, [currentSociety]));

  async function onRefresh() { setRefreshing(true); await loadData(); setRefreshing(false); }

  // Filter by tab + status + search
  const filtered = useMemo(() => {
    let list = loans;
    if (tab !== 'all') list = list.filter(l => l.loan_type === tab);
    if (statusFilter !== 'all') list = list.filter(l => getLoanStatus(l) === statusFilter);
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      list = list.filter(l => {
        const m = members.get(l.member_id);
        return (m?.name.toLowerCase().includes(q)) || (m?.phone.includes(q)) || (l.guarantee_name?.toLowerCase().includes(q));
      });
    }
    return list;
  }, [loans, tab, statusFilter, search, members]);

  // Counts
  const normalCount = loans.filter(l => l.loan_type === 'normal').length;
  const specialCount = loans.filter(l => l.loan_type === 'special').length;
  const activeCount = loans.filter(l => getLoanStatus(l) === 'active').length;
  const upcomingCount = loans.filter(l => getLoanStatus(l) === 'upcoming').length;
  const completedCount = loans.filter(l => getLoanStatus(l) === 'completed').length;

  function renderLoan({ item }: { item: LoanDetails }) {
    const member = members.get(item.member_id);
    const timeline = loanCalculationService.getLoanTimelineInfo(item);
    const status = getLoanStatus(item);
    const sc = STATUS_CFG[status];
    const typeColor = LOAN_COLOR[item.loan_type] || LOAN_COLOR.normal;
    const amt = Number(item.loan_amount);
    const [sy, sm] = timeline.startDate.split('-').map(Number);
    const [ey, em] = timeline.endDate.split('-').map(Number);
    const prog = progressMap.get(item.id);
    const paidMonths = prog?.paidMonths || 0;
    const actualT = item.actual_total_tenure;
    const modifiedT = item.modified_total_tenure;
    const tenureSaved = actualT - modifiedT;
    const progressPct = modifiedT > 0 ? Math.min(paidMonths / modifiedT, 1) : 0;
    const extras = prog?.extraPayments || [];

    return (
      <TouchableOpacity style={s.card} activeOpacity={0.7} onPress={() => router.push(`/(main)/(loans)/${item.id}`)}>
        <View style={[s.cardAccent, { backgroundColor: typeColor }]} />
        <View style={s.cardBody}>
          {/* Top: name + status */}
          <View style={s.topRow}>
            <View style={{ flex: 1 }}>
              <Text style={s.memberName} numberOfLines={1}>{member?.name || 'Unknown'}</Text>
              <View style={s.typeRow}>
                <View style={[s.typeBadge, { backgroundColor: typeColor + '15' }]}>
                  <Text style={[s.typeText, { color: typeColor }]}>{item.loan_type.toUpperCase()}</Text>
                </View>
                {item.guarantee_name && (
                  <Text style={s.guaranteeText} numberOfLines={1}>Guarantor: {item.guarantee_name}</Text>
                )}
              </View>
            </View>
            <View style={[s.statusPill, { backgroundColor: sc.bg }]}>
              <Text style={[s.statusText, { color: sc.text }]}>{sc.label}</Text>
            </View>
          </View>

          {/* Stats */}
          <View style={s.statsRow}>
            <View style={s.stat}>
              <Text style={s.statValue}>₹{amt.toLocaleString('en-IN')}</Text>
              <Text style={s.statLabel}>Amount</Text>
            </View>
            <View style={s.statDivider} />
            <View style={s.stat}>
              <Text style={s.statValue}>{item.interest_rate}%</Text>
              <Text style={s.statLabel}>Interest</Text>
            </View>
            <View style={s.statDivider} />
            <View style={s.stat}>
              <Text style={s.statValue}>{paidMonths}<Text style={s.statUnit}>/{modifiedT}</Text></Text>
              <Text style={s.statLabel}>Paid</Text>
            </View>
            <View style={s.statDivider} />
            <View style={s.stat}>
              <Text style={s.statValue}>{modifiedT - paidMonths}</Text>
              <Text style={s.statLabel}>Remaining</Text>
            </View>
          </View>

          {/* Progress bar with spikes */}
          <View style={s.progWrap}>
            {/* Extra payment spikes ABOVE bar */}
            {extras.length > 0 && (
              <View style={s.spikesAbove}>
                {extras.map((ep, i) => {
                  const epAbs = ep.year * 12 + ep.month;
                  const startAbs = sy * 12 + sm;
                  const monthOffset = epAbs - startAbs;
                  const pct = actualT > 0 ? (monthOffset / actualT) * 100 : 0;
                  if (pct < 0 || pct > 100) return null;
                  // Alternate label position for close spikes
                  const isOdd = i % 2 === 1;
                  return (
                    <View key={i} style={[s.spikeAboveWrap, { left: `${pct}%` }]}>
                      <Text style={[s.spikeAboveAmt, isOdd && { marginBottom: 10 }]}>₹{(ep.amount / 1000).toFixed(0)}K</Text>
                      <Text style={s.spikeAboveDate}>{MONTH_SHORT[ep.month]} {String(ep.year).slice(2)}</Text>
                      <View style={s.spikeAboveArrow} />
                      <View style={s.spikeAboveLine} />
                    </View>
                  );
                })}
              </View>
            )}

            {/* Date labels: start + actual end */}
            <View style={s.progDates}>
              <Text style={s.progDateText}>{MONTH_SHORT[sm]} {sy}</Text>
              {(() => {
                const endTotal = sm + actualT - 1;
                const endM = ((endTotal - 1) % 12) + 1;
                const endY = sy + Math.floor((endTotal - 1) / 12);
                return <Text style={[s.progDateText, tenureSaved > 0 && { textDecorationLine: 'line-through', color: COLORS.danger + '80' }]}>{MONTH_SHORT[endM]} {endY}</Text>;
              })()}
            </View>

            {/* Bar + spikes in same container for pixel-perfect alignment */}
            <LoanProgressBar
              paidMonths={paidMonths}
              modifiedT={modifiedT}
              actualT={actualT}
              tenureSaved={tenureSaved}
              typeColor={typeColor}
              endMonth={em}
              endYear={ey}
            />

            {/* Bottom labels */}
            <View style={s.progLabels}>
              <Text style={[s.progPct, { color: typeColor }]}>{Math.round(progressPct * 100)}%</Text>
              {tenureSaved > 0 && (
                <View style={s.progSavedBadge}>
                  <Text style={s.progSavedText}>−{tenureSaved} mo saved</Text>
                </View>
              )}
              {actualT !== modifiedT && (
                <Text style={s.progActual}>was {actualT} mo</Text>
              )}
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <View style={s.container}>
      {/* Header: Search + Tabs */}
      <View style={s.header}>
        {/* Search */}
        <View style={s.searchRow}>
          <IconButton icon="magnify" size={18} iconColor={COLORS.textLight} style={{ margin: 0 }} />
          <TextInput
            style={s.searchInput}
            placeholder="Search by member name or phone..."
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

        {/* Tabs */}
        <View style={s.tabRow}>
          <TouchableOpacity style={[s.tab, tab === 'all' && s.tabActive]} onPress={() => setTab('all')}>
            <Text style={[s.tabText, tab === 'all' && s.tabTextActive]}>All ({loans.length})</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.tab, tab === 'normal' && s.tabActive, tab === 'normal' && { borderColor: LOAN_COLOR.normal }]} onPress={() => setTab('normal')}>
            <View style={[s.tabDot, { backgroundColor: LOAN_COLOR.normal }]} />
            <Text style={[s.tabText, tab === 'normal' && { color: LOAN_COLOR.normal, fontWeight: '800' }]}>Normal ({normalCount})</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.tab, tab === 'special' && s.tabActive, tab === 'special' && { borderColor: LOAN_COLOR.special }]} onPress={() => setTab('special')}>
            <View style={[s.tabDot, { backgroundColor: LOAN_COLOR.special }]} />
            <Text style={[s.tabText, tab === 'special' && { color: LOAN_COLOR.special, fontWeight: '800' }]}>Special ({specialCount})</Text>
          </TouchableOpacity>
        </View>

        {/* Status filters */}
        <View style={s.statusRow}>
          {([
            { key: 'all' as StatusFilter, label: 'All', count: loans.length, color: COLORS.primary },
            { key: 'active' as StatusFilter, label: 'Active', count: activeCount, color: '#2ecc71' },
            { key: 'upcoming' as StatusFilter, label: 'Upcoming', count: upcomingCount, color: '#f39c12' },
            { key: 'completed' as StatusFilter, label: 'Done', count: completedCount, color: COLORS.textLight },
          ]).map(sf => (
            <TouchableOpacity key={sf.key}
              style={[s.statusChip, statusFilter === sf.key && { backgroundColor: sf.color + '15', borderColor: sf.color }]}
              onPress={() => setStatusFilter(sf.key)}>
              <View style={[s.statusChipDot, { backgroundColor: sf.color }]} />
              <Text style={[s.statusChipText, statusFilter === sf.key && { color: sf.color, fontWeight: '800' }]}>{sf.label} ({sf.count})</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Info strip */}
      {filtered.length > 0 && (
        <View style={s.infoStrip}>
          <Text style={s.infoText}>{filtered.length} loan{filtered.length !== 1 ? 's' : ''}</Text>
        </View>
      )}

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={renderLoan}
        contentContainerStyle={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        initialNumToRender={6}
        maxToRenderPerBatch={4}
        windowSize={5}
        removeClippedSubviews
        ListEmptyComponent={
          <View style={s.empty}>
            <View style={s.emptyIconWrap}><Text style={s.emptyIcon}>🏦</Text></View>
            <Text style={s.emptyTitle}>{search ? 'No loans found' : 'No loans yet'}</Text>
            <Text style={s.emptySub}>{search ? 'Try a different search' : isAdmin ? 'Tap + to create the first loan' : ''}</Text>
          </View>
        }
      />
      {isAdmin && (
        <FAB icon="plus" style={s.fab} onPress={() => router.push('/(main)/(loans)/add')} color="#fff" />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },

  // Header
  header: { backgroundColor: COLORS.card, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  searchRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.background, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, paddingRight: 4, height: 38, marginBottom: 10 },
  searchInput: { flex: 1, fontSize: 13, color: COLORS.text, paddingVertical: 0 },

  // Tabs
  tabRow: { flexDirection: 'row', gap: 8 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.background },
  tabActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '08' },
  tabDot: { width: 7, height: 7, borderRadius: 4 },
  tabText: { fontSize: 12, fontWeight: '600', color: COLORS.textLight },
  tabTextActive: { color: COLORS.primary, fontWeight: '800' },
  statusRow: { flexDirection: 'row', gap: 6, marginTop: 8 },
  statusChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.background },
  statusChipDot: { width: 6, height: 6, borderRadius: 3 },
  statusChipText: { fontSize: 11, fontWeight: '600', color: COLORS.textLight },

  // Info strip
  infoStrip: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 6 },
  infoText: { fontSize: 11, color: COLORS.textLight, fontWeight: '600' },

  list: { paddingHorizontal: 16, paddingBottom: 80 },

  // Card
  card: {
    flexDirection: 'row', backgroundColor: COLORS.card, borderRadius: 14, marginBottom: 10,
    overflow: 'hidden',
    elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6,
  },
  cardAccent: { width: 4 },
  cardBody: { flex: 1, padding: 12 },

  // Top
  topRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  memberName: { fontSize: 15, fontWeight: '800', color: COLORS.text, letterSpacing: -0.2 },
  typeRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 6 },
  typeBadge: { borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2 },
  typeText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  guaranteeText: { fontSize: 10, color: COLORS.secondary, flex: 1 },

  // Status
  statusPill: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, marginLeft: 8 },
  statusText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.3 },

  // Stats
  statsRow: {
    flexDirection: 'row', backgroundColor: COLORS.background, borderRadius: 10,
    paddingVertical: 8, paddingHorizontal: 4, marginBottom: 8,
  },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  statUnit: { fontSize: 10, fontWeight: '500', color: COLORS.textLight },
  statLabel: { fontSize: 8, color: COLORS.textLight, marginTop: 1, textTransform: 'uppercase', letterSpacing: 0.3 },
  statDivider: { width: 1, backgroundColor: COLORS.border, marginVertical: 2 },

  // Progress bar
  progWrap: { marginTop: 2 },
  progDates: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 },
  progDateText: { fontSize: 9, fontWeight: '600', color: COLORS.textLight },
  progBarContainer: { position: 'relative', height: 10, marginBottom: 30 },
  progBarTrack: { position: 'absolute', top: 0, left: 0, right: 0, height: 10, borderRadius: 5, backgroundColor: COLORS.border + '30' },
  progBarAbsolute: { position: 'absolute', top: 0, left: 0, height: 10 },
  progBarFill: { borderTopLeftRadius: 5, borderBottomLeftRadius: 5 },
  progLabels: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  progPct: { fontSize: 10, fontWeight: '800' },
  progSavedBadge: { backgroundColor: COLORS.success + '12', borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1, borderWidth: 1, borderColor: COLORS.success + '25' },
  progSavedText: { fontSize: 8, fontWeight: '700', color: COLORS.success },
  progActual: { fontSize: 9, color: COLORS.textLight, fontStyle: 'italic', textDecorationLine: 'line-through' },

  // Extra payment spikes ABOVE bar (point down into bar)
  spikesAbove: { position: 'relative', height: 30, marginBottom: 2 },
  spikeAboveWrap: { position: 'absolute', bottom: 0, alignItems: 'center', transform: [{ translateX: -1 }] },
  spikeAboveLine: { width: 2, height: 6, backgroundColor: COLORS.warning },
  spikeAboveArrow: { width: 0, height: 0, borderLeftWidth: 3, borderRightWidth: 3, borderTopWidth: 4, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: COLORS.warning },
  spikeAboveDate: { fontSize: 7, fontWeight: '600', color: COLORS.warning },
  spikeAboveAmt: { fontSize: 8, fontWeight: '800', color: COLORS.warning },

  // Modified end spike BELOW bar (inside progBarContainer)
  spikeBelowWrap: { position: 'absolute', top: 10, alignItems: 'flex-start' },
  spikeBelowLine: { width: 2, height: 8, backgroundColor: COLORS.success, marginLeft: 0 },
  spikeBelowArrow: { width: 0, height: 0, borderLeftWidth: 4, borderRightWidth: 4, borderTopWidth: 5, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: COLORS.success, marginLeft: -3 },
  spikeBelowLabel: { fontSize: 8, fontWeight: '800', color: COLORS.success, marginTop: 1 },
  spikeBelowHint: { fontSize: 6, fontWeight: '600', color: COLORS.success + '80' },

  // Empty
  empty: { alignItems: 'center', paddingTop: 80 },
  emptyIconWrap: { width: 70, height: 70, borderRadius: 35, backgroundColor: COLORS.primary + '0A', justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  emptyIcon: { fontSize: 32 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: COLORS.text, marginBottom: 4 },
  emptySub: { fontSize: 12, color: COLORS.textLight },

  fab: { position: 'absolute', right: 20, bottom: 20, backgroundColor: COLORS.primary, borderRadius: 16 },
});
