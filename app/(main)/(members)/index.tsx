import React, { useState, useCallback, useRef, useEffect } from 'react';
import { View, StyleSheet, FlatList, RefreshControl, TouchableOpacity, Animated, Alert, Modal } from 'react-native';
import { Text, FAB, Button } from 'react-native-paper';
import { router, useFocusEffect } from 'expo-router';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useSociety } from '../../../src/providers/SocietyProvider';
import { memberService } from '../../../src/services/member.service';
import { monthlyDataService } from '../../../src/services/monthly-data.service';
import { loanService } from '../../../src/services/loan.service';
import { pdfService } from '../../../src/services/pdf.service';
import { SearchBar } from '../../../src/components/common/SearchBar';
import { COLORS } from '../../../src/lib/constants';
import type { Member } from '../../../src/types';

const AVATAR_COLORS = ['#8e44ad', '#3498db', '#e67e22', '#2ecc71', '#e74c3c', '#1abc9c', '#9b59b6', '#34495e', '#f39c12', '#16a085'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function getAvatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function AnimatedCard({ children, index, onPress }: { children: React.ReactNode; index: number; onPress: () => void }) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    const delay = Math.min(index * 50, 400);
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, delay, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 300, delay, useNativeDriver: true }),
    ]).start();
  }, []);

  return (
    <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
      <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={s.card}>
        {children}
      </TouchableOpacity>
    </Animated.View>
  );
}

