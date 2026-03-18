import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View, StyleSheet, ScrollView, RefreshControl, Animated, Easing,
  Dimensions, TouchableOpacity,
} from 'react-native';
import { Text } from 'react-native-paper';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '../../../src/providers/AuthProvider';
import { useSociety } from '../../../src/providers/SocietyProvider';
import { useSyncContext } from '../../../src/providers/SyncProvider';
import { supabase } from '../../../src/lib/supabase';
import { COLORS } from '../../../src/lib/constants';
import type { Expense } from '../../../src/types';

const { width: SCREEN_W } = Dimensions.get('window');
const CARD_GAP = 12;
const HALF_W = (SCREEN_W - 32 - CARD_GAP) / 2;
const BAR_CHART_H = 140;
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const CATEGORY_COLORS: Record<string, string> = {
  Decoration: '#e74c3c', Food: '#e67e22', Pooja: '#f1c40f', Maintenance: '#2ecc71',
  Utilities: '#3498db', Repairs: '#9b59b6', Cleaning: '#1abc9c', Security: '#34495e',
  Garden: '#27ae60', Staff: '#2980b9', Miscellaneous: '#7f8c8d', Other: '#95a5a6',
};

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good Morning';
  if (h < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function fmtMonth(yr: number, mo: number): string {
  return `${MONTH_NAMES[mo - 1]} ${yr}`;
}

function getLast6Months(): { year: number; month: number }[] {
  const now = new Date();
  const result: { year: number; month: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    result.push({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }
  return result;
}

// ─── Animated Bar ────────────────────────────────────────────────────
function AnimBar({ height, color, delay }: { height: number; color: string; delay: number }) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, { toValue: height, duration: 600, delay, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [height]);
  return <Animated.View style={{ width: 32, borderRadius: 6, backgroundColor: color, height: anim }} />;
}

// ─── Main Dashboard ──────────────────────────────────────────────────
interface DashData {
  members: { id: string; name: string; share_amount: number; is_committee_member: boolean }[];
  activeLoans: { member_id: string; loan_type: string; loan_amount: number; loan_start_month: string; modified_total_tenure: number }[];
  monthlyData: { member_id: string; share_amount: number; normal_loan_payment: number; normal_loan_interest: number; special_loan_payment: number; special_loan_interest: number; fine_amount: number; extra_payments: number; other_payments: number; total_amount: number; outstanding_normal_balance: number; outstanding_special_balance: number }[];
  trendData: { year: number; month: number; total_amount: number }[];
  expensesTotal: number;
  recentExpenses: Expense[];
  expensesByCategory: { category: string; total: number }[];
}

const EMPTY: DashData = {
  members: [], activeLoans: [], monthlyData: [], trendData: [],
  expensesTotal: 0, recentExpenses: [], expensesByCategory: [],
};

export default function DashboardScreen() {
  const { profile } = useAuth();
  const { currentSociety, memberships, isAdmin } = useSociety();
  const { isOnline, isSyncing } = useSyncContext();
  const [data, setData] = useState<DashData>(EMPTY);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);

  // Section animations (6 sections)
  const anims = useRef(Array.from({ length: 6 }, () => new Animated.Value(0))).current;
  const transY = useRef(Array.from({ length: 6 }, () => new Animated.Value(30))).current;

  function playEntrance() {
    anims.forEach(a => a.setValue(0));
    transY.forEach(a => a.setValue(30));
    Animated.stagger(80, anims.map((a, i) =>
      Animated.parallel([
        Animated.timing(a, { toValue: 1, duration: 400, useNativeDriver: true }),
        Animated.timing(transY[i], { toValue: 0, duration: 400, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ])
    )).start();
  }

  useFocusEffect(useCallback(() => {
    if (currentSociety) { loadData(); playEntrance(); }
  }, [currentSociety]));

  async function loadData() {
    if (!currentSociety) return;
    const sid = currentSociety.id;
    const now = new Date();
    const yr = now.getFullYear(), mo = now.getMonth() + 1;
    const months6 = getLast6Months();
    const sixMonthsAgo = months6[0];

    try {
      // Fetch members, loans, current month data, expenses in parallel
      const [
        { data: membersRaw },
        { data: loansRaw },
        { data: mdRaw },
        { data: expCurr },
        { data: expRecent },
        { data: expCat },
      ] = await Promise.all([
        supabase.from('members').select('id, name, share_amount, is_committee_member').eq('society_id', sid),
        supabase.from('loan_details').select('member_id, loan_type, loan_amount, loan_start_month, modified_total_tenure').eq('society_id', sid).eq('flag', 'Y').is('effective_to', null).lte('loan_start_month', `${yr}-${String(mo).padStart(2, '0')}`),
        supabase.from('monthly_data').select('member_id, share_amount, normal_loan_payment, normal_loan_interest, special_loan_payment, special_loan_interest, fine_amount, extra_payments, other_payments, total_amount, outstanding_normal_balance, outstanding_special_balance').eq('society_id', sid).eq('year', yr).eq('month', mo).eq('flag', 'Y').is('effective_to', null),
        supabase.from('expenses').select('amount').eq('society_id', sid).gte('date', `${yr}-${String(mo).padStart(2, '0')}-01`).lte('date', `${yr}-${String(mo).padStart(2, '0')}-31`),
        supabase.from('expenses').select('*').eq('society_id', sid).order('date', { ascending: false }).limit(5),
        supabase.from('expenses').select('category, amount').eq('society_id', sid).gte('date', `${sixMonthsAgo.year}-${String(sixMonthsAgo.month).padStart(2, '0')}-01`),
      ]);

      // Build member share_amount map
      const memberShareMap = new Map<string, number>();
      for (const m of (membersRaw || [])) memberShareMap.set(m.id, Number(m.share_amount) || 0);
      const totalShareFallback = (membersRaw || []).reduce((s: number, m: any) => s + (Number(m.share_amount) || 0), 0);

      // Fetch trend: 6 individual per-month queries (avoids row limit issues)
      const trendResults = await Promise.all(
        months6.map(m =>
          supabase.from('monthly_data')
            .select('member_id, total_amount')
            .eq('society_id', sid).eq('year', m.year).eq('month', m.month)
            .eq('flag', 'Y').is('effective_to', null)
        )
      );

      const trendData = months6.map((m, idx) => {
        const rows = trendResults[idx].data || [];
        const billedMap = new Map<string, number>();
        for (const r of rows) {
          billedMap.set(r.member_id, (billedMap.get(r.member_id) || 0) + Number(r.total_amount));
        }
        let total = 0;
        for (const [mid, share] of memberShareMap) {
          total += billedMap.has(mid) ? billedMap.get(mid)! : share;
        }
        return { year: m.year, month: m.month, total_amount: total };
      });

      // Expenses total
      const expensesTotal = (expCurr || []).reduce((s, e) => s + Number(e.amount), 0);

      // Expense categories
      const catMap = new Map<string, number>();
      for (const e of (expCat || [])) {
        const cat = e.category || 'Miscellaneous';
        catMap.set(cat, (catMap.get(cat) || 0) + Number(e.amount));
      }
      const sorted = [...catMap.entries()].sort((a, b) => b[1] - a[1]);
      let expensesByCategory: { category: string; total: number }[] = [];
      if (sorted.length <= 5) {
        expensesByCategory = sorted.map(([category, total]) => ({ category, total }));
      } else {
        expensesByCategory = sorted.slice(0, 5).map(([category, total]) => ({ category, total }));
        const otherTotal = sorted.slice(5).reduce((s, [, t]) => s + t, 0);
        if (otherTotal > 0) expensesByCategory.push({ category: 'Other', total: otherTotal });
      }

      setData({
        members: membersRaw || [],
        activeLoans: loansRaw || [],
        monthlyData: mdRaw || [],
        trendData,
        expensesTotal,
        recentExpenses: (expRecent || []) as Expense[],
        expensesByCategory,
      });
    } catch (err) {
      console.error('Dashboard load error:', err);
    } finally {
      setLoading(false);
    }
  }

  async function onRefresh() {
    setRefreshing(true);
    await loadData();
    playEntrance();
    setRefreshing(false);
  }

  // ─── Derived Values ──────────────────────────────────────────────
  const now = new Date();
  const yr = now.getFullYear(), mo = now.getMonth() + 1;

  // Build per-member breakdown from current month data
  interface MdBreakdown { share: number; loan: number; interest: number; fine: number; extra: number; other: number; total: number; }
  const mdDetailMap = new Map<string, MdBreakdown>();
  const mdMap = new Map<string, number>();
  for (const r of data.monthlyData) {
    const loan = Number(r.normal_loan_payment || 0) + Number(r.special_loan_payment || 0);
    const interest = Number(r.normal_loan_interest || 0) + Number(r.special_loan_interest || 0);
    mdDetailMap.set(r.member_id, {
      share: Number(r.share_amount || 0), loan, interest,
      fine: Number(r.fine_amount || 0), extra: Number(r.extra_payments || 0),
      other: Number(r.other_payments || 0), total: Number(r.total_amount || 0),
    });
    mdMap.set(r.member_id, (mdMap.get(r.member_id) || 0) + Number(r.total_amount));
  }

  let expected = 0;
  for (const m of data.members) {
    expected += mdMap.has(m.id) ? mdMap.get(m.id)! : Number(m.share_amount);
  }
  const outstanding = data.monthlyData.reduce((s, d) => s + Number(d.outstanding_normal_balance || 0) + Number(d.outstanding_special_balance || 0), 0);
  const normalLoans = data.activeLoans.filter(l => l.loan_type === 'normal').length;
  const specialLoans = data.activeLoans.filter(l => l.loan_type === 'special').length;
  const committeeCount = data.members.filter(m => m.is_committee_member).length;
  const loanRate = data.members.length > 0 ? data.activeLoans.length / data.members.length : 0;

  const trendMax = Math.max(...data.trendData.map(t => t.total_amount), 1);

  // Top 5 contributors with category breakdown
  const top5 = data.members
    .map(m => {
      const d = mdDetailMap.get(m.id);
      const shareAmt = Number(m.share_amount || 0);
      return {
        id: m.id, name: m.name,
        amount: d ? d.total : shareAmt,
        share: d ? d.share : shareAmt,
        loan: d?.loan || 0, interest: d?.interest || 0,
        fine: d?.fine || 0, extra: d?.extra || 0, other: d?.other || 0,
      };
    })
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);
  const top5Max = top5.length > 0 ? top5[0].amount : 0;

  // Top 5 loan takers — active loans sorted by amount, with member name + timeline
  const topLoans = data.activeLoans
    .map(l => {
      const [lsY, lsM] = l.loan_start_month.split('-').map(Number);
      const endTotal = lsM + l.modified_total_tenure - 1;
      const endM = ((endTotal - 1) % 12) + 1;
      const endY = lsY + Math.floor((endTotal - 1) / 12);
      const nowAbs = yr * 12 + mo;
      const startAbs = lsY * 12 + lsM;
      const endAbs = startAbs + l.modified_total_tenure - 1;
      const elapsed = Math.max(0, Math.min(nowAbs - startAbs + 1, l.modified_total_tenure));
      const pct = l.modified_total_tenure > 0 ? elapsed / l.modified_total_tenure : 0;
      const memberName = data.members.find(m => m.id === l.member_id)?.name || 'Unknown';
      return {
        name: memberName,
        amount: Number(l.loan_amount),
        type: l.loan_type,
        startLabel: `${MONTH_NAMES[lsM - 1]} ${lsY}`,
        endLabel: `${MONTH_NAMES[endM - 1]} ${endY}`,
        tenure: l.modified_total_tenure,
        elapsed,
        pct: Math.min(pct, 1),
        isActive: nowAbs >= startAbs && nowAbs <= endAbs,
      };
    })
    .filter(l => l.isActive)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);
  const topLoanMax = topLoans.length > 0 ? topLoans[0].amount : 0;

  const fmt = (n: number) => `₹${n.toLocaleString('en-IN')}`;
  const fmtK = (n: number) => n >= 100000 ? `₹${(n / 100000).toFixed(1)}L` : n >= 1000 ? `₹${(n / 1000).toFixed(1)}K` : `₹${n}`;
  const pct = (n: number) => `${Math.round(n * 100)}%`;

  function section(i: number, children: React.ReactNode) {
    return (
      <Animated.View style={{ opacity: anims[i], transform: [{ translateY: transY[i] }] }}>
        {children}
      </Animated.View>
    );
  }

  const expCatTotal = data.expensesByCategory.reduce((s, c) => s + c.total, 0);

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      showsVerticalScrollIndicator={false}>

      {/* ── 1. Hero Header ─────────────────────────────── */}
      {section(0,
        <View style={s.hero}>
          {/* Top row: avatar + greeting + online dot */}
          <View style={s.heroTop}>
            <View style={s.avatar}>
              <Text style={s.avatarText}>
                {(profile?.full_name || 'U').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
              </Text>
            </View>
            <View style={s.heroGreetWrap}>
              <Text style={s.greeting}>{getGreeting()}</Text>
              <Text style={s.heroName}>{profile?.full_name?.split(' ')[0] || 'User'}</Text>
            </View>
            <View style={s.heroStatusDot}>
              <View style={[s.statusDot, { backgroundColor: isOnline ? '#4ade80' : COLORS.warning }]} />
              <Text style={s.statusText}>{isSyncing ? 'Syncing' : isOnline ? 'Online' : 'Offline'}</Text>
            </View>
          </View>

          {/* Society name */}
          <Text style={s.heroSociety}>{currentSociety?.name || 'Society'}</Text>

          {/* Bottom strip: pills */}
          <View style={s.heroPills}>
            <View style={s.heroPill}>
              <Text style={s.heroPillText}>📅  {fmtMonth(yr, mo)}</Text>
            </View>
            <View style={[s.heroPill, isAdmin ? { backgroundColor: 'rgba(74,222,128,0.2)' } : {}]}>
              <Text style={s.heroPillText}>{isAdmin ? '🛡  Admin' : '👤  Member'}</Text>
            </View>
            {memberships.length > 1 && (
              <TouchableOpacity
                style={[s.heroPill, { backgroundColor: 'rgba(255,255,255,0.25)' }]}
                onPress={() => router.push('/(main)/(more)/society-select')}>
                <Text style={[s.heroPillText, { fontWeight: '700' }]}>⇄  Switch</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {/* ── 2. Insights Strip ─────────────────────────── */}
      {section(1,
        <View style={s.insightsCard}>
          {/* Members */}
          <View style={s.insightCol}>
            <View style={[s.insightDot, { backgroundColor: COLORS.secondary }]} />
            <Text style={[s.insightVal, { color: COLORS.secondary }]}>{data.members.length}</Text>
            <Text style={s.insightLabel}>Members</Text>
            {committeeCount > 0 && (
              <Text style={[s.insightSub, { color: COLORS.secondary }]}>{committeeCount} committee</Text>
            )}
          </View>
          {/* Divider */}
          <View style={s.insightDivider} />
          {/* Loans */}
          <View style={s.insightCol}>
            <View style={[s.insightDot, { backgroundColor: COLORS.warning }]} />
            <Text style={[s.insightVal, { color: COLORS.warning }]}>{data.activeLoans.length}</Text>
            <Text style={s.insightLabel}>Active Loans</Text>
            <Text style={[s.insightSub, { color: '#b27d00' }]}>N:{normalLoans}  S:{specialLoans}</Text>
          </View>
          {/* Divider */}
          <View style={s.insightDivider} />
          {/* Loan Rate */}
          <View style={s.insightCol}>
            <View style={[s.insightDot, { backgroundColor: COLORS.success }]} />
            <Text style={[s.insightVal, { color: COLORS.success }]}>{pct(loanRate)}</Text>
            <Text style={s.insightLabel}>Loan Rate</Text>
            <View style={s.miniBar}>
              <Animated.View style={[s.miniBarFill, { flex: loanRate || 0.01, backgroundColor: COLORS.success }]} />
              <View style={{ flex: 1 - (loanRate || 0.01) }} />
            </View>
          </View>
        </View>
      )}

      {/* ── 3. Financial Summary ──────────────────────── */}
      {section(2,
        <View>
          <Text style={s.sectionTitle}>Financial Summary — {MONTH_NAMES[mo - 1]} {yr}</Text>
          <View style={s.finRow}>
            <View style={[s.finCard, { backgroundColor: '#eaf4fd' }]}>
              <Text style={[s.finVal, { color: COLORS.secondary }]}>{fmt(expected)}</Text>
              <Text style={s.finLabel}>Collection</Text>
              <Text style={s.finSub}>this month</Text>
            </View>
            <View style={[s.finCard, { backgroundColor: '#fff8e6' }]}>
              <Text style={[s.finVal, { color: COLORS.warning }]}>{fmtK(outstanding)}</Text>
              <Text style={s.finLabel}>Outstanding</Text>
              <Text style={s.finSub}>across {data.activeLoans.length} loans</Text>
            </View>
          </View>
        </View>
      )}

      {/* ── 3b. Top 5 Contributors ────────────────────── */}
      {section(2,
        <View style={s.chartCard}>
          <Text style={s.cardTitle}>Top Contributors — {MONTH_NAMES[mo - 1]} {yr}</Text>
          {/* Legend */}
          <View style={s.top5Legend}>
            <View style={s.top5LegendItem}><View style={[s.top5LegendDot, { backgroundColor: '#3498db' }]} /><Text style={s.top5LegendText}>Share</Text></View>
            <View style={s.top5LegendItem}><View style={[s.top5LegendDot, { backgroundColor: '#2ecc71' }]} /><Text style={s.top5LegendText}>Loan</Text></View>
            <View style={s.top5LegendItem}><View style={[s.top5LegendDot, { backgroundColor: '#9b59b6' }]} /><Text style={s.top5LegendText}>Interest</Text></View>
            <View style={s.top5LegendItem}><View style={[s.top5LegendDot, { backgroundColor: '#e74c3c' }]} /><Text style={s.top5LegendText}>Fine</Text></View>
            <View style={s.top5LegendItem}><View style={[s.top5LegendDot, { backgroundColor: '#f39c12' }]} /><Text style={s.top5LegendText}>Extra</Text></View>
            <View style={s.top5LegendItem}><View style={[s.top5LegendDot, { backgroundColor: '#95a5a6' }]} /><Text style={s.top5LegendText}>Other</Text></View>
          </View>
          {top5.map((t5, i) => {
            const segs = [
              { val: t5.share, color: '#3498db' },
              { val: t5.loan, color: '#2ecc71' },
              { val: t5.interest, color: '#9b59b6' },
              { val: t5.fine, color: '#e74c3c' },
              { val: t5.extra, color: '#f39c12' },
              { val: t5.other, color: '#95a5a6' },
            ].filter(sg => sg.val > 0);
            const total = t5.amount || 1;
            return (
              <View key={t5.id} style={s.top5Row}>
                <View style={[s.top5Rank, { backgroundColor: i === 0 ? '#f1c40f' : i === 1 ? '#bdc3c7' : i === 2 ? '#e67e22' : COLORS.background }]}>
                  <Text style={[s.top5RankText, i < 3 && { color: '#fff' }]}>{i + 1}</Text>
                </View>
                <View style={s.top5Info}>
                  <View style={s.top5NameRow}>
                    <Text style={s.top5Name} numberOfLines={1}>{t5.name}</Text>
                    <Text style={s.top5Amt}>{fmt(t5.amount)}</Text>
                  </View>
                  {/* Stacked bar with category segments */}
                  <View style={s.top5BarBg}>
                    {segs.map((sg, si) => (
                      <View key={si} style={{
                        flex: sg.val / total,
                        height: 10,
                        backgroundColor: sg.color,
                        borderTopLeftRadius: si === 0 ? 5 : 0,
                        borderBottomLeftRadius: si === 0 ? 5 : 0,
                        borderTopRightRadius: si === segs.length - 1 ? 5 : 0,
                        borderBottomRightRadius: si === segs.length - 1 ? 5 : 0,
                      }} />
                    ))}
                    {top5Max > 0 && t5.amount < top5Max && (
                      <View style={{ flex: (top5Max - t5.amount) / top5Max }} />
                    )}
                  </View>
                  {/* Amount labels aligned below bar segments with arrow spikes */}
                  <View style={s.top5Labels}>
                    {segs.map((sg, si) => (
                      <View key={si} style={{ flex: sg.val / total, alignItems: 'center' }}>
                        <View style={[s.top5Arrow, { borderBottomColor: sg.color }]} />
                        <Text style={[s.top5LabelText, { color: sg.color }]}>{sg.val.toLocaleString('en-IN')}</Text>
                      </View>
                    ))}
                    {top5Max > 0 && t5.amount < top5Max && (
                      <View style={{ flex: (top5Max - t5.amount) / top5Max }} />
                    )}
                  </View>
                </View>
              </View>
            );
          })}
          {top5.length === 0 && <Text style={s.finSub}>No billing data this month</Text>}
        </View>
      )}

      {/* ── 3c. Top Loan Takers ─────────────────────── */}
      {topLoans.length > 0 && section(2,
        <View style={s.chartCard}>
          <Text style={s.cardTitle}>Highest Active Loans</Text>
          {topLoans.map((tl, i) => {
            const typeColor = tl.type === 'normal' ? '#8e44ad' : '#e67e22';
            return (
              <View key={i} style={s.loanTakerRow}>
                <View style={s.loanTakerLeft}>
                  <View style={s.loanTakerNameRow}>
                    <View style={[s.loanTakerDot, { backgroundColor: typeColor }]} />
                    <Text style={s.loanTakerName} numberOfLines={1}>{tl.name}</Text>
                    <View style={[s.loanTakerTypeBadge, { backgroundColor: typeColor + '15' }]}>
                      <Text style={[s.loanTakerTypeText, { color: typeColor }]}>{tl.type === 'normal' ? 'N' : 'S'}</Text>
                    </View>
                  </View>
                  <Text style={[s.loanTakerAmt, { color: typeColor }]}>₹{tl.amount.toLocaleString('en-IN')}</Text>
                </View>
                <View style={s.loanTakerRight}>
                  {/* Mini progress bar */}
                  <View style={s.loanTakerBar}>
                    <View style={[s.loanTakerBarFill, { flex: tl.pct, backgroundColor: typeColor }]} />
                    <View style={{ flex: Math.max(1 - tl.pct, 0) }} />
                  </View>
                  <View style={s.loanTakerDates}>
                    <Text style={s.loanTakerDateText}>{tl.startLabel}</Text>
                    <Text style={[s.loanTakerDateText, { fontWeight: '700' }]}>{tl.endLabel}</Text>
                  </View>
                  <Text style={s.loanTakerPct}>{Math.round(tl.pct * 100)}% · {tl.elapsed}/{tl.tenure} mo</Text>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {/* ── 4. Monthly Trend (6 bars) ─────────────────── */}
      {section(3,
        <View style={s.chartCard}>
          <Text style={s.cardTitle}>Monthly Totals — Last 6 Months</Text>
          <View style={s.barChart}>
            {data.trendData.map((t, i) => {
              const h = (t.total_amount / trendMax) * BAR_CHART_H;
              const isCurrent = t.year === yr && t.month === mo;
              return (
                <View key={`${t.year}-${t.month}`} style={s.barCol}>
                  <Text style={[s.barAmt, isCurrent && { color: COLORS.primary, fontWeight: '700' }]}>{fmtK(t.total_amount)}</Text>
                  <AnimBar height={Math.max(h, 4)} color={isCurrent ? COLORS.primary : 'rgba(52,152,219,0.35)'} delay={i * 80} />
                  {isCurrent ? (
                    <View style={s.barLabelCurrent}>
                      <Text style={s.barLabelCurrentText}>{MONTH_NAMES[t.month - 1]}</Text>
                    </View>
                  ) : (
                    <Text style={s.barLabel}>{MONTH_NAMES[t.month - 1]}</Text>
                  )}
                </View>
              );
            })}
          </View>
        </View>
      )}

      {/* ── 5. Expense Breakdown ──────────────────────── */}
      {expCatTotal > 0 && section(4,
        <View style={s.chartCard}>
          <Text style={s.cardTitle}>Expense Breakdown</Text>
          {/* Stacked bar */}
          <View style={s.stackedBar}>
            {data.expensesByCategory.map((c, i) => (
              <View key={c.category} style={{
                flex: c.total / expCatTotal,
                height: 20,
                backgroundColor: CATEGORY_COLORS[c.category] || CATEGORY_COLORS.Other,
                borderTopLeftRadius: i === 0 ? 10 : 0,
                borderBottomLeftRadius: i === 0 ? 10 : 0,
                borderTopRightRadius: i === data.expensesByCategory.length - 1 ? 10 : 0,
                borderBottomRightRadius: i === data.expensesByCategory.length - 1 ? 10 : 0,
              }} />
            ))}
          </View>
          {/* Legend */}
          <View style={s.legend}>
            {data.expensesByCategory.map(c => (
              <View key={c.category} style={s.legendItem}>
                <View style={[s.legendDot, { backgroundColor: CATEGORY_COLORS[c.category] || CATEGORY_COLORS.Other }]} />
                <Text style={s.legendText}>{c.category}</Text>
                <Text style={s.legendAmt}>{fmtK(c.total)}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* ── 6. Recent Activity ────────────────────────── */}
      {data.recentExpenses.length > 0 && section(5,
        <View style={s.chartCard}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <Text style={s.cardTitle}>Recent Expenses</Text>
            <TouchableOpacity onPress={() => router.push('/(main)/(expenses)')}>
              <Text style={{ color: COLORS.secondary, fontSize: 13, fontWeight: '600' }}>View All →</Text>
            </TouchableOpacity>
          </View>
          {data.recentExpenses.map((exp, i) => (
            <View key={exp.id} style={[s.activityRow, i < data.recentExpenses.length - 1 && { borderBottomWidth: 1, borderBottomColor: COLORS.border }]}>
              <View style={[s.catDot, { backgroundColor: CATEGORY_COLORS[exp.category] || CATEGORY_COLORS.Other }]} />
              <View style={{ flex: 1 }}>
                <Text style={s.actDesc} numberOfLines={1}>{exp.description || exp.category}</Text>
                <Text style={s.actDate}>{exp.date}</Text>
              </View>
              <Text style={s.actAmt}>{fmt(Number(exp.amount))}</Text>
            </View>
          ))}
        </View>
      )}

      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────
const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 32 },

  // Hero
  hero: { backgroundColor: COLORS.primary, borderRadius: 20, padding: 20, marginBottom: 20 },
  heroTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  avatarText: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 1 },
  heroGreetWrap: { flex: 1 },
  greeting: { color: 'rgba(255,255,255,0.7)', fontSize: 13, fontWeight: '500' },
  heroName: { color: '#fff', fontSize: 20, fontWeight: '800', marginTop: 1 },
  heroStatusDot: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  statusDot: { width: 7, height: 7, borderRadius: 4, marginRight: 5 },
  statusText: { color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: '600' },
  heroSociety: { color: '#fff', fontSize: 17, fontWeight: '700', marginBottom: 14 },
  heroPills: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  heroPill: { backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  heroPillText: { color: 'rgba(255,255,255,0.9)', fontSize: 12, fontWeight: '600' },

  // Sections
  sectionTitle: { fontSize: 16, fontWeight: '700', color: COLORS.text, marginBottom: 12 },

  // Financial
  finRow: { flexDirection: 'row', gap: CARD_GAP, marginBottom: 20 },
  finCard: { flex: 1, borderRadius: 14, padding: 14 },
  finVal: { fontSize: 22, fontWeight: '800' },
  finLabel: { fontSize: 13, color: COLORS.text, fontWeight: '600', marginTop: 4 },
  finSub: { fontSize: 11, color: COLORS.textLight, marginTop: 2 },

  // Chart card
  chartCard: { backgroundColor: COLORS.card, borderRadius: 16, padding: 16, marginBottom: 20, elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text, marginBottom: 12 },

  // Bar chart
  barChart: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: BAR_CHART_H + 40, paddingTop: 20 },
  barCol: { alignItems: 'center', flex: 1 },
  barAmt: { fontSize: 9, color: COLORS.textLight, marginBottom: 4 },
  barLabel: { fontSize: 11, color: COLORS.textLight, marginTop: 6 },
  barLabelCurrent: { backgroundColor: COLORS.primary, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, marginTop: 6 },
  barLabelCurrentText: { fontSize: 11, color: '#fff', fontWeight: '800' },

  // Stacked bar
  stackedBar: { flexDirection: 'row', height: 20, borderRadius: 10, overflow: 'hidden', marginBottom: 12 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', marginRight: 8, marginBottom: 4 },
  legendDot: { width: 10, height: 10, borderRadius: 5, marginRight: 4 },
  legendText: { fontSize: 11, color: COLORS.text, marginRight: 4 },
  legendAmt: { fontSize: 11, color: COLORS.textLight },

  // Insights
  insightsCard: { flexDirection: 'row', backgroundColor: COLORS.card, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 8, marginBottom: 20, elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8 },
  insightCol: { flex: 1, alignItems: 'center' },
  insightDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 6 },
  insightVal: { fontSize: 22, fontWeight: '800' },
  insightLabel: { fontSize: 10, color: COLORS.textLight, fontWeight: '600', marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.5 },
  insightSub: { fontSize: 10, fontWeight: '600', marginTop: 4 },
  insightDivider: { width: 1, backgroundColor: COLORS.border, marginVertical: 4 },
  miniBar: { flexDirection: 'row', height: 4, borderRadius: 2, backgroundColor: COLORS.border, marginTop: 6, width: '70%', overflow: 'hidden' },
  miniBarFill: { borderRadius: 2 },

  // Activity
  activityRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 },
  catDot: { width: 10, height: 10, borderRadius: 5 },
  actDesc: { fontSize: 14, color: COLORS.text },
  actDate: { fontSize: 11, color: COLORS.textLight, marginTop: 2 },
  actAmt: { fontSize: 14, fontWeight: '700', color: COLORS.text },

  // Top 5
  top5Legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: COLORS.border + '40' },
  top5LegendItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  top5LegendDot: { width: 8, height: 8, borderRadius: 4 },
  top5LegendText: { fontSize: 10, color: COLORS.textLight, fontWeight: '500' },
  top5Row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border + '30' },
  top5Rank: { width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  top5RankText: { fontSize: 12, fontWeight: '800', color: COLORS.textLight },
  top5Info: { flex: 1 },
  top5NameRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 },
  top5Name: { fontSize: 13, fontWeight: '700', color: COLORS.text, flex: 1, marginRight: 8 },
  top5BarBg: { flexDirection: 'row', height: 10, borderRadius: 5, backgroundColor: COLORS.border + '20', overflow: 'hidden' },
  top5Amt: { fontSize: 12, fontWeight: '800', color: COLORS.text },

  // Loan takers
  loanTakerRow: { flexDirection: 'row', paddingVertical: 10, gap: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border + '30' },
  loanTakerLeft: { width: '40%' },
  loanTakerNameRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 3 },
  loanTakerDot: { width: 6, height: 6, borderRadius: 3 },
  loanTakerName: { fontSize: 12, fontWeight: '700', color: COLORS.text, flex: 1 },
  loanTakerTypeBadge: { borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  loanTakerTypeText: { fontSize: 8, fontWeight: '800' },
  loanTakerAmt: { fontSize: 14, fontWeight: '800' },
  loanTakerRight: { flex: 1 },
  loanTakerBar: { flexDirection: 'row', height: 6, borderRadius: 3, backgroundColor: COLORS.border + '25', overflow: 'hidden', marginBottom: 4 },
  loanTakerBarFill: { borderRadius: 3 },
  loanTakerDates: { flexDirection: 'row', justifyContent: 'space-between' },
  loanTakerDateText: { fontSize: 9, color: COLORS.textLight },
  loanTakerPct: { fontSize: 9, fontWeight: '700', color: COLORS.textLight, marginTop: 2 },
  top5Labels: { flexDirection: 'row', marginTop: 0 },
  top5Arrow: { width: 0, height: 0, borderLeftWidth: 4, borderRightWidth: 4, borderBottomWidth: 4, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
  top5LabelText: { fontSize: 8, fontWeight: '800', marginTop: 1 },
});
