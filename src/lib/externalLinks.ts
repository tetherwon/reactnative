import { Linking, Platform } from 'react-native';

// 자사 웹의 오리진. 네이티브 브리지(postMessage)와 로그인 토큰 주입은
// 반드시 이 오리진에서만 허용한다 — 아래 isAppOrigin 참고.
export const APP_ORIGIN = 'https://shoppinglog.store';

// 웹/JS 관련 URL 은 전부 웹뷰가 직접 처리한다.
// javascript: 까지 포함해야 JS로 동작하는 버튼·탭·링크(<a href="javascript:...">)가
// 막히지 않는다. file: 은 제외 — 웹 페이지가 최상위로 이동할 이유가 없고,
// 허용하면 로컬 파일을 웹뷰 오리진으로 끌어올 수 있다.
// 그 외(intent://, tel:, mailto:, kakaotalk:// 등 진짜 앱 스킴)만 외부로 넘긴다.
export function isWebViewNavigable(url: string): boolean {
  return /^(https?:|about:|blob:|data:|javascript:)/i.test(url);
}

// 앱 웹뷰 안에서 열어도 되는 "신뢰 도메인" 목록.
// 여기 없는 http(s) 사이트는 시스템 브라우저로 보낸다(아래 isTrustedHost 참고).
// ⚠️ 결제/로그인 도중 외부 브라우저로 튕기면, 그 도메인을 여기에 추가해야 한다.
const TRUSTED_HOSTS = [
  'shoppinglog.store',
  // 결제/PG
  'kakao.com', 'kakaopay.com', 'kakaocdn.net', 'daum.net',
  'toss.im', 'tosspayments.com',
  'naver.com', 'pay.naver.com', 'payco.com',
  'nicepay.co.kr', 'nicepay.com', 'inicis.com', 'kcp.co.kr',
  'settlebank.co.kr', 'danalpay.com', 'danal.co.kr', 'mobilians.co.kr',
  // 소셜 로그인/인증
  'google.com', 'gstatic.com', 'googleapis.com',
  'apple.com', 'icloud.com',
  'facebook.com', 'kakao.co.kr',
];

function getHost(url: string): string {
  const m = url.match(/^[a-z][a-z0-9+.-]*:\/\/([^/?#]+)/i);
  return m ? m[1].toLowerCase().replace(/:\d+$/, '') : '';
}

/**
 * 신뢰 도메인(자사 + 결제·로그인 제공자)인지 판단.
 * 신뢰 도메인만 웹뷰 안에서 열고, 그 외는 시스템 브라우저로 보내
 * 사용자가 "진짜 주소창"을 보고 브라우저의 피싱 보호를 받게 한다.
 */
export function isTrustedHost(url: string): boolean {
  const host = getHost(url);
  if (!host) return false;
  return TRUSTED_HOSTS.some((d) => host === d || host.endsWith('.' + d));
}

/**
 * 정확히 자사 오리진(https://shoppinglog.store)인지 판단.
 *
 * isTrustedHost 와 달리 서브도메인·타사 도메인을 일절 허용하지 않는다.
 * TRUSTED_HOSTS 에는 결제/로그인 때문에 google.com·naver.com·daum.net 처럼
 * 넓은 도메인이 들어 있고, 그 하위에는 sites.google.com·blog.naver.com 처럼
 * 남이 HTML/JS를 올릴 수 있는 호스트가 있다. 그런 페이지가 웹뷰에 뜬 상태에서
 * 네이티브 브리지(카카오 로그인 토큰·FCM 토큰·보상형 광고·오퍼월)를 쓰거나
 * 로그인 토큰을 넘겨받으면 안 되므로, 그 둘은 이 함수로만 게이트한다.
 */
export function isAppOrigin(url: string): boolean {
  return getHost(url) === 'shoppinglog.store' && /^https:/i.test(url);
}

/**
 * 앱이 "코드로" 웹뷰를 이동시킬 때(푸시 알림 페이로드 등) 쓸 주소를 검증·정규화한다.
 *
 * 사용자가 페이지 안에서 누른 링크와 달리, 이 경로의 URL 은 앱 밖에서 들어온다.
 * javascript:/data: 를 그대로 넘기면 자사 오리진에서 임의 스크립트가 실행돼
 * localStorage 의 로그인 토큰(sl_token)까지 읽힌다.
 *
 * - "/mypage" 같은 절대경로는 자사 오리진 기준으로 풀어준다(기존 동작 유지).
 * - "//evil.com" 은 프로토콜 상대 주소라 타사로 나가므로 거른다.
 * - 그 외에는 https + 신뢰 도메인만 통과.
 *
 * @returns 웹뷰에 넘겨도 되는 절대 URL, 아니면 null
 */
export function resolveNavigationTarget(url: string): string | null {
  if (url.startsWith('/')) {
    return url.startsWith('//') ? null : APP_ORIGIN + url;
  }
  return /^https:/i.test(url) && isTrustedHost(url) ? url : null;
}

// 구글은 임베디드 웹뷰 안에서의 OAuth 로그인 시도를 자체 차단한다
// (Error 403: disallowed_useragent). /auth/google "시작 경로"로 가는
// 이동을 통째로 시스템 인증 세션(Custom Tab/SFSafariViewController) 하나로
// 열어야 한다 — 자사→구글→자사 콜백 도중에 웹뷰로 갈아타면, 로그인 시작 시
// 웹뷰 쿠키 저장소에 심어둔 state/app 쿠키를 콜백이 못 봐서
// state_mismatch로 깨진다(웹뷰와 시스템 브라우저는 쿠키 저장소가 다름).
const NATIVE_OAUTH_START_PATHS = ['/auth/google', '/auth/apple', '/auth/kakao'];

export function isNativeOAuthStartUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    // link=1 은 '로그인한 계정에 소셜 계정 연동'이다. 네이티브 로그인 화면으로 보내면
    // 연동이 아니라 다른 계정으로 로그인(전환·신규 가입)돼 버리므로 웹 흐름에 맡긴다.
    if (parsed.searchParams.has('link')) return false;
    return parsed.origin === APP_ORIGIN && NATIVE_OAUTH_START_PATHS.includes(parsed.pathname);
  } catch { return false; }
}


// intent:// URL 에서 브라우저 폴백 주소 추출 (예: 결제/인증 앱 미설치 시)
function extractIntentFallback(intentUrl: string): string | null {
  const m = intentUrl.match(/S\.browser_fallback_url=([^;]+)/);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return null;
  }
}

