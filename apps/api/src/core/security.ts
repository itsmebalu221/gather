import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { User } from '@prisma/client';
import { config } from './config.js';
import { db } from './db.js';
import { assert } from './http.js';
export const opaque = () => randomBytes(32).toString('base64url');
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const csrfFor = (token: string) =>
  createHmac('sha256', config.SESSION_SECRET).update(token).digest('hex');
export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export type TenantContext = {
  organizationId: string;
  slug: string;
  userId: string;
  role: string;
  permissions: string[];
};
declare global {
  namespace Express {
    interface Request {
      user?: User;
      sessionId?: string;
      tenant?: TenantContext;
    }
  }
}
export const cookieName =
  config.NODE_ENV === 'production' ? '__Host-gather_session' : 'gather_session';
export async function sessionMiddleware(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[cookieName];
  if (typeof token === 'string') {
    const session = await db.session.findUnique({
      where: { tokenHash: digest(token) },
      include: { user: true },
    });
    if (session && session.expiresAt > new Date() && session.user.status === 'ACTIVE') {
      req.user = session.user;
      req.sessionId = session.id;
    }
  }
  next();
}
export function csrfMiddleware(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  assert(
    !origin || origin === config.WEB_ORIGIN,
    403,
    'INVALID_ORIGIN',
    'Request origin is not allowed.',
  );
  assert(
    req.get('sec-fetch-site') !== 'cross-site',
    403,
    'INVALID_ORIGIN',
    'Cross-site requests are not allowed.',
  );
  if (req.user) {
    const csrf = req.get('x-csrf-token') || '';
    assert(
      safeEqual(csrfFor(req.cookies[cookieName]), csrf),
      403,
      'CSRF_FAILED',
      'Refresh the page and try again.',
    );
  }
  next();
}
export function authenticated(req: Request, _res: Response, next: NextFunction) {
  assert(req.user, 401, 'UNAUTHENTICATED', 'Sign in to continue.');
  next();
}
export function verified(req: Request, _res: Response, next: NextFunction) {
  assert(
    req.user?.emailVerifiedAt,
    403,
    'EMAIL_UNVERIFIED',
    'Verify your email before continuing.',
  );
  next();
}
export function superAdmin(req: Request, _res: Response, next: NextFunction) {
  assert(req.user?.isSuperAdmin, 403, 'FORBIDDEN', 'Platform administrator access is required.');
  next();
}
export const publicUser = (user: User) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  emailVerified: !!user.emailVerifiedAt,
  isSuperAdmin: user.isSuperAdmin,
});
export async function createSession(req: Request, res: Response, userId: string) {
  const token = opaque();
  if (req.sessionId) await db.session.deleteMany({ where: { id: req.sessionId } });
  await db.session.create({
    data: {
      tokenHash: digest(token),
      userId,
      expiresAt: new Date(Date.now() + config.SESSION_DAYS * 86400000),
      userAgent: req.get('user-agent')?.slice(0, 300),
    },
  });
  res.cookie(cookieName, token, {
    httpOnly: true,
    secure: config.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: config.SESSION_DAYS * 86400000,
  });
  return csrfFor(token);
}
