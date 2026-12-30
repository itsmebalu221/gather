export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
  ) {
    super(message);
  }
}
let csrfToken: string | null = null;
export function setCsrf(value: string | null) {
  csrfToken = value;
}
export async function api<T = any>(
  path: string,
  options: RequestInit = {},
  includeMeta = false,
): Promise<T> {
  if (options.method && !['GET', 'HEAD'].includes(options.method) && !csrfToken) {
    const r = await fetch('/api/v1/auth/session', { credentials: 'include' });
    const body = await r.json();
    csrfToken = body.data?.csrfToken;
  }
  const res = await fetch(`/api/v1${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'content-type': 'application/json',
      ...(csrfToken ? { 'x-csrf-token': csrfToken } : {}),
      ...options.headers,
    },
  });
  const body = await res.json();
  if (!res.ok)
    throw new ApiError(
      body.error?.message || 'Unable to complete your request.',
      res.status,
      body.error?.code || 'UNKNOWN',
    );
  return includeMeta ? body : body.data;
}
export type PageResult<T> = { data: T[]; meta: { total: number; page: number; limit: number } };
export const apiPage = <T = any>(path: string) => api<PageResult<T>>(path, {}, true);
export const post = <T = any>(path: string, data: unknown = {}) =>
  api<T>(path, { method: 'POST', body: JSON.stringify(data) });
export const patch = <T = any>(path: string, data: unknown) =>
  api<T>(path, { method: 'PATCH', body: JSON.stringify(data) });
export const money = (value: string | number = '0', currency = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(
    Number(value),
  );
export function ticketTotal(amount: string, quantity: number) {
  const [whole, fraction = ''] = amount.split('.');
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  const total = cents * BigInt(quantity);
  return `${total / 100n}.${String(total % 100n).padStart(2, '0')}`;
}
export const date = (value: string, options: Intl.DateTimeFormatOptions = {}) =>
  new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata',
    ...options,
  }).format(new Date(value));
export const statusLabel = (value: string) =>
  value
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/^./, (s) => s.toUpperCase());
export type Session = {
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    emailVerified: boolean;
    isSuperAdmin: boolean;
  } | null;
  csrfToken: string | null;
  memberships: {
    id: string;
    organization: { id: string; name: string; slug: string; isDemo: boolean };
    role: string;
  }[];
};
export type EventRecord = {
  id: string;
  title: string;
  slug: string;
  summary: string;
  description: string;
  theme: string;
  status: string;
  visibility: string;
  startAt: string;
  endAt: string;
  timezone: string;
  capacity: number;
  requiresApproval: boolean;
  category?: { name: string; slug: string };
  categoryId?: string;
  organization?: { name: string; slug: string; description?: string };
  venue?: { name: string; city: string; mode: string; address?: string; meetingUrl?: string };
  ticketTypes: any[];
  schedules?: any[];
  fields?: any[];
  _count?: { registrations: number };
  [key: string]: any;
};
declare global {
  interface Window {
    Cashfree?: (options: { mode: string }) => {
      checkout: (options: { paymentSessionId: string; redirectTarget: string }) => Promise<unknown>;
    };
  }
}
export async function launchCheckout(data: {
  mode?: string;
  paymentSessionId?: string;
  status?: string;
  returnPath?: string;
}) {
  if (data.status === 'CONFIRMED') {
    window.location.assign(data.returnPath || '/app/tickets');
    return;
  }
  if (!window.Cashfree)
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
      script.nonce =
        (document.querySelector('script[nonce]') as HTMLScriptElement | null)?.nonce || '';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Unable to load secure checkout.'));
      document.head.appendChild(script);
    });
  await window.Cashfree!({ mode: data.mode || 'sandbox' }).checkout({
    paymentSessionId: data.paymentSessionId!,
    redirectTarget: '_self',
  });
}
