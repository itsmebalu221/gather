import { app } from './app.js';
import { config } from './core/config.js';
import { db, connectRuntimeDatabase } from './core/db.js';
import { logger } from './core/http.js';
import { rateRedis } from './core/rate-limit.js';
await connectRuntimeDatabase();
const server = app.listen(config.PORT, () =>
  logger.info({ port: config.PORT }, 'Gather API listening'),
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    server.close(async () => {
      await db.$disconnect();
      if (rateRedis) await rateRedis.quit();
      process.exit(0);
    });
  });
