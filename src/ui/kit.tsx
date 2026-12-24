import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { R, S, tint, usePalette, useTypography, type Palette } from '@/theme';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export const MIN_TOUCH = 44;
export const CONTENT_MAX = 740;

/** Desktop keeps a single readable column; phones get edge-to-edge padding. */
export function useLayout() {
  const { width } = useWindowDimensions();
  const wide = width >= 1024;
  const phone = width <= 480;
  const pad = wide ? 28 : phone ? 16 : 20;
  return { width, wide, phone, pad };
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v) => {
        if (alive) setReduced(v);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v: boolean) => setReduced(v));
    return () => {
      alive = false;
      (sub as unknown as { remove?: () => void } | undefined)?.remove?.();
    };
  }, []);
  return reduced;
}

export function useFocusRing() {
  const C = usePalette();
  const [focused, setFocused] = useState(false);
  const onFocus = useCallback(() => setFocused(true), []);
  const onBlur = useCallback(() => setFocused(false), []);
  const ring: ViewStyle | null = focused
    ? ({ borderColor: C.accent, boxShadow: `0 0 0 2px ${C.accent}` } as ViewStyle)
    : null;
  return { focused, onFocus, onBlur, ring };
}

export function cardShadow(C: Palette, strong = false): ViewStyle {
  if (Platform.OS === 'web') {
    return {
      boxShadow: strong
        ? C.mode === 'dark'
          ? '0 14px 36px -14px rgba(0,0,0,0.65), 0 1px 0 rgba(255,255,255,0.05) inset'
          : '0 12px 30px -12px rgba(24,34,47,0.14), 0 2px 6px rgba(24,34,47,0.05)'
        : C.mode === 'dark'
          ? '0 6px 20px -10px rgba(0,0,0,0.45)'
          : '0 4px 14px -6px rgba(24,34,47,0.08)',
    } as ViewStyle;
  }
  return {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: strong ? 8 : 3 },
    shadowOpacity: C.mode === 'dark' ? (strong ? 0.35 : 0.2) : strong ? 0.1 : 0.05,
    shadowRadius: strong ? 16 : 8,
    elevation: strong ? 6 : 2,
  };
}

/** Pressable with visible focus ring and tactile scale/opacity feedback. */
export function FocusPressable({
  style,
  onPress,
  accessibilityLabel,
  accessibilityState,
  hitSlop,
  testID,
  disabled,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityState?: { selected?: boolean; disabled?: boolean };
  hitSlop?: number;
  testID?: string;
  disabled?: boolean;
  children?: React.ReactNode;
}) {
  const { onFocus, onBlur, ring } = useFocusRing();
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      focusable
      disabled={disabled}
      hitSlop={hitSlop}
      onPress={onPress}
      onFocus={onFocus}
      onBlur={onBlur}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[{ opacity: pressed ? 0.78 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] }, style, ring]}
    >
      {children}
    </Pressable>
  );
}

export function Screen({
  children,
  scroll = true,
  footer,
  contentStyle,
  bottomPad = 32,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  footer?: React.ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  bottomPad?: number;
}) {
  const C = usePalette();
  const insets = useSafeAreaInsets();
  const { pad } = useLayout();
  const inner: StyleProp<ViewStyle> = [
    {
      paddingHorizontal: pad,
      paddingBottom: insets.bottom + bottomPad,
      width: '100%',
      maxWidth: CONTENT_MAX,
      alignSelf: 'center',
    },
    contentStyle,
  ];
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={inner}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <View style={{ height: insets.top + S.md }} />
          {children}
        </ScrollView>
      ) : (
        <View style={[inner, { flex: 1, paddingTop: insets.top + S.md }]}>{children}</View>
      )}
      {footer}
    </View>
  );
}

export function Eyebrow({ children, color }: { children: React.ReactNode; color?: string }) {
  const C = usePalette();
  const T = useTypography();
  return <Text style={[T.eyebrow, { color: color ?? C.accent }]}>{children}</Text>;
}

export function Divider({ gap = S.lg }: { gap?: number }) {
  const C = usePalette();
  return <View style={{ height: 1, backgroundColor: C.border, marginVertical: gap }} />;
}

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'quiet';

