/**
 * 네이티브 소셜 로그인 (구글·애플) — 대부분의 RN 앱이 쓰는 표준 방식.
 *
 * 브라우저(Custom Tab)를 띄우지 않고 OS 계정 시트에서 바로 로그인한다.
 *   구글: @react-native-google-signin/google-signin → idToken → POST /api/auth/google/token
 *   애플: expo-apple-authentication → identityToken → POST /api/auth/apple/token
 * 서버는 받은 토큰의 서명을 구글/애플 공개키(JWKS)로 검증한 뒤에만 세션을 만든다.
 *
 * 설정이 빠졌거나(웹 클라이언트 ID·SHA-1 미등록), 모듈이 없는 바이너리거나,
 * 플레이 서비스가 없는 기기면 NativeLoginUnavailable 을 던진다. 호출부(login.tsx)는
 * 이때 기존 브라우저 OAuth(PKCE)로 폴백한다 — 그래서 콘솔 설정 전에 배포해도
 * 로그인이 막히지 않는다.
 *
 * 네이티브 모듈은 import 시점에 상수를 읽어 모듈이 없으면 앱 시작 자체가 죽는다.
 * admob.ts 와 같은 이유로 require 를 try/catch 로 감싼다.
 */
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import { withNativePrompt } from './nativePrompts';

type GoogleModule = typeof import('@react-native-google-signin/google-signin');
type AppleModule = typeof import('expo-apple-authentication');

type Extra = { googleWebClientId?: string; googleIosNative?: boolean };

/** 네이티브 로그인을 쓸 수 없는 상태. 호출부는 브라우저 OAuth 로 폴백한다. */
export class NativeLoginUnavailable extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'NativeLoginUnavailable';
  }
}

function extra(): Extra {
  return (Constants.expoConfig?.extra ?? {}) as Extra;
}

let google: GoogleModule | null | undefined;
let googleConfigured = false;

function getGoogle(): GoogleModule | null {
  if (google === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      google = require('@react-native-google-signin/google-signin') as GoogleModule;
    } catch {
      google = null;
    }
  }
  return google;
}

/** 이 바이너리·설정에서 네이티브 구글 로그인을 시도할 수 있는지. */
export function googleNativeSupported(): boolean {
  const { googleWebClientId, googleIosNative } = extra();
  if (!googleWebClientId) return false;
  // iOS 는 URL 스킴(역순 iOS 클라이언트 ID)이 Info.plist 에 없으면 SDK 가 앱을 죽인다.
  // 빌드 때 스킴을 넣었을 때만(googleIosNative) 켠다.
  if (Platform.OS === 'ios' && !googleIosNative) return false;
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return false;
  return getGoogle() !== null;
}

let googlePending: Promise<string> | null = null;

/**
 * 구글 계정 시트를 띄워 idToken 을 받는다.
 * 취소 → Error('cancelled'), 설정·환경 문제 → NativeLoginUnavailable.
 */
export function signInWithGoogleNative(): Promise<string> {
  if (googlePending) return googlePending;
  googlePending = withNativePrompt(async () => {
    const mod = getGoogle();
    const { googleWebClientId } = extra();
    if (!mod || !googleNativeSupported() || !googleWebClientId) {
      throw new NativeLoginUnavailable('google_not_configured');
    }
    const { GoogleSignin, statusCodes, isErrorWithCode } = mod;
    if (!googleConfigured) {
      // webClientId 를 주면 idToken 의 aud 가 서버의 GOOGLE_CLIENT_ID 가 된다.
      GoogleSignin.configure({ webClientId: googleWebClientId });
      googleConfigured = true;
    }
    try {
      if (Platform.OS === 'android') {
        await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      }
      const res = await GoogleSignin.signIn();
      if (res.type !== 'success') throw new Error('cancelled');
      if (!res.data.idToken) throw new NativeLoginUnavailable('google_no_id_token');
      return res.data.idToken;
    } catch (error) {
      if (error instanceof NativeLoginUnavailable) throw error;
      if ((error as Error)?.message === 'cancelled') throw error;
      if (isErrorWithCode(error)) {
        if (error.code === statusCodes.SIGN_IN_CANCELLED) throw new Error('cancelled');
        if (error.code === statusCodes.IN_PROGRESS) throw new Error('in_progress');
      }
      // PLAY_SERVICES_NOT_AVAILABLE, DEVELOPER_ERROR(콘솔에 SHA-1/패키지 미등록) 등은
      // 사용자가 고칠 수 없는 환경 문제 — 브라우저 로그인으로 넘긴다.
      throw new NativeLoginUnavailable(String((error as { code?: unknown })?.code ?? 'google_failed'));
    }
  }).finally(() => { googlePending = null; });
  return googlePending;
}

/** 로그아웃 시 구글 SDK 의 계정 선택도 지운다 — 다음 로그인에서 계정을 다시 고를 수 있게. */
export async function signOutGoogleNative(): Promise<void> {
  const mod = getGoogle();
  if (!mod || !googleConfigured) return;
  await mod.GoogleSignin.signOut().catch(() => null);
}

let apple: AppleModule | null | undefined;

function getApple(): AppleModule | null {
  if (apple === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      apple = require('expo-apple-authentication') as AppleModule;
    } catch {
      apple = null;
    }
  }
  return apple;
}

export type AppleNativeCredential = { identityToken: string; nonce: string; fullName: string | null };

/**
 * Sign in with Apple 시트(iOS 13+). 애플은 이름을 '최초 1회만' 주므로 fullName 을
 * 서버에 함께 보내야 한다. nonce 는 서버가 토큰 안의 값과 대조해 재생 공격을 막는다.
 */
export function signInWithAppleNative(): Promise<AppleNativeCredential> {
  return withNativePrompt(async () => {
    const mod = getApple();
    if (Platform.OS !== 'ios' || !mod) throw new NativeLoginUnavailable('apple_not_supported');
    if (!(await mod.isAvailableAsync().catch(() => false))) {
      throw new NativeLoginUnavailable('apple_not_available');
    }
    const nonce = Crypto.randomUUID();
    try {
      const credential = await mod.signInAsync({
        requestedScopes: [
          mod.AppleAuthenticationScope.FULL_NAME,
          mod.AppleAuthenticationScope.EMAIL,
        ],
        nonce,
      });
      if (!credential.identityToken) throw new NativeLoginUnavailable('apple_no_identity_token');
      const parts = [credential.fullName?.familyName, credential.fullName?.givenName].filter(Boolean);
      return {
        identityToken: credential.identityToken,
        nonce,
        fullName: parts.length ? parts.join('') : null,
      };
    } catch (error) {
      if (error instanceof NativeLoginUnavailable) throw error;
      if ((error as { code?: string })?.code === 'ERR_REQUEST_CANCELED') throw new Error('cancelled');
      throw error;
    }
  });
}
