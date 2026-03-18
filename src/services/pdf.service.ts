/**
 * PDF Receipt Generation using expo-print (HTML → PDF)
 * Ported from desktop app: src/utils/pdf_generator_dual_compact.py
 * Layout: 2-column Payment Details (left=amounts, right=tenure/outstanding)
 */

import { en } from '../i18n/en';
import { te } from '../i18n/te';
import type { Member, MonthlyData, Society } from '../types';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

type Lang = typeof en;

function getTranslations(language: 'english' | 'telugu'): Lang {
  return language === 'telugu' ? te : en;
}

function formatCurrency(amount: number): string {
  return `₹ ${amount.toLocaleString('en-IN')}`;
}

/** Shared CSS for receipts — used by single receipt and bill book */
function receiptCSS(fontFamily: string, compact: boolean): string {
  const p = compact ? 2 : 5;       // padding
  const fs = compact ? 9 : 11;     // font size
  const hfs = compact ? 15 : 20;   // header title font
  const sfs = compact ? 10 : 13;   // sub font
  const lfs = compact ? 12 : 16;   // receipt label font
  const ifs = compact ? 10 : 12;   // info font
  const tfs = compact ? 11 : 14;   // total row font
  const sigW = compact ? 120 : 150;
  const sigM = compact ? 16 : 30;

  return `
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: ${fontFamily}; font-size: ${fs}px; color: #333; }
    .receipt { padding: ${compact ? '10px 16px' : '20px'}; ${compact ? 'min-height: 46vh;' : ''} }
    .r-header { position: relative; background: #2f4f4f; color: white; border: 2px solid #1a3030; padding: ${compact ? '8px 12px' : '12px 16px'}; margin-bottom: ${compact ? 6 : 10}px; display: flex; align-items: center; gap: ${compact ? 8 : 12}px; }
    .r-logo { width: ${compact ? 40 : 56}px; height: ${compact ? 40 : 56}px; border-radius: ${compact ? 6 : 8}px; object-fit: contain; flex-shrink: 0; }
    .r-header-text { flex: 1; text-align: center; }
    .r-title { font-size: ${hfs}px; font-weight: bold; }
    .r-sub { font-size: ${sfs}px; color: #d0e8e8; margin-top: 2px; }
    .r-est { position: absolute; right: ${compact ? 8 : 12}px; bottom: ${compact ? 4 : 6}px; font-size: ${compact ? 8 : 9}px; color: #b0d0d0; }
    .r-receipt-label { text-align: center; font-size: ${lfs}px; font-weight: bold; font-style: italic; color: #2c3e50; text-transform: uppercase; letter-spacing: 1px; margin-bottom: ${compact ? 6 : 12}px; background: #f0f8ff; border: 1px solid #b0c4de; padding: 4px 0; }
    .r-info { border: 2px solid #333; padding: ${compact ? 6 : 10}px; margin-bottom: ${compact ? 6 : 12}px; display: flex; justify-content: space-between; align-items: center; font-size: ${ifs}px; }
    .r-info-left { display: flex; flex-direction: column; gap: ${compact ? '2px' : '4px'}; }
    .r-info-right { text-align: right; }
    .section-title { background: #2c3e50; color: white; padding: ${p}px 8px; font-size: ${fs}px; font-weight: bold; display: inline-block; margin-bottom: 0; }
    .pay-box { border: 2px solid #333; margin-bottom: ${compact ? 4 : 8}px; }
    .pay-grid { display: flex; }
    .pay-col { flex: 1; }
    .pay-row { display: flex; justify-content: space-between; padding: ${p}px 8px; border-bottom: 1px solid #eee; font-size: ${fs}px; }
    .pay-row .label { color: #333; }
    .pay-row .val { font-weight: 600; text-align: right; }
    .pay-divider { width: 1px; background: #333; }
    .subtotal-row { display: flex; justify-content: space-between; padding: ${p + 2}px 8px; background: #fffaeb; font-weight: bold; color: #003366; font-size: ${fs}px; width: 50%; border-top: 1px solid #ccc; }
    .add-box { border: 2px solid #333; margin-bottom: ${compact ? 4 : 8}px; }
    .add-row { display: flex; justify-content: space-between; padding: ${p}px 8px; border-bottom: 1px solid #eee; font-size: ${fs}px; width: 50%; }
    .add-row .label { color: #333; }
    .add-row .val { font-weight: 600; text-align: right; }
    .add-separator { border-top: 2px solid #666; margin: ${compact ? 2 : 4}px 0; width: 50%; margin-left: 0; padding: 0 8px; }
    .add-total-row { display: flex; justify-content: space-between; padding: ${p}px 8px; font-size: ${fs}px; font-weight: bold; color: #333; width: 50%; }
    .add-total-row .val { color: #999; }
    .remarks-row { background: #fafafa; }
    .grand-total { background: #fffad2; border: 2px solid #2f4f4f; display: flex; justify-content: space-between; align-items: center; padding: ${compact ? 5 : 8}px 10px; font-size: ${tfs}px; font-weight: bold; color: #2f4f4f; margin-bottom: ${compact ? 6 : 12}px; width: 50%; }
    .grand-total .plus { font-size: ${compact ? 9 : 11}px; color: #999; }
    .r-footer { display: flex; justify-content: space-between; align-items: flex-end; margin-top: ${compact ? 4 : 12}px; }
    .footer-left { font-size: ${compact ? 9 : 10}px; color: #333; }
    .sig { text-align: center; }
    .sig-line { border-top: 1px solid #333; width: ${sigW}px; margin: 0 auto ${compact ? 2 : 3}px; }
    .sig-label { font-size: ${compact ? 8 : 9}px; color: #7f8c8d; }
    .timestamp { text-align: center; font-size: ${compact ? 7 : 8}px; color: #999; margin-top: ${compact ? 4 : 8}px; }
    .cut-line { text-align: center; color: #555; font-size: 11px; letter-spacing: 2px; margin: 8px 0; padding: 0; }
    .page-break { page-break-after: always; }
  `;
}

