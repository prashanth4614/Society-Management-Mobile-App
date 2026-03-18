import React, { useEffect, useState, useRef } from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, TouchableOpacity, Modal, FlatList, Animated, ActivityIndicator, Alert } from 'react-native';
import { Text, TextInput, HelperText } from 'react-native-paper';
import { router } from 'expo-router';
import { useSociety } from '../../../src/providers/SocietyProvider';
import { loanService, CreateLoanInput } from '../../../src/services/loan.service';
import { memberService } from '../../../src/services/member.service';
import { loanCalculationService } from '../../../src/services/loan-calculation.service';
import { COLORS } from '../../../src/lib/constants';
import type { Member, LoanDetails } from '../../../src/types';

const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TC = { normal: '#8e44ad', special: '#e67e22' };

export default function AddLoanScreen() {
  const { currentSociety } = useSociety();
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState('');

  // ── Step 1: Month/Year picker (top-level context) ──
  const today = new Date();
  const [selYear, setSelYear] = useState(today.getFullYear());
  const [selMonth, setSelMonth] = useState(today.getMonth() + 1);
  const [showPeriodPicker, setShowPeriodPicker] = useState(false);

  // Derived: loan date is locked to selected month/year, only day editable
  const [loanDay, setLoanDay] = useState(today.getDate());
  const daysInMonth = new Date(selYear, selMonth, 0).getDate();
  // Start month = next month after selected, read-only
  const startM = selMonth === 12 ? 1 : selMonth + 1;
  const startY = selMonth === 12 ? selYear + 1 : selYear;

  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [loanType, setLoanType] = useState<'normal' | 'special'>('normal');
  const [amount, setAmount] = useState('');
  const [tenure, setTenure] = useState('');
  const [overlapWarning, setOverlapWarning] = useState<string | null>(null);
  const [maxTenure, setMaxTenure] = useState<number | null>(null); // null = no limit

  const [guaranteeMemberId, setGuaranteeMemberId] = useState('');
  const [guaranteeName, setGuaranteeName] = useState('');

  // Existing loan for this member in selected period
  const [existingLoan, setExistingLoan] = useState<LoanDetails | null>(null);
  // 'upcoming' = not started yet (delete allowed), 'active' = currently running, 'completed' = done
  const [existingLoanStatus, setExistingLoanStatus] = useState<'upcoming' | 'active' | 'completed'>('upcoming');

  // Member search modal
  const [showMemberPicker, setShowMemberPicker] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [pickingFor, setPickingFor] = useState<'member' | 'guarantor'>('member');

  // Day picker modal
  const [showDayPicker, setShowDayPicker] = useState(false);

  // Confirmation modal
  const [showConfirm, setShowConfirm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState(false);
  const checkScale = useRef(new Animated.Value(0)).current;
  const checkOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (currentSociety) memberService.getMembers(currentSociety.id).then(setMembers);
  }, [currentSociety]);

  // Clamp day when month/year changes
  useEffect(() => {
    const maxD = new Date(selYear, selMonth, 0).getDate();
    if (loanDay > maxD) setLoanDay(maxD);
  }, [selYear, selMonth]);

  // Check for existing loan, overlap, and max tenure when member + type + period changes
  useEffect(() => {
    if (!selectedMemberId) {
      setExistingLoan(null); setOverlapWarning(null); setMaxTenure(null);
      return;
    }
    const sm = `${startY}-${String(startM).padStart(2, '0')}`;
    const smAbs = startY * 12 + startM;
    const selPeriod = `${selYear}-${String(selMonth).padStart(2, '0')}`;

    loanService.getMemberLoans(selectedMemberId).then(loans => {
      const sameType = loans.filter(l => l.loan_type === loanType);

      // 1. Find existing loan that covers the selected period or was created in it
      const match = sameType.find(l => {
        const tenureOverlap = loanCalculationService.periodsOverlap(l.loan_start_month, l.modified_total_tenure, sm, 1);
        const loanDateMonth = l.loan_date ? l.loan_date.substring(0, 7) : '';
        const createdInPeriod = loanDateMonth === selPeriod;
        const startMatch = l.loan_start_month === sm;
        return tenureOverlap || createdInPeriod || startMatch;
      });

      if (match) {
        setExistingLoan(match);
        const [lsY, lsM] = match.loan_start_month.split('-').map(Number);
        const loanStartAbs = lsY * 12 + lsM;
        const loanEndAbs = loanStartAbs + match.modified_total_tenure - 1;
        const selAbs = selYear * 12 + selMonth;
        if (selAbs > loanEndAbs) setExistingLoanStatus('completed');
        else if (selAbs < loanStartAbs) setExistingLoanStatus('upcoming');
        else setExistingLoanStatus('active');
        setOverlapWarning(null);
        setMaxTenure(null);
        return; // existing loan card shown, no need for overlap/maxTenure
      }

      setExistingLoan(null);

      // 2. Calculate max tenure: find the nearest future same-type loan after our start month
      const futureLoanStarts = sameType
        .map(l => {
          const [ly, lm] = l.loan_start_month.split('-').map(Number);
          return ly * 12 + lm;
        })
        .filter(abs => abs > smAbs) // only loans starting after our start month
        .sort((a, b) => a - b);

      if (futureLoanStarts.length > 0) {
        const gap = futureLoanStarts[0] - smAbs; // months until next loan starts
        setMaxTenure(gap);
      } else {
        setMaxTenure(null); // no limit
      }

      // 3. Check overlap only with entered tenure (no default)
      const enteredT = loanType === 'special' ? 1 : (parseInt(tenure, 10) || 0);
      if (enteredT > 0) {
        // Check if entered tenure exceeds max
        if (futureLoanStarts.length > 0 && enteredT > (futureLoanStarts[0] - smAbs)) {
          setOverlapWarning(`Tenure exceeds available gap. Max ${futureLoanStarts[0] - smAbs} month(s) before next ${loanType} loan starts.`);
        } else {
          // Still verify with backend overlap check
          loanService.checkOverlap(selectedMemberId, loanType, sm, enteredT).then(msg => {
            if (msg) {
              setOverlapWarning(`Overlaps with existing ${loanType} loan. Reduce tenure or choose a different period.`);
            } else {
              setOverlapWarning(null);
            }
          });
        }
      } else {
        setOverlapWarning(null); // no tenure entered yet, no warning
      }
    });
  }, [selectedMemberId, loanType, selYear, selMonth, tenure]);

  const interestRate = loanType === 'special' ? 2 : 1;
  const loanDate = `${selYear}-${String(selMonth).padStart(2, '0')}-${String(loanDay).padStart(2, '0')}`;
  const startMonthStr = `${startY}-${String(startM).padStart(2, '0')}`;
  const selectedMember = members.find(m => m.id === selectedMemberId);
  const guaranteeMember = members.find(m => m.id === guaranteeMemberId);
  const t = parseInt(tenure, 10) || 0;
  const amt = Number(amount) || 0;
  const emi = loanType === 'normal' && amt > 0 && t > 0 ? loanCalculationService.calculateMonthlyPayment(amt, t) : 0;
  const interest = amt > 0 ? loanCalculationService.calculateInterest(amt, interestRate) : 0;
  const tc = TC[loanType];

  const filteredMembers = memberSearch.trim()
    ? members.filter(m => m.name.toLowerCase().includes(memberSearch.toLowerCase()) || m.phone.includes(memberSearch))
    : members;

  function switchType(lt: 'normal' | 'special') {
    setLoanType(lt);
    setAmount('');
    setGuaranteeMemberId(''); setGuaranteeName('');
    if (lt === 'special') setTenure('1'); else setTenure('');
  }

  function openMemberPicker(forType: 'member' | 'guarantor') {
    setPickingFor(forType); setMemberSearch(''); setShowMemberPicker(true);
  }

  function selectMember(m: Member) {
    if (pickingFor === 'member') setSelectedMemberId(m.id);
    else { setGuaranteeMemberId(m.id); setGuaranteeName(m.name); }
    setShowMemberPicker(false);
  }

  function validate(): string | null {
    if (!selectedMemberId) return 'Select a member';
    if (amt <= 0) return 'Enter loan amount';
    if (loanType === 'normal' && t < 1) return 'Enter tenure';
    if (loanType === 'normal' && maxTenure && t > maxTenure) return `Tenure exceeds max (${maxTenure} months)`;
    if (overlapWarning) return overlapWarning;
    if (existingLoan) return 'Loan already exists for this period';
    return null;
  }

  function handleCreate() {
    const err = validate();
    if (err) { setError(err); return; }
    setError(''); setShowConfirm(true);
  }

  async function confirmCreate() {
    if (!currentSociety) return;
    setCreating(true);
    const finalT = loanType === 'special' ? 1 : t;
    const input: CreateLoanInput = {
      member_id: selectedMemberId, loan_type: loanType, loan_amount: amt,
      loan_date: loanDate, loan_start_month: startMonthStr,
      actual_total_tenure: finalT, modified_total_tenure: finalT,
      interest_rate: interestRate,
      guarantee_member_id: guaranteeMemberId || undefined,
      guarantee_name: guaranteeName || guaranteeMember?.name || undefined,
    };
    const { error: e } = await loanService.addLoan(currentSociety.id, input);
    if (e) { setCreating(false); setShowConfirm(false); setError(e); return; }
    setCreating(false); setCreated(true);
    Animated.parallel([
      Animated.spring(checkScale, { toValue: 1, tension: 60, friction: 6, useNativeDriver: true }),
      Animated.timing(checkOpacity, { toValue: 1, duration: 250, useNativeDriver: true }),
    ]).start(() => { setTimeout(() => { setShowConfirm(false); router.back(); }, 800); });
  }

  async function handleDeleteExisting() {
    if (!existingLoan) return;
    Alert.alert('Delete Loan', `Delete this ${existingLoan.loan_type} loan of ₹${Number(existingLoan.loan_amount).toLocaleString('en-IN')}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        await loanService.deleteLoan(existingLoan.id);
        setExistingLoan(null);
      }},
    ]);
  }

  const isValid = !validate();

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">

        {/* ═══ Loan Month Picker ═══ */}
        <TouchableOpacity style={[s.loanMonthBtn, { borderColor: tc + '30' }]} onPress={() => setShowPeriodPicker(true)} activeOpacity={0.7}>
          <View style={[s.loanMonthIcon, { backgroundColor: tc + '12' }]}>
            <Text style={{ fontSize: 16 }}>📅</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.loanMonthLabel}>Loan Month</Text>
            <Text style={[s.loanMonthValue, { color: tc }]}>{MN[selMonth - 1]} {selYear}</Text>
          </View>
          <View style={[s.loanMonthChevron, { backgroundColor: tc + '10' }]}>
            <Text style={[s.loanMonthChevronText, { color: tc }]}>▾</Text>
          </View>
        </TouchableOpacity>

        {/* ═══ Type Toggle ═══ */}
        <View style={s.typeToggle}>
          {(['normal', 'special'] as const).map(lt => (
            <TouchableOpacity key={lt}
              style={[s.typeBtn, loanType === lt && { backgroundColor: TC[lt], borderColor: TC[lt] }]}
              onPress={() => switchType(lt)} activeOpacity={0.7}>
              <Text style={[s.typeBtnText, loanType === lt && { color: '#fff' }]}>{lt === 'normal' ? 'Normal' : 'Special'}</Text>
              {loanType === lt && <Text style={s.typeBtnSub}>{lt === 'normal' ? 'Monthly EMI' : '1-month full pay'}</Text>}
            </TouchableOpacity>
          ))}
        </View>

        {/* ═══ Member ═══ */}
        <Text style={[s.label, !selectedMemberId && s.labelRequired]}>Member *</Text>
        <TouchableOpacity style={[s.field, selectedMember && { borderColor: tc + '40' }]} onPress={() => openMemberPicker('member')} activeOpacity={0.7}>
          {selectedMember ? (
            <View style={s.memberRow}>
              <View style={[s.avatar, { backgroundColor: tc }]}><Text style={s.avatarText}>{selectedMember.name[0]?.toUpperCase()}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={s.fieldValue}>{selectedMember.name}</Text>
                <Text style={s.fieldHint}>{selectedMember.phone}</Text>
              </View>
            </View>
          ) : (
            <Text style={s.placeholder}>Search & select member</Text>
          )}
          <Text style={s.chevron}>▾</Text>
        </TouchableOpacity>

        {/* ═══ Existing Loan Card ═══ */}
        {existingLoan && selectedMemberId && <ExistingLoanCard
          loan={existingLoan}
          status={existingLoanStatus}
          onDelete={existingLoanStatus === 'upcoming' ? handleDeleteExisting : undefined}
        />}

        {/* ═══ Overlap Warning (only when no exact existing loan card shown) ═══ */}
        {overlapWarning && selectedMemberId && !existingLoan && (
          <View style={s.warnBanner}>
            <Text style={s.warnIcon}>⚠️</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.warnTitle}>Loan Conflict</Text>
              <Text style={s.warnText}>{overlapWarning}</Text>
            </View>
          </View>
        )}

        {/* ═══ Form fields — hidden when existing loan found ═══ */}
        {!existingLoan && (
          <>
            {/* ═══ Amount ═══ */}
            <Text style={[s.label, !amt && s.labelRequired]}>Loan Amount *</Text>
            <TextInput value={amount} onChangeText={(v) => setAmount(v.replace(/[^0-9]/g, ''))}
              mode="outlined" keyboardType="numeric" placeholder="Enter amount"
              left={<TextInput.Icon icon="currency-inr" />}
              style={s.textInput} outlineStyle={[s.outline, !amt && s.outlineRequired]} />

            {/* ═══ Interest (read-only) ═══ */}
            <Text style={s.label}>Interest Rate</Text>
            <View style={s.readOnlyField}>
              <Text style={s.readOnlyIcon}>%</Text>
              <Text style={s.readOnlyValue}>{interestRate}% per month</Text>
              <View style={[s.readOnlyBadge, { backgroundColor: tc + '12' }]}>
                <Text style={[s.readOnlyBadgeText, { color: tc }]}>{loanType === 'special' ? 'Special' : 'Normal'}</Text>
              </View>
            </View>

            {/* ═══ Tenure ═══ */}
            {loanType === 'normal' ? (
              <>
                <Text style={[s.label, !t && s.labelRequired]}>Tenure (months) *</Text>
                <TextInput value={tenure} onChangeText={(v) => setTenure(v.replace(/\D/g, ''))}
                  mode="outlined" keyboardType="numeric"
                  placeholder={maxTenure ? `Max ${maxTenure} month(s)` : 'Enter number of months'}
                  left={<TextInput.Icon icon="calendar-range" />}
                  style={s.textInput} outlineStyle={[s.outline, !t && s.outlineRequired]} />
                {maxTenure && (
                  <Text style={s.tenureHint}>
                    Max {maxTenure} month{maxTenure !== 1 ? 's' : ''} — next {loanType} loan starts after that
                  </Text>
                )}
                {t > 0 && maxTenure && t > maxTenure && (
                  <Text style={s.tenureError}>Tenure exceeds max ({maxTenure}). Reduce to avoid overlap.</Text>
                )}
              </>
            ) : (
              <>
                <Text style={s.label}>Tenure</Text>
                <View style={s.readOnlyField}>
                  <Text style={s.readOnlyIcon}>1</Text>
                  <Text style={s.readOnlyValue}>1 month (fixed for special)</Text>
                </View>
              </>
            )}

            {/* ═══ Dates ═══ */}
            <View style={s.dateRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>Loan Date</Text>
                <TouchableOpacity style={s.dateField} onPress={() => setShowDayPicker(true)} activeOpacity={0.7}>
                  <Text style={s.dateFieldValue}>{loanDay} {MN[selMonth - 1]} {selYear}</Text>
                  <Text style={s.chevronSm}>▾</Text>
                </TouchableOpacity>
                <Text style={s.dateSubHint}>Only day editable — month/year from period above</Text>
              </View>
              <View style={{ width: 12 }} />
              <View style={{ flex: 1 }}>
                <Text style={s.label}>Start Month</Text>
                <View style={[s.dateField, { borderStyle: 'dashed', backgroundColor: COLORS.background }]}>
                  <Text style={s.dateFieldValue}>{MN[startM - 1]} {startY}</Text>
                  <Text style={[s.chevronSm, { opacity: 0.3 }]}>🔒</Text>
                </View>
                <Text style={s.dateSubHint}>Auto: next month after loan period</Text>
              </View>
            </View>

            {/* ═══ Guarantor ═══ */}
            <Text style={s.label}>Guarantor <Text style={s.optional}>(optional)</Text></Text>
            <TouchableOpacity style={s.field} onPress={() => openMemberPicker('guarantor')} activeOpacity={0.7}>
              <Text style={guaranteeMember ? s.fieldValue : s.placeholder}>
                {guaranteeMember ? guaranteeMember.name : 'Search & select guarantor'}
              </Text>
              {guaranteeMemberId ? (
                <TouchableOpacity onPress={() => { setGuaranteeMemberId(''); setGuaranteeName(''); }} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Text style={s.clearBtn}>✕</Text>
                </TouchableOpacity>
              ) : <Text style={s.chevron}>▾</Text>}
            </TouchableOpacity>

            {error ? <HelperText type="error" visible style={{ marginTop: 4 }}>{error}</HelperText> : null}

            {/* ═══ Create Button ═══ */}
            <TouchableOpacity
              style={[s.createBtn, { backgroundColor: isValid ? tc : COLORS.border }]}
              onPress={handleCreate} disabled={!isValid} activeOpacity={0.8}>
              <Text style={[s.createBtnText, !isValid && { color: COLORS.textLight }]}>Review & Create Loan</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>

      {/* ── Period Picker Modal ── */}
      <Modal visible={showPeriodPicker} transparent animationType="slide">
        <View style={mp.overlay}>
          <View style={mp.sheet}>
            <View style={mp.sheetHeader}>
              <Text style={mp.sheetTitle}>Select Loan Period</Text>
              <TouchableOpacity onPress={() => setShowPeriodPicker(false)}><Text style={mp.done}>Done</Text></TouchableOpacity>
            </View>
            <View style={mp.yearNav}>
              <TouchableOpacity onPress={() => setSelYear(selYear - 1)} style={mp.yearBtn}><Text style={mp.yearBtnText}>◄</Text></TouchableOpacity>
              <Text style={mp.yearDisplay}>{selYear}</Text>
              <TouchableOpacity onPress={() => setSelYear(selYear + 1)} style={mp.yearBtn}><Text style={mp.yearBtnText}>►</Text></TouchableOpacity>
            </View>
            <View style={mp.monthGrid}>
              {MN.map((m, i) => (
                <TouchableOpacity key={m} style={[mp.monthCell, (i + 1) === selMonth && { backgroundColor: tc, borderColor: tc }]}
                  onPress={() => setSelMonth(i + 1)} activeOpacity={0.7}>
                  <Text style={[mp.monthCellText, (i + 1) === selMonth && { color: '#fff', fontWeight: '800' }]}>{m}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={mp.periodPreview}>
              <Text style={mp.previewText}>Loan: {MN[selMonth - 1]} {selYear}</Text>
              <Text style={mp.previewSub}>Start: {MN[(selMonth === 12 ? 0 : selMonth)]} {selMonth === 12 ? selYear + 1 : selYear}</Text>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Day Picker Modal ── */}
      <Modal visible={showDayPicker} transparent animationType="slide">
        <View style={mp.overlay}>
          <View style={mp.sheet}>
            <View style={mp.sheetHeader}>
              <Text style={mp.sheetTitle}>Select Day — {MN[selMonth - 1]} {selYear}</Text>
              <TouchableOpacity onPress={() => setShowDayPicker(false)}><Text style={mp.done}>Done</Text></TouchableOpacity>
            </View>
            <View style={mp.dayGrid}>
              {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(d => (
                <TouchableOpacity key={d}
                  style={[mp.dayCell, d === loanDay && { backgroundColor: tc, borderColor: tc }]}
                  onPress={() => setLoanDay(d)} activeOpacity={0.7}>
                  <Text style={[mp.dayCellText, d === loanDay && { color: '#fff', fontWeight: '800' }]}>{d}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={mp.previewText}>{loanDay} {MN[selMonth - 1]} {selYear}</Text>
          </View>
        </View>
      </Modal>

      {/* ── Member Search Modal ── */}
      <Modal visible={showMemberPicker} transparent animationType="slide">
        <View style={mp.overlay}>
          <View style={mp.sheet}>
            <View style={mp.sheetHeader}>
              <Text style={mp.sheetTitle}>{pickingFor === 'member' ? 'Select Member' : 'Select Guarantor'}</Text>
              <TouchableOpacity onPress={() => setShowMemberPicker(false)}><Text style={mp.done}>Cancel</Text></TouchableOpacity>
            </View>
            <View style={mp.searchWrap}>
              <TextInput value={memberSearch} onChangeText={setMemberSearch} mode="outlined"
                placeholder="Search by name or phone..." left={<TextInput.Icon icon="magnify" />}
                style={mp.searchInput} outlineStyle={{ borderRadius: 12 }} dense autoFocus />
            </View>
            <FlatList
              data={pickingFor === 'guarantor' ? filteredMembers.filter(m => m.id !== selectedMemberId) : filteredMembers}
              keyExtractor={m => m.id} style={{ maxHeight: 350 }} keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const isSel = pickingFor === 'member' ? item.id === selectedMemberId : item.id === guaranteeMemberId;
                return (
                  <TouchableOpacity style={[mp.memberItem, isSel && { backgroundColor: tc + '0A' }]} onPress={() => selectMember(item)} activeOpacity={0.7}>
                    <View style={[mp.memberAvatar, { backgroundColor: isSel ? tc : COLORS.textLight + '30' }]}>
                      <Text style={[mp.memberAvatarText, isSel && { color: '#fff' }]}>{item.name[0]?.toUpperCase()}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[mp.memberName, isSel && { color: tc }]}>{item.name}</Text>
                      <Text style={mp.memberPhone}>{item.phone}</Text>
                    </View>
                    {isSel && <Text style={[mp.checkMark, { color: tc }]}>✓</Text>}
                  </TouchableOpacity>
                );
              }}
              ListEmptyComponent={<Text style={mp.emptyText}>No members found</Text>}
            />
          </View>
        </View>
      </Modal>

      {/* ── Confirmation Modal ── */}
      <Modal visible={showConfirm} transparent animationType="fade">
        <View style={cf.overlay}>
          <View style={cf.card}>
            {created ? (
              <Animated.View style={[cf.successWrap, { opacity: checkOpacity, transform: [{ scale: checkScale }] }]}>
                <View style={[cf.successCircle, { backgroundColor: COLORS.success }]}>
                  <Text style={cf.successCheck}>✓</Text>
                </View>
                <Text style={cf.successText}>Loan Created!</Text>
              </Animated.View>
            ) : creating ? (
              <View style={cf.loadingWrap}>
                <ActivityIndicator size="large" color={tc} />
                <Text style={cf.loadingText}>Creating loan...</Text>
              </View>
            ) : (
              <>
                <Text style={cf.title}>Confirm Loan</Text>
                <View style={[cf.typeBadge, { backgroundColor: tc + '12' }]}>
                  <Text style={[cf.typeText, { color: tc }]}>{loanType.toUpperCase()} LOAN</Text>
                </View>
                <View style={cf.rows}>
                  <CfRow label="Member" value={selectedMember?.name || ''} />
                  <CfRow label="Amount" value={`₹${amt.toLocaleString('en-IN')}`} bold />
                  <CfRow label="Interest" value={`${interestRate}%`} />
                  <CfRow label="Tenure" value={loanType === 'special' ? '1 month' : `${t} months`} />
                  <CfRow label="Loan Date" value={`${loanDay} ${MN[selMonth - 1]} ${selYear}`} />
                  <CfRow label="Start Month" value={`${MN[startM - 1]} ${startY}`} />
                  {loanType === 'normal' && emi > 0 && <CfRow label="Monthly EMI" value={`₹${emi.toLocaleString('en-IN')}`} hl={tc} />}
                  {interest > 0 && <CfRow label="1st Month Interest" value={`₹${interest.toLocaleString('en-IN')}`} />}
                  {loanType === 'normal' && <CfRow label="Total Payable" value={`₹${(amt + interest * t).toLocaleString('en-IN')}`} hl={tc} />}
                  {loanType === 'special' && <CfRow label="Total Due" value={`₹${(amt + interest).toLocaleString('en-IN')}`} hl={tc} />}
                  {guaranteeMember && <CfRow label="Guarantor" value={guaranteeMember.name} />}
                </View>
                <View style={cf.actions}>
                  <TouchableOpacity style={cf.cancelBtn} onPress={() => setShowConfirm(false)} activeOpacity={0.7}>
                    <Text style={cf.cancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[cf.confirmBtn, { backgroundColor: tc }]} onPress={confirmCreate} activeOpacity={0.8}>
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

function ExistingLoanCard({ loan, status, onDelete }: { loan: LoanDetails; status: 'upcoming' | 'active' | 'completed'; onDelete?: () => void }) {
  const statusColor = status === 'active' ? COLORS.success : status === 'upcoming' ? COLORS.warning : COLORS.textLight;
  const statusLabel = status === 'active' ? 'ACTIVE' : status === 'upcoming' ? 'UPCOMING' : 'COMPLETED';
  const tl = loanCalculationService.getLoanTimelineInfo(loan);
  const typeColor = TC[loan.loan_type] || TC.normal;
  return (
    <View style={[s.existCard, { borderColor: statusColor + '50' }]}>
      <View style={s.existHeader}>
        <View style={[s.existDot, { backgroundColor: statusColor }]} />
        <Text style={s.existTitle}>
          {status === 'active' ? 'Active Loan Found' : status === 'upcoming' ? 'Upcoming Loan Found' : 'Completed Loan Found'}
        </Text>
        <View style={[s.existBadge, { backgroundColor: statusColor + '15' }]}>
          <Text style={[s.existBadgeText, { color: statusColor }]}>{statusLabel}</Text>
        </View>
      </View>
      <View style={s.existRows}>
        <View style={s.existRow}><Text style={s.existLabel}>Type</Text><Text style={[s.existValue, { color: typeColor }]}>{loan.loan_type.toUpperCase()}</Text></View>
        <View style={s.existRow}><Text style={s.existLabel}>Amount</Text><Text style={s.existValue}>₹{Number(loan.loan_amount).toLocaleString('en-IN')}</Text></View>
        <View style={s.existRow}><Text style={s.existLabel}>Interest</Text><Text style={s.existValue}>{loan.interest_rate}%</Text></View>
        <View style={s.existRow}><Text style={s.existLabel}>Tenure</Text><Text style={s.existValue}>{loan.modified_total_tenure} mo{loan.actual_total_tenure !== loan.modified_total_tenure ? ` (was ${loan.actual_total_tenure})` : ''}</Text></View>
        <View style={s.existRow}><Text style={s.existLabel}>Period</Text><Text style={s.existValue}>{tl.startDate} → {tl.endDate}</Text></View>
      </View>
      {status === 'active' ? (
        <View style={s.existActiveMsg}>
          <Text style={s.existActiveMsgText}>Loan is currently active. Foreclose or wait for completion before adding a new one.</Text>
        </View>
      ) : status === 'completed' ? (
        <View style={[s.existActiveMsg, { backgroundColor: COLORS.textLight + '08', borderColor: COLORS.textLight + '20' }]}>
          <Text style={[s.existActiveMsgText, { color: COLORS.textLight }]}>This loan has been completed.</Text>
        </View>
      ) : onDelete ? (
        <TouchableOpacity style={s.existDeleteBtn} onPress={onDelete} activeOpacity={0.7}>
          <Text style={s.existDeleteText}>Delete This Loan</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function CfRow({ label, value, bold, hl }: { label: string; value: string; bold?: boolean; hl?: string }) {
  return (
    <View style={cf.row}>
      <Text style={cf.rowLabel}>{label}</Text>
      <Text style={[cf.rowValue, bold && { fontWeight: '800', fontSize: 16 }, hl ? { color: hl, fontWeight: '800' } : null]}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 20, paddingBottom: 40 },

  // Loan month button
  loanMonthBtn: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card,
    borderRadius: 14, padding: 14, marginBottom: 16,
    borderWidth: 1.5,
    elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6,
  },
  loanMonthIcon: {
    width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  loanMonthLabel: { fontSize: 10, fontWeight: '700', color: COLORS.textLight, textTransform: 'uppercase', letterSpacing: 0.5 },
  loanMonthValue: { fontSize: 18, fontWeight: '900', marginTop: 2 },
  loanMonthChevron: {
    width: 30, height: 30, borderRadius: 8, justifyContent: 'center', alignItems: 'center', marginLeft: 8,
  },
  loanMonthChevronText: { fontSize: 14, fontWeight: '700' },

  // Type
  typeToggle: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  typeBtn: { flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center', borderWidth: 1.5, borderColor: COLORS.border, backgroundColor: COLORS.card },
  typeBtnText: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  typeBtnSub: { fontSize: 10, color: 'rgba(255,255,255,0.8)', marginTop: 2 },

  // Labels
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textLight, marginBottom: 6, marginTop: 14 },
  labelRequired: { color: COLORS.text },
  optional: { fontWeight: '400', fontSize: 11, color: COLORS.textLight },

  // Field
  field: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: COLORS.card, borderRadius: 12, padding: 14, borderWidth: 1.5, borderColor: COLORS.border },
  memberRow: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  avatar: { width: 34, height: 34, borderRadius: 10, justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  avatarText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  fieldValue: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  fieldHint: { fontSize: 11, color: COLORS.textLight, marginTop: 1 },
  placeholder: { fontSize: 14, color: COLORS.textLight },
  chevron: { fontSize: 14, color: COLORS.textLight },
  clearBtn: { fontSize: 14, color: COLORS.danger, fontWeight: '600', paddingHorizontal: 4 },

  // Existing loan card
  existCard: { backgroundColor: COLORS.card, borderRadius: 14, padding: 16, marginTop: 12, borderWidth: 1.5 },
  existHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  existDot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  existTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, flex: 1 },
  existBadge: { borderRadius: 5, paddingHorizontal: 7, paddingVertical: 2 },
  existBadgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.3 },
  existRows: { borderTopWidth: 1, borderTopColor: COLORS.border + '40', paddingTop: 8 },
  existRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  existLabel: { fontSize: 13, color: COLORS.textLight },
  existValue: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  existActiveMsg: { backgroundColor: COLORS.success + '0A', borderRadius: 8, padding: 10, marginTop: 10, borderWidth: 1, borderColor: COLORS.success + '20' },
  existActiveMsgText: { fontSize: 12, color: COLORS.success, fontWeight: '600', lineHeight: 17 },
  existDeleteBtn: { backgroundColor: COLORS.danger + '0A', borderRadius: 10, paddingVertical: 10, alignItems: 'center', marginTop: 10, borderWidth: 1, borderColor: COLORS.danger + '20' },
  existDeleteText: { fontSize: 13, fontWeight: '700', color: COLORS.danger },

  // Tenure hints
  tenureHint: { fontSize: 11, color: COLORS.warning, marginTop: 2, marginBottom: 4, fontWeight: '600' },
  tenureError: { fontSize: 11, color: COLORS.danger, marginTop: 2, marginBottom: 4, fontWeight: '700' },

  // Warning
  warnBanner: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: '#fff3cd', borderRadius: 12, padding: 14, marginTop: 12, borderWidth: 1, borderColor: '#ffc107' + '40' },
  warnIcon: { fontSize: 18, marginRight: 10, marginTop: 1 },
  warnTitle: { fontSize: 13, fontWeight: '800', color: '#856404', marginBottom: 3 },
  warnText: { fontSize: 12, color: '#856404', lineHeight: 17 },

  // Input
  textInput: { backgroundColor: COLORS.card },
  outline: { borderRadius: 12 },
  outlineRequired: { borderColor: COLORS.secondary + '50', borderWidth: 1.5 },

  // Read-only
  readOnlyField: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.background, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: COLORS.border, borderStyle: 'dashed' },
  readOnlyIcon: { fontSize: 14, fontWeight: '800', color: COLORS.textLight, marginRight: 10, width: 20, textAlign: 'center' },
  readOnlyValue: { fontSize: 14, fontWeight: '600', color: COLORS.text, flex: 1 },
  readOnlyBadge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  readOnlyBadgeText: { fontSize: 10, fontWeight: '700' },

  // Date
  dateRow: { flexDirection: 'row', marginTop: 4 },
  dateField: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: COLORS.card, borderRadius: 12, padding: 14, borderWidth: 1.5, borderColor: COLORS.border },
  dateFieldValue: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  chevronSm: { fontSize: 12, color: COLORS.textLight, marginLeft: 6 },
  dateSubHint: { fontSize: 10, color: COLORS.textLight, marginTop: 4, fontStyle: 'italic' },

  // Create
  createBtn: { borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 22, elevation: 3, shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.12, shadowRadius: 6 },
  createBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});

const mp = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: COLORS.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 30 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  done: { fontSize: 15, fontWeight: '700', color: COLORS.secondary },

  // Year nav
  yearNav: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 16, gap: 24 },
  yearBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.background, justifyContent: 'center', alignItems: 'center' },
  yearBtnText: { fontSize: 16, color: COLORS.primary, fontWeight: '700' },
  yearDisplay: { fontSize: 22, fontWeight: '900', color: COLORS.text },

  // Month grid
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 20, gap: 10, justifyContent: 'center' },
  monthCell: { width: 72, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background, borderWidth: 1.5, borderColor: COLORS.border },
  monthCellText: { fontSize: 14, fontWeight: '600', color: COLORS.text },

  // Day grid
  dayGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 20, paddingTop: 16, gap: 8, justifyContent: 'center' },
  dayCell: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background, borderWidth: 1.5, borderColor: COLORS.border },
  dayCellText: { fontSize: 15, fontWeight: '600', color: COLORS.text },

  // Preview
  periodPreview: { alignItems: 'center', paddingTop: 16 },
  previewText: { fontSize: 16, fontWeight: '800', color: COLORS.primary, textAlign: 'center', paddingTop: 16 },
  previewSub: { fontSize: 13, color: COLORS.textLight, marginTop: 4 },

  // Member search
  searchWrap: { paddingHorizontal: 16, paddingVertical: 10 },
  searchInput: { backgroundColor: COLORS.card },
  memberItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border + '40' },
  memberAvatar: { width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  memberAvatarText: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  memberName: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  memberPhone: { fontSize: 12, color: COLORS.textLight, marginTop: 1 },
  checkMark: { fontSize: 18, fontWeight: '800' },
  emptyText: { textAlign: 'center', color: COLORS.textLight, paddingVertical: 30, fontSize: 14 },
});

const cf = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: { backgroundColor: COLORS.card, borderRadius: 24, padding: 24, width: '100%', maxWidth: 380, elevation: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.2, shadowRadius: 20 },
  title: { fontSize: 20, fontWeight: '800', color: COLORS.text, textAlign: 'center', marginBottom: 12 },
  typeBadge: { borderRadius: 8, paddingVertical: 4, paddingHorizontal: 12, alignSelf: 'center', marginBottom: 16 },
  typeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  rows: { borderTopWidth: 1, borderTopColor: COLORS.border + '60' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: COLORS.border + '30' },
  rowLabel: { fontSize: 13, color: COLORS.textLight },
  rowValue: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  actions: { flexDirection: 'row', gap: 12, marginTop: 20 },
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