export function Btn({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  full,
  small,
  grow,
  style,
  hint,
  testID,
}: {
  label: string;
  onPress: () => void;
  variant?: BtnVariant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  full?: boolean;
  small?: boolean;
  grow?: boolean;
  style?: StyleProp<ViewStyle>;
  hint?: string;
  testID?: string;
}) {
  const C = usePalette();
  const T = useTypography();
  const { onFocus, onBlur, ring } = useFocusRing();
  const [pressed, setPressed] = useState(false);
  const palette = btnPalette(C, variant);
  const isDisabled = !!disabled || !!loading;
  const fg = isDisabled ? C.faint : palette.fg;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: isDisabled, busy: !!loading }}
      focusable
      onPress={onPress}
      disabled={isDisabled}
      onFocus={onFocus}
      onBlur={onBlur}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[
        {
          minHeight: small ? 38 : 46,
          paddingHorizontal: small ? S.md : S.lg,
          paddingVertical: small ? S.xs + 2 : S.md,
          borderRadius: small ? R.sm : R.md,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 7,
          backgroundColor: isDisabled ? C.surfaceHi : palette.bg,
          borderWidth: variant === 'primary' ? 0 : 1,
          borderColor: isDisabled ? C.border : palette.border,
          opacity: pressed ? 0.84 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
          alignSelf: full ? 'stretch' : 'auto',
          flexGrow: grow ? 1 : 0,
        },
        variant === 'primary' && !isDisabled ? cardShadow(C, false) : null,
        ring,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : icon ? (
        <Ionicons name={icon} size={small ? 15 : 17} color={fg} />
      ) : null}
      <Text numberOfLines={1} style={[T.button, { color: fg, fontSize: small ? 13 : 15 }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function IconBtn({
  icon,
  onPress,
  label,
  color,
  active,
  loading,
  size = 40,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  color?: string;
  active?: boolean;
  loading?: boolean;
  size?: number;
}) {
  const C = usePalette();
  return (
    <FocusPressable
      accessibilityLabel={label}
      onPress={onPress}
      disabled={loading}
      style={{
        width: size,
        height: size,
        borderRadius: R.sm,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: active ? tint(color ?? C.accent, 0.18) : C.surface,
        borderWidth: 1,
        borderColor: active ? tint(color ?? C.accent, 0.5) : C.border,
      }}
    >
      {loading ? (
        <ActivityIndicator size="small" color={color ?? C.accent} />
      ) : (
        <Ionicons name={icon} size={18} color={active ? (color ?? C.accent) : (color ?? C.text)} />
      )}
    </FocusPressable>
  );
}

function btnPalette(C: Palette, variant: BtnVariant): { bg: string; fg: string; border: string } {
  switch (variant) {
    case 'primary':
      return { bg: C.accent, fg: C.accentInk, border: C.accent };
    case 'secondary':
      return { bg: C.surfaceHi, fg: C.text, border: C.borderHi };
    case 'ghost':
      return { bg: 'transparent', fg: C.text, border: C.border };
    case 'danger':
      return { bg: tint(C.danger, 0.13), fg: C.danger, border: tint(C.danger, 0.42) };
    case 'quiet':
      return { bg: 'transparent', fg: C.muted, border: 'transparent' };
  }
}

export function Panel({
  children,
  style,
  tone,
  elevated,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: string;
  elevated?: boolean;
}) {
  const C = usePalette();
  return (
    <View
      style={[
        {
          backgroundColor: elevated ? C.surfaceElevated : C.surface,
          borderRadius: R.lg,
          borderWidth: 1,
          borderColor: tone ? tint(tone, 0.35) : C.border,
          padding: S.lg,
        },
        cardShadow(C, !!elevated),
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Pill({
  label,
  color,
  solid,
  icon,
}: {
  label: string;
  color?: string;
  solid?: boolean;
  icon?: IconName;
}) {
  const C = usePalette();
  const T = useTypography();
  const col = color ?? C.muted;
  const fg = solid ? C.accentInk : col;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: S.sm + 1,
        paddingVertical: 3,
        borderRadius: R.pill,
        backgroundColor: solid ? col : tint(col, C.mode === 'light' ? 0.12 : 0.16),
        borderWidth: solid ? 0 : 1,
        borderColor: tint(col, C.mode === 'light' ? 0.3 : 0.38),
        alignSelf: 'flex-start',
      }}
    >
      {icon ? <Ionicons name={icon} size={11} color={fg} /> : null}
      <Text style={[T.micro, { color: fg, fontWeight: '700', fontSize: 12 }]}>{label}</Text>
    </View>
  );
}

export function Bar({ value, color, height = 6 }: { value: number; color?: string; height?: number }) {
  const C = usePalette();
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View style={{ height, backgroundColor: C.surfaceHi, borderRadius: height, overflow: 'hidden' }}>
      <View style={{ width: `${pct * 100}%`, height, backgroundColor: color ?? C.accent, borderRadius: height }} />
    </View>
  );
}

/** List row. `action` sits beside the pressable area, never inside it, so both stay reachable. */
export function Row({
  onPress,
  children,
  action,
  accessibilityLabel,
  accessibilityHint,
  indent = 0,
  style,
  testID,
}: {
  onPress?: () => void;
  children: React.ReactNode;
  action?: React.ReactNode;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  indent?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const C = usePalette();
  const { onFocus, onBlur, ring } = useFocusRing();
  const [pressed, setPressed] = useState(false);
  const inner: ViewStyle = {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: S.md,
    paddingVertical: S.md,
    paddingLeft: S.md + indent,
    paddingRight: action ? S.sm : S.md,
    minHeight: MIN_TOUCH + 6,
  };
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          borderRadius: R.md,
          backgroundColor: pressed ? C.surfaceHi : C.surface,
          borderWidth: 1,
          borderColor: C.border,
        },
        ring,
        style,
      ]}
    >
      {onPress ? (
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityHint={accessibilityHint}
          focusable
          onPress={onPress}
          onFocus={onFocus}
          onBlur={onBlur}
          onPressIn={() => setPressed(true)}
          onPressOut={() => setPressed(false)}
          style={inner}
        >
          {children}
        </Pressable>
      ) : (
        <View style={inner}>{children}</View>
      )}
      {action ? <View style={{ paddingRight: S.sm }}>{action}</View> : null}
    </View>
  );
}

