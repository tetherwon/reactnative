import { Tabs } from 'expo-router/js-tabs';
import { Icon } from '@/components/ui';
import { colors } from '@/lib/theme';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        tabBarStyle: { borderTopColor: colors.border, backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: '홈',
          tabBarIcon: ({ color }) => <Icon name={{ ios: 'house.fill', android: 'home' }} color={color} />,
        }}
      />
      <Tabs.Screen
        name="benefit"
        options={{
          title: '혜택',
          tabBarIcon: ({ color }) => <Icon name={{ ios: 'gift.fill', android: 'redeem' }} color={color} />,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: '적립내역',
          tabBarIcon: ({ color }) => <Icon name={{ ios: 'list.bullet.rectangle.fill', android: 'receipt_long' }} color={color} />,
        }}
      />
      <Tabs.Screen
        name="my"
        options={{
          title: '마이',
          tabBarIcon: ({ color }) => <Icon name={{ ios: 'person.fill', android: 'person' }} color={color} />,
        }}
      />
    </Tabs>
  );
}
