import { supabase } from '../lib/supabase';
import { loanCalculationService } from './loan-calculation.service';
import { monthlyDataService } from './monthly-data.service';
import type { LoanDetails, Member } from '../types';

export interface CreateLoanInput {
  member_id: string;
  loan_type: 'normal' | 'special';
  loan_amount: number;
  loan_date: string;         // YYYY-MM-DD
  loan_start_month: string;  // YYYY-MM
  actual_total_tenure: number;
  modified_total_tenure?: number;
  interest_rate: number;
  custom_principal_amount?: number;
  guarantee_member_id?: string;
  guarantee_name?: string;
}

export const loanService = {
  async getLoans(societyId: string): Promise<LoanDetails[]> {
    const { data, error } = await supabase
      .from('loan_details')
      .select('*')
      .eq('society_id', societyId)
      .eq('flag', 'Y')
      .is('effective_to', null)
      .order('created_at', { ascending: false });
    if (error) { console.error('getLoans error:', error); return []; }
    return data || [];
  },

  async getMemberLoans(memberId: string): Promise<LoanDetails[]> {
    const { data, error } = await supabase
      .from('loan_details')
      .select('*')
      .eq('member_id', memberId)
      .eq('flag', 'Y')
      .is('effective_to', null)
      .order('loan_date', { ascending: false });
    if (error) { console.error('getMemberLoans error:', error); return []; }
    return data || [];
  },

  async getLoan(loanId: string): Promise<LoanDetails | null> {
    const { data, error } = await supabase
      .from('loan_details')
      .select('*')
      .eq('id', loanId)
      .single();
    if (error) { console.error('getLoan error:', error); return null; }
    return data;
  },

  /**
   * Check for overlapping loans of the same type for a member
   */
  async checkOverlap(memberId: string, loanType: string, startMonth: string, tenure: number, excludeLoanId?: string): Promise<string | null> {
    const existing = await this.getMemberLoans(memberId);
    for (const loan of existing) {
      if (excludeLoanId && loan.id === excludeLoanId) continue;
      if (loan.loan_type !== loanType) continue;
      if (loanCalculationService.periodsOverlap(loan.loan_start_month, loan.modified_total_tenure, startMonth, tenure)) {
        const timeline = loanCalculationService.getLoanTimelineInfo(loan);
        return `Overlaps with existing ${loanType} loan (${timeline.startDate} to ${timeline.endDate})`;
      }
    }
    return null;
  },

  async addLoan(societyId: string, input: CreateLoanInput): Promise<{ loan: LoanDetails | null; error: string | null }> {
    // Validate
    if (input.loan_amount <= 0) return { loan: null, error: 'Loan amount must be positive' };
    if (input.actual_total_tenure <= 0) return { loan: null, error: 'Tenure must be at least 1 month' };
    if (input.interest_rate < 0) return { loan: null, error: 'Interest rate cannot be negative' };

    const tenure = input.modified_total_tenure ?? input.actual_total_tenure;

    // Check for overlap
    const overlap = await this.checkOverlap(input.member_id, input.loan_type, input.loan_start_month, tenure);
    if (overlap) return { loan: null, error: overlap };

    // Create loan
    const { data: loan, error: loanError } = await supabase
      .from('loan_details')
      .insert({
        society_id: societyId,
        member_id: input.member_id,
        loan_type: input.loan_type,
        loan_amount: input.loan_amount,
        loan_date: input.loan_date,
        loan_start_month: input.loan_start_month,
        actual_total_tenure: input.actual_total_tenure,
        modified_total_tenure: tenure,
        interest_rate: input.interest_rate,
        custom_principal_amount: input.custom_principal_amount || null,
        guarantee_member_id: input.guarantee_member_id || null,
        guarantee_name: input.guarantee_name || null,
        flag: 'Y',
      })
      .select()
      .single();

    if (loanError || !loan) return { loan: null, error: loanError?.message ?? 'Failed to create loan' };

    // Auto-generate monthly data for the loan tenure
    await this.generateMonthlyData(societyId, loan);

    return { loan, error: null };
  },

  /**
   * Process extra loan payment — recalculate future months.
   * Option 1 (reduce_tenure): keep same EMI, remove trailing months
   * Option 2 (reduce_emi): keep same tenure, lower monthly payment
   */
  async processExtraLoanPayment(
    societyId: string,
    memberId: string,
    loanId: string,
    currentYear: number,
    currentMonth: number,
    newOutstanding: number,
    option: 'reduce_tenure' | 'reduce_emi'
  ): Promise<{ error: string | null }> {
    try {
      const loan = await this.getLoan(loanId);
      if (!loan) return { error: 'Loan not found' };

      // Get member share amount
      const { data: memberData } = await supabase.from('members').select('share_amount').eq('id', memberId).single();
      const shareAmt = memberData?.share_amount ?? 1000;

      // Get all future monthly_data for this loan
      const { data: allData } = await supabase
        .from('monthly_data')
        .select('*')
        .eq('member_id', memberId)
        .eq('loan_id', loanId)
        .eq('flag', 'Y')
        .is('effective_to', null)
        .order('year', { ascending: true })
        .order('month', { ascending: true });

      const futureData = (allData || []).filter(d =>
        d.year > currentYear || (d.year === currentYear && d.month > currentMonth)
      );

      if (futureData.length === 0) return { error: null };

      const currentEMI = Number(futureData[0]?.normal_loan_payment) || 0;
      const remainingMonths = futureData.length;

      if (option === 'reduce_tenure') {
        // Same EMI, fewer months
        const newTenureMonths = currentEMI > 0 ? Math.ceil(newOutstanding / currentEMI) : remainingMonths;
        const keepMonths = futureData.slice(0, newTenureMonths);
        const removeMonths = futureData.slice(newTenureMonths);

        // Recalculate kept months with updated outstanding + interest
        let outstanding = newOutstanding;
        const newModifiedTenure = loan.modified_total_tenure - (remainingMonths - newTenureMonths);

        for (let i = 0; i < keepMonths.length; i++) {
          const d = keepMonths[i];
          const interest = loanCalculationService.calculateInterest(outstanding, Number(loan.interest_rate));
          const isLast = i === keepMonths.length - 1;
          const payment = isLast ? outstanding : currentEMI;
          const newOst = Math.max(0, outstanding - payment);
          const dShare = d.share_amount != null ? Number(d.share_amount) : shareAmt;

          // Soft-delete and insert updated
          await supabase.from('monthly_data').update({ flag: 'N', effective_to: new Date().toISOString() }).eq('id', d.id);
          await supabase.from('monthly_data').insert({
            society_id: societyId, member_id: memberId, year: d.year, month: d.month,
            loan_id: loanId, loan_status: 'active', flag: 'Y',
            share_amount: dShare,
            normal_loan_payment: payment, normal_loan_interest: interest,
            special_loan_payment: 0, special_loan_interest: 0,
            total_tenure: newModifiedTenure, paid_months: Number(d.paid_months),
            outstanding_normal_balance: newOst, outstanding_special_balance: 0,
            fine_amount: Number(d.fine_amount) || 0, extra_payments: Number(d.extra_payments) || 0,
            other_payments: Number(d.other_payments) || 0,
            other_payments_data: d.other_payments_data,
            payment_type: d.payment_type || 'No Extra Payment',
            remarks: d.remarks,
            total_amount: dShare + payment + interest + (Number(d.fine_amount) || 0) + (Number(d.extra_payments) || 0) + (Number(d.other_payments) || 0),
          });
          outstanding = newOst;
        }

        // Zero out removed months (tenure reduced)
        for (const d of removeMonths) {
          const dShare = d.share_amount != null ? Number(d.share_amount) : shareAmt;
          await supabase.from('monthly_data').update({ flag: 'N', effective_to: new Date().toISOString() }).eq('id', d.id);
          await supabase.from('monthly_data').insert({
            society_id: societyId, member_id: memberId, year: d.year, month: d.month,
            flag: 'Y', share_amount: dShare,
            normal_loan_payment: 0, normal_loan_interest: 0,
            special_loan_payment: 0, special_loan_interest: 0,
            total_tenure: 0, paid_months: 0,
            outstanding_normal_balance: 0, outstanding_special_balance: 0,
            loan_status: 'inactive', payment_type: d.payment_type || 'No Extra Payment',
            remarks: d.remarks,
            total_amount: dShare,
          });
        }

        // Update loan tenure
        await supabase.from('loan_details')
          .update({ modified_total_tenure: newModifiedTenure, updated_at: new Date().toISOString() })
          .eq('id', loanId);

        // Also update current month's total_tenure to reflect new modified tenure
        const { data: curMonthData } = await supabase
          .from('monthly_data')
          .select('id')
          .eq('member_id', memberId)
          .eq('year', currentYear)
          .eq('month', currentMonth)
          .eq('flag', 'Y')
          .is('effective_to', null)
          .maybeSingle();

        if (curMonthData) {
          await supabase.from('monthly_data')
            .update({ total_tenure: newModifiedTenure })
            .eq('id', curMonthData.id);
        }

      } else {
        // reduce_emi: Same tenure, lower EMI
        const newEMI = remainingMonths > 0 ? Math.round(newOutstanding / remainingMonths) : 0;
        let outstanding = newOutstanding;

        for (let i = 0; i < futureData.length; i++) {
          const d = futureData[i];
          const interest = loanCalculationService.calculateInterest(outstanding, Number(loan.interest_rate));
          const isLast = i === futureData.length - 1;
          const payment = isLast ? outstanding : newEMI;
          const newOst = Math.max(0, outstanding - payment);
          const dShare = d.share_amount != null ? Number(d.share_amount) : shareAmt;

          await supabase.from('monthly_data').update({ flag: 'N', effective_to: new Date().toISOString() }).eq('id', d.id);
          await supabase.from('monthly_data').insert({
            society_id: societyId, member_id: memberId, year: d.year, month: d.month,
            loan_id: loanId, loan_status: 'active', flag: 'Y',
            share_amount: dShare,
            normal_loan_payment: payment, normal_loan_interest: interest,
            special_loan_payment: 0, special_loan_interest: 0,
            total_tenure: loan.modified_total_tenure, paid_months: Number(d.paid_months),
            outstanding_normal_balance: newOst, outstanding_special_balance: 0,
            fine_amount: Number(d.fine_amount) || 0, extra_payments: Number(d.extra_payments) || 0,
            other_payments: Number(d.other_payments) || 0,
            other_payments_data: d.other_payments_data,
            payment_type: d.payment_type || 'No Extra Payment',
            remarks: d.remarks,
            total_amount: dShare + payment + interest + (Number(d.fine_amount) || 0) + (Number(d.extra_payments) || 0) + (Number(d.other_payments) || 0),
          });
          outstanding = newOst;
        }
      }

      return { error: null };
    } catch (err: any) {
      console.error('processExtraLoanPayment error:', err);
      return { error: err.message || 'Failed to process extra loan payment' };
    }
  },

  /**
   * Foreclose a loan: zero out all future monthly_data for this loan,
   * update loan's modified_total_tenure to paid_months, and mark future months as inactive.
   * The current month should already have the extra payment recorded.
   */
  async forecloseLoan(
    societyId: string,
    loanId: string,
    memberId: string,
    foreclosureYear: number,
    foreclosureMonth: number,
    paidMonths: number,
  ): Promise<{ error: string | null }> {
    try {
      const loan = await this.getLoan(loanId);
      if (!loan) return { error: 'Loan not found' };

      // Get member share amount
      const { data: member } = await supabase.from('members').select('share_amount').eq('id', memberId).single();
      const shareAmt = member?.share_amount ?? 1000;

      // Calculate loan end period
      const [startYear, startMonth] = loan.loan_start_month.split('-').map(Number);
      const totalTenure = loan.modified_total_tenure;

      // Collect all months AFTER foreclosure month up to original loan end
      const monthsToUpdate: { y: number; m: number }[] = [];
      let y = foreclosureYear;
      let m = foreclosureMonth + 1;
      if (m > 12) { m = 1; y++; }

      const endTotal = startMonth + totalTenure - 1;
      const endYear = startYear + Math.floor((endTotal - 1) / 12);
      const endMonth = ((endTotal - 1) % 12) + 1;

      while (y < endYear || (y === endYear && m <= endMonth)) {
        monthsToUpdate.push({ y, m });
        m++;
        if (m > 12) { m = 1; y++; }
      }

      // Zero out loan fields for each future month
      for (const { y: updateYear, m: updateMonth } of monthsToUpdate) {
        const { data: existing } = await supabase
          .from('monthly_data')
          .select('*')
          .eq('member_id', memberId)
          .eq('year', updateYear)
          .eq('month', updateMonth)
          .eq('flag', 'Y')
          .is('effective_to', null)
          .maybeSingle();

        if (existing) {
          // Soft-delete old record
          await supabase.from('monthly_data')
            .update({ flag: 'N', effective_to: new Date().toISOString() })
            .eq('id', existing.id);

          // Insert cleaned record — keep share, zero all loan fields
          const keepShare = existing.share_amount != null ? Number(existing.share_amount) : shareAmt;
          await supabase.from('monthly_data').insert({
            society_id: societyId,
            member_id: memberId,
            year: updateYear,
            month: updateMonth,
            flag: 'Y',
            share_amount: keepShare,
            normal_loan_payment: 0,
            normal_loan_interest: 0,
            special_loan_payment: 0,
            special_loan_interest: 0,
            outstanding_normal_balance: 0,
            outstanding_special_balance: 0,
            total_tenure: 0,
            paid_months: 0,
            fine_amount: 0,
            extra_payments: 0,
            other_payments: 0,
            payment_type: 'No Extra Payment',
            remarks: `Loan foreclosed in ${foreclosureMonth}/${foreclosureYear}`,
            total_amount: keepShare,
          });
        } else {
          // Create new record with only share
          await supabase.from('monthly_data').insert({
            society_id: societyId,
            member_id: memberId,
            year: updateYear,
            month: updateMonth,
            flag: 'Y',
            share_amount: shareAmt,
            total_amount: shareAmt,
            remarks: `Loan foreclosed in ${foreclosureMonth}/${foreclosureYear}`,
          });
        }
      }

      // Update the loan's modified_total_tenure to paidMonths (effectively shortening it)
      await supabase.from('loan_details')
        .update({ modified_total_tenure: paidMonths, updated_at: new Date().toISOString() })
        .eq('id', loanId);

      return { error: null };
    } catch (err: any) {
      console.error('Foreclosure error:', err);
      return { error: err.message || 'Foreclosure failed' };
    }
  },

  /**
   * Revert an extra loan payment for a specific month.
   * Only recalculates from the reverted month forward using previous month's state.
   * Does NOT touch months before the reverted month (preserves prior extra payments).
   */
  async revertExtraLoanPayment(
    societyId: string,
    memberId: string,
    loanId: string,
    revertYear: number,
    revertMonth: number,
  ): Promise<{ error: string | null }> {
    try {
      const loan = await this.getLoan(loanId);
      if (!loan) return { error: 'Loan not found' };

      const interestRate = Number(loan.interest_rate);
      const { data: memberData } = await supabase.from('members').select('share_amount').eq('id', memberId).single();
      const shareAmt = memberData?.share_amount ?? 1000;

      // Find previous month's data to get the correct outstanding entering the revert month
      let prevY = revertYear, prevM = revertMonth - 1;
      if (prevM < 1) { prevM = 12; prevY--; }
      const prevData = await monthlyDataService.getMonthlyData(memberId, prevY, prevM);

      // Outstanding entering the revert month
      let startingOutstanding: number;
      if (prevData && prevData.loan_id === loanId) {
        startingOutstanding = (Number(prevData.outstanding_normal_balance) || 0) + (Number(prevData.outstanding_special_balance) || 0);
      } else {
        // No previous month or different loan — use loan amount
        startingOutstanding = Number(loan.loan_amount);
      }

      // Previous month's tenure info (reflects all prior modifications)
      // Fall back to actual_total_tenure (not modified) since modified may already reflect the extra payment we're reverting
      const prevTenure = (prevData && Number(prevData.total_tenure) > 0 && prevData.loan_id === loanId)
        ? Number(prevData.total_tenure)
        : loan.actual_total_tenure;
      const prevPaidMonths = prevData ? (Number(prevData.paid_months) || 0) : 0;
      const remainingFromRevert = prevTenure - prevPaidMonths; // months from revert month to end

      if (remainingFromRevert <= 0) return { error: null };

      // EMI: use previous month's payment (already adjusted by prior extra payments) or calculate
      const prevEMI = prevData ? (Number(prevData.normal_loan_payment) || 0) : 0;
      const emi = prevEMI > 0 ? prevEMI : (remainingFromRevert > 0 ? Math.round(startingOutstanding / remainingFromRevert) : 0);

      // Restore loan tenure to previous month's tenure (undoing this month's modification only)
      await supabase
        .from('loan_details')
        .update({ modified_total_tenure: prevTenure, updated_at: new Date().toISOString() })
        .eq('id', loanId);

      // Recalculate from revert month forward
      let outstanding = startingOutstanding;
      for (let i = 0; i < remainingFromRevert; i++) {
        const mTotal = revertMonth + i;
        const y = revertYear + Math.floor((mTotal - 1) / 12);
        const m = ((mTotal - 1) % 12) + 1;

        const interest = loanCalculationService.calculateInterest(outstanding, interestRate);
        const isLast = i === remainingFromRevert - 1;
        const payment = isLast ? outstanding : emi;
        const newOst = Math.max(0, outstanding - payment);

        await this._upsertMonthlyData(societyId, memberId, y, m, shareAmt, {
          loan_id: loanId,
          loan_status: 'active',
          normal_loan_payment: payment,
          normal_loan_interest: interest,
          outstanding_normal_balance: newOst,
          total_tenure: prevTenure,
          paid_months: prevPaidMonths + i + 1,
        });

        outstanding = newOst;
      }

      // If previous tenure was longer (months were zeroed by reduce_tenure), reactivate them
      // by regenerating — the loop above already covers remainingFromRevert months
      // Any months AFTER that were already zeroed and should stay zeroed if they were
      // zeroed by a PRIOR extra payment, or get reactivated if zeroed by THIS one.

      return { error: null };
    } catch (err: any) {
      console.error('revertExtraLoanPayment error:', err);
      return { error: err.message || 'Failed to revert extra loan payment' };
    }
  },

  /**
   * Generate monthly_data records for all months in a loan's tenure.
   * Matches desktop logic: checks for existing records, updates only loan fields,
   * preserves share_amount/fines/other payments. Includes share_amount in new records.
   */
  async generateMonthlyData(societyId: string, loan: LoanDetails): Promise<void> {
    const [startYear, startMonth] = loan.loan_start_month.split('-').map(Number);
    const tenure = loan.modified_total_tenure;
    const loanAmount = Number(loan.loan_amount);
    const interestRate = Number(loan.interest_rate);
    const customPrincipal = loan.custom_principal_amount ? Number(loan.custom_principal_amount) : null;

    // Fetch member's share amount (like desktop does)
    const { data: member } = await supabase
      .from('members')
      .select('share_amount')
      .eq('id', loan.member_id)
      .single();
    const memberShareAmount = member?.share_amount ?? 1000;

    if (loan.loan_type === 'special') {
      // Special loan: only set special_loan fields, do NOT touch loan_id/normal fields
      const interest = loanCalculationService.calculateInterest(loanAmount, interestRate);
      await this._upsertSpecialLoanData(societyId, loan.member_id, startYear, startMonth, memberShareAmount, {
        special_loan_payment: loanAmount,
        special_loan_interest: interest,
        outstanding_special_balance: 0,
      });
      return;
    }

    // Normal loan
    const basePayment = customPrincipal ?? loanCalculationService.calculateMonthlyPayment(loanAmount, tenure);
    let outstanding = loanAmount;

    for (let i = 0; i < tenure; i++) {
      const mTotal = startMonth + i;
      const y = startYear + Math.floor((mTotal - 1) / 12);
      const m = ((mTotal - 1) % 12) + 1;

      const interest = loanCalculationService.calculateInterest(outstanding, interestRate);
      const isLast = i === tenure - 1;
      const payment = isLast ? outstanding : basePayment;
      const newOutstanding = Math.max(0, outstanding - payment);

      await this._upsertMonthlyData(societyId, loan.member_id, y, m, memberShareAmount, {
        loan_id: loan.id,
        loan_status: 'active' as const,
        normal_loan_payment: payment,
        normal_loan_interest: interest,
        outstanding_normal_balance: newOutstanding,
        total_tenure: tenure,
        paid_months: i + 1,
      });

      outstanding = newOutstanding;
    }
  },

  /**
   * Upsert monthly data for NORMAL loans: updates only normal loan fields,
   * preserves special loan fields, share, fines, extras, other payments.
   */
  async _upsertMonthlyData(
    societyId: string,
    memberId: string,
    year: number,
    month: number,
    memberShareAmount: number,
    loanFields: {
      loan_id: string;
      loan_status: 'active';
      normal_loan_payment?: number;
      normal_loan_interest?: number;
      outstanding_normal_balance?: number;
      total_tenure: number;
      paid_months: number;
    }
  ): Promise<void> {
    const { data: existing } = await supabase
      .from('monthly_data')
      .select('*')
      .eq('member_id', memberId)
      .eq('year', year)
      .eq('month', month)
      .eq('flag', 'Y')
      .is('effective_to', null)
      .maybeSingle();

    if (existing) {
      const shareAmt = existing.share_amount != null ? Number(existing.share_amount) : memberShareAmount;
      const normalPay = loanFields.normal_loan_payment ?? 0;
      const normalInt = loanFields.normal_loan_interest ?? 0;
      // Preserve special loan fields from existing record
      const specialPay = Number(existing.special_loan_payment) || 0;
      const specialInt = Number(existing.special_loan_interest) || 0;
      const fine = Number(existing.fine_amount) || 0;
      const extra = Number(existing.extra_payments) || 0;
      const other = Number(existing.other_payments) || 0;

      const totalAmount = shareAmt + normalPay + normalInt + specialPay + specialInt + fine + extra + other;

      await supabase
        .from('monthly_data')
        .update({ flag: 'N', effective_to: new Date().toISOString() })
        .eq('id', existing.id);

      await supabase.from('monthly_data').insert({
        society_id: societyId,
        member_id: memberId,
        year,
        month,
        flag: 'Y',
        // Preserved from existing
        share_amount: shareAmt,
        fine_amount: fine,
        extra_payments: extra,
        other_payments: other,
        other_payments_data: existing.other_payments_data,
        payment_type: existing.payment_type || 'No Extra Payment',
        remarks: existing.remarks,
        // Preserved special loan fields
        special_loan_payment: specialPay,
        special_loan_interest: specialInt,
        outstanding_special_balance: Number(existing.outstanding_special_balance) || 0,
        // Updated normal loan fields
        loan_id: loanFields.loan_id,
        loan_status: loanFields.loan_status,
        normal_loan_payment: normalPay,
        normal_loan_interest: normalInt,
        outstanding_normal_balance: loanFields.outstanding_normal_balance ?? 0,
        total_tenure: loanFields.total_tenure,
        paid_months: loanFields.paid_months,
        total_amount: totalAmount,
      });
    } else {
      const normalPay = loanFields.normal_loan_payment ?? 0;
      const normalInt = loanFields.normal_loan_interest ?? 0;
      const totalAmount = memberShareAmount + normalPay + normalInt;

      await supabase.from('monthly_data').insert({
        society_id: societyId,
        member_id: memberId,
        year,
        month,
        flag: 'Y',
        share_amount: memberShareAmount,
        loan_id: loanFields.loan_id,
        loan_status: loanFields.loan_status,
        normal_loan_payment: normalPay,
        normal_loan_interest: normalInt,
        outstanding_normal_balance: loanFields.outstanding_normal_balance ?? 0,
        total_tenure: loanFields.total_tenure,
        paid_months: loanFields.paid_months,
        total_amount: totalAmount,
      });
    }
  },

  /**
   * Upsert monthly data for SPECIAL loans: updates only special loan fields,
   * preserves normal loan fields, loan_id, tenure, share, fines, extras.
   */
  async _upsertSpecialLoanData(
    societyId: string,
    memberId: string,
    year: number,
    month: number,
    memberShareAmount: number,
    specialFields: {
      special_loan_payment: number;
      special_loan_interest: number;
      outstanding_special_balance: number;
    }
  ): Promise<void> {
    const { data: existing } = await supabase
      .from('monthly_data')
      .select('*')
      .eq('member_id', memberId)
      .eq('year', year)
      .eq('month', month)
      .eq('flag', 'Y')
      .is('effective_to', null)
      .maybeSingle();

    if (existing) {
      const shareAmt = existing.share_amount != null ? Number(existing.share_amount) : memberShareAmount;
      // Preserve normal loan fields
      const normalPay = Number(existing.normal_loan_payment) || 0;
      const normalInt = Number(existing.normal_loan_interest) || 0;
      const fine = Number(existing.fine_amount) || 0;
      const extra = Number(existing.extra_payments) || 0;
      const other = Number(existing.other_payments) || 0;

      const totalAmount = shareAmt + normalPay + normalInt
        + specialFields.special_loan_payment + specialFields.special_loan_interest
        + fine + extra + other;

      await supabase
        .from('monthly_data')
        .update({ flag: 'N', effective_to: new Date().toISOString() })
        .eq('id', existing.id);

      await supabase.from('monthly_data').insert({
        society_id: societyId,
        member_id: memberId,
        year,
        month,
        flag: 'Y',
        // Preserved from existing
        share_amount: shareAmt,
        loan_id: existing.loan_id,
        loan_status: existing.loan_status || (normalPay > 0 ? 'active' : null),
        total_tenure: Number(existing.total_tenure) || 0,
        paid_months: Number(existing.paid_months) || 0,
        normal_loan_payment: normalPay,
        normal_loan_interest: normalInt,
        outstanding_normal_balance: Number(existing.outstanding_normal_balance) || 0,
        fine_amount: fine,
        extra_payments: extra,
        other_payments: other,
        other_payments_data: existing.other_payments_data,
        payment_type: existing.payment_type || 'No Extra Payment',
        remarks: existing.remarks,
        // Updated special loan fields
        ...specialFields,
        total_amount: totalAmount,
      });
    } else {
      const totalAmount = memberShareAmount
        + specialFields.special_loan_payment + specialFields.special_loan_interest;

      await supabase.from('monthly_data').insert({
        society_id: societyId,
        member_id: memberId,
        year,
        month,
        flag: 'Y',
        share_amount: memberShareAmount,
        ...specialFields,
        total_amount: totalAmount,
      });
    }
  },

  /**
   * Delete a loan — zeros only the deleted loan type's fields in monthly_data,
   * preserving the other loan type's data. Matches desktop behavior.
   */
  async deleteLoan(loanId: string): Promise<{ error: string | null }> {
    const loan = await this.getLoan(loanId);
    if (!loan) return { error: 'Loan not found' };

    const now = new Date().toISOString();

    if (loan.loan_type === 'special') {
      // Special loan: find monthly_data for the loan's start month, zero special fields only
      const [sy, sm] = loan.loan_start_month.split('-').map(Number);
      const { data: existing } = await supabase
        .from('monthly_data')
        .select('*')
        .eq('member_id', loan.member_id)
        .eq('year', sy)
        .eq('month', sm)
        .eq('flag', 'Y')
        .is('effective_to', null)
        .maybeSingle();

      if (existing) {
        const shareAmt = Number(existing.share_amount) || 0;
        const normalPay = Number(existing.normal_loan_payment) || 0;
        const normalInt = Number(existing.normal_loan_interest) || 0;
        const fine = Number(existing.fine_amount) || 0;
        const extra = Number(existing.extra_payments) || 0;
        const other = Number(existing.other_payments) || 0;
        const newTotal = shareAmt + normalPay + normalInt + fine + extra + other;

        await supabase.from('monthly_data').update({ flag: 'N', effective_to: now }).eq('id', existing.id);
        await supabase.from('monthly_data').insert({
          society_id: existing.society_id,
          member_id: existing.member_id,
          year: existing.year,
          month: existing.month,
          flag: 'Y',
          share_amount: shareAmt,
          // Preserve normal loan fields
          loan_id: existing.loan_id,
          loan_status: normalPay > 0 ? existing.loan_status : 'inactive',
          total_tenure: Number(existing.total_tenure) || 0,
          paid_months: Number(existing.paid_months) || 0,
          normal_loan_payment: normalPay,
          normal_loan_interest: normalInt,
          outstanding_normal_balance: Number(existing.outstanding_normal_balance) || 0,
          // Zero special fields
          special_loan_payment: 0,
          special_loan_interest: 0,
          outstanding_special_balance: 0,
          // Preserve other fields
          fine_amount: fine,
          extra_payments: extra,
          other_payments: other,
          other_payments_data: existing.other_payments_data,
          payment_type: existing.payment_type,
          remarks: existing.remarks,
          total_amount: newTotal,
        });
      }
    } else {
      // Normal loan: find all monthly_data by loan_id, zero normal fields, preserve special
      const { data: rows } = await supabase
        .from('monthly_data')
        .select('*')
        .eq('loan_id', loanId)
        .eq('flag', 'Y')
        .is('effective_to', null);

      for (const existing of (rows || [])) {
        const shareAmt = Number(existing.share_amount) || 0;
        const specialPay = Number(existing.special_loan_payment) || 0;
        const specialInt = Number(existing.special_loan_interest) || 0;
        const fine = Number(existing.fine_amount) || 0;
        const extra = Number(existing.extra_payments) || 0;
        const other = Number(existing.other_payments) || 0;
        const newTotal = shareAmt + specialPay + specialInt + fine + extra + other;

        await supabase.from('monthly_data').update({ flag: 'N', effective_to: now }).eq('id', existing.id);
        await supabase.from('monthly_data').insert({
          society_id: existing.society_id,
          member_id: existing.member_id,
          year: existing.year,
          month: existing.month,
          flag: 'Y',
          share_amount: shareAmt,
          // Zero normal loan fields
          loan_id: null,
          loan_status: specialPay > 0 ? 'active' : 'inactive',
          total_tenure: 0,
          paid_months: 0,
          normal_loan_payment: 0,
          normal_loan_interest: 0,
          outstanding_normal_balance: 0,
          // Preserve special fields
          special_loan_payment: specialPay,
          special_loan_interest: specialInt,
          outstanding_special_balance: Number(existing.outstanding_special_balance) || 0,
          // Preserve other fields
          fine_amount: fine,
          extra_payments: extra,
          other_payments: other,
          other_payments_data: existing.other_payments_data,
          payment_type: existing.payment_type,
          remarks: existing.remarks,
          total_amount: newTotal,
        });
      }
    }

    // Mark loan_details as inactive
    const { error } = await supabase
      .from('loan_details')
      .update({ flag: 'N', effective_to: now })
      .eq('id', loanId);

    return { error: error?.message ?? null };
  },

  /**
   * Edit loan: soft-delete old, create new
   */
  async editLoan(societyId: string, oldLoanId: string, input: CreateLoanInput): Promise<{ loan: LoanDetails | null; error: string | null }> {
    // Check overlap excluding the old loan
    const tenure = input.modified_total_tenure ?? input.actual_total_tenure;
    const overlap = await this.checkOverlap(input.member_id, input.loan_type, input.loan_start_month, tenure, oldLoanId);
    if (overlap) return { loan: null, error: overlap };

    // Soft-delete old loan
    await this.deleteLoan(oldLoanId);

    // Create new loan
    return this.addLoan(societyId, input);
  },

  /**
   * Get active loans for a member in a specific period
   */
  async getActiveLoansForPeriod(memberId: string, year: number, month: number): Promise<LoanDetails[]> {
    const loans = await this.getMemberLoans(memberId);
    return loans.filter(loan => {
      const status = loanCalculationService.getLoanStatusForPeriod(loan, year, month);
      return status === 'Active';
    });
  },
};
