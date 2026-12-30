// Public subscribe flow (no login): choose plan → pay via QR / bank →
// upload payment screenshot → get a request ID. Mirrors frontend/subscribe.html.
import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import api from '../api/client';
import { durText, inr } from '../lib/subscription';
import { Badge, Field, Loading, Row, Screen, tap } from '../ui/kit';
import { toast } from '../ui/Toast';
import { font, space, weight } from '../theme';

const UI = {
  navy: '#10243e',
  navy2: '#17345c',
  teal: '#0e7c6b',
  tealDark: '#0a6355',
  tealSoft: '#e6f4f1',
  tealBorder: '#bfe0d8',
  bg: '#f4f7fb',
  card: '#ffffff',
  ink: '#1c2b3a',
  muted: '#5b6b7c',
  faint: '#8494a7',
  line: '#dbe3ec',
  line2: '#c3d0de',
  amber: '#b45309',
  amberSoft: '#fdf3e3',
  red: '#c0392b',
  redSoft: '#fdecea',
};

// Loaded lazily so an over-the-air update to a build without the native
// module degrades to a message instead of crashing the app on import.
function getPicker() {
  try { return require('expo-image-picker'); } catch { return null; }
}

const MAX_CHARS = 6 * 1024 * 1024;
const fmtReqId = (id) => `#yubi${String(id == null ? '' : id).replace(/\D/g, '')}`;

function Stepper({ step }) {
  const items = [
    { n: 1, label: 'Plan' },
    { n: 2, label: 'Payment' },
    { n: 3, label: 'Proof' },
  ];
  return (
    <View style={styles.stepper}>
      {items.map((it, idx) => {
        const done = it.n < step || step === 4;
        const on = it.n === step && step < 4;
        return (
          <React.Fragment key={it.n}>
            <View style={styles.stp}>
              <View style={[styles.stpCircle, on && styles.stpCircleOn, done && styles.stpCircleDone]}>
                <Text style={[styles.stpNum, on && { color: UI.tealDark }, done && { color: '#fff' }]}>
                  {done ? '✓' : it.n}
                </Text>
              </View>
              <Text style={[styles.stpLbl, on && { color: UI.tealDark }, done && { color: UI.navy }]}>{it.label}</Text>
            </View>
            {idx < items.length - 1 ? <View style={styles.stpLine} /> : null}
          </React.Fragment>
        );
      })}
    </View>
  );
}

