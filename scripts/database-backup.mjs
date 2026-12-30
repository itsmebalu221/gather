import { config } from 'dotenv';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, chmod, access } from 'node:fs/promises';
import path from 'node:path';
config({ path: process.env.ENV_FILE || '.env', quiet: true });
const url = new URL(process.env.DATABASE_URL || '');
if (!['postgres:', 'postgresql:'].includes(url.protocol))
  throw new Error('A PostgreSQL DATABASE_URL is required.');
const env = {
  ...process.env,
  PGHOST: url.hostname,
  PGPORT: url.port || '5432',
  PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
  PGUSER: decodeURIComponent(url.username),
  PGPASSWORD: decodeURIComponent(url.password),
  ...(url.searchParams.get('sslmode') ? { PGSSLMODE: url.searchParams.get('sslmode') } : {}),
};
const localBin = path.resolve('.local/tools/postgresql19/pgsql/bin');
const clientBin =
  process.env.PG_BIN ||
  (process.platform === 'win32' && existsSync(path.join(localBin, 'pg_dump.exe'))
    ? localBin
    : undefined);
const executable = (name) =>
  clientBin ? path.join(clientBin, name + (process.platform === 'win32' ? '.exe' : '')) : name;
async function run(name, args, capture = false) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable(name), args, {
      env,
      shell: false,
      stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'],
    });
    let output = '';
    if (capture) child.stdout.on('data', (b) => (output += b));
    child.on('error', reject);
    child.on('exit', (code) =>
      code === 0 ? resolve(output) : reject(new Error(`${name} failed (${code}).`)),
    );
  });
}
if (process.argv[2] === 'restore') {
  const file = process.argv[3];
  if (!file || !process.argv.includes('--confirm-empty'))
    throw new Error(
      'Usage: npm run db:restore -- path.dump --confirm-empty. The target DATABASE_URL must identify a new, empty database.',
    );
  await access(file);
  const count = await run(
    'psql',
    [
      '-X',
      '-A',
      '-t',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      "SELECT count(*) FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema') AND table_type='BASE TABLE'",
    ],
    true,
  );
  if (Number(String(count).trim()) !== 0)
    throw new Error(
      'Restore refused: target database contains tables. Use a separate, empty database.',
    );
  await run('pg_restore', [
    '--exit-on-error',
    '--single-transaction',
    '--no-owner',
    '--no-acl',
    '--dbname',
    env.PGDATABASE,
    path.resolve(file),
  ]);
  console.log(
    'Restored the empty target database. Apply runtime grants, verify migrations and perform application checks before switching traffic.',
  );
} else {
  const target = path.resolve(
    process.argv[3] ||
      `.local/backups/gather-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`,
  );
  await mkdir(path.dirname(target), { recursive: true });
  try {
    await access(target);
    throw new Error('Backup target already exists; choose a new path.');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  await run('pg_dump', ['--format=custom', '--no-owner', '--no-acl', '--file', target]);
  await chmod(target, 0o600);
  await run('pg_restore', ['--list', target], true);
  console.log(`Backup verified: ${target}`);
}
