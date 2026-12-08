import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Divider, Icon, LargeTitle, ListRow, SectionHeader } from '@/components/ui';
import { colors } from '@/lib/theme';

type IconName = ComponentProps<typeof Icon>['name'];
type Entry = { title: string; subtitle: string; path: string; icon: IconName; color: string };

// 1차: 아래 화면은 웹(shoppinglog.store)을 앱 안 웹뷰로 연다.
// 네이티브로 옮기면 path 대신 네이티브 라우트로 바꾸면 된다.
const SECTIONS: { title: string; items: Entry[] }[] = [
  {
    title: '매일 적립',
    items: [
      { title: '충전소', subtitle: '광고 보고 캐시 받기', path: '/charge', icon: { ios: 'bolt.fill', android: 'bolt' }, color: '#F59E0B' },
      { title: '룰렛', subtitle: '하루 한 번 돌리고 캐시 받기', path: '/roulette', icon: { ios: 'circle.dotted', android: 'casino' }, color: '#8B5CF6' },
      { title: '포인트 뽑기', subtitle: '쿠팡 포인트로 상품 뽑기', path: '/point-draw', icon: { ios: 'shippingbox.fill', android: 'redeem' }, color: '#EC4899' },
      { title: '행운의 곰', subtitle: '미니게임하고 보상 받기', path: '/lucky-bear', icon: { ios: 'pawprint.fill', android: 'pets' }, color: '#A16207' },
      { title: '코스피 예측', subtitle: '오를까 내릴까 맞히기', path: '/kospi', icon: { ios: 'chart.line.uptrend.xyaxis', android: 'trending_up' }, color: '#EF4444' },
      { title: '토너먼트', subtitle: '다른 유저와 대결', path: '/tournament', icon: { ios: 'trophy.fill', android: 'emoji_events' }, color: '#F97316' },
    ],
  },
  {
    title: '캐시 쓰기',
    items: [
      { title: '상점', subtitle: '모은 캐시로 기프티콘 교환', path: '/store', icon: { ios: 'bag.fill', android: 'shopping_bag' }, color: colors.primary },
      { title: '내 구매내역', subtitle: '교환한 기프티콘 보기', path: '/my-purchases', icon: { ios: 'ticket.fill', android: 'confirmation_number' }, color: '#10B981' },
    ],
  },
  {
    title: '더 아끼기',
    items: [
      { title: '가격로그', subtitle: '찜한 상품 최저가 추적', path: '/price-log', icon: { ios: 'chart.xyaxis.line', android: 'monitoring' }, color: '#0EA5E9' },
      { title: '할인로그', subtitle: '지금 쓸 수 있는 할인 모음', path: '/discount-log', icon: { ios: 'tag.fill', android: 'sell' }, color: '#E11D48' },
      { title: '할인 쿠폰', subtitle: '제휴몰 쿠폰 모음', path: '/coupons', icon: { ios: 'scissors', android: 'content_cut' }, color: '#6366F1' },
      { title: '친구 초대', subtitle: '초대하면 둘 다 캐시 적립', path: '/invite', icon: { ios: 'person.2.fill', android: 'group_add' }, color: '#14B8A6' },
    ],
  },
];

export default function BenefitScreen() {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView>
        <LargeTitle>혜택</LargeTitle>
        {SECTIONS.map((section) => (
          <View key={section.title}>
            <SectionHeader>{section.title}</SectionHeader>
            {section.items.map((item, i) => (
              <View key={item.path}>
                {i > 0 ? <Divider inset={72} /> : null}
                <ListRow
                  title={item.title}
                  subtitle={item.subtitle}
                  left={(
                    <View style={[styles.iconBox, { backgroundColor: item.color }]}>
                      <Icon name={item.icon} size={20} color="#FFFFFF" />
                    </View>
                  )}
                  onPress={() => router.push({ pathname: '/web', params: { path: item.path } })}
                />
              </View>
            ))}
          </View>
        ))}
        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  iconBox: { width: 36, height: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
});
