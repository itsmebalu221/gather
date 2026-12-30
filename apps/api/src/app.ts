import express from 'express';
import {appearanceRouter,adminCampaignRouter} from './modules/public/campaigns.js';
import {savedEventsRouter} from './modules/users/saved-events.js';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { config } from './core/config.js';
import { db } from './core/db.js';
import { assert, errorHandler, logger, ok, param } from './core/http.js';
import {
  authenticated,
  csrfMiddleware,
  sessionMiddleware,
  superAdmin,
  verified,
} from './core/security.js';
import { tenantMiddleware } from './core/tenant.js';
import { authRouter } from './modules/auth/routes.js';
import { publicRouter } from './modules/public/routes.js';
import { meRouter } from './modules/users/routes.js';
import { workspaceRouter } from './modules/organizations/routes.js';
import { createOrganization, organizationSchema } from './modules/organizations/service.js';
import { eventRouter } from './modules/events/routes.js';
import { bookingSchema, reserveBooking } from './modules/bookings/service.js';
import {
  checkoutBooking,
  processPaymentWebhook,
  reconcileBooking,
  processRefundWebhook,
} from './modules/payments/service.js';
import { verifyWebhook } from './modules/payments/cashfree.js';
import {
  invitationRouter,
  respondSchema,
  respondToInvitation,
} from './modules/invitations/routes.js';
import { adminRouter } from './modules/admin/routes.js';
import { reportRouter, attendeeInvoiceRouter } from './modules/reports/routes.js';
import { fileRouter, mediaRouter } from './modules/files/routes.js';
import { bookingSupportRouter, refundRequestRouter } from './modules/bookings/routes.js';
import { eventConfigurationRouter } from './modules/events/configuration.js';
import { financeRouter } from './modules/finance/routes.js';
import { analyticsRouter, viewRouter } from './modules/analytics/reports.js';
import { csvRouter } from './modules/reports/csv.js';
import { operationsRouter } from './modules/admin/operations.js';
import { rateStore, rateRedis } from './core/rate-limit.js';
export const app = express();
app.disable('x-powered-by');
app.disable('etag');
app.use('/api/v1', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
if (config.NODE_ENV === 'production') app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: config.WEB_ORIGIN, credentials: true }));
if (config.NODE_ENV !== 'test')
  app.use(
    pinoHttp({
      logger,
      serializers: {
        req: (r) => ({ method: r.method, url: r.url?.split('?')[0] }),
        res: (r) => ({ statusCode: r.statusCode }),
      },
    }),
  );
app.get('/api/v1/health', (_req, res) => ok(res, { status: 'ok' }));
app.get('/api/v1/ready', async (_req, res) => {
  await db.$queryRaw`SELECT 1`;
  if (rateRedis) await rateRedis.ping();
  ok(res, { status: 'ready' });
});
app.post(
  '/api/v1/webhooks/cashfree',
  express.raw({ type: 'application/json', limit: '256kb' }),
  async (req, res) => {
    verifyWebhook(
      req.body,
      req.get('x-webhook-signature') || '',
      req.get('x-webhook-timestamp') || '',
    );
    let body: any;
    try {
      body = JSON.parse(req.body.toString('utf8'));
    } catch {
      assert(false, 400, 'INVALID_JSON', 'Invalid JSON.');
    }
    if (body.type === 'REFUND_STATUS_WEBHOOK') {
      return ok(res, await processRefundWebhook(body));
    }
    if (
      ![
        'PAYMENT_SUCCESS_WEBHOOK',
        'PAYMENT_FAILED_WEBHOOK',
        'PAYMENT_USER_DROPPED_WEBHOOK',
      ].includes(body.type)
    )
      return ok(res, { ignored: true });
    ok(res, await processPaymentWebhook(body));
  },
);
app.use(
  '/api/v1',
  rateLimit({
    windowMs: 60000,
    limit: config.NODE_ENV === 'test' ? 5000 : 300,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    ...rateStore('gather:api:'),
  }),
);
app.use(express.json({ limit: '512kb' }), cookieParser(), sessionMiddleware, csrfMiddleware);
app.use('/api/v1', async (req, _res, next) => {
  if (
    req.method === 'POST' &&
    (req.path === '/auth/register' || /^\/events\/[^/]+\/bookings$/.test(req.path))
  ) {
    const flag = await db.platformSetting.findUnique({ where: { key: 'maintenanceMode' } });
    assert(
      flag?.value !== true,
      503,
      'MAINTENANCE',
      'New registrations are briefly paused for maintenance. Please try again soon.',
    );
  }
  next();
});
app.use(
  '/api/v1/auth',
  rateLimit({
    windowMs: 15 * 60000,
    limit: config.NODE_ENV === 'test' ? 5000 : 60,
    skip: (req) => req.method === 'GET',
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    ...rateStore('gather:auth:'),
  }),
  authRouter,
);
app.use('/api/v1', publicRouter, viewRouter,appearanceRouter);
app.use('/api/v1/me', authenticated, meRouter,savedEventsRouter);
app.use('/api/v1/me', authenticated, attendeeInvoiceRouter);
app.use('/api/v1', bookingSupportRouter);
app.use('/api/v1/media', mediaRouter);
app.post('/api/v1/organizations', authenticated, verified, async (req, res) => {
  res.status(201);
  ok(res, await createOrganization(req.user!.id, organizationSchema.parse(req.body)));
});
app.post('/api/v1/events/:eventSlug/bookings', authenticated, verified, async (req, res) => {
  res.status(201);
  ok(
    res,
    await reserveBooking(req.user!.id, param(req, 'eventSlug'), bookingSchema.parse(req.body)),
  );
});
app.post('/api/v1/bookings/:id/checkout', authenticated, verified, async (req, res) =>
  ok(res, await checkoutBooking(param(req, 'id'), req.user!.id)),
);
app.post('/api/v1/bookings/:id/reconcile', authenticated, async (req, res) =>
  ok(res, await reconcileBooking(param(req, 'id'), req.user!.id)),
);
app.post('/api/v1/invitations/respond', authenticated, verified, async (req, res) =>
  ok(res, await respondToInvitation(req.user!.id, req.user!.email, respondSchema.parse(req.body))),
);
app.use(
  '/api/v1/workspaces/:slug',
  authenticated,
  tenantMiddleware,
  csvRouter,
  analyticsRouter,
  workspaceRouter,
);
app.use('/api/v1/workspaces/:slug', authenticated, tenantMiddleware, reportRouter, financeRouter);
app.use('/api/v1/workspaces/:slug', authenticated, tenantMiddleware, fileRouter);
app.use('/api/v1/workspaces/:slug', authenticated, tenantMiddleware, refundRequestRouter);
app.use(
  '/api/v1/workspaces/:slug/events',
  authenticated,
  tenantMiddleware,
  eventConfigurationRouter,
  eventRouter,
);
app.use('/api/v1/workspaces/:slug/invitations', authenticated, tenantMiddleware, invitationRouter);
app.use('/api/v1/admin', authenticated, superAdmin, operationsRouter,adminCampaignRouter, adminRouter);
app.use((_req, res) =>
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Endpoint not found.' } }),
);
app.use(errorHandler);
