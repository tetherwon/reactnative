import { APP_ORIGIN } from './externalLinks';

/** 자사 경로만 허용. '//evil.com', 'javascript:' 등은 홈으로. */
export function safeWebPath(raw: unknown): string {
  const path = typeof raw === 'string' ? raw : '';
  return /^\/(?!\/)[A-Za-z0-9/_\-?=&%+#.~]*$/.test(path) ? path : '/';
}

/** 네이티브 세션 토큰을 웹 localStorage 와 맞춘다. 자사 오리진에서만 실행된다. */
export function sessionSyncScript(token: string | null): string {
  return `(function(){if(location.origin!==${JSON.stringify(APP_ORIGIN)})return;try{` +
    (token
      ? `if(localStorage.getItem('sl_token')!==${JSON.stringify(token)}){localStorage.setItem('sl_token',${JSON.stringify(token)});sessionStorage.removeItem('sl_session_adopted');}`
      // 앱에서 로그아웃했는데 웹뷰 쿠키 세션이 남아 있으면 웹 화면만 로그인돼 보인다. 같이 끊는다.
      : `if(localStorage.getItem('sl_token')){localStorage.removeItem('sl_token');sessionStorage.removeItem('sl_session_adopted');` +
        `fetch('/api/auth/logout',{method:'POST',credentials:'same-origin',headers:{'X-Requested-With':'XMLHttpRequest'}}).finally(function(){location.reload();});}`) +
    `}catch(e){}})();`;
}
