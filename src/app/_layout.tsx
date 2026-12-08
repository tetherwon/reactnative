import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AppLockGate from '@/components/AppLockGate';
import { openExternalUrl, resolveNavigationTarget } from '@/lib/externalLinks';
import { SessionProvider } from '@/lib/session';
import { colors } from '@/lib/theme';
import { ensureTrackingPermission } from '@/lib/tracking';

/** 푸시 알림을 누르면 페이로드의 url 을 웹뷰 화면으로 연다(검증 후). */
function useNotificationNavigation() {
  const lastResponse = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!lastResponse) return;
    const id = lastResponse.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    const raw = lastResponse.notification.request.content.data?.url;
    if (typeof raw !== 'string' || !raw) return;
    const url = resolveNavigationTarget(raw);
    if (!url) {
      if (/^https?:/i.test(raw)) void openExternalUrl(raw);
      return;
    }
    const path = url.replace(/^https:\/\/shoppinglog\.store/, '') || '/';
    if (path === '/' || path === '') router.navigate('/');
    else router.push({ pathname: '/web', params: { path } });
  }, [lastResponse]);
}

function RootNavigator() {
  useNotificationNavigation();
  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={{ presentation: 'modal', headerShown: false }} />
      <Stack.Screen name="notifications" options={{ title: '알림' }} />
      <Stack.Screen name="web" options={{ title: '' }} />
    </Stack>
  );
}

export default function RootLayout() {
  // ATT runs before the other queued system prompts; interrupted attempts retry on resume.
  useEffect(() => {
    void ensureTrackingPermission();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void ensureTrackingPermission();
    });
    return () => sub.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <AppLockGate>
        <SessionProvider>
          <RootNavigator />
        </SessionProvider>
      </AppLockGate>
    </SafeAreaProvider>
  );
}
