/**
 * Loan Calculation Service
 * Ported from desktop app: src/services/loan_calculation_service.py
 * Pure calculation functions — no DB calls
 */

import type { LoanDetails } from '../types';

export const loanCalculationService = {
  /**
   * Normal loan: monthly_payment = loan_amount / tenure
   */
  calculateMonthlyPayment(loanAmount: number, tenure: number): number {
    if (tenure <= 0) return 0;
    return Math.round(loanAmount / tenure);
  },

  /**
   * Simple interest: outstanding_balance × (rate / 100)
   */
  calculateInterest(outstandingBalance: number, interestRate: number): number {
    return Math.round(outstandingBalance * (interestRate / 100));
  },

  /**
   * Remaining balance after N months of payments
   */
  calculateRemainingBalance(loanAmount: number, monthlyPayment: number, monthsPaid: number, extraPayments: number = 0): number {
    return Math.max(0, loanAmount - (monthlyPayment * monthsPaid) - extraPayments);
  },

  /**
   * Determine loan status for a given year/month
   * Returns: 'Active' | 'Upcoming' | 'No active loan'
   */
  getLoanStatusForPeriod(loan: LoanDetails, year: number, month: number): string {
    const selectedDate = new Date(year, month - 1, 1);
    const loanDate = new Date(loan.loan_date);

    // Parse loan_start_month (YYYY-MM format)
    const [startYear, startMonth] = loan.loan_start_month.split('-').map(Number);
    const loanStartDate = new Date(startYear, startMonth - 1, 1);

    // Calculate end date
    const endMonth = startMonth + loan.modified_total_tenure - 1;
    const loanEndDate = new Date(startYear, endMonth - 1 + 1, 0); // last day of end month

    if (selectedDate < loanDate) return 'No active loan';
    if (selectedDate >= loanDate && selectedDate < loanStartDate) return 'Upcoming';
    if (selectedDate >= loanStartDate && selectedDate <= loanEndDate) return 'Active';
    return 'No active loan';
  },

  /**
   * Calculate which month of the tenure we're in (1-based)
   * Returns 0 if the selected month is outside the tenure
   */
  calculateMonthPositionInTenure(loan: LoanDetails, year: number, month: number): number {
    const [startYear, startMonth] = loan.loan_start_month.split('-').map(Number);
    const monthsDiff = (year - startYear) * 12 + (month - startMonth) + 1;
    if (monthsDiff < 1 || monthsDiff > loan.modified_total_tenure) return 0;
    return monthsDiff;
  },

  /**
   * Calculate all payment amounts for a given month in a loan's tenure
   * This is the core calculation ported from Python
   */
  calculateMonthlyPaymentAmounts(loan: LoanDetails, year: number, month: number): {
    monthlyPayment: number;
    interest: number;
    outstandingBalance: number;
    paidMonths: number;
    isLastMonth: boolean;
  } {
    const monthPosition = this.calculateMonthPositionInTenure(loan, year, month);
    if (monthPosition === 0) {
      return { monthlyPayment: 0, interest: 0, outstandingBalance: 0, paidMonths: 0, isLastMonth: false };
    }

    const loanAmount = Number(loan.loan_amount);
    const tenure = loan.modified_total_tenure;
    const originalTenure = loan.actual_total_tenure;
    const interestRate = Number(loan.interest_rate);
    const customPrincipal = loan.custom_principal_amount ? Number(loan.custom_principal_amount) : null;

    if (loan.loan_type === 'special') {
      // Special loan: full payment in single month
      return {
        monthlyPayment: loanAmount,
        interest: this.calculateInterest(loanAmount, interestRate),
        outstandingBalance: 0,
        paidMonths: 1,
        isLastMonth: true,
      };
    }

    // Normal loan — EMI is based on original tenure (stays fixed even when tenure is reduced)
    const monthlyPayment = customPrincipal ?? this.calculateMonthlyPayment(loanAmount, originalTenure);

    // Calculate outstanding balance before this month's payment
    const paidBefore = monthPosition - 1;
    const outstandingBefore = Math.max(0, loanAmount - (monthlyPayment * paidBefore));
    const interest = this.calculateInterest(outstandingBefore, interestRate);

    const isLastMonth = monthPosition === tenure;
    // Last month: payment = remaining balance (handles rounding)
    const actualPayment = isLastMonth ? outstandingBefore : monthlyPayment;
    const outstandingAfter = Math.max(0, outstandingBefore - actualPayment);

    return {
      monthlyPayment: actualPayment,
      interest,
      outstandingBalance: outstandingAfter,
      paidMonths: monthPosition,
      isLastMonth,
    };
  },

  /**
   * Get loan timeline info
   */
  getLoanTimelineInfo(loan: LoanDetails): { startDate: string; endDate: string; durationMonths: number } {
    const [startYear, startMonth] = loan.loan_start_month.split('-').map(Number);
    const endMonthTotal = startMonth + loan.modified_total_tenure - 1;
    const endYear = startYear + Math.floor((endMonthTotal - 1) / 12);
    const endMonth = ((endMonthTotal - 1) % 12) + 1;
    return {
      startDate: loan.loan_start_month,
      endDate: `${endYear}-${String(endMonth).padStart(2, '0')}`,
      durationMonths: loan.modified_total_tenure,
    };
  },

  /**
   * Check if two loan periods overlap
   */
  periodsOverlap(
    start1: string, tenure1: number,
    start2: string, tenure2: number
  ): boolean {
    const [y1, m1] = start1.split('-').map(Number);
    const [y2, m2] = start2.split('-').map(Number);
    const s1 = y1 * 12 + m1;
    const e1 = s1 + tenure1 - 1;
    const s2 = y2 * 12 + m2;
    const e2 = s2 + tenure2 - 1;
    return s1 <= e2 && s2 <= e1;
  },

  formatCurrency(amount: number): string {
    return `₹ ${amount.toLocaleString('en-IN')}`;
  },

  formatMonthYear(year: number, month: number): string {
    const months = ['January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'];
    return `${months[month - 1]} ${year}`;
  },
};
