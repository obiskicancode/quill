import Redis from 'ioredis';

import { config } from '../config';

export function redisUrl(): string {
  const url = config.REDIS.URL?.trim();
  if (!url) throw new Error('REDIS_URL is required for the lifecycle queue.');
  if (!/^rediss?:\/\//.test(url))
    throw new Error('REDIS_URL must use redis:// or rediss://.');
  return url;
}

/** Request clients fail quickly; BullMQ workers use unlimited retries separately. */
export function createRedisClient(url = redisUrl()): Redis {
  return new Redis(url, {
    lazyConnect: true,
    connectTimeout: 2000,
    commandTimeout: 2000,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    retryStrategy: (times) => Math.min(times * 200, 2000),
  });
}
