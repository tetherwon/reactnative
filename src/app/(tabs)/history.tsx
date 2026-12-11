import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Divider, EmptyState, LargeTitle, Loading, PrimaryButton } from '@/components/ui';
import { api, assetUrl, errorMessage } from '@/lib/api';
import { useSession } from '@/lib/session';
import { colors, formatDate, formatPoint, formatWon, space } from '@/lib/theme';
import type { CashbackItem, CoupangHistory, Overview, PointEvent } from '@/lib/types';

type Segment = 'shopping' | 'cash' | 'coupang';
const SEGMENTS: { key: Segment; label: string }[] = [
  { key: 'shopping', label: '쇼핑 적립' },
  { key: 'cash', label: '캐시 내역' },
  { key: 'coupang', label: '쿠팡 포인트' },
];

const STATUS_LABEL: Record<string, { text: string; color: string }> = {
  pending: { text: '적립 예정', color: colors.primary },
  confirmed: { text: '적립 완료', color: colors.success },
  cancelled: { text: '취소', color: colors.textMuted },
};

export default function HistoryScreen() {
  const { token } = useSession();
  const [segment, setSegment] = useState<Segment>('shopping');
  // 데이터마다 '누구 토큰으로 받았는지'를 같이 둔다. 계정이 바뀌면(로그아웃·다른 계정)
  // 새 응답이 오기 전까지 이전 사람 숫자를 보여주지 않는다.
  const [data, setData] = useState<{ owner: string; overview: Overview; coupang: CoupangHistory | null } | null>(null);
  const overview = data && data.owner === token ? data.overview : null;
  const coupang = data && data.owner === token ? data.coupang : null;
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const [ov, cp] = await Promise.all([
        api<Overview>('/api/me/overview'),
        api<CoupangHistory>('/api/coupang-points/history').catch(() => null),
      ]);
      setData({ owner: token, overview: ov, coupang: cp });
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [token]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  if (!token) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <LargeTitle>적립내역</LargeTitle>
        <EmptyState
          title="로그인하면 적립 내역을 볼 수 있어요"
          action={<PrimaryButton label="로그인하기" onPress={() => router.push('/login')} />}
        />
      </SafeAreaView>
    );
  }

  const summary = segment === 'coupang'
    ? [
        { label: '보유 포인트', value: formatPoint(coupang?.balance) },
        { label: '적립 예정', value: formatPoint(coupang?.pending) },
      ]
    : [
        { label: '보유 캐시', value: formatWon(overview?.user.points) },
        { label: '적립 예정', value: formatWon(overview?.cashback.total_pending) },
      ];

  const header = (
    <View>
      <LargeTitle>적립내역</LargeTitle>
      <View style={styles.summary}>
        {summary.map((s) => (
          <View key={s.label} style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>{s.label}</Text>
            <Text style={styles.summaryValue}>{s.value}</Text>
          </View>
        ))}
      </View>
      <View style={styles.segment}>
        {SEGMENTS.map((s) => (
          <Pressable
            key={s.key}
            onPress={() => setSegment(s.key)}
            style={[styles.segmentItem, segment === s.key && styles.segmentOn]}
          >
            <Text style={[styles.segmentLabel, segment === s.key && styles.segmentLabelOn]}>{s.label}</Text>
          </Pressable>
        ))}
      </View>
      {segment === 'shopping' ? (
        <Text style={styles.hint}>
          구매 후 보통 1~2일 안에 “적립 예정”으로 잡히고, 구매 확정 후 캐시로 지급돼요.
          {' '}
          <Text style={styles.hintLink} onPress={() => router.push({ pathname: '/web', params: { path: '/missing-rewards' } })}>
            적립이 안 됐나요?
          </Text>
        </Text>
      ) : null}
    </View>
  );

  const loading = !overview && !error;
  let rows: { key: string; node: ReactNode }[] = [];
  if (segment === 'shopping') {
    rows = (overview?.cashback.items || []).map((item) => ({ key: `c-${item.trlog_id}`, node: <CashbackRow item={item} /> }));
  } else if (segment === 'cash') {
    rows = (overview?.points_history.events || []).map((e, i) => ({ key: `p-${i}-${e.created_at}`, node: <EventRow event={e} unit="won" /> }));
  } else {
    rows = (coupang?.events || []).map((e, i) => ({ key: `k-${i}-${e.created_at}`, node: <EventRow event={e} unit="point" /> }));
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
        renderItem={({ item }) => <>{item.node}</>}
        ItemSeparatorComponent={() => <Divider inset={space.xl} />}
        ListHeaderComponent={header}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        ListEmptyComponent={
          loading ? <Loading /> : error ? (
            <EmptyState title="내역을 불러오지 못했어요" message={error} />
          ) : (
            <EmptyState
              title="아직 내역이 없어요"
              message={segment === 'shopping' ? '홈에서 쇼핑몰을 눌러 쇼핑하면 여기에 쌓여요.' : undefined}
            />
          )
        }
      />
    </SafeAreaView>
  );
}

