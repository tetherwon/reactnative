import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Divider, LargeTitle, ListRow, PrimaryButton, SectionHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { colors, formatPoint, formatWon, space } from '@/lib/theme';

const PROVIDER_LABEL: Record<string, string> = {
  kakao: '카카오', apple: 'Apple', google: 'Google', email: '이메일', naver: '네이버',
};

function openWeb(path: string) {
  router.push({ pathname: '/web', params: { path } });
}

export default function MyScreen() {
  const { user, token, signOut, refreshUser } = useSession();
  const [unread, setUnread] = useState(0);

  useFocusEffect(useCallback(() => {
    if (!token) return;
    void refreshUser().catch(() => {});
    api<{ unread_count: number }>('/api/notifications')
      .then((r) => setUnread(r.unread_count || 0))
      .catch(() => {});
  }, [token, refreshUser]));

  const onSignOut = useCallback(() => {
    Alert.alert('로그아웃할까요?', undefined, [
      { text: '취소', style: 'cancel' },
      { text: '로그아웃', style: 'destructive', onPress: () => { void signOut(); } },
    ]);
  }, [signOut]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView>
        <LargeTitle>마이</LargeTitle>

        {token ? (
          <View style={styles.profile}>
            <Text style={styles.name}>{user?.name || '쇼핑로거'}님</Text>
            <Text style={styles.email}>
              {[user?.provider ? PROVIDER_LABEL[user.provider] || user.provider : null, user?.email]
                .filter(Boolean).join(' · ')}
            </Text>
            <View style={styles.balances}>
              <Balance label="캐시" value={formatWon(user?.points)} />
              <Balance label="쿠팡 포인트" value={formatPoint(user?.coupang_points)} />
              <Balance label="티켓" value={`${user?.ticket_count || 0}장`} />
            </View>
          </View>
        ) : (
          <View style={styles.profile}>
            <Text style={styles.name}>로그인이 필요해요</Text>
            <Text style={styles.email}>로그인하고 쇼핑 적립을 시작하세요.</Text>
            <View style={{ marginTop: space.lg }}>
              <PrimaryButton label="로그인하기" onPress={() => router.push('/login')} />
            </View>
          </View>
        )}

        {token ? (
          <>
            <SectionHeader>내 활동</SectionHeader>
            <ListRow
              title="알림"
              right={unread > 0 ? <View style={styles.badge}><Text style={styles.badgeText}>{unread}</Text></View> : undefined}
              onPress={() => router.push('/notifications')}
            />
            <Divider inset={space.xl} />
            <ListRow title="적립 누락 문의" subtitle="쇼핑했는데 적립이 안 됐다면" onPress={() => openWeb('/missing-rewards')} />
            <Divider inset={space.xl} />
            <ListRow title="친구 초대" onPress={() => openWeb('/invite')} />
            <Divider inset={space.xl} />
            <ListRow title="내 정보 · 알림 설정" onPress={() => openWeb('/profile')} />
          </>
        ) : null}

        <SectionHeader>고객지원</SectionHeader>
        <ListRow title="공지사항" onPress={() => openWeb('/notices')} />
        <Divider inset={space.xl} />
        <ListRow title="고객센터" onPress={() => openWeb('/cs')} />
        <Divider inset={space.xl} />
        <ListRow title="서비스 소개" onPress={() => openWeb('/service-intro')} />
        <Divider inset={space.xl} />
        <ListRow title="이용약관" onPress={() => openWeb('/terms')} />
        <Divider inset={space.xl} />
        <ListRow title="개인정보처리방침" onPress={() => openWeb('/privacy')} />

        {token ? (
          <>
            <SectionHeader>계정</SectionHeader>
            <ListRow title="로그아웃" chevron={false} onPress={onSignOut} />
            <Divider inset={space.xl} />
            <ListRow title="회원 탈퇴" danger onPress={() => openWeb('/account-deletion')} />
          </>
        ) : null}

        <Text style={styles.version}>쇼핑로그 {Constants.expoConfig?.version || ''}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Balance({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.balanceItem}>
      <Text style={styles.balanceLabel}>{label}</Text>
      <Text style={styles.balanceValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  profile: { paddingHorizontal: space.xl, paddingTop: space.sm, paddingBottom: space.md },
  name: { fontSize: 20, fontWeight: '700', color: colors.text },
  email: { fontSize: 12, color: colors.textMuted, marginTop: 4 },
  balances: {
    flexDirection: 'row', marginTop: space.xl, paddingVertical: space.lg,
    borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  balanceItem: { flex: 1, gap: 4 },
  balanceLabel: { fontSize: 12, color: colors.textMuted },
  balanceValue: { fontSize: 16, fontWeight: '700', color: colors.text },
  badge: {
    minWidth: 20, height: 20, borderRadius: 12, backgroundColor: colors.danger,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
  },
  badgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  version: { textAlign: 'center', color: colors.textMuted, fontSize: 12, paddingVertical: 32 },
});