export default function MembersScreen() {
  const { currentSociety, isAdmin } = useSociety();
  const [members, setMembers] = useState<Member[]>([]);
  const [filtered, setFiltered] = useState<Member[]>([]);
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  async function loadMembers() {
    if (!currentSociety) return;
    const data = await memberService.getMembers(currentSociety.id);
    setMembers(data);
    filterMembers(data, search);
  }

  useFocusEffect(useCallback(() => { loadMembers(); }, [currentSociety]));

  function filterMembers(list: Member[], query: string) {
    if (!query.trim()) { setFiltered(list); return; }
    const q = query.toLowerCase();
    setFiltered(list.filter(m => m.name.toLowerCase().includes(q) || m.phone.includes(q)));
  }

  function handleSearch(text: string) {
    setSearch(text);
    filterMembers(members, text);
  }

  async function onRefresh() {
    setRefreshing(true);
    await loadMembers();
    setRefreshing(false);
  }

  const committeeCount = members.filter(m => m.is_committee_member).length;
  const [billBookLoading, setBillBookLoading] = useState(false);
  const [showBillBookPicker, setShowBillBookPicker] = useState(false);
  const nowDate = new Date();
  const [bbYear, setBbYear] = useState(nowDate.getFullYear());
  const [bbMonth, setBbMonth] = useState(nowDate.getMonth() + 1);
  const [bbMode, setBbMode] = useState<'print' | 'share'>('print');

  function handleBillBook() {
    if (!currentSociety) return;
    setBbYear(new Date().getFullYear());
    setBbMonth(new Date().getMonth() + 1);
    setShowBillBookPicker(true);
  }

  function confirmBillBook(mode: 'print' | 'share') {
    setShowBillBookPicker(false);
    doBillBook(mode, bbYear, bbMonth);
  }

  async function doBillBook(mode: 'print' | 'share', year: number, month: number) {
    if (!currentSociety) return;
    setBillBookLoading(true);
    try {
      const mdList = await monthlyDataService.getAllMembersMonthlyData(currentSociety.id, year, month);

      // Fetch guarantee names for all filtered members
      const guaranteesMap = new Map<string, { normal?: string; special?: string }>();
      await Promise.all(filtered.map(async (m) => {
        try {
          const activeLoans = await loanService.getActiveLoansForPeriod(m.id, year, month);
          const normal = activeLoans.find(l => l.loan_type === 'normal')?.guarantee_name || undefined;
          const special = activeLoans.find(l => l.loan_type === 'special')?.guarantee_name || undefined;
          if (normal || special) guaranteesMap.set(m.id, { normal, special });
        } catch {}
      }));

      const html = pdfService.generateBillBookHTML(currentSociety, filtered, mdList, year, month, 'english', guaranteesMap);
      if (mode === 'print') {
        await Print.printAsync({ html });
      } else {
        const { uri } = await Print.printToFileAsync({ html });
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Share Bill Book' });
      }
    } catch (err: any) {
      Alert.alert('Error', err.message);
    }
    setBillBookLoading(false);
  }

  function renderMember({ item, index }: { item: Member; index: number }) {
    const avatarBg = getAvatarColor(item.name);
    const initials = item.name.split(' ').map(w => w[0]?.toUpperCase()).filter(Boolean).slice(0, 2).join('');
    return (
      <AnimatedCard index={index} onPress={() => router.push(`/(main)/(members)/${item.id}`)}>
        {/* Left accent */}
        {item.is_committee_member && <View style={[s.cardAccent, { backgroundColor: avatarBg }]} />}

        <View style={s.cardBody}>
          {/* Avatar */}
          <View style={[s.avatar, { backgroundColor: avatarBg + '18' }]}>
            <Text style={[s.avatarText, { color: avatarBg }]}>{initials || '?'}</Text>
          </View>

          {/* Info */}
          <View style={s.info}>
            <Text style={s.name} numberOfLines={1}>{item.name}</Text>
            <View style={s.metaRow}>
              <View style={s.phonePill}>
                <Text style={s.phoneText}>{item.phone}</Text>
              </View>
              {item.email && <Text style={s.email} numberOfLines={1}>{item.email}</Text>}
            </View>
          </View>

          {/* Right side */}
          <View style={s.right}>
            {item.is_committee_member && (
              <View style={[s.roleBadge, { backgroundColor: avatarBg + '15', borderColor: avatarBg + '30' }]}>
                <Text style={[s.roleBadgeText, { color: avatarBg }]}>{item.member_type}</Text>
              </View>
            )}
            <View style={s.shareRow}>
              <Text style={s.shareLabel}>Share</Text>
              <Text style={s.shareValue}>₹{item.share_amount.toLocaleString('en-IN')}</Text>
            </View>
            <Text style={s.indexText}>#{index + 1}</Text>
          </View>
        </View>

        {/* Bottom arrow indicator */}
        <View style={s.arrowWrap}><Text style={s.arrow}>›</Text></View>
      </AnimatedCard>
    );
  }

  return (
    <View style={s.container}>
      {/* Header */}
      <View style={s.header}>
        <SearchBar value={search} onChangeText={handleSearch} placeholder="Search by name or phone..." />
        <View style={s.statsRow}>
          <View style={s.statChip}>
            <Text style={s.statNum}>{filtered.length}</Text>
            <Text style={s.statLabel}>{filtered.length !== 1 ? 'Members' : 'Member'}</Text>
          </View>
          {committeeCount > 0 && (
            <View style={[s.statChip, { backgroundColor: COLORS.primary + '08', borderColor: COLORS.primary + '20' }]}>
              <Text style={[s.statNum, { color: COLORS.primary }]}>{committeeCount}</Text>
              <Text style={[s.statLabel, { color: COLORS.primary }]}>Committee</Text>
            </View>
          )}
          {search.trim() !== '' && filtered.length !== members.length && (
            <View style={[s.statChip, { backgroundColor: COLORS.warning + '08', borderColor: COLORS.warning + '20' }]}>
              <Text style={[s.statLabel, { color: COLORS.warning }]}>of {members.length} total</Text>
            </View>
          )}
          <View style={{ flex: 1 }} />
          <Button mode="contained" icon="book-open-variant" onPress={handleBillBook}
            loading={billBookLoading} disabled={billBookLoading} compact
            style={s.billBookBtn} labelStyle={s.billBookLabel}>Bill Book</Button>
        </View>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={renderMember}
        contentContainerStyle={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={s.empty}>
            <View style={s.emptyCircle}>
              <Text style={s.emptyIcon}>👥</Text>
            </View>
            <Text style={s.emptyTitle}>{search ? 'No members found' : 'No members yet'}</Text>
            <Text style={s.emptyHint}>{search ? 'Try a different search' : isAdmin ? 'Tap + to add the first member' : ''}</Text>
          </View>
        }
      />

      {isAdmin && (
        <FAB icon="plus" style={s.fab} onPress={() => router.push('/(main)/(members)/add')} color="#fff" />
      )}

      {/* Bill Book Month/Year Picker */}
      <Modal visible={showBillBookPicker} transparent animationType="slide">
        <View style={bb.overlay}>
          <View style={bb.sheet}>
            <View style={bb.header}>
              <Text style={bb.title}>Bill Book</Text>
              <TouchableOpacity onPress={() => setShowBillBookPicker(false)}><Text style={bb.cancel}>Cancel</Text></TouchableOpacity>
            </View>

            {/* Year selector */}
            <View style={bb.yearRow}>
              <TouchableOpacity onPress={() => setBbYear(y => y - 1)} style={bb.yearArrow}><Text style={bb.yearArrowText}>‹</Text></TouchableOpacity>
              <Text style={bb.yearText}>{bbYear}</Text>
              <TouchableOpacity onPress={() => setBbYear(y => y + 1)} style={bb.yearArrow}><Text style={bb.yearArrowText}>›</Text></TouchableOpacity>
            </View>

            {/* Month grid */}
            <View style={bb.monthGrid}>
              {MONTHS.map((m, i) => {
                const sel = (i + 1) === bbMonth;
                return (
                  <TouchableOpacity key={m} style={[bb.monthCell, sel && bb.monthCellSel]} onPress={() => setBbMonth(i + 1)} activeOpacity={0.7}>
                    <Text style={[bb.monthText, sel && bb.monthTextSel]}>{m}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={bb.info}>{filtered.length} members — {MONTHS[bbMonth - 1]} {bbYear}</Text>

            {/* Actions */}
            <View style={bb.actions}>
              <TouchableOpacity style={[bb.actionBtn, { backgroundColor: COLORS.primary }]} onPress={() => confirmBillBook('print')} activeOpacity={0.7}>
                <Text style={bb.actionText}>Print Preview</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[bb.actionBtn, { backgroundColor: COLORS.secondary }]} onPress={() => confirmBillBook('share')} activeOpacity={0.7}>
                <Text style={bb.actionText}>Share PDF</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },

  // Header
  header: { padding: 16, paddingBottom: 8 },
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  statChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: COLORS.card, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5,
    borderWidth: 1, borderColor: COLORS.border,
  },
  statNum: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  statLabel: { fontSize: 11, color: COLORS.textLight, fontWeight: '500' },
  billBookBtn: { borderRadius: 10, height: 34, justifyContent: 'center', paddingHorizontal: 2 },
  billBookLabel: { fontSize: 11, marginHorizontal: 4 },

  // List
  list: { paddingHorizontal: 16, paddingBottom: 80 },

  // Card
  card: {
    backgroundColor: COLORS.card, borderRadius: 16, marginBottom: 10,
    flexDirection: 'row', overflow: 'hidden',
    elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8,
  },
  cardAccent: { width: 4 },
  cardBody: { flex: 1, flexDirection: 'row', alignItems: 'center', padding: 14, paddingRight: 6 },

  // Avatar
  avatar: {
    width: 48, height: 48, borderRadius: 14,
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  avatarText: { fontSize: 17, fontWeight: '800' },

  // Info
  info: { flex: 1, marginRight: 8 },
  name: { fontSize: 16, fontWeight: '700', color: COLORS.text, letterSpacing: -0.2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 5, gap: 8 },
  phonePill: {
    backgroundColor: COLORS.background, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2,
  },
  phoneText: { fontSize: 12, fontWeight: '600', color: COLORS.textLight },
  email: { fontSize: 11, color: COLORS.textLight, flex: 1 },

  // Right
  right: { alignItems: 'flex-end', minWidth: 70 },
  roleBadge: {
    borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3, borderWidth: 1, marginBottom: 4,
  },
  roleBadgeText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.3 },
  shareRow: { alignItems: 'flex-end' },
  shareLabel: { fontSize: 9, color: COLORS.textLight, textTransform: 'uppercase', letterSpacing: 0.3 },
  shareValue: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginTop: 1 },
  indexText: { fontSize: 10, color: COLORS.border, marginTop: 4, fontWeight: '600' },

  // Arrow
  arrowWrap: { justifyContent: 'center', paddingRight: 10 },
  arrow: { fontSize: 20, color: COLORS.border, fontWeight: '300' },

  // Empty
  empty: { alignItems: 'center', paddingTop: 80 },
  emptyCircle: {
    width: 80, height: 80, borderRadius: 40, backgroundColor: COLORS.primary + '0A',
    justifyContent: 'center', alignItems: 'center', marginBottom: 16,
  },
  emptyIcon: { fontSize: 36 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text, marginBottom: 4 },
  emptyHint: { fontSize: 13, color: COLORS.textLight },

  // FAB
  fab: { position: 'absolute', right: 20, bottom: 20, backgroundColor: COLORS.primary, borderRadius: 16 },
});

const bb = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: COLORS.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 34 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  title: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  cancel: { fontSize: 15, fontWeight: '600', color: COLORS.textLight },
  yearRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 20, paddingVertical: 14 },
  yearArrow: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.background, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  yearArrowText: { fontSize: 22, fontWeight: '600', color: COLORS.text },
  yearText: { fontSize: 22, fontWeight: '800', color: COLORS.text, minWidth: 70, textAlign: 'center' },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, gap: 10, justifyContent: 'center' },
  monthCell: { width: 72, height: 42, borderRadius: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background, borderWidth: 1.5, borderColor: COLORS.border },
  monthCellSel: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  monthText: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  monthTextSel: { color: '#fff', fontWeight: '800' },
  info: { textAlign: 'center', fontSize: 12, color: COLORS.textLight, marginTop: 12, marginBottom: 8 },
  actions: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, marginTop: 8 },
  actionBtn: { flex: 1, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  actionText: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