function PlanCard({ plan, selected, popular, onPress }) {
  const feats = [
    `${durText(plan.DurationDays)} full Admin access`,
    plan.MaxSubUsers == null ? 'Unlimited Staff / Sub-Users' : `Up to ${plan.MaxSubUsers} Staff / Sub-Users`,
    plan.MaxCustomers == null ? 'Unlimited customers' : `Up to ${plan.MaxCustomers} customers`,
  ];
  return (
    <Pressable onPress={() => { tap(); onPress(); }} style={[styles.plan, selected && styles.planSel]}>
      {popular ? (
        <View style={styles.popBadge}><Text style={styles.popBadgeText}>BEST VALUE</Text></View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={styles.planName}>{plan.PlanName}</Text>
        <Text style={styles.planPrice}>
          {inr(plan.Price)}
          <Text style={styles.planDur}>  / {durText(plan.DurationDays)}</Text>
        </Text>
        {plan.Description ? <Text style={styles.planDesc}>{plan.Description}</Text> : null}
        <View style={styles.featList}>
          {feats.map((f) => (
            <View key={f} style={styles.feat}>
              <Ionicons name="checkmark" size={15} color={UI.teal} />
              <Text style={styles.featText}>{f}</Text>
            </View>
          ))}
        </View>
      </View>
      <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={24} color={selected ? UI.teal : UI.faint} />
    </Pressable>
  );
}

function CopyRow({ label, value, copy, highlight }) {
  if (!value) return null;
  return (
    <View style={styles.copyRow}>
      <Text style={styles.copyLabel}>{label}</Text>
      <Text style={[styles.copyValue, highlight && { color: UI.tealDark }]} selectable>{value}</Text>
      {copy ? (
        <Pressable
          hitSlop={8}
          onPress={async () => { await Clipboard.setStringAsync(String(value)); toast(`${label} copied`); }}
          style={styles.copyPill}
        >
          <Text style={styles.copyPillText}>Copy</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function StatusCheck({ initialMobile, initialId }) {
  const [mobile, setMobile] = useState(initialMobile || '');
  const [rid, setRid] = useState(initialId ? fmtReqId(initialId) : '');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  useEffect(() => { if (initialId) setRid(fmtReqId(initialId)); }, [initialId]);
  useEffect(() => { if (initialMobile) setMobile(initialMobile); }, [initialMobile]);
  const check = async () => {
    const cleanId = rid.replace(/\D/g, '');
    if (!/^\d{10}$/.test(mobile) || !cleanId) { toast('Mobile aur Request ID dono daalein', 'error'); return; }
    setBusy(true);
    const r = await api.get('/api/subscription/request-status', { mobile, requestId: cleanId }, { auth: false });
    setBusy(false);
    setRes(r);
  };
  const d = res?.success ? res.data : null;
  const isApproved = d?.Status === 'Approved';
  const isRejected = d?.Status === 'Rejected';
  const tone = isApproved ? 'success' : isRejected ? 'danger' : 'warning';
  return (
    <View style={styles.panel}>
      <Text style={styles.panelTitle}>Check Request Status</Text>
      <Text style={styles.panelSub}>Use the same mobile number you entered while submitting your payment proof.</Text>
      <Row gap={10}>
        <Field label="Mobile Number" value={mobile} onChangeText={(v) => setMobile(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={10} placeholder="10-digit" containerStyle={{ flex: 1.3 }} />
        <Field label="Request ID" value={rid} onChangeText={setRid} autoCapitalize="none" placeholder="e.g. #yubi1001" containerStyle={{ flex: 1 }} />
      </Row>
      <Pressable onPress={check} disabled={busy} style={({ pressed }) => [styles.navyBtn, pressed && { opacity: 0.9 }, busy && { opacity: 0.6 }]}>
        <Text style={styles.btnText}>{busy ? 'Checking…' : 'Check Status'}</Text>
      </Pressable>
      {res && !res.success ? <Text style={[styles.note, { color: UI.red }]}>{res.message}</Text> : null}
      {d ? (
        <View style={styles.statusBox}>
          <Row justify="space-between" style={{ marginBottom: 8 }}>
            <Text style={styles.bold}>{fmtReqId(d.RequestID)} · {d.PlanName}</Text>
            <Badge text={d.Status} tone={tone} />
          </Row>
          {d.Remarks ? <Text style={styles.remarksText}>Remarks: {d.Remarks}</Text> : null}
          <View style={styles.timeline}>
            <View style={styles.tlRow}>
              <View style={[styles.tlDot, styles.tlDone]}><Text style={styles.tlDotTxt}>✓</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.tlTitle}>Request received</Text>
                <Text style={styles.tlSub}>Your payment proof has been submitted.</Text>
              </View>
            </View>
            <View style={styles.tlRow}>
              <View style={[styles.tlDot, isApproved ? styles.tlDone : isRejected ? styles.tlFail : styles.tlNow]}>
                <Text style={[styles.tlDotTxt, !isApproved && !isRejected && { color: UI.amber }]}>
                  {isApproved ? '✓' : isRejected ? '✕' : '2'}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.tlTitle}>
                  {isApproved ? 'Payment verified' : isRejected ? 'Payment rejected' : 'Verification in progress'}
                </Text>
                <Text style={styles.tlSub}>
                  {isApproved ? 'Super Manager approved your payment.' : isRejected ? 'See remarks above or contact support.' : 'Super Manager is verifying your screenshot.'}
                </Text>
              </View>
            </View>
            <View style={styles.tlRow}>
              <View style={[styles.tlDot, isApproved ? styles.tlDone : null]}>
                <Text style={[styles.tlDotTxt, !isApproved && { color: UI.faint }]}>{isApproved ? '✓' : '3'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.tlTitle}>{isApproved ? 'Subscription activated' : 'Activation pending'}</Text>
                <Text style={styles.tlSub}>
                  {isApproved ? 'Your account is active — log in with your credentials.' : 'Will activate right after verification.'}
                </Text>
              </View>
            </View>
          </View>
          {isApproved ? (
            <Pressable onPress={() => router.replace('/login')} style={[styles.tealBtn, { marginTop: 12 }]}>
              <Text style={styles.btnText}>Go to Login →</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export default function Subscribe() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const renew = !!params.renew;
  const [plans, setPlans] = useState(null);
  const [info, setInfo] = useState({});
  const [loadErr, setLoadErr] = useState('');
  const [step, setStep] = useState(1);
  const [userType, setUserType] = useState(renew ? 'existing' : 'new');
  const [existingId, setExistingId] = useState(String(params.mobile || '').replace(/\D/g, '').slice(0, 10));
  const [plan, setPlan] = useState(null);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState(String(params.mobile || '').replace(/\D/g, '').slice(0, 10));
  const [email, setEmail] = useState('');
  const [utr, setUtr] = useState('');
  const [notes, setNotes] = useState('');
  const [shot, setShot] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);

  useEffect(() => {
    (async () => {
      const [p, i] = await Promise.all([
        api.get('/api/subscription/plans', null, { auth: false }),
        api.get('/api/subscription/payment-info', null, { auth: false }),
      ]);
      if (p?.success) {
        const list = p.data || [];
        setPlans(list);
        if (list.length) setPlan(list[list.length >= 3 ? 1 : 0]);
      } else {
        setPlans([]);
        setLoadErr(p?.message || 'Plans load nahi ho paye');
      }
      if (i?.success) setInfo(i.data || {});
    })();
  }, []);

  const pickImage = async () => {
    const ImagePicker = getPicker();
    if (!ImagePicker?.launchImageLibraryAsync) {
      toast('Image upload is app version mein available nahi hai — app update karein ya website se submit karein.', 'error');
      return;
    }
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.5, base64: true });
    if (r.canceled || !r.assets?.[0]?.base64) return;
    const a = r.assets[0];
    const mime = a.mimeType === 'image/png' || a.mimeType === 'image/webp' ? a.mimeType : 'image/jpeg';
    const dataUrl = `data:${mime};base64,${a.base64}`;
    if (dataUrl.length > MAX_CHARS) { toast('Image bahut badi hai, chhoti screenshot chunein', 'error'); return; }
    setShot({ uri: a.uri, dataUrl });
  };

  const continueToStep2 = () => {
    if (!plan) return toast('Pehle plan select karein', 'error');
    if (userType === 'existing') {
      if (!/^\d{10}$/.test(existingId)) return toast('10-digit registered mobile number daalein', 'error');
      if (!mobile) setMobile(existingId);
    }
    setStep(2);
  };

  const submit = async () => {
    if (!name.trim()) return toast('Naam likhein', 'error');
    if (!/^\d{10}$/.test(mobile)) return toast('Mobile number 10 digit ka hona chahiye', 'error');
    if (!shot) return toast('Payment screenshot upload karein', 'error');
    setBusy(true);
    const r = await api.post('/api/subscription/request', {
      planId: plan.PlanID, fullName: name.trim(), mobile, email: email.trim(),
      transactionRef: utr.trim(), notes: notes.trim(), screenshot: shot.dataUrl,
    }, { auth: false });
    setBusy(false);
    if (!r?.success) return toast(r?.message || 'Submit nahi ho paya', 'error');
    setDone(r);
    setStep(4);
  };

  const back = () => {
    if (step > 1 && step < 4) setStep(step - 1);
    else if (router.canGoBack()) router.back();
    else router.replace('/login');
  };

  const bankRows = [
    ['UPI ID', info.UpiID, true],
    ['Payee', info.PayeeName],
    ['Bank', info.BankName],
    ['Account holder', info.AccountHolder],
    ['Account no.', info.AccountNumber, true],
    ['IFSC', info.IFSC, true],
    ['Branch', info.BranchName],
    ['Support', info.SupportMobile],
    plan ? ['Amount to pay', inr(plan.Price), false, true] : null,
  ].filter(Boolean);

  const popIdx = (plans || []).length >= 3 ? 1 : -1;

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <StatusBar style="light" />
      {/* Navy Top Header */}
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <Pressable onPress={back} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color="#fff" />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>{renew ? 'Renew Subscription' : 'Pay Subscription'}</Text>
          <Text style={styles.headerSub}>{step < 4 ? `Step ${step} of 3` : 'Submitted'}</Text>
        </View>
        <Pressable onPress={() => router.replace('/login')} style={styles.loginPill}>
          <Text style={styles.loginPillText}>Login</Text>
        </Pressable>
      </View>

      <Screen scroll>
        <View style={styles.panel}>
          <Stepper step={step} />

          {step === 1 ? (
            <>
              <Text style={styles.fieldLabel}>Who is paying?</Text>
              <View style={styles.typeRow}>
                <Pressable
                  onPress={() => setUserType('existing')}
                  style={[styles.typeCard, userType === 'existing' && styles.typeCardOn]}
                >
                  <Ionicons name={userType === 'existing' ? 'radio-button-on' : 'radio-button-off'} size={18} color={userType === 'existing' ? UI.teal : UI.faint} />
                  <Text style={styles.typeTitle}>Existing user</Text>
                  <Text style={styles.typeSub}>Renew or activate my existing account</Text>
                </Pressable>
                <Pressable
                  onPress={() => setUserType('new')}
                  style={[styles.typeCard, userType === 'new' && styles.typeCardOn]}
                >
                  <Ionicons name={userType === 'new' ? 'radio-button-on' : 'radio-button-off'} size={18} color={userType === 'new' ? UI.teal : UI.faint} />
                  <Text style={styles.typeTitle}>New user</Text>
                  <Text style={styles.typeSub}>Create a new Admin login after verification</Text>
                </Pressable>
              </View>

              {userType === 'existing' ? (
                <Field
                  label="Registered Mobile Number (existing login ID)"
                  icon="call-outline"
                  value={existingId}
                  onChangeText={(v) => { const d = v.replace(/\D/g, ''); setExistingId(d); setMobile(d); }}
                  keyboardType="number-pad"
                  maxLength={10}
                  placeholder="10-digit registered mobile"
                />
              ) : (
                <View style={styles.infoBox}>
                  <Text style={styles.infoBoxText}>
                    <Text style={{ fontWeight: weight.heavy, color: UI.navy }}>New user: </Text>
                    After payment verification, a new Admin account will be created on the mobile number you enter in Step 3.
                  </Text>
                </View>
              )}

              <Text style={[styles.fieldLabel, { marginTop: 4 }]}>Choose your plan</Text>
              {plans === null ? <Loading inline /> : null}
              {loadErr ? <Text style={[styles.note, { color: UI.red }]}>{loadErr}</Text> : null}
              {(plans || []).map((p, idx) => (
                <PlanCard
                  key={p.PlanID}
                  plan={p}
                  selected={plan?.PlanID === p.PlanID}
                  popular={idx === popIdx}
                  onPress={() => setPlan(p)}
                />
              ))}

              <Pressable
                onPress={continueToStep2}
                disabled={!plan}
                style={({ pressed }) => [styles.tealBtn, pressed && { opacity: 0.9 }, !plan && { opacity: 0.5 }, { marginTop: 8 }]}
              >
                <Text style={styles.btnText}>Continue to Payment →</Text>
              </Pressable>
            </>
          ) : null}

          {step === 2 && plan ? (
            <>
              <View style={styles.paySummary}>
                <Text style={styles.muted}>Amount to pay</Text>
                <Text style={styles.amount}>{inr(plan.Price)}</Text>
                <Text style={styles.muted}>{plan.PlanName} · {durText(plan.DurationDays)}</Text>
                {info.QrImage ? (
                  <Image source={{ uri: info.QrImage }} style={styles.qr} resizeMode="contain" />
                ) : (
                  <Text style={[styles.note, { textAlign: 'center', marginTop: 12 }]}>QR available nahi hai — bank details use karein.</Text>
                )}
              </View>

              <View style={{ marginTop: 14 }}>
                {bankRows.map(([k, v, c, hl]) => <CopyRow key={k} label={k} value={v} copy={c} highlight={hl} />)}
                {info.Instructions ? <Text style={styles.instructions}>{info.Instructions}</Text> : null}
              </View>

              <View style={styles.navRow}>
                <Pressable onPress={() => setStep(1)} style={styles.ghostBtn}>
                  <Text style={styles.ghostBtnText}>← Change Plan</Text>
                </Pressable>
                <Pressable onPress={() => setStep(3)} style={[styles.tealBtn, { flex: 1.3 }]}>
                  <Text style={styles.btnText}>I Have Paid →</Text>
                </Pressable>
              </View>
            </>
          ) : null}

          {step === 3 && plan ? (
            <>
              <View style={styles.infoBox}>
                <Text style={styles.infoBoxText}>
                  {userType === 'existing'
                    ? `Existing user · Linking payment to ${existingId || mobile}. Your data and settings remain untouched.`
                    : `New user · ${plan.PlanName} (${inr(plan.Price)}). Your Admin login will be created after verification.`}
                </Text>
              </View>
              <Field label="Full name *" icon="person-outline" value={name} onChangeText={setName} maxLength={150} placeholder="Enter your full name" />
              <Field
                label={userType === 'existing' ? 'Registered Mobile * (existing login ID)' : 'Mobile * (becomes your login ID)'}
                icon="call-outline"
                value={mobile}
                onChangeText={(v) => setMobile(v.replace(/\D/g, ''))}
                keyboardType="number-pad"
                maxLength={10}
                placeholder="10-digit mobile number"
              />
              <Field label="Email (optional)" icon="mail-outline" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" maxLength={150} placeholder="you@example.com" />
              <Field label="Transaction / UTR ref (optional)" icon="receipt-outline" value={utr} onChangeText={setUtr} maxLength={100} placeholder="From your payment receipt" />

              <Text style={styles.fieldLabel}>Payment Screenshot *</Text>
              <Pressable onPress={pickImage} style={styles.drop}>
                {shot ? (
                  <Image source={{ uri: shot.uri }} style={styles.preview} resizeMode="contain" />
                ) : (
                  <>
                    <Ionicons name="cloud-upload-outline" size={30} color={UI.teal} />
                    <Text style={styles.dropTitle}>Tap here to upload screenshot</Text>
                    <Text style={styles.muted}>PNG or JPG payment receipt</Text>
                  </>
                )}
              </Pressable>
              {shot ? (
                <Pressable onPress={() => setShot(null)} style={{ alignSelf: 'flex-end', marginTop: -8, marginBottom: 12 }}>
                  <Text style={{ color: UI.red, fontSize: font.xs, fontWeight: weight.bold }}>Remove screenshot</Text>
                </Pressable>
              ) : null}

              <Field label="Note for verifier (optional)" value={notes} onChangeText={setNotes} multiline maxLength={500} placeholder="Anything we should know" />

              <View style={styles.navRow}>
                <Pressable onPress={() => setStep(2)} style={styles.ghostBtn}>
                  <Text style={styles.ghostBtnText}>← Back</Text>
                </Pressable>
                <Pressable onPress={submit} disabled={busy} style={[styles.tealBtn, { flex: 1.5 }, busy && { opacity: 0.6 }]}>
                  <Text style={styles.btnText}>{busy ? 'Submitting…' : 'Submit for Verification'}</Text>
                </Pressable>
              </View>
            </>
          ) : null}

          {step === 4 && done ? (
            <View style={{ alignItems: 'center', paddingVertical: 8 }}>
              <View style={styles.tickCircle}>
                <Ionicons name="checkmark" size={32} color={UI.tealDark} />
              </View>
              <Text style={styles.doneTitle}>Payment submitted!</Text>
              <Text style={[styles.muted, { textAlign: 'center', marginTop: 6 }]}>
                Save your Request ID below. After Super Manager verification, your subscription will be activated.
              </Text>
              <View style={styles.ridBox}>
                <Text style={styles.rid}>{fmtReqId(done.requestId)}</Text>
              </View>
              <View style={[styles.navRow, { width: '100%' }]}>
                <Pressable
                  onPress={() => { setDone(null); setShot(null); setUtr(''); setNotes(''); setStep(1); }}
                  style={styles.ghostBtn}
                >
                  <Text style={styles.ghostBtnText}>Submit Another</Text>
                </Pressable>
                <Pressable onPress={() => router.replace('/login')} style={[styles.tealBtn, { flex: 1.2 }]}>
                  <Text style={styles.btnText}>Go to Login</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>

        <StatusCheck initialMobile={step === 4 ? mobile : (params.mobile || undefined)} initialId={done?.requestId} />
      </Screen>
    </View>
  );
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
  headerSub: { color: '#b9c9da', fontSize: 12, marginTop: 1 },
  loginPill: {
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', borderRadius: 8,
    paddingHorizontal: 12, paddingVertical: 6,
  },
  loginPillText: { color: '#fff', fontSize: 13, fontWeight: weight.bold },

  panel: {
    backgroundColor: UI.card, borderRadius: 16, padding: space.lg,
    borderWidth: 1, borderColor: UI.line, marginBottom: space.md,
  },
  panelTitle: { fontSize: 18, fontWeight: weight.heavy, color: UI.navy },
  panelSub: { fontSize: font.sm, color: UI.muted, marginTop: 4, marginBottom: space.md },

  stepper: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  stp: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stpCircle: {
    width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: UI.line2,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff',
  },
  stpCircleOn: { borderColor: UI.teal },
  stpCircleDone: { borderColor: UI.teal, backgroundColor: UI.teal },
  stpNum: { fontSize: 12, fontWeight: weight.heavy, color: UI.faint },
  stpLbl: { fontSize: 13, fontWeight: weight.bold, color: UI.faint },
  stpLine: { flex: 1, height: 2, backgroundColor: UI.line, marginHorizontal: 8 },

  fieldLabel: { fontSize: 13, fontWeight: weight.bold, color: UI.navy, marginBottom: 8 },
  typeRow: { flexDirection: 'row', gap: 10, marginBottom: 14, alignItems: 'stretch' },
  typeCard: {
    flex: 1, borderWidth: 1.5, borderColor: UI.line2, borderRadius: 12, padding: 12,
    backgroundColor: '#fff', gap: 4,
  },
  typeCardOn: { borderColor: UI.teal, backgroundColor: UI.tealSoft },
  typeTitle: { fontSize: 14, fontWeight: weight.heavy, color: UI.navy, marginTop: 2 },
  typeSub: { fontSize: 12, color: UI.muted, lineHeight: 16 },

  infoBox: {
    backgroundColor: UI.bg, borderWidth: 1, borderColor: UI.line,
    borderRadius: 10, padding: 12, marginBottom: 14,
  },
  infoBoxText: { fontSize: 13, color: UI.muted, lineHeight: 18 },

  plan: {
    position: 'relative', flexDirection: 'row', alignItems: 'flex-start',
    backgroundColor: UI.card, borderRadius: 14, padding: 16, marginBottom: 12,
    borderWidth: 1.5, borderColor: UI.line2,
  },
  planSel: { borderColor: UI.teal, backgroundColor: UI.tealSoft },
  popBadge: {
    position: 'absolute', top: -10, right: 14, backgroundColor: UI.teal,
    paddingHorizontal: 10, paddingVertical: 3, borderRadius: 99,
  },
  popBadgeText: { color: '#fff', fontSize: 10, fontWeight: weight.heavy, letterSpacing: 0.8 },
  planName: { fontSize: 16, fontWeight: weight.heavy, color: UI.navy },
  planPrice: { fontSize: 22, fontWeight: weight.heavy, color: UI.navy, marginTop: 4 },
  planDur: { fontSize: 13, color: UI.muted, fontWeight: weight.semi },
  planDesc: { fontSize: 13, color: UI.muted, marginTop: 4 },
  featList: { marginTop: 8, gap: 4 },
  feat: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  featText: { fontSize: 13, color: UI.ink },

  paySummary: {
    alignItems: 'center', padding: 16, borderRadius: 14,
    backgroundColor: UI.bg, borderWidth: 1, borderColor: UI.line,
  },
  amount: { fontSize: 34, fontWeight: weight.heavy, color: UI.navy, marginVertical: 2 },
  muted: { color: UI.muted, fontSize: font.sm },
  qr: { width: 220, height: 220, marginTop: 14, borderRadius: 12, backgroundColor: '#fff' },

  copyRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: UI.line,
  },
  copyLabel: { width: 112, fontSize: 13, color: UI.muted },
  copyValue: { flex: 1, fontSize: 14, fontWeight: weight.bold, color: UI.navy },
  copyPill: {
    backgroundColor: UI.tealSoft, borderWidth: 1, borderColor: UI.tealBorder,
    borderRadius: 7, paddingHorizontal: 10, paddingVertical: 4,
  },
  copyPillText: { color: UI.tealDark, fontSize: 12, fontWeight: weight.heavy },
  instructions: {
    marginTop: 12, backgroundColor: UI.tealSoft, borderWidth: 1, borderColor: UI.tealBorder,
    padding: 12, borderRadius: 10, color: UI.ink, fontSize: 13, lineHeight: 19,
  },

  drop: {
    borderWidth: 2, borderStyle: 'dashed', borderColor: UI.line2, borderRadius: 12,
    backgroundColor: UI.bg, minHeight: 130, alignItems: 'center', justifyContent: 'center',
    gap: 6, marginBottom: 14, padding: 12,
  },
  dropTitle: { fontSize: 14, fontWeight: weight.bold, color: UI.navy },
  preview: { width: '100%', height: 240, borderRadius: 8 },

  navRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  tealBtn: {
    minHeight: 48, borderRadius: 10, backgroundColor: UI.teal,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16,
  },
  navyBtn: {
    minHeight: 48, borderRadius: 10, backgroundColor: UI.navy,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16,
  },
  ghostBtn: {
    flex: 1, minHeight: 48, borderRadius: 10, backgroundColor: '#fff',
    borderWidth: 1.5, borderColor: UI.line2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12,
  },
  btnText: { color: '#fff', fontSize: 15, fontWeight: weight.bold },
  ghostBtnText: { color: UI.navy, fontSize: 14, fontWeight: weight.bold },

  tickCircle: {
    width: 68, height: 68, borderRadius: 34, backgroundColor: UI.tealSoft,
    borderWidth: 2, borderColor: UI.teal, alignItems: 'center', justifyContent: 'center',
  },
  doneTitle: { fontSize: 21, fontWeight: weight.heavy, color: UI.navy, marginTop: 12 },
  ridBox: {
    marginVertical: 14, paddingHorizontal: 22, paddingVertical: 10,
    backgroundColor: UI.bg, borderRadius: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: UI.line2,
  },
  rid: { fontSize: 26, fontWeight: weight.heavy, color: UI.navy, letterSpacing: 1 },

  statusBox: {
    marginTop: 16, backgroundColor: UI.bg, borderWidth: 1, borderColor: UI.line,
    borderRadius: 12, padding: 14,
  },
  bold: { fontWeight: weight.heavy, color: UI.navy, fontSize: 14 },
  remarksText: { fontSize: 13, color: UI.ink, marginBottom: 8 },
  timeline: { marginTop: 6, gap: 12 },
  tlRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  tlDot: {
    width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: UI.line2,
    backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center',
  },
  tlDone: { backgroundColor: UI.teal, borderColor: UI.teal },
  tlNow: { borderColor: UI.amber },
  tlFail: { backgroundColor: UI.red, borderColor: UI.red },
  tlDotTxt: { fontSize: 11, fontWeight: weight.heavy, color: '#fff' },
  tlTitle: { fontSize: 14, fontWeight: weight.bold, color: UI.navy },
  tlSub: { fontSize: 12.5, color: UI.muted, marginTop: 1 },
  note: { color: UI.muted, fontSize: 13, marginTop: 8, lineHeight: 19 },
});
