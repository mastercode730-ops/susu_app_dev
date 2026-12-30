import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthContext';
import api from '../api/client';
import { Button, Field } from '../ui/kit';
import { Sheet } from '../ui/Sheet';
import { font, radius, shadowStrong, space, weight } from '../theme';

// Matching the Navy + Teal subscription portal design system
const UI = {
  navy: '#10243e',
  navy2: '#17345c',
  teal: '#0e7c6b',
  tealDark: '#0a6355',
  tealSoft: '#e6f4f1',
  tealDot: '#14b8a6',
  bg: '#f4f7fb',
  heroBg: '#eaf0f7',
  card: '#ffffff',
  ink: '#1c2b3a',
  muted: '#5b6b7c',
  faint: '#8494a7',
  line: '#dbe3ec',
  line2: '#c3d0de',
  amber: '#7c4a12',
  amberSoft: '#fdf3e3',
  amberBorder: '#f0dcb8',
  red: '#c0392b',
  redSoft: '#fdecea',
};

function Banner({ msg, ok }) {
  if (!msg) return null;
  return (
    <View style={[styles.banner, ok ? styles.bannerOk : styles.bannerErr]}>
      <Ionicons name={ok ? 'checkmark-circle' : 'alert-circle'} size={18} color={ok ? UI.tealDark : UI.red} />
      <Text style={[styles.bannerText, { color: ok ? UI.tealDark : UI.red }]}>{msg}</Text>
    </View>
  );
}

// Login page "Change Password" (user or staff) — verified by id + current password.
function ResetPasswordSheet({ visible, onClose, staff }) {
  const [id, setId] = useState('');
  const [cur, setCur] = useState('');
  const [nw, setNw] = useState('');
  const [conf, setConf] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const submit = async () => {
    setMsg(null);
    if (!id.trim() || !cur.trim() || !nw.trim()) return setMsg({ t: 'Saare fields bharna zaroori hai' });
    if (nw.trim() !== conf.trim()) return setMsg({ t: 'New password match nahi kar raha' });
    setBusy(true);
    const r = staff
      ? await api.post('/api/auth/reset-subuser-password', { subUserID: id.trim(), currentPassword: cur.trim(), newPassword: nw.trim() }, { auth: false })
      : await api.post('/api/auth/reset-password', { mobile: id.trim(), currentPassword: cur.trim(), newPassword: nw.trim() }, { auth: false });
    setBusy(false);
    if (r?.success) {
      setMsg({ t: r.message || 'Password change ho gaya!', ok: true });
      setCur(''); setNw(''); setConf('');
    } else setMsg({ t: r?.message || 'Kuch galat ho gaya' });
  };
  return (
    <Sheet
      visible={visible}
      onClose={() => { setMsg(null); onClose(); }}
      title="Change Password"
      subtitle={staff ? 'Staff account — verify with SubUser ID and current password' : 'Admin account — verify with mobile number and current password'}
      footer={<Button title="Update Password" icon="key-outline" loading={busy} onPress={submit} full style={{ backgroundColor: UI.navy }} />}
    >
      <Field label={staff ? 'Staff / Sub User ID' : 'Mobile Number'} icon={staff ? 'id-card-outline' : 'call-outline'} value={id} onChangeText={setId} keyboardType={staff ? 'default' : 'number-pad'} maxLength={staff ? 30 : 10} autoCapitalize="none" placeholder={staff ? 'Enter SubUser ID' : '10 digit mobile number'} />
      <Field label="Current Password" icon="lock-closed-outline" value={cur} onChangeText={setCur} secure placeholder="Current password" />
      <Field label="New Password" icon="key-outline" value={nw} onChangeText={setNw} secure placeholder="New password" />
      <Field label="Confirm New Password" icon="key-outline" value={conf} onChangeText={setConf} secure placeholder="Re-enter new password" />
      <Banner msg={msg?.t} ok={msg?.ok} />
    </Sheet>
  );
}

const ROLES = [
  { key: 'user', label: 'Admin' },
  { key: 'staff', label: 'Staff' },
  { key: 'sm', label: 'Manager' },
];