/** Build receipt body HTML — shared between single and bill book
 *  Matches desktop paint_compact_receipt() layout exactly */
function receiptBodyHTML(
  society: Society, member: Member, d: MonthlyData | null,
  t: Lang, monthYear: string, currentDate: string, memberIndex: number,
  guaranteeNormal?: string, guaranteeSpecial?: string
): string {
  const fc = formatCurrency;
  const share = d ? Number(d.share_amount || 0) : Number(member.share_amount || 0);
  const normLoan = Number(d?.normal_loan_payment || 0);
  const normInt = Number(d?.normal_loan_interest || 0);
  const specLoan = Number(d?.special_loan_payment || 0);
  const specInt = Number(d?.special_loan_interest || 0);
  const totalTenure = Number(d?.total_tenure || 0);
  const paidMonths = Number(d?.paid_months || 0);
  const remainingMonths = Math.max(totalTenure - paidMonths, 0);
  const outBalance = Number(d?.outstanding_normal_balance || 0);
  const fine = Number(d?.fine_amount || 0);
  const extra = Number(d?.extra_payments || 0);
  const otherTotal = Number(d?.other_payments || 0);
  const total = d ? (Number(d.total_amount || 0) || share) : share;
  const remarks = d?.remarks || '';
  const leftSubtotal = share + normLoan + normInt + specLoan + specInt;
  const timestamp = new Date().toLocaleString('en-IN');

  let otherItems: { name: string; amount: number }[] = [];
  if (d?.other_payments_data) {
    try {
      const parsed = typeof d.other_payments_data === 'string'
        ? JSON.parse(d.other_payments_data) : d.other_payments_data;
      if (Array.isArray(parsed)) otherItems = parsed;
    } catch {}
  }

  // Additional charges: Extra, Other items, Late Fee (renamed from Fine)
  const addItemRows = [
    `<div class="add-row"><span class="label">${t.extra_payments}:</span><span class="val">${fc(extra)}</span></div>`,
    ...(otherItems.length > 0
      ? otherItems.map(op => `<div class="add-row"><span class="label">${op.name}:</span><span class="val">${fc(op.amount)}</span></div>`)
      : [`<div class="add-row"><span class="label">${t.other_payments}:</span><span class="val">${fc(otherTotal)}</span></div>`]),
    `<div class="add-row"><span class="label">Late Fee:</span><span class="val">${fc(fine)}</span></div>`,
  ].join('');

  // Guarantee rows (only if names exist)
  const guaranteeRows = [
    guaranteeNormal ? `<div class="add-row"><span class="label">Ordinary Loan Guarantee Name:</span><span class="val">${guaranteeNormal}</span></div>` : '',
    guaranteeSpecial ? `<div class="add-row"><span class="label">Special Loan Guarantee Name:</span><span class="val">${guaranteeSpecial}</span></div>` : '',
  ].filter(Boolean).join('');

  return `
    <div class="r-header">
      ${society.logo_url ? `<img class="r-logo" src="${society.logo_url}" />` : ''}
      <div class="r-header-text">
        <div class="r-title">${society.name}</div>
        <div class="r-sub">${society.address}, ${society.city}${society.registration_number ? ' (Reg.No: ' + society.registration_number + ')' : ''}</div>
      </div>
      ${society.established_date ? `<div class="r-est">EST: ${society.established_date}</div>` : ''}
    </div>
    <div class="r-receipt-label">${t.receipt} — ${monthYear}</div>
    <div class="r-info">
      <div class="r-info-left">
        <div><b>${t.member_name}:</b> ${member.name}</div>
        <div><b>${t.phone}:</b> ${member.phone}</div>
      </div>
      <div class="r-info-right">
        <div><b>${t.member_id}:</b> ${memberIndex}</div>
      </div>
    </div>

    <!-- Payment Details: 2-column layout matching desktop -->
    <div class="section-title">${t.payment_details}</div>
    <div class="pay-box">
      <div class="pay-grid">
        <div class="pay-col">
          <div class="pay-row"><span class="label">${t.share_amount}:</span><span class="val">${fc(share)}</span></div>
          <div class="pay-row"><span class="label">${t.normal_loan}:</span><span class="val">${fc(normLoan)}</span></div>
          <div class="pay-row"><span class="label">${t.normal_loan_interest}:</span><span class="val">${fc(normInt)}</span></div>
          <div class="pay-row"><span class="label">${t.special_loan}:</span><span class="val">${fc(specLoan)}</span></div>
          <div class="pay-row"><span class="label">${t.special_loan_interest}:</span><span class="val">${fc(specInt)}</span></div>
        </div>
        <div class="pay-divider"></div>
        <div class="pay-col">
          <div class="pay-row"><span class="label">${t.total_tenure}:</span><span class="val">${totalTenure}</span></div>
          <div class="pay-row"><span class="label">${t.paid_months}:</span><span class="val">${paidMonths}</span></div>
          <div class="pay-row"><span class="label">${t.remaining_months}:</span><span class="val">${remainingMonths}</span></div>
          <div class="pay-row"><span class="label">${t.outstanding_balance}:</span><span class="val">${fc(outBalance)}</span></div>
          <div class="pay-row" style="visibility:hidden"><span>&nbsp;</span></div>
        </div>
      </div>
    </div>
    <div class="subtotal-row"><span>Total:</span><span>${fc(leftSubtotal)}</span></div>

    <!-- Additional Charges -->
    <div class="section-title">${t.additional_charges}</div>
    <div class="add-box">
      ${addItemRows}
      <div class="add-separator"></div>
      <div class="add-total-row"><span class="label">Total:</span><span class="val">₹ __________</span></div>
      ${guaranteeRows}
      ${remarks ? `<div class="add-row remarks-row"><span class="label">${t.remarks}:</span><span class="val">${remarks}</span></div>` : ''}
    </div>

    <!-- Grand Total -->
    <div class="grand-total"><span>${t.total_amount}:</span><span>${fc(total)}</span><span class="plus">+ __________</span></div>

    <!-- Footer: Date left, Signature right -->
    <div class="r-footer">
      <div class="footer-left">
        <div class="date-line"><b>${t.date}:</b> ${currentDate}</div>
      </div>
      <div class="sig">
        <div class="sig-line"></div>
        <div class="sig-label">${t.authorized_signature}</div>
      </div>
    </div>

    <!-- Timestamp -->
    <div class="timestamp">Receipt generated on: ${timestamp}</div>`;
}

