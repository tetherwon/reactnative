import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, PrimaryButton } from '@/components/ui';
import { ApiError, errorMessage } from '@/lib/api';
import { beginOAuth, cancelOAuth, exchangeOAuthCode } from '@/lib/authGate';
import { APP_ORIGIN } from '@/lib/externalLinks';
import { loginWithKakao } from '@/lib/kakaoLogin';
import {
  googleNativeSupported, NativeLoginUnavailable, signInWithAppleNative, signInWithGoogleNative,
} from '@/lib/nativeSocialLogin';
import { useSession } from '@/lib/session';
import { colors, font, space } from '@/lib/theme';

const APP_AUTH_REDIRECT_PREFIX = 'webview://auth';

type Provider = 'kakao' | 'apple' | 'google' | 'email' | 'deeplink';

export default function LoginScreen() {
  const { signIn, signInWithEmail, signInWithKakaoToken, signInWithGoogleToken, signInWithAppleToken } = useSession();
  const [agreed, setAgreed] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [busy, setBusy] = useState<Provider | null>(null);
  const [showEmail, setShowEmail] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const done = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);

  // 앱이 꺼진 상태에서 소셜 로그인 딥링크(webview://auth?code&state)로 열린 경우.
  // +native-intent 가 code/state 만 이 화면으로 넘긴다. 토큰을 링크로 받지 않는다.
  const { code, state } = useLocalSearchParams<{ code?: string; state?: string }>();
  const handledCode = useRef<string | null>(null);
  useEffect(() => {
    if (typeof code !== 'string' || typeof state !== 'string' || handledCode.current === code) return;
    handledCode.current = code;
    setBusy('deeplink');
    exchangeOAuthCode(code, state)
      .then(async (token) => {
        // null = 이미 인증 세션 쪽에서 같은 code 를 교환함(안드로이드는 딥링크가
        // 앱으로도 한 번 더 들어온다). 중복 화면만 닫는다.
        if (!token) { done(); return; }
        await signIn(token);
        done();
      })
      .catch(() => Alert.alert('로그인 실패', '로그인을 다시 시작해 주세요.'))
      .finally(() => setBusy(null));
  }, [code, state, signIn, done]);

  const requireConsent = useCallback(() => {
    if (agreed) return true;
    Alert.alert('약관 동의가 필요해요', '만 14세 이상이며 이용약관·개인정보처리방침에 동의해야 시작할 수 있어요.');
    return false;
  }, [agreed]);

  const onKakao = useCallback(async () => {
    if (!requireConsent()) return;
    setBusy('kakao');
    try {
      const accessToken = await loginWithKakao();
      await signInWithKakaoToken(accessToken, agreed, marketing);
      done();
    } catch (error) {
      if ((error as Error)?.message === 'cancelled') return;
      Alert.alert('카카오 로그인 실패', error instanceof ApiError ? error.detail : '잠시 후 다시 시도해 주세요.');
    } finally {
      setBusy(null);
    }
  }, [requireConsent, signInWithKakaoToken, agreed, marketing, done]);

  // 폴백: 서버 OAuth 를 시스템 인증 세션(Custom Tab / ASWebAuthenticationSession)으로
  // 열고, 콜백이 돌려준 1회용 code 를 PKCE verifier 로 교환한다(authGate.ts).
  // 네이티브 SDK 를 쓸 수 없을 때(설정 전·플레이 서비스 없음 등)만 탄다.
  const browserOAuth = useCallback(async (provider: 'apple' | 'google') => {
    let attemptState: string | undefined;
    try {
      const params = new URLSearchParams({ agree: '1' });
      if (marketing) params.set('mkt', '1');
      const login = await beginOAuth(`${APP_ORIGIN}/auth/${provider}?${params.toString()}`);
      attemptState = login.state;
      const result = await WebBrowser.openAuthSessionAsync(login.url, APP_AUTH_REDIRECT_PREFIX);
      if (result.type !== 'success') return;
      const url = new URL(result.url);
      const token = await exchangeOAuthCode(url.searchParams.get('code') || '', url.searchParams.get('state') || '');
      if (!token) throw new Error('exchange_failed');
      await signIn(token);
      done();
    } catch {
      Alert.alert('로그인 실패', '로그인을 다시 시작해 주세요.');
    } finally {
      if (attemptState) await cancelOAuth(attemptState).catch(() => {});
    }
  }, [marketing, signIn, done]);

  // 기본: 네이티브 계정 시트(대부분의 RN 앱 방식). 브라우저를 띄우지 않아 '앱이 꺼진 것처럼'
  // 보이지 않고, 로그인 뒤 앱으로 못 돌아오는 문제도 없다. 서버가 토큰 서명을 검증한다.
  const onOAuth = useCallback(async (provider: 'apple' | 'google') => {
    if (!requireConsent()) return;
    setBusy(provider);
    try {
      if (provider === 'google') {
        if (!googleNativeSupported()) throw new NativeLoginUnavailable('google_not_configured');
        const idToken = await signInWithGoogleNative();
        await signInWithGoogleToken(idToken, agreed, marketing);
      } else {
        const cred = await signInWithAppleNative();
        await signInWithAppleToken(cred, agreed, marketing);
      }
      done();
    } catch (error) {
      const message = (error as Error)?.message;
      if (message === 'cancelled' || message === 'in_progress') return;
      if (error instanceof NativeLoginUnavailable) {
        await browserOAuth(provider);
        return;
      }
      Alert.alert('로그인 실패', error instanceof ApiError ? error.detail : '잠시 후 다시 시도해 주세요.');
    } finally {
      setBusy(null);
    }
  }, [requireConsent, agreed, marketing, signInWithGoogleToken, signInWithAppleToken, browserOAuth, done]);

  const onEmail = useCallback(async () => {
    if (!email.trim() || !password) return;
    setBusy('email');
    try {
      await signInWithEmail(email, password);
      done();
    } catch (error) {
      Alert.alert('로그인 실패', errorMessage(error));
    } finally {
      setBusy(null);
    }
  }, [email, password, signInWithEmail, done]);

  // 시트 위에서 router.push('/web')을 하면 웹 화면이 시트 '뒤' 스택에 깔려 안 보인다.
  // 약관은 인앱 브라우저로 시트 위에 띄운다.
  const openDoc = (path: string) => { void WebBrowser.openBrowserAsync(APP_ORIGIN + path); };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.topBar}>
          <Pressable onPress={done} hitSlop={12} accessibilityLabel="닫기">
            <Icon name={{ ios: 'xmark', android: 'close' }} color={colors.text} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.headline}>{'쇼핑할 때마다\n캐시가 쌓여요'}</Text>
          <Text style={styles.sub}>로그인하고 제휴몰에서 쇼핑하면 결제 금액의 일부를 돌려드려요.</Text>

          <View style={styles.consent}>
            <Check
              checked={agreed}
              onPress={() => setAgreed((v) => !v)}
              label="[필수] 만 14세 이상이며 이용약관·개인정보처리방침에 동의해요"
            />
            <View style={styles.docLinks}>
              <Text style={styles.docLink} onPress={() => openDoc('/terms')}>이용약관</Text>
              <Text style={styles.docLink} onPress={() => openDoc('/privacy')}>개인정보처리방침</Text>
            </View>
            <Check
              checked={marketing}
              onPress={() => setMarketing((v) => !v)}
              label="[선택] 혜택·이벤트 알림 수신에 동의해요"
            />
          </View>

          <View style={styles.buttons}>
            <PrimaryButton
              tone="kakao"
              label="카카오로 시작하기"
              loading={busy === 'kakao'}
              disabled={!!busy && busy !== 'kakao'}
              onPress={onKakao}
            />
            {Platform.OS === 'ios' ? (
              <PrimaryButton
                tone="dark"
                label="Apple로 시작하기"
                left={<Icon name="apple.logo" size={20} color="#FFFFFF" />}
                loading={busy === 'apple'}
                disabled={!!busy && busy !== 'apple'}
                onPress={() => onOAuth('apple')}
              />
            ) : null}
            <PrimaryButton
              tone="light"
              label="Google로 시작하기"
              loading={busy === 'google'}
              disabled={!!busy && busy !== 'google'}
              onPress={() => onOAuth('google')}
            />
          </View>

          {showEmail ? (
            <View style={styles.emailBox}>
              <TextInput
                style={styles.input}
                placeholder="이메일"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />
              <TextInput
                style={styles.input}
                placeholder="비밀번호"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
                autoComplete="password"
                value={password}
                onChangeText={setPassword}
                onSubmitEditing={onEmail}
              />
              <PrimaryButton label="이메일로 로그인" loading={busy === 'email'} onPress={onEmail} />
              <Text style={styles.link} onPress={() => openDoc('/forgot-password')}>비밀번호를 잊었어요</Text>
            </View>
          ) : (
            <Text style={styles.link} onPress={() => setShowEmail(true)}>기존 이메일 계정으로 로그인</Text>
          )}
          <Text style={styles.notice}>신규 가입은 카카오·Apple·Google 계정으로만 할 수 있어요.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Check({ checked, onPress, label }: { checked: boolean; onPress: () => void; label: string }) {
  return (
    <Pressable style={styles.check} onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked }}>
      <View style={[styles.box, checked && styles.boxOn]}>
        {checked ? <Icon name={{ ios: 'checkmark', android: 'check' }} size={16} color="#FFFFFF" /> : null}
      </View>
      <Text style={styles.checkLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  topBar: { height: 48, justifyContent: 'center', paddingHorizontal: space.xl },
  content: { paddingHorizontal: space.xxl, paddingBottom: 40 },
  headline: { fontSize: font.hero, fontWeight: '700', color: colors.text, lineHeight: 36, marginTop: space.lg },
  sub: { fontSize: font.body, color: colors.textSub, marginTop: space.md, lineHeight: 24 },
  consent: { marginTop: 40, gap: space.md },
  docLinks: { flexDirection: 'row', gap: space.lg, marginLeft: 36 },
  docLink: { fontSize: 12, color: colors.textMuted, textDecorationLine: 'underline' },
  check: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  box: {
    width: 24, height: 24, borderRadius: 4, borderWidth: 2, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkLabel: { flex: 1, fontSize: 16, color: colors.text, lineHeight: 20 },
  buttons: { marginTop: space.xxl, gap: space.md },
  emailBox: { marginTop: space.xxl, gap: space.md },
  input: {
    height: 52, borderRadius: 12, backgroundColor: colors.bgGray, paddingHorizontal: space.lg,
    fontSize: font.body, color: colors.text,
  },
  link: { marginTop: space.xl, textAlign: 'center', color: colors.textSub, fontSize: 16, fontWeight: '500' },
  notice: { marginTop: space.lg, textAlign: 'center', color: colors.textMuted, fontSize: 12 },
});
