import Redis from "ioredis";
import { getEnv } from "./env";

const globalForRedis = globalThis as unknown as {
  inaiRedis?: Redis;
};

/**
 * Returns a shared Redis client for rate limiting, caching, and Pub/Sub.
 */
export function getRedis(): Redis {
  if (globalForRedis.inaiRedis) {
    return globalForRedis.inaiRedis;
  }

  const client = new Redis(getEnv().REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    lazyConnect: true,
  });

  if (process.env.NODE_ENV !== "production") {
    globalForRedis.inaiRedis = client;
  }

  return client;
}

/**
 * Creates a dedicated Redis connection (required for BullMQ workers and SSE subscribers).
 */
export function createRedisConnection(): Redis {
  return new Redis(getEnv().REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    lazyConnect: true,
  });
}
