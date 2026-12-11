import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';

import AppLockGate from '@/components/AppLockGate';
import { APP_ORIGIN, openExternalUrl, resolveNavigationTarget } from '@/lib/externalLinks';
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
    // 자사 주소만 웹 화면으로 연다. 신뢰 도메인이라도 남의 주소(결제·카카오 등)는
    // /web 이 경로만 받으므로 홈으로 떨어진다 — 외부로 연다.
    if (!url.startsWith(`${APP_ORIGIN}/`) && url !== APP_ORIGIN) {
      void openExternalUrl(url);
      return;
    }
    const path = url.slice(APP_ORIGIN.length) || '/';
    if (path === '/') router.navigate('/');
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
      {/* 로그인은 iOS·안드로이드 모두 '아래에서 올라오는' 바텀시트로 띄운다.
          presentation: 'modal' 은 안드로이드에서 그냥 전체화면 푸시라 시트가 안 됐다. */}
      <Stack.Screen
        name="login"
        options={{
          presentation: 'formSheet',
          headerShown: false,
          sheetAllowedDetents: [0.92],
          sheetGrabberVisible: true,
          sheetCornerRadius: 20,
          contentStyle: { backgroundColor: colors.bg },
        }}
      />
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
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <StatusBar style="dark" />
      <AppLockGate>
        <SessionProvider>
          <RootNavigator />
        </SessionProvider>
      </AppLockGate>
    </SafeAreaProvider>
  );
}
