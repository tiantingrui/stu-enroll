type Bucket = {
  failures: number;
  windowStartedAt: number;
  lockedUntil: number;
};

const buckets = new Map<string, Bucket>();

const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;

function now(): number {
  return Date.now();
}

function getBucket(key: string): Bucket {
  const existing = buckets.get(key);
  if (existing) return existing;
  const created: Bucket = {
    failures: 0,
    windowStartedAt: now(),
    lockedUntil: 0,
  };
  buckets.set(key, created);
  return created;
}

export function clientKeyFromRequest(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return `ip:${first}`;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return `ip:${realIp}`;
  return "ip:unknown";
}

export function getAuthLockStatus(key: string): {
  locked: boolean;
  retryAfterSec: number;
} {
  const bucket = getBucket(key);
  const t = now();
  if (bucket.lockedUntil > t) {
    return {
      locked: true,
      retryAfterSec: Math.max(1, Math.ceil((bucket.lockedUntil - t) / 1000)),
    };
  }
  if (t - bucket.windowStartedAt > WINDOW_MS) {
    bucket.failures = 0;
    bucket.windowStartedAt = t;
    bucket.lockedUntil = 0;
  }
  return { locked: false, retryAfterSec: 0 };
}

export function recordAuthFailure(key: string): {
  locked: boolean;
  retryAfterSec: number;
  remaining: number;
} {
  const bucket = getBucket(key);
  const t = now();
  if (bucket.lockedUntil > t) {
    return {
      locked: true,
      retryAfterSec: Math.max(1, Math.ceil((bucket.lockedUntil - t) / 1000)),
      remaining: 0,
    };
  }
  if (t - bucket.windowStartedAt > WINDOW_MS) {
    bucket.failures = 0;
    bucket.windowStartedAt = t;
  }
  bucket.failures += 1;
  if (bucket.failures >= MAX_FAILURES) {
    bucket.lockedUntil = t + LOCK_MS;
    bucket.failures = 0;
    bucket.windowStartedAt = t;
    return {
      locked: true,
      retryAfterSec: Math.ceil(LOCK_MS / 1000),
      remaining: 0,
    };
  }
  return {
    locked: false,
    retryAfterSec: 0,
    remaining: Math.max(0, MAX_FAILURES - bucket.failures),
  };
}

export function clearAuthFailures(key: string): void {
  buckets.delete(key);
}
