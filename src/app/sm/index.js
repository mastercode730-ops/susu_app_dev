// Super Manager home: KPIs + pending payment requests (polled, with a toast
// when a new payment arrives while the screen is open).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import SmGuard from '../../components/SmGuard';
import { usePolling } from '../../lib/hooks';
import { inr, subDateTime } from '../../lib/subscription';
import { Badge, Button, EmptyState, Loading, Row, Screen } from '../../ui/kit';
import { Sheet } from '../../ui/Sheet';
import { toast } from '../../ui/Toast';
import { font, space, weight } from '../../theme';

const UI = {
  navy: '#10243e',
  navy2: '#17345c',
  teal: '#0e7c6b',
  tealDark: '#0a6355',
  tealSoft: '#e6f4f1',
  tealDot: '#14b8a6',
  bg: '#f4f7fb',
  card: '#ffffff',
  ink: '#1c2b3a',
  muted: '#5b6b7c',
  faint: '#8494a7',
  line: '#dbe3ec',
  line2: '#c3d0de',
  amber: '#b45309',
  amberSoft: '#fdf3e3',
  indigo: '#4f46e5',
  indigoSoft: '#eef2ff',
  red: '#c0392b',
  redSoft: '#fdecea',
};

const STATUSES = [
  { key: 'Pending', label: 'Pending' },
  { key: 'Approved', label: 'Approved' },
  { key: 'Rejected', label: 'Rejected' },
];

function KpiCard({ label, value, icon, accent, iconBg, iconColor, onPress }) {
  const inner = (
    <View style={[styles.kpiCard, { borderTopColor: accent }]}>
      <View style={[styles.kpiIcon, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={18} color={iconColor} />
      </View>
      <Text style={styles.kpiVal} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={styles.kpiLbl}>{label}</Text>
    </View>
  );
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [{ flex: 1 }, pressed && { opacity: 0.85 }]}>
        {inner}
      </Pressable>
    );
  }
  return <View style={{ flex: 1 }}>{inner}</View>;
}

