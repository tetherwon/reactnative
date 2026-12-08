import { APP_ORIGIN } from './externalLinks';

/**
 * 쇼핑로그 서버(FastAPI) 호출용 공통 클라이언트.
 *
 * - 인증은 쿠키가 아니라 `Authorization: Bearer <JWT>` 로만 한다(credentials: 'omit').
 *   서버 deps.session_token() 이 헤더를 먼저 읽는다.
 * - 비로그인 POST(로그인·카카오 토큰 교환)는 Origin 헤더가 없어 서버의
 *   require_same_origin 에 막히므로 `X-Requested-With: XMLHttpRequest` 를 붙인다.
 *   (서버가 CSRF-safe 표시로 인정하는 헤더)
 */

export class ApiError extends Error {
  status: number;
  detail: string;
  constructor(status: number, detail: string) {
    super(detail || `HTTP ${status}`);
    this.status = status;
    this.detail = detail;
  }
}

let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setApiToken(token: string | null) {
  authToken = token;
}

/** 저장된 토큰이 서버에서 거절(401)되면 세션을 비우도록 세션 레이어가 등록한다. */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'DELETE';
  body?: unknown;
  timeoutMs?: number;
  /** false 면 401 이 와도 세션을 비우지 않는다(로그인 시도 자체의 실패 등). */
  clearOn401?: boolean;
};

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, timeoutMs = 15_000, clearOn401 = true } = options;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch(APP_ORIGIN + path, {
      method,
      headers,
      credentials: 'omit',
      signal: controller.signal,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, '네트워크 연결을 확인해 주세요.');
  } finally {
    clearTimeout(timer);
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401 && clearOn401 && authToken) onUnauthorized?.();
    const detail =
      data && typeof data === 'object' && 'detail' in data && typeof (data as { detail: unknown }).detail === 'string'
        ? (data as { detail: string }).detail
        : '잠깐 문제가 생겼어요. 잠시 후 다시 시도해 주세요.';
    throw new ApiError(response.status, detail);
  }
  return data as T;
}

/** 서버가 내려주는 상대 경로 이미지(/static/...)를 절대 주소로. */
export function assetUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith('//')) return 'https:' + path;
  return APP_ORIGIN + (path.startsWith('/') ? path : '/' + path);
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.detail;
  return '잠깐 문제가 생겼어요. 잠시 후 다시 시도해 주세요.';
}
