// Subscribed Admins: filter, extend plan, block/unblock, reset password.
import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/client';
import SmGuard from '../../components/SmGuard';
import { useDebounced } from '../../lib/hooks';
import { daysLeftText, durText, genPassword, inr, subDate, subDateTime } from '../../lib/subscription';
import { Badge, Button, EmptyState, Field, Loading, Row, Screen } from '../../ui/kit';
import { SelectField, Sheet } from '../../ui/Sheet';
import { toast } from '../../ui/Toast';
import { font, space, weight } from '../../theme';

const UI = {
  navy: '#10243e',
  teal: '#0e7c6b',
  tealDark: '#0a6355',
  tealSoft: '#e6f4f1',
  bg: '#f4f7fb',
  card: '#ffffff',
  ink: '#1c2b3a',
  muted: '#5b6b7c',
  faint: '#8494a7',
  line: '#dbe3ec',
  line2: '#c3d0de',
};

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'expiring', label: 'Expiring' },
  { key: 'expired', label: 'Expired' },
  { key: 'blocked', label: 'Blocked' },
];

const isBlocked = (a) => a.IsBlocked === true || a.IsBlocked === 1;
function stateOf(a) {
  if (isBlocked(a)) return ['Blocked', 'danger'];
  if (a.DaysLeft < 0) return ['Expired', 'danger'];
  if (a.DaysLeft <= 7) return ['Expiring', 'warning'];
  return ['Active', 'success'];
}

function AdminsScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const [filter, setFilter] = useState(String(params.filter || 'all'));
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const [rows, setRows] = useState(null);
  const [plans, setPlans] = useState([]);
  const [sel, setSel] = useState(null);       // admin whose action sheet is open
  const [mode, setMode] = useState(null);     // 'extend' | 'password' | 'block' | 'history'
  const [planId, setPlanId] = useState(null);
  const [amount, setAmount] = useState('');
  const [pwd, setPwd] = useState('');
  const [history, setHistory] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await api.get('/api/sm/admins', { filter, q: dq });
    setRows(r?.success ? r.data || [] : []);
  }, [filter, dq]);
  useEffect(() => { setRows(null); load(); }, [load]);
  useEffect(() => { api.get('/api/sm/plans').then((p) => setPlans(p?.success ? p.data || [] : [])); }, []);

  const open = (a, m) => {
    setSel(a); setMode(m); setPlanId(a.fPlanID); setAmount(''); setPwd(genPassword()); setHistory(null);
    if (m === 'history') api.get(`/api/sm/admins/${a.UID}/history`).then((r) => setHistory(r?.success ? r.data || [] : []));
  };
  const close = () => { setSel(null); setMode(null); };

  const run = async () => {
    setBusy(true);
    let r;
    if (mode === 'extend') r = await api.post(`/api/sm/admins/${sel.UID}/extend`, { planId, amount });
    if (mode === 'block') r = await api.post(`/api/sm/admins/${sel.UID}/block`, { blocked: !isBlocked(sel) });
    if (mode === 'password') r = await api.post(`/api/sm/admins/${sel.UID}/reset-password`, { newPassword: pwd.trim() });
    setBusy(false);
    if (!r?.success) return toast(r?.message || 'Error', 'error');
    if (mode === 'extend') toast(`Valid till ${subDate(r.endDate)}`);
    if (mode === 'block') toast(isBlocked(sel) ? 'Unblocked' : 'Blocked');
    if (mode === 'password') {
      const text = `Yubi7 login\nMobile: ${sel.Mobile}\nNew password: ${pwd.trim()}`;
      Linking.openURL(`https://wa.me/91${sel.Mobile}?text=${encodeURIComponent(text)}`).catch(() => toast('Password reset ho gaya'));
    }
    close();
    load();
  };

  const titles = {
    extend: 'Extend subscription',
    block: sel && isBlocked(sel) ? 'Unblock admin?' : 'Block admin?',
    password: 'Reset password',
    history: 'History',
  };

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <StatusBar style="light" />
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color="#fff" />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Subscribed Admins</Text>
          <Text style={styles.headerSub}>{rows ? `${rows.length} shown` : 'Loading…'}</Text>
        </View>
      </View>

      <Screen scroll>
        <Row gap={6} wrap style={{ marginBottom: space.sm }}>
          {FILTERS.map((f) => {
            const on = filter === f.key;
            return (
              <Pressable key={f.key} onPress={() => setFilter(f.key)} style={[styles.chip, on && styles.chipOn]}>
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{f.label}</Text>
              </Pressable>
            );
          })}
        </Row>
        <View style={styles.search}>
          <Ionicons name="search" size={16} color={UI.faint} />
          <TextInput value={q} onChangeText={setQ} placeholder="Search mobile, name or UID…" placeholderTextColor={UI.faint} style={styles.searchInput} />
        </View>
        {rows === null ? <Loading inline /> : rows.length === 0 ? <EmptyState icon="people-outline" title="No admins" /> : rows.map((a) => {
          const [st, tone] = stateOf(a);
          return (
            <View key={a.UID} style={styles.card}>
              <Row justify="space-between">
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{a.FullName || a.Mobile} <Text style={styles.uid}>#{a.UID}</Text></Text>
                  <Text style={styles.meta}>{a.Mobile} · {a.PlanName || '-'}</Text>
                  <Text style={styles.meta}>Till {subDate(a.EndDate)} · {daysLeftText(a.DaysLeft)}</Text>
                  <Text style={styles.meta}>Sub users {a.SubUserCount}{a.MaxSubUsers == null ? '' : `/${a.MaxSubUsers}`} · Customers {a.CustomerCount}{a.MaxCustomers == null ? '' : `/${a.MaxCustomers}`}</Text>
                </View>
                <Badge text={st} tone={tone} />
              </Row>
              <Row gap={6} style={{ marginTop: space.md }}>
                <Button size="sm" title="Extend" onPress={() => open(a, 'extend')} style={{ flex: 1, backgroundColor: UI.teal }} />
                <Button size="sm" title={isBlocked(a) ? 'Unblock' : 'Block'} variant={isBlocked(a) ? 'successSoft' : 'dangerSoft'} onPress={() => open(a, 'block')} style={{ flex: 1 }} />
                <Button size="sm" icon="key-outline" variant="outline" onPress={() => open(a, 'password')} />
                <Button size="sm" icon="time-outline" variant="outline" onPress={() => open(a, 'history')} />
              </Row>
            </View>
          );
        })}
      </Screen>

      <Sheet
        visible={!!sel}
        onClose={close}
        title={mode ? titles[mode] : ''}
        subtitle={sel ? `${sel.FullName || ''} ${sel.Mobile} · #${sel.UID}` : ''}
        footer={mode && mode !== 'history' ? (
          <Row gap={10}>
            <Button title="Cancel" variant="outline" onPress={close} style={{ flex: 1 }} />
            <Button title={mode === 'block' ? (sel && isBlocked(sel) ? 'Unblock' : 'Block') : mode === 'password' ? 'Reset & share' : 'Extend'} variant={mode === 'block' && sel && !isBlocked(sel) ? 'danger' : 'success'} loading={busy} onPress={run} style={{ flex: 1.3, ...(mode !== 'block' ? { backgroundColor: UI.teal } : {}) }} />
          </Row>
        ) : null}
      >
        {mode === 'extend' ? (
          <>
            <SelectField label="Plan" value={planId} onChange={setPlanId} searchable={false} options={plans.map((p) => ({ value: p.PlanID, label: `${p.PlanName} — ${durText(p.DurationDays)} — ${inr(p.Price)}` }))} />
            <Field label="Amount received (₹)" value={amount} onChangeText={(v) => setAmount(v.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" placeholder="Default: plan price" />
            <Text style={styles.meta}>Active plan: days current end date ke baad jude jayenge. Expired: aaj se shuru.</Text>
          </>
        ) : null}
        {mode === 'block' && sel ? (
          <Text style={styles.body}>{isBlocked(sel) ? 'Admin aur unke staff dobara login kar payenge.' : 'Admin aur unke saare staff turant logout ho jayenge.'}</Text>
        ) : null}
        {mode === 'password' ? (
          <Field label="New password" value={pwd} onChangeText={setPwd} autoCapitalize="none" hint="Reset ke baad WhatsApp par share karne ka option khulega." />
        ) : null}
        {mode === 'history' ? (history === null ? <Loading inline /> : history.length === 0 ? <Text style={styles.body}>No history</Text> : history.map((h) => (
          <View key={h.HistoryID} style={styles.hist}>
            <Row justify="space-between"><Text style={styles.histTitle}>{h.Action}{h.PlanName ? ` · ${h.PlanName}` : ''}</Text><Text style={styles.meta}>{subDateTime(h.CreatedOn)}</Text></Row>
            {h.StartDate ? <Text style={styles.meta}>{subDate(h.StartDate)} → {subDate(h.EndDate)}{h.Amount != null ? ` · ${inr(h.Amount)}` : ''}{h.fRequestID ? ` · #yubi${h.fRequestID}` : ''}</Text> : null}
            {h.Remarks ? <Text style={styles.meta}>{h.Remarks}</Text> : null}
          </View>
        ))) : null}
      </Sheet>
    </View>
  );
}

