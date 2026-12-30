// Review one payment request: screenshot, approve (creates / extends the
// Admin login) or reject with a reason.
import React, { useCallback, useEffect, useState } from 'react';
import { Image, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/client';
import SmGuard from '../../components/SmGuard';
import { durText, genPassword, inr, subDate, subDateTime } from '../../lib/subscription';
import { Badge, Button, Field, KeyValue, Loading, Row, Screen } from '../../ui/kit';
import { SelectField } from '../../ui/Sheet';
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
  line: '#dbe3ec',
  line2: '#c3d0de',
  infoBg: '#e8f1fb',
  infoText: '#17345c',
  red: '#c0392b',
};

function NavyHeader({ title, subtitle }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
      <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
        <Ionicons name="arrow-back" size={20} color="#fff" />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={styles.headerTitle}>{title}</Text>
        {subtitle ? <Text style={styles.headerSub}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

function RequestScreen() {
  const { id } = useLocalSearchParams();
  const [data, setData] = useState(null);
  const [plans, setPlans] = useState([]);
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [planId, setPlanId] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [rejectMode, setRejectMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [zoom, setZoom] = useState(false);

  const load = useCallback(async () => {
    const [r, p] = await Promise.all([api.get(`/api/sm/requests/${id}`), api.get('/api/sm/plans')]);
    if (!r?.success) { toast(r?.message || 'Request not found', 'error'); return; }
    setData(r);
    setPlans(p?.success ? p.data || [] : []);
    setMobile(r.data.Mobile || '');
    setPlanId(r.data.fPlanID);
    setPassword(r.existingUser ? '' : genPassword());
  }, [id]);
  useEffect(() => { load(); }, [load]);

  if (!data) {
    return (
      <View style={{ flex: 1, backgroundColor: UI.bg }}>
        <StatusBar style="light" />
        <NavyHeader title={`Request #yubi${id}`} />
        <Loading />
      </View>
    );
  }
  const d = data.data;
  const ex = data.existingUser;
  const pending = d.Status === 'Pending' || d.Status === 'Processing';

  const approve = async () => {
    if (!/^\d{10}$/.test(mobile)) return toast('Mobile 10 digit ka hona chahiye', 'error');
    if (!ex && password.trim().length < 4) return toast('Password kam se kam 4 characters', 'error');
    setBusy(true);
    const r = await api.post(`/api/sm/requests/${d.RequestID}/approve`, { mobile, password: password.trim(), planId, remarks: remarks.trim() });
    setBusy(false);
    if (!r?.success) return toast(r?.message || 'Error', 'error');
    setResult(r);
  };

  const reject = async () => {
    if (!remarks.trim()) return toast('Reason likhein (payer ko dikhega)', 'error');
    setBusy(true);
    const r = await api.post(`/api/sm/requests/${d.RequestID}/reject`, { remarks: remarks.trim() });
    setBusy(false);
    if (!r?.success) return toast(r?.message || 'Error', 'error');
    toast('Request rejected');
    router.back();
  };

  const credsText = result ? [
    `Yubi7 Admin account ${result.created ? 'created' : 'renewed'} ✅`,
    `Mobile: ${result.mobile}`,
    result.password ? `Password: ${result.password}` : 'Password: (unchanged)',
    `Plan: ${result.planName}`,
    `Valid till: ${subDate(result.endDate)}`,
  ].join('\n') : '';

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <StatusBar style="light" />
      <NavyHeader title={`Request #yubi${d.RequestID}`} subtitle={d.RequestType === 'RENEW' ? 'Renewal' : 'New subscription'} />
      <Screen scroll>
        <View style={styles.panel}>
          <KeyValue label="Name" value={d.FullName} />
          <KeyValue label="Mobile" value={d.Mobile} />
          {d.Email ? <KeyValue label="Email" value={d.Email} /> : null}
          <KeyValue label="Plan" value={`${d.PlanName} · ${durText(d.DurationDays)}`} />
          <KeyValue label="Amount expected" value={inr(d.Amount)} />
          <KeyValue label="UTR / Ref" value={d.TransactionRef || '-'} />
          <KeyValue label="Submitted" value={subDateTime(d.CreatedOn)} />
          {d.Notes ? <KeyValue label="Note" value={d.Notes} /> : null}
        </View>

        <Pressable onPress={() => setZoom(true)} style={styles.shotBox}>
          <Image source={{ uri: d.Screenshot }} style={styles.shot} resizeMode="contain" />
          <Text style={styles.hint}>Tap screenshot to enlarge</Text>
        </Pressable>

        {ex ? (
          <View style={styles.notice}>
            <Ionicons name="information-circle" size={18} color={UI.infoText} />
            <Text style={styles.noticeText}>
              {ex.subscription
                ? `Existing Admin #${ex.UID} (${ex.subscription.planName || '-'}, ends ${subDate(ex.subscription.endDate)}). Approve karne par plan extend hoga.`
                : `Is mobile ka login pehle se hai (UID #${ex.UID}). Isi account par plan lagega; password khali = purana password.`}
            </Text>
          </View>
        ) : null}

        {result ? (
          <View style={styles.panel}>
            <Text style={styles.secTitle}>{result.message}</Text>
            <Text style={styles.creds} selectable>{credsText}</Text>
            <Row gap={8} style={{ marginTop: space.md }}>
              <Button title="Copy" icon="copy-outline" variant="outline" onPress={async () => { await Clipboard.setStringAsync(credsText); toast('Copied'); }} style={{ flex: 1 }} />
              <Button title="WhatsApp" icon="logo-whatsapp" onPress={() => Linking.openURL(`https://wa.me/91${result.mobile}?text=${encodeURIComponent(credsText)}`).catch(() => {})} style={{ flex: 1, backgroundColor: UI.teal }} />
            </Row>
            <Button title="Done" variant="ghost" onPress={() => router.back()} style={{ marginTop: space.sm }} />
          </View>
        ) : pending ? (
          <View style={styles.panel}>
            <Text style={styles.secTitle}>{rejectMode ? 'Reject payment' : ex ? 'Approve & extend' : 'Approve & create Admin login'}</Text>
            {!rejectMode ? (
              <>
                <Field label="Login mobile" icon="call-outline" value={mobile} onChangeText={(v) => setMobile(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={10} />
                <Field
                  label={ex ? 'Password (optional — reset)' : 'Password'}
                  icon="key-outline"
                  value={password}
                  onChangeText={setPassword}
                  autoCapitalize="none"
                  placeholder={ex ? 'Leave blank to keep current' : ''}
                  right={<Pressable hitSlop={8} onPress={() => setPassword(genPassword())}><Ionicons name="refresh" size={18} color={UI.teal} /></Pressable>}
                />
                <SelectField
                  label="Plan"
                  value={planId}
                  onChange={setPlanId}
                  searchable={false}
                  options={plans.map((p) => ({ value: p.PlanID, label: `${p.PlanName} — ${durText(p.DurationDays)} — ${inr(p.Price)}` }))}
                />
              </>
            ) : null}
            <Field label={rejectMode ? 'Reason (payer will see this)' : 'Remarks (optional)'} value={remarks} onChangeText={setRemarks} maxLength={500} />
            {rejectMode ? (
              <Row gap={8}>
                <Button title="Cancel" variant="outline" onPress={() => setRejectMode(false)} style={{ flex: 1 }} />
                <Button title="Reject" variant="danger" loading={busy} onPress={reject} style={{ flex: 1.3 }} />
              </Row>
            ) : (
              <Row gap={8}>
                <Button title="Reject" variant="dangerSoft" onPress={() => setRejectMode(true)} style={{ flex: 1 }} />
                <Button title="Approve" icon="checkmark" loading={busy} onPress={approve} style={{ flex: 1.5, backgroundColor: UI.teal }} />
              </Row>
            )}
          </View>
        ) : (
          <View style={styles.panel}>
            <Row justify="space-between"><Text style={styles.bold}>Status</Text><Badge text={d.Status} tone={d.Status === 'Approved' ? 'success' : 'danger'} /></Row>
            <Text style={[styles.hint, { textAlign: 'left', marginTop: 8 }]}>by {d.ReviewedByName || '-'} · {subDateTime(d.ReviewedOn)}{d.fCreatedUID ? ` · Admin #${d.fCreatedUID}` : ''}</Text>
            {d.Remarks ? <Text style={[styles.hint, { textAlign: 'left', marginBottom: 0 }]}>Remarks: {d.Remarks}</Text> : null}
          </View>
        )}
      </Screen>

      <Modal visible={zoom} transparent animationType="fade" onRequestClose={() => setZoom(false)}>
        <Pressable style={styles.zoomBg} onPress={() => setZoom(false)}>
          <Image source={{ uri: d.Screenshot }} style={{ width: '100%', height: '90%' }} resizeMode="contain" />
        </Pressable>
      </Modal>
    </View>
  );
}

export default function SmRequest() {
  return <SmGuard><RequestScreen /></SmGuard>;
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
    backgroundColor: UI.card, borderRadius: 14, padding: space.lg,
    borderWidth: 1, borderColor: UI.line, marginBottom: space.md,
  },
  secTitle: { fontSize: 16, fontWeight: weight.heavy, color: UI.navy, marginBottom: space.md },
  shotBox: {
    backgroundColor: UI.card, borderRadius: 14, padding: 10,
    borderWidth: 1, borderColor: UI.line, marginBottom: space.md,
  },
  shot: { width: '100%', height: 320, borderRadius: 10, backgroundColor: UI.bg },
  hint: { textAlign: 'center', color: UI.muted, fontSize: font.xs, marginTop: 6 },
  notice: { flexDirection: 'row', gap: 8, backgroundColor: UI.infoBg, padding: space.md, borderRadius: 12, marginBottom: space.md, borderWidth: 1, borderColor: '#c7dcf5' },
  noticeText: { flex: 1, color: UI.infoText, fontSize: font.sm, fontWeight: weight.semi, lineHeight: 19 },
  creds: { backgroundColor: UI.navy, color: '#e2e8f0', padding: space.md, borderRadius: 12, fontFamily: 'monospace', fontSize: font.base, lineHeight: 22 },
  bold: { fontWeight: weight.heavy, color: UI.navy, fontSize: font.md },
  zoomBg: { flex: 1, backgroundColor: 'rgba(10,24,40,0.92)', alignItems: 'center', justifyContent: 'center' },
});
