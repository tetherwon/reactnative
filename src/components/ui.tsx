import { SymbolView } from 'expo-symbols';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ColorValue } from 'react-native';
import { colors, font, space } from '@/lib/theme';

type SymbolName = ComponentProps<typeof SymbolView>['name'];

export function Icon({ name, size = 24, color = colors.textSub }: { name: SymbolName; size?: number; color?: ColorValue }) {
  return <SymbolView name={name} size={size} tintColor={color} fallback={<View style={{ width: size, height: size }} />} />;
}

/** 화면 상단 큰 제목 (iOS 기본 앱 스타일). */
export function LargeTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={styles.titleRow}>
      <Text style={styles.largeTitle}>{children}</Text>
      {right}
    </View>
  );
}

export function SectionHeader({ children }: { children: ReactNode }) {
  return <Text style={styles.sectionHeader}>{children}</Text>;
}

/** 카드 대신 쓰는 리스트 행. 구분선으로만 나눈다. */
export function ListRow({
  title, subtitle, right, left, onPress, danger, chevron = true,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  left?: ReactNode;
  onPress?: () => void;
  danger?: boolean;
  chevron?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      accessibilityRole={onPress ? 'button' : undefined}
    >
      {left ? <View style={styles.rowLeft}>{left}</View> : null}
      <View style={styles.rowBody}>
        <Text style={[styles.rowTitle, danger && { color: colors.danger }]} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {typeof right === 'string' ? <Text style={styles.rowRight}>{right}</Text> : right}
      {onPress && chevron ? (
        <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} size={16} color={colors.textMuted} />
      ) : null}
    </Pressable>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  return <View style={[styles.divider, { marginLeft: inset }]} />;
}

export function PrimaryButton({
  label, onPress, loading, disabled, tone = 'primary', left,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  tone?: 'primary' | 'kakao' | 'dark' | 'light';
  left?: ReactNode;
}) {
  const bg = { primary: colors.primary, kakao: colors.kakao, dark: '#000000', light: colors.bgGray }[tone];
  const fg = { primary: '#FFFFFF', kakao: '#191919', dark: '#FFFFFF', light: colors.text }[tone];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.8 : 1 },
      ]}
      accessibilityRole="button"
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <View style={styles.buttonInner}>
          {left}
          <Text style={[styles.buttonLabel, { color: fg }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function EmptyState({ title, message, action }: { title: string; message?: string; action?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>{title}</Text>
      {message ? <Text style={styles.emptyMessage}>{message}</Text> : null}
      {action ? <View style={{ marginTop: space.lg, alignSelf: 'stretch' }}>{action}</View> : null}
    </View>
  );
}

export function Loading() {
  return (
    <View style={styles.empty}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.sm,
  },
  largeTitle: { fontSize: font.hero, fontWeight: '700', color: colors.text },
  sectionHeader: {
    fontSize: 12, fontWeight: '600', color: colors.textMuted,
    paddingHorizontal: space.xl, paddingTop: space.xxl, paddingBottom: space.sm,
  },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: space.md,
    paddingHorizontal: space.xl, paddingVertical: space.md, minHeight: 56, backgroundColor: colors.bg,
  },
  rowPressed: { backgroundColor: colors.bgGray },
  rowLeft: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, gap: 4 },
  rowTitle: { fontSize: font.body, color: colors.text, fontWeight: '500' },
  rowSubtitle: { fontSize: 12, color: colors.textMuted, lineHeight: 16 },
  rowRight: { fontSize: 16, color: colors.text, fontWeight: '600' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  button: { height: 56, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.lg },
  buttonInner: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  buttonLabel: { fontSize: font.body, fontWeight: '700' },
  empty: { alignItems: 'center', justifyContent: 'center', paddingVertical: 64, paddingHorizontal: space.xxl },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: colors.text, textAlign: 'center' },
  emptyMessage: { fontSize: 12, color: colors.textMuted, marginTop: space.sm, textAlign: 'center', lineHeight: 20 },
});
