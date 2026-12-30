import { Router } from 'express';
import { z } from 'zod';
import { ok, param } from '../../core/http.js';
import { permit } from '../../core/tenant.js';
import { financeSummary } from '../analytics/service.js';
import { money } from '../events/validators.js';
import { requestRefund } from '../payments/service.js';
export const financeOverviewRouter = Router({ mergeParams: true });
financeOverviewRouter.get('/finance', permit('finance.view'), async (req, res) =>
  ok(res, await financeSummary(req.tenant!.organizationId)),
);
financeOverviewRouter.post('/payments/:id/refunds', permit('finance.refund'), async (req, res) => {
  const input = z
    .object({ amount: money, reason: z.string().min(5).max(200), idempotencyKey: z.uuid() })
    .parse(req.body);
  ok(res, await requestRefund(req.tenant!, param(req, 'id'), input));
});