export function Chevron({ color, open }: { color?: string; open?: boolean }) {
  const C = usePalette();
  return (
    <Ionicons
      name={open ? 'chevron-down' : 'chevron-forward'}
      size={16}
      color={color ?? C.faint}
    />
  );
}

export function SectionHead({
  title,
  right,
  style,
}: {
  title: string;
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const C = usePalette();
  const T = useTypography();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.md }, style]}>
      <Text accessibilityRole="header" style={[T.h2, { color: C.heading }]}>{title}</Text>
      {right}
    </View>
  );
}

export function Empty({
  title,
  body,
  action,
  tone,
  icon = 'albums-outline',
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
  tone?: string;
  icon?: IconName;
}) {
  const C = usePalette();
  const T = useTypography();
  const col = tone ?? C.accent;
  return (
    <Panel style={{ alignItems: 'flex-start', gap: S.sm, borderStyle: 'dashed', borderColor: tint(col, 0.45) }}>
      <View
        style={{
          width: 38,
          height: 38,
          borderRadius: R.sm,
          backgroundColor: tint(col, 0.14),
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 2,
        }}
      >
        <Ionicons name={icon} size={20} color={col} />
      </View>
      <Text style={T.h2}>{title}</Text>
      <Text style={T.small}>{body}</Text>
      {action ? <View style={{ marginTop: S.sm, alignSelf: 'stretch' }}>{action}</View> : null}
    </Panel>
  );
}

export function Notice({
  tone = 'info',
  text,
  action,
}: {
  tone?: 'info' | 'error' | 'success';
  text: string;
  action?: React.ReactNode;
}) {
  const C = usePalette();
  const T = useTypography();
  const color = tone === 'error' ? C.danger : tone === 'success' ? C.good : C.accent;
  const icon: IconName =
    tone === 'error'
      ? 'alert-circle-outline'
      : tone === 'success'
        ? 'checkmark-circle-outline'
        : 'information-circle-outline';
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: S.sm,
        padding: S.md,
        borderRadius: R.md,
        backgroundColor: tint(color, C.mode === 'light' ? 0.1 : 0.12),
        borderWidth: 1,
        borderColor: tint(color, 0.38),
      }}
    >
      <Ionicons name={icon} size={18} color={color} />
      <Text style={[T.small, { color: C.mode === 'light' ? color : C.text, flex: 1, fontWeight: '600' }]}>
        {text}
      </Text>
      {action}
    </View>
  );
}