function CashbackRow({ item }: { item: CashbackItem }) {
  const status = STATUS_LABEL[item.status] || { text: item.status, color: colors.textMuted };
  return (
    <View style={styles.row}>
      <Image source={assetUrl(item.merchant_logo)} style={styles.logo} contentFit="contain" />
      <View style={styles.rowBody}>
        <Text style={styles.rowTitle} numberOfLines={1}>{item.merchant_name || '제휴 쇼핑몰'}</Text>
        <Text style={styles.rowSub} numberOfLines={1}>
          {formatDate(item.created_at)}
          {item.price ? ` · 결제 ${formatWon(item.price)}` : ''}
        </Text>
      </View>
      <View style={styles.rowRight}>
        <Text style={[styles.amount, item.status === 'cancelled' && styles.cancelled]}>+{formatWon(item.points_awarded)}</Text>
        <Text style={[styles.status, { color: status.color }]}>{status.text}</Text>
      </View>
    </View>
  );
}

function EventRow({ event, unit }: { event: PointEvent; unit: 'won' | 'point' }) {
  const plus = event.delta >= 0;
  const value = unit === 'won' ? formatWon(Math.abs(event.delta)) : formatPoint(Math.abs(event.delta));
  return (
    <View style={styles.row}>
      <View style={styles.rowBody}>
        <Text style={styles.rowTitle} numberOfLines={1}>{event.label}</Text>
        <Text style={styles.rowSub}>{formatDate(event.created_at)}</Text>
      </View>
      <Text style={[styles.amount, { color: plus ? colors.primary : colors.text }]}>
        {plus ? '+' : '-'}{value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  summary: { flexDirection: 'row', paddingHorizontal: space.xl, paddingVertical: space.md, gap: space.xxl },
  summaryItem: { gap: 4 },
  summaryLabel: { fontSize: 12, color: colors.textMuted },
  summaryValue: { fontSize: 20, fontWeight: '700', color: colors.text },
  segment: {
    flexDirection: 'row', marginHorizontal: space.xl, marginTop: space.md, padding: 4,
    backgroundColor: colors.bgGray, borderRadius: 8,
  },
  segmentItem: { flex: 1, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 4 },
  segmentOn: { backgroundColor: colors.bg },
  segmentLabel: { fontSize: 16, color: colors.textMuted, fontWeight: '600' },
  segmentLabelOn: { color: colors.text },
  hint: { fontSize: 12, color: colors.textMuted, lineHeight: 20, paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.sm },
  hintLink: { color: colors.primary, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingVertical: space.lg },
  logo: { width: 36, height: 36, borderRadius: 8, backgroundColor: colors.bgGray },
  rowBody: { flex: 1, gap: 4 },
  rowTitle: { fontSize: 16, fontWeight: '500', color: colors.text },
  rowSub: { fontSize: 12, color: colors.textMuted },
  rowRight: { alignItems: 'flex-end', gap: 4 },
  amount: { fontSize: 16, fontWeight: '700', color: colors.text },
  cancelled: { color: colors.textMuted, textDecorationLine: 'line-through' },
  status: { fontSize: 12, fontWeight: '600' },
});
