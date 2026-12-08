import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Divider, EmptyState, Icon, Loading } from '@/components/ui';
import { api, assetUrl } from '@/lib/api';
import * as haptics from '@/lib/haptics';
import { goPathForShop, openShop } from '@/lib/outbound';
import { useSession } from '@/lib/session';
import { colors, font, formatPoint, formatWon, space } from '@/lib/theme';
import type { Shop } from '@/lib/types';

const SHOPS_CACHE_KEY = 'sl_shops_cache_v1';

// 웹 shops-data.js 의 CATEGORIES 와 같은 키·이름.
const CATEGORIES: { key: string; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'mall', label: '종합쇼핑몰' },
  { key: 'travel', label: '여행' },
  { key: 'fashion', label: '패션' },
  { key: 'beauty', label: '뷰티' },
  { key: 'food', label: '식품/건강' },
  { key: 'digital', label: 'IT/가전' },
  { key: 'books', label: '도서/문화' },
  { key: 'global', label: '해외직구' },
  { key: 'kids', label: '유아/아동' },
  { key: 'etc', label: '기타' },
];

function fetchShops(): Promise<Shop[]> {
  return api<{ shops: Shop[] }>('/api/shops').then((res) => res.shops);
}

export default function HomeScreen() {
  const { user, token, refreshUser } = useSession();
  const [shops, setShops] = useState<Shop[] | null>(null);
  const [category, setCategory] = useState('all');
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);

  const applyShops = useCallback((list: Shop[]) => {
    setShops(list);
    setFailed(false);
    void AsyncStorage.setItem(SHOPS_CACHE_KEY, JSON.stringify(list)).catch(() => {});
  }, []);

  const loadShops = useCallback(
    () => fetchShops().then(applyShops, () => setFailed(true)),
    [applyShops],
  );

  // 캐시로 즉시 그리고 네트워크로 갱신(SWR).
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(SHOPS_CACHE_KEY)
      .then((raw) => {
        const cached = raw ? JSON.parse(raw) : null;
        if (alive && Array.isArray(cached)) setShops((current) => current ?? cached);
      })
      .catch(() => {});
    fetchShops().then(
      (list) => { if (alive) applyShops(list); },
      () => { if (alive) setFailed(true); },
    );
    return () => { alive = false; };
  }, [applyShops]);

  // 몰에서 돌아오면 잔액을 다시 본다.
  useFocusEffect(useCallback(() => { void refreshUser().catch(() => {}); }, [refreshUser]));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadShops(), refreshUser().catch(() => {})]);
    setRefreshing(false);
  }, [loadShops, refreshUser]);

  const visible = useMemo(
    () => (shops || []).filter((s) => category === 'all' || s.category === category),
    [shops, category],
  );
  const usedCategories = useMemo(() => {
    const keys = new Set((shops || []).map((s) => s.category));
    return CATEGORIES.filter((c) => c.key === 'all' || keys.has(c.key));
  }, [shops]);

  const onShopPress = useCallback(async (shop: Shop) => {
    if (!token) {
      router.push('/login');
      return;
    }
    if (opening) return;
    void haptics.tap();
    setOpening(shop.slug);
    const { result, message } = await openShop(goPathForShop(shop));
    setOpening(null);
    if (result === 'login_required') router.push('/login');
    else if (result === 'blocked') Alert.alert('이용할 수 없어요', message || '고객센터로 문의해 주세요.');
    else if (result === 'failed') Alert.alert('쇼핑몰을 열지 못했어요', message || '잠시 후 다시 시도해 주세요.');
  }, [token, opening]);

  const openDetail = useCallback((shop: Shop) => {
    router.push({ pathname: '/web', params: { path: `/${shop.slug}` } });
  }, []);

  const header = (
    <View>
      <View style={styles.topBar}>
        <Text style={styles.brand}>쇼핑로그</Text>
        <Pressable
          hitSlop={12}
          onPress={() => (token ? router.push('/notifications') : router.push('/login'))}
          accessibilityLabel="알림"
        >
          <Icon name={{ ios: 'bell', android: 'notifications' }} color={colors.text} />
        </Pressable>
      </View>

      {token ? (
        <Pressable style={styles.balance} onPress={() => router.navigate('/history')}>
          <Text style={styles.balanceLabel}>{user?.name ? `${user.name}님의 캐시` : '내 캐시'}</Text>
          <Text style={styles.balanceValue}>{formatWon(user?.points)}</Text>
          {user?.coupang_points ? (
            <Text style={styles.balanceSub}>쿠팡 포인트 {formatPoint(user.coupang_points)}</Text>
          ) : null}
        </Pressable>
      ) : (
        <Pressable style={styles.balance} onPress={() => router.push('/login')}>
          <Text style={styles.balanceLabel}>지금 로그인하면</Text>
          <Text style={styles.balanceValue}>쇼핑할 때마다 캐시 적립</Text>
          <Text style={[styles.balanceSub, { color: colors.primary }]}>로그인하고 시작하기</Text>
        </Pressable>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {usedCategories.map((c) => (
          <Pressable
            key={c.key}
            onPress={() => setCategory(c.key)}
            style={[styles.chip, category === c.key && styles.chipOn]}
          >
            <Text style={[styles.chipLabel, category === c.key && styles.chipLabelOn]}>{c.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Text style={styles.listHint}>누르면 바로 쇼핑몰로 이동해요 · 길게 누르면 적립 안내</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={visible}
        keyExtractor={(s) => s.slug}
        ListHeaderComponent={header}
        ItemSeparatorComponent={() => <Divider inset={76} />}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        ListEmptyComponent={
          shops === null && !failed ? <Loading /> : (
            <EmptyState
              title={failed ? '쇼핑몰 목록을 불러오지 못했어요' : '이 카테고리에는 아직 쇼핑몰이 없어요'}
              message={failed ? '아래로 당겨서 다시 시도해 주세요.' : undefined}
            />
          )
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => onShopPress(item)}
            onLongPress={() => openDetail(item)}
            style={({ pressed }) => [styles.shopRow, pressed && { backgroundColor: colors.bgGray }]}
          >
            <Image
              source={assetUrl(item.images?.icon || item.logoImg)}
              style={styles.logo}
              contentFit="contain"
              transition={0}
              cachePolicy="memory-disk"
            />
            <View style={styles.shopBody}>
              <Text style={styles.shopName} numberOfLines={1}>{item.name}</Text>
              {item.note ? <Text style={styles.shopNote} numberOfLines={1}>{item.note}</Text> : null}
            </View>
            <View style={styles.rewardBox}>
              <Text style={styles.reward}>{opening === item.slug ? '이동 중' : item.reward || ''}</Text>
              <Text style={styles.rewardUnit}>{item.currency === 'point' ? '포인트' : '캐시'}</Text>
            </View>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: space.xl, height: 56,
  },
  brand: { fontSize: font.title, fontWeight: '800', color: colors.primary },
  balance: { paddingHorizontal: space.xl, paddingTop: space.sm, paddingBottom: space.xl, gap: 4 },
  balanceLabel: { fontSize: 16, color: colors.textSub },
  balanceValue: { fontSize: font.hero, fontWeight: '700', color: colors.text },
  balanceSub: { fontSize: 16, color: colors.textSub, fontWeight: '500' },
  chips: { paddingHorizontal: space.xl, gap: space.sm, paddingBottom: space.md },
  chip: { height: 36, paddingHorizontal: space.lg, borderRadius: 20, backgroundColor: colors.bgGray, justifyContent: 'center' },
  chipOn: { backgroundColor: colors.text },
  chipLabel: { fontSize: 16, color: colors.textSub, fontWeight: '600' },
  chipLabelOn: { color: '#FFFFFF' },
  listHint: { fontSize: 12, color: colors.textMuted, paddingHorizontal: space.xl, paddingBottom: space.sm },
  shopRow: {
    flexDirection: 'row', alignItems: 'center', gap: space.lg,
    paddingHorizontal: space.xl, paddingVertical: space.md, minHeight: 72,
  },
  logo: { width: 40, height: 40, borderRadius: 8, backgroundColor: colors.bgGray },
  shopBody: { flex: 1, gap: 4 },
  shopName: { fontSize: font.body, fontWeight: '600', color: colors.text },
  shopNote: { fontSize: 12, color: colors.textMuted },
  rewardBox: { alignItems: 'flex-end', gap: 0 },
  reward: { fontSize: 16, fontWeight: '700', color: colors.primary },
  rewardUnit: { fontSize: 12, color: colors.textMuted },
});
