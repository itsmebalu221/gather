import { z } from 'zod';
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().default(4000),
  WEB_ORIGIN: z.url().default('http://localhost:3000'),
  SESSION_SECRET: z.string().min(32),
  MAIL_ENCRYPTION_KEY: z.string().default(''),
  SESSION_DAYS: z.coerce.number().min(1).max(30).default(7),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  CASHFREE_ENV: z.enum(['sandbox', 'production']).default('sandbox'),
  CASHFREE_APP_ID: z.string().default(''),
  CASHFREE_SECRET_KEY: z.string().default(''),
  CASHFREE_API_VERSION: z.string().default('2025-01-01'),
  CASHFREE_SUBSCRIPTIONS_ENABLED: z.string().default('false'),
  SMTP_HOST: z.string().default(''),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().default(''),
  SMTP_PASSWORD: z.string().default(''),
  MAIL_FROM: z.string().default('Gather <hello@example.com>'),
  DEV_MAIL_DIR: z.string().default('.local/mail'),
});
export const config = schema.parse(process.env);
if (
  config.NODE_ENV === 'production' &&
  (!config.SMTP_HOST || /replace|local-only/i.test(config.SESSION_SECRET))
)
  throw new Error('Production requires SMTP and a strong unique SESSION_SECRET');
if (config.NODE_ENV === 'production') {
  if (
    !config.WEB_ORIGIN.startsWith('https://') ||
    new URL(config.WEB_ORIGIN).origin !== config.WEB_ORIGIN
  )
    throw new Error('Production WEB_ORIGIN must be an exact HTTPS origin.');
  if (
    config.MAIL_ENCRYPTION_KEY.length < 32 ||
    /replace|local-only/i.test(config.MAIL_ENCRYPTION_KEY) ||
    config.MAIL_ENCRYPTION_KEY === config.SESSION_SECRET
  )
    throw new Error(
      'Production requires a separate MAIL_ENCRYPTION_KEY of at least 32 characters.',
    );
  if (process.env.SEED_DEMO === 'true')
    throw new Error('Demo seeding must be disabled in production.');
  if (
    config.CASHFREE_ENV === 'production' &&
    (!config.CASHFREE_APP_ID || !config.CASHFREE_SECRET_KEY)
  )
    throw new Error('Live Cashfree mode requires merchant credentials.');
}
