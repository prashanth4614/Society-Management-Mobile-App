import React, { useEffect, useState, useRef } from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Alert, TouchableOpacity, Animated } from 'react-native';
import { Text, TextInput, Button, Card, Divider, IconButton, HelperText, Menu, Chip } from 'react-native-paper';
import { useLocalSearchParams, router } from 'expo-router';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useSociety } from '../../../src/providers/SocietyProvider';
import { pdfService } from '../../../src/services/pdf.service';
import { memberService } from '../../../src/services/member.service';
import { monthlyDataService, SaveMonthlyDataInput } from '../../../src/services/monthly-data.service';
import { MonthSelector } from '../../../src/components/common/MonthSelector';
import { COLORS, PAYMENT_TYPES } from '../../../src/lib/constants';
import type { Member, MonthlyData } from '../../../src/types';

export default function MemberDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { currentSociety, isAdmin } = useSociety();
  const [member, setMember] = useState<Member | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  // Billing fields
  const [shareAmount, setShareAmount] = useState('0');
  const [normalLoanPayment, setNormalLoanPayment] = useState('0');
  const [normalLoanInterest, setNormalLoanInterest] = useState('0');
  const [specialLoanPayment, setSpecialLoanPayment] = useState('0');
  const [specialLoanInterest, setSpecialLoanInterest] = useState('0');
  const [fineAmount, setFineAmount] = useState('0');
  const [extraPayments, setExtraPayments] = useState('0');
  const [otherPayments, setOtherPayments] = useState('0');
  const [otherPaymentsList, setOtherPaymentsList] = useState<{ name: string; amount: number }[]>([]);
  const [newOtherName, setNewOtherName] = useState('');
  const [newOtherAmount, setNewOtherAmount] = useState('');
  const [paymentType, setPaymentType] = useState('No Extra Payment');
  const [advanceMonths, setAdvanceMonths] = useState(0);
  const [remarks, setRemarks] = useState('');
  const [menuVisible, setMenuVisible] = useState(false);

  // Dirty tracking — snapshot of saved state to detect changes
  const [savedSnapshot, setSavedSnapshot] = useState('');
  const [isDirty, setIsDirty] = useState(false);

  // Save button animation
  const savePulse = useRef(new Animated.Value(1)).current;
  const saveGlow = useRef(new Animated.Value(0)).current;

  // Edit member
  const [editMode, setEditMode] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');

  useEffect(() => { loadMember(); }, [id]);
  useEffect(() => { if (member) loadMonthlyData(); }, [member, year, month]);

  async function loadMember() {
    if (!id) return;
    setLoading(true);
    const m = await memberService.getMember(id);
    setMember(m);
    if (m) { setEditName(m.name); setEditPhone(m.phone); setEditEmail(m.email || ''); }
    setLoading(false);
  }

  async function loadMonthlyData() {
    if (!member) return;
    const data = await monthlyDataService.getMonthlyData(member.id, year, month);
    if (data) {
      setShareAmount(String(data.share_amount || 0));
      setNormalLoanPayment(String(data.normal_loan_payment || 0));
      setNormalLoanInterest(String(data.normal_loan_interest || 0));
      setSpecialLoanPayment(String(data.special_loan_payment || 0));
      setSpecialLoanInterest(String(data.special_loan_interest || 0));
      setFineAmount(String(data.fine_amount || 0));
      setExtraPayments(String(data.extra_payments || 0));
      setOtherPayments(String(data.other_payments || 0));
      setPaymentType(data.payment_type || 'No Extra Payment');
      setRemarks(data.remarks || '');
      const opd = typeof data.other_payments_data === 'string' ? JSON.parse(data.other_payments_data) : data.other_payments_data;
      setOtherPaymentsList(opd || []);
      setSavedSnapshot(makeSnapshot(
        String(data.fine_amount || 0), String(data.extra_payments || 0),
        String(data.other_payments || 0), opd || [],
        data.payment_type || 'No Extra Payment', data.remarks || ''
      ));
    } else {
      setShareAmount(String(member?.share_amount || 1000));
      setNormalLoanPayment('0'); setNormalLoanInterest('0');
      setSpecialLoanPayment('0'); setSpecialLoanInterest('0');
      setFineAmount('0'); setExtraPayments('0'); setOtherPayments('0');
      setPaymentType('No Extra Payment'); setRemarks('');
      setOtherPaymentsList([]);
      setSavedSnapshot(makeSnapshot('0', '0', '0', [], 'No Extra Payment', ''));
    }
    setIsDirty(false);
  }

  // Normalize values so "0", "", "0.0", "00" all become the same
  function norm(v: string): number { return parseFloat(v) || 0; }

  function makeSnapshot(fine: string, extra: string, other: string, otherList: any[], pType: string, rem: string): string {
    return JSON.stringify({
      fine: norm(fine),
      extra: norm(extra),
      other: norm(other),
      otherList: otherList.map(i => ({ name: i.name, amount: norm(String(i.amount)) })),
      pType,
      rem: rem.trim(),
    });
  }

  function currentSnapshot(): string {
    return makeSnapshot(fineAmount, extraPayments, otherPayments, otherPaymentsList, paymentType, remarks);
  }

  // Check dirty on every render — compare normalized current vs saved
  useEffect(() => {
    if (!savedSnapshot) return;
    const dirty = currentSnapshot() !== savedSnapshot;
    setIsDirty(dirty);
    if (dirty) startPulse();
    else stopPulse();
  }, [fineAmount, extraPayments, otherPayments, otherPaymentsList, paymentType, remarks, savedSnapshot]);

  function startPulse() {
    Animated.loop(
      Animated.sequence([
        Animated.timing(savePulse, { toValue: 1.02, duration: 600, useNativeDriver: true }),
        Animated.timing(savePulse, { toValue: 1, duration: 600, useNativeDriver: true }),
      ])
    ).start();
    Animated.timing(saveGlow, { toValue: 1, duration: 300, useNativeDriver: false }).start();
  }

  function stopPulse() {
    savePulse.stopAnimation();
    savePulse.setValue(1);
    Animated.timing(saveGlow, { toValue: 0, duration: 200, useNativeDriver: false }).start();
  }

  function num(s: string): number { return parseFloat(s) || 0; }

  // Calculate max advance months based on financial year end
  function getMaxAdvanceMonths(): number {
    const fyEnd = currentSociety?.financial_year_end_month ?? 3;
    if (month <= fyEnd) return fyEnd - month;
    return (12 - month) + fyEnd;
  }

  const maxAdvanceMonths = getMaxAdvanceMonths();

  // Auto-calculate advance payment amount
  function handleAdvanceMonthsChange(months: number) {
    const clamped = Math.max(0, Math.min(months, maxAdvanceMonths));
    setAdvanceMonths(clamped);
    const advanceAmount = num(shareAmount) * clamped;
    setExtraPayments(String(advanceAmount));
  }

  const loanSubtotal = num(normalLoanPayment) + num(normalLoanInterest) + num(specialLoanPayment) + num(specialLoanInterest);
  const additionalSubtotal = num(fineAmount) + num(extraPayments) + num(otherPayments);
  const total = num(shareAmount) + loanSubtotal + additionalSubtotal;

  function addOtherPayment() {
    if (!newOtherName.trim() || !num(newOtherAmount)) return;
    const updated = [...otherPaymentsList, { name: newOtherName.trim(), amount: num(newOtherAmount) }];
    setOtherPaymentsList(updated);
    setOtherPayments(String(updated.reduce((s, i) => s + i.amount, 0)));
    setNewOtherName(''); setNewOtherAmount('');
  }

  function removeOtherPayment(index: number) {
    const updated = otherPaymentsList.filter((_, i) => i !== index);
    setOtherPaymentsList(updated);
    setOtherPayments(String(updated.reduce((s, i) => s + i.amount, 0)));
  }

  async function handleSaveBilling() {
    if (!currentSociety || !member) return;
    setSaving(true); setError(''); setSuccessMsg('');
    const input: SaveMonthlyDataInput = {
      share_amount: num(shareAmount), normal_loan_payment: num(normalLoanPayment),
      normal_loan_interest: num(normalLoanInterest), special_loan_payment: num(specialLoanPayment),
      special_loan_interest: num(specialLoanInterest), fine_amount: num(fineAmount),
      extra_payments: num(extraPayments), other_payments: num(otherPayments),
      other_payments_data: otherPaymentsList.length > 0 ? otherPaymentsList : null,
      total_amount: total, payment_type: paymentType, remarks: remarks.trim() || undefined,
    };
    const { error: e } = await monthlyDataService.saveMonthlyData(currentSociety.id, member.id, year, month, input);
    setSaving(false);
    if (e) { setError(e); } else {
      setSuccessMsg('Saved!');
      setSavedSnapshot(currentSnapshot());
      setIsDirty(false);
      setTimeout(() => setSuccessMsg(''), 2500);
    }
  }

  async function handlePreviewReceipt() {
    if (!currentSociety || !member) return;
    try {
      const data = await monthlyDataService.getMonthlyData(member.id, year, month);
      if (!data) { Alert.alert('No Data', 'Save billing data first.'); return; }
      const html = pdfService.generateReceiptHTML(currentSociety, member, data, 'english');
      // Opens native print preview dialog — user can print or save as PDF
      await Print.printAsync({ html });
    } catch (err: any) { Alert.alert('Error', err.message); }
  }

  async function handleShareReceipt() {
    if (!currentSociety || !member) return;
    try {
      const data = await monthlyDataService.getMonthlyData(member.id, year, month);
      if (!data) { Alert.alert('No Data', 'Save billing data first.'); return; }
      const html = pdfService.generateReceiptHTML(currentSociety, member, data, 'english');
      const { uri } = await Print.printToFileAsync({ html });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Share Receipt' });
    } catch (err: any) { Alert.alert('Error', err.message); }
  }

  async function handleUpdateMember() {
    if (!member) return;
    const { error: e } = await memberService.updateMember(member.id, {
      name: editName.trim(), phone: editPhone.trim(), email: editEmail.trim() || undefined,
    });
    if (e) { setError(e); return; }
    setEditMode(false); loadMember();
  }

  async function handleDeleteMember() {
    if (!member) return;
    Alert.alert('Delete Member', `Delete ${member.name}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await memberService.deleteMember(member.id); router.back(); }},
    ]);
  }

  if (loading) return <View style={s.center}><Text style={{ color: COLORS.textLight }}>Loading...</Text></View>;
  if (!member) return <View style={s.center}><Text style={{ color: COLORS.textLight }}>Member not found</Text></View>;

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">

        {/* ─── Member Profile Card ─── */}
        <Card style={s.profileCard}>
          <View style={s.profileHeader}>
            <View style={s.profileAvatar}>
              <Text style={s.profileAvatarText}>{member.name[0]?.toUpperCase()}</Text>
            </View>
            {editMode ? (
              <View style={s.editForm}>
                <TextInput label="Name" value={editName} onChangeText={setEditName} mode="outlined" style={s.editInput} dense />
                <TextInput label="Phone" value={editPhone} onChangeText={setEditPhone} mode="outlined" keyboardType="phone-pad" style={s.editInput} dense />
                <TextInput label="Email" value={editEmail} onChangeText={setEditEmail} mode="outlined" keyboardType="email-address" autoCapitalize="none" style={s.editInput} dense />
                <View style={s.editBtns}>
                  <Button mode="contained" onPress={handleUpdateMember} compact style={s.editSaveBtn}>Save</Button>
                  <Button mode="text" onPress={() => setEditMode(false)} compact textColor={COLORS.textLight}>Cancel</Button>
                </View>
              </View>
            ) : (
              <View style={s.profileInfo}>
                <Text style={s.profileName}>{member.name}</Text>
                <View style={s.profileMeta}>
                  <Chip icon="phone" compact style={s.profileChip} textStyle={s.profileChipText}>{member.phone}</Chip>
                  {member.email && <Chip icon="email" compact style={s.profileChip} textStyle={s.profileChipText}>{member.email}</Chip>}
                </View>
                {member.is_committee_member && (
                  <Chip mode="flat" style={s.roleChip} textStyle={s.roleChipText}>{member.member_type}</Chip>
                )}
              </View>
            )}
            {isAdmin && !editMode && (
              <View style={s.profileActions}>
                <IconButton icon="pencil" size={18} onPress={() => setEditMode(true)} iconColor={COLORS.secondary} style={s.profileActionBtn} />
                <IconButton icon="delete-outline" size={18} onPress={handleDeleteMember} iconColor={COLORS.danger} style={s.profileActionBtn} />
              </View>
            )}
          </View>
        </Card>

        {/* ─── Month Selector ─── */}
        <View style={s.monthSection}>
          <MonthSelector year={year} month={month} onChange={(y, m) => { setYear(y); setMonth(m); }} />
        </View>

        {/* ─── SECTION 1: Share Amount (read-only, from member record) ─── */}
        <SectionCard title="Share" icon="S" color={COLORS.secondary}>
          <AmountRow label="Share Amount" value={shareAmount} highlight readOnly />
        </SectionCard>

        {/* ─── SECTION 2: Loan Payments (read-only, auto-populated from loan data) ─── */}
        <SectionCard title="Loan Payments" icon="L" color="#9b59b6" subtitle={loanSubtotal > 0 ? `Subtotal: ₹${loanSubtotal.toLocaleString('en-IN')}` : 'Auto-calculated from loans'}>
          <AmountRow label="Normal Loan" value={normalLoanPayment} readOnly />
          <AmountRow label="Normal Interest" value={normalLoanInterest} dimLabel readOnly />
          <View style={s.spacerSm} />
          <AmountRow label="Special Loan" value={specialLoanPayment} readOnly />
          <AmountRow label="Special Interest" value={specialLoanInterest} dimLabel readOnly />
          {loanSubtotal === 0 && (
            <Text style={s.noLoanHint}>No active loans for this month</Text>
          )}
        </SectionCard>

        {/* ─── SECTION 3: Fine ─── */}
        <SectionCard title="Fine" icon="!" color={COLORS.danger}>
          <AmountRow label="Fine Amount" value={fineAmount} onChange={isAdmin ? setFineAmount : undefined} />
        </SectionCard>

        {/* ─── SECTION 4: Extra Payment + Payment Type (linked) ─── */}
        <SectionCard title="Extra Payment" icon="E" color={COLORS.warning} subtitle={paymentType !== 'No Extra Payment' ? paymentType : undefined}>
          <Text style={s.fieldLabel}>Payment Type</Text>
          <Menu
            visible={menuVisible}
            onDismiss={() => setMenuVisible(false)}
            anchor={
              <TouchableOpacity onPress={() => isAdmin && setMenuVisible(true)} style={s.paymentTypeRow}>
                <Text style={s.paymentTypeText}>{paymentType}</Text>
                {isAdmin && <Text style={s.paymentTypeArrow}>▼</Text>}
              </TouchableOpacity>
            }
          >
            {PAYMENT_TYPES.map(pt => (
              <Menu.Item key={pt} onPress={() => {
                setPaymentType(pt);
                if (pt === 'No Extra Payment') { setExtraPayments('0'); setAdvanceMonths(0); }
                if (pt === 'Advance Share Payment') { setAdvanceMonths(0); setExtraPayments('0'); }
                if (pt === 'Extra Loan Payment') { setAdvanceMonths(0); }
                setMenuVisible(false);
              }} title={pt} />
            ))}
          </Menu>
          <View style={s.spacerSm} />

          {/* Advance Share Payment: months selector + auto-calculated amount */}
          {paymentType === 'Advance Share Payment' && (
            <View style={s.advanceSection}>
              <View style={s.advanceRow}>
                <Text style={s.advanceLabel}>Advance Months</Text>
                <View style={s.advanceStepper}>
                  <TouchableOpacity
                    onPress={() => handleAdvanceMonthsChange(advanceMonths - 1)}
                    style={[s.stepperBtn, advanceMonths <= 0 && s.stepperBtnDisabled]}
                    disabled={advanceMonths <= 0}
                  >
                    <Text style={[s.stepperText, advanceMonths <= 0 && s.stepperTextDisabled]}>−</Text>
                  </TouchableOpacity>
                  <View style={s.stepperValue}>
                    <Text style={s.stepperValueText}>{advanceMonths}</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => handleAdvanceMonthsChange(advanceMonths + 1)}
                    style={[s.stepperBtn, advanceMonths >= maxAdvanceMonths && s.stepperBtnDisabled]}
                    disabled={advanceMonths >= maxAdvanceMonths}
                  >
                    <Text style={[s.stepperText, advanceMonths >= maxAdvanceMonths && s.stepperTextDisabled]}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <Text style={s.advanceHint}>
                Max {maxAdvanceMonths} months (until FY end month {currentSociety?.financial_year_end_month ?? 3})
              </Text>
              <View style={s.advanceCalc}>
                <Text style={s.advanceCalcText}>
                  ₹{num(shareAmount).toLocaleString('en-IN')} × {advanceMonths} months
                </Text>
                <Text style={s.advanceCalcResult}>= ₹{num(extraPayments).toLocaleString('en-IN')}</Text>
              </View>
            </View>
          )}

          {/* Extra Loan Payment: editable amount */}
          {paymentType === 'Extra Loan Payment' && (
            <AmountRow label="Extra Payment Amount" value={extraPayments} onChange={isAdmin ? setExtraPayments : undefined} highlight={num(extraPayments) > 0} />
          )}

          {/* No Extra Payment: locked */}
          {paymentType === 'No Extra Payment' && (
            <>
              <AmountRow label="Extra Payment Amount" value="0" readOnly dimLabel />
              <Text style={s.noExtraHint}>Select a payment type above to enable</Text>
            </>
          )}
        </SectionCard>

        {/* ─── SECTION 5: Other Payments (standalone named items) ─── */}
        <SectionCard title="Other Payments" icon="O" color="#1abc9c" subtitle={num(otherPayments) > 0 ? `Total: ₹${num(otherPayments).toLocaleString('en-IN')}` : undefined}>
          {otherPaymentsList.length === 0 && !isAdmin && (
            <Text style={{ color: COLORS.textLight, fontStyle: 'italic', fontSize: 13 }}>No other payments</Text>
          )}

          {otherPaymentsList.map((item, i) => (
            <View key={i} style={s.otherItem}>
              <View style={s.otherDot} />
              <Text style={s.otherItemName}>{item.name}</Text>
              <Text style={s.otherItemAmt}>₹{item.amount.toLocaleString('en-IN')}</Text>
              {isAdmin && (
                <TouchableOpacity onPress={() => removeOtherPayment(i)} style={s.otherRemove}>
                  <Text style={s.otherRemoveText}>✕</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}

          {isAdmin && (
            <View style={s.otherAdd}>
              <TextInput
                placeholder="Payment name"
                value={newOtherName}
                onChangeText={setNewOtherName}
                mode="flat"
                style={s.otherAddName}
                dense
                underlineColor={COLORS.border}
              />
              <TextInput
                placeholder="₹ Amount"
                value={newOtherAmount}
                onChangeText={(v) => setNewOtherAmount(v.replace(/[^0-9.]/g, ''))}
                mode="flat"
                keyboardType="numeric"
                style={s.otherAddAmt}
                dense
                underlineColor={COLORS.border}
              />
              <TouchableOpacity
                onPress={addOtherPayment}
                style={[s.otherAddBtn, (!newOtherName.trim() || !num(newOtherAmount)) && s.otherAddBtnDisabled]}
              >
                <Text style={s.otherAddBtnText}>+ Add</Text>
              </TouchableOpacity>
            </View>
          )}
        </SectionCard>

        {/* ─── SECTION 6: Remarks ─── */}
        <SectionCard title="Remarks" icon="R" color={COLORS.textLight}>
          <TextInput
            value={remarks}
            onChangeText={setRemarks}
            mode="flat"
            placeholder={isAdmin ? 'Add a note...' : 'No remarks'}
            multiline
            editable={isAdmin}
            style={s.remarksInput}
            underlineColor={COLORS.border}
          />
        </SectionCard>

        {/* ─── Grand Total + Actions Card ─── */}
        <View style={s.bottomCard}>
          {/* Total */}
          <View style={s.totalSection}>
            <Text style={s.totalLabel}>TOTAL AMOUNT</Text>
            <Text style={s.totalAmount}>₹ {total.toLocaleString('en-IN')}</Text>
          </View>
          <View style={s.breakdownGrid}>
            <BreakdownItem label="Share" amount={num(shareAmount)} color={COLORS.secondary} />
            {loanSubtotal > 0 && <BreakdownItem label="Loans" amount={loanSubtotal} color="#9b59b6" />}
            {num(fineAmount) > 0 && <BreakdownItem label="Fine" amount={num(fineAmount)} color={COLORS.danger} />}
            {num(extraPayments) > 0 && <BreakdownItem label="Extra" amount={num(extraPayments)} color={COLORS.warning} />}
            {num(otherPayments) > 0 && <BreakdownItem label="Other" amount={num(otherPayments)} color="#1abc9c" />}
          </View>

          {/* Messages */}
          {error ? <View style={s.errorBanner}><Text style={s.errorText}>{error}</Text></View> : null}
          {successMsg ? <View style={s.successBanner}><Text style={s.successText}>✓ {successMsg}</Text></View> : null}

          {/* Divider */}
          <View style={s.actionDivider} />

          {/* Save — only when dirty */}
          {isAdmin && (
            <Animated.View style={[{ transform: [{ scale: savePulse }] }]}>
              <TouchableOpacity
                onPress={handleSaveBilling}
                disabled={saving || !isDirty}
                style={[
                  s.saveButton,
                  !isDirty && s.saveButtonDisabled,
                  isDirty && s.saveButtonActive,
                ]}
                activeOpacity={0.8}
              >
                {isDirty && <View style={s.saveDot} />}
                <Text style={[s.saveText, !isDirty && s.saveTextDisabled]}>
                  {saving ? 'Saving...' : isDirty ? 'Save Changes' : 'No Changes'}
                </Text>
              </TouchableOpacity>
            </Animated.View>
          )}

          {/* Receipt actions */}
          <View style={s.receiptRow}>
            <TouchableOpacity onPress={handlePreviewReceipt} style={s.receiptBtn} activeOpacity={0.7}>
              <Text style={s.receiptIcon}>🖨️</Text>
              <Text style={s.receiptText}>Preview</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleShareReceipt} style={s.shareBtn} activeOpacity={0.7}>
              <Text style={s.receiptIcon}>📤</Text>
              <Text style={s.shareText}>Share PDF</Text>
            </TouchableOpacity>
          </View>
        </View>

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/* ─── Breakdown Chip ─── */
function BreakdownItem({ label, amount, color }: { label: string; amount: number; color: string }) {
  return (
    <View style={[bi.chip, { borderColor: color + '30', backgroundColor: color + '08' }]}>
      <View style={[bi.dot, { backgroundColor: color }]} />
      <Text style={bi.label}>{label}</Text>
      <Text style={[bi.amount, { color }]}>₹{amount.toLocaleString('en-IN')}</Text>
    </View>
  );
}
const bi = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5, borderWidth: 1 },
  dot: { width: 6, height: 6, borderRadius: 3, marginRight: 5 },
  label: { fontSize: 11, color: COLORS.textLight, marginRight: 4 },
  amount: { fontSize: 12, fontWeight: '700' },
});

/* ─── Reusable Section Card ─── */
function SectionCard({ title, icon, color, subtitle, children }: {
  title: string; icon: string; color: string; subtitle?: string; children: React.ReactNode;
}) {
  return (
    <Card style={sc.card}>
      <Card.Content>
        <View style={sc.header}>
          <View style={[sc.badge, { backgroundColor: color + '18' }]}>
            <Text style={[sc.badgeText, { color }]}>{icon}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={sc.title}>{title}</Text>
            {subtitle && <Text style={sc.subtitle}>{subtitle}</Text>}
          </View>
        </View>
        <View style={sc.body}>{children}</View>
      </Card.Content>
    </Card>
  );
}

const sc = StyleSheet.create({
  card: { backgroundColor: COLORS.card, borderRadius: 16, marginBottom: 12, elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  badge: { width: 32, height: 32, borderRadius: 8, justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  badgeText: { fontSize: 14, fontWeight: '800' },
  title: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  subtitle: { fontSize: 12, color: COLORS.textLight, marginTop: 1 },
  body: {},
});

/* ─── Amount Row ─── */
function AmountRow({ label, value, onChange, highlight, dimLabel, readOnly }: {
  label: string; value: string; onChange?: (v: string) => void; highlight?: boolean; dimLabel?: boolean; readOnly?: boolean;
}) {
  const editable = !!onChange && !readOnly;
  const displayValue = parseFloat(value || '0');
  return (
    <View style={[ar.row, highlight && !readOnly && ar.highlightRow, readOnly && ar.readOnlyRow]}>
      <Text style={[ar.label, dimLabel && ar.dimLabel, readOnly && ar.readOnlyLabel]}>{label}</Text>
      {editable ? (
        <TextInput
          value={value}
          onChangeText={(v) => onChange!(v.replace(/[^0-9.]/g, ''))}
          mode="flat"
          keyboardType="numeric"
          style={[ar.input, highlight && ar.highlightInput]}
          dense
          underlineColor="transparent"
          activeUnderlineColor={COLORS.secondary}
        />
      ) : (
        <Text style={[ar.readOnlyValue, highlight && ar.highlightReadOnly, dimLabel && ar.dimValue]}>
          ₹ {displayValue.toLocaleString('en-IN')}
        </Text>
      )}
    </View>
  );
}

const ar = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4, minHeight: 42 },
  highlightRow: { backgroundColor: COLORS.secondary + '08', borderRadius: 10, paddingHorizontal: 12, marginHorizontal: -12, marginBottom: 4 },
  readOnlyRow: { paddingVertical: 6 },
  label: { fontSize: 14, color: COLORS.text, flex: 1 },
  dimLabel: { color: COLORS.textLight },
  readOnlyLabel: { color: COLORS.textLight, fontSize: 13 },
  input: { width: 110, textAlign: 'right', backgroundColor: 'transparent', fontSize: 15, fontWeight: '600' },
  highlightInput: { fontSize: 18, fontWeight: '700' },
  readOnlyValue: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  highlightReadOnly: { fontSize: 18, fontWeight: '800', color: COLORS.secondary },
  dimValue: { fontSize: 13, fontWeight: '500', color: COLORS.textLight },
});

/* ─── Main Styles ─── */
const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  scroll: { padding: 16, paddingBottom: 40 },

  // Profile
  profileCard: { backgroundColor: COLORS.card, borderRadius: 20, marginBottom: 16, overflow: 'hidden', elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8 },
  profileHeader: { flexDirection: 'row', padding: 16, alignItems: 'flex-start' },
  profileAvatar: { width: 52, height: 52, borderRadius: 16, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', marginRight: 14 },
  profileAvatarText: { fontSize: 22, fontWeight: 'bold', color: '#fff' },
  profileInfo: { flex: 1, paddingTop: 2 },
  profileName: { fontSize: 20, fontWeight: '800', color: COLORS.text, letterSpacing: -0.3 },
  profileMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  profileChip: { backgroundColor: COLORS.background, height: 28 },
  profileChipText: { fontSize: 12, color: COLORS.textLight },
  roleChip: { backgroundColor: COLORS.secondary + '15', alignSelf: 'flex-start', marginTop: 6 },
  roleChipText: { fontSize: 11, color: COLORS.secondary, fontWeight: '700' },
  profileActions: { flexDirection: 'column', marginLeft: 4 },
  profileActionBtn: { margin: 0, width: 32, height: 32 },

  // Edit
  editForm: { flex: 1 },
  editInput: { marginBottom: 6, backgroundColor: COLORS.card },
  editBtns: { flexDirection: 'row', gap: 8, marginTop: 4 },
  editSaveBtn: { borderRadius: 8 },

  // Month
  monthSection: { marginBottom: 16 },

  // Spacing
  spacerSm: { height: 6 },

  // Hints
  noLoanHint: { fontSize: 12, color: COLORS.textLight, fontStyle: 'italic', marginTop: 4, textAlign: 'center' },
  noExtraHint: { fontSize: 11, color: COLORS.textLight, fontStyle: 'italic', marginTop: 4 },

  // Advance Share Payment
  advanceSection: { backgroundColor: COLORS.warning + '08', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: COLORS.warning + '25' },
  advanceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  advanceLabel: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  advanceStepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border },
  stepperBtn: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
  stepperBtnDisabled: { opacity: 0.3 },
  stepperText: { fontSize: 20, fontWeight: '700', color: COLORS.primary },
  stepperTextDisabled: { color: COLORS.textLight },
  stepperValue: { width: 44, height: 40, justifyContent: 'center', alignItems: 'center', borderLeftWidth: 1, borderRightWidth: 1, borderColor: COLORS.border },
  stepperValueText: { fontSize: 18, fontWeight: '800', color: COLORS.warning },
  advanceHint: { fontSize: 11, color: COLORS.textLight, marginBottom: 10 },
  advanceCalc: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  advanceCalcText: { fontSize: 13, color: COLORS.textLight },
  advanceCalcResult: { fontSize: 16, fontWeight: '800', color: COLORS.warning },

  // Other Payments
  otherSection: { marginTop: 12, backgroundColor: COLORS.background, borderRadius: 12, padding: 12 },
  otherHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  otherTitle: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  otherTotal: { fontSize: 13, fontWeight: '700', color: COLORS.warning },
  otherItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 4 },
  otherDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.warning, marginRight: 8 },
  otherItemName: { flex: 1, fontSize: 13, color: COLORS.text },
  otherItemAmt: { fontSize: 13, fontWeight: '600', color: COLORS.text, marginRight: 4 },
  otherRemove: { width: 24, height: 24, borderRadius: 12, backgroundColor: COLORS.danger + '12', justifyContent: 'center', alignItems: 'center' },
  otherRemoveText: { fontSize: 12, color: COLORS.danger, fontWeight: '600' },
  otherAdd: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, borderTopWidth: 1, borderTopColor: COLORS.border + '60', paddingTop: 8 },
  otherAddName: { flex: 2, backgroundColor: 'transparent', fontSize: 13 },
  otherAddAmt: { flex: 1, backgroundColor: 'transparent', fontSize: 13 },
  otherAddBtn: { backgroundColor: COLORS.success, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  otherAddBtnDisabled: { opacity: 0.4 },
  otherAddBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },

  // Details section
  fieldLabel: { fontSize: 12, fontWeight: '600', color: COLORS.textLight, textTransform: 'uppercase', letterSpacing: 0.5 },
  paymentTypeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: COLORS.background, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, marginTop: 4 },
  paymentTypeText: { fontSize: 14, color: COLORS.text, fontWeight: '500' },
  paymentTypeArrow: { fontSize: 10, color: COLORS.textLight },
  remarksInput: { backgroundColor: 'transparent', fontSize: 14, marginTop: 4, paddingHorizontal: 0 },

  // Bottom Card (Total + Actions)
  bottomCard: {
    backgroundColor: COLORS.card, borderRadius: 20, padding: 20, marginTop: 4,
    elevation: 6, shadowColor: '#000', shadowOffset: { width: 0, height: -2 }, shadowOpacity: 0.12, shadowRadius: 12,
    borderWidth: 1, borderColor: COLORS.primary + '10',
  },
  totalSection: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  totalLabel: { fontSize: 11, fontWeight: '800', color: COLORS.textLight, letterSpacing: 1.5 },
  totalAmount: { fontSize: 30, fontWeight: '900', color: COLORS.primary },
  breakdownGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
  actionDivider: { height: 1, backgroundColor: COLORS.border, marginVertical: 14 },

  // Messages
  errorBanner: { backgroundColor: COLORS.danger + '12', borderRadius: 8, padding: 8, alignItems: 'center', marginBottom: 8 },
  errorText: { color: COLORS.danger, fontWeight: '600', fontSize: 13 },
  successBanner: { backgroundColor: COLORS.success + '12', borderRadius: 8, padding: 8, alignItems: 'center', marginBottom: 8 },
  successText: { color: COLORS.success, fontWeight: '700', fontSize: 13 },

  // Save Button
  saveButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    borderRadius: 10, paddingVertical: 10, marginBottom: 10, borderWidth: 1.5,
  },
  saveButtonDisabled: {
    backgroundColor: COLORS.border + '30', borderColor: COLORS.border,
  },
  saveButtonActive: {
    backgroundColor: COLORS.success, borderColor: COLORS.success,
  },
  saveDot: {
    width: 7, height: 7, borderRadius: 4, backgroundColor: '#fff', marginRight: 8, opacity: 0.9,
  },
  saveText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  saveTextDisabled: { color: COLORS.textLight },

  // Receipt buttons
  receiptRow: { flexDirection: 'row', gap: 10 },
  receiptBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.secondary + '12', borderRadius: 12, paddingVertical: 12,
    borderWidth: 1, borderColor: COLORS.secondary + '30',
  },
  shareBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.success + '12', borderRadius: 12, paddingVertical: 12,
    borderWidth: 1, borderColor: COLORS.success + '30',
  },
  receiptIcon: { fontSize: 16, marginRight: 6 },
  receiptText: { fontSize: 13, fontWeight: '700', color: COLORS.secondary },
  shareText: { fontSize: 13, fontWeight: '700', color: COLORS.success },
});