export function Field({
  label,
  hint,
  error,
  style,
  inputStyle,
  ...props
}: TextInputProps & {
  label: string;
  hint?: string;
  error?: string;
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
}) {
  const C = usePalette();
  const T = useTypography();
  const { onFocus, onBlur, ring } = useFocusRing();
  return (
    <View style={[{ gap: S.xs }, style]}>
      <Text style={[T.micro, { color: C.muted, fontWeight: '700' }]}>
        {label}
      </Text>
      <TextInput
        {...props}
        accessibilityLabel={label}
        onFocus={(e) => {
          onFocus();
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          onBlur();
          props.onBlur?.(e);
        }}
        placeholderTextColor={C.faint}
        style={[
          {
            minHeight: MIN_TOUCH,
            backgroundColor: C.surface,
            borderRadius: R.md,
            borderWidth: 1,
            borderColor: error ? C.danger : C.border,
            paddingHorizontal: S.md,
            paddingVertical: S.md,
            color: C.text,
            fontSize: 15,
            lineHeight: 22,
            textAlignVertical: 'top',
          },
          ring,
          inputStyle,
        ]}
      />
      {error ? (
        <Text style={[T.micro, { color: C.danger }]}>{error}</Text>
      ) : hint ? (
        <Text style={[T.micro, { color: C.faint }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function StatBlock({ value, label, color }: { value: string; label: string; color?: string }) {
  const C = usePalette();
  const T = useTypography();
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={[T.h1, { color: color ?? C.heading, fontSize: 24 }]}>{value}</Text>
      <Text style={[T.micro, { color: C.muted }]}>{label}</Text>
    </View>
  );
}

export function Loading({ label = 'Loading deck…' }: { label?: string }) {
  const C = usePalette();
  const T = useTypography();
  const reduced = useReducedMotion();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} style={{ gap: S.md, paddingVertical: S.xl }}>
      {[0.9, 0.65, 0.45].map((w, i) => (
        <View
          key={i}
          style={{
            height: i === 0 ? 34 : 14,
            width: `${w * 100}%`,
            borderRadius: R.sm,
            backgroundColor: C.surfaceHi,
            opacity: reduced ? 0.7 : 0.55 + i * 0.12,
          }}
        />
      ))}
      <Text style={T.small}>{label}</Text>
    </View>
  );
}

export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** One choice from a short list, as wrapping chips. */
export function Choices<V extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ value: V; label: string; count?: number; color?: string }>;
  value: V;
  onChange: (v: V) => void;
}) {
  const C = usePalette();
  const T = useTypography();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
      {options.map((o) => {
        const active = o.value === value;
        const empty = o.count === 0;
        const col = o.color ?? C.accent;
        return (
          <FocusPressable
            key={String(o.value)}
            accessibilityLabel={o.count === undefined ? o.label : `${o.label}, ${o.count} cards`}
            accessibilityState={{ selected: active, disabled: empty }}
            disabled={empty}
            onPress={() => onChange(o.value)}
            style={{
              minHeight: 40,
              paddingHorizontal: S.md,
              borderRadius: R.sm,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              borderWidth: 1,
              backgroundColor: active ? tint(col, C.mode === 'light' ? 0.12 : 0.2) : C.surface,
              borderColor: active ? col : C.border,
            }}
          >
            <Text
              style={[T.small, { color: active ? col : empty ? C.faint : C.text, fontWeight: active ? '700' : '500' }]}
            >
              {o.label}
            </Text>
            {o.count === undefined ? null : (
              <Text style={[T.micro, { color: active ? col : C.faint, fontVariant: ['tabular-nums'] }]}>
                {o.count.toLocaleString()}
              </Text>
            )}
          </FocusPressable>
        );
      })}
    </View>
  );
}

/** Setting with an on/off switch; the whole row is the target. */
export function Toggle({
  label,
  hint,
  value,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const C = usePalette();
  const T = useTypography();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: MIN_TOUCH, opacity: disabled ? 0.55 : 1 }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[T.body, { fontWeight: '600' }]}>{label}</Text>
        {hint ? <Text style={T.small}>{hint}</Text> : null}
      </View>
      <View
        style={{
          width: 46,
          height: 28,
          borderRadius: 14,
          padding: 3,
          backgroundColor: value ? C.accent : C.borderHi,
          alignItems: value ? 'flex-end' : 'flex-start',
        }}
      >
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: value ? C.accentInk : C.surface }} />
      </View>
    </Pressable>
  );
}

/** Back button on the left, screen actions on the right. */
export function TopBar({ label = 'Back', onBack, right }: { label?: string; onBack: () => void; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: S.sm }}>
      <Btn
        label={label}
        icon="chevron-back"
        variant="quiet"
        small
        onPress={onBack}
        style={{ paddingHorizontal: 0, flexShrink: 1 }}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}>{right}</View>
    </View>
  );
}
