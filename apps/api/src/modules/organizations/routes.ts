import { Router } from 'express';
import { organizationWorkspaceRouter } from '../organizations/workspace.routes.js';
import { registrationRouter } from '../registrations/routes.js';
import { attendeeRouter } from '../attendees/routes.js';
import { checkinRouter } from '../checkins/routes.js';
import { membershipRouter } from '../memberships/routes.js';
import { roleRouter } from '../roles/routes.js';
import { financeOverviewRouter } from '../finance/overview.routes.js';
import { subscriptionRouter } from '../subscriptions/routes.js';
export const workspaceRouter = Router({ mergeParams: true });
workspaceRouter.use(
  organizationWorkspaceRouter,
  registrationRouter,
  attendeeRouter,
  checkinRouter,
  membershipRouter,
  roleRouter,
  financeOverviewRouter,
  subscriptionRouter,
);
