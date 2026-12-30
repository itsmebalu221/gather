import { config } from 'dotenv';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cpSync, existsSync } from 'node:fs';
import path from 'node:path';
const requestedPort = process.env.PORT;
config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
process.env.PORT = requestedPort || process.env.WEB_PORT || '3000';
const command = process.argv[2] || 'dev';
process.env.NODE_ENV = command === 'dev' ? 'development' : 'production';
const webRoot = fileURLToPath(new URL('../apps/web/', import.meta.url));
// Generated server chunks may live in a local cache junction on another drive.
// Keep their module lookup anchored to this workspace when starting Next.js.
process.env.NODE_PATH = [
  fileURLToPath(new URL('../node_modules/', import.meta.url)),
  process.env.NODE_PATH,
]
  .filter(Boolean)
  .join(path.delimiter);
const standalone = path.join(webRoot, '.next/standalone/apps/web');
if (command === 'start') {
  if (!existsSync(path.join(standalone, 'server.js')))
    throw new Error('Run npm run build before starting the production web server.');
  cpSync(path.join(webRoot, '.next/static'), path.join(standalone, '.next/static'), {
    recursive: true,
  });
  if (existsSync(path.join(webRoot, 'public')))
    cpSync(path.join(webRoot, 'public'), path.join(standalone, 'public'), { recursive: true });
  process.env.HOSTNAME = process.env.WEB_HOSTNAME || '127.0.0.1';
}
const child = spawn(
  process.execPath,
  command === 'start'
    ? [path.join(standalone, 'server.js')]
    : [
        fileURLToPath(new URL('../node_modules/next/dist/bin/next', import.meta.url)),
        command,
        ...process.argv.slice(3),
      ],
  { stdio: 'inherit', env: process.env, cwd: webRoot },
);
child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
