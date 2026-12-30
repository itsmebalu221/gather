import { RedisStore } from 'rate-limit-redis';
import { Redis } from 'ioredis';
import { config } from './config.js';
import { logger } from './http.js';
export const rateRedis =
  config.NODE_ENV === 'production'
    ? new Redis(config.REDIS_URL, { maxRetriesPerRequest: 1, enableOfflineQueue: false })
    : null;
rateRedis?.on('error', (err) => logger.error({ err }, 'Rate limit storage unavailable'));
export function rateStore(prefix: string) {
  return rateRedis
    ? {
        store: new RedisStore({
          prefix,
          sendCommand: (...args: string[]) =>
            rateRedis!.call(...(args as [string, ...string[]])) as Promise<any>,
        }),
      }
    : {};
}
