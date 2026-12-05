import type Redis from "ioredis";
import { getRedis } from "./redis";

export interface RateLimitConfig {
  /** Logical namespace (e.g., "api-v1", "auth-login", "invite-redeem"). */
  prefix: string;
  /** Maximum requests allowed within `windowSeconds`. */
  limit: number;
  /** Sliding window duration in seconds. */
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtSeconds: number;
}

/**
 * Atomic Redis sliding-window rate limiter using a sorted set (ZSET).
 * Runs in a single Lua script to avoid race conditions across workers.
 */
const SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window_ms = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]

redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window_ms)
local count = redis.call('ZCARD', key)

if count >= limit then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local reset_ms = now + window_ms
  if oldest[2] then
    reset_ms = tonumber(oldest[2]) + window_ms
  end
  return {0, 0, math.ceil(reset_ms / 1000)}
end

redis.call('ZADD', key, now, member)
redis.call('PEXPIRE', key, window_ms)
local remaining = limit - count - 1
return {1, remaining, math.ceil((now + window_ms) / 1000)}
`;

export async function checkRateLimit(
  identifier: string,
  config: RateLimitConfig,
  redisClient: Redis = getRedis(),
): Promise<RateLimitResult> {
  const key = `rl:${config.prefix}:${identifier}`;
  const nowMs = Date.now();
  const windowMs = config.windowSeconds * 1000;
  const member = `${nowMs}:${Math.random().toString(36).slice(2, 10)}`;

  const raw = (await redisClient.eval(
    SLIDING_WINDOW_LUA,
    1,
    key,
    nowMs.toString(),
    windowMs.toString(),
    config.limit.toString(),
    member,
  )) as [number, number, number];

  return {
    allowed: raw[0] === 1,
    limit: config.limit,
    remaining: Math.max(0, raw[1]),
    resetAtSeconds: raw[2],
  };
}
