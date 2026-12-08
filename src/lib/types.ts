// 서버 응답 타입 — Shopping_log 레포의 실제 응답 모양 기준.

export type User = {
  id: number;
  email: string | null;
  name: string | null;
  avatar_url?: string | null;
  provider?: string | null;
  points: number;
  coupang_points?: number;
  ticket_count?: number;
  grade?: string | null;
  referral_code?: string | null;
  is_admin?: boolean;
};

export type Shop = {
  name: string;
  slug: string;
  url?: string;
  category: string;
  reward?: string;
  note?: string;
  currency?: 'point' | 'cash';
  logoImg?: string;
  images?: { icon?: string; home?: string };
};

export type CashbackItem = {
  confirmation_network: 'linkprice' | 'adpick' | 'toss' | string;
  trlog_id: string | number;
  merchant_id?: string;
  merchant_name?: string;
  merchant_logo?: string;
  order_code?: string;
  price?: number | null;
  points_awarded: number;
  status: 'pending' | 'confirmed' | 'cancelled' | string;
  created_at: number;
};

export type PointEvent = {
  source?: string;
  event_type?: string;
  label: string;
  delta: number;
  created_at: number;
};

export type Overview = {
  user: User;
  cashback: { items: CashbackItem[]; total_pending: number; total_confirmed: number };
  points_history: { events: PointEvent[] };
  checkin?: { checked_today: boolean; streak: number; points: number };
};

export type CoupangHistory = {
  events: PointEvent[];
  balance: number;
  pending: number;
};

export type NotificationItem = {
  id: number;
  type: string;
  message: string;
  read_at: number | null;
  created_at: number;
};
