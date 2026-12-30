import { createHmac } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { config } from '../../core/config.js';
import { assert, AppError } from '../../core/http.js';
import { digest, safeEqual } from '../../core/security.js';
export class GatewayError extends AppError {
  constructor(
    readonly upstreamStatus: number,
    readonly upstreamCode: string,
  ) {
    super(
      502,
      'GATEWAY_ERROR',
      'The payment provider could not complete this request. Please try again.',
    );
  }
}
export function verifyWebhook(
  raw: Buffer,
  signature: string,
  timestamp: string,
  secret = config.CASHFREE_SECRET_KEY,
) {
  assert(Buffer.isBuffer(raw), 400, 'INVALID_WEBHOOK', 'A raw JSON webhook body is required.');
  assert(secret, 503, 'GATEWAY_UNAVAILABLE', 'Payment gateway is not configured.');
  assert(/^\d{10,13}$/.test(timestamp), 401, 'INVALID_SIGNATURE', 'Invalid webhook timestamp.');
  const expected = createHmac('sha256', secret).update(timestamp).update(raw).digest('base64');
  assert(safeEqual(expected, signature), 401, 'INVALID_SIGNATURE', 'Invalid webhook signature.');
}
const uuidFor = (value: string) => {
  const hex = digest(value).slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`;
};
export class CashfreePaymentService {
  get available() {
    return !!(config.CASHFREE_APP_ID && config.CASHFREE_SECRET_KEY);
  }
  async request(path: string, method = 'GET', body?: unknown, key?: string): Promise<any> {
    assert(
      this.available,
      503,
      'GATEWAY_UNAVAILABLE',
      'Online payments are not configured. Your reservation is saved; contact the organizer.',
    );
    let response: globalThis.Response;
    try {
      response = await fetch(
        `${config.CASHFREE_ENV === 'sandbox' ? 'https://sandbox.cashfree.com/pg' : 'https://api.cashfree.com/pg'}${path}`,
        {
          method,
          headers: {
            'content-type': 'application/json',
            'x-client-id': config.CASHFREE_APP_ID,
            'x-client-secret': config.CASHFREE_SECRET_KEY,
            'x-api-version': config.CASHFREE_API_VERSION,
            ...(key ? { 'x-idempotency-key': uuidFor(key) } : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
          signal: AbortSignal.timeout(15000),
        },
      );
    } catch {
      throw new AppError(
        502,
        'GATEWAY_TIMEOUT',
        'Payment provider is unavailable. Retry with the same reservation.',
      );
    }
    let data: any;
    try {
      data = await response.json();
    } catch {
      throw new GatewayError(response.status, 'INVALID_RESPONSE');
    }
    if (!response.ok) throw new GatewayError(response.status, String(data.code || 'UNKNOWN'));
    return data;
  }
  createOrder(input: {
    id: string;
    amount: Prisma.Decimal;
    currency: string;
    user: { id: string; name: string; email: string; phone: string | null };
    expiresAt: Date;
    returnPath: string;
  }) {
    assert(
      input.user.phone && /^\+?[0-9]{10,15}$/.test(input.user.phone),
      422,
      'PHONE_REQUIRED',
      'Add a valid phone number to your profile before payment.',
    );
    // Conversion is a gateway serialization boundary; all calculations use Decimal.
    return this.request(
      '/orders',
      'POST',
      {
        order_id: input.id,
        order_amount: Number(input.amount.toFixed(2)),
        order_currency: input.currency,
        customer_details: {
          customer_id: input.user.id,
          customer_name: input.user.name,
          customer_email: input.user.email,
          customer_phone: input.user.phone,
        },
        order_expiry_time: input.expiresAt.toISOString(),
        order_meta: { return_url: `${config.WEB_ORIGIN}${input.returnPath}` },
      },
      input.id,
    );
  }
  order(id: string) {
    return this.request(`/orders/${encodeURIComponent(id)}`);
  }
  async findOrder(id: string) {
    try {
      return await this.order(id);
    } catch (e) {
      if (e instanceof GatewayError && e.upstreamStatus === 404) return null;
      throw e;
    }
  }
  payments(id: string) {
    return this.request(`/orders/${encodeURIComponent(id)}/payments`);
  }
  settlementRecon(from: string, to: string, cursor?: string) {
    return this.request('/settlement/recon', 'POST', {
      pagination: { limit: 100, ...(cursor ? { cursor } : {}) },
      filters: { start_date_processed_on: from, end_date_processed_on: to },
    });
  }
  refund(orderId: string, id: string, amount: Prisma.Decimal, reason: string) {
    return this.request(
      `/orders/${encodeURIComponent(orderId)}/refunds`,
      'POST',
      {
        refund_id: id,
        refund_amount: Number(amount.toFixed(2)),
        refund_note: reason,
        refund_speed: 'STANDARD',
      },
      id,
    );
  }
  refunds(orderId: string) {
    return this.request(`/orders/${encodeURIComponent(orderId)}/refunds`);
  }
}
export class CashfreeSubscriptionService {
  // Recurring collection requires a separately approved merchant product and mandate flow.
  readonly billingMode = 'MANUAL_RENEWAL';
  readonly eligibility = 'Merchant subscription enablement and mandate certification required';
}
export const cashfree = new CashfreePaymentService();