export default function SmAdmins() {
  return <SmGuard><AdminsScreen /></SmGuard>;
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: UI.navy, flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: space.lg, paddingBottom: 14,
  },
  backBtn: {
    width: 38, height: 38, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: weight.heavy },
  headerSub: { color: '#b9c9da', fontSize: 12.5, marginTop: 1 },

  chip: {
    backgroundColor: UI.card, borderWidth: 1, borderColor: UI.line2,
    borderRadius: 99, paddingHorizontal: 13, paddingVertical: 6,
  },
  chipOn: { backgroundColor: UI.navy, borderColor: UI.navy },
  chipText: { fontSize: 12.5, fontWeight: weight.bold, color: UI.muted },
  chipTextOn: { color: '#fff' },

  search: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: UI.card,
    borderRadius: 12, height: 44, paddingHorizontal: 13, borderWidth: 1, borderColor: UI.line2, marginBottom: space.sm,
  },
  searchInput: { flex: 1, fontSize: font.base, color: UI.ink, paddingVertical: 0 },

  card: {
    backgroundColor: UI.card, borderRadius: 14, padding: space.lg,
    borderWidth: 1, borderColor: UI.line, marginBottom: space.sm,
  },
  name: { fontSize: font.md, fontWeight: weight.heavy, color: UI.navy },
  uid: { fontSize: font.xs, color: UI.faint },
  meta: { fontSize: font.xs, color: UI.muted, marginTop: 2 },
  body: { fontSize: font.base, color: UI.ink, lineHeight: 21 },
  hist: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: UI.line },
  histTitle: { fontWeight: weight.bold, color: UI.navy },
});