export const pdfService = {
  /**
   * Generate receipt HTML for a single member/month (full page)
   */
  generateReceiptHTML(
    society: Society,
    member: Member,
    monthlyData: MonthlyData,
    language: 'english' | 'telugu' = 'english',
    memberIndex: number = 1,
    guaranteeNormal?: string,
    guaranteeSpecial?: string
  ): string {
    const t = getTranslations(language);
    const monthYear = `${MONTH_NAMES[monthlyData.month - 1]} ${monthlyData.year}`;
    const currentDate = new Date().toLocaleDateString('en-IN');
    const fontFamily = language === 'telugu' ? "'Noto Sans Telugu', sans-serif" : "'Segoe UI', Arial, sans-serif";

    const body = receiptBodyHTML(society, member, monthlyData, t, monthYear, currentDate, memberIndex, guaranteeNormal, guaranteeSpecial);

    return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
      @page { margin: 12mm; }
      ${receiptCSS(fontFamily, false)}
    </style></head><body>
      <div class="receipt">${body}</div>
    </body></html>`;
  },

  /**
   * Generate bill book HTML — 2 receipts per page with cut lines
   * Members WITHOUT monthly_data still print — share from member, all else 0
   */
  generateBillBookHTML(
    society: Society,
    members: Member[],
    monthlyDataList: MonthlyData[],
    year: number,
    month: number,
    language: 'english' | 'telugu' = 'english',
    guaranteesMap?: Map<string, { normal?: string; special?: string }>
  ): string {
    const t = getTranslations(language);
    const monthYear = `${MONTH_NAMES[month - 1]} ${year}`;
    const currentDate = new Date().toLocaleDateString('en-IN');
    const fontFamily = language === 'telugu' ? "'Noto Sans Telugu', sans-serif" : "'Segoe UI', Arial, sans-serif";
    const dataMap = new Map(monthlyDataList.map(d => [d.member_id, d]));

    const receipts: string[] = [];
    for (let i = 0; i < members.length; i++) {
      const m = members[i];
      const d = dataMap.get(m.id) || null;
      const g = guaranteesMap?.get(m.id);
      const body = receiptBodyHTML(society, m, d, t, monthYear, currentDate, i + 1, g?.normal, g?.special);
      receipts.push(`<div class="receipt">${body}</div>`);

      if (i % 2 === 0 && i < members.length - 1) {
        receipts.push('<div class="cut-line">✂ - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - ✂</div>');
      } else if (i % 2 === 1 && i < members.length - 1) {
        receipts.push('<div class="page-break"></div>');
      }
    }

    return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
      @page { margin: 10mm; }
      ${receiptCSS(fontFamily, true)}
    </style></head><body>${receipts.join('')}</body></html>`;
  },

  /**
   * Generate metrics table HTML — matches desktop metrics_table_pdf_generator.py
   * Members WITHOUT monthly_data: share from member, all else 0, total = share
   */
  generateMetricsHTML(
    society: Society,
    members: Member[],
    monthlyDataList: MonthlyData[],
    year: number,
    month: number
  ): string {
    const monthYear = `${MONTH_NAMES[month - 1]} ${year}`;
    const dataMap = new Map(monthlyDataList.map(d => [d.member_id, d]));

    // Collect dynamic other payment column names
    const otherColNames = new Set<string>();
    monthlyDataList.forEach(d => {
      if (d.other_payments_data) {
        try {
          const items = typeof d.other_payments_data === 'string'
            ? JSON.parse(d.other_payments_data) : d.other_payments_data;
          if (Array.isArray(items)) items.forEach((i: { name: string }) => otherColNames.add(i.name));
        } catch {}
      }
    });
    const otherCols = [...otherColNames].sort();

    // Grand totals
    let tShare = 0, tNormal = 0, tNormalInt = 0, tSpecial = 0, tSpecialInt = 0;
    let tFine = 0, tExtra = 0, tTotal = 0, tOutN = 0, tOutS = 0;
    const tOther: Record<string, number> = {};
    otherCols.forEach(n => { tOther[n] = 0; });

    const fmt = (v: number) => v ? String(Math.round(v)) : '0';

    const rows = members.map((m, i) => {
      const d = dataMap.get(m.id);
      const share = d ? Number(d.share_amount || 0) : Number(m.share_amount || 0);
      const nl = Number(d?.normal_loan_payment || 0);
      const ni = Number(d?.normal_loan_interest || 0);
      const sl = Number(d?.special_loan_payment || 0);
      const si = Number(d?.special_loan_interest || 0);
      const fine = Number(d?.fine_amount || 0);
      const extra = Number(d?.extra_payments || 0);
      const pm = Number(d?.paid_months || 0);
      const tenure = Number(d?.total_tenure || 0);
      const rm = Math.max(tenure - pm, 0);
      const total = d ? (Number(d.total_amount || 0) || share) : share;
      const outN = Number(d?.outstanding_normal_balance || 0);
      const outS = Number(d?.outstanding_special_balance || 0);

      tShare += share; tNormal += nl; tNormalInt += ni; tSpecial += sl;
      tSpecialInt += si; tFine += fine; tExtra += extra; tTotal += total;
      tOutN += outN; tOutS += outS;

      let otherItems: { name: string; amount: number }[] = [];
      if (d?.other_payments_data) {
        try {
          const parsed = typeof d.other_payments_data === 'string'
            ? JSON.parse(d.other_payments_data) : d.other_payments_data;
          if (Array.isArray(parsed)) otherItems = parsed;
        } catch {}
      }

      const otherColCells = otherCols.map(n => {
        const item = otherItems.find(x => x.name === n);
        const val = item?.amount || 0;
        tOther[n] += val;
        return `<td class="n">${fmt(val)}</td>`;
      }).join('');

      const fineStyle = fine > 0 ? ' style="color:#e74c3c;font-weight:bold"' : '';
      const cls = i % 2 === 0 ? 'even' : 'odd';

      return `<tr class="${cls}"><td>${i + 1}</td><td class="name">${m.name}</td><td>${m.phone || ''}</td><td class="n">${fmt(share)}</td><td class="n">${fmt(pm)}</td><td class="n">${fmt(rm)}</td><td class="n">${fmt(nl)}</td><td class="n">${fmt(ni)}</td><td class="n">${fmt(sl)}</td><td class="n">${fmt(si)}</td><td class="n"${fineStyle}>${fmt(fine)}</td><td class="n">${fmt(extra)}</td>${otherColCells}<td class="n">${fmt(tenure)}</td><td class="n b">${fmt(total)}</td><td class="n">${fmt(outN)}</td><td class="n">${fmt(outS)}</td></tr>`;
    }).join('');

    const otherColHeaders = otherCols.map(n => `<th>${n}</th>`).join('');
    const otherColTotals = otherCols.map(n => `<td class="n">${fmt(tOther[n])}</td>`).join('');
    const timestamp = new Date().toLocaleString('en-IN');

    return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
      @page { size: landscape; margin: 8mm; }
      * { margin: 0; padding: 0; } body { font-family: Arial; font-size: 9px; padding: 12px; }
      .header-band { background: #e6ecf5; padding: 8px; margin-bottom: 4px; display: flex; align-items: center; justify-content: center; gap: 10px; }
      .header-band img { width: 36px; height: 36px; border-radius: 4px; object-fit: contain; }
      .header-band h1 { font-size: 16px; color: #2c3e50; margin: 0; }
      .header-band .addr { font-size: 9px; color: #666; }
      h2 { font-size: 12px; text-align: center; color: #2c3e50; margin-bottom: 8px; }
      table { width: 100%; border-collapse: collapse; border: 2px solid #505050; }
      th, td { border: 1px solid #b0b0b0; padding: 3px 4px; }
      th { background: #2f4f4f; color: white; font-size: 8px; white-space: nowrap; text-align: center; }
      td { font-size: 8px; text-align: center; }
      .n { text-align: right; } .b { font-weight: bold; }
      .name { text-align: left; white-space: nowrap; max-width: 110px; overflow: hidden; text-overflow: ellipsis; }
      .even td { background: #fff; } .odd td { background: #f5f5f5; }
      .total td { background: #ecf0f1; font-weight: bold; font-size: 9px; border-top: 2px solid #505050; }
      .grand td { background: #fff3cd; font-weight: 900; font-size: 9px; border-top: 2px solid #505050; }
      .footer { text-align: center; font-size: 8px; color: #666; margin-top: 6px; }
    </style></head><body>
      <div class="header-band">
        ${society.logo_url ? `<img src="${society.logo_url}" />` : ''}
        <div><h1>${society.name}</h1><div class="addr">${society.address}, ${society.city}</div></div>
      </div>
      <h2>Monthly Consolidated Report — ${monthYear}</h2>
      <table>
        <tr><th>ID</th><th>Name</th><th>Phone</th><th>Share</th><th>Paid Mnths</th><th>Rem Mnths</th><th>Ordinary Loan Amnt</th><th>Ordinary Loan Int</th><th>Special Loan Amnt</th><th>Special Loan Int</th><th>Fine</th><th>Extra Payment</th>${otherColHeaders}<th>Total Mnths</th><th>Total Amnt</th><th>Normal Outstanding Amnt</th><th>Special Outstanding Amnt</th></tr>
      ${rows}
      <tr class="grand"><td colspan="3">Grand Total (${members.length})</td><td class="n">${fmt(tShare)}</td><td></td><td></td><td class="n">${fmt(tNormal)}</td><td class="n">${fmt(tNormalInt)}</td><td class="n">${fmt(tSpecial)}</td><td class="n">${fmt(tSpecialInt)}</td><td class="n">${fmt(tFine)}</td><td class="n">${fmt(tExtra)}</td>${otherColTotals}<td></td><td class="n b">${fmt(tTotal)}</td><td class="n">${fmt(tOutN)}</td><td class="n">${fmt(tOutS)}</td></tr>
      </table>
      <div class="footer">Generated on: ${timestamp}</div>
    </body></html>`;
  },
};
