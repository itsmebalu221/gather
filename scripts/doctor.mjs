import { config } from 'dotenv';
config({ path: process.argv[2] || '.env', quiet: true });
const production = process.env.NODE_ENV === 'production';
const checks = [
  ['Database URL', !!process.env.DATABASE_URL],
  [
    'Session secret',
    !!process.env.SESSION_SECRET &&
      process.env.SESSION_SECRET.length >= 32 &&
      !/replace/i.test(process.env.SESSION_SECRET),
  ],
  [
    'Mail encryption key',
    !production ||
      (!!process.env.MAIL_ENCRYPTION_KEY &&
        process.env.MAIL_ENCRYPTION_KEY.length >= 32 &&
        !/replace/i.test(process.env.MAIL_ENCRYPTION_KEY) &&
        process.env.MAIL_ENCRYPTION_KEY !== process.env.SESSION_SECRET),
  ],
  ['Production HTTPS origin', !production || /^https:\/\//.test(process.env.WEB_ORIGIN || '')],
  [
    'Private Redis',
    !production || (!!process.env.REDIS_URL && !/replace/i.test(process.env.REDIS_URL)),
  ],
  ['SMTP', !production || !!process.env.SMTP_HOST],
  ['Demo disabled', !production || process.env.SEED_DEMO !== 'true'],
  ['Cashfree merchant keys', !!process.env.CASHFREE_APP_ID && !!process.env.CASHFREE_SECRET_KEY],
  ['Object storage', process.env.STORAGE_DRIVER !== 's3' || !!process.env.S3_BUCKET],
];
for (const [name, passed] of checks) console.log(`${passed ? 'OK' : 'NEEDS SETUP'}: ${name}`);
console.log('Values and secrets are intentionally not displayed.');
process.exitCode = checks.some(
  ([name, passed]) => !passed && (production || name !== 'Cashfree merchant keys'),
)
  ? 1
  : 0;
