import React, { useEffect, useState, useRef } from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Alert, TouchableOpacity, Animated, ActivityIndicator, Modal } from 'react-native';
import { Text, TextInput, Button, Card, Divider, IconButton, HelperText, Chip } from 'react-native-paper';
import { useLocalSearchParams, router } from 'expo-router';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useSociety } from '../../../src/providers/SocietyProvider';
import { pdfService } from '../../../src/services/pdf.service';
import { memberService } from '../../../src/services/member.service';
import { monthlyDataService, SaveMonthlyDataInput } from '../../../src/services/monthly-data.service';
import { loanService } from '../../../src/services/loan.service';
import { MonthSelector } from '../../../src/components/common/MonthSelector';
import { COLORS } from '../../../src/lib/constants';
import type { Member, MonthlyData } from '../../../src/types';

export default function MemberDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { currentSociety, isAdmin } = useSociety();
  const [member, setMember] = useState<Member | null>(null);
  const [memberIndex, setMemberIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingMessage, setSavingMessage] = useState('Saving...');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const overlayScale = useRef(new Animated.Value(0.9)).current;

  function showOverlay(message: string) {
    setSavingMessage(message);
    setSaving(true);
    setError('');
    overlayOpacity.setValue(0);
    overlayScale.setValue(0.9);
    Animated.parallel([
      Animated.timing(overlayOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
      Animated.spring(overlayScale, { toValue: 1, useNativeDriver: true, tension: 80, friction: 10 }),
    ]).start();
  }

  function hideOverlay(success?: string) {
    Animated.timing(overlayOpacity, { toValue: 0, duration: 150, useNativeDriver: true }).start(() => {
      setSaving(false);
      if (success) {
        setSuccessMsg(success);
        setTimeout(() => setSuccessMsg(''), 2500);
      }
    });
  }

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  // Billing fields
  const [shareAmount, setShareAmount] = useState('0');
  const [normalLoanPayment, setNormalLoanPayment] = useState('0');
  const [normalLoanInterest, setNormalLoanInterest] = useState('0');
  const [specialLoanPayment, setSpecialLoanPayment] = useState('0');
  const [specialLoanInterest, setSpecialLoanInterest] = useState('0');
  // Loan metrics (read-only)
  const [totalTenure, setTotalTenure] = useState(0);
  const [paidMonths, setPaidMonths] = useState(0);
  const [outstandingNormal, setOutstandingNormal] = useState(0);
  const [outstandingSpecial, setOutstandingSpecial] = useState(0);
  const [currentLoanId, setCurrentLoanId] = useState<string | null>(null);
  const [actualTenure, setActualTenure] = useState(0);
  const [fineAmount, setFineAmount] = useState('0');
  // Extra payment state — independent for each type
  const [hasAdvanceShare, setHasAdvanceShare] = useState(false);
  const [hasExtraLoan, setHasExtraLoan] = useState(false);
  const [advanceShareAmount, setAdvanceShareAmount] = useState(0);
  const [extraLoanAmount, setExtraLoanAmount] = useState(0);
  const [isAdvanceShareSaved, setIsAdvanceShareSaved] = useState(false);
  const [isExtraLoanSaved, setIsExtraLoanSaved] = useState(false);
  const [advanceMonths, setAdvanceMonths] = useState(0);
  const [savedAdvanceMonths, setSavedAdvanceMonths] = useState(0);

  const [otherPayments, setOtherPayments] = useState('0');
  const [otherPaymentsList, setOtherPaymentsList] = useState<{ name: string; amount: number }[]>([]);
  const [newOtherName, setNewOtherName] = useState('');
  const [newOtherAmount, setNewOtherAmount] = useState('');
  const [showOtherModal, setShowOtherModal] = useState(false);
  const [otherNameSuggestions, setOtherNameSuggestions] = useState<string[]>([]);
  const [remarks, setRemarks] = useState('');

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
    if (!id || !currentSociety) return;
    setLoading(true);
    const [m, allMembers] = await Promise.all([
      memberService.getMember(id),
      memberService.getMembers(currentSociety.id),
    ]);
    setMember(m);
    if (m) {
      setEditName(m.name); setEditPhone(m.phone); setEditEmail(m.email || '');
      const idx = allMembers.findIndex(x => x.id === m.id);
      setMemberIndex(idx >= 0 ? idx + 1 : 0);
    }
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
      setOtherPayments(String(data.other_payments || 0));
      setTotalTenure(data.total_tenure || 0);
      setPaidMonths(data.paid_months || 0);
      setOutstandingNormal(Number(data.outstanding_normal_balance) || 0);
      setOutstandingSpecial(Number(data.outstanding_special_balance) || 0);
      setCurrentLoanId(data.loan_id || null);
      // Fetch actual tenure from loan record
      if (data.loan_id) {
        const loan = await loanService.getLoan(data.loan_id);
        setActualTenure(loan?.actual_total_tenure || data.total_tenure || 0);
      } else {
        setActualTenure(0);
      }
      setRemarks(data.remarks || '');

      // Parse combined payment_type into independent flags
      const pt = data.payment_type || 'No Extra Payment';
      const hasSavedAdvance = pt.includes('Advance Share Payment');
      const hasSavedExtraLoan = pt.includes('Extra Loan Payment');
      const memberShare = member?.share_amount || 1000;
      const totalExtra = Number(data.extra_payments) || 0;

      if (hasSavedAdvance && hasSavedExtraLoan) {
        const advAmt = memberShare * (data.advance_months || 0);
        const loanAmt = totalExtra - advAmt;
        setAdvanceShareAmount(advAmt);
        setExtraLoanAmount(Math.max(0, loanAmt));
      } else if (hasSavedAdvance) {
        setAdvanceShareAmount(totalExtra);
        setExtraLoanAmount(0);
      } else if (hasSavedExtraLoan) {
        setAdvanceShareAmount(0);
        setExtraLoanAmount(totalExtra);
      } else {
        setAdvanceShareAmount(0);
        setExtraLoanAmount(0);
      }
      setHasAdvanceShare(hasSavedAdvance);
      setHasExtraLoan(hasSavedExtraLoan);
      setIsAdvanceShareSaved(hasSavedAdvance);
      setIsExtraLoanSaved(hasSavedExtraLoan);
      setSavedAdvanceMonths(data.advance_months || 0);
      setAdvanceMonths(data.advance_months || 0);

      const opd = typeof data.other_payments_data === 'string' ? JSON.parse(data.other_payments_data) : data.other_payments_data;
      setOtherPaymentsList(opd || []);
      setSavedSnapshot(makeSnapshot(
        String(data.fine_amount || 0),
        hasSavedAdvance ? (hasSavedExtraLoan ? memberShare * (data.advance_months || 0) : totalExtra) : 0,
        hasSavedExtraLoan ? (hasSavedAdvance ? totalExtra - memberShare * (data.advance_months || 0) : totalExtra) : 0,
        String(data.other_payments || 0), opd || [],
        hasSavedAdvance, hasSavedExtraLoan, data.remarks || ''
      ));
    } else {
      setShareAmount(String(member?.share_amount || 1000));
      setNormalLoanPayment('0'); setNormalLoanInterest('0');
      setSpecialLoanPayment('0'); setSpecialLoanInterest('0');
      setFineAmount('0'); setOtherPayments('0');
      setTotalTenure(0); setPaidMonths(0); setOutstandingNormal(0); setOutstandingSpecial(0);
      setCurrentLoanId(null); setActualTenure(0); setRemarks('');
      setHasAdvanceShare(false); setHasExtraLoan(false);
      setAdvanceShareAmount(0); setExtraLoanAmount(0);
      setIsAdvanceShareSaved(false); setIsExtraLoanSaved(false);
      setAdvanceMonths(0);
      setOtherPaymentsList([]);
      setSavedSnapshot(makeSnapshot('0', 0, 0, '0', [], false, false, ''));
    }
    setIsDirty(false);
  }

  // Normalize values so "0", "", "0.0", "00" all become the same
  function norm(v: string): number { return parseFloat(v) || 0; }

  function makeSnapshot(fine: string, advShareAmt: number, extLoanAmt: number, other: string, otherList: any[], hasAdv: boolean, hasLoan: boolean, rem: string): string {
    return JSON.stringify({
      fine: norm(fine),
      advShareAmt,
      extLoanAmt,
      other: norm(other),
      otherList: otherList.map(i => ({ name: i.name, amount: norm(String(i.amount)) })),
      hasAdv,
      hasLoan,
      rem: rem.trim(),
    });
  }

  function currentSnapshot(): string {
    return makeSnapshot(fineAmount, advanceShareAmount, extraLoanAmount, otherPayments, otherPaymentsList, hasAdvanceShare, hasExtraLoan, remarks);
  }

  // Derived total extra payments
  const extraPaymentsTotal = advanceShareAmount + extraLoanAmount;

  // Check dirty on every render — compare normalized current vs saved
  useEffect(() => {
    if (!savedSnapshot) return;
    const dirty = currentSnapshot() !== savedSnapshot;
    setIsDirty(dirty);
    if (dirty) startPulse();
    else stopPulse();
  }, [fineAmount, advanceShareAmount, extraLoanAmount, otherPayments, otherPaymentsList, hasAdvanceShare, hasExtraLoan, remarks, savedSnapshot]);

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
    setAdvanceShareAmount(num(shareAmount) * clamped);
  }

  const loanSubtotal = num(normalLoanPayment) + num(normalLoanInterest) + num(specialLoanPayment) + num(specialLoanInterest);
  const additionalSubtotal = num(fineAmount) + extraPaymentsTotal + num(otherPayments);
  const total = num(shareAmount) + loanSubtotal + additionalSubtotal;

  // Active loan check — Extra Loan Payment only available when there's outstanding balance
  const hasActiveLoan = loanSubtotal > 0;
  const totalOutstanding = outstandingNormal + outstandingSpecial;

  // Foreclosure detection — check if this month or a prior month was foreclosed
  const isForeclosedMonth = remarks.toLowerCase().includes('foreclosed');
  const isPostForeclosure = !hasActiveLoan && remarks.toLowerCase().includes('loan foreclosed');

  // Auto-reset extra loan if loan is no longer active
  useEffect(() => {
    if (hasExtraLoan && !isExtraLoanSaved && (!hasActiveLoan || totalOutstanding <= 0)) {
      setHasExtraLoan(false);
      setExtraLoanAmount(0);
    }
  }, [hasActiveLoan, totalOutstanding]);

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

    // Extra Loan Payment with partial payment — ask for repayment option
    if (hasExtraLoan && !isExtraLoanSaved && extraLoanAmount > 0 && extraLoanAmount < totalOutstanding && currentLoanId) {
      Alert.alert(
        'Repayment Option',
        `Extra payment of ₹${extraLoanAmount.toLocaleString('en-IN')} will reduce outstanding from ₹${totalOutstanding.toLocaleString('en-IN')} to ₹${(totalOutstanding - extraLoanAmount).toLocaleString('en-IN')}.\n\nHow should future payments be adjusted?`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Reduce Tenure', onPress: () => doSave('reduce_tenure') },
          { text: 'Reduce EMI', onPress: () => doSave('reduce_emi') },
        ]
      );
      return;
    }

    // Extra Loan Payment matching outstanding — foreclosure
    if (hasExtraLoan && !isExtraLoanSaved && extraLoanAmount > 0 && extraLoanAmount >= totalOutstanding && currentLoanId) {
      handleForecloseLoan();
      return;
    }

    await doSave(null);
  }

  async function doSave(extraLoanOption: 'reduce_tenure' | 'reduce_emi' | null) {
    if (!currentSociety || !member) return;
    showOverlay('Saving billing data...');

    // Build payment_type string
    const parts: string[] = [];
    if (hasAdvanceShare && advanceShareAmount > 0) parts.push('Advance Share Payment');
    if (hasExtraLoan && extraLoanAmount > 0) parts.push('Extra Loan Payment');
    const paymentType = parts.length > 0 ? parts.join(' & ') : 'No Extra Payment';
    const totalExtra = advanceShareAmount + extraLoanAmount;

    // Build remarks
    let finalRemarks = remarks.trim();
    if (hasAdvanceShare && !isAdvanceShareSaved && advanceMonths > 0) {
      const advNote = `Advance share payment of ₹${advanceShareAmount.toLocaleString('en-IN')} for ${advanceMonths} months`;
      finalRemarks = finalRemarks ? `${finalRemarks} | ${advNote}` : advNote;
    }
    if (hasExtraLoan && !isExtraLoanSaved && extraLoanAmount > 0 && extraLoanOption) {
      const newOutstanding = totalOutstanding - extraLoanAmount;
      const normalPay = num(normalLoanPayment);
      const remaining = totalTenure - paidMonths;
      if (extraLoanOption === 'reduce_tenure') {
        const newTenure = normalPay > 0 ? Math.ceil(newOutstanding / normalPay) : remaining;
        const note = `Prepayment with Tenure Reduction: ₹${extraLoanAmount.toLocaleString('en-IN')}. New tenure: ${paidMonths + newTenure} months`;
        finalRemarks = finalRemarks ? `${finalRemarks} | ${note}` : note;
      } else {
        const newEMI = remaining > 0 ? Math.round(newOutstanding / remaining) : 0;
        const note = `Prepayment with EMI Reduction: ₹${extraLoanAmount.toLocaleString('en-IN')}. New EMI: ₹${newEMI.toLocaleString('en-IN')}`;
        finalRemarks = finalRemarks ? `${finalRemarks} | ${note}` : note;
      }
    }

    const input: SaveMonthlyDataInput = {
      share_amount: num(shareAmount), normal_loan_payment: num(normalLoanPayment),
      normal_loan_interest: num(normalLoanInterest), special_loan_payment: num(specialLoanPayment),
      special_loan_interest: num(specialLoanInterest), fine_amount: num(fineAmount),
      extra_payments: totalExtra, other_payments: num(otherPayments),
      other_payments_data: otherPaymentsList.length > 0 ? otherPaymentsList : null,
      total_amount: total, payment_type: paymentType,
      advance_months: hasAdvanceShare ? advanceMonths : 0,
      remarks: finalRemarks || undefined,
      loan_id: currentLoanId, loan_status: loanSubtotal > 0 ? 'active' : null,
      total_tenure: totalTenure, paid_months: paidMonths,
      // Reduce outstanding by extra loan amount if new extra loan payment this month
      outstanding_normal_balance: (hasExtraLoan && !isExtraLoanSaved && extraLoanAmount > 0)
        ? Math.max(0, outstandingNormal - Math.min(extraLoanAmount, outstandingNormal))
        : outstandingNormal,
      outstanding_special_balance: (hasExtraLoan && !isExtraLoanSaved && extraLoanAmount > 0)
        ? Math.max(0, outstandingSpecial - Math.max(0, extraLoanAmount - outstandingNormal))
        : outstandingSpecial,
    };
    const { error: e } = await monthlyDataService.saveMonthlyData(currentSociety.id, member.id, year, month, input);
    if (e) { setError(e); hideOverlay(); return; }

    // Process advance share payment — set share_amount=0 for next N months
    if (hasAdvanceShare && !isAdvanceShareSaved && advanceMonths > 0) {
      setSavingMessage('Processing advance months...');
      let curY = year, curM = month;
      for (let i = 0; i < advanceMonths; i++) {
        curM++; if (curM > 12) { curM = 1; curY++; }
        await processAdvanceMonth(currentSociety.id, member.id, curY, curM);
      }
    }

    // Process extra loan payment — recalculate future months
    if (hasExtraLoan && !isExtraLoanSaved && extraLoanAmount > 0 && currentLoanId && extraLoanOption) {
      setSavingMessage('Recalculating loan schedule...');
      await loanService.processExtraLoanPayment(
        currentSociety.id, member.id, currentLoanId, year, month,
        totalOutstanding - extraLoanAmount, extraLoanOption
      );
    }

    setSavedSnapshot(currentSnapshot());
    setIsDirty(false);
    await loadMonthlyData();
    hideOverlay('Saved!');
  }

  /** Set share_amount=0 for an advance-covered month, preserve other fields */
  async function processAdvanceMonth(societyId: string, memberId: string, targetYear: number, targetMonth: number) {
    const existing = await monthlyDataService.getMonthlyData(memberId, targetYear, targetMonth);
    const advRemark = `Advance share payment for this month was paid in ${month}/${year}`;

    if (existing) {
      // Update existing: set share to 0, recalculate total, add remark
      const extraPay = num(String(existing.extra_payments));
      const otherPay = num(String(existing.other_payments));
      const newTotal = 0 + num(String(existing.normal_loan_payment)) + num(String(existing.normal_loan_interest))
        + num(String(existing.special_loan_payment)) + num(String(existing.special_loan_interest))
        + num(String(existing.fine_amount)) + extraPay + otherPay;
      await monthlyDataService.saveMonthlyData(societyId, memberId, targetYear, targetMonth, {
        share_amount: 0,
        normal_loan_payment: num(String(existing.normal_loan_payment)),
        normal_loan_interest: num(String(existing.normal_loan_interest)),
        special_loan_payment: num(String(existing.special_loan_payment)),
        special_loan_interest: num(String(existing.special_loan_interest)),
        fine_amount: num(String(existing.fine_amount)),
        extra_payments: extraPay,
        other_payments: otherPay,
        other_payments_data: existing.other_payments_data as any,
        total_amount: newTotal,
        payment_type: existing.payment_type || 'No Extra Payment',
        remarks: advRemark,
        // Preserve loan fields
        loan_id: existing.loan_id || null,
        loan_status: existing.loan_status || null,
        total_tenure: Number(existing.total_tenure) || 0,
        paid_months: Number(existing.paid_months) || 0,
        outstanding_normal_balance: Number(existing.outstanding_normal_balance) || 0,
        outstanding_special_balance: Number(existing.outstanding_special_balance) || 0,
      });
    } else {
      // Create new record with share=0
      await monthlyDataService.saveMonthlyData(societyId, memberId, targetYear, targetMonth, {
        share_amount: 0,
        normal_loan_payment: 0, normal_loan_interest: 0,
        special_loan_payment: 0, special_loan_interest: 0,
        fine_amount: 0, extra_payments: 0, other_payments: 0,
        total_amount: 0, payment_type: 'No Extra Payment',
        remarks: advRemark,
      });
    }
  }

  /** Revert an advance-covered month: restore share_amount back to member's share */
  async function revertAdvanceMonth(societyId: string, memberId: string, targetYear: number, targetMonth: number) {
    const existing = await monthlyDataService.getMonthlyData(memberId, targetYear, targetMonth);
    if (!existing) return;
    // Only revert if this month was indeed set to 0 due to advance
    const existingRemarks = String(existing.remarks || '');
    if (Number(existing.share_amount) !== 0 && !existingRemarks.toLowerCase().includes('advance share payment')) return;

    const restoredShare = member?.share_amount ?? 1000;
    const newTotal = restoredShare + num(String(existing.normal_loan_payment)) + num(String(existing.normal_loan_interest))
      + num(String(existing.special_loan_payment)) + num(String(existing.special_loan_interest))
      + num(String(existing.fine_amount)) + num(String(existing.extra_payments)) + num(String(existing.other_payments));

    // Remove advance remark
    const cleanRemarks = existingRemarks.replace(/Advance share payment for this month was paid in \d+\/\d+\s*\|?\s*/g, '').replace(/\|\s*$/, '').trim();

    await monthlyDataService.saveMonthlyData(societyId, memberId, targetYear, targetMonth, {
      share_amount: restoredShare,
      normal_loan_payment: num(String(existing.normal_loan_payment)),
      normal_loan_interest: num(String(existing.normal_loan_interest)),
      special_loan_payment: num(String(existing.special_loan_payment)),
      special_loan_interest: num(String(existing.special_loan_interest)),
      fine_amount: num(String(existing.fine_amount)),
      extra_payments: num(String(existing.extra_payments)),
      other_payments: num(String(existing.other_payments)),
      other_payments_data: existing.other_payments_data as any,
      total_amount: newTotal,
      payment_type: existing.payment_type || 'No Extra Payment',
      remarks: cleanRemarks || undefined,
      // Preserve loan fields
      loan_id: existing.loan_id || null,
      loan_status: existing.loan_status || null,
      total_tenure: Number(existing.total_tenure) || 0,
      paid_months: Number(existing.paid_months) || 0,
      outstanding_normal_balance: Number(existing.outstanding_normal_balance) || 0,
      outstanding_special_balance: Number(existing.outstanding_special_balance) || 0,
    });
  }

  async function handleForecloseLoan() {
    if (!currentSociety || !member || !currentLoanId) return;
    const foreclosureAmount = totalOutstanding;
    Alert.alert(
      'Foreclose Loan',
      `This will:\n• Record extra payment of ₹${foreclosureAmount.toLocaleString('en-IN')} for this month\n• Zero out all future loan payments\n• Shorten the loan tenure to ${paidMonths} months\n\nProceed?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Foreclose', style: 'destructive', onPress: async () => {
          showOverlay('Foreclosing loan...');

          // 1. Update local state immediately so UI reflects changes
          setHasExtraLoan(true);
          setExtraLoanAmount(foreclosureAmount);
          setRemarks(`Foreclosed the loan by paying outstanding balance: ₹${foreclosureAmount.toLocaleString('en-IN')}`);

          // 2. Save current month with extra loan payment = outstanding balance
          const fcParts: string[] = [];
          if (hasAdvanceShare && advanceShareAmount > 0) fcParts.push('Advance Share Payment');
          fcParts.push('Extra Loan Payment');
          const fcPaymentType = fcParts.join(' & ');
          const fcTotalExtra = advanceShareAmount + foreclosureAmount;
          const input: SaveMonthlyDataInput = {
            share_amount: num(shareAmount),
            normal_loan_payment: num(normalLoanPayment),
            normal_loan_interest: num(normalLoanInterest),
            special_loan_payment: num(specialLoanPayment),
            special_loan_interest: num(specialLoanInterest),
            fine_amount: num(fineAmount),
            extra_payments: fcTotalExtra,
            other_payments: num(otherPayments),
            other_payments_data: otherPaymentsList.length > 0 ? otherPaymentsList : null,
            total_amount: num(shareAmount) + loanSubtotal + num(fineAmount) + fcTotalExtra + num(otherPayments),
            payment_type: fcPaymentType,
            remarks: `Foreclosed the loan by paying outstanding balance: ₹${foreclosureAmount.toLocaleString('en-IN')}`,
            loan_id: currentLoanId, loan_status: 'active',
            total_tenure: totalTenure, paid_months: paidMonths,
            outstanding_normal_balance: 0, outstanding_special_balance: 0,
          };
          const { error: saveErr } = await monthlyDataService.saveMonthlyData(currentSociety.id, member.id, year, month, input);
          if (saveErr) { setError(saveErr); hideOverlay(); return; }

          // 3. Process foreclosure — zero out future months, shorten tenure
          setSavingMessage('Zeroing future loan payments...');
          const { error: fcErr } = await loanService.forecloseLoan(
            currentSociety.id, currentLoanId, member.id, year, month, paidMonths
          );
          if (fcErr) { setError(fcErr); hideOverlay(); return; }

          // 4. Update local state to reflect foreclosure
          setOutstandingNormal(0);
          setOutstandingSpecial(0);

          await loadMonthlyData();
          hideOverlay('Loan foreclosed!');
        }},
      ]
    );
  }

  function fallbackMonthlyData(m: Member): MonthlyData {
    return {
      id: '', society_id: currentSociety!.id, member_id: m.id, year, month,
      loan_id: null, loan_status: 'inactive', flag: 'Y',
      share_amount: m.share_amount, normal_loan_payment: 0, normal_loan_interest: 0,
      special_loan_payment: 0, special_loan_interest: 0, total_tenure: 0, paid_months: 0,
      outstanding_normal_balance: 0, outstanding_special_balance: 0,
      fine_amount: 0, extra_payments: 0, other_payments: 0, other_payments_data: null,
      total_amount: m.share_amount, payment_type: '', remarks: null,
      payment_date: null, due_date: null, advance_months: null,
      advance_start_month: null, advance_start_year: null,
      effective_from: '', effective_to: null, created_at: '', updated_at: '',
    };
  }

  async function getGuaranteeNames(memberId: string): Promise<{ normal?: string; special?: string }> {
    try {
      const activeLoans = await loanService.getActiveLoansForPeriod(memberId, year, month);
      const normal = activeLoans.find(l => l.loan_type === 'normal')?.guarantee_name || undefined;
      const special = activeLoans.find(l => l.loan_type === 'special')?.guarantee_name || undefined;
      return { normal, special };
    } catch { return {}; }
  }

  async function handlePreviewReceipt() {
    if (!currentSociety || !member) return;
    try {
      const [data, guarantees] = await Promise.all([
        monthlyDataService.getMonthlyData(member.id, year, month),
        getGuaranteeNames(member.id),
      ]);
      const html = pdfService.generateReceiptHTML(currentSociety, member, data || fallbackMonthlyData(member), 'english', 1, guarantees.normal, guarantees.special);
      await Print.printAsync({ html });
    } catch (err: any) { Alert.alert('Error', err.message); }
  }

  async function handleShareReceipt() {
    if (!currentSociety || !member) return;
    try {
      const [data, guarantees] = await Promise.all([
        monthlyDataService.getMonthlyData(member.id, year, month),
        getGuaranteeNames(member.id),
      ]);
      const html = pdfService.generateReceiptHTML(currentSociety, member, data || fallbackMonthlyData(member), 'english', 1, guarantees.normal, guarantees.special);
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
        <View style={s.profileCard}>
          {/* Banner */}
          <View style={s.profileBanner}>
            {isAdmin && !editMode && (
              <View style={s.profileBannerActions}>
                <TouchableOpacity onPress={() => setEditMode(true)} style={s.profileEditBtn}>
                  <IconButton icon="pencil" size={15} iconColor="#fff" style={{ margin: 0 }} />
                </TouchableOpacity>
                <TouchableOpacity onPress={handleDeleteMember} style={s.profileDeleteBtn}>
                  <IconButton icon="delete-outline" size={15} iconColor="#fff" style={{ margin: 0 }} />
                </TouchableOpacity>
              </View>
            )}
          </View>
          {/* Avatar overlapping banner */}
          <View style={s.profileAvatarWrap}>
            <View style={s.profileAvatar}>
              <Text style={s.profileAvatarText}>
                {member.name.split(' ').map(w => w[0]?.toUpperCase()).filter(Boolean).slice(0, 2).join('')}
              </Text>
            </View>
          </View>
          {/* Body */}
          <View style={s.profileBody}>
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
              <>
                {memberIndex > 0 && (
                  <View style={s.profileIdBadge}>
                    <Text style={s.profileIdText}>#{memberIndex}</Text>
                  </View>
                )}
                <Text style={s.profileName}>{member.name}</Text>
                <View style={s.profileMeta}>
                  <View style={s.profileMetaItem}>
                    <Text style={s.profileMetaIcon}>📞</Text>
                    <Text style={s.profileMetaText}>{member.phone}</Text>
                  </View>
                  {member.email ? (
                    <View style={s.profileMetaItem}>
                      <Text style={s.profileMetaIcon}>✉️</Text>
                      <Text style={s.profileMetaText}>{member.email}</Text>
                    </View>
                  ) : null}
                </View>
                {member.is_committee_member && (
                  <View style={s.profileRoleBadge}>
                    <Text style={s.profileRoleText}>{member.member_type}</Text>
                  </View>
                )}
              </>
            )}
          </View>
        </View>

        {/* ─── Billing Section Divider ─── */}
        <View style={s.billingDivider}>
          <View style={s.billingDividerLine} />
          <Text style={s.billingDividerText}>Monthly Billing</Text>
          <View style={s.billingDividerLine} />
        </View>

        {/* ─── Month Selector + Receipt Actions ─── */}
        <View style={s.monthReceiptRow}>
          <TouchableOpacity onPress={handlePreviewReceipt} style={s.actionBtnLeft} activeOpacity={0.7}>
            <IconButton icon="printer" size={14} iconColor="#fff" style={{ margin: 0 }} />
          </TouchableOpacity>
          <View style={s.monthSelectorWrap}>
            <MonthSelector year={year} month={month} onChange={(y, m) => { setYear(y); setMonth(m); }} />
          </View>
          <TouchableOpacity onPress={handleShareReceipt} style={s.actionBtnRight} activeOpacity={0.7}>
            <IconButton icon="share-variant" size={14} iconColor="#fff" style={{ margin: 0 }} />
          </TouchableOpacity>
        </View>

        {/* ─── SECTION 1: Share Amount (read-only, from member record) ─── */}
        <SectionCard title="Share" icon="S" color={COLORS.secondary}>
          <AmountRow label="Share Amount" value={shareAmount} highlight readOnly />
        </SectionCard>

        {/* ─── SECTION 2: Loan Payments (read-only, auto-populated from loan data) ─── */}
        <SectionCard
          title="Loan Payments"
          icon="L"
          color={(isForeclosedMonth || isPostForeclosure) ? COLORS.success : hasActiveLoan ? '#9b59b6' : COLORS.textLight}
          subtitle={loanSubtotal > 0 ? `Subtotal: ₹${loanSubtotal.toLocaleString('en-IN')}` : (isForeclosedMonth || isPostForeclosure) ? 'Loan Foreclosed' : 'No active loans'}
          badge={(isForeclosedMonth || isPostForeclosure) ? 'FORECLOSED' : hasActiveLoan ? 'ACTIVE' : 'NO LOAN'}
          badgeColor={(isForeclosedMonth || isPostForeclosure) ? COLORS.success : hasActiveLoan ? '#9b59b6' : COLORS.textLight}
        >
          {loanSubtotal > 0 ? (
            <>
              {/* Foreclose bar */}
              {isAdmin && totalOutstanding > 0 && currentLoanId && (
                <TouchableOpacity onPress={handleForecloseLoan} style={s.forecloseBar} activeOpacity={0.7}>
                  <Text style={s.forecloseBarIcon}>⚡</Text>
                  <Text style={s.forecloseBarText}>Foreclose</Text>
                  <Text style={s.forecloseBarAmt}>₹{totalOutstanding.toLocaleString('en-IN')}</Text>
                </TouchableOpacity>
              )}
              {/* Loan metrics strip */}
              <View style={s.loanMetrics}>
                <View style={s.loanMetricItem}>
                  <Text style={s.loanMetricValue}>{paidMonths}/{totalTenure}</Text>
                  <Text style={s.loanMetricLabel}>Months</Text>
                  {actualTenure > 0 && actualTenure !== totalTenure && (
                    <Text style={s.loanMetricActual}>of {actualTenure} original</Text>
                  )}
                </View>
                <View style={s.loanMetricDivider} />
                <View style={s.loanMetricItem}>
                  <Text style={s.loanMetricValue}>{totalTenure - paidMonths}</Text>
                  <Text style={s.loanMetricLabel}>Remaining</Text>
                </View>
                <View style={s.loanMetricDivider} />
                <View style={s.loanMetricItem}>
                  <Text style={[s.loanMetricValue, (outstandingNormal + outstandingSpecial) > 0 && { color: COLORS.danger }]}>
                    ₹{(outstandingNormal + outstandingSpecial).toLocaleString('en-IN')}
                  </Text>
                  <Text style={s.loanMetricLabel}>Outstanding</Text>
                </View>
              </View>

              {/* Payment grid 2×2 */}
              <View style={s.loanGrid}>
                <View style={s.loanGridCell}>
                  <Text style={s.loanGridLabel}>Normal Loan</Text>
                  <Text style={s.loanGridVal}>₹{parseFloat(normalLoanPayment || '0').toLocaleString('en-IN')}</Text>
                </View>
                <View style={s.loanGridCell}>
                  <Text style={s.loanGridLabel}>N. Interest</Text>
                  <Text style={[s.loanGridVal, s.loanGridDim]}>₹{parseFloat(normalLoanInterest || '0').toLocaleString('en-IN')}</Text>
                </View>
                <View style={s.loanGridCell}>
                  <Text style={s.loanGridLabel}>Special Loan</Text>
                  <Text style={s.loanGridVal}>₹{parseFloat(specialLoanPayment || '0').toLocaleString('en-IN')}</Text>
                </View>
                <View style={s.loanGridCell}>
                  <Text style={s.loanGridLabel}>S. Interest</Text>
                  <Text style={[s.loanGridVal, s.loanGridDim]}>₹{parseFloat(specialLoanInterest || '0').toLocaleString('en-IN')}</Text>
                </View>
              </View>

            </>
          ) : isForeclosedMonth ? (
            <View style={s.foreclosedBanner}>
              <Text style={s.foreclosedIcon}>✓</Text>
              <View>
                <Text style={s.foreclosedTitle}>Loan Foreclosed</Text>
                <Text style={s.foreclosedSubtext}>Outstanding balance was paid off this month</Text>
              </View>
            </View>
          ) : isPostForeclosure ? (
            <View style={s.postForeclosureBanner}>
              <Text style={s.postForeclosureIcon}>✓</Text>
              <Text style={s.postForeclosureText}>Loan was foreclosed in a prior month</Text>
            </View>
          ) : null}
        </SectionCard>

        {/* ─── SECTION 3: Fine ─── */}
        <SectionCard title="Fine" icon="!" color={COLORS.danger}>
          <AmountRow label="Fine Amount" value={fineAmount} onChange={isAdmin ? setFineAmount : undefined} />
        </SectionCard>

        {/* ─── SECTION 4: Extra Payments (independent cards) ─── */}
        <SectionCard
          title="Extra Payments"
          icon="E"
          color={COLORS.warning}
          subtitle={extraPaymentsTotal > 0 ? `Total: ₹${extraPaymentsTotal.toLocaleString('en-IN')}` : undefined}
        >
          {/* ── Advance Share Payment Card ── */}
          <View style={s.extraCard}>
            <View style={s.extraCardHeader}>
              <View style={[s.extraCardDot, { backgroundColor: COLORS.warning }]} />
              <Text style={s.extraCardTitle}>Advance Share Payment</Text>
            </View>

            {!hasAdvanceShare ? (
              // Not added — show Add button
              isAdmin ? (
                <TouchableOpacity
                  onPress={() => { setHasAdvanceShare(true); setAdvanceMonths(0); setAdvanceShareAmount(0); }}
                  style={s.addExtraBtn}
                  activeOpacity={0.7}
                >
                  <Text style={s.addExtraBtnText}>+ Add Advance Share Payment</Text>
                </TouchableOpacity>
              ) : (
                <Text style={s.noExtraHint}>No advance share payment</Text>
              )
            ) : isAdvanceShareSaved ? (
              // Saved — locked card with Revert
              <View style={s.lockedPayment}>
                <Text style={s.lockedIcon}>🔒</Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.lockedTitle}>{savedAdvanceMonths} months</Text>
                  <Text style={s.lockedAmount}>₹{advanceShareAmount.toLocaleString('en-IN')}</Text>
                </View>
                {isAdmin && (
                  <TouchableOpacity
                    onPress={() => {
                      Alert.alert(
                        'Revert Advance Share',
                        `This will restore share amount back to ₹${member?.share_amount || 1000} for the ${savedAdvanceMonths} advance months.\n\nProceed?`,
                        [
                          { text: 'Cancel', style: 'cancel' },
                          { text: 'Revert', style: 'destructive', onPress: async () => {
                            showOverlay('Restoring advance months...');
                            // Revert future months
                            if (savedAdvanceMonths > 0) {
                              let curY = year, curM = month;
                              for (let i = 0; i < savedAdvanceMonths; i++) {
                                curM++; if (curM > 12) { curM = 1; curY++; }
                                await revertAdvanceMonth(currentSociety!.id, member!.id, curY, curM);
                              }
                            }
                            // Update state and save
                            setSavingMessage('Saving changes...');
                            setHasAdvanceShare(false);
                            setAdvanceShareAmount(0);
                            setAdvanceMonths(0);
                            setIsAdvanceShareSaved(false);

                            // Strip advance share remark from current remarks
                            const cleanedRemarks = remarks
                              .replace(/\s*\|\s*Advance share payment of ₹[\d,]+ for \d+ months/g, '')
                              .replace(/Advance share payment of ₹[\d,]+ for \d+ months\s*\|?\s*/g, '')
                              .trim();
                            setRemarks(cleanedRemarks);

                            // Build updated payment_type
                            const newParts: string[] = [];
                            if (hasExtraLoan && extraLoanAmount > 0) newParts.push('Extra Loan Payment');
                            const newPaymentType = newParts.length > 0 ? newParts.join(' & ') : 'No Extra Payment';

                            const input: SaveMonthlyDataInput = {
                              share_amount: num(shareAmount), normal_loan_payment: num(normalLoanPayment),
                              normal_loan_interest: num(normalLoanInterest), special_loan_payment: num(specialLoanPayment),
                              special_loan_interest: num(specialLoanInterest), fine_amount: num(fineAmount),
                              extra_payments: extraLoanAmount, other_payments: num(otherPayments),
                              other_payments_data: otherPaymentsList.length > 0 ? otherPaymentsList : null,
                              total_amount: num(shareAmount) + loanSubtotal + num(fineAmount) + extraLoanAmount + num(otherPayments),
                              payment_type: newPaymentType, remarks: cleanedRemarks || undefined,
                              advance_months: 0,
                              loan_id: currentLoanId, loan_status: loanSubtotal > 0 ? 'active' : null,
                              total_tenure: totalTenure, paid_months: paidMonths,
                              outstanding_normal_balance: outstandingNormal, outstanding_special_balance: outstandingSpecial,
                            };
                            const { error: e } = await monthlyDataService.saveMonthlyData(currentSociety!.id, member!.id, year, month, input);
                            if (e) { setError(e); hideOverlay(); return; }
                            await loadMonthlyData();
                            hideOverlay('Advance share reverted!');
                          }},
                        ]
                      );
                    }}
                    style={s.revertBtn}
                    activeOpacity={0.7}
                  >
                    <Text style={s.revertBtnText}>↩ Revert</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              // New — editable stepper
              <View style={s.advanceSection}>
                <View style={s.advanceRow}>
                  <Text style={s.advanceLabel}>Advance Months</Text>
                  <View style={s.advanceStepper}>
                    <TouchableOpacity onPress={() => handleAdvanceMonthsChange(advanceMonths - 1)} style={[s.stepperBtn, advanceMonths <= 0 && s.stepperBtnDisabled]} disabled={advanceMonths <= 0}>
                      <Text style={[s.stepperText, advanceMonths <= 0 && s.stepperTextDisabled]}>−</Text>
                    </TouchableOpacity>
                    <View style={s.stepperValue}><Text style={s.stepperValueText}>{advanceMonths}</Text></View>
                    <TouchableOpacity onPress={() => handleAdvanceMonthsChange(advanceMonths + 1)} style={[s.stepperBtn, advanceMonths >= maxAdvanceMonths && s.stepperBtnDisabled]} disabled={advanceMonths >= maxAdvanceMonths}>
                      <Text style={[s.stepperText, advanceMonths >= maxAdvanceMonths && s.stepperTextDisabled]}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>
                <Text style={s.advanceHint}>Max {maxAdvanceMonths} months (until FY end month {currentSociety?.financial_year_end_month ?? 3})</Text>
                <View style={s.advanceCalc}>
                  <Text style={s.advanceCalcText}>₹{num(shareAmount).toLocaleString('en-IN')} × {advanceMonths} months</Text>
                  <Text style={s.advanceCalcResult}>= ₹{advanceShareAmount.toLocaleString('en-IN')}</Text>
                </View>
                {isAdmin && (
                  <TouchableOpacity onPress={() => { setHasAdvanceShare(false); setAdvanceShareAmount(0); setAdvanceMonths(0); }} style={s.cancelExtraBtn} activeOpacity={0.7}>
                    <Text style={s.cancelExtraBtnText}>Cancel</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>

          {/* ── Extra Loan Payment Card ── */}
          {(hasActiveLoan && totalOutstanding > 0) || hasExtraLoan ? (
            <View style={[s.extraCard, { marginTop: 8 }]}>
              <View style={s.extraCardHeader}>
                <View style={[s.extraCardDot, { backgroundColor: '#9b59b6' }]} />
                <Text style={s.extraCardTitle}>Extra Loan Payment</Text>
              </View>

              {!hasExtraLoan ? (
                // Not added — show Add button
                isAdmin ? (
                  <TouchableOpacity
                    onPress={() => { setHasExtraLoan(true); setExtraLoanAmount(0); }}
                    style={s.addExtraBtn}
                    activeOpacity={0.7}
                  >
                    <Text style={s.addExtraBtnText}>+ Add Extra Loan Payment</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={s.noExtraHint}>No extra loan payment</Text>
                )
              ) : isExtraLoanSaved ? (
                // Saved — locked card with Revert
                <View style={s.lockedPayment}>
                  <Text style={s.lockedIcon}>🔒</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.lockedTitle}>Extra Loan Payment</Text>
                    <Text style={s.lockedAmount}>₹{extraLoanAmount.toLocaleString('en-IN')}</Text>
                  </View>
                  {isAdmin && (
                    <TouchableOpacity
                      onPress={() => {
                        Alert.alert(
                          'Revert Extra Loan Payment',
                          'This will restore the original loan schedule (recalculate future months).\n\nProceed?',
                          [
                            { text: 'Cancel', style: 'cancel' },
                            { text: 'Revert', style: 'destructive', onPress: async () => {
                              showOverlay('Recalculating loan schedule...');
                              // 1. Revert — only recalculates from this month forward using prev month's state
                              if (currentLoanId) {
                                const { error: rvErr } = await loanService.revertExtraLoanPayment(
                                  currentSociety!.id, member!.id, currentLoanId, year, month
                                );
                                if (rvErr) { setError(rvErr); hideOverlay(); return; }
                              }

                              // 2. Load fresh loan data after recalculation
                              setSavingMessage('Saving changes...');
                              const freshData = await monthlyDataService.getMonthlyData(member!.id, year, month);

                              // 3. Strip extra loan remark from current remarks
                              const cleanedRemarks = remarks
                                .replace(/\s*\|\s*Prepayment with (?:Tenure Reduction|EMI Reduction): ₹[\d,]+\.[^|]*/g, '')
                                .replace(/Prepayment with (?:Tenure Reduction|EMI Reduction): ₹[\d,]+\.[^|]*\s*\|?\s*/g, '')
                                .trim();

                              // 4. Save current month — clear extra loan, preserve fresh loan fields
                              setHasExtraLoan(false);
                              setExtraLoanAmount(0);
                              setIsExtraLoanSaved(false);
                              setRemarks(cleanedRemarks);

                              const newParts: string[] = [];
                              if (hasAdvanceShare && advanceShareAmount > 0) newParts.push('Advance Share Payment');
                              const newPaymentType = newParts.length > 0 ? newParts.join(' & ') : 'No Extra Payment';

                              const input: SaveMonthlyDataInput = {
                                share_amount: num(shareAmount), normal_loan_payment: freshData ? Number(freshData.normal_loan_payment) : num(normalLoanPayment),
                                normal_loan_interest: freshData ? Number(freshData.normal_loan_interest) : num(normalLoanInterest),
                                special_loan_payment: freshData ? Number(freshData.special_loan_payment) : num(specialLoanPayment),
                                special_loan_interest: freshData ? Number(freshData.special_loan_interest) : num(specialLoanInterest),
                                fine_amount: num(fineAmount),
                                extra_payments: advanceShareAmount, other_payments: num(otherPayments),
                                other_payments_data: otherPaymentsList.length > 0 ? otherPaymentsList : null,
                                total_amount: num(shareAmount)
                                  + (freshData ? Number(freshData.normal_loan_payment) + Number(freshData.normal_loan_interest) + Number(freshData.special_loan_payment) + Number(freshData.special_loan_interest) : loanSubtotal)
                                  + num(fineAmount) + advanceShareAmount + num(otherPayments),
                                payment_type: newPaymentType, remarks: cleanedRemarks || undefined,
                                advance_months: hasAdvanceShare ? savedAdvanceMonths : 0,
                                loan_id: currentLoanId, loan_status: freshData?.loan_status || (loanSubtotal > 0 ? 'active' : null),
                                total_tenure: freshData?.total_tenure || totalTenure,
                                paid_months: freshData?.paid_months || paidMonths,
                                outstanding_normal_balance: Number(freshData?.outstanding_normal_balance) || 0,
                                outstanding_special_balance: Number(freshData?.outstanding_special_balance) || 0,
                              };
                              const { error: e } = await monthlyDataService.saveMonthlyData(currentSociety!.id, member!.id, year, month, input);
                              if (e) { setError(e); hideOverlay(); return; }
                              await loadMonthlyData();
                              hideOverlay('Extra loan payment reverted!');
                            }},
                          ]
                        );
                      }}
                      style={s.revertBtn}
                      activeOpacity={0.7}
                    >
                      <Text style={s.revertBtnText}>↩ Revert</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ) : (
                // New — editable amount with balance tracker
                <View>
                  <AmountRow label="Extra Payment Amount" value={String(extraLoanAmount)} onChange={isAdmin ? (v) => setExtraLoanAmount(num(v)) : undefined} highlight={extraLoanAmount > 0} />
                  <View style={s.balanceTracker}>
                    <View style={s.balanceItem}>
                      <Text style={s.balanceLabel}>Outstanding</Text>
                      <Text style={s.balanceValue}>₹{totalOutstanding.toLocaleString('en-IN')}</Text>
                    </View>
                    <Text style={s.balanceArrow}>→</Text>
                    <View style={s.balanceItem}>
                      <Text style={s.balanceLabel}>After Payment</Text>
                      <Text style={[s.balanceAfter, (totalOutstanding - extraLoanAmount) <= 0 && s.balanceCleared, extraLoanAmount > totalOutstanding && s.balanceOverpay]}>
                        ₹{Math.max(0, totalOutstanding - extraLoanAmount).toLocaleString('en-IN')}
                      </Text>
                    </View>
                  </View>
                  {extraLoanAmount > totalOutstanding && totalOutstanding > 0 && (
                    <Text style={s.overPayWarn}>Exceeds outstanding balance by ₹{(extraLoanAmount - totalOutstanding).toLocaleString('en-IN')}</Text>
                  )}
                  {extraLoanAmount > 0 && extraLoanAmount === totalOutstanding && (
                    <Text style={s.fullPayHint}>This will fully clear the outstanding balance</Text>
                  )}
                  {isAdmin && (
                    <TouchableOpacity onPress={() => { setHasExtraLoan(false); setExtraLoanAmount(0); }} style={s.cancelExtraBtn} activeOpacity={0.7}>
                      <Text style={s.cancelExtraBtnText}>Cancel</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
          ) : null}

          {/* Total Extra */}
          {extraPaymentsTotal > 0 && (hasAdvanceShare || hasExtraLoan) && (
            <View style={s.extraTotalRow}>
              <Text style={s.extraTotalLabel}>Total Extra</Text>
              <Text style={s.extraTotalValue}>₹{extraPaymentsTotal.toLocaleString('en-IN')}</Text>
            </View>
          )}

          {/* No extra payments at all */}
          {!hasAdvanceShare && !hasExtraLoan && !(hasActiveLoan && totalOutstanding > 0) && (
            <Text style={s.noExtraHint}>No extra payments available</Text>
          )}
        </SectionCard>

        {/* ─── SECTION 5: Other Payments ─── */}
        <SectionCard title="Other Payments" icon="O" color="#1abc9c" subtitle={num(otherPayments) > 0 ? `Total: ₹${num(otherPayments).toLocaleString('en-IN')}` : undefined}>
          {otherPaymentsList.length === 0 && !isAdmin && (
            <Text style={{ color: COLORS.textLight, fontStyle: 'italic', fontSize: 11 }}>No other payments</Text>
          )}

          {/* Payment chips */}
          <View style={s.otherChips}>
            {otherPaymentsList.map((item, i) => (
              <View key={i} style={s.otherChip}>
                <Text style={s.otherChipName}>{item.name}</Text>
                <Text style={s.otherChipAmt}>₹{item.amount.toLocaleString('en-IN')}</Text>
                {isAdmin && (
                  <TouchableOpacity onPress={() => removeOtherPayment(i)} style={s.otherChipRemove}>
                    <Text style={s.otherChipRemoveText}>✕</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
            {isAdmin && (
              <TouchableOpacity onPress={async () => {
                setNewOtherName(''); setNewOtherAmount(''); setShowOtherModal(true);
                if (currentSociety) {
                  const names = await monthlyDataService.getDistinctOtherPaymentNames(currentSociety.id);
                  setOtherNameSuggestions(names);
                }
              }} style={s.otherAddChip}>
                <Text style={s.otherAddChipText}>+ Add</Text>
              </TouchableOpacity>
            )}
          </View>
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

        {/* ─── Grand Total ─── */}
        <View style={s.totalOuter}>
          {/* Glossy background layers */}
          <View style={s.totalGlossLayer1} />
          <View style={s.totalGlossLayer2} />
          <View style={s.totalContent}>
            <Text style={s.totalLabel}>TOTAL AMOUNT</Text>
            <Text style={s.totalAmount}>₹ {total.toLocaleString('en-IN')}</Text>
            <View style={s.totalShine} />
          </View>
          <View style={s.breakdownGrid}>
            <BreakdownItem label="Share" amount={num(shareAmount)} color={COLORS.secondary} onDark />
            {loanSubtotal > 0 && <BreakdownItem label="Loans" amount={loanSubtotal} color="#9b59b6" onDark />}
            {num(fineAmount) > 0 && <BreakdownItem label="Fine" amount={num(fineAmount)} color={COLORS.danger} onDark />}
            {extraPaymentsTotal > 0 && <BreakdownItem label="Extra" amount={extraPaymentsTotal} color={COLORS.warning} onDark />}
            {num(otherPayments) > 0 && <BreakdownItem label="Other" amount={num(otherPayments)} color="#1abc9c" onDark />}
          </View>
        </View>

        {/* ─── Actions Card ─── */}
        <View style={s.actionsCard}>
          {/* Messages */}
          {error ? <View style={s.errorBanner}><Text style={s.errorText}>{error}</Text></View> : null}
          {successMsg ? <View style={s.successBanner}><Text style={s.successText}>✓ {successMsg}</Text></View> : null}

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
                  {isDirty ? 'Save Changes' : 'No Changes'}
                </Text>
              </TouchableOpacity>
            </Animated.View>
          )}

        </View>

      </ScrollView>

      {/* ─── Add Other Payment Modal ─── */}
      <Modal visible={showOtherModal} transparent animationType="fade">
        <View style={om.overlay}>
          <View style={om.card}>
            <Text style={om.title}>Add Payment</Text>
            <TextInput
              label="Payment Name"
              value={newOtherName}
              onChangeText={setNewOtherName}
              mode="outlined"
              style={om.input}
              dense
              autoFocus
            />
            {/* Suggestions */}
            {otherNameSuggestions.length > 0 && (
              <View style={om.suggestions}>
                {otherNameSuggestions
                  .filter(n => !newOtherName || n.toLowerCase().includes(newOtherName.toLowerCase()))
                  .filter(n => !otherPaymentsList.some(p => p.name === n))
                  .slice(0, 5)
                  .map(n => (
                    <TouchableOpacity key={n} onPress={() => setNewOtherName(n)} style={[om.sugChip, newOtherName === n && om.sugChipActive]}>
                      <Text style={[om.sugText, newOtherName === n && om.sugTextActive]}>{n}</Text>
                    </TouchableOpacity>
                  ))}
              </View>
            )}
            <TextInput
              label="Amount (₹)"
              value={newOtherAmount}
              onChangeText={(v) => setNewOtherAmount(v.replace(/[^0-9.]/g, ''))}
              mode="outlined"
              keyboardType="numeric"
              style={om.input}
              dense
            />
            <View style={om.actions}>
              <TouchableOpacity onPress={() => setShowOtherModal(false)} style={om.cancelBtn}>
                <Text style={om.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => { addOtherPayment(); setShowOtherModal(false); }}
                style={[om.addBtn, (!newOtherName.trim() || !num(newOtherAmount)) && { opacity: 0.4 }]}
                disabled={!newOtherName.trim() || !num(newOtherAmount)}
              >
                <Text style={om.addText}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─── Saving Overlay ─── */}
      <Modal visible={saving} transparent animationType="none" statusBarTranslucent>
        <Animated.View style={[s.overlayBg, { opacity: overlayOpacity }]}>
          <Animated.View style={[s.overlayCard, { transform: [{ scale: overlayScale }] }]}>
            <ActivityIndicator size="large" color={COLORS.primary} style={{ marginBottom: 14 }} />
            <Text style={s.overlayText}>{savingMessage}</Text>
          </Animated.View>
        </Animated.View>
      </Modal>

    </KeyboardAvoidingView>
  );
}

/* ─── Breakdown Chip ─── */
function BreakdownItem({ label, amount, color, onDark }: { label: string; amount: number; color: string; onDark?: boolean }) {
  return (
    <View style={[bi.chip, onDark ? { borderColor: color + '40', backgroundColor: color + '18' } : { borderColor: color + '30', backgroundColor: color + '08' }]}>
      <View style={[bi.dot, { backgroundColor: color }]} />
      <Text style={[bi.label, onDark && { color: 'rgba(255,255,255,0.7)' }]}>{label}</Text>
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
function SectionCard({ title, icon, color, subtitle, badge, badgeColor, children }: {
  title: string; icon: string; color: string; subtitle?: string; badge?: string; badgeColor?: string; children: React.ReactNode;
}) {
  const bc = badgeColor || color;
  return (
    <Card style={sc.card}>
      <Card.Content style={sc.content}>
        <View style={sc.header}>
          <View style={[sc.iconBadge, { backgroundColor: color + '18' }]}>
            <Text style={[sc.badgeText, { color }]}>{icon}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={sc.title}>{title}</Text>
            {subtitle && <Text style={sc.subtitle}>{subtitle}</Text>}
          </View>
          {badge && (
            <View style={[sc.statusBadge, { backgroundColor: bc + '15', borderColor: bc + '30' }]}>
              <Text style={[sc.statusBadgeText, { color: bc }]}>{badge}</Text>
            </View>
          )}
        </View>
        <View style={sc.body}>{children}</View>
      </Card.Content>
    </Card>
  );
}

const sc = StyleSheet.create({
  card: { backgroundColor: COLORS.card, borderRadius: 12, marginBottom: 8, elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3 },
  content: { paddingHorizontal: 10, paddingVertical: 8 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  iconBadge: { width: 22, height: 22, borderRadius: 6, justifyContent: 'center', alignItems: 'center', marginRight: 7 },
  badgeText: { fontSize: 10, fontWeight: '800' },
  title: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  subtitle: { fontSize: 10, color: COLORS.textLight, marginTop: 1 },
  statusBadge: { borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2, borderWidth: 1, marginLeft: 6 },
  statusBadgeText: { fontSize: 8, fontWeight: '800', letterSpacing: 0.5 },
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
        <View style={[ar.inputBox, highlight && ar.inputBoxHighlight]}>
          <Text style={ar.rupee}>₹</Text>
          <TextInput
            value={value}
            onChangeText={(v) => onChange!(v.replace(/[^0-9.]/g, ''))}
            mode="flat"
            keyboardType="numeric"
            style={[ar.input, highlight && ar.highlightInput]}
            dense
            underlineColor="transparent"
            activeUnderlineColor="transparent"
          />
        </View>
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
  highlightRow: { backgroundColor: COLORS.secondary + '06', borderRadius: 10, paddingHorizontal: 12, marginHorizontal: -12, marginBottom: 4 },
  readOnlyRow: { paddingVertical: 6 },
  label: { fontSize: 14, color: COLORS.text, flex: 1 },
  dimLabel: { color: COLORS.textLight },
  readOnlyLabel: { color: COLORS.textLight, fontSize: 13 },
  inputBox: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#f0f4f8', borderRadius: 8,
    paddingLeft: 8, borderWidth: 1, borderColor: '#e2e8f0',
  },
  inputBoxHighlight: {
    backgroundColor: '#edf2ff', borderColor: COLORS.secondary + '30',
  },
  rupee: { fontSize: 13, color: COLORS.textLight, fontWeight: '500' },
  input: { width: 90, textAlign: 'right', backgroundColor: 'transparent', fontSize: 15, fontWeight: '600' },
  highlightInput: { fontSize: 18, fontWeight: '700' },
  readOnlyValue: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  highlightReadOnly: { fontSize: 18, fontWeight: '800', color: COLORS.secondary },
  dimValue: { fontSize: 13, fontWeight: '500', color: COLORS.textLight },
});

/* ─── Main Styles ─── */
const s = StyleSheet.create({
  // Saving overlay
  overlayBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center' },
  overlayCard: { backgroundColor: COLORS.card, borderRadius: 20, paddingVertical: 30, paddingHorizontal: 40, alignItems: 'center', elevation: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.2, shadowRadius: 16 },
  overlayText: { fontSize: 14, fontWeight: '600', color: COLORS.text, textAlign: 'center' },

  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  scroll: { padding: 16, paddingBottom: 40 },

  // Profile
  profileCard: { backgroundColor: COLORS.card, borderRadius: 16, marginBottom: 14, overflow: 'hidden', elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8 },
  profileBanner: { height: 40, backgroundColor: COLORS.primary, position: 'relative' },
  profileBannerActions: { position: 'absolute', top: 6, right: 8, flexDirection: 'row', gap: 6 },
  profileEditBtn: { backgroundColor: COLORS.secondary, borderRadius: 14, width: 30, height: 30, justifyContent: 'center', alignItems: 'center', elevation: 2 },
  profileDeleteBtn: { backgroundColor: COLORS.danger, borderRadius: 14, width: 30, height: 30, justifyContent: 'center', alignItems: 'center', elevation: 2 },
  profileAvatarWrap: { alignItems: 'center', marginTop: -24 },
  profileAvatar: { width: 48, height: 48, borderRadius: 16, backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: COLORS.card },
  profileAvatarText: { fontSize: 18, fontWeight: '800', color: '#fff', letterSpacing: 1 },
  profileBody: { paddingHorizontal: 14, paddingBottom: 12, paddingTop: 4, alignItems: 'center' },
  profileIdBadge: { backgroundColor: COLORS.primary + '15', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 2, marginBottom: 4 },
  profileIdText: { fontSize: 10, fontWeight: '800', color: COLORS.primary, letterSpacing: 0.5 },
  profileName: { fontSize: 18, fontWeight: '800', color: COLORS.text, letterSpacing: -0.3, textAlign: 'center' },
  profileMeta: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, marginTop: 4 },
  profileMetaItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  profileMetaIcon: { fontSize: 11 },
  profileMetaText: { fontSize: 12, color: COLORS.textLight, fontWeight: '500' },
  profileRoleBadge: { backgroundColor: '#9b59b6' + '12', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, marginTop: 6, borderWidth: 1, borderColor: '#9b59b6' + '25' },
  profileRoleText: { fontSize: 10, fontWeight: '800', color: '#9b59b6', letterSpacing: 0.3 },
  foreclosedChip: { backgroundColor: COLORS.warning + '15', alignSelf: 'flex-start', marginTop: 4 },
  foreclosedChipText: { fontSize: 10, color: COLORS.warning, fontWeight: '700' },

  // Edit
  editForm: { flex: 1 },
  editInput: { marginBottom: 6, backgroundColor: COLORS.card },
  editBtns: { flexDirection: 'row', gap: 8, marginTop: 4 },
  editSaveBtn: { borderRadius: 8 },

  // Month
  monthSection: { marginBottom: 16 },
  billingDivider: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, gap: 10 },
  billingDividerLine: { flex: 1, height: 1, backgroundColor: COLORS.border },
  billingDividerText: { fontSize: 10, fontWeight: '700', color: COLORS.textLight, textTransform: 'uppercase', letterSpacing: 1 },
  monthReceiptRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  monthSelectorWrap: { flex: 1, marginHorizontal: 8 },
  actionBtnLeft: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.primary, borderRadius: 10, elevation: 2 },
  actionBtnRight: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.secondary, borderRadius: 10, elevation: 2 },

  // Spacing
  spacerSm: { height: 6 },

  // Loan metrics
  loanMetrics: { flexDirection: 'row', backgroundColor: '#9b59b6' + '0A', borderRadius: 8, padding: 6, marginBottom: 8 },
  loanMetricItem: { flex: 1, alignItems: 'center' },
  loanMetricValue: { fontSize: 13, fontWeight: '800', color: '#9b59b6' },
  loanMetricLabel: { fontSize: 8, color: COLORS.textLight, marginTop: 1, textTransform: 'uppercase', letterSpacing: 0.3 },
  loanGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  loanGridCell: { width: '48%', backgroundColor: '#9b59b6' + '06', borderRadius: 8, padding: 8, borderWidth: 1, borderColor: '#9b59b6' + '12' },
  loanGridLabel: { fontSize: 9, color: COLORS.textLight, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.3 },
  loanGridVal: { fontSize: 14, fontWeight: '800', color: '#9b59b6', marginTop: 2 },
  loanGridDim: { color: '#9b59b6' + '80' },
  loanMetricActual: { fontSize: 9, color: COLORS.textLight, marginTop: 1, fontStyle: 'italic', opacity: 0.7 },
  loanMetricDivider: { width: 1, backgroundColor: '#9b59b6' + '20', marginVertical: 2 },

  // Hints
  noLoanHint: { fontSize: 12, color: COLORS.textLight, fontStyle: 'italic', marginTop: 4, textAlign: 'center' },

  // Foreclose button
  forecloseBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.danger + '10', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 8, borderWidth: 1, borderColor: COLORS.danger + '25' },
  forecloseBarIcon: { fontSize: 13, marginRight: 6 },
  forecloseBarText: { fontSize: 11, fontWeight: '800', color: COLORS.danger, flex: 1 },
  forecloseBarAmt: { fontSize: 12, fontWeight: '800', color: COLORS.danger },

  // Foreclosed status banners
  foreclosedBanner: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.success + '10', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: COLORS.success + '25' },
  foreclosedIcon: { fontSize: 24, color: COLORS.success, marginRight: 12, fontWeight: 'bold' },
  foreclosedTitle: { fontSize: 14, fontWeight: '700', color: COLORS.success },
  foreclosedSubtext: { fontSize: 12, color: COLORS.textLight, marginTop: 2 },
  postForeclosureBanner: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.background, borderRadius: 10, padding: 12 },
  postForeclosureIcon: { fontSize: 16, color: COLORS.textLight, marginRight: 8 },
  postForeclosureText: { fontSize: 12, color: COLORS.textLight, fontStyle: 'italic' },
  noExtraHint: { fontSize: 11, color: COLORS.textLight, fontStyle: 'italic', marginTop: 4 },

  // Extra payment cards
  extraCard: { backgroundColor: COLORS.background, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: COLORS.border + '50' },
  extraCardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  extraCardDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
  extraCardTitle: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  addExtraBtn: { backgroundColor: COLORS.warning + '10', borderRadius: 8, paddingVertical: 7, alignItems: 'center', borderWidth: 1, borderColor: COLORS.warning + '20' },
  addExtraBtnText: { fontSize: 11, fontWeight: '700', color: COLORS.warning },
  cancelExtraBtn: { marginTop: 6, alignItems: 'center', paddingVertical: 4 },
  cancelExtraBtnText: { fontSize: 11, color: COLORS.textLight, fontWeight: '500' },
  revertBtn: { backgroundColor: COLORS.danger + '10', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: COLORS.danger + '20' },
  revertBtnText: { fontSize: 11, fontWeight: '700', color: COLORS.danger },
  extraTotalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: COLORS.border + '50' },
  extraTotalLabel: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  extraTotalValue: { fontSize: 14, fontWeight: '800', color: COLORS.warning },

  // Locked payment
  lockedPayment: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.warning + '06', borderRadius: 8, padding: 8, borderWidth: 1, borderColor: COLORS.warning + '18' },
  lockedIcon: { fontSize: 16, marginRight: 8 },
  lockedTitle: { fontSize: 11, fontWeight: '700', color: COLORS.text },
  lockedAmount: { fontSize: 14, fontWeight: '800', color: COLORS.warning, marginTop: 1 },
  lockedHint: { fontSize: 10, color: COLORS.textLight, marginTop: 2, fontStyle: 'italic' },
  balanceTracker: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.background, borderRadius: 8, padding: 8, marginTop: 6 },
  balanceItem: { flex: 1, alignItems: 'center' },
  balanceLabel: { fontSize: 8, color: COLORS.textLight, textTransform: 'uppercase', letterSpacing: 0.3 },
  balanceValue: { fontSize: 12, fontWeight: '700', color: COLORS.text, marginTop: 1 },
  balanceArrow: { fontSize: 14, color: COLORS.textLight, marginHorizontal: 4 },
  balanceAfter: { fontSize: 12, fontWeight: '700', color: COLORS.warning, marginTop: 1 },
  balanceCleared: { color: COLORS.success },
  balanceOverpay: { color: COLORS.danger },
  overPayWarn: { fontSize: 10, color: COLORS.danger, marginTop: 4, textAlign: 'center' },
  fullPayHint: { fontSize: 10, color: COLORS.success, marginTop: 4, textAlign: 'center', fontWeight: '600' },

  // Advance Share Payment
  advanceSection: { backgroundColor: COLORS.warning + '06', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: COLORS.warning + '20' },
  advanceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  advanceLabel: { fontSize: 12, fontWeight: '600', color: COLORS.text },
  advanceStepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  stepperBtn: { width: 34, height: 34, justifyContent: 'center', alignItems: 'center' },
  stepperBtnDisabled: { opacity: 0.3 },
  stepperText: { fontSize: 18, fontWeight: '700', color: COLORS.primary },
  stepperTextDisabled: { color: COLORS.textLight },
  stepperValue: { width: 38, height: 34, justifyContent: 'center', alignItems: 'center', borderLeftWidth: 1, borderRightWidth: 1, borderColor: COLORS.border },
  stepperValueText: { fontSize: 16, fontWeight: '800', color: COLORS.warning },
  advanceHint: { fontSize: 10, color: COLORS.textLight, marginBottom: 6 },
  advanceCalc: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 6 },
  advanceCalcText: { fontSize: 11, color: COLORS.textLight },
  advanceCalcResult: { fontSize: 14, fontWeight: '800', color: COLORS.warning },

  // Other Payments
  otherSection: { marginTop: 12, backgroundColor: COLORS.background, borderRadius: 12, padding: 12 },
  otherHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  otherTitle: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  otherTotal: { fontSize: 13, fontWeight: '700', color: COLORS.warning },
  otherChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  otherChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1abc9c' + '10', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5, borderWidth: 1, borderColor: '#1abc9c' + '25', gap: 6 },
  otherChipName: { fontSize: 11, fontWeight: '600', color: COLORS.text },
  otherChipAmt: { fontSize: 11, fontWeight: '800', color: '#1abc9c' },
  otherChipRemove: { width: 16, height: 16, borderRadius: 8, backgroundColor: COLORS.danger + '15', justifyContent: 'center', alignItems: 'center' },
  otherChipRemoveText: { fontSize: 9, color: COLORS.danger, fontWeight: '800' },
  otherAddChip: { backgroundColor: '#1abc9c' + '12', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: '#1abc9c' + '30', borderStyle: 'dashed' },
  otherAddChipText: { fontSize: 11, fontWeight: '700', color: '#1abc9c' },

  remarksInput: { backgroundColor: 'transparent', fontSize: 14, marginTop: 4, paddingHorizontal: 0 },

  // Total section — glossy dark card
  totalOuter: {
    borderRadius: 20, marginTop: 4, marginBottom: 10, overflow: 'hidden',
    backgroundColor: COLORS.primary,
    elevation: 8, shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 12,
  },
  totalGlossLayer1: {
    position: 'absolute', top: 0, left: 0, right: 0, height: '55%',
    backgroundColor: 'rgba(255,255,255,0.07)', borderBottomLeftRadius: 60, borderBottomRightRadius: 60,
  },
  totalGlossLayer2: {
    position: 'absolute', top: -20, right: -30, width: 120, height: 120,
    backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 60,
  },
  totalContent: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8, position: 'relative' },
  totalLabel: { fontSize: 11, fontWeight: '800', color: 'rgba(255,255,255,0.5)', letterSpacing: 2 },
  totalAmount: { fontSize: 34, fontWeight: '900', color: '#fff', marginTop: 4 },
  totalShine: {
    position: 'absolute', top: 8, right: 20, width: 50, height: 50,
    backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 25,
  },
  breakdownGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 20, paddingBottom: 18 },

  // Actions card
  actionsCard: {
    backgroundColor: COLORS.card, borderRadius: 16, padding: 16, marginBottom: 8,
    elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4,
  },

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

const om = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: { backgroundColor: COLORS.card, borderRadius: 18, padding: 20, width: '100%', maxWidth: 320, elevation: 8 },
  title: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginBottom: 14, textAlign: 'center' },
  input: { marginBottom: 10, backgroundColor: COLORS.card },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  sugChip: { backgroundColor: COLORS.background, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: COLORS.border },
  sugChipActive: { backgroundColor: '#1abc9c' + '15', borderColor: '#1abc9c' + '40' },
  sugText: { fontSize: 11, fontWeight: '600', color: COLORS.textLight },
  sugTextActive: { color: '#1abc9c', fontWeight: '700' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  cancelText: { fontSize: 13, fontWeight: '600', color: COLORS.textLight },
  addBtn: { backgroundColor: '#1abc9c', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 },
  addText: { fontSize: 13, fontWeight: '700', color: '#fff' },
});
