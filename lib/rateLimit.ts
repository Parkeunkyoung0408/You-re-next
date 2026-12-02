import { NextResponse } from "next/server";

interface BucketEntry {
  timestamps: number[];
}

const buckets = new Map<string, BucketEntry>();
let lastPruneAt = 0;

export interface RateLimitConfig {
  bucket: string;
  maxRequests: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function getClientIdentifier(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  return "local-client";
}

function pruneStaleBuckets(now: number) {
  if (now - lastPruneAt < 60_000) return;
  lastPruneAt = now;
  const cutoff = now - 30 * 60_000;
  for (const [key, entry] of buckets.entries()) {
    const latest = entry.timestamps[entry.timestamps.length - 1] ?? 0;
    if (latest < cutoff) {
      buckets.delete(key);
    }
  }
}

export function checkRateLimit(
  request: Request,
  config: RateLimitConfig,
  subjectOverride?: string,
): RateLimitResult {
  if (process.env.DISABLE_RATE_LIMIT === "true") {
    return { allowed: true, remaining: config.maxRequests, retryAfterSeconds: 0 };
  }

  const now = Date.now();
  pruneStaleBuckets(now);

  const subject = subjectOverride || getClientIdentifier(request);
  const key = `${config.bucket}:${subject}`;
  const windowStart = now - config.windowMs;

  const entry = buckets.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => t > windowStart);

  if (entry.timestamps.length >= config.maxRequests) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfterMs = Math.max(1000, oldest + config.windowMs - now);
    buckets.set(key, entry);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  entry.timestamps.push(now);
  buckets.set(key, entry);
  return {
    allowed: true,
    remaining: Math.max(0, config.maxRequests - entry.timestamps.length),
    retryAfterSeconds: 0,
  };
}

export function rateLimitExceededResponse(
  retryAfterSeconds: number,
  message = "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
) {
  return NextResponse.json(
    {
      error: message,
      code: "RATE_LIMITED",
      retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(Math.max(1, retryAfterSeconds)),
      },
    },
  );
}

export function resetRateLimitsForTests() {
  buckets.clear();
}
