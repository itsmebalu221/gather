import { sealMail } from '../../core/encryption.js';
import { Router } from 'express';
import { z } from 'zod';
import argon2 from 'argon2';
import { db, transaction } from '../../core/db.js';
import { assert, ok } from '../../core/http.js';
import {
  authenticated,
  cookieName,
  createSession,
  csrfFor,
  digest,
  opaque,
  publicUser,
} from '../../core/security.js';
import { config } from '../../core/config.js';
export const authRouter = Router();
const email = z
  .email()
  .max(254)
  .transform((x) => x.toLowerCase().trim());
const password = z.string().min(12, 'Use at least 12 characters.').max(128);
const credentials = z.object({ email, password: z.string().min(1).max(128) });
async function sendToken(userId: string, emailAddress: string, kind: 'VERIFY' | 'RESET') {
  const token = opaque();
  await transaction(async (tx) => {
    await tx.authToken.deleteMany({ where: { userId, kind } });
    await tx.authToken.create({
      data: {
        userId,
        kind,
        tokenHash: digest(token),
        expiresAt: new Date(Date.now() + (kind === 'VERIFY' ? 86400000 : 1800000)),
      },
    });
    await tx.outboxMessage.create({
      data: {
        userId,
        recipient: emailAddress,
        subject: kind === 'VERIFY' ? 'Verify your Gather email' : 'Reset your Gather password',
        body: sealMail(
          `${kind === 'VERIFY' ? 'Verify your email' : 'Reset your password'}: ${config.WEB_ORIGIN}/${kind === 'VERIFY' ? 'verify-email' : 'reset-password'}?token=${token}`,
        ),
      },
    });
  });
}
authRouter.get('/session', async (req, res) => {
  if (!req.user) return ok(res, { user: null, csrfToken: null, memberships: [] });
  const memberships = await db.organizationMembership.findMany({
    where: { userId: req.user.id, active: true },
    include: { organization: true, role: true },
  });
  ok(res, {
    user: publicUser(req.user),
    csrfToken: csrfFor(req.cookies[cookieName]),
    memberships: memberships.map((m) => ({
      id: m.id,
      organization: {
        id: m.organization.id,
        name: m.organization.name,
        slug: m.organization.slug,
        isDemo: m.organization.isDemo,
      },
      role: m.role.name,
    })),
  });
});
authRouter.post('/register', async (req, res) => {
  const input = z
    .object({ name: z.string().trim().min(2).max(100), email, password })
    .parse(req.body);
  const exists = await db.user.findUnique({ where: { email: input.email } });
  assert(!exists, 409, 'EMAIL_EXISTS', 'An account with this email already exists.');
  const user = await db.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash: await argon2.hash(input.password, {
        type: argon2.argon2id,
        memoryCost: 19456,
        timeCost: 2,
        parallelism: 1,
      }),
    },
  });
  await sendToken(user.id, user.email, 'VERIFY');
  const csrfToken = await createSession(req, res, user.id);
  res.status(201);
  ok(res, { user: publicUser(user), csrfToken });
});
// Constant dummy verification equalizes the expensive part of unknown-user login.
const dummyHash = argon2.hash(opaque(), {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
});
authRouter.post('/login', async (req, res) => {
  const input = credentials.parse(req.body);
  const user = await db.user.findUnique({ where: { email: input.email } });
  const valid = await argon2.verify(user?.passwordHash || (await dummyHash), input.password);
  assert(
    user && valid && user.status === 'ACTIVE',
    401,
    'INVALID_CREDENTIALS',
    'Email or password is incorrect.',
  );
  const csrfToken = await createSession(req, res, user.id);
  ok(res, { user: publicUser(user), csrfToken });
});
authRouter.post('/logout', authenticated, async (req, res) => {
  await db.session.deleteMany({ where: { id: req.sessionId } });
  res.clearCookie(cookieName, {
    path: '/',
    httpOnly: true,
    secure: config.NODE_ENV === 'production',
    sameSite: 'lax',
  });
  ok(res, { message: 'Signed out.' });
});
authRouter.post('/verify-email', async (req, res) => {
  const { token } = z.object({ token: z.string().min(20).max(200) }).parse(req.body);
  await transaction(async (tx) => {
    const row = await tx.authToken.findUnique({ where: { tokenHash: digest(token) } });
    assert(
      row && row.kind === 'VERIFY' && row.expiresAt > new Date(),
      400,
      'INVALID_TOKEN',
      'This verification link has expired or was already used.',
    );
    await tx.authToken.delete({ where: { id: row.id } });
    await tx.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: new Date() } });
  });
  ok(res, { message: 'Email verified.' });
});
authRouter.post('/resend-verification', authenticated, async (req, res) => {
  if (!req.user!.emailVerifiedAt) await sendToken(req.user!.id, req.user!.email, 'VERIFY');
  ok(res, { message: 'Check your email for a verification link.' });
});
authRouter.post('/forgot-password', async (req, res) => {
  const input = z.object({ email }).parse(req.body);
  const user = await db.user.findUnique({ where: { email: input.email } });
  if (user) await sendToken(user.id, user.email, 'RESET');
  ok(res, { message: 'If an account exists, a reset link is on its way.' });
});
authRouter.post('/reset-password', async (req, res) => {
  const input = z.object({ token: z.string().min(20).max(200), password }).parse(req.body);
  const passwordHash = await argon2.hash(input.password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
  await transaction(async (tx) => {
    const row = await tx.authToken.findUnique({ where: { tokenHash: digest(input.token) } });
    assert(
      row && row.kind === 'RESET' && row.expiresAt > new Date(),
      400,
      'INVALID_TOKEN',
      'This reset link has expired or was already used.',
    );
    await tx.user.update({ where: { id: row.userId }, data: { passwordHash } });
    await tx.authToken.deleteMany({ where: { userId: row.userId, kind: 'RESET' } });
    await tx.session.deleteMany({ where: { userId: row.userId } });
  });
  ok(res, { message: 'Password reset. Sign in with your new password.' });
});
