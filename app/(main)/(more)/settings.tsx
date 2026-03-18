import React, { useEffect, useState, useRef } from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, TouchableOpacity, Alert, Animated, ActivityIndicator, Modal, Image } from 'react-native';
import { Text, TextInput, Divider } from 'react-native-paper';
import * as ImagePicker from 'expo-image-picker';
import { useSociety } from '../../../src/providers/SocietyProvider';
import { societyService } from '../../../src/services/society.service';
import { COLORS } from '../../../src/lib/constants';
import type { CommitteeRole } from '../../../src/types';

const FY_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export default function SettingsScreen() {
  const { currentSociety, isAdmin, refreshMemberships } = useSociety();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Society fields
  const [name, setName] = useState('');
  const [regNo, setRegNo] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');
  const [contact, setContact] = useState('');
  const [email, setEmail] = useState('');
  const [established, setEstablished] = useState('');
  const [fyStart, setFyStart] = useState(4);
  const [fyEnd, setFyEnd] = useState(3);

  // Logo
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Committee roles
  const [roles, setRoles] = useState<CommitteeRole[]>([]);
  const [newRoleName, setNewRoleName] = useState('');
  const [showFyPicker, setShowFyPicker] = useState<'start' | 'end' | null>(null);

  // Save animation
  const [showSaveOverlay, setShowSaveOverlay] = useState(false);
  const [saved, setSaved] = useState(false);
  const checkScale = useRef(new Animated.Value(0)).current;
  const checkOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => { if (currentSociety) loadData(); }, [currentSociety]);

  async function loadData() {
    if (!currentSociety) return;
    setLoading(true);
    const soc = await societyService.getSociety(currentSociety.id);
    if (soc) {
      setName(soc.name); setRegNo(soc.registration_number || '');
      setAddress(soc.address); setCity(soc.city); setState(soc.state);
      setPincode(soc.pincode); setContact(soc.contact);
      setEmail(soc.email || ''); setEstablished(soc.established_date || '');
      setFyStart(soc.financial_year_start_month); setFyEnd(soc.financial_year_end_month);
      setLogoUrl(soc.logo_url || null);
    }
    const r = await societyService.getCommitteeRoles(currentSociety.id);
    setRoles(r);
    setLoading(false);
  }

  async function handlePickLogo() {
    if (!currentSociety || !isAdmin) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert('Permission needed', 'Allow photo access to upload logo'); return; }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (result.canceled || !result.assets[0]) return;

    setUploadingLogo(true);
    const { url, error: uploadErr } = await societyService.uploadLogo(currentSociety.id, result.assets[0].uri);
    setUploadingLogo(false);
    if (uploadErr) { Alert.alert('Upload Failed', uploadErr); return; }
    setLogoUrl(url);
    await refreshMemberships();
  }

  async function handleRemoveLogo() {
    if (!currentSociety || !isAdmin) return;
    Alert.alert('Remove Logo', 'Remove society logo?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        const { error: e } = await societyService.removeLogo(currentSociety.id);
        if (e) { Alert.alert('Error', e); return; }
        setLogoUrl(null);
        await refreshMemberships();
      }},
    ]);
  }

  async function handleSave() {
    if (!currentSociety || !isAdmin) return;
    if (!name.trim()) { setError('Society name is required'); return; }
    if (!contact.trim()) { setError('Contact number is required'); return; }

    setError(''); setShowSaveOverlay(true); setSaved(false);
    checkScale.setValue(0); checkOpacity.setValue(0);

    const { error: e } = await societyService.updateSociety(currentSociety.id, {
      name: name.trim(), registration_number: regNo.trim() || undefined,
      address: address.trim(), city: city.trim(), state: state.trim(),
      pincode: pincode.trim(), contact: contact.trim(),
      email: email.trim() || undefined, established_date: established.trim() || undefined,
      financial_year_start_month: fyStart, financial_year_end_month: fyEnd,
    });

    if (e) { setShowSaveOverlay(false); setError(e); return; }

    await refreshMemberships();
    setSaved(true);
    Animated.parallel([
      Animated.spring(checkScale, { toValue: 1, tension: 60, friction: 6, useNativeDriver: true }),
      Animated.timing(checkOpacity, { toValue: 1, duration: 250, useNativeDriver: true }),
    ]).start(() => { setTimeout(() => setShowSaveOverlay(false), 800); });
  }

  async function handleAddRole() {
    if (!currentSociety || !newRoleName.trim()) return;
    const nextLevel = roles.length > 0 ? Math.max(...roles.map(r => r.role_level)) + 1 : 1;
    const { error: e } = await societyService.addCommitteeRole(currentSociety.id, newRoleName.trim(), nextLevel);
    if (e) { setError(e); return; }
    setNewRoleName('');
    const r = await societyService.getCommitteeRoles(currentSociety.id);
    setRoles(r);
  }

  async function handleDeleteRole(role: CommitteeRole) {
    Alert.alert('Delete Role', `Remove "${role.role_name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        await societyService.deleteCommitteeRole(role.id);
        setRoles(roles.filter(r => r.id !== role.id));
      }},
    ]);
  }

  if (loading) return <View style={s.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>;

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">

        {/* ── Society Info ── */}
        <View style={s.section}>
          <View style={s.sectionHeader}>
            <View style={[s.sectionIcon, { backgroundColor: COLORS.primary + '12' }]}>
              <Text style={{ fontSize: 16 }}>🏛️</Text>
            </View>
            <Text style={s.sectionTitle}>Society Information</Text>
          </View>

          <View style={s.fieldCard}>
            {/* Logo */}
            <View style={s.logoSection}>
              <TouchableOpacity style={s.logoWrap} onPress={isAdmin ? handlePickLogo : undefined} activeOpacity={0.7} disabled={uploadingLogo}>
                {uploadingLogo ? (
                  <ActivityIndicator size="small" color={COLORS.primary} />
                ) : logoUrl ? (
                  <Image source={{ uri: logoUrl }} style={s.logoImg} />
                ) : (
                  <View style={s.logoPlaceholder}><Text style={s.logoPlaceholderText}>+</Text></View>
                )}
              </TouchableOpacity>
              <View style={s.logoActions}>
                <Text style={s.logoLabel}>Society Logo</Text>
                {isAdmin && (
                  <View style={s.logoBtnRow}>
                    <TouchableOpacity onPress={handlePickLogo} disabled={uploadingLogo}>
                      <Text style={s.logoChangeText}>{logoUrl ? 'Change' : 'Upload'}</Text>
                    </TouchableOpacity>
                    {logoUrl && (
                      <TouchableOpacity onPress={handleRemoveLogo}>
                        <Text style={s.logoRemoveText}>Remove</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </View>
            </View>
            <View style={{ height: 8 }} />
            <Field label="Society Name *" value={name} onChange={isAdmin ? setName : undefined} />
            <Field label="Registration Number" value={regNo} onChange={isAdmin ? setRegNo : undefined} />
            <Field label="Contact *" value={contact} onChange={isAdmin ? (v) => setContact(v.replace(/[^0-9+\- ]/g, '')) : undefined} keyboard="phone-pad" />
            <Field label="Email" value={email} onChange={isAdmin ? setEmail : undefined} keyboard="email-address" />
            <Field label="Address" value={address} onChange={isAdmin ? setAddress : undefined} multiline />
            <View style={s.rowFields}>
              <View style={{ flex: 1 }}><Field label="City" value={city} onChange={isAdmin ? setCity : undefined} /></View>
              <View style={{ width: 10 }} />
              <View style={{ flex: 1 }}><Field label="State" value={state} onChange={isAdmin ? setState : undefined} /></View>
            </View>
            <View style={s.rowFields}>
              <View style={{ flex: 1 }}><Field label="Pincode" value={pincode} onChange={isAdmin ? (v) => setPincode(v.replace(/\D/g, '').slice(0, 6)) : undefined} keyboard="numeric" /></View>
              <View style={{ width: 10 }} />
              <View style={{ flex: 1 }}><Field label="Established" value={established} onChange={isAdmin ? setEstablished : undefined} placeholder="YYYY-MM-DD" /></View>
            </View>
          </View>
        </View>

        {/* ── Financial Year ── */}
        <View style={s.section}>
          <View style={s.sectionHeader}>
            <View style={[s.sectionIcon, { backgroundColor: COLORS.success + '12' }]}>
              <Text style={{ fontSize: 16 }}>📊</Text>
            </View>
            <Text style={s.sectionTitle}>Financial Year</Text>
          </View>

          <View style={s.fieldCard}>
            <View style={s.fyRow}>
              <TouchableOpacity style={s.fyBtn} onPress={isAdmin ? () => setShowFyPicker('start') : undefined} activeOpacity={0.7}>
                <Text style={s.fyLabel}>Start</Text>
                <Text style={s.fyValue}>{FY_MONTHS[fyStart - 1]}</Text>
              </TouchableOpacity>
              <Text style={s.fyArrow}>→</Text>
              <TouchableOpacity style={s.fyBtn} onPress={isAdmin ? () => setShowFyPicker('end') : undefined} activeOpacity={0.7}>
                <Text style={s.fyLabel}>End</Text>
                <Text style={s.fyValue}>{FY_MONTHS[fyEnd - 1]}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* ── Committee Roles ── */}
        <View style={s.section}>
          <View style={s.sectionHeader}>
            <View style={[s.sectionIcon, { backgroundColor: '#9b59b6' + '12' }]}>
              <Text style={{ fontSize: 16 }}>👥</Text>
            </View>
            <Text style={s.sectionTitle}>Committee Roles</Text>
            <Text style={s.sectionCount}>{roles.length}</Text>
          </View>

          <View style={s.fieldCard}>
            {roles.map((role, i) => (
              <View key={role.id} style={[s.roleRow, i < roles.length - 1 && { borderBottomWidth: 1, borderBottomColor: COLORS.border + '40' }]}>
                <View style={[s.roleBadge, { backgroundColor: '#9b59b6' + '12' }]}>
                  <Text style={[s.roleBadgeText, { color: '#9b59b6' }]}>{role.role_level}</Text>
                </View>
                <Text style={s.roleName}>{role.role_name}</Text>
                {isAdmin && (
                  <TouchableOpacity onPress={() => handleDeleteRole(role)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                    <Text style={s.roleDelete}>✕</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
            {isAdmin && (
              <View style={s.addRoleRow}>
                <TextInput
                  value={newRoleName}
                  onChangeText={setNewRoleName}
                  mode="outlined"
                  placeholder="New role name"
                  style={s.addRoleInput}
                  outlineStyle={{ borderRadius: 10 }}
                  dense
                />
                <TouchableOpacity
                  style={[s.addRoleBtn, !newRoleName.trim() && { opacity: 0.4 }]}
                  onPress={handleAddRole}
                  disabled={!newRoleName.trim()}
                  activeOpacity={0.7}
                >
                  <Text style={s.addRoleBtnText}>+ Add</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>

        {error ? <View style={s.errorBanner}><Text style={s.errorText}>{error}</Text></View> : null}

        {/* ── Save Button ── */}
        {isAdmin && (
          <TouchableOpacity style={s.saveBtn} onPress={handleSave} activeOpacity={0.8}>
            <Text style={s.saveBtnText}>Save Settings</Text>
          </TouchableOpacity>
        )}

        {!isAdmin && (
          <View style={s.readOnlyBanner}>
            <Text style={s.readOnlyText}>View only — admin access required to edit</Text>
          </View>
        )}
      </ScrollView>

      {/* ── FY Month Picker ── */}
      <Modal visible={showFyPicker !== null} transparent animationType="slide">
        <View style={mp.overlay}>
          <View style={mp.sheet}>
            <View style={mp.sheetHeader}>
              <Text style={mp.sheetTitle}>{showFyPicker === 'start' ? 'FY Start Month' : 'FY End Month'}</Text>
              <TouchableOpacity onPress={() => setShowFyPicker(null)}><Text style={mp.done}>Done</Text></TouchableOpacity>
            </View>
            <View style={mp.monthGrid}>
              {FY_MONTHS.map((m, i) => {
                const sel = showFyPicker === 'start' ? (i + 1) === fyStart : (i + 1) === fyEnd;
                return (
                  <TouchableOpacity key={m}
                    style={[mp.monthCell, sel && { backgroundColor: COLORS.success, borderColor: COLORS.success }]}
                    onPress={() => { if (showFyPicker === 'start') setFyStart(i + 1); else setFyEnd(i + 1); setShowFyPicker(null); }}
                    activeOpacity={0.7}>
                    <Text style={[mp.monthCellText, sel && { color: '#fff', fontWeight: '800' }]}>{m.slice(0, 3)}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Save Overlay ── */}
      <Modal visible={showSaveOverlay} transparent animationType="fade">
        <View style={ov.overlay}>
          <View style={ov.card}>
            {saved ? (
              <Animated.View style={[ov.successWrap, { opacity: checkOpacity, transform: [{ scale: checkScale }] }]}>
                <View style={ov.successCircle}><Text style={ov.successCheck}>✓</Text></View>
                <Text style={ov.successText}>Settings Saved!</Text>
              </Animated.View>
            ) : (
              <View style={ov.loadingWrap}>
                <ActivityIndicator size="large" color={COLORS.primary} />
                <Text style={ov.loadingText}>Saving settings...</Text>
              </View>
            )}
          </View>
        </View>
      </Modal>

    </KeyboardAvoidingView>
  );
}

function Field({ label, value, onChange, keyboard, multiline, placeholder }: {
  label: string; value: string; onChange?: (v: string) => void; keyboard?: 'phone-pad' | 'email-address' | 'numeric'; multiline?: boolean; placeholder?: string;
}) {
  return (
    <View style={s.fieldWrap}>
      <Text style={s.fieldLabel}>{label}</Text>
      {onChange ? (
        <TextInput
          value={value}
          onChangeText={onChange}
          mode="flat"
          keyboardType={keyboard}
          multiline={multiline}
          numberOfLines={multiline ? 2 : 1}
          placeholder={placeholder}
          style={s.fieldInput}
          underlineColor={COLORS.border}
          activeUnderlineColor={COLORS.primary}
          dense
        />
      ) : (
        <Text style={s.fieldReadOnly}>{value || '—'}</Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  scroll: { padding: 16, paddingBottom: 40 },

  // Section
  section: { marginBottom: 16 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  sectionIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, flex: 1 },
  sectionCount: { fontSize: 13, fontWeight: '700', color: COLORS.textLight, backgroundColor: COLORS.background, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },

  // Field card
  fieldCard: {
    backgroundColor: COLORS.card, borderRadius: 16, padding: 16,
    elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4,
  },
  // Logo
  logoSection: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 4 },
  logoWrap: { width: 64, height: 64, borderRadius: 14, backgroundColor: COLORS.background, borderWidth: 2, borderColor: COLORS.border, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  logoImg: { width: 64, height: 64, borderRadius: 14 },
  logoPlaceholder: { justifyContent: 'center', alignItems: 'center' },
  logoPlaceholderText: { fontSize: 24, color: COLORS.textLight, fontWeight: '300' },
  logoActions: { flex: 1 },
  logoLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textLight, textTransform: 'uppercase', letterSpacing: 0.3 },
  logoBtnRow: { flexDirection: 'row', gap: 16, marginTop: 4 },
  logoChangeText: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  logoRemoveText: { fontSize: 13, fontWeight: '700', color: COLORS.danger },

  rowFields: { flexDirection: 'row' },
  fieldWrap: { marginBottom: 12 },
  fieldLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textLight, textTransform: 'uppercase', letterSpacing: 0.3, marginBottom: 4 },
  fieldInput: { backgroundColor: 'transparent', fontSize: 15, paddingHorizontal: 0 },
  fieldReadOnly: { fontSize: 15, fontWeight: '500', color: COLORS.text, paddingVertical: 8 },

  // FY
  fyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fyBtn: { flex: 1, backgroundColor: COLORS.background, borderRadius: 12, padding: 14, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  fyLabel: { fontSize: 10, fontWeight: '700', color: COLORS.textLight, textTransform: 'uppercase', letterSpacing: 0.3 },
  fyValue: { fontSize: 16, fontWeight: '800', color: COLORS.success, marginTop: 4 },
  fyArrow: { fontSize: 16, color: COLORS.border },

  // Roles
  roleRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  roleBadge: { width: 28, height: 28, borderRadius: 8, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  roleBadgeText: { fontSize: 12, fontWeight: '800' },
  roleName: { flex: 1, fontSize: 15, fontWeight: '600', color: COLORS.text },
  roleDelete: { fontSize: 14, color: COLORS.danger, fontWeight: '600', paddingHorizontal: 6 },
  addRoleRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, borderTopWidth: 1, borderTopColor: COLORS.border + '40', paddingTop: 10, gap: 8 },
  addRoleInput: { flex: 1, backgroundColor: COLORS.card },
  addRoleBtn: { backgroundColor: COLORS.primary, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  addRoleBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },

  // Error
  errorBanner: { backgroundColor: COLORS.danger + '12', borderRadius: 10, padding: 10, alignItems: 'center', marginBottom: 8 },
  errorText: { color: COLORS.danger, fontWeight: '600', fontSize: 13 },

  // Save
  saveBtn: {
    backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center',
    elevation: 3, shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.2, shadowRadius: 8,
  },
  saveBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },

  readOnlyBanner: { backgroundColor: COLORS.border + '30', borderRadius: 10, padding: 12, alignItems: 'center' },
  readOnlyText: { color: COLORS.textLight, fontSize: 13, fontStyle: 'italic' },
});

const mp = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: COLORS.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 30 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  done: { fontSize: 15, fontWeight: '700', color: COLORS.secondary },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap', padding: 16, gap: 10, justifyContent: 'center' },
  monthCell: { width: 72, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background, borderWidth: 1.5, borderColor: COLORS.border },
  monthCellText: { fontSize: 14, fontWeight: '600', color: COLORS.text },
});

const ov = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: { backgroundColor: COLORS.card, borderRadius: 24, padding: 24, width: '100%', maxWidth: 300, alignItems: 'center', elevation: 10 },
  successWrap: { alignItems: 'center', paddingVertical: 20 },
  successCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: COLORS.success, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  successCheck: { color: '#fff', fontSize: 30, fontWeight: '800' },
  successText: { fontSize: 18, fontWeight: '800', color: COLORS.success },
  loadingWrap: { alignItems: 'center', paddingVertical: 30 },
  loadingText: { fontSize: 14, fontWeight: '600', color: COLORS.textLight, marginTop: 14 },
});
