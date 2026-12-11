import { useNetInfo } from '@react-native-community/netinfo';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Platform, StyleSheet, View } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import type { ShouldStartLoadRequest, WebViewOpenWindowEvent, WebViewProgressEvent } from 'react-native-webview/lib/WebViewTypes';
import ConnectionErrorView from '@/components/ConnectionErrorView';
import { useNativeBridge } from '@/hooks/useNativeBridge';
import { APP_ORIGIN, isNativeOAuthStartUrl, isTrustedHost, isWebViewNavigable, openExternalUrl, resolveNavigationTarget } from '@/lib/externalLinks';
import * as haptics from '@/lib/haptics';
import { KAKAO_BRIDGE_INJECTED_JS } from '@/lib/kakaoBridge';
import { useSession } from '@/lib/session';
import { safeWebPath, sessionSyncScript } from '@/lib/webSession';
import { colors } from '@/lib/theme';

/**
 * 아직 네이티브로 옮기지 않은 웹 화면(충전소·룰렛·상점 등)을 띄우는 화면.
 *
 * /web?path=/charge 처럼 자사 경로만 받는다. 로그인은 네이티브 세션이 주인이고,
 * 웹에는 같은 JWT 를 localStorage 'sl_token' 으로 주입한다 — 웹의 shared-utils.js 가
 * 이 토큰으로 /api/auth/adopt-session 을 불러 쿠키 세션까지 세운다.
 * 웹 안에서 로그인 화면/소셜 로그인 시작으로 가면 네이티브 로그인 화면으로 돌린다.
 */

const FIRST_PAINT_PROGRESS = 0.75;
const LOAD_TIMEOUT_MS = 30_000;

function isLoginPage(url: string): boolean {
  try {
    const u = new URL(url);
    return u.origin === APP_ORIGIN && (u.pathname === '/login' || u.pathname === '/signup');
  } catch { return false; }
}

