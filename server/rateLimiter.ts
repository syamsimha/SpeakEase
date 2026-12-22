import { recordAuditEvent } from './auditLog.ts';
import { isProductionModeActive, resolveAllSecrets } from './secretStore.ts';

interface BucketEntry {
  timestamps: number[];
}

const buckets = new Map<string, BucketEntry>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  unavailable?: boolean;
  source?: 'upstash' | 'memory';
  error?: string;
}

const ATOMIC_RATE_LIMIT_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('PTTL', KEYS[1])
return {current, ttl}
`.trim();

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  now = Date.now(),
): RateLimitResult {
  const existing = buckets.get(key) ?? { timestamps: [] };
  const recent = existing.timestamps.filter((t) => now - t < windowMs);

  if (recent.length >= maxRequests) {
    const oldest = recent[0];
    const retryAfterMs = Math.max(1000, windowMs - (now - oldest));
    buckets.set(key, { timestamps: recent });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      source: 'memory',
    };
  }

  recent.push(now);
  buckets.set(key, { timestamps: recent });
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - recent.length),
    retryAfterSeconds: 0,
    source: 'memory',
  };
}

export async function checkDistributedRateLimit(params: {
  key: string;
  maxRequests: number;
  windowMs: number;
  env: Record<string, string | undefined>;
  failClosedOnProductionError?: boolean;
  fetchImpl?: typeof fetch;
}): Promise<RateLimitResult> {
  const secrets = resolveAllSecrets(params.env);
  const restUrl = (secrets.UPSTASH_REDIS_REST_URL ?? '').trim().replace(/\/+$/, '');
  const restToken = (secrets.UPSTASH_REDIS_REST_TOKEN ?? '').trim();
  const isProd =
    params.env.VERCEL === '1' || isProductionModeActive(params.env);
  const fetchFn = params.fetchImpl ?? fetch;

  if (!restUrl || !restToken) {
    if (isProd && params.failClosedOnProductionError) {
      recordAuditEvent(
        {
          action: 'config.set',
          actor: 'rate-limiter',
          status: 'error',
          detail: 'Distributed rate limiter (Upstash Redis) is not configured in production.',
        },
        params.env,
      );
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: 60,
        unavailable: true,
        error: 'Emergency rate limiting service is unavailable in production.',
      };
    }
    return checkRateLimit(params.key, params.maxRequests, params.windowMs);
  }

  try {
    const response = await fetchFn(restUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${restToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        'EVAL',
        ATOMIC_RATE_LIMIT_LUA,
        '1',
        `speakease:rl:${params.key}`,
        String(params.windowMs),
      ]),
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      throw new Error(`Upstash HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      result?: [number | string, number | string];
      error?: string;
    };
    if (data.error || !Array.isArray(data.result)) {
      throw new Error(data.error || 'Malformed Upstash EVAL response');
    }

    const count = Number(data.result[0]);
    const ttlMs = Math.max(1000, Number(data.result[1]) || params.windowMs);
    const allowed = count <= params.maxRequests;

    return {
      allowed,
      remaining: Math.max(0, params.maxRequests - count),
      retryAfterSeconds: allowed ? 0 : Math.ceil(ttlMs / 1000),
      source: 'upstash',
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Upstash Redis error';
    recordAuditEvent(
      {
        action: 'config.set',
        actor: 'rate-limiter',
        status: 'error',
        detail: `Upstash Redis rate limiter failure: ${message}`,
      },
      params.env,
    );

    if (isProd && params.failClosedOnProductionError) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: 30,
        unavailable: true,
        error: 'Emergency rate limiting service is temporarily unavailable.',
      };
    }

    return checkRateLimit(params.key, params.maxRequests, params.windowMs);
  }
}

export function resetRateLimiterForTests(): void {
  buckets.clear();
}
