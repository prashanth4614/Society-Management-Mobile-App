import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, Alert } from 'react-native';
import { Text, DataTable, Button } from 'react-native-paper';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useSociety } from '../../../src/providers/SocietyProvider';
import { memberService } from '../../../src/services/member.service';
import { monthlyDataService } from '../../../src/services/monthly-data.service';
import { pdfService } from '../../../src/services/pdf.service';
import { MonthSelector } from '../../../src/components/common/MonthSelector';
import { COLORS } from '../../../src/lib/constants';
import type { Member, MonthlyData } from '../../../src/types';

export default function MetricsScreen() {
  const { currentSociety } = useSociety();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [members, setMembers] = useState<Member[]>([]);
  const [monthlyData, setMonthlyData] = useState<MonthlyData[]>([]);
  const [exporting, setExporting] = useState(false);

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

  const dataMap = new Map(monthlyData.map(d => [d.member_id, d]));

  let tShare = 0, tNorm = 0, tNormI = 0, tSpec = 0, tSpecI = 0, tFine = 0, tExtra = 0, tOther = 0, tTotal = 0;
  const rows = members.map(m => {
    const d = dataMap.get(m.id);
    const s = Number(d?.share_amount || 0), nl = Number(d?.normal_loan_payment || 0);
    const ni = Number(d?.normal_loan_interest || 0), sl = Number(d?.special_loan_payment || 0);
    const si = Number(d?.special_loan_interest || 0), f = Number(d?.fine_amount || 0);
    const e = Number(d?.extra_payments || 0), o = Number(d?.other_payments || 0);
    const t = Number(d?.total_amount || 0);
    tShare += s; tNorm += nl; tNormI += ni; tSpec += sl; tSpecI += si; tFine += f; tExtra += e; tOther += o; tTotal += t;
    return { member: m, s, nl, ni, sl, si, f, e, o, t };
  });

  async function handleExportPDF() {
    if (!currentSociety) return;
    setExporting(true);
    try {
      const html = pdfService.generateMetricsHTML(currentSociety, members, monthlyData, year, month);
      const { uri } = await Print.printToFileAsync({ html, width: 842, height: 595 }); // landscape A4
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Share Metrics Report' });
    } catch (err: any) {
      Alert.alert('Error', err.message);
    }
    setExporting(false);
  }

  const MONTHS = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  return (
    <ScrollView style={s.container} contentContainerStyle={s.scroll}>
      <MonthSelector year={year} month={month} onChange={(y, m) => { setYear(y); setMonth(m); }} />

      <View style={s.actions}>
        <Text style={s.count}>{members.length} members</Text>
        <Button mode="contained" icon="file-pdf-box" onPress={handleExportPDF} loading={exporting} disabled={exporting} compact>Export PDF</Button>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator>
        <DataTable>
          <DataTable.Header>
            <DataTable.Title style={s.nameCol}>Name</DataTable.Title>
            <DataTable.Title numeric style={s.numCol}>Share</DataTable.Title>
            <DataTable.Title numeric style={s.numCol}>Normal</DataTable.Title>
            <DataTable.Title numeric style={s.numCol}>N.Int</DataTable.Title>
            <DataTable.Title numeric style={s.numCol}>Special</DataTable.Title>
            <DataTable.Title numeric style={s.numCol}>S.Int</DataTable.Title>
            <DataTable.Title numeric style={s.numCol}>Fine</DataTable.Title>
            <DataTable.Title numeric style={s.numCol}>Extra</DataTable.Title>
            <DataTable.Title numeric style={s.numCol}>Other</DataTable.Title>
            <DataTable.Title numeric style={s.totalCol}>Total</DataTable.Title>
          </DataTable.Header>

          {rows.map((r, i) => (
            <DataTable.Row key={r.member.id}>
              <DataTable.Cell style={s.nameCol}><Text numberOfLines={1} style={s.nameText}>{r.member.name}</Text></DataTable.Cell>
              <DataTable.Cell numeric style={s.numCol}>{r.s}</DataTable.Cell>
              <DataTable.Cell numeric style={s.numCol}>{r.nl}</DataTable.Cell>
              <DataTable.Cell numeric style={s.numCol}>{r.ni}</DataTable.Cell>
              <DataTable.Cell numeric style={s.numCol}>{r.sl}</DataTable.Cell>
              <DataTable.Cell numeric style={s.numCol}>{r.si}</DataTable.Cell>
              <DataTable.Cell numeric style={s.numCol}>{r.f}</DataTable.Cell>
              <DataTable.Cell numeric style={s.numCol}>{r.e}</DataTable.Cell>
              <DataTable.Cell numeric style={s.numCol}>{r.o}</DataTable.Cell>
              <DataTable.Cell numeric style={s.totalCol}><Text style={s.totalText}>{r.t}</Text></DataTable.Cell>
            </DataTable.Row>
          ))}

          <DataTable.Row style={s.summaryRow}>
            <DataTable.Cell style={s.nameCol}><Text style={s.summaryText}>TOTAL</Text></DataTable.Cell>
            <DataTable.Cell numeric style={s.numCol}><Text style={s.summaryText}>{tShare}</Text></DataTable.Cell>
            <DataTable.Cell numeric style={s.numCol}><Text style={s.summaryText}>{tNorm}</Text></DataTable.Cell>
            <DataTable.Cell numeric style={s.numCol}><Text style={s.summaryText}>{tNormI}</Text></DataTable.Cell>
            <DataTable.Cell numeric style={s.numCol}><Text style={s.summaryText}>{tSpec}</Text></DataTable.Cell>
            <DataTable.Cell numeric style={s.numCol}><Text style={s.summaryText}>{tSpecI}</Text></DataTable.Cell>
            <DataTable.Cell numeric style={s.numCol}><Text style={s.summaryText}>{tFine}</Text></DataTable.Cell>
            <DataTable.Cell numeric style={s.numCol}><Text style={s.summaryText}>{tExtra}</Text></DataTable.Cell>
            <DataTable.Cell numeric style={s.numCol}><Text style={s.summaryText}>{tOther}</Text></DataTable.Cell>
            <DataTable.Cell numeric style={s.totalCol}><Text style={[s.summaryText, { color: COLORS.primary }]}>{tTotal}</Text></DataTable.Cell>
          </DataTable.Row>
        </DataTable>
      </ScrollView>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 16, paddingBottom: 40 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 12 },
  count: { color: COLORS.textLight, fontSize: 13 },
  nameCol: { minWidth: 120 },
  numCol: { minWidth: 65 },
  totalCol: { minWidth: 75 },
  nameText: { fontSize: 12, color: COLORS.text },
  totalText: { fontWeight: '700', color: COLORS.text },
  summaryRow: { backgroundColor: COLORS.primary + '10' },
  summaryText: { fontWeight: '700', fontSize: 12 },
});
