import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors, font, radius, shadowStrong, weight } from '../theme';

// Every mounted host receives toasts: the root one plus one inside each open
// bottom sheet (native modals would otherwise cover the root host).
const listeners = new Set();

// toast('Saved!') / toast('Wrong input', 'error') — usable outside components.
export function toast(message, type = 'success', duration = 2600) {
  if (!message) return;
  const t = { message: String(message), type, duration, id: Date.now() + Math.random() };
  if (type === 'error') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  listeners.forEach((fn) => fn(t));
}

// Rich Navy + Amber toast with an Upgrade Plan CTA for 403 PLAN_LIMIT responses.
export function planLimitToast(message, onUpgrade) {
  const t = {
    title: 'Plan Limit Reached',
    message: String(message || 'Plan limit reached. To add more, please upgrade your plan.'),
    type: 'plan_limit',
    duration: 7000,
    actionLabel: onUpgrade ? 'Upgrade Plan →' : null,
    onAction: onUpgrade || null,
    id: Date.now() + Math.random(),
  };
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  listeners.forEach((fn) => fn(t));
}

const ICON = { success: 'checkmark-circle', error: 'alert-circle', info: 'information-circle', warning: 'warning' };
const TINT = { success: colors.success, error: colors.danger, info: colors.info, warning: colors.warning };

export function ToastHost() {
  const insets = useSafeAreaInsets();
  const [item, setItem] = useState(null);
  const [anim] = useState(() => new Animated.Value(0));
  const timer = useRef(null);

  const dismiss = () => {
    clearTimeout(timer.current);
    Animated.timing(anim, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => setItem(null));
  };

  useEffect(() => {
    const listener = (t) => {
      clearTimeout(timer.current);
      setItem(t);
      anim.setValue(0);
      Animated.spring(anim, { toValue: 1, useNativeDriver: true, friction: 8, tension: 80 }).start();
      timer.current = setTimeout(() => {
        Animated.timing(anim, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => setItem(null));
      }, t.duration);
    };
    listeners.add(listener);
    return () => { listeners.delete(listener); clearTimeout(timer.current); };
  }, [anim]);

  if (!item) return null;

  if (item.type === 'plan_limit') {
    return (
      <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + 10 }]}>
        <Animated.View
          style={[styles.limitToast, {
            opacity: anim,
            transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }],
          }]}
        >
          <View style={styles.limitTop}>
            <View style={styles.limitIcon}>
              <Ionicons name="warning" size={18} color="#fbbf24" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.limitTitle}>{item.title}</Text>
              <Text style={styles.limitMsg}>{item.message}</Text>
            </View>
            <Pressable hitSlop={10} onPress={dismiss} style={styles.limitClose}>
              <Ionicons name="close" size={16} color="#dbe6f2" />
            </Pressable>
          </View>
          {item.actionLabel && item.onAction ? (
            <View style={styles.limitActions}>
              <Pressable
                onPress={() => {
                  const fn = item.onAction;
                  dismiss();
                  fn();
                }}
                style={({ pressed }) => [styles.limitBtn, pressed && { opacity: 0.85 }]}
              >
                <Text style={styles.limitBtnText}>{item.actionLabel}</Text>
              </Pressable>
            </View>
          ) : null}
        </Animated.View>
      </View>
    );
  }

  const tint = TINT[item.type] || colors.info;
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + 10 }]}>
      <Animated.View
        style={[styles.toast, {
          opacity: anim,
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }],
        }]}
      >
        <View style={[styles.iconWrap, { backgroundColor: tint }]}>
          <Ionicons name={ICON[item.type] || ICON.info} size={18} color="#fff" />
        </View>
        <Text style={styles.text} numberOfLines={4}>{item.message}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 14, right: 14, alignItems: 'center', zIndex: 9999, elevation: 30 },
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: 520, width: '100%',
    backgroundColor: '#10243e', paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.md,
    ...shadowStrong,
  },
  iconWrap: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, color: '#fff', fontSize: font.base, fontWeight: weight.medium, lineHeight: 19 },

  limitToast: {
    maxWidth: 520, width: '100%', backgroundColor: '#10243e', borderRadius: 14,
    padding: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    borderLeftWidth: 4, borderLeftColor: '#f59e0b', ...shadowStrong,
  },
  limitTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  limitIcon: {
    width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(245,158,11,0.18)',
    alignItems: 'center', justifyContent: 'center',
  },
  limitTitle: { color: '#fff', fontSize: 14.5, fontWeight: weight.heavy, marginBottom: 2 },
  limitMsg: { color: '#dbe6f2', fontSize: 13, lineHeight: 18 },
  limitClose: {
    width: 26, height: 26, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center', justifyContent: 'center',
  },
  limitActions: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 10 },
  limitBtn: {
    backgroundColor: '#0e7c6b', borderRadius: 9, paddingHorizontal: 14, paddingVertical: 8,
  },
  limitBtnText: { color: '#fff', fontSize: 13, fontWeight: weight.bold },
});