export default function WebScreen() {
  const { path: rawPath } = useLocalSearchParams<{ path?: string }>();
  const startUrl = useMemo(() => APP_ORIGIN + safeWebPath(rawPath), [rawPath]);
  const navigation = useNavigation();
  const { token } = useSession();

  const webViewRef = useRef<WebView>(null);
  const currentUrl = useRef(startUrl);
  const canGoBack = useRef(false);
  const isLoaded = useRef(false);
  const pendingUrl = useRef<string | null>(null);
  const [firstLoadDone, setFirstLoadDone] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [webViewKey, setWebViewKey] = useState(0);
  const lastLoadFailed = useRef(false);
  const loadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearLoadTimer = useCallback(() => {
    if (loadTimer.current !== null) clearTimeout(loadTimer.current);
    loadTimer.current = null;
  }, []);

  const failLoad = useCallback(() => {
    clearLoadTimer();
    lastLoadFailed.current = true;
    isLoaded.current = false;
    setFirstLoadDone(true);
    setLoadError(true);
  }, [clearLoadTimer]);

  const beginLoad = useCallback(() => {
    clearLoadTimer();
    isLoaded.current = false;
    lastLoadFailed.current = false;
    loadTimer.current = setTimeout(failLoad, LOAD_TIMEOUT_MS);
  }, [clearLoadTimer, failLoad]);

  // Also cover a cold start where the native WebView never emits onLoadStart.
  useEffect(() => {
    beginLoad();
    return clearLoadTimer;
  }, [beginLoad, clearLoadTimer]);

  const { isConnected } = useNetInfo();
  const isOffline = isConnected === false;

  // 앱이 코드로 웹뷰를 이동시키는 통로. 반드시 검증한다(javascript:/data: 차단).
  const goTo = useCallback((rawUrl: string) => {
    const url = resolveNavigationTarget(rawUrl);
    if (!url) {
      if (/^https?:/i.test(rawUrl)) void openExternalUrl(rawUrl);
      return;
    }
    if (isLoaded.current) {
      webViewRef.current?.injectJavaScript(`window.location.href = ${JSON.stringify(url)}; true;`);
    } else {
      pendingUrl.current = url;
    }
  }, []);

  // 세션이 바뀌면(웹뷰가 떠 있는 동안 로그인/로그아웃) 웹 쪽도 맞춘다.
  const sessionScript = useMemo(() => sessionSyncScript(token), [token]);
  useEffect(() => {
    if (isLoaded.current) webViewRef.current?.injectJavaScript(sessionScript + 'true;');
  }, [sessionScript]);

  const handleRetry = useCallback(() => {
    setLoadError(false);
    setFirstLoadDone(false);
    canGoBack.current = false;
    currentUrl.current = startUrl;
    beginLoad();
    // A dead Android renderer cannot be recovered by reloading its old instance.
    setWebViewKey((key) => key + 1);
  }, [beginLoad, startUrl]);

  // 안드로이드 뒤로가기: 웹 히스토리가 있으면 웹에서, 없으면 화면을 닫는다.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack.current) {
        webViewRef.current?.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, []);

  const onNavigationStateChange = useCallback((navState: WebViewNavigation) => {
    canGoBack.current = navState.canGoBack;
    if (navState.url) currentUrl.current = navState.url;
    if (navState.title && !/^https?:/i.test(navState.title)) {
      navigation.setOptions({ title: navState.title.replace(/\s*[|·-]\s*쇼핑로그.*$/, '') });
    }
  }, [navigation]);

  const { onMessage } = useNativeBridge(webViewRef, goTo, { handleNotificationResponses: false });

  const openNativeLogin = useCallback(() => {
    router.push('/login');
  }, []);

  const onOpenWindow = useCallback((event: WebViewOpenWindowEvent) => {
    const { targetUrl } = event.nativeEvent;
    if (isNativeOAuthStartUrl(targetUrl) || isLoginPage(targetUrl)) {
      openNativeLogin();
    } else if (isWebViewNavigable(targetUrl) && isTrustedHost(targetUrl)) {
      goTo(targetUrl);
    } else {
      void openExternalUrl(targetUrl);
    }
  }, [goTo, openNativeLogin]);

  // 신뢰 도메인(자사·결제·로그인)만 웹뷰가 처리하고, 외부 쇼핑몰 최상위 이동과
  // 앱 스킴(intent://, kakaotalk:// 등)은 외부로 넘긴다. 웹의 openOutbound 가
  // 제휴 클릭을 location.href 로 넘기는 계약의 수신부다.
  const onShouldStartLoadWithRequest = useCallback((request: ShouldStartLoadRequest) => {
    const isMainFrame = request.isTopFrame !== false;
    if (isMainFrame && (isNativeOAuthStartUrl(request.url) || isLoginPage(request.url))) {
      openNativeLogin();
      return false;
    }
    if (!isWebViewNavigable(request.url)) {
      void openExternalUrl(request.url);
      return false;
    }
    if (isMainFrame && /^https?:/i.test(request.url) && !isTrustedHost(request.url)) {
      void openExternalUrl(request.url);
      return false;
    }
    return true;
  }, [openNativeLogin]);

  const onLoadProgress = useCallback(({ nativeEvent }: WebViewProgressEvent) => {
    if (nativeEvent.progress >= FIRST_PAINT_PROGRESS) setFirstLoadDone(true);
  }, []);

  // onLoadEnd 는 실패 시에도 불린다. 실패한 로드에는 보관해둔 URL 을 주입하지 않는다.
  const onLoadEnd = useCallback(() => {
    clearLoadTimer();
    setFirstLoadDone(true);
    const failed = lastLoadFailed.current;
    isLoaded.current = !failed;
    if (failed) return;
    setLoadError(false);
    if (pendingUrl.current) {
      const url = pendingUrl.current;
      pendingUrl.current = null;
      webViewRef.current?.injectJavaScript(`window.location.href = ${JSON.stringify(url)}; true;`);
    }
  }, [clearLoadTimer]);

  // __SL_NATIVE_SHARE__: 이 빌드가 'share' 브리지를 처리한다는 표시(웹 invite 공유 버튼이 확인).
  const beforeContent = useMemo(
    () => 'window.__SL_NATIVE_SHARE__=true;' + sessionScript + KAKAO_BRIDGE_INJECTED_JS,
    [sessionScript],
  );

  return (
    <View style={styles.root}>
      <WebView
        key={webViewKey}
        ref={webViewRef}
        source={{ uri: startUrl }}
        style={styles.webview}
        onNavigationStateChange={onNavigationStateChange}
        onOpenWindow={onOpenWindow}
        onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
        onLoadStart={beginLoad}
        onLoadProgress={onLoadProgress}
        onLoadEnd={onLoadEnd}
        onMessage={onMessage}
        injectedJavaScriptBeforeContentLoaded={beforeContent}
        injectedJavaScript={KAKAO_BRIDGE_INJECTED_JS}
        onError={() => {
          failLoad();
          haptics.error();
        }}
        // react-native-webview emits onHttpError only for main-frame responses.
        onHttpError={failLoad}
        onContentProcessDidTerminate={failLoad}
        onRenderProcessGone={failLoad}
        domStorageEnabled
        javaScriptEnabled
        allowsInlineMediaPlayback
        allowsBackForwardNavigationGestures
        cacheEnabled
        cacheMode="LOAD_DEFAULT"
        overScrollMode="never"
      />
      {!firstLoadDone && !loadError && (
        <View style={[StyleSheet.absoluteFill, styles.loading]} pointerEvents="none">
          <ActivityIndicator color={colors.primary} />
        </View>
      )}
      {(loadError || isOffline) && (
        <View style={StyleSheet.absoluteFill}>
          <ConnectionErrorView
            title={isOffline ? '오프라인 상태예요' : '페이지를 불러올 수 없어요'}
            message={isOffline ? '인터넷에 연결되어 있지 않아요. 연결 후 다시 시도해 주세요.' : '잠시 후 다시 시도해 주세요.'}
            onRetry={handleRetry}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  webview: { flex: 1 },
  loading: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
});
