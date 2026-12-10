import Redis from 'ioredis';

import { ERROR_MESSAGES } from '@/constants/error-messages';

import { config } from '../config';

export const QUILL_REDIS_PREFIX = 'quill';

export function redisUrl(): string {
  const url = config.REDIS.URL?.trim();
  if (!url)
    throw new Error(
      ERROR_MESSAGES.REDIS_URL_IS_REQUIRED_FOR_THE_LIFECYCLE_QUEUE,
    );
  if (!/^rediss?:\/\//.test(url))
    throw new Error(ERROR_MESSAGES.REDIS_URL_MUST_USE_REDIS_OR_REDISS);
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
