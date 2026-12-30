// The signed-in Admin's plan, usage against plan limits, renewal history.
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../api/client';
import { useAuth } from '../auth/AuthContext';
import Guard from '../components/Guard';
import { daysLeftText, inr, subDate } from '../lib/subscription';
import { Badge, EmptyState, KeyValue, Loading, Row, Screen } from '../ui/kit';
import { font, radius, space, weight } from '../theme';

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
  red: '#c0392b',
};

function Usage({ label, used, max }) {
  const pct = max ? Math.min(100, Math.round((used / max) * 100)) : 0;
  return (
    <View style={styles.usageBox}>
      <Text style={styles.uLabel}>{label}</Text>
      <Text style={styles.uValue}>
        {used}
        <Text style={styles.uMax}>{max == null ? ' / unlimited' : ` / ${max}`}</Text>
      </Text>
      {max != null ? (
        <View style={styles.bar}>
          <View style={[styles.barFill, { width: `${pct}%` }, pct >= 100 && { backgroundColor: UI.red }]} />
        </View>
      ) : null}
    </View>
  );
}

function MySubscription() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const load = useCallback(async () => {
    const r = await api.get('/api/auth/subscription');
    setData(r?.success ? r.data : { error: r?.message || 'Load nahi ho paya' });
  }, []);
  useEffect(() => { load(); }, [load]);

  const s = data?.subscription;
  const soon = s && s.state === 'active' && s.daysLeft <= 7;
  const [label, tone] = !s ? ['', 'neutral'] : s.state === 'blocked' ? ['Blocked', 'danger'] : s.state === 'expired' ? ['Expired', 'danger'] : soon ? ['Expiring soon', 'warning'] : ['Active', 'success'];

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <StatusBar style="light" />
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color="#fff" />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>My Subscription</Text>
          <Text style={styles.headerSub}>Plan details, limits &amp; renewals</Text>
        </View>
      </View>

      <Screen scroll>
        {!data ? <Loading inline /> : data.error ? <EmptyState icon="alert-circle-outline" title={data.error} /> : !s ? (
          <EmptyState icon="ribbon-outline" title="No subscription plan" message="Ye account subscription plan par nahi hai (legacy account)." />
        ) : (
          <>
            <View style={styles.panel}>
              <Row justify="space-between">
                <Text style={styles.plan}>{s.planName || 'Plan'}</Text>
                <Badge text={label} tone={tone} />
              </Row>
              <Text style={styles.days}>{daysLeftText(s.daysLeft)}</Text>
              <KeyValue label="Started" value={subDate(s.startDate)} />
              <KeyValue label="Valid till" value={subDate(s.endDate)} />
              <Row gap={12} style={{ marginTop: space.md, alignItems: 'stretch' }}>
                <Usage label="Sub users" used={data.usage?.SubUsers ?? 0} max={s.maxSubUsers} />
                <Usage label="Customers" used={data.usage?.Customers ?? 0} max={s.maxCustomers} />
              </Row>
              <Pressable
                onPress={() => router.push({ pathname: '/subscribe', params: { renew: '1', mobile: user?.Mobile || '' } })}
                style={({ pressed }) => [styles.tealBtn, pressed && { opacity: 0.9 }]}
              >
                <Ionicons name="refresh" size={18} color="#fff" />
                <Text style={styles.tealBtnText}>Renew / Upgrade Plan</Text>
              </Pressable>
              <Text style={styles.note}>Renew karne par bache hue din jude rehte hain.</Text>
            </View>

            {data.history?.length ? (
              <>
                <Text style={styles.secTitle}>Subscription History</Text>
                <View style={[styles.panel, { padding: 0, overflow: 'hidden' }]}>
                  {data.history.map((h, idx) => (
                    <View key={h.HistoryID} style={[styles.hist, idx === data.history.length - 1 && { borderBottomWidth: 0 }]}>
                      <Row justify="space-between">
                        <Text style={styles.histTitle}>{h.Action}{h.PlanName ? ` · ${h.PlanName}` : ''}</Text>
                        <Text style={styles.histMeta}>{subDate(h.CreatedOn)}</Text>
                      </Row>
                      {h.EndDate ? (
                        <Text style={styles.histMeta}>
                          Valid till {subDate(h.EndDate)}
                          {h.Amount != null && (h.Action === 'CREATE' || h.Action === 'RENEW') ? ` · ${inr(h.Amount)}` : ''}
                          {h.fRequestID ? ` · #yubi${h.fRequestID}` : ''}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              </>
            ) : null}
          </>
        )}
      </Screen>
    </View>
  );
}

export default function MySubscriptionScreen() {
  return <Guard ownerOnly title="My Subscription"><MySubscription /></Guard>;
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

  panel: {
    backgroundColor: UI.card, borderRadius: 16, padding: space.lg,
    borderWidth: 1, borderColor: UI.line, marginBottom: space.md,
  },
  plan: { fontSize: 22, fontWeight: weight.heavy, color: UI.navy },
  days: { fontSize: font.md, fontWeight: weight.bold, color: UI.tealDark, marginTop: 4, marginBottom: space.sm },
  usageBox: {
    flex: 1, backgroundColor: UI.bg, borderRadius: 12, padding: 12,
    borderWidth: 1, borderColor: UI.line,
  },
  uLabel: { fontSize: 11, color: UI.muted, fontWeight: weight.bold, textTransform: 'uppercase', letterSpacing: 0.5 },
  uValue: { fontSize: font.lg, fontWeight: weight.heavy, color: UI.navy, marginTop: 3 },
  uMax: { fontSize: font.sm, color: UI.muted, fontWeight: weight.semi },
  bar: { height: 6, borderRadius: radius.pill, backgroundColor: UI.line, marginTop: 8, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: UI.teal },

  tealBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    minHeight: 48, borderRadius: 10, backgroundColor: UI.teal, marginTop: space.lg,
  },
  tealBtnText: { color: '#fff', fontSize: 15, fontWeight: weight.bold },
  note: { fontSize: font.xs, color: UI.muted, textAlign: 'center', marginTop: space.sm },

  secTitle: { fontSize: 15.5, fontWeight: weight.heavy, color: UI.navy, marginBottom: space.sm, marginTop: 4 },
  hist: { padding: space.md, borderBottomWidth: 1, borderColor: '#eef2f7' },
  histTitle: { fontWeight: weight.bold, color: UI.navy, fontSize: 14 },
  histMeta: { fontSize: font.xs, color: UI.muted, marginTop: 2 },
});
