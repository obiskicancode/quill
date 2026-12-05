import { Redis } from '@upstash/redis';

import { config } from '@/config';
import { logger } from '@/lib/logger';

/**
 * Fixed-window rate limiting. Uses Upstash Redis when configured and falls
 * back to an in-process store on missing config or Redis errors.
 */

type RateLimitResult = { allowed: boolean; remaining: number };

class MemoryStore {
  private hits = new Map<string, number[]>();

  check(key: string, limit: number, windowMs: number): RateLimitResult {
    const now = Date.now();
    const arr = (this.hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (arr.length >= limit) {
      this.hits.set(key, arr);
      return { allowed: false, remaining: 0 };
    }
    arr.push(now);
    this.hits.set(key, arr);
    return { allowed: true, remaining: Math.max(0, limit - arr.length) };
  }
}

const memory = new MemoryStore();
let redis: Redis | null = null;
let lastFallbackWarning = 0;

function logFallback(error: unknown): void {
  const now = Date.now();
  if (now - lastFallbackWarning < 60_000) return;
  lastFallbackWarning = now;
  logger.warn('rate_limit.redis_fallback', { error, fallback: 'memory' });
}

function getRedis(): Redis | null {
  if (redis) return redis;
  const url = config.UPSTASH.REDIS_REST_URL;
  const token = config.UPSTASH.REDIS_REST_TOKEN;
  if (url && token) {
    try {
      redis = new Redis({ url, token });
      return redis;
    } catch (error) {
      logFallback(error);
      redis = null;
      return null;
    }
  }
  return null;
}

/** Counts one hit for `key` and reports whether it is within the window limit. */
export async function rateLimit(
  key: string,
  limit = 5,
  windowMs = 60_000,
): Promise<RateLimitResult> {
  const r = getRedis();
  if (r) {
    try {
      const windowSec = Math.ceil(windowMs / 1000);
      const redisKey = `rl:${key}`;
      const count = await r.incr(redisKey);
      if (count === 1) {
        await r.expire(redisKey, windowSec);
      }
      if (count > limit) {
        return { allowed: false, remaining: 0 };
      }
      return { allowed: true, remaining: Math.max(0, limit - count) };
    } catch (error) {
      logFallback(error);
      // fallback to memory
      return memory.check(key, limit, windowMs);
    }
  }
  return memory.check(key, limit, windowMs);
}
