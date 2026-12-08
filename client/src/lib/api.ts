export interface Service {
  id: string; name: string; category: 'ride' | 'food' | 'stay'; perk: string; valueCents: number; color: string; emoji: string;
  status: 'live' | 'paused'; note: string | null; stock: number; lastTestedAt: string | null; worked: number; failed: number; successRate: number | null;
}
export interface Plan { id: string; name: string; blurb: string; priceCents: number; yearlyCents: number; monthlyCodes: number; services: string[] }
export interface Member {
  id: string; plan: Plan | null; billing: 'monthly' | 'yearly'; periodStart: string; periodEnds: string;
  credits: { total: number; used: number; left: number }; savedCents: number; workedCount: number; paidCents: number;
  months: { month: string; savedCents: number }[];
}
export interface Claim {
  id: number; serviceId: string; serviceName: string; emoji: string; color: string; perk: string; code: string;
  claimedAt: string; testedAt: string; expiresAt: string; outcome: 'worked' | 'failed' | null; valueCents: number;
}
export interface CheckResult { code: string; verdict: 'typo' | 'unknown' | 'dud' | 'expired' | 'claimed' | 'ready'; message: string; service?: string; emoji?: string; testedAt?: string; expiresAt?: string }
export interface Activity { at: string; outcome: string | null; valueCents: number; service: string; emoji: string }

const KEY = 'snagly-member';
export function memberId(): string {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = `m_${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return 'demo';
  }
}

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', 'x-snagly-member': memberId(), ...(init.headers ?? {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body.message ?? `Request failed (${res.status})`);
  return body as T;
}

export const api = {
  catalog: () => call<{ services: Service[]; plans: Plan[] }>('/catalog'),
  activity: () => call<{ activity: Activity[] }>('/activity'),
  me: () => call<Member>('/me'),
  subscribe: (planId: string, billing: 'monthly' | 'yearly') => call<Member>('/me/subscription', { method: 'POST', body: JSON.stringify({ planId, billing }) }),
  cancel: () => call<Member>('/me/subscription', { method: 'DELETE' }),
  reset: () => call<Member>('/me/reset', { method: 'POST' }),
  claims: () => call<{ claims: Claim[] }>('/claims'),
  claim: (serviceId: string) => call<{ claim: Claim; member: Member }>('/claims', { method: 'POST', body: JSON.stringify({ serviceId }) }),
  report: (id: number, worked: boolean) => call<{ claim: Claim; member: Member }>(`/claims/${id}/outcome`, { method: 'POST', body: JSON.stringify({ worked }) }),
  check: (code: string) => call<CheckResult>('/check', { method: 'POST', body: JSON.stringify({ code }) }),
};

export const euro = (cents: number, digits = 0) =>
  new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(cents / 100);

export function ago(iso: string | null): string {
  if (!iso) return 'never';
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}
