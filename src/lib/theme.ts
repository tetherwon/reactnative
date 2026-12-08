// 웹(shoppinglog.store)과 같은 브랜드 컬러. 크기·간격은 전부 4의 배수.
export const colors = {
  primary: '#3182F6',
  primaryDark: '#1B64DA',
  primarySoft: '#E8F3FF',
  text: '#191F28',
  textSub: '#4E5968',
  textMuted: '#8B95A1',
  border: '#E5E8EB',
  bg: '#FFFFFF',
  bgGray: '#F2F4F6',
  danger: '#F04452',
  success: '#12B76A',
  kakao: '#FEE500',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 };

export const font = {
  caption: 12,
  body: 16,
  title: 20,
  hero: 28,
};

export function formatWon(value: number | null | undefined): string {
  return `${Math.round(value || 0).toLocaleString('ko-KR')}원`;
}

export function formatPoint(value: number | null | undefined): string {
  return `${Math.round(value || 0).toLocaleString('ko-KR')}P`;
}

/** 서버 타임스탬프(초 단위, 일부 ms)를 YYYY.MM.DD 로. */
export function formatDate(ts: number | null | undefined): string {
  if (!ts) return '';
  const ms = ts > 1e12 ? ts : ts * 1000;
  const d = new Date(ms);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}.${mm}.${dd}`;
}
