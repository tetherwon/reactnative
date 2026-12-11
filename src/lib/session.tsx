import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, setApiToken, setUnauthorizedHandler } from './api';
import { signOutGoogleNative } from './nativeSocialLogin';
import { getNativePushTokenAsync, type NativePushToken } from './notifications';
import type { User } from './types';

/**
 * 네이티브 앱의 로그인 세션.
 *
 * 서버 JWT(30일)를 SecureStore 에 보관하고 모든 API 호출에 Bearer 로 싣는다.
 * 웹뷰 화면(/web)은 같은 토큰을 localStorage 'sl_token' 으로 주입받아 쓴다.
 */

const TOKEN_KEY = 'sl_native_token_v1';

type LoginResult = { user: User; token: string; new?: boolean };

type SessionValue = {
  ready: boolean;
  token: string | null;
  user: User | null;
  /** 토큰을 저장하고 내 정보를 불러온다. */
  signIn: (token: string) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signInWithKakaoToken: (accessToken: string, agreed: boolean, marketing: boolean) => Promise<void>;
  /** 네이티브 구글 로그인 SDK 의 idToken 으로 로그인/가입. */
  signInWithGoogleToken: (idToken: string, agreed: boolean, marketing: boolean) => Promise<void>;
  /** Sign in with Apple 의 identityToken 으로 로그인/가입. */
  signInWithAppleToken: (
    cred: { identityToken: string; nonce: string; fullName: string | null }, agreed: boolean, marketing: boolean,
  ) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const SessionContext = createContext<SessionValue | null>(null);

async function saveToken(token: string | null) {
  if (token) {
    await SecureStore.setItemAsync(TOKEN_KEY, token, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK });
  } else {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }
}

async function registerPush(): Promise<NativePushToken | null> {
  const registration = await getNativePushTokenAsync();
  if (!registration) return null;
  const path = registration.provider === 'expo' ? '/api/push/expo/register' : '/api/push/fcm/register';
  await api(path, { method: 'POST', body: { token: registration.token, platform: registration.platform } }).catch(() => {});
  return registration;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const pushRef = useRef<NativePushToken | null>(null);

  const clearLocal = useCallback(async () => {
    setApiToken(null);
    setToken(null);
    setUser(null);
    await saveToken(null).catch(() => {});
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => { void clearLocal(); });
    return () => setUnauthorizedHandler(null);
  }, [clearLocal]);

  const loadUser = useCallback(async () => {
    const res = await api<{ user: User }>('/api/auth/me');
    setUser(res.user);
    return res.user;
  }, []);

  // 콜드 스타트: 저장된 토큰 복원. 네트워크 실패는 로그아웃으로 취급하지 않는다
  // (지하철 등에서 앱을 열었다고 로그인이 풀리면 안 된다). 401 만 세션을 비운다.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const saved = await SecureStore.getItemAsync(TOKEN_KEY);
        if (saved && alive) {
          setApiToken(saved);
          setToken(saved);
          await loadUser().catch(() => {});
          void registerPush().then((r) => { pushRef.current = r; });
        }
      } catch {
        // 키체인이 잠긴 백그라운드 실행 등으로 저장소를 못 읽으면 로그아웃 상태로 시작한다.
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => { alive = false; };
  }, [loadUser]);

  const signIn = useCallback(async (newToken: string) => {
    setApiToken(newToken);
    try {
      await loadUser();
    } catch (error) {
      setApiToken(token);
      throw error;
    }
    await saveToken(newToken);
    setToken(newToken);
    void registerPush().then((r) => { pushRef.current = r; });
  }, [loadUser, token]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const res = await api<LoginResult>('/api/auth/login', {
      method: 'POST', body: { email: email.trim(), password }, clearOn401: false,
    });
    await signIn(res.token);
  }, [signIn]);

  const signInWithKakaoToken = useCallback(async (accessToken: string, agreed: boolean, marketing: boolean) => {
    const res = await api<LoginResult>('/api/auth/kakao/token', {
      method: 'POST', body: { access_token: accessToken, agreed, marketing }, clearOn401: false,
    });
    await signIn(res.token);
  }, [signIn]);

  const signInWithGoogleToken = useCallback(async (idToken: string, agreed: boolean, marketing: boolean) => {
    const res = await api<LoginResult>('/api/auth/google/token', {
      method: 'POST', body: { id_token: idToken, agreed, marketing }, clearOn401: false,
    });
    await signIn(res.token);
  }, [signIn]);

  const signInWithAppleToken = useCallback(async (
    cred: { identityToken: string; nonce: string; fullName: string | null }, agreed: boolean, marketing: boolean,
  ) => {
    const res = await api<LoginResult>('/api/auth/apple/token', {
      method: 'POST',
      body: { identity_token: cred.identityToken, nonce: cred.nonce, full_name: cred.fullName, agreed, marketing },
      clearOn401: false,
    });
    await signIn(res.token);
  }, [signIn]);

  const signOut = useCallback(async () => {
    // 이 기기의 푸시 토큰을 먼저 끊고(로그아웃 후 남의 알림이 오지 않게) 서버 세션을 닫는다.
    const push = pushRef.current;
    if (push) {
      const path = push.provider === 'expo' ? '/api/push/expo/register' : '/api/push/fcm/register';
      await api(path, { method: 'DELETE', body: { token: push.token, platform: push.platform }, clearOn401: false }).catch(() => {});
    }
    await api('/api/auth/logout', { method: 'POST', clearOn401: false }).catch(() => {});
    pushRef.current = null;
    await signOutGoogleNative();
    await clearLocal();
  }, [clearLocal]);

  const refreshUser = useCallback(async () => {
    if (!token) return;
    await loadUser().catch((e) => {
      if (!(e instanceof ApiError) || e.status !== 401) throw e;
    });
  }, [loadUser, token]);

  const value = useMemo<SessionValue>(() => ({
    ready, token, user, signIn, signInWithEmail, signInWithKakaoToken, signInWithGoogleToken,
    signInWithAppleToken, signOut, refreshUser,
  }), [ready, token, user, signIn, signInWithEmail, signInWithKakaoToken, signInWithGoogleToken,
    signInWithAppleToken, signOut, refreshUser]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}