// intent:// URL 에서 패키지명 추출 → 마켓 설치 페이지로 유도
function extractIntentMarket(intentUrl: string): string | null {
  const m = intentUrl.match(/package=([^;]+)/);
  return m && /^[A-Za-z0-9_.]+$/.test(m[1]) ? `market://details?id=${m[1]}` : null;
}

// Linking.openURL은 기기에 따라 intent://를 Intent.parseUri로 해석하지 않는다.
// 그 경우 원래 앱의 scheme URI로 재시도해야 설치된 앱을 먼저 열 수 있다.
function extractIntentDeepLink(intentUrl: string): string | null {
  const marker = intentUrl.indexOf('#Intent;');
  if (marker < 0 || !intentUrl.endsWith(';end')) return null;
  const match = intentUrl.slice(marker).match(/;scheme=([a-z][a-z0-9+.-]*);/i);
  if (!match || /^(intent|javascript|data|file|content|about|blob)$/i.test(match[1])) return null;
  return `${match[1]}://${intentUrl.slice('intent://'.length, marker)}`;
}

async function tryOpen(url: string | null): Promise<boolean> {
  if (!url) return false;
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

/**
 * 웹뷰가 처리 못 하는 URL(앱 스킴, mailto, tel, intent:// 등)을 외부에서 연다.
 * - 카카오페이/토스/이니시스 등 결제·본인인증 앱 호출(app-to-app) 대응
 * - 설치 안 된 앱은 마켓/폴백 주소로 유도, 그래도 안 되면 조용히 무시
 */
export async function openExternalUrl(url: string): Promise<void> {
  try {
    if (Platform.OS === 'android' && url.startsWith('intent://')) {
      // 폴백 URL이 있어도 설치된 결제/쇼핑 앱 실행부터 시도한다.
      if (await tryOpen(url)) return;
      if (await tryOpen(extractIntentDeepLink(url))) return;
      const fallback = extractIntentFallback(url);
      if (fallback && /^https?:\/\//i.test(fallback) && await tryOpen(fallback)) return;
      const market = extractIntentMarket(url);
      if (await tryOpen(market)) return;
      if (market) await tryOpen(market.replace('market://', 'https://play.google.com/store/'));
      return;
    }

    // http(s)는 canOpenURL 게이트 없이 바로 연다 — Android 11+ 패키지 가시성
    // 제한(<queries> 미선언)으로 canOpenURL이 false를 반환해 '눌러도 무반응'이
    // 될 수 있다. 기본 브라우저로 열리며, 쿠팡(link.coupang.com)처럼 앱링크가
    // 검증된 도메인은 OS가 해당 몰 앱을 바로 띄운다.
    if (/^https?:/i.test(url)) {
      await Linking.openURL(url);
      return;
    }

    // 결제·카드·본인인증 앱 스킴(ispmobile://, kb-acp:// …)도 canOpenURL 없이 바로 연다.
    // iOS 는 Info.plist 에 선언 안 된 스킴이면 설치돼 있어도 canOpenURL 이 false 라
    // 결제 앱이 영영 안 열렸다. 미설치면 openURL 이 reject → 아래 catch 로 무시.
    await Linking.openURL(url);
  } catch {
    // 설치되지 않은 앱 등 — 무시 (앱이 죽지 않도록)
  }
}
