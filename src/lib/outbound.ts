import { api, ApiError } from './api';
import { openExternalUrl } from './externalLinks';

/**
 * 제휴몰 이동. 웹의 SLUtils.openOutbound 와 같은 계약을 네이티브로 구현한다.
 *
 * 1) /go/{slug}?format=json 을 Bearer 로 호출 → 서버가 클릭을 먼저 기록하고
 *    유저 식별(p_data/subParam)이 실린 최종 제휴 URL 만 돌려준다.
 * 2) 그 URL 을 시스템 브라우저/몰 앱으로 연다(웹뷰 안에서 열면 쿠키·앱링크가
 *    달라져 전환이 누락될 수 있다).
 *
 * ⚠️ 클릭 기록 없이 몰 주소로 바로 보내면 캐시백이 잡히지 않는다. 몰 이동은
 *    반드시 이 함수를 거칠 것.
 */
export type OutboundResult = 'opened' | 'login_required' | 'blocked' | 'failed';

export async function openShop(goPath: string): Promise<{ result: OutboundResult; message?: string }> {
  if (!/^\/go\/[A-Za-z0-9_-]+$/.test(goPath)) return { result: 'failed' };
  try {
    const res = await api<{ url?: string }>(`${goPath}?format=json`, { clearOn401: false });
    if (!res.url || !/^https?:\/\//i.test(res.url)) return { result: 'failed' };
    await openExternalUrl(res.url);
    return { result: 'opened' };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) return { result: 'login_required' };
      if (error.status === 403) return { result: 'blocked', message: error.detail };
      return { result: 'failed', message: error.detail };
    }
    return { result: 'failed' };
  }
}

export function goPathForShop(shop: { slug: string; url?: string }): string {
  return shop.url && shop.url.startsWith('/go/') ? shop.url : `/go/${shop.slug}`;
}