function SmHome() {
  const insets = useSafeAreaInsets();
  const { displayName, logout } = useAuth();
  const [summary, setSummary] = useState(null);
  const [status, setStatus] = useState('Pending');
  const [rows, setRows] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const lastId = useRef(null);

  const load = useCallback(async () => {
    const [s, r] = await Promise.all([api.get('/api/sm/summary'), api.get('/api/sm/requests', { status })]);
    if (s?.success) setSummary(s.data || {});
    setRows(r?.success ? r.data || [] : []);
  }, [status]);

  useEffect(() => { setRows(null); load(); }, [load]);

  // Alert on new payments while the app is open.
  usePolling(async () => {
    const n = await api.get('/api/sm/notifications');
    if (!n?.success) return;
    if (lastId.current !== null && n.latestId > lastId.current) {
      const first = n.items?.[0];
      toast(first ? `New payment: ${first.FullName} · ${inr(first.Amount)}` : 'New payment received');
      load();
    }
    lastId.current = n.latestId || 0;
  }, 20000);

  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <StatusBar style="light" />
      {/* Navy Brand Header */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.logoMark}>
          <View style={styles.logoRing}><View style={styles.logoDot} /></View>
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={styles.headerTitle}>Super Manager</Text>
            <View style={styles.smPill}><Text style={styles.smPillText}>SM</Text></View>
          </View>
          <Text style={styles.headerSub}>{displayName}</Text>
        </View>
        <Pressable onPress={() => setConfirm(true)} hitSlop={8} style={styles.logoutIconBtn}>
          <Ionicons name="log-out-outline" size={20} color="#fff" />
        </Pressable>
      </View>

      <Screen scroll refreshing={refreshing} onRefresh={onRefresh}>
        <Row gap={10}>
          <KpiCard
            label="PENDING"
            icon="time-outline"
            accent="#d97706"
            iconBg={UI.amberSoft}
            iconColor={UI.amber}
            value={summary ? String(summary.PendingRequests ?? 0) : '–'}
          />
          <KpiCard
            label="ACTIVE ADMINS"
            icon="checkmark-circle-outline"
            accent={UI.teal}
            iconBg={UI.tealSoft}
            iconColor={UI.tealDark}
            value={summary ? String(summary.ActiveAdmins ?? 0) : '–'}
            onPress={() => router.push({ pathname: '/sm/admins', params: { filter: 'active' } })}
          />
        </Row>
        <Row gap={10} style={{ marginTop: 10 }}>
          <KpiCard
            label="EXPIRING 7D"
            icon="hourglass-outline"
            accent={UI.indigo}
            iconBg={UI.indigoSoft}
            iconColor={UI.indigo}
            value={summary ? String(summary.ExpiringSoon ?? 0) : '–'}
            onPress={() => router.push({ pathname: '/sm/admins', params: { filter: 'expiring' } })}
          />
          <KpiCard
            label="THIS MONTH"
            icon="trending-up-outline"
            accent={UI.navy}
            iconBg="#eaf0f7"
            iconColor={UI.navy}
            value={summary ? inr(summary.RevenueThisMonth || 0) : '–'}
          />
        </Row>

        <Pressable
          onPress={() => router.push('/sm/admins')}
          style={({ pressed }) => [styles.manageBtn, pressed && { opacity: 0.88 }]}
        >
          <Ionicons name="people-outline" size={18} color={UI.navy} />
          <Text style={styles.manageBtnText}>Manage Subscribed Admins</Text>
          <Ionicons name="chevron-forward" size={18} color={UI.faint} />
        </Pressable>

        <Text style={styles.secTitle}>Payment Requests</Text>
        <View style={styles.tabs}>
          {STATUSES.map((s) => {
            const on = status === s.key;
            return (
              <Pressable key={s.key} onPress={() => setStatus(s.key)} style={[styles.tab, on && styles.tabOn]}>
                <Text style={[styles.tabText, on && styles.tabTextOn]}>{s.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {rows === null ? <Loading inline /> : rows.length === 0 ? (
          <EmptyState icon="receipt-outline" title={status === 'Pending' ? 'All caught up' : 'Nothing here'} message={status === 'Pending' ? 'Koi pending payment nahi hai.' : undefined} />
        ) : (
          <View style={styles.listCard}>
            {rows.map((r, idx) => (
              <Pressable
                key={r.RequestID}
                onPress={() => router.push({ pathname: '/sm/request', params: { id: String(r.RequestID) } })}
                style={({ pressed }) => [styles.listRow, idx === rows.length - 1 && { borderBottomWidth: 0 }, pressed && { backgroundColor: '#f6faf9' }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>#yubi{r.RequestID} · {r.FullName}</Text>
                  <Text style={styles.rowSub}>{r.Mobile} · {r.PlanName} · {inr(r.Amount)}</Text>
                  <Text style={styles.rowMeta}>{subDateTime(r.CreatedOn)}</Text>
                </View>
                <Badge
                  text={r.RequestType === 'RENEW' ? 'Renewal' : r.Status === 'Processing' ? 'Pending' : r.Status}
                  tone={r.RequestType === 'RENEW' ? 'info' : r.Status === 'Approved' ? 'success' : r.Status === 'Rejected' ? 'danger' : 'warning'}
                />
              </Pressable>
            ))}
          </View>
        )}
        <Text style={styles.note}>Plans, QR / bank details aur Super Managers web portal se manage karein.</Text>
      </Screen>

      <Sheet
        visible={confirm}
        onClose={() => setConfirm(false)}
        title="Log out?"
        footer={<Row gap={10}><Button title="Stay" variant="outline" onPress={() => setConfirm(false)} style={{ flex: 1 }} /><Button title="Logout" variant="danger" onPress={() => { setConfirm(false); logout(); }} style={{ flex: 1.3 }} /></Row>}
      />
    </View>
  );
}

export default function SmIndex() {
  return <SmGuard><SmHome /></SmGuard>;
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: UI.navy, flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: space.lg, paddingBottom: 16,
  },
  logoMark: {
    width: 38, height: 38, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center',
  },
  logoRing: {
    width: 22, height: 22, borderRadius: 11, borderWidth: 3, borderColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
  },
  logoDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: UI.tealDot },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: weight.heavy },
  headerSub: { color: '#b9c9da', fontSize: 12.5, marginTop: 1 },
  smPill: {
    backgroundColor: 'rgba(20,184,166,0.22)', borderWidth: 1, borderColor: 'rgba(20,184,166,0.4)',
    borderRadius: 99, paddingHorizontal: 8, paddingVertical: 1,
  },
  smPillText: { color: '#7ee8d6', fontSize: 10, fontWeight: weight.heavy, letterSpacing: 0.8 },
  logoutIconBtn: {
    width: 38, height: 38, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center', justifyContent: 'center',
  },

  kpiCard: {
    flex: 1, backgroundColor: UI.card, borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: UI.line, borderTopWidth: 3, minHeight: 112,
    justifyContent: 'space-between',
  },
  kpiIcon: {
    width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 10,
  },
  kpiVal: { fontSize: 24, fontWeight: weight.heavy, color: UI.navy },
  kpiLbl: { fontSize: 11, fontWeight: weight.bold, color: UI.muted, marginTop: 4, letterSpacing: 0.6 },

  manageBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: UI.card, borderWidth: 1.5, borderColor: UI.line2,
    borderRadius: 12, paddingHorizontal: 16, minHeight: 50, marginTop: space.md,
  },
  manageBtnText: { flex: 1, fontSize: 14.5, fontWeight: weight.bold, color: UI.navy },

  secTitle: { fontSize: 16, fontWeight: weight.heavy, color: UI.navy, marginTop: space.lg, marginBottom: space.sm },
  tabs: {
    flexDirection: 'row', gap: 4, backgroundColor: UI.card,
    borderWidth: 1, borderColor: UI.line, borderRadius: 12, padding: 4, marginBottom: space.sm,
  },
  tab: { flex: 1, minHeight: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: UI.navy },
  tabText: { fontSize: 13, fontWeight: weight.bold, color: UI.muted },
  tabTextOn: { color: '#fff' },

  listCard: {
    backgroundColor: UI.card, borderRadius: 14, borderWidth: 1, borderColor: UI.line, overflow: 'hidden',
  },
  listRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 16, paddingVertical: 13, borderBottomWidth: 1, borderColor: '#eef2f7',
  },
  rowTitle: { fontSize: 14.5, fontWeight: weight.heavy, color: UI.navy },
  rowSub: { fontSize: 13, color: UI.muted, marginTop: 2 },
  rowMeta: { fontSize: 11.5, color: UI.faint, marginTop: 2 },
  note: { color: UI.muted, fontSize: font.xs, textAlign: 'center', marginTop: space.lg },
});
