import EmbeddedPostgres from 'embedded-postgres';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
const databaseDir = path.resolve('.local/postgres');
mkdirSync(path.dirname(databaseDir), { recursive: true });
const postgres = new EmbeddedPostgres({
  databaseDir,
  user: 'gather',
  password: 'gather_local_only',
  port: 55432,
  persistent: true,
  authMethod: 'scram-sha-256',
  postgresFlags: ['-h', '127.0.0.1'],
  onLog: console.log,
  onError: console.error,
});
if (!existsSync(path.join(databaseDir, 'PG_VERSION'))) await postgres.initialise();
await postgres.start();
const client = postgres.getPgClient();
await client.connect();
const result = await client.query("SELECT 1 FROM pg_database WHERE datname = 'gather'");
await client.end();
if (!result.rowCount) await postgres.createDatabase('gather');
console.log('Local development PostgreSQL ready on 127.0.0.1:55432.');
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, async () => {
    await postgres.stop();
    process.exit(0);
  });
setInterval(() => {}, 60000);
