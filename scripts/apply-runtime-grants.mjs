import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const url = new URL(process.env.DATABASE_URL);
// Prisma uses this parameter to select a schema. libpq rejects it.
url.searchParams.delete('schema');

const grants = fileURLToPath(new URL('../ops/runtime-grants.sql', import.meta.url));
const result = spawnSync('psql', ['-X', '-v', 'ON_ERROR_STOP=1', '-f', grants], {
  env: { ...process.env, PGDATABASE: url.href },
  stdio: 'inherit',
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
