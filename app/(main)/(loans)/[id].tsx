import React, { useEffect, useState, useMemo } from 'react';
import { View, StyleSheet, ScrollView, Alert, TouchableOpacity } from 'react-native';
import { Text, Divider, DataTable } from 'react-native-paper';
import { useLocalSearchParams, router } from 'expo-router';
import { useSociety } from '../../../src/providers/SocietyProvider';
import { loanService } from '../../../src/services/loan.service';
import { loanCalculationService } from '../../../src/services/loan-calculation.service';
import { memberService } from '../../../src/services/member.service';
import { supabase } from '../../../src/lib/supabase';
import { COLORS } from '../../../src/lib/constants';
import type { LoanDetails, Member } from '../../../src/types';

interface ActualMonthData {
  year: number; month: number;
  normal_loan_payment: number; normal_loan_interest: number;
  special_loan_payment: number; special_loan_interest: number;
  outstanding_normal_balance: number; outstanding_special_balance: number;
  extra_payments: number; payment_type: string;
}

const LOAN_COLORS = { normal: '#8e44ad', special: '#e67e22' };
const STATUS_CFG = {
  active: { bg: '#2ecc71', text: '#fff', label: 'Active' },
  upcoming: { bg: '#f39c12', text: '#fff', label: 'Upcoming' },
  completed: { bg: COLORS.border, text: COLORS.textLight, label: 'Completed' },
};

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
const MONTH_SHORT = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function LoanDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isAdmin } = useSociety();
  const [loan, setLoan] = useState<LoanDetails | null>(null);
  const [member, setMember] = useState<Member | null>(null);
  const [guarantor, setGuarantor] = useState<Member | null>(null);
  const [actualData, setActualData] = useState<ActualMonthData[]>([]);
  const [loading, setLoading] = useState(true);
  const [scheduleTab, setScheduleTab] = useState<'current' | 'original'>('current');

  useEffect(() => { loadData(); }, [id]);

  async function loadData() {
    if (!id) return;
    setLoading(true);
    const l = await loanService.getLoan(id);
    setLoan(l);
    if (l) {
      const [m, g, { data: md }] = await Promise.all([
        memberService.getMember(l.member_id),
        l.guarantee_member_id ? memberService.getMember(l.guarantee_member_id) : Promise.resolve(null),
        supabase.from('monthly_data')
          .select('year, month, normal_loan_payment, normal_loan_interest, special_loan_payment, special_loan_interest, outstanding_normal_balance, outstanding_special_balance, extra_payments, payment_type')
          .eq('loan_id', l.id).eq('flag', 'Y').is('effective_to', null)
          .order('year').order('month'),
      ]);
      setMember(m);
      if (g) setGuarantor(g);
      setActualData((md || []) as ActualMonthData[]);
    }
    setLoading(false);
  }

  async function handleDelete() {
    if (!loan) return;
    Alert.alert('Delete Loan', 'This will remove the loan and zero out its monthly data. Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await loanService.deleteLoan(loan.id); router.back(); }},
    ]);
  }

  type SchedRow = { year: number; month: number; payment: number; interest: number; outstanding: number; isCurrent: boolean; extraAmt: number; isFromDB: boolean };
  const now = new Date();

  // Build actual data lookup
  const actualMap = useMemo(() => {
    const m = new Map<string, ActualMonthData>();
    for (const d of actualData) m.set(`${d.year}-${d.month}`, d);
    return m;
  }, [actualData]);

  // Current schedule — actual DB data for past months, calculated for future
  const schedule = useMemo<SchedRow[]>(() => {
    if (!loan || loan.loan_type !== 'normal') return [];
    const rows: SchedRow[] = [];
    const [startY, startM] = loan.loan_start_month.split('-').map(Number);
    const isNormal = loan.loan_type === 'normal';
    for (let i = 0; i < loan.modified_total_tenure; i++) {
      const mt = startM + i;
      const y = startY + Math.floor((mt - 1) / 12);
      const m = ((mt - 1) % 12) + 1;
      const actual = actualMap.get(`${y}-${m}`);
      const isCurrent = y === now.getFullYear() && m === now.getMonth() + 1;

      if (actual && isNormal) {
        // Use actual DB data
        const payment = Number(actual.normal_loan_payment || 0) + Number(actual.special_loan_payment || 0);
        const interest = Number(actual.normal_loan_interest || 0) + Number(actual.special_loan_interest || 0);
        const outstanding = Number(actual.outstanding_normal_balance || 0) + Number(actual.outstanding_special_balance || 0);
        const extraAmt = Number(actual.extra_payments || 0);
        const isExtra = actual.payment_type?.includes('Extra Loan Payment');
        rows.push({ year: y, month: m, payment, interest, outstanding, isCurrent, extraAmt: isExtra ? extraAmt : 0, isFromDB: true });
      } else {
        // Calculated projection
        const calc = loanCalculationService.calculateMonthlyPaymentAmounts(loan, y, m);
        rows.push({ year: y, month: m, payment: calc.monthlyPayment, interest: calc.interest, outstanding: calc.outstandingBalance, isCurrent, extraAmt: 0, isFromDB: false });
      }
    }
    return rows;
  }, [loan, actualMap]);

  // Original schedule (actual tenure — as if no extra payments were made)
  const originalSchedule = useMemo<SchedRow[]>(() => {
    if (!loan || loan.loan_type !== 'normal' || loan.actual_total_tenure === loan.modified_total_tenure) return [];
    const loanAmt = Number(loan.loan_amount);
    const rows: SchedRow[] = [];
    const [startY, startM] = loan.loan_start_month.split('-').map(Number);
    const origEMI = loanCalculationService.calculateMonthlyPayment(loanAmt, loan.actual_total_tenure);
    let balance = loanAmt;
    for (let i = 0; i < loan.actual_total_tenure; i++) {
      const mt = startM + i;
      const y = startY + Math.floor((mt - 1) / 12);
      const m = ((mt - 1) % 12) + 1;
      const int = loanCalculationService.calculateInterest(balance, Number(loan.interest_rate));
      const isLast = i === loan.actual_total_tenure - 1;
      const payment = isLast ? balance : origEMI;
      balance = Math.max(0, balance - payment);
      rows.push({ year: y, month: m, payment, interest: int, outstanding: balance,
        isCurrent: y === now.getFullYear() && m === now.getMonth() + 1, extraAmt: 0, isFromDB: false,
      });
    }
    return rows;
  }, [loan]);

  if (loading) return <View style={s.center}><Text style={{ color: COLORS.textLight }}>Loading...</Text></View>;
  if (!loan) return <View style={s.center}><Text style={{ color: COLORS.textLight }}>Loan not found</Text></View>;

  const timeline = loanCalculationService.getLoanTimelineInfo(loan);
  const status = getLoanStatus(loan);
  const sc = STATUS_CFG[status];
  const typeColor = LOAN_COLORS[loan.loan_type] || LOAN_COLORS.normal;
  const loanAmount = Number(loan.loan_amount);
  const interest = loanCalculationService.calculateInterest(loanAmount, Number(loan.interest_rate));
  const [sy, sm] = timeline.startDate.split('-').map(Number);
  const [ey, em] = timeline.endDate.split('-').map(Number);

  // Savings summary
  const tenureSaved = loan.actual_total_tenure - loan.modified_total_tenure;
  const currentTotalInterest = schedule.reduce((s, r) => s + r.interest, 0);
  const originalTotalInterest = originalSchedule.reduce((s, r) => s + r.interest, 0);
  const interestSaved = originalTotalInterest - currentTotalInterest;

  // Progress
  const currentMonthPos = loan.loan_type === 'normal'
    ? loanCalculationService.calculateMonthPositionInTenure(loan, now.getFullYear(), now.getMonth() + 1)
    : 0;
  const progressPct = loan.loan_type === 'normal' && loan.modified_total_tenure > 0
    ? Math.min(100, Math.round((Math.max(0, currentMonthPos) / loan.modified_total_tenure) * 100))
    : 0;

  const activeSchedule = scheduleTab === 'original' && originalSchedule.length > 0 ? originalSchedule : schedule;

  return (
    <ScrollView style={s.container} contentContainerStyle={s.scroll}>

      {/* ── Hero Card ── */}
      <View style={[s.hero, { borderColor: typeColor + '20' }]}>
        <View style={[s.heroAccent, { backgroundColor: typeColor }]} />
        <View style={s.heroBody}>
          {/* Top: Member + Status */}
          <View style={s.heroTop}>
            <View style={[s.heroAvatar, { backgroundColor: typeColor }]}>
              <Text style={s.heroAvatarText}>{member?.name[0]?.toUpperCase() || '?'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.heroName}>{member?.name || 'Unknown'}</Text>
              <View style={s.heroTypeRow}>
                <View style={[s.heroTypeBadge, { backgroundColor: typeColor + '15' }]}>
                  <Text style={[s.heroTypeText, { color: typeColor }]}>{loan.loan_type.toUpperCase()} LOAN</Text>
                </View>
              </View>
            </View>
            <View style={[s.statusPill, { backgroundColor: sc.bg }]}>
              <Text style={[s.statusText, { color: sc.text }]}>{sc.label}</Text>
            </View>
          </View>

          {/* Amount display */}
          <View style={s.heroAmount}>
            <Text style={s.heroAmountLabel}>Loan Amount</Text>
            <Text style={[s.heroAmountValue, { color: typeColor }]}>₹{loanAmount.toLocaleString('en-IN')}</Text>
          </View>

          {/* Stats strip */}
          <View style={[s.statsStrip, { backgroundColor: typeColor + '08' }]}>
            <StatBlock label="Interest" value={`${loan.interest_rate}%`} />
            <View style={[s.statDiv, { backgroundColor: typeColor + '20' }]} />
            <StatBlock label="Tenure" value={`${loan.modified_total_tenure} mo`}
              sub={loan.actual_total_tenure !== loan.modified_total_tenure ? `was ${loan.actual_total_tenure}` : undefined} />
            <View style={[s.statDiv, { backgroundColor: typeColor + '20' }]} />
            <StatBlock label="EMI" value={loan.loan_type === 'normal'
              ? `₹${(loan.custom_principal_amount ? Number(loan.custom_principal_amount) : loanCalculationService.calculateMonthlyPayment(loanAmount, loan.actual_total_tenure)).toLocaleString('en-IN')}`
              : 'Full'} />
          </View>

          {/* Progress bar (normal loans) */}
          {loan.loan_type === 'normal' && status === 'active' && (
            <View style={s.progressWrap}>
              <View style={s.progressLabels}>
                <Text style={s.progressLabel}>{currentMonthPos}/{loan.modified_total_tenure} months</Text>
                <Text style={[s.progressPct, { color: typeColor }]}>{progressPct}%</Text>
              </View>
              <View style={s.progressTrack}>
                <View style={[s.progressFill, { width: `${progressPct}%`, backgroundColor: typeColor }]} />
              </View>
            </View>
          )}

          {/* Timeline */}
          <View style={s.timelineRow}>
            <View style={[s.tlDot, { backgroundColor: typeColor }]} />
            <Text style={s.tlText}>{loanDateDay(loan.loan_date)} {MONTH_SHORT[sm]} {sy}</Text>
            <View style={[s.tlLine, { backgroundColor: typeColor + '25' }]} />
            <Text style={s.tlText}>{MONTH_SHORT[em]} {ey}</Text>
            <View style={[s.tlDot, { backgroundColor: typeColor }]} />
          </View>
        </View>
      </View>

      {/* ── Details Card ── */}
      <View style={s.card}>
        <Text style={s.cardTitle}>Details</Text>
        <DetailRow label="Loan Date" value={formatDate(loan.loan_date)} />
        <DetailRow label="Start Month" value={`${MONTH_SHORT[sm]} ${sy}`} />
        <DetailRow label="End Month" value={`${MONTH_SHORT[em]} ${ey}`} />
        {loan.actual_total_tenure !== loan.modified_total_tenure && (
          <DetailRow label="Original Tenure" value={`${loan.actual_total_tenure} months`} badge="MODIFIED" badgeColor={COLORS.warning} />
        )}
        {loan.custom_principal_amount && (
          <DetailRow label="Custom EMI" value={loanCalculationService.formatCurrency(Number(loan.custom_principal_amount))} />
        )}
        {(loan.guarantee_name || guarantor) && (
          <DetailRow label="Guarantor" value={loan.guarantee_name || guarantor?.name || 'N/A'} icon="🛡️" />
        )}
      </View>

      {/* ── Special Loan Summary ── */}
      {loan.loan_type === 'special' && (
        <View style={[s.card, { borderLeftWidth: 3, borderLeftColor: LOAN_COLORS.special }]}>
          <Text style={s.cardTitle}>Payment Summary</Text>
          <DetailRow label="Principal" value={loanCalculationService.formatCurrency(loanAmount)} />
          <DetailRow label="Interest" value={loanCalculationService.formatCurrency(interest)} />
          <Divider style={{ marginVertical: 10 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
            <Text style={{ fontSize: 15, fontWeight: '800', color: COLORS.text }}>Total Due</Text>
            <Text style={{ fontSize: 17, fontWeight: '900', color: LOAN_COLORS.special }}>₹{(loanAmount + interest).toLocaleString('en-IN')}</Text>
          </View>
        </View>
      )}

      {/* ── Payment Schedule (normal) ── */}
      {loan.loan_type === 'normal' && schedule.length > 0 && (
        <View style={[s.card, { borderLeftWidth: 3, borderLeftColor: LOAN_COLORS.normal }]}>
          {/* Header with toggle */}
          <View style={s.schedHeader}>
            <Text style={s.cardTitle}>Payment Schedule</Text>
            {originalSchedule.length > 0 && (
              <View style={s.schedToggle}>
                <TouchableOpacity style={[s.schedToggleBtn, scheduleTab === 'current' && s.schedToggleBtnActive]} onPress={() => setScheduleTab('current')}>
                  <Text style={[s.schedToggleText, scheduleTab === 'current' && s.schedToggleTextActive]}>Current</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[s.schedToggleBtn, scheduleTab === 'original' && s.schedToggleBtnOrig]} onPress={() => setScheduleTab('original')}>
                  <Text style={[s.schedToggleText, scheduleTab === 'original' && { color: COLORS.textLight, fontWeight: '800' }]}>Original</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Savings summary — only when tenure was modified */}
          {tenureSaved > 0 && scheduleTab === 'current' && (
            <View style={s.savingsCard}>
              <View style={s.savingsRow}>
                <View style={s.savingsItem}>
                  <Text style={s.savingsVal}>−{tenureSaved}</Text>
                  <Text style={s.savingsLabel}>months saved</Text>
                </View>
                <View style={s.savingsDivider} />
                <View style={s.savingsItem}>
                  <Text style={s.savingsVal}>₹{Math.round(interestSaved).toLocaleString('en-IN')}</Text>
                  <Text style={s.savingsLabel}>interest saved</Text>
                </View>
                <View style={s.savingsDivider} />
                <View style={s.savingsItem}>
                  <Text style={s.savingsVal}>{loan.modified_total_tenure}</Text>
                  <Text style={s.savingsLabel}>vs {loan.actual_total_tenure} mo</Text>
                </View>
              </View>
            </View>
          )}

          {/* Original plan info */}
          {scheduleTab === 'original' && originalSchedule.length > 0 && (
            <View style={s.origInfo}>
              <Text style={s.origInfoText}>This shows the schedule if no extra payments were made — {loan.actual_total_tenure} months at ₹{loanCalculationService.calculateMonthlyPayment(loanAmount, loan.actual_total_tenure).toLocaleString('en-IN')}/mo EMI</Text>
            </View>
          )}

          {/* Schedule badge */}
          <View style={s.schedBadgeRow}>
            <View style={[s.schedBadge, { backgroundColor: LOAN_COLORS.normal + '12' }]}>
              <Text style={[s.schedBadgeText, { color: LOAN_COLORS.normal }]}>{activeSchedule.length} months</Text>
            </View>
            <Text style={s.schedEMI}>EMI: ₹{(activeSchedule[0]?.payment || 0).toLocaleString('en-IN')}</Text>
          </View>

          {/* Table */}
          <DataTable>
            <DataTable.Header style={s.tableHeader}>
              <DataTable.Title><Text style={s.thText}>Month</Text></DataTable.Title>
              <DataTable.Title numeric><Text style={s.thText}>EMI</Text></DataTable.Title>
              <DataTable.Title numeric><Text style={s.thText}>Interest</Text></DataTable.Title>
              <DataTable.Title numeric><Text style={s.thText}>Balance</Text></DataTable.Title>
            </DataTable.Header>
            {activeSchedule.map((row, i) => {
              const isBeyondModified = scheduleTab === 'original' && i >= loan.modified_total_tenure;
              const hasExtra = 'extraAmt' in row && row.extraAmt > 0;
              return (
                <View key={i}>
                  <DataTable.Row style={[
                    row.isCurrent && { backgroundColor: LOAN_COLORS.normal + '08', borderRadius: 6 },
                    isBeyondModified && { backgroundColor: COLORS.danger + '06' },
                    hasExtra && { backgroundColor: COLORS.warning + '08' },
                  ]}>
                    <DataTable.Cell>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        {row.isCurrent && <View style={[s.currentDot, { backgroundColor: LOAN_COLORS.normal }]} />}
                        {hasExtra && !row.isCurrent && <Text style={{ fontSize: 10, marginRight: 3 }}>⚡</Text>}
                        {isBeyondModified && <Text style={s.savedIcon}>✂ </Text>}
                        <Text style={[s.cellText, row.isCurrent && { fontWeight: '800', color: LOAN_COLORS.normal }, isBeyondModified && { color: COLORS.danger + '80', textDecorationLine: 'line-through' }]}>{MONTH_SHORT[row.month]} {row.year}</Text>
                      </View>
                    </DataTable.Cell>
                    <DataTable.Cell numeric><Text style={[s.cellText, row.isCurrent && { fontWeight: '700' }, isBeyondModified && { color: COLORS.danger + '80', textDecorationLine: 'line-through' }]}>₹{row.payment.toLocaleString('en-IN')}</Text></DataTable.Cell>
                    <DataTable.Cell numeric><Text style={[s.cellTextDim, isBeyondModified && { textDecorationLine: 'line-through' }]}>₹{row.interest.toLocaleString('en-IN')}</Text></DataTable.Cell>
                    <DataTable.Cell numeric><Text style={[s.cellText, row.outstanding === 0 && { color: COLORS.success, fontWeight: '700' }, isBeyondModified && { color: COLORS.danger + '80' }]}>₹{row.outstanding.toLocaleString('en-IN')}</Text></DataTable.Cell>
                  </DataTable.Row>
                  {/* Extra payment callout */}
                  {hasExtra && (
                    <View style={s.extraCallout}>
                      <Text style={s.extraCalloutText}>⚡ Extra loan payment: ₹{(row as SchedRow).extraAmt.toLocaleString('en-IN')} — reduced tenure</Text>
                    </View>
                  )}
                </View>
              );
            })}
          </DataTable>
        </View>
      )}

      {/* ── Delete ── */}
      {isAdmin && (
        <TouchableOpacity style={s.deleteBtn} onPress={handleDelete} activeOpacity={0.7}>
          <Text style={s.deleteBtnText}>Delete Loan</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

function loanDateDay(dateStr: string): string {
  try { return String(new Date(dateStr).getDate()); } catch { return ''; }
}
function formatDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return `${d.getDate()} ${MONTH_SHORT[d.getMonth() + 1]} ${d.getFullYear()}`;
  } catch { return dateStr; }
}

function StatBlock({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ fontSize: 10, color: COLORS.textLight, textTransform: 'uppercase', letterSpacing: 0.3 }}>{label}</Text>
      <Text style={{ fontSize: 16, fontWeight: '800', color: COLORS.text, marginTop: 2 }}>{value}</Text>
      {sub && <Text style={{ fontSize: 9, color: COLORS.textLight, fontStyle: 'italic', marginTop: 1 }}>{sub}</Text>}
    </View>
  );
}

function DetailRow({ label, value, bold, badge, badgeColor, icon }: { label: string; value: string; bold?: boolean; badge?: string; badgeColor?: string; icon?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 }}>
      <Text style={{ color: COLORS.textLight, fontSize: 14 }}>{icon ? `${icon} ` : ''}{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {badge && (
          <View style={{ backgroundColor: (badgeColor || COLORS.textLight) + '15', borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2 }}>
            <Text style={{ fontSize: 9, fontWeight: '800', color: badgeColor || COLORS.textLight }}>{badge}</Text>
          </View>
        )}
        <Text style={{ color: COLORS.text, fontSize: 14, fontWeight: bold ? '800' : '600' }}>{value}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  scroll: { padding: 16, paddingBottom: 40 },

  // Hero
  hero: {
    backgroundColor: COLORS.card, borderRadius: 20, marginBottom: 12, overflow: 'hidden',
    borderWidth: 1,
    elevation: 3, shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.08, shadowRadius: 10,
  },
  heroAccent: { height: 4 },
  heroBody: { padding: 18 },
  heroTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  heroAvatar: { width: 46, height: 46, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  heroAvatarText: { color: '#fff', fontSize: 20, fontWeight: '800' },
  heroName: { fontSize: 19, fontWeight: '800', color: COLORS.text, letterSpacing: -0.3 },
  heroTypeRow: { flexDirection: 'row', marginTop: 4 },
  heroTypeBadge: { borderRadius: 5, paddingHorizontal: 8, paddingVertical: 2 },
  heroTypeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  statusPill: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 5, marginLeft: 8 },
  statusText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },

  heroAmount: { alignItems: 'center', marginBottom: 16 },
  heroAmountLabel: { fontSize: 11, color: COLORS.textLight, textTransform: 'uppercase', letterSpacing: 0.5 },
  heroAmountValue: { fontSize: 32, fontWeight: '900', marginTop: 2 },

  statsStrip: { flexDirection: 'row', borderRadius: 14, paddingVertical: 14, marginBottom: 14 },
  statDiv: { width: 1, marginVertical: 4 },

  // Progress
  progressWrap: { marginBottom: 14 },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  progressLabel: { fontSize: 11, color: COLORS.textLight, fontWeight: '600' },
  progressPct: { fontSize: 12, fontWeight: '800' },
  progressTrack: { height: 6, backgroundColor: COLORS.border + '60', borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3 },

  // Timeline
  timelineRow: { flexDirection: 'row', alignItems: 'center', paddingTop: 4 },
  tlDot: { width: 7, height: 7, borderRadius: 4 },
  tlLine: { flex: 1, height: 2, borderRadius: 1, marginHorizontal: 2 },
  tlText: { fontSize: 11, fontWeight: '600', color: COLORS.textLight, marginHorizontal: 6 },

  // Card
  card: {
    backgroundColor: COLORS.card, borderRadius: 16, padding: 18, marginBottom: 12,
    elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginBottom: 8 },

  // Schedule
  schedHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  schedToggle: { flexDirection: 'row', borderRadius: 8, borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden' },
  schedToggleBtn: { paddingHorizontal: 12, paddingVertical: 5 },
  schedToggleBtnActive: { backgroundColor: LOAN_COLORS.normal + '15' },
  schedToggleBtnOrig: { backgroundColor: COLORS.border + '30' },
  schedToggleText: { fontSize: 11, fontWeight: '600', color: COLORS.textLight },
  schedToggleTextActive: { color: LOAN_COLORS.normal, fontWeight: '800' },
  savingsCard: { backgroundColor: COLORS.success + '08', borderRadius: 10, padding: 10, marginBottom: 10, borderWidth: 1, borderColor: COLORS.success + '20' },
  savingsRow: { flexDirection: 'row', alignItems: 'center' },
  savingsItem: { flex: 1, alignItems: 'center' },
  savingsVal: { fontSize: 14, fontWeight: '800', color: COLORS.success },
  savingsLabel: { fontSize: 9, color: COLORS.success + '90', marginTop: 1, textTransform: 'uppercase', letterSpacing: 0.3 },
  savingsDivider: { width: 1, height: 24, backgroundColor: COLORS.success + '25' },
  origInfo: { backgroundColor: COLORS.border + '15', borderRadius: 8, padding: 8, marginBottom: 10 },
  origInfoText: { fontSize: 11, color: COLORS.textLight, fontStyle: 'italic', lineHeight: 16 },
  schedBadgeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  schedBadge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  schedBadgeText: { fontSize: 11, fontWeight: '700' },
  schedEMI: { fontSize: 11, fontWeight: '700', color: COLORS.textLight },
  tableHeader: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  thText: { fontSize: 11, fontWeight: '700', color: COLORS.textLight, textTransform: 'uppercase' },
  cellText: { fontSize: 13, color: COLORS.text },
  cellTextDim: { fontSize: 12, color: COLORS.textLight },
  currentDot: { width: 5, height: 5, borderRadius: 3, marginRight: 5 },
  savedIcon: { fontSize: 10, color: COLORS.danger },
  extraCallout: { backgroundColor: COLORS.warning + '10', paddingHorizontal: 14, paddingVertical: 4, borderLeftWidth: 3, borderLeftColor: COLORS.warning },
  extraCalloutText: { fontSize: 10, fontWeight: '700', color: COLORS.warning },

  // Delete
  deleteBtn: {
    backgroundColor: COLORS.danger + '0A', borderRadius: 14, paddingVertical: 14,
    alignItems: 'center', borderWidth: 1.5, borderColor: COLORS.danger + '25', marginTop: 4,
  },
  deleteBtnText: { fontSize: 15, fontWeight: '700', color: COLORS.danger },
});