export default function Login() {
  const insets = useSafeAreaInsets();
  const { login, staffLogin, managerLogin } = useAuth();
  const [tab, setTab] = useState('user');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [staffId, setStaffId] = useState('');
  const [staffPwd, setStaffPwd] = useState('');
  const [smMobile, setSmMobile] = useState('');
  const [smPwd, setSmPwd] = useState('');
  const [expired, setExpired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState(null);
  const pwdRef = useRef(null);
  const staffPwdRef = useRef(null);
  const smPwdRef = useRef(null);

  const submit = async () => {
    setError('');
    setExpired(false);
    const isUser = tab === 'user';
    const isSm = tab === 'sm';
    const idVal = (isSm ? smMobile : isUser ? mobile : staffId).trim();
    const pwVal = isSm ? smPwd : (isUser ? password : staffPwd).trim();
    if (!idVal || !pwVal) {
      setError(tab === 'staff' ? 'SubUser ID and password required' : 'Mobile and password required');
      return;
    }
    setBusy(true);
    const r = isSm ? await managerLogin(idVal, pwVal) : isUser ? await login(idVal, pwVal) : await staffLogin(idVal, pwVal);
    setBusy(false);
    if (r.ok) router.replace(isSm ? '/sm' : '/home');
    else {
      setError(r.message || (tab === 'staff' ? 'Invalid or inactive' : 'Invalid credentials'));
      setExpired(isUser && r.code === 'SUBSCRIPTION_EXPIRED');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: UI.bg }}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled" bounces={false}>
          {/* Top Brand Header matching web portal */}
          <View style={[styles.topBar, { paddingTop: insets.top + 14 }]}>
            <View style={styles.logoRow}>
              <View style={styles.logoMark}>
                <View style={styles.logoRing}>
                  <View style={styles.logoDot} />
                </View>
              </View>
              <View>
                <Text style={styles.brandText}>YUBI<Text style={{ color: UI.teal }}>7</Text></Text>
                <Text style={styles.brandSub}>GAME MANAGEMENT</Text>
              </View>
            </View>
            <Pressable
              onPress={() => router.push('/subscribe')}
              style={({ pressed }) => [styles.topCta, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.topCtaText}>Subscribe</Text>
            </Pressable>
          </View>

          {/* Hero Intro */}
          <View style={styles.hero}>
            <View style={styles.badge}>
              <View style={styles.badgeDot} />
              <Text style={styles.badgeText}>Subscription Portal</Text>
            </View>
            <Text style={styles.heroTitle}>
              Manage your game business from <Text style={{ color: UI.tealDark }}>one simple dashboard.</Text>
            </Text>
            <Text style={styles.heroSub}>
              Select your role to log in, or activate/renew your subscription below.
            </Text>
          </View>

          {/* Login Card */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Welcome back</Text>
            <Text style={styles.cardSub}>Select your role and log in with your existing details.</Text>

            {/* Navy 3-Role Tabs */}
            <View style={styles.tabs}>
              {ROLES.map((r) => {
                const on = tab === r.key;
                return (
                  <Pressable
                    key={r.key}
                    onPress={() => { setTab(r.key); setError(''); setExpired(false); }}
                    style={[styles.tab, on && styles.tabOn]}
                  >
                    <Text style={[styles.tabText, on && styles.tabTextOn]}>{r.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            {tab === 'user' ? (
              <>
                <Field label="Mobile Number" icon="call-outline" value={mobile} onChangeText={(v) => setMobile(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={10} placeholder="Enter your 10-digit mobile number" returnKeyType="next" onSubmitEditing={() => pwdRef.current?.focus()} />
                <Field ref={pwdRef} label="Password" icon="lock-closed-outline" value={password} onChangeText={setPassword} secure placeholder="Enter your password" returnKeyType="go" onSubmitEditing={submit} />
              </>
            ) : tab === 'sm' ? (
              <>
                <Field label="Mobile Number (Super Manager)" icon="shield-checkmark-outline" value={smMobile} onChangeText={(v) => setSmMobile(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={10} placeholder="Enter your 10-digit mobile number" returnKeyType="next" onSubmitEditing={() => smPwdRef.current?.focus()} />
                <Field ref={smPwdRef} label="Password" icon="lock-closed-outline" value={smPwd} onChangeText={setSmPwd} secure placeholder="Enter your password" returnKeyType="go" onSubmitEditing={submit} />
              </>
            ) : (
              <>
                <Field label="Staff / Sub User ID" icon="id-card-outline" value={staffId} onChangeText={setStaffId} autoCapitalize="none" placeholder="Enter SubUser ID" returnKeyType="next" onSubmitEditing={() => staffPwdRef.current?.focus()} />
                <Field ref={staffPwdRef} label="Password" icon="lock-closed-outline" value={staffPwd} onChangeText={setStaffPwd} secure placeholder="Enter your password" returnKeyType="go" onSubmitEditing={submit} />
              </>
            )}

            <Banner msg={error} />

            {expired ? (
              <Button
                title="Renew subscription"
                icon="refresh"
                variant="outline"
                onPress={() => router.push({ pathname: '/subscribe', params: { renew: '1', mobile: mobile.trim() } })}
                full
                style={{ marginBottom: space.sm, borderColor: UI.teal }}
              />
            ) : null}

            <Pressable
              onPress={submit}
              disabled={busy}
              style={({ pressed }) => [styles.loginBtn, pressed && { opacity: 0.9 }, busy && { opacity: 0.6 }]}
            >
              <Text style={styles.loginBtnText}>
                {busy ? 'Logging in…' : tab === 'user' ? 'Login' : tab === 'sm' ? 'Super Manager Login' : 'Staff Login'}
              </Text>
              {!busy ? <Ionicons name="arrow-forward" size={18} color="#fff" /> : null}
            </Pressable>

            <View style={styles.links}>
              {tab !== 'sm' ? (
                <Pressable hitSlop={8} onPress={() => setSheet(tab === 'user' ? 'cp-user' : 'cp-staff')}>
                  <Text style={styles.link}>Change Password</Text>
                </Pressable>
              ) : <View />}
              <Pressable hitSlop={8} onPress={() => router.push('/subscribe')}>
                <Text style={styles.link}>New user? Subscribe</Text>
              </Pressable>
            </View>

            {/* Amber existing-user activation note */}
            <Pressable
              onPress={() => router.push({ pathname: '/subscribe', params: { renew: '1', mobile: mobile.trim() } })}
              style={styles.activationNote}
            >
              <Text style={styles.activationText}>
                <Text style={{ fontWeight: weight.heavy, color: UI.navy }}>Existing user and not paid yet? </Text>
                Activate or renew your subscription with your registered mobile number.{' '}
                <Text style={{ fontWeight: weight.heavy, color: UI.tealDark }}>Pay Subscription →</Text>
              </Text>
            </Pressable>
          </View>

          {/* Two Clear Path Cards matching web mockup */}
          <View style={styles.paths}>
            <View style={styles.pathCard}>
              <Text style={styles.pathWho}>EXISTING USER</Text>
              <Text style={styles.pathTitle}>I already have an account</Text>
              <Text style={styles.pathDesc}>Pay or renew your subscription. Your data, settings, and team logins stay the same.</Text>
              <Pressable
                onPress={() => router.push({ pathname: '/subscribe', params: { renew: '1', mobile: mobile.trim() } })}
                style={({ pressed }) => [styles.pathBtnTeal, pressed && { opacity: 0.9 }]}
              >
                <Text style={styles.pathBtnText}>Pay First Subscription</Text>
              </Pressable>
            </View>

            <View style={[styles.pathCard, styles.pathCardNew]}>
              <Text style={[styles.pathWho, { color: UI.tealDark }]}>NEW USER</Text>
              <Text style={styles.pathTitle}>I want a new account</Text>
              <Text style={styles.pathDesc}>Choose a plan, make the payment, and get your Admin login after verification.</Text>
              <Pressable
                onPress={() => router.push('/subscribe')}
                style={({ pressed }) => [styles.pathBtnNavy, pressed && { opacity: 0.9 }]}
              >
                <Text style={styles.pathBtnText}>See Plans & Subscribe</Text>
              </Pressable>
            </View>
          </View>

          <Text style={styles.footer}>© 2026 Yubi7 · Secure Role-Based Login</Text>
        </ScrollView>
      </KeyboardAvoidingView>
      <ResetPasswordSheet visible={sheet === 'cp-user'} onClose={() => setSheet(null)} />
      <ResetPasswordSheet visible={sheet === 'cp-staff'} onClose={() => setSheet(null)} staff />
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: space.lg, paddingBottom: 14,
    backgroundColor: UI.card, borderBottomWidth: 1, borderColor: UI.line,
  },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoMark: {
    width: 38, height: 38, borderRadius: 10, backgroundColor: UI.navy,
    alignItems: 'center', justifyContent: 'center',
  },
  logoRing: {
    width: 22, height: 22, borderRadius: 11, borderWidth: 3, borderColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
  },
  logoDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: UI.tealDot },
  brandText: { fontSize: 20, fontWeight: weight.heavy, color: UI.navy, letterSpacing: 1.2, lineHeight: 22 },
  brandSub: { fontSize: 9, fontWeight: weight.bold, color: UI.faint, letterSpacing: 2, marginTop: 1 },
  topCta: {
    backgroundColor: UI.teal, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 9,
  },
  topCtaText: { color: '#fff', fontSize: font.sm, fontWeight: weight.bold },

  hero: {
    backgroundColor: UI.heroBg, paddingHorizontal: space.lg, paddingTop: 20, paddingBottom: 24,
    borderBottomWidth: 1, borderColor: UI.line,
  },
  badge: {
    flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start',
    backgroundColor: UI.card, borderWidth: 1, borderColor: UI.line2,
    borderRadius: 99, paddingHorizontal: 12, paddingVertical: 5,
  },
  badgeDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: UI.teal },
  badgeText: { fontSize: 12, fontWeight: weight.bold, color: UI.navy },
  heroTitle: { fontSize: 24, fontWeight: weight.heavy, color: UI.navy, marginTop: 12, lineHeight: 30 },
  heroSub: { fontSize: font.sm, color: UI.muted, marginTop: 6, lineHeight: 20 },

  card: {
    marginHorizontal: space.lg, marginTop: 18,
    backgroundColor: UI.card, borderRadius: 18, padding: space.xl,
    borderWidth: 1, borderColor: UI.line, ...shadowStrong,
  },
  cardTitle: { fontSize: 21, fontWeight: weight.heavy, color: UI.navy },
  cardSub: { fontSize: font.sm, color: UI.muted, marginTop: 4, marginBottom: space.lg },

  tabs: {
    flexDirection: 'row', gap: 4, backgroundColor: UI.bg,
    borderWidth: 1, borderColor: UI.line, borderRadius: 12, padding: 4, marginBottom: space.lg,
  },
  tab: { flex: 1, minHeight: 42, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: UI.navy },
  tabText: { fontSize: font.sm, fontWeight: weight.bold, color: UI.muted },
  tabTextOn: { color: '#fff' },

  loginBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    minHeight: 50, borderRadius: 10, backgroundColor: UI.navy, marginTop: space.xs,
  },
  loginBtnText: { color: '#fff', fontSize: font.md, fontWeight: weight.heavy },

  links: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.md },
  link: { color: UI.tealDark, fontWeight: weight.bold, fontSize: font.sm },

  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: radius.md, marginBottom: space.sm },
  bannerErr: { backgroundColor: UI.redSoft },
  bannerOk: { backgroundColor: UI.tealSoft },
  bannerText: { flex: 1, fontSize: font.sm, fontWeight: weight.semi },

  activationNote: {
    marginTop: space.md, backgroundColor: UI.amberSoft, borderWidth: 1, borderColor: UI.amberBorder,
    borderRadius: 10, padding: 12,
  },
  activationText: { fontSize: 13, color: UI.amber, lineHeight: 19 },

  paths: { marginHorizontal: space.lg, marginTop: space.lg, gap: space.md },
  pathCard: {
    backgroundColor: UI.card, borderRadius: 14, padding: space.lg,
    borderWidth: 1.5, borderColor: UI.line,
  },
  pathCardNew: { backgroundColor: UI.tealSoft, borderColor: UI.teal },
  pathWho: { fontSize: 11, fontWeight: weight.heavy, color: UI.faint, letterSpacing: 1.4 },
  pathTitle: { fontSize: 17, fontWeight: weight.heavy, color: UI.navy, marginTop: 4 },
  pathDesc: { fontSize: font.sm, color: UI.muted, marginTop: 4, marginBottom: 14, lineHeight: 19 },
  pathBtnTeal: {
    minHeight: 46, borderRadius: 10, backgroundColor: UI.teal, alignItems: 'center', justifyContent: 'center',
  },
  pathBtnNavy: {
    minHeight: 46, borderRadius: 10, backgroundColor: UI.navy, alignItems: 'center', justifyContent: 'center',
  },
  pathBtnText: { color: '#fff', fontSize: font.base, fontWeight: weight.bold },

  footer: { textAlign: 'center', color: UI.faint, fontSize: font.xs, marginTop: space.xl },
});
